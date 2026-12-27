# ৫০. Sharding: অনেক server-এ ভাগ

> **এই অধ্যায় শেষে পারবেন:** shard key বাছতে, hash আর bucket দিয়ে সারি ভাগ করতে, নতুন server যোগ করার সময় কত তথ্য সরে তা মাপতে, আর কেন এটি **শেষ** অস্ত্র তা বলতে।
>
> **আগে জানা দরকার:** [Partitioning](./partitioning), [Replication](./replication)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

দোকানে এত ভিড় যে একজন রিনা আর লিখে কুলান না। Replica দিয়ে লাভ নেই, সমস্যা **লেখায়**। তাই তিনটি শাখা: মিরপুর, বনানী, ধানমন্ডি। প্রতিটির নিজের খাতা।

লেখা তিন গুণ দ্রুত। কিন্তু এখন "আজ মোট কত বিক্রি?" জানতে তিন জায়গায় ফোন। আর মিরপুরের অতিথি বনানীতে এলে? "আপনার খাতা তো এখানে নেই।"

## সহজ করে ভাবুন

**Shard key** ঠিক করে কোন সারি কোথায়। ভালো key-র তিন গুণ:

1. **সমান ভাগ**: একজনের ঘাড়ে সব নয়।
2. **প্রায় সব query-তে থাকে**: এক জায়গায় গেলেই হয়।
3. **একসাথে বদলানো জিনিস একসাথে**: অতিথি, তাঁর অর্ডার, তাঁর টাকা, এক shard-এ।

## কোডে দেখি

শেখার জন্য তিনটি আলাদা database-ই আমাদের তিন server:

```bash
for n in 0 1 2; do
  docker exec db createdb -U postgres "shard$n"
  docker exec db psql -qU postgres "shard$n" -c "CREATE TABLE orders (id bigint PRIMARY KEY, guest_id int NOT NULL, taka int NOT NULL)" -c "CREATE INDEX ON orders (guest_id)"
done
```

### ১. সরাসরি ভাগশেষ, আর তার বিপদ

```python
import hashlib

def number(guest):
    return int.from_bytes(hashlib.sha256(str(guest).encode()).digest()[:8])

guests = range(100_000)
moved = sum(number(g) % 3 != number(g) % 4 for g in guests)
print(f"3 servers -> 4 servers with % : {moved / len(guests):.0%} of the guests move")
```

```text [আউটপুট]
3 servers -> 4 servers with % : 75% of the guests move
```

একটি server যোগ করতে চার ভাগের তিন ভাগ তথ্য সরাতে হবে!

### ২. মাঝে bucket

সমাধান: আগে **অনেক** ছোট বালতিতে (চিরকাল ১০২৪টি), তারপর বালতি কোন server-এ, তা একটি তালিকায়। নতুন server এলে শুধু কিছু বালতি সরে:

```python
from collections import Counter

BUCKETS = 1024

def bucket(guest):
    return number(guest) % BUCKETS

place = {b: b % 3 for b in range(BUCKETS)}                    # kept in a small table

def add_server(place, new):
    after, share = dict(place), BUCKETS // (len(set(place.values())) + 1)
    for _ in range(share):
        busiest = Counter(after.values()).most_common(1)[0][0]
        after[next(b for b, server in after.items() if server == busiest)] = new
    return after

bigger = add_server(place, 3)
moved = sum(place[bucket(g)] != bigger[bucket(g)] for g in guests)
print(f"with buckets: {moved / len(guests):.0%} move, and now: {sorted(Counter(bigger[bucket(g)] for g in guests).items())}")
```

```text [আউটপুট]
with buckets: 25% move, and now: [(0, 25027), (1, 25172), (2, 24730), (3, 25071)]
```

ঠিক চার ভাগের এক ভাগ, যতটুকু না সরালেই নয়। ([Consistent hashing](/system-design/consistent-hashing) একই সমস্যার আরেক সমাধান।)

### ৩. একজনের প্রশ্ন, সবার প্রশ্ন

```python
import psycopg

shards = [psycopg.connect(f"postgresql://postgres:secret@localhost/shard{n}", autocommit=True) for n in range(3)]

def home(guest):
    return shards[place[bucket(guest)]]

for order in range(3000):
    guest = order % 500
    home(guest).execute("INSERT INTO orders VALUES (%s, %s, %s)", [order, guest, 10 + order % 90])
home(42).execute("INSERT INTO orders SELECT n, 42, 10 FROM generate_series(10001, 11000) n")      # guest 42 buys a lot of tea

print("one guest, one shard:", home(42).execute("SELECT count(*), sum(taka) FROM orders WHERE guest_id = 42").fetchone())
parts = [db.execute("SELECT count(*), sum(taka), avg(taka) FROM orders").fetchone() for db in shards]
print("every shard answers: ", [(part[0], int(part[1])) for part in parts])
print("total:", sum(p[0] for p in parts), "average:", round(sum(p[1] for p in parts) / sum(p[0] for p in parts), 2),
      "wrong average:", round(sum(p[2] for p in parts) / 3, 2))
```

```text [আউটপুট]
one guest, one shard: (1006, 10252)
every shard answers:  [(1062, 57708), (966, 52320), (1972, 62572)]
total: 4000 average: 43.15 wrong average: 46.74
```

অতিথি ৪২ একাই এক shard ভারী করে দিয়েছেন। যোগফল জোড়া যায়, **গড় জোড়া যায় না**। যোগ আর সংখ্যা আলাদা এনে শেষে ভাগ। আর এমন "সবাইকে জিজ্ঞেস" query-র গতি ঠিক করে সবচেয়ে **ধীর** shard।

### ৪. যা হারালেন

```python
for problem in ("a JOIN between two shards", "a foreign key to another shard", "UNIQUE over every shard", "one transaction over two shards"):
    print("-", problem)
```

```text [আউটপুট]
- a JOIN between two shards
- a foreign key to another shard
- UNIQUE over every shard
- one transaction over two shards
```

প্রতিটির ব্যবস্থা এখন **আপনার**: ছোট, কম বদলানো টেবিল (মেনু) সব shard-এ কপি। Id-তে [UUIDv7](./keys)। আর দুই shard-এ টাকা পাঠাতে [saga](/system-design/distributed-transactions), ধাপে ধাপে, ফেরানোর উপায়সহ।

## তার আগে যা যা

**১. Index আর query ঠিক** → **২. বড় যন্ত্র** → **৩. cache** → **৪. পড়া replica-য়** → **৫. ভারী টেবিল বা কাজ আলাদা database-এ** → **৬. partition** → **৭. তারপর shard**

একটি ভালো আধুনিক server সেকেন্ডে হাজার হাজার transaction নেয়। বেশির ভাগ কোম্পানি ৫ নম্বরেই থামে, সারা জীবন।

লাগলে নিজে না লিখে তৈরি জিনিস: **Citus** (PostgreSQL extension), **Vitess** (MySQL), বা শুরু থেকেই ভাগ করা SQL (CockroachDB, YugabyteDB, Spanner)।

## বলুন তো, shard key?

(ক) Chat app: `message_id`, `chat_id`, না `sender_id`? (খ) SaaS দোকান। (গ) `created_at`-এর দিন ধরে।

::: details উত্তর দেখুন
**ক: `chat_id`।** Chat খুললে সব বার্তা এক জায়গায়। (কোটি সদস্যের দল হলে আলাদা ব্যবস্থা।)
**খ: `shop_id`।** এক দোকানের সব এক shard-এ, join আর transaction-ও চলে।
**গ: খারাপ।** আজকের সব লেখা **এক** shard-এ, বাকিরা বসে।
:::

## সাধারণ ভুল

**১. বছর দুই আগেই shard।** "একদিন তো বড় হব।" ততদিন প্রতিটি feature দ্বিগুণ কঠিন। শুধু প্রস্তুতি রাখুন: সব টেবিলে `shop_id`।

**২. তারকা অতিথি (hot key)।** একজন বিক্রেতা একাই অর্ধেক অর্ডার। Hash তাঁকে ভাঙতে পারে না। তাঁর জন্য আলাদা shard, বা key-তে বাড়তি অংশ।

**৩. Backup আর migration ভুলে যাওয়া।** ১৬টি shard মানে ১৬টি backup, ১৬ জায়গায় migration, যার ৩ নম্বরটি ব্যর্থ হতে পারে।

## পাঁচ লাইনে সারাংশ

1. Shard লেখার ক্ষমতা বাড়ায়, আর জটিলতাও।
2. Key: সমান ভাগ, query-তে থাকে, একসাথের জিনিস একসাথে।
3. অনেক bucket, তারপর bucket থেকে server।
4. গড় জোড়া যায় না, যোগ আর সংখ্যা আনুন।
5. শেষ অস্ত্র, প্রথম নয়।

## নিজেকে যাচাই করুন

**১. Email দিয়ে login, কিন্তু shard key `user_id`। কোথায় খুঁজবেন?**

::: details উত্তর
একটি ছোট আলাদা তালিকা: `email → user_id` (নিজেই email ধরে shard করা যায়)। নইলে প্রতিটি login-এ সব shard-এ প্রশ্ন।
:::

**২. একটি বালতি চালু অবস্থায় কীভাবে সরাবেন?**

::: details উত্তর
কপি শুরু, পাশাপাশি নতুন বদলগুলোও পাঠানো (logical replication), তাল মিললে এক মুহূর্ত ওই বালতির লেখা থামিয়ে তালিকা বদল, তারপর পুরোনোটি মোছা। এক বালতি করে, তাই থামাটাও খুব ছোট।
:::

## হাতে-কলমে

"সবচেয়ে বড় ৫টি অর্ডার" সব shard মিলিয়ে আনুন, প্রতিটি থেকে মাত্র ৫টি করে এনে। প্রমাণ করুন উত্তর ঠিক।

::: details সমাধান
```python
import heapq

TOP = "SELECT taka, id FROM orders ORDER BY taka DESC, id DESC LIMIT 5"
lists = [db.execute(TOP).fetchall() for db in shards]
best = [row for row, _ in zip(heapq.merge(*lists, reverse=True), range(5))]
everything = sorted((row for db in shards for row in db.execute("SELECT taka, id FROM orders")), reverse=True)[:5]
print(best)
print("same as reading everything:", best == everything, "| rows sent:", sum(map(len, lists)))
for db in shards:
    db.close()
```

```text [আউটপুট]
[(99, 2969), (99, 2879), (99, 2789), (99, 2699), (99, 2609)]
same as reading everything: True | rows sent: 15
```

সবচেয়ে বড় ৫টির কেউ তাঁর নিজের shard-এর প্রথম ৫-এর বাইরে থাকতে পারেন না। তাই ১৫টি সারিই যথেষ্ট।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ভালো shard key-র তিন গুণ?
- Bucket না থাকলে নতুন server যোগ করা এত দামি কেন?
- Shard-এর আগে কোন ছয়টি কাজ?
