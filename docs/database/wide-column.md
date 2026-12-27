# ৫৬. Wide column: Cassandra আর DynamoDB

> **এই অধ্যায় শেষে পারবেন:** partition key আর clustering key দিয়ে টেবিল ভাবতে, "আগে query, পরে টেবিল" নিয়মে নকশা করতে, আর quorum-এর অঙ্ক কষতে।
>
> **আগে জানা দরকার:** [Sharding](./sharding)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

ডাকঘরে হাজার খোপ, প্রতিটি **এলাকার** একটি। খোপের ভেতরে চিঠি তারিখ ধরে সাজানো। "মিরপুর ১০-এর গত সপ্তাহের চিঠি?" এক খোপ, এক টান। শত ডাকঘর যোগ করলেও এমনই দ্রুত।

"যত চিঠিতে লাল টিকিট?" ডাকপিয়ন হাসলেন: "সব খোপ খুলতে হবে। **পারব না।**"

## সহজ করে ভাবুন

এমন database একটিই চালাকি করে, আর অসাধারণ ভালো করে:

- **Partition key** (এলাকা): কোন server-এর কোন খোপে। Hash দিয়ে।
- **Clustering key** (তারিখ): খোপের ভেতরে ক্রম।

যে query partition key বলে, সে যত তথ্যই হোক একই গতি। যে বলে না, তাকে সাধারণত **না-ই** করে দেয়।

কারা: **Cassandra**, **ScyllaDB** (নিজে চালান), **DynamoDB** (AWS), **Bigtable** (Google)।

## কোডে দেখি

Cassandra চালাতে কয়েক GB memory লাগে। তাই আগে ভাষাটি পড়ি, তারপর ভেতরটা নিজে বানাই।

### ১. CQL: চেনা চেহারা, অচেনা নিয়ম

```sql [চালাবেন না]
CREATE TABLE messages (
  room    text,
  sent_at timeuuid,
  sender  text,
  body    text,
  PRIMARY KEY ((room), sent_at)              -- (partition key), clustering key
) WITH CLUSTERING ORDER BY (sent_at DESC);

SELECT * FROM messages WHERE room = 'tea-lovers' LIMIT 50;      -- one drawer, already sorted
SELECT * FROM messages WHERE sender = 'Mitu';                   -- refused: which drawer?
```

`JOIN` নেই। Foreign key নেই। `WHERE`-এ খুশিমতো ঘর নেই।

### ২. আগে প্রশ্ন, পরে টেবিল

SQL-এ আগে তথ্য গোছান, পরে যেকোনো প্রশ্ন। এখানে উল্টো: **প্রতিটি প্রশ্নের জন্য একটি টেবিল**, একই তথ্য কয়েকবার লেখা:

| প্রশ্ন | টেবিল |
| --- | --- |
| একটি ঘরের শেষ ৫০ বার্তা | `messages_by_room ((room), sent_at)` |
| একজনের পাঠানো বার্তা | `messages_by_sender ((sender), sent_at)` |
| একজনের ঘরগুলো | `rooms_by_member ((member), room)` |

এক বার্তা, দুই-তিনটি লেখা। লেখা এখানে সস্তা, কারণ ভেতরে **LSM tree** ([অধ্যায় ৬১](./build-lsm)-তে নিজে বানাব)।

### ৩. ভেতরটা নিজে বানাই

পাঁচ server, প্রতিটি তথ্য তিন কপি:

```python
import bisect
import hashlib

class Server:
    def __init__(self, name):
        self.name, self.up, self.drawers = name, True, {}

    def put(self, partition, order, value, stamp):
        rows = self.drawers.setdefault(partition, [])
        at = bisect.bisect_left(rows, order, key=lambda row: row[0])
        if at < len(rows) and rows[at][0] == order:
            if stamp > rows[at][2]:                      # the last write wins
                rows[at] = (order, value, stamp)
        else:
            rows.insert(at, (order, value, stamp))

class Cluster:
    def __init__(self, servers=5, copies=3):
        self.servers, self.copies, self.clock = [Server(f"s{n}") for n in range(servers)], copies, 0

    def homes(self, partition):
        first = int.from_bytes(hashlib.sha256(partition.encode()).digest()[:4]) % len(self.servers)
        return [self.servers[(first + n) % len(self.servers)] for n in range(self.copies)]

    def write(self, partition, order, value, need):
        self.clock += 1
        alive = [server for server in self.homes(partition) if server.up]
        for server in alive:
            server.put(partition, order, value, self.clock)
        return len(alive) >= need

    def read(self, partition, order, need, avoid=()):
        answers = [row for server in [s for s in self.homes(partition) if s.up and s not in avoid][:need]
                   for row in server.drawers.get(partition, []) if row[0] == order]
        return max(answers, key=lambda row: row[2])[1] if answers else None

cluster = Cluster()
homes = cluster.homes("tea-lovers")
print("tea-lovers lives on", [server.name for server in homes])
print("write, need 2 of 3:", cluster.write("tea-lovers", 1, "hello", need=2))
homes[0].up = False
print("one server is down:", cluster.write("tea-lovers", 1, "hello again", need=2))
homes[0].up = True
print("read from 1:", cluster.read("tea-lovers", 1, need=1))
print("read from 2:", cluster.read("tea-lovers", 1, need=2))
```

```text [আউটপুট]
tea-lovers lives on ['s0', 's1', 's2']
write, need 2 of 3: True
one server is down: True
read from 1: hello
read from 2: hello again
```

ফিরে আসা server পুরোনো কথা জানে। একজনকে জিজ্ঞেস করলে পুরোনো উত্তর পেতে পারেন, দুজনকে করলে **নতুনটি থাকবেই**, কারণ:

```text
R + W > N        পড়া ২ + লেখা ২ > কপি ৩      → অন্তত একজন দুই দলেই আছেন
```

একে বলে **quorum**। `ONE` দ্রুত, একটু পুরোনো হতে পারে। `QUORUM` ঠিক, একটু ধীর। **প্রতি query-তে** বাছা যায়।

### ৪. গরম খোপ

```python
from collections import Counter

def load(key):
    where = Counter()
    for n in range(10_000):
        where[cluster.homes(key(n))[0].name] += 1
    return sorted(where.values(), reverse=True)

print("partition = today        ", load(lambda n: "2026-04-01"))
print("partition = room         ", load(lambda n: f"room{n % 300}"))
print("partition = today + 0..19", load(lambda n: f"2026-04-01#{n % 20}"))
```

```text [আউটপুট]
partition = today         [10000]
partition = room          [2495, 2278, 1866, 1764, 1597]
partition = today + 0..19 [2500, 2500, 2000, 1500, 1500]
```

শুধু তারিখ ধরে ভাগ করলে আজকের সব লেখা একজনের ঘাড়ে, বাকি চারজন বসে। তৃতীয়টি একটি কৌশল: এক দিনকে ২০ টুকরো। পড়ার সময় ২০টিই পড়তে হয়, এটিই তার দাম।

## কখন, কখন নয়

**হ্যাঁ:** সেকেন্ডে লাখ লেখা, প্রশ্নগুলো আগে থেকে জানা আর অল্প, কখনো থামা চলবে না, কয়েক অঞ্চলে ছড়ানো। Sensor, chat, খবরের ধারা।

**না:** প্রশ্ন প্রতি সপ্তাহে বদলায়, রিপোর্ট লাগে, বা তথ্য কয়েকশো GB-র কম। PostgreSQL সেখানে সব দিক থেকে সোজা।

**DynamoDB** বিশেষ: চালানোর কেউ লাগে না, ছোট serverless app-এ দাম কম। কিন্তু সেই একই নকশার নিয়ম, আর নতুন প্রশ্ন এলে নতুন index (GSI)।

## বলুন তো, key কী?

ট্রাকের অবস্থান, প্রতি ৫ সেকেন্ডে। প্রশ্ন: "এই ট্রাক আজ কোথায় কোথায় গেছে?"

::: details উত্তর দেখুন
Partition: **`(truck_id, day)`**, clustering: `time`। শুধু `truck_id` দিলে খোপ চিরকাল বাড়ে (দিনে ১৭ হাজার সারি, বছরে ৬০ লাখ)। দিন যোগ করলে প্রতিটি খোপ ছোট, আর প্রশ্নটিও এক খোপেই।
:::

## সাধারণ ভুল

**১. SQL-এর নকশা হুবহু এনে `ALLOW FILTERING`।** Test-এ চলে, production-এ সব খোপ খোলে।

**২. অনেক মোছা।** মোছা মানে একটি কবরফলক (tombstone) **লেখা**। Queue হিসেবে ব্যবহার করলে পড়ার সময় হাজার ফলক পেরোতে হয়।

**৩. "শেষ লেখা জেতে" ভুলে যাওয়া।** দুজন একসাথে গোনা বাড়ালে একজনেরটি হারায়, error ছাড়া। গণনার আলাদা ব্যবস্থা (counter) নিন।

## পাঁচ লাইনে সারাংশ

1. Partition key খোপ বাছে, clustering key ভেতরের ক্রম।
2. আগে প্রশ্ন, তারপর প্রতি প্রশ্নে একটি টেবিল।
3. R + W > N হলে নতুনটি পাবেনই।
4. গরম খোপ আর সীমাহীন খোপ, দুটিই এড়ান।
5. বিশাল লেখা আর জানা প্রশ্ন না থাকলে, SQL।

## নিজেকে যাচাই করুন

**১. ৫ কপি, W = 3। নতুনটি নিশ্চিত পেতে R কত? কয়টি server পড়লেও লেখা চলবে?**

::: details উত্তর
R = 3 (৩ + ৩ > ৫)। লেখা চলবে **দুটি** পড়লেও।
:::

**২. "Eventually consistent" মানে কি তথ্য ভুল?**

::: details উত্তর
ভুল নয়, কিছুক্ষণ **পুরোনো**। নতুন লেখা থামলে একসময় সব কপি এক হয়। পছন্দের গণনায় চলে, টাকার খাতায় নয় ([consistency](/system-design/consistency))।
:::

## হাতে-কলমে

`Cluster`-এ **read repair** যোগ করুন: পড়ার সময় কোনো কপি পুরোনো পেলে সেটিকে ঠিক করে দেয়।

::: details সমাধান
```python
def read_and_repair(cluster, partition, order):
    homes = [server for server in cluster.homes(partition) if server.up]
    answers = [row for server in homes for row in server.drawers.get(partition, []) if row[0] == order]
    newest = max(answers, key=lambda row: row[2])
    for server in homes:
        server.put(partition, *newest)
    return newest[1]

print("before:", cluster.read("tea-lovers", 1, need=1))
print("repair:", read_and_repair(cluster, "tea-lovers", 1))
print("after: ", cluster.read("tea-lovers", 1, need=1))
```

```text [আউটপুট]
before: hello
repair: hello again
after:  hello again
```

পড়াই মেরামত করে। যা কেউ পড়ে না, তার জন্য রাতে আলাদা একটি মেলানোর কাজ (repair) চালাতে হয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ডাকঘরে partition key আর clustering key কোনটি?
- R + W > N কেন কাজ করে?
- ট্রাকের key-তে `day` কেন?
