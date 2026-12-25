# ৬৩. Key-Value Store: Redis আর Dynamo-র ভেতরে

> **এই অধ্যায় শেষে পারবেন:** একটি database শূন্য থেকে নকশা করতে: এক যন্ত্রে না হারানো, আর অনেক যন্ত্রে ভাগ, copy ও মেরামত।
>
> **আগে জানা দরকার:** [Consistent hashing](./consistent-hashing), [Part 5-এর project](./part-5-review)

## গল্প দিয়ে শুরু

রিনার দোকানের সব বাকির হিসাব ভোলা কাকার মাথায়। জিজ্ঞেস করলে সঙ্গে সঙ্গে উত্তর। একদিন কাকার জ্বর, আর কেউ জানে না কে কত বাকি।

পরদিন থেকে নিয়ম: কাকা মাথায় রাখেন (দ্রুত), সাথে একটি খাতায় একের পর এক লেখেন (না হারানোর জন্য)। খাতা দেখে কেউ উত্তর দেন না, শুধু কাকা ভুলে গেলে পড়া হয়। এই খাতার নাম **WAL**।

## সহজ করে ভাবুন: মাথা, খাতা, আলমারি

```mermaid
flowchart LR
  P["put(k, v)"] --> W[WAL: খাতা, disk-এ শুধু যোগ]
  W --> M[Memtable: মাথা, RAM-এ সাজানো]
  M -->|ভরে গেলে| S[(SSTable: আলমারি, disk-এ সাজানো, আর বদলায় না)]
  G["get(k)"] --> M
  M -.না পেলে.-> S
```

**প্রশ্ন আর ধরে নেওয়া:** শুধু `get`, `put`, `delete`; প্রতি value ১০ KB-র নিচে; সব সময় চালু থাকা বেশি জরুরি, এক মুহূর্ত বাসি চলবে; এক যন্ত্রে ধরবে না।

## কোডে দেখি

### ১. এক যন্ত্রে: মরলেও মনে আছে

[Index অধ্যায়ে](./indexing) memtable আর SSTable দেখেছি। বাকি ছিল মরার পরে ফেরা:

```python
import json, os, zlib

class Store:
    def __init__(self, path):
        self.path, self.data = path, {}
        self._recover()
        self.log = open(path, "ab")

    def _recover(self):
        if not os.path.exists(self.path):
            return
        good = 0
        with open(self.path, "rb") as f:
            for line in f:
                check, _, body = line.rstrip(b"\n").partition(b" ")
                if not line.endswith(b"\n") or check != b"%08x" % zlib.crc32(body):
                    break
                key, value = json.loads(body)
                self._apply(key, value)
                good += len(line)
        os.truncate(self.path, good)

    def _apply(self, key, value):
        if value is None:
            self.data.pop(key, None)
        else:
            self.data[key] = value

    def put(self, key, value):
        body = json.dumps([key, value]).encode()
        self.log.write(b"%08x %s\n" % (zlib.crc32(body), body))
        self.log.flush()
        os.fsync(self.log.fileno())
        self._apply(key, value)

    def delete(self, key):
        self.put(key, None)

    def get(self, key):
        return self.data.get(key)

db = Store("shop.wal")
db.put("karim", 120)
db.put("mitu", 40)
db.put("karim", 90)
db.delete("mitu")
db.log.close()

with open("shop.wal", "ab") as f:
    f.write(b'5d1a0c22 ["bhola", 9')

again = Store("shop.wal")
print(again.data, "| lines kept:", len(open("shop.wal").readlines()))
```

```text [আউটপুট]
{'karim': 90} | lines kept: 4
```

তিনটি জিনিস লক্ষ্য করুন:

- **আগে খাতা, তারপর মাথা।** উল্টো হলে "হয়েছে" বলার পরে হারাতে পারে।
- `fsync` ছাড়া লেখা থাকে অপারেটিং সিস্টেমের RAM-এ, বিদ্যুৎ গেলে উধাও। `fsync` ধীর, তাই আসল database অনেকগুলো লেখা একসাথে করে (**group commit**)।
- বিদ্যুৎ গেছে লেখার **মাঝখানে**, শেষ লাইন আধখানা। Checksum মেলেনি, তাই ফেলে দেওয়া হলো। সেটি তো কাউকে "হয়েছে" বলাও হয়নি।

### ২. খাতা অনন্তকাল বাড়বে না

`karim` হাজারবার বদলালে খাতায় হাজার লাইন, অথচ দরকার শেষেরটি। উপায়: এখনকার অবস্থার একটি ছবি (**snapshot**) লিখে খাতা নতুন করে শুরু। লেখা হোক **নতুন ফাইলে**, শেষে এক লাফে নাম বদল:

```python
def compact(store):
    small = store.path + ".new"
    if os.path.exists(small):
        os.remove(small)
    copy = Store(small)
    for key, value in store.data.items():
        copy.put(key, value)
    copy.log.close()
    store.log.close()
    os.replace(small, store.path)
    store.log = open(store.path, "ab")

for n in range(200):
    again.put("karim", n)
before = os.path.getsize("shop.wal")
compact(again)
again.put("rina", 5)
print(before, "->", os.path.getsize("shop.wal"), "bytes", Store("shop.wal").data)
```

```text [আউটপুট]
4783 -> 45 bytes {'karim': 199, 'rina': 5}
```

`os.replace` হয় পুরো হয়, নয় একদম হয় না। মাঝপথে মরলে পুরোনো ফাইল অক্ষত।

Redis-এর **AOF** (খাতা) আর **RDB** (ছবি) ঠিক এই দুটি।

### ৩. অনেক যন্ত্রে

[Part 5-এর project](./part-5-review)-এ বাকিটা বানিয়ে ফেলেছেন। এক টেবিলে:

| সমস্যা | উপায় | কোথায় |
| --- | --- | --- |
| কোন key কোথায় | Consistent hashing | [অধ্যায় ২০](./consistent-hashing) |
| একজন মরলে | N জনের কাছে copy | [অধ্যায় ১৮](./replication) |
| কতজন হ্যাঁ বললে "হয়েছে" | Quorum, R + W > N | [অধ্যায় ২৮](./consistency) |
| দুজন একসাথে লিখলে | Version বা vector clock | [অধ্যায় ২৯](./clocks) |
| মালিক সাময়িক মৃত | Hinted handoff | [Project](./part-5-review) |
| অনেকদিন মৃত ছিল | Merkle tree | এখানে |
| কে বেঁচে আছে | Gossip | এখানে |

### ৪. Merkle tree: কোথায় অমিল, অল্প কথায়

দুই copy-তে ১০ লাখ key, হয়তো তিনটি আলাদা। সব পাঠিয়ে মেলানো? না। Key-গুলোকে বালতিতে ভাগ করে hash, জোড়ায় জোড়ায় hash-এর hash, একদম ওপরে একটি:

```python
import hashlib

def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()[:12]

def merkle(data, buckets=256):
    rows = [[] for _ in range(buckets)]
    for key in sorted(data):
        rows[int(digest(key), 16) % buckets].append(f"{key}={data[key]}")
    level = [digest("|".join(r)) for r in rows]
    tree = [level]
    while len(level) > 1:
        level = [digest(level[i] + level[i + 1]) for i in range(0, len(level), 2)]
        tree.append(level)
    return tree[::-1]

def differences(a, b):
    compared, suspects = 0, [0]
    for depth in range(len(a)):
        compared += len(suspects)
        bad = [i for i in suspects if a[depth][i] != b[depth][i]]
        suspects = [child for i in bad for child in (2 * i, 2 * i + 1)]
    return bad, compared

left = {f"user{n}": n for n in range(20_000)}
right = dict(left, user77=0, user9000=1)
del right["user15000"]
bad, compared = differences(merkle(left), merkle(right))
print("buckets to repair:", len(bad), "of 256 | hashes compared:", compared)
print("nothing changed  :", differences(merkle(left), merkle(dict(left)))[1], "hash compared")
```

```text [আউটপুট]
buckets to repair: 3 of 256 | hashes compared: 31
nothing changed  : 1 hash compared
```

সব ঠিক থাকলে মাত্র **একটি** hash মিলিয়েই নিশ্চিন্ত। Git-ও এভাবেই দ্রুত বোঝে কোন ফোল্ডার বদলেছে।

### ৫. Gossip: কে বেঁচে আছে

সবাই যদি একজন প্রধানকে খবর দেয়, প্রধান মরলে সব শেষ। বদলে প্রতি সেকেন্ডে প্রত্যেকে **একজন** এলোমেলো সঙ্গীকে যা জানে বলে:

```python
import random

def rounds_until_everyone_knows(nodes, seed=5):
    rng, knows, rounds = random.Random(seed), {0}, 0
    while len(knows) < nodes:
        knows |= {rng.randrange(nodes) for _ in knows}
        rounds += 1
    return rounds

for nodes in (10, 100, 1_000, 10_000):
    print(f"{nodes:6} nodes: everyone knows after {rounds_until_everyone_knows(nodes)} rounds")
```

```text [আউটপুট]
    10 nodes: everyone knows after 4 rounds
   100 nodes: everyone knows after 13 rounds
  1000 nodes: everyone knows after 19 rounds
 10000 nodes: everyone knows after 23 rounds
```

হাজার গুণ বেশি node, অথচ সময় মাত্র কয়েক গুণ। মহল্লার গুজব কেন এত দ্রুত, তারও উত্তর এটিই।

## Interviewer-এর পরের প্রশ্ন

- **"Delete করলাম, আবার ফিরে এল!"** একটি মৃত node ফিরে তার পুরোনো copy ছড়িয়ে দিয়েছে। তাই delete মানে মোছা নয়, একটি **tombstone** ("এটি মৃত", version-সহ) লেখা, আর কয়েক দিন পরে সেটি ঝাড়া। আমাদের WAL-এ `null` ঠিক তা-ই।
- **"একটি key-তে সবাই?"** [Hot key](./cache-problems)। কাছের ছোট cache, বা key-টি কয়েক ভাগে।
- **"R আর W কত?"** N=3-এ সাধারণত ২, ২। বিশাল পড়া হলে R=1, W=3। লেখা কখনো ফেরাতে না চাইলে W=1, দাম হলো বাসি পড়া, আর সেই একজন তখনই মরলে লেখাটিও হারায়।

## বলুন তো, কী হারাবে?

`put` থেকে `os.fsync` লাইনটি তুলে দেওয়া হলো, "দশ গুণ দ্রুত"। (ক) program crash করল। (খ) পুরো যন্ত্রের বিদ্যুৎ গেল। কোনটিতে হারাবে?

::: details উত্তর দেখুন
**ক: হারাবে না।** `flush` ডেটা অপারেটিং সিস্টেমের হাতে দিয়েছে, program মরলেও OS লিখে ফেলবে। **খ: শেষ কয়েক সেকেন্ডের লেখা যেতে পারে**, আর গ্রাহককে "হয়েছে" বলা হয়ে গেছে। Redis-এ এই পছন্দটির নাম `appendfsync always / everysec / no`। তিন copy তিন জায়গায় থাকলে অনেকে `everysec` নেন, কারণ তিনটির বিদ্যুৎ একসাথে যাওয়া বিরল।
:::

## সাধারণ ভুল

**১. Checksum ছাড়া log।** আধখানা লাইন কখনো বৈধ দেখায় (`12` যেখানে ছিল `120`)। চুপচাপ ভুল, সবচেয়ে খারাপ রকম।

**২. জায়গায় ফাইল বদলানো।** মাঝপথে মরলে পুরোনোও নেই, নতুনও নেই। নতুন ফাইল, তারপর rename।

**৩. এক যন্ত্রের গল্প বাদ দিয়ে সোজা cluster।** Interviewer জিজ্ঞেস করবেনই, "এক node মরে উঠলে কী জানে?"

## পাঁচ লাইনে সারাংশ

1. আগে খাতা (WAL), তারপর মাথা (RAM)।
2. Checksum আধখানা লেখা ধরে।
3. খাতা ছোট করতে snapshot, আর rename।
4. Merkle tree অমিল খোঁজে, gossip খবর ছড়ায়।
5. Delete মানে tombstone।

## নিজেকে যাচাই করুন

**১. Redis আর এই design-এর পার্থক্য?**

::: details উত্তর
Redis সব ডেটা RAM-এ রাখে, তাই দ্রুত আর দামি। LSM store (RocksDB, Cassandra) বেশিরভাগ disk-এ রাখে।
:::

**২. Merkle-র ২৫৬ বালতি না হয়ে ১০ লাখ হলে?**

::: details উত্তর
অমিল আরও নিখুঁত, কিন্তু গাছ রাখতে আর বানাতে খরচ। মাঝামাঝি কিছু, key-সংখ্যা দেখে।
:::

**৩. Gossip-এ একজন ভুল করে "মৃত" ঘোষিত হলে?**

::: details উত্তর
সে নিজে শুনে বেশি version-সহ "আমি বেঁচে আছি" ছড়ায়। তাই কয়েকবার না শোনার আগে কাউকে মৃত ধরা হয় না।
:::

## হাতে-কলমে

`Store`-এ মেয়াদ (TTL) যোগ করুন: `put(key, value, expires=...)`, আর `get(key, now)` মেয়াদ শেষ হলে `None`।

::: details সমাধান
```python
class Expiring(Store):
    def put(self, key, value, expires=None):
        super().put(key, None if value is None else [value, expires])
    def get(self, key, now=0):
        entry = self.data.get(key)
        if entry is None:
            return None
        value, expires = entry
        if expires is not None and now >= expires:
            self.put(key, None)
            return None
        return value

cache = Expiring("cache.wal")
cache.put("otp", 4821, expires=60)
cache.put("name", "rina")
print(cache.get("otp", now=59), cache.get("otp", now=60), cache.get("name", now=999))
print(Expiring("cache.wal").data)
```

```text [আউটপুট]
4821 None rina
{'name': ['rina', None]}
```

মেয়াদের **মুহূর্তটি** লেখা, "আর কত সেকেন্ড" নয়। নাহলে restart-এর পরে প্রতিটি মেয়াদ নতুন করে শুরু হতো।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- WAL আগে কেন?
- Merkle tree কোন সমস্যা সারায়?
- Tombstone না থাকলে কী হয়?
