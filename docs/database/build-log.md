# ৬০. নিজে বানাই: log আর hash index

> **এই অধ্যায় শেষে পারবেন:** ১০০ লাইনের কম Python-এ একটি সত্যিকারের key-value database লিখতে, যা হঠাৎ মরলেও commit হওয়া কিছু হারায় না, আর নিজের জায়গা নিজে পরিষ্কার করে।
>
> **আগে জানা দরকার:** [WAL](./wal), [Page](./storage)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

মিতুর নতুন খাতার একটিই নিয়ম: **কখনো কাটাকাটি নয়**। চায়ের দাম বদলাল? শেষ পাতায় নতুন লাইন, "চা: ২৫"। পুরোনো "চা: ২০" ওপরে রইল।

লেখা ভীষণ দ্রুত, শুধু শেষে। কিন্তু দাম খুঁজতে পুরো খাতা উল্টাতে হয়। তাই মলাটের ভেতরে একটি ছোট **চিরকুট**: "চা: পাতা ৯, লাইন ৪"। নতুন লাইন লিখলেই চিরকুটের নম্বরটি বদলে দেন।

## সহজ করে ভাবুন

```text
file (শুধু শেষে জোড়া):   [tea=20][bun=15][tea=25][bun=মোছা][cake=80]
                          ০       ১৭      ৩৪      ৫১         ৬৬

memory-র চিরকুট:          tea → ৩৪      cake → ৬৬
```

এই নকশার নাম **Bitcask**, Riak নামের database-এ সত্যিই চলত। খোঁজা মানে চিরকুট দেখে **একবার** disk-এ লাফ।

## কোডে দেখি

### ১. সবচেয়ে ছোট database

প্রতিটি লাইনের গড়ন: ছাপ (checksum), key-র দৈর্ঘ্য, মানের দৈর্ঘ্য, key, মান:

```python [logdb.py]
import os
import struct
import zlib

HEAD = struct.Struct("<IIi")                 # checksum, key length, value length (-1 means "deleted")

class LogDB:
    def __init__(self, path):
        self.path, self.where = path, {}
        self.file = open(path, "a+b")
        good = self.replay()
        self.file.truncate(good)             # a half-written end is thrown away
        self.file.seek(0, os.SEEK_END)

    def replay(self):
        """Read the whole log once and rebuild the slip of paper. Returns where the good part ends."""
        self.file.seek(0)
        at = 0
        while len(head := self.file.read(HEAD.size)) == HEAD.size:
            check, key_size, value_size = HEAD.unpack(head)
            body = self.file.read(key_size + max(value_size, 0))
            if zlib.crc32(head[4:] + body) != check:
                break
            key = body[:key_size]
            if value_size < 0:
                self.where.pop(key, None)
            else:
                self.where[key] = (at + HEAD.size + key_size, value_size)
            at += HEAD.size + len(body)
        return at

    def append(self, key, value):
        rest = struct.pack("<Ii", len(key), -1 if value is None else len(value)) + key + (value or b"")
        at = self.file.seek(0, os.SEEK_END)
        self.file.write(struct.pack("<I", zlib.crc32(rest)) + rest)
        return at + HEAD.size + len(key)

    def commit(self):
        self.file.flush()
        os.fsync(self.file.fileno())

    def set(self, key, value, commit=True):
        self.where[key] = (self.append(key, value), len(value))
        if commit:
            self.commit()

    def delete(self, key):
        if self.where.pop(key, None):
            self.append(key, None)
            self.commit()

    def get(self, key):
        if key not in self.where:
            return None
        at, size = self.where[key]
        self.file.flush()
        return os.pread(self.file.fileno(), size, at)
```

```python
from logdb import LogDB
import os

db = LogDB("shop.log")
db.set(b"tea", b"20")
db.set(b"bun", b"15")
db.set(b"tea", b"25")
db.delete(b"bun")
print(db.get(b"tea"), db.get(b"bun"), "file:", os.path.getsize("shop.log"), "bytes")

again = LogDB("shop.log")                    # a new process, the same file
print("after a restart:", again.get(b"tea"), again.get(b"bun"))
```

```text [আউটপুট]
b'25' None file: 66 bytes
after a restart: b'25' None
```

### ২. মাঝপথে বিদ্যুৎ গেল

File-এর শেষে আধা লেখা একটি লাইন, আর আরেকটিতে একটি byte নষ্ট:

```python
whole = open("shop.log", "rb").read()

def survives(damaged):
    open("broken.log", "wb").write(damaged)
    broken = LogDB("broken.log")
    broken.set(b"new", b"1")                 # it must still be able to write
    return {key: LogDB("broken.log").get(key) for key in (b"tea", b"bun", b"new")}

print("half a line at the end:", survives(whole + whole[:9]))
flipped = bytearray(whole)
flipped[-1] ^= 1
print("one flipped bit at the end:", survives(bytes(flipped)))
```

```text [আউটপুট]
half a line at the end: {b'tea': b'25', b'bun': None, b'new': b'1'}
one flipped bit at the end: {b'tea': b'25', b'bun': b'15', b'new': b'1'}
```

দ্বিতীয়টিতে `bun` **ফিরে এল**। কারণ নষ্ট লাইনটি ছিল "bun মোছা"। Checksum তা ধরে ফেলেছে, আর সেখান থেকে বাকিটা ফেলে দিয়েছে। Commit হওয়া লাইন হলে `fsync` তা disk-এ নিশ্চিত করত, তাই এমন নষ্ট শেষ লাইন মানে সাধারণত কখনো "হয়েছে" বলা হয়নি।

প্রমাণ করি যেকোনো byte-এ কাটা গেলেও সব ঠিক থাকে:

```python
db = LogDB("many.log")
states, sizes = [{}], [0]
for n in range(40):
    db.set(b"k%d" % (n % 7), b"v%d" % n)
    states.append({**states[-1], b"k%d" % (n % 7): b"v%d" % n})
    sizes.append(os.path.getsize("many.log"))

whole, checked = open("many.log", "rb").read(), 0
for cut in range(len(whole) + 1):
    open("cut.log", "wb").write(whole[:cut])
    survivor = LogDB("cut.log")
    expected = states[sum(size <= cut for size in sizes) - 1]
    assert {key: survivor.get(key) for key in survivor.where} == expected
    checked += 1
print("cut at every byte:", checked, "ways to die, all fine")
```

```text [আউটপুট]
cut at every byte: 671 ways to die, all fine
```

### ৩. জায়গা পরিষ্কার (compaction)

একই key হাজারবার বদলালে file-এ হাজার লাইন, কাজে লাগে একটি। PostgreSQL-এর [VACUUM](./vacuum)-এর কথা মনে পড়ছে? এখানে নতুন file-এ শুধু জীবিতগুলো, তারপর এক ধাপে নাম বদল:

```python
def compact(db):
    fresh = LogDB(db.path + ".new")
    for key in list(db.where):
        fresh.set(key, db.get(key), commit=False)
    fresh.commit()
    os.replace(fresh.path, db.path)
    db.file.close()
    db.file, db.where = fresh.file, fresh.where

db = LogDB("busy.log")
for n in range(20_000):
    db.set(b"counter:%d" % (n % 100), b"%d" % n, commit=False)
db.commit()
before = os.path.getsize("busy.log")
compact(db)
print(before, "->", os.path.getsize("busy.log"), "bytes, last value:", db.get(b"counter:99"))
print("after a restart:", LogDB("busy.log").get(b"counter:99"), "keys:", len(LogDB("busy.log").where))
```

```text [আউটপুট]
526890 -> 2690 bytes, last value: b'19999'
after a restart: b'19999' keys: 100
```

### ৪. কত দ্রুত?

```python
import time

def per_second(work, times):
    began = time.perf_counter()
    for n in range(times):
        work(n)
    return f"{times / (time.perf_counter() - began):>9,.0f} a second"

db = LogDB("speed.log")
print("write, sync every time:", per_second(lambda n: db.set(b"k%d" % n, b"x" * 100), 300))
print("write, one commit     :", per_second(lambda n: db.set(b"k%d" % n, b"x" * 100, commit=False), 50_000))
print("read                  :", per_second(lambda n: db.get(b"k%d" % n), 50_000))
```

```text [নমুনা আউটপুট]
write, sync every time:       884 a second
write, one commit     :   286,232 a second
read                  :   514,114 a second
```

একই শিক্ষা, এবার নিজের database-এ: দামি অংশ লেখা নয়, **`fsync`**। আসল database-গুলো তাই একসাথে আসা কয়েকজনের commit এক `fsync`-এ করে (**group commit**)।

## যা এতে নেই

- **ক্রম।** "`a` থেকে `f` পর্যন্ত" পারে না, চিরকুট সাজানো নয়।
- **RAM-এর সীমা।** সব key memory-তে থাকতে হয়।
- **একসাথে অনেক লেখক, আর transaction।**

প্রথম দুটি সারাতে **LSM tree**, [পরের অধ্যায়ে](./build-lsm)।

## বলুন তো, কী ভাঙবে?

`compact`-এ `fresh.commit()` লাইনটি ভুলে গেলেন। সব test পাস করল। তাহলে?

::: details উত্তর দেখুন
`os.replace`-এর পর বিদ্যুৎ গেলে নতুন file-এর নাম আছে, কিন্তু তথ্য হয়তো disk-এ পৌঁছায়নি। পুরোনোটিও আর নেই। **সব** শেষ। সাধারণ test এটি ধরে না, কারণ process মরলেও Linux-এর memory-তে তথ্য থাকে। শুধু সত্যিকারের বিদ্যুৎ যাওয়া ধরে। (পুরো নিশ্চিত হতে folder-টিও `fsync` করতে হয়।)
:::

## সাধারণ ভুল

**১. Checksum ছাড়া।** আধা লেখা লাইনের দৈর্ঘ্যের ঘরে আবর্জনা থাকলে "পরের ২ GB পড়ো" ধরনের কাণ্ড।

**২. একই file-এ জায়গায় বদলানো।** মাঝপথে মরলে পুরোনো নেই, নতুনও নেই। শুধু শেষে জোড়া, বা নতুন file + `os.replace`।

**৩. নিজের database production-এ।** শেখার জন্য দারুণ। আসল কাজে RocksDB, SQLite, PostgreSQL, যাদের হাজার হাজার ঘণ্টা এমন কাটাকুটির পরীক্ষা গেছে।

## পাঁচ লাইনে সারাংশ

1. শুধু শেষে লেখা: দ্রুত আর নিরাপদ।
2. Memory-র চিরকুট বলে কোথায় আছে।
3. মোছাও একটি লেখা।
4. Checksum আধা লাইন ধরে।
5. Compaction জীবিতদের নতুন file-এ তোলে।

## নিজেকে যাচাই করুন

**১. ১ কোটি key, প্রতিটি ৩০ byte। চিরকুটে কত RAM?**

::: details উত্তর
C-তে লিখলে key + ঠিকানা + বাড়তি মিলে প্রায় ৭০-৮০ byte, মানে **১ GB**-র কম। Python-এর dict-এ কয়েক গুণ। মান যত বড়ই হোক, তা disk-এ।
:::

**২. Restart-এ পুরো file পড়তে হয়, ১০০ GB হলে?**

::: details উত্তর
কয়েক মিনিট। আসল Bitcask তাই compaction-এর সময় চিরকুটটিও একটি ছোট file-এ লিখে রাখে (hint file), আর খোলার সময় সেটি পড়ে।
:::

## হাতে-কলমে

Transaction যোগ করুন: `set_many({...})`, হয় সব, নয় কিছুই না, মাঝপথে কাটা গেলেও। (ইশারা: পুরো দলটি **এক** লাইনে।)

::: details সমাধান
```python
import json

class TxDB(LogDB):
    """One line of the log may hold many changes, so one checksum covers all of them."""
    def __init__(self, path):
        super().__init__(path)
        self.data = {}
        self.file.seek(0)
        while len(head := self.file.read(HEAD.size)) == HEAD.size:
            _, key_size, value_size = HEAD.unpack(head)
            self.file.read(key_size)
            self.data.update(json.loads(self.file.read(value_size)))

    def set_many(self, changes):
        self.append(b"", json.dumps(changes).encode())
        self.commit()
        self.data.update(changes)

from logdb import HEAD
bank = TxDB("bank.log")
bank.set_many({"Mitu": 100, "Bhola": 0})
bank.set_many({"Mitu": 30, "Bhola": 70})
whole = open("bank.log", "rb").read()
totals = set()
for cut in range(len(whole) + 1):
    open("cut.log", "wb").write(whole[:cut])
    totals.add(sum(TxDB("cut.log").data.values()))
print("possible totals after a crash:", totals)
```

```text [আউটপুট]
possible totals after a crash: {0, 100}
```

০ (কিছুই লেখা হয়নি) বা ১০০। কখনো ৩০ বা ১৭০ নয়। A আর D, আপনার নিজের হাতে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চিরকুটে কী লেখা থাকে?
- আধা লাইন কীভাবে ধরা পড়ে?
- Compaction-এর শেষ দুই ধাপের ক্রম কী, কেন?
