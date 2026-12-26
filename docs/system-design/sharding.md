# ১৯. Sharding: খাতা ভাগ করা

> **এই অধ্যায় শেষে পারবেন:** একটি ভালো shard key বাছতে, খারাপ key-র hot spot দেখাতে, আর ভাগ করার পর কী কী কঠিন হয়ে যায় বলতে।
>
> **আগে জানা দরকার:** [Replication](./replication)

## গল্প দিয়ে শুরু

রিনার এখন ৫০ লাখ গ্রাহক। একটি খাতায় লেখার জায়গাই নেই, আর যত copy-ই করুন, **প্রতিটিতে সব লিখতে হয়**। এবার খাতাটিই ভাগ করতে হবে।

প্রথম চেষ্টা: নামের প্রথম অক্ষর ধরে ২৬টি খাতা। এক মাস পরে "M" খাতা উপচে পড়ছে (Md. আর Mst.!), আর "X" খাতা ফাঁকা। ভাগ করা সহজ, **সমান** ভাগ করা কঠিন।

## সহজ করে ভাবুন: ভাগের তিন নিয়ম

| নিয়ম | উদাহরণ | ভালো | খারাপ |
| --- | --- | --- | --- |
| Range | A–F, G–M… বা তারিখ ধরে | "মার্চের অর্ডার" এক জায়গায় | আজকের সব লেখা শেষ shard-এ |
| Hash | `hash(user_id) % 4` | প্রায় সমান ভাগ | Range খোঁজা সব shard-এ |
| Directory | আলাদা খাতায় "কে কোথায়" | যেমন খুশি সরানো যায় | ওই খাতাটিই দুর্বল জায়গা |

**Partitioning** মানে এক database-এর ভেতরে টেবিল ভাগ (যেমন মাস ধরে)। **Sharding** মানে আলাদা machine-এ ভাগ। আগে প্রথমটি, পরে দ্বিতীয়টি।

## কোডে দেখি

### ১. Range বনাম hash

```python
import zlib
from collections import Counter

names = ["Md. Karim", "Md. Rahim", "Mst. Rina", "Mitu", "Md. Salam", "Bhola", "Md. Jamal", "Tania"]

def by_letter(name):
    return "A-H" if name[0] < "I" else "I-P" if name[0] < "Q" else "Q-Z"

def by_hash(key, shards=4):
    return zlib.crc32(str(key).encode()) % shards

print("by letter:", dict(Counter(map(by_letter, names))))
print("by hash  :", dict(sorted(Counter(by_hash(f"user{n}") for n in range(100_000)).items())))
```

```text [আউটপুট]
by letter: {'I-P': 6, 'A-H': 1, 'Q-Z': 1}
by hash  : {0: 24999, 1: 25001, 2: 24999, 3: 25001}
```

Hash-এ লাখজন প্রায় সমান চার ভাগ।

### ২. Shard key: সবচেয়ে বড় সিদ্ধান্ত

অর্ডারের টেবিল ভাগ করব। কোন কলাম ধরে?

```python
import random

rng = random.Random(2)
orders = [{"id": n, "user": rng.randrange(1000), "day": 100, "shop": rng.choices(range(50), [200] + [1] * 49)[0]}
          for n in range(20_000)]

def report(key):
    load = Counter(by_hash(o[key]) for o in orders)
    mitu = {by_hash(o[key]) for o in orders if o["user"] == 7}
    print(f"{key:5} busiest shard holds {max(load.values()) / len(orders):.0%}, user 7's orders are on {len(mitu)} shard(s)")

for key in ("day", "shop", "id", "user"):
    report(key)
```

```text [আউটপুট]
day   busiest shard holds 100%, user 7's orders are on 1 shard(s)
shop  busiest shard holds 85%, user 7's orders are on 2 shard(s)
id    busiest shard holds 25%, user 7's orders are on 4 shard(s)
user  busiest shard holds 25%, user 7's orders are on 1 shard(s)
```

- `day`: আজকের সব লেখা **এক** shard-এ, বাকিরা ঘুমায়
- `shop`: একটি বিশাল দোকান থাকলে তার shard ডোবে (**hot spot**)
- `id`: সমান, কিন্তু একজনের অর্ডার দেখতে সব shard-এ যেতে হয়
- `user`: সমান, **আর** একজনের সব এক জায়গায়

ভালো key-র তিন গুণ: **অনেক রকম মান**, **সমান ছড়ায়**, আর **সবচেয়ে ঘন ঘন প্রশ্নটি এক shard-এ থাকে**।

### ৩. যা হারালেন

```python
shards = [[] for _ in range(4)]
for o in orders:
    shards[by_hash(o["user"])].append(o)

def orders_of(user):
    return len([o for o in shards[by_hash(user)] if o["user"] == user]), "1 shard asked"

def biggest_shop():
    total = Counter()
    for shard in shards:
        total.update(o["shop"] for o in shard)
    return total.most_common(1)[0], f"{len(shards)} shards asked"

print(orders_of(7))
print(biggest_shop())
```

```text [আউটপুট]
(24, '1 shard asked')
((0, 16003), '4 shards asked')
```

দ্বিতীয়টির নাম **scatter-gather**: সবাইকে জিজ্ঞেস, তারপর মেলানো। সবচেয়ে ধীর shard-এর সমান ধীর ([tail latency](./latency-throughput) মনে আছে?)। আরও যা কঠিন হলো:

- দুই shard-এর মধ্যে **join** আর **transaction** ([অধ্যায় ৩২](./distributed-transactions))
- সব জায়গায় অনন্য id ([অধ্যায় ৬২](./unique-id))
- প্রতিটি migration, backup, পাহারা এখন চার গুণ

### ৪. একজন তারকা

Key ভালো, তবু এক গ্রাহকের লাখ লাখ ঘটনা। তার key-তে একটু নুন মেশান:

```python
def spread(user, event, pieces=8):
    return by_hash(f"{user}#{event % pieces}")

star = Counter(by_hash("star") for _ in range(8000))
salted = Counter(spread("star", n) for n in range(8000))
print("star:", dict(star))
print("salted:", dict(sorted(salted.items())))
```

```text [আউটপুট]
star: {0: 8000}
salted: {0: 2000, 1: 2000, 2: 2000, 3: 2000}
```

লেখা ছড়াল, বদলে তার জিনিস পড়তে ৮ ভাগ মেলাতে হয়। তাই শুধু **তারকাদের** জন্য।

### ৫. Shard বাড়ানো

৪ থেকে ৫ করলে `hash % n`-এ প্রায় সব ডেটা সরাতে হয়। দুটি সমাধান: [অধ্যায় ২০](./consistent-hashing), অথবা শুরুতেই অনেক **ছোট ভাগ**:

```python
def bucket(key):
    return zlib.crc32(str(key).encode()) % 1024

owner4 = {b: b % 4 for b in range(1024)}
owner5 = {b: (4 if b % 5 == 4 else b % 4) for b in range(1024)}
users = range(50_000)
print(f"hash % n   : {sum(by_hash(u, 4) != by_hash(u, 5) for u in users) / 50_000:.0%} of users move")
print(f"1024 buckets: {sum(owner4[bucket(u)] != owner5[bucket(u)] for u in users) / 50_000:.0%} of users move")
```

```text [আউটপুট]
hash % n   : 80% of users move
1024 buckets: 20% of users move
```

মানুষ → বালতি কখনো বদলায় না, শুধু বালতি → machine বদলায়। Redis Cluster (১৬,৩৮৪টি slot) আর বেশির ভাগ বড় system এভাবেই।

## আগে কি সত্যিই দরকার?

Shard করার আগে এই তালিকা শেষ করুন, প্রতিটি সস্তা আর ফেরানো যায়:

1. ঠিক [index](./indexing), ধীর query সারানো
2. Cache আর read replica
3. বড় machine
4. পুরোনো ডেটা আলাদা (archive), মাস ধরে partition
5. আলাদা কাজের টেবিল আলাদা database-এ (functional split: অর্ডার এক জায়গায়, log আরেক জায়গায়)

তারপরও **লেখা** না ধরলে, তখন shard। এটি একমুখী দরজা, ফেরা খুব কঠিন।

## বলুন তো, Shard key কী হবে?

(ক) Chat-এর মেসেজ। (খ) অনেক কোম্পানি ব্যবহার করে এমন হিসাবের software। (গ) URL shortener।

::: details উত্তর দেখুন
ক: **conversation id**, কারণ প্রশ্ন সব সময় "এই কথোপকথনের শেষ ৫০টি"। Sender ধরলে এক chat দুই shard-এ। খ: **company id** (tenant), বিশাল কোম্পানি হলে তার নিজের shard। গ: **short code**, সমান ছড়ায়, আর প্রতিটি পড়া ঠিক এক shard-এ।
:::

## সাধারণ ভুল

**১. Python-এর `hash()` দিয়ে shard বাছা।** String-এর `hash()` প্রতিবার program চালালে বদলায়! `zlib.crc32`, `hashlib` বা murmur-এর মতো স্থির hash।

**২. যে মান বদলায় তাকে key বানানো (যেমন শহর)।** বদলালে সারিটি এক machine থেকে আরেকটিতে সরাতে হবে। স্থির জিনিস বাছুন।

**৩. বেশি তাড়াতাড়ি shard।** ৫০ GB-র database-এ দরকার নেই। এক machine কয়েক TB অনায়াসে সামলায়।

## পাঁচ লাইনে সারাংশ

1. Replica পড়া ভাগ করে, shard লেখা আর জায়গা ভাগ করে।
2. Key: অনেক মান, সমান ছড়ায়, প্রধান প্রশ্ন এক shard-এ।
3. Range-এ hot spot, hash-এ range-খোঁজা কঠিন।
4. ভাগের পরে join, transaction, id সব কঠিন।
5. Shard সবার শেষে, বালতি অনেক, machine কম।

## নিজেকে যাচাই করুন

**১. Shard আর replica একসাথে?**

::: details উত্তর
প্রায় সব সময়। প্রতিটি shard-এর নিজের leader আর দুটি follower।
:::

**২. Shard-দের খবর কে রাখে?**

::: details উত্তর
তিন উপায়: client library, মাঝে একটি proxy (Vitess), অথবা node-রা নিজেরাই পথ দেখায় (Cassandra, Redis Cluster)।
:::

**৩. Secondary index-এর কী হয়?**

::: details উত্তর
হয় প্রতি shard-এ নিজের (পড়তে সবাইকে জিজ্ঞেস), নয় আলাদা ভাগ করা global index (লিখতে দুই shard)।
:::

## হাতে-কলমে

`orders`-কে `shop` ধরে ভাগ রাখতেই হবে, কিন্তু দোকান ০ বিশাল। শুধু দোকান ০-কে ৮ ভাগ করুন, আর সবচেয়ে ব্যস্ত shard-এর ভার আগে-পরে দেখান।

::: details সমাধান
```python
def shop_shard(o):
    if o["shop"] == 0:
        return by_hash(f"0#{o['id'] % 8}")
    return by_hash(o["shop"])

before = Counter(by_hash(o["shop"]) for o in orders)
after = Counter(shop_shard(o) for o in orders)
print(f"busiest shard: {max(before.values()) / 20_000:.0%} -> {max(after.values()) / 20_000:.0%}")
```

```text [আউটপুট]
busiest shard: 85% -> 26%
```

নিখুঁত ২৫% নয়, কারণ মাত্র ৮টি টুকরো চার shard-এ। টুকরো বাড়ালে আরও সমান, আর পড়তে আরও বেশি মেলানো।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ভালো shard key-র তিন গুণ?
- Scatter-gather কেন ধীর?
- Shard করার আগে কী কী করবেন?
