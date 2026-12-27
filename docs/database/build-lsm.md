# ৬১. নিজে বানাই: LSM tree

> **এই অধ্যায় শেষে পারবেন:** memtable, SSTable, Bloom filter আর compaction দিয়ে একটি LSM tree লিখতে, আর B-tree-র সঙ্গে তার তিনটি দরাদরি বোঝাতে।
>
> **আগে জানা দরকার:** [Log আর hash index](./build-log), [B-tree](./btree)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

ডাকপিয়ন সারাদিন চিঠি পান, এলোমেলো। প্রতিটির জন্য সঙ্গে সঙ্গে বিশাল আলমারির ঠিক জায়গায় দৌড়ালে সন্ধ্যা হবে না। তাই তিনি:

1. হাতের **ছোট ট্রেতে** সাজিয়ে রাখেন।
2. ট্রে ভরলে পুরোটা একটি **বান্ডিল** করে তাকে রাখেন, সাজানো অবস্থায়। বান্ডিলে আর কখনো হাত দেন না।
3. বান্ডিল অনেক হলে অবসরে কয়েকটি **মিলিয়ে** একটি বড় বান্ডিল।

চিঠি খুঁজতে? আগে ট্রে, তারপর নতুন বান্ডিল, তারপর পুরোনো।

## সহজ করে ভাবুন

**১. লেখা যায় WAL-এ আর memtable-এ (ট্রে)** → **২. ভরলে সাজিয়ে SSTable file (বান্ডিল)** → **৩. পড়া: memtable, তারপর নতুন থেকে পুরোনো SSTable** → **৪. প্রতিটি SSTable-এর দরজায় Bloom filter: "এখানে নেই"** → **৫. পেছনে compaction**

Cassandra, RocksDB, ScyllaDB, HBase, এদের সবার ভেতরে এটি। আর অনেক নতুন SQL database-এরও।

## কোডে দেখি

### ১. Bloom filter: "নিশ্চয়ই নেই" বলার যন্ত্র

বান্ডিল ২০টি হলে, যে চিঠি **নেই**, তার জন্য ২০টিই খুলতে হতো। Bloom filter খুব ছোট একটি bit-এর তালিকা। "নেই" বললে সত্যিই নেই। "আছে" বললে **হয়তো** আছে:

```python [lsm.py]
import bisect
import hashlib
import os
import struct

class Bloom:
    def __init__(self, keys, bits_per_key=10):
        self.size = max(64, len(keys) * bits_per_key)
        self.bits = bytearray(self.size // 8 + 1)
        for key in keys:
            for bit in self.places(key):
                self.bits[bit // 8] |= 1 << bit % 8

    def places(self, key):
        a, b = struct.unpack("<QQ", hashlib.blake2b(key, digest_size=16).digest())
        return [(a + n * b) % self.size for n in range(7)]

    def maybe(self, key):
        return all(self.bits[bit // 8] >> bit % 8 & 1 for bit in self.places(key))

DELETED = b"\x00deleted"

class SSTable:
    """A sorted file that never changes. Memory holds the Bloom filter and every 16th key."""
    def __init__(self, path, pairs):
        self.path, self.sparse, self.reads = path, [], 0
        with open(path + ".new", "wb") as file:
            for number, (key, value) in enumerate(pairs):
                if number % 16 == 0:
                    self.sparse.append((key, file.tell()))
                file.write(struct.pack("<HH", len(key), len(value)) + key + value)
            file.flush()
            os.fsync(file.fileno())
        os.replace(path + ".new", path)
        self.bloom = Bloom([key for key, _ in pairs])
        self.size = os.path.getsize(path)

    def rows(self, start=0):
        with open(self.path, "rb") as file:
            file.seek(start)
            while head := file.read(4):
                key_size, value_size = struct.unpack("<HH", head)
                yield file.read(key_size), file.read(value_size)

    def get(self, key):
        if not self.bloom.maybe(key):
            return None
        self.reads += 1
        at = bisect.bisect_right(self.sparse, key, key=lambda pair: pair[0]) - 1
        if at < 0:
            return None
        for found, value in self.rows(self.sparse[at][1]):
            if found >= key:
                return value if found == key else None

class LSM:
    def __init__(self, folder, limit=1000):
        self.folder, self.limit = folder, limit
        self.memory, self.tables, self.made, self.written = {}, [], 0, 0      # tables: the newest first
        os.makedirs(folder, exist_ok=True)

    def set(self, key, value):
        self.memory[key] = value                      # a real one writes to a WAL first, like chapter 60
        if len(self.memory) >= self.limit:
            self.flush()

    def delete(self, key):
        self.set(key, DELETED)                        # a tombstone, because older tables still have the key

    def new_table(self, pairs):
        self.made += 1
        table = SSTable(f"{self.folder}/{self.made:04}.sst", pairs)
        self.written += table.size
        return table

    def flush(self):
        if self.memory:
            self.tables.insert(0, self.new_table(sorted(self.memory.items())))
            self.memory = {}

    def get(self, key):
        value = self.memory.get(key)
        for table in self.tables:
            if value is not None:
                break
            value = table.get(key)
        return None if value == DELETED else value
```

```python
from lsm import LSM, Bloom

inside = [b"guest%d" % n for n in range(10_000)]
bloom = Bloom(inside)
wrong = sum(bloom.maybe(b"stranger%d" % n) for n in range(10_000))
print("missed:", sum(not bloom.maybe(key) for key in inside), "| wrong 'maybe':", f"{wrong / 100:.1f}%", "| size:", len(bloom.bits), "bytes")
```

```text [আউটপুট]
missed: 0 | wrong 'maybe': 0.9% | size: 12501 bytes
```

একটিও বাদ পড়েনি, ভুল "হয়তো" এক শতাংশের মতো, আর প্রতি key-তে মাত্র ১০ **bit**।

### ২. লেখা, পড়া, মোছা

```python
import random

dice = random.Random(3)
db, truth = LSM("data", limit=1000), {}
for n in range(20_000):
    key = b"guest%05d" % dice.randrange(8000)
    if dice.random() < 0.1:
        db.delete(key)
        truth.pop(key, None)
    else:
        value = b"visit %d" % n
        db.set(key, value)
        truth[key] = value

assert all(db.get(b"guest%05d" % n) == truth.get(b"guest%05d" % n) for n in range(8000))
print("tables:", len(db.tables), "| alive:", len(truth), "| the same as a dict: True")
for table in db.tables:
    table.reads = 0
for n in range(1000):
    db.get(b"stranger%d" % n)
print("1000 keys that do not exist opened", sum(table.reads for table in db.tables), "files, without Bloom:", 1000 * len(db.tables))
```

```text [আউটপুট]
tables: 18 | alive: 6619 | the same as a dict: True
1000 keys that do not exist opened 133 files, without Bloom: 18000
```

### ৩. Compaction: বান্ডিল মেলানো

সব টেবিল সাজানো, তাই একবার পাশাপাশি হেঁটেই মেলানো যায়। একই key কয়েকটিতে থাকলে **নতুনটি** থাকে, আর সব মিলিয়ে ফেললে কবরফলকও (tombstone) ফেলা যায়:

```python
import heapq
import os
from lsm import DELETED

def tagged(age, rows):
    for key, value in rows:
        yield key, age, value

def compact(db):
    streams = [tagged(age, table.rows()) for age, table in enumerate(db.tables)]
    merged, last = [], None
    for key, age, value in heapq.merge(*streams):         # for one key the smallest age, so the newest, comes first
        if key != last:
            last = key
            if value != DELETED:
                merged.append((key, value))
    old, db.tables = db.tables, [db.new_table(merged)]
    for table in old:
        os.remove(table.path)

db.flush()
before = sum(table.size for table in db.tables)
compact(db)
print("before:", before, "bytes, after:", db.tables[0].size, "bytes in", len(db.tables), "table")
assert all(db.get(b"guest%05d" % n) == truth.get(b"guest%05d" % n) for n in range(8000))
print("still right: True")
```

```text [আউটপুট]
before: 453171 bytes, after: 163900 bytes in 1 table
still right: True
```

### ৪. সীমা ধরে পড়া

```python
def between(db, start, end):
    layers = [sorted(db.memory.items()), *(table.rows() for table in db.tables)]
    streams = [tagged(age, layer) for age, layer in enumerate(layers)]
    last = None
    for key, age, value in heapq.merge(*streams):
        if key >= end:
            return
        if key != last:
            last = key
            if key >= start and value != DELETED:
                yield key, value

found = list(between(db, b"guest00010", b"guest00016"))
print(found == sorted((k, v) for k, v in truth.items() if b"guest00010" <= k < b"guest00016"), [key.decode() for key, _ in found])
```

```text [আউটপুট]
True ['guest00012', 'guest00013', 'guest00014', 'guest00015']
```

Log + hash যা পারত না, এটি পারে, কারণ সব সাজানো। (আসলটি `sparse` দেখে সোজা `start`-এর কাছে লাফ দেয়, আমাদেরটি শুরু থেকে হাঁটে।)

## তিন দরাদরি

```python
def cost(limit, every):
    db = LSM(f"cost{limit}-{every}", limit=limit)
    asked = 0
    for n in range(20_000):
        key, value = b"k%06d" % dice.randrange(10_000), b"x" * 50
        asked += len(key) + len(value) + 4
        db.set(key, value)
        if len(db.tables) >= every:
            compact(db)
    space = sum(table.size for table in db.tables)
    return f"written {db.written / asked:4.1f}x, tables to look in: up to {every:2}, on disk now {space // 1000:5} KB"

print("compact often :", cost(1000, 2))
print("compact rarely:", cost(1000, 12))
```

```text [আউটপুট]
compact often : written  6.0x, tables to look in: up to  2, on disk now   519 KB
compact rarely: written  1.3x, tables to look in: up to 12, on disk now   802 KB
```

- **Write amplification**: এক byte লিখতে আসলে কত byte।
- **Read amplification**: এক key খুঁজতে কত জায়গা।
- **Space amplification**: জীবিত তথ্যের কত গুণ জায়গা।

তিনটিই একসাথে কমানো যায় না। "ঘন ঘন মেলাও" পড়া দ্রুত করে, লেখা বাড়ায়। RocksDB-র `leveled` আর `universal` compaction এই দুই মেরু।

| | B-tree (PostgreSQL) | LSM (RocksDB, Cassandra) |
| --- | --- | --- |
| লেখা | এলোমেলো জায়গায়, page ধরে | সবসময় পরপর, খুব দ্রুত |
| পড়া | একটি পথ, নিশ্চিত | কয়েক জায়গা, Bloom filter বাঁচায় |
| পেছনের কাজ | VACUUM | compaction, হঠাৎ disk ব্যস্ত |
| মানায় | পড়া বেশি, মিশ্র | লেখা অনেক বেশি |

## বলুন তো, কেন?

LSM-এ ১০ লাখ সারি মোছার পর পরই পড়া **ধীর** হয়ে গেল, দ্রুত নয়। কেন?

::: details উত্তর দেখুন
মোছা মানে ১০ লাখ কবরফলক **লেখা**। সীমা ধরে পড়ার সময় প্রতিটি পুরোনো সারি আর তার ফলক দুটিই পেরোতে হয়, কিছু না দেখিয়ে। Compaction না হওয়া পর্যন্ত এমনই। তাই Cassandra-য় সময় ধরে পুরো টেবিল ফেলা (TTL + time window) মোছার চেয়ে ভালো।
:::

## সাধারণ ভুল

**১. কবরফলক তাড়াতাড়ি ফেলা।** কিছু বান্ডিল মেলানোর সময় ফলক ফেললে, না মেলানো পুরোনো বান্ডিল থেকে মৃত key **বেঁচে ওঠে**।

**২. Bloom filter-কে "আছে"-র প্রমাণ ভাবা।** সে শুধু "নেই"-এ নিশ্চিত।

**৩. বয়স (`age`) গুলিয়ে ফেলা।** `tagged`-কে আলাদা function না করে এক লাইনের generator লিখলে Python `age` পড়ে **পরে**, সবার বয়স এক হয়ে যায়, আর কখনো কখনো পুরোনো মান জেতে। এই পাতার প্রথম খসড়ায় ঠিক এই ভুলটিই ছিল। ধরেছে dict-এর সঙ্গে মেলানো ওই `assert`।

**৪. "LSM নতুন, তাই ভালো।"** পড়া-প্রধান সাধারণ app-এ B-tree সোজা আর নিশ্চিত।

## পাঁচ লাইনে সারাংশ

1. ট্রে, বান্ডিল, মেলানো।
2. SSTable সাজানো, আর কখনো বদলায় না।
3. Bloom filter অকারণ file খোলা বাঁচায়।
4. লেখা, পড়া, জায়গা: তিনটির দুটি বাছুন।
5. লেখা-প্রধান হলে LSM, মিশ্র হলে B-tree।

## নিজেকে যাচাই করুন

**১. Bloom filter থেকে একটি key মোছা যায় না কেন?**

::: details উত্তর
তার bit-গুলো অন্য key-রও হতে পারে। নিভিয়ে দিলে সেই অন্যটি "নিশ্চয়ই নেই" হয়ে যাবে, মানে ভুল। SSTable বদলায় না বলে এখানে মোছার দরকারই হয় না।
:::

**২. Memtable ভরার আগেই বিদ্যুৎ গেল?**

::: details উত্তর
আমাদের খেলনায় সব শেষ। আসলে প্রতিটি লেখা আগে WAL-এ যায়, আর খোলার সময় WAL থেকে memtable আবার বানানো হয়। SSTable লেখা শেষ হলে ওই WAL মোছা যায়।
:::

## হাতে-কলমে

WAL যোগ করুন, [আগের অধ্যায়ের](./build-log) `LogDB` দিয়ে নয়, দশ লাইনে। প্রমাণ করুন, flush ছাড়া নতুন করে খুললেও memtable ফিরে আসে।

::: details সমাধান
```python
class SafeLSM(LSM):
    def __init__(self, folder, limit=1000):
        super().__init__(folder, limit)
        path = f"{folder}/wal"
        if os.path.exists(path):
            for line in open(path):
                key, value = line.rstrip("\n").split(" ")
                self.memory[bytes.fromhex(key)] = bytes.fromhex(value)
        self.wal = open(path, "a")

    def set(self, key, value):
        self.wal.write(f"{key.hex()} {value.hex()}\n")
        self.wal.flush()                              # and os.fsync, before a real "done"
        super().set(key, value)

    def flush(self):
        super().flush()
        self.wal.truncate(0)                          # only after the table is safe on the disk

one = SafeLSM("safe")
one.set(b"tea", b"25")
one.set(b"bun", b"15")
one.delete(b"bun")
two = SafeLSM("safe")
print(two.get(b"tea"), two.get(b"bun"))
two.flush()
print("wal after the flush:", os.path.getsize("safe/wal"), "bytes")
```

```text [আউটপুট]
b'25' None
wal after the flush: 0 bytes
```

(পুরো database হতে খোলার সময় SSTable-এর তালিকাও পড়তে হবে। আসলগুলো তালিকাটি রাখে `MANIFEST` নামের একটি file-এ।)
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ডাকপিয়নের তিন ধাপ, technical নামসহ?
- Bloom filter-এর কোন উত্তরটি নিশ্চিত?
- তিন ধরনের amplification কী কী?
