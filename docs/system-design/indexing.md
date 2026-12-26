# ১৬. Index: B-tree আর LSM-tree

> **এই অধ্যায় শেষে পারবেন:** Index কেন দ্রুত তা গুনে দেখাতে, কোন query index ব্যবহার করে না তা বলতে, আর B-tree ও LSM-tree-র মধ্যে বাছতে।
>
> **আগে জানা দরকার:** [Database বাছা](./choosing-database)

## গল্প দিয়ে শুরু

রিনার খাতায় ৫,০০০ পাতা। ভোলা বললেন, "আমার বাকি কত?" রিনা প্রথম পাতা থেকে উল্টানো শুরু করলেন... বিকেল হয়ে গেল।

পরের দিন তিনি খাতার শেষে একটি পাতা জুড়লেন: "ভোলা: ১২, ৮৮, ৪০৩।" এখন দশ সেকেন্ড। তবে প্রতিবার লেখার সময় এখন **দুই জায়গায়** লিখতে হয়।

Index-এর পুরো গল্প এটিই: পড়া দ্রুত, লেখা একটু ধীর, জায়গা একটু বেশি।

## সহজ করে ভাবুন: বইয়ের শেষের সূচি

সূচি কাজ করে কারণ সেটি **সাজানো**। সাজানো জিনিসে মাঝখান খুলে "আগে না পরে?" জিজ্ঞেস করা যায়, প্রতিবার অর্ধেক বাদ।

```python
import bisect, math

def scan(rows, wanted):
    for steps, value in enumerate(rows, 1):
        if value == wanted:
            return steps

rows = list(range(1_000_000))
print("scan      :", scan(rows, 999_999), "steps")
print("sorted    :", math.ceil(math.log2(len(rows))), "steps")
print("B-tree    :", math.ceil(math.log(len(rows), 200)), "pages read")
```

```text [আউটপুট]
scan      : 1000000 steps
sorted    : 20 steps
B-tree    : 3 pages read
```

B-tree-তে প্রতি পাতায় দুই-তিনশো চাবি, তাই গাছটি চওড়া আর খাটো। দশ লাখ সারিতে ৩ পাতা, একশো কোটিতেও ৪ পাতা।

## কোডে দেখি

### ১. Database-কে জিজ্ঞেস করুন

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INT, status TEXT, day INT, total INT)")
db.executemany(
    "INSERT INTO orders (user_id, status, day, total) VALUES (?, ?, ?, ?)",
    ((n % 5000, "paid" if n % 10 else "due", n % 365, n % 300) for n in range(100_000)),
)

def plan(query):
    print(" ", db.execute("EXPLAIN QUERY PLAN " + query).fetchone()[3])

plan("SELECT * FROM orders WHERE user_id = 42")
db.execute("CREATE INDEX by_user ON orders (user_id, day)")
plan("SELECT * FROM orders WHERE user_id = 42")
```

```text [আউটপুট]
  SCAN orders
  SEARCH orders USING INDEX by_user (user_id=?)
```

`SCAN` মানে পুরো খাতা, `SEARCH` মানে সূচি। PostgreSQL আর MySQL-এ একই কাজ `EXPLAIN` দিয়ে। **আন্দাজ নয়, জিজ্ঞেস।**

### ২. কলামের ক্রম: ফোনবইয়ের নিয়ম

`(user_id, day)` index হলো "আগে পদবি, তারপর নাম" ধরে সাজানো ফোনবই।

```python
for where in ("user_id = 42 AND day = 7", "user_id = 42", "day = 7", "user_id + 0 = 42"):
    print(where)
    plan(f"SELECT * FROM orders WHERE {where}")
```

```text [আউটপুট]
user_id = 42 AND day = 7
  SEARCH orders USING INDEX by_user (user_id=? AND day=?)
user_id = 42
  SEARCH orders USING INDEX by_user (user_id=?)
day = 7
  SCAN orders
user_id + 0 = 42
  SCAN orders
```

- প্রথম কলাম থাকলে কাজে লাগে।
- শুধু দ্বিতীয়টি দিলে ("নাম করিম, পদবি জানি না") লাগে না।
- কলামের ওপর হিসাব (`user_id + 0`, `lower(name)`) করলে লাগে না, কারণ index সাজানো আসল মান ধরে।

ক্রম ঠিক করার নিয়ম: আগে **=** দিয়ে খোঁজা কলাম, তারপর **range** বা `ORDER BY`-এর কলাম।

### ৩. Covering index: টেবিলে যাওয়াই লাগে না

```python
db.execute("CREATE INDEX covering ON orders (status, day, total)")
plan("SELECT SUM(total) FROM orders WHERE status = 'due' AND day = 7")
```

```text [আউটপুট]
  SEARCH orders USING COVERING INDEX covering (status=? AND day=?)
```

উত্তরের সবটুকু index-এই আছে, তাই মূল খাতা খোলা হলো না।

### ৪. দাম মাপা

```python
import time

def insert_time(indexes):
    d = sqlite3.connect(":memory:")
    d.execute("CREATE TABLE t (a INT, b INT, c INT, d INT)")
    for column in "abcd"[:indexes]:
        d.execute(f"CREATE INDEX i_{column} ON t ({column})")
    rows = [((n * 7919) % 100_003, (n * 104_729) % 100_003, n % 97, (n * 31) % 5003) for n in range(60_000)]
    start = time.perf_counter()
    d.executemany("INSERT INTO t VALUES (?, ?, ?, ?)", rows)
    return time.perf_counter() - start

print("4 indexes make inserts at least twice as slow:", insert_time(4) > 2 * insert_time(0))
```

```text [আউটপুট]
4 indexes make inserts at least twice as slow: True
```

প্রতিটি index মানে প্রতি লেখায় আরেকটি খাতায় লেখা। যে index কোনো query ব্যবহার করে না, সেটি শুধু খরচ।

### ৫. LSM-tree: আগে টুকে রাখো, পরে সাজাও

B-tree-তে প্রতিটি লেখা গাছের ঠিক জায়গায় গিয়ে বসে, অর্থাৎ disk-এর এলোমেলো জায়গায়। খুব বেশি লেখা হলে সেটি কষ্ট। **LSM-tree** (Cassandra, RocksDB, ScyllaDB) অন্য পথে:

1. লেখা যায় memory-র একটি সাজানো টেবিলে (**memtable**), সাথে একটি log-এ (বিদ্যুৎ গেলে বাঁচতে)
2. ভরে গেলে একবারে disk-এ সাজানো ফাইল (**SSTable**), যা আর কখনো বদলায় না
3. পেছনে ফাইলগুলো মিলিয়ে পুরোনো বাদ (**compaction**)

```python
class LSM:
    def __init__(self, limit=3):
        self.memtable, self.files, self.limit = {}, [], limit
    def put(self, key, value):
        self.memtable[key] = value
        if len(self.memtable) >= self.limit:
            self.files.insert(0, dict(sorted(self.memtable.items())))
            self.memtable = {}
    def get(self, key):
        for looked, table in enumerate([self.memtable, *self.files], 1):
            if key in table:
                return table[key], f"{looked} places checked"
        return None, f"{1 + len(self.files)} places checked"
    def compact(self):
        merged = {}
        for table in reversed(self.files):
            merged.update(table)
        self.files = [dict(sorted(merged.items()))]

store = LSM()
for key, value in [("tea", 8), ("cake", 40), ("bun", 15), ("tea", 10), ("egg", 12), ("nut", 5), ("jam", 9)]:
    store.put(key, value)
print("tea :", store.get("tea"))
print("cake:", store.get("cake"))
print("pie :", store.get("pie"))
store.compact()
print("pie :", store.get("pie"), "after compaction")
```

```text [আউটপুট]
tea : (10, '2 places checked')
cake: (40, '3 places checked')
pie : (None, '3 places checked')
pie : (None, '2 places checked') after compaction
```

`tea`-র দুটি দাম আছে, নতুনটিই আগে পাওয়া গেল। আর **না থাকা** জিনিস খুঁজতে সবচেয়ে বেশি কষ্ট, সব জায়গা দেখতে হয়। তাই প্রতি ফাইলের সামনে একটি [Bloom filter](./probabilistic) থাকে।

| | B-tree | LSM-tree |
| --- | --- | --- |
| লেখা | ভালো | অসাধারণ |
| পড়া | অসাধারণ, একরকম | ভালো, একটু ওঠানামা |
| কে ব্যবহার করে | PostgreSQL, MySQL | Cassandra, RocksDB |
| মানায় | সাধারণ app | Log, মেসেজ, sensor |

## বলুন তো, কোনটি index পাবে?

Index আছে `(city, age)`-তে। কোনগুলো তাকে কাজে লাগাবে? (ক) `city = 'Dhaka'` (খ) `age = 30` (গ) `city = 'Dhaka' AND age > 30` (ঘ) `city LIKE '%aka'` (ঙ) `city = 'Dhaka' ORDER BY age`

::: details উত্তর দেখুন
ক, গ, ঙ। **ঙ** সবচেয়ে মিষ্টি: ঢাকার সারিগুলো আগে থেকেই বয়স ধরে সাজানো, আলাদা করে সাজাতেই হয় না। **ঘ** পারে না, কারণ `%` শুরুতে, মানে "যার নাম শেষ হয় aka দিয়ে" ফোনবইয়ে খোঁজা।
:::

## সাধারণ ভুল

**১. প্রতি কলামে index।** লেখা ধীর, disk ভরা। যে query সবচেয়ে বেশি চলে শুধু তার জন্য।

**২. দুই মানের কলামে (`is_active`) index।** অর্ধেক সারিই যদি মেলে, সূচি ঘেঁটে লাভ নেই, database নিজেই তা এড়ায়। শুধু বিরলটির জন্য partial index দিন।

**৩. চালু production টেবিলে সাধারণ `CREATE INDEX`।** PostgreSQL-এ লেখা আটকে যায়। `CREATE INDEX CONCURRENTLY` দিন।

## পাঁচ লাইনে সারাংশ

1. Index = সাজানো সূচি: পড়া দ্রুত, লেখায় বাড়তি খরচ।
2. `EXPLAIN` দিয়ে দেখুন, আন্দাজ নয়।
3. ক্রম: আগে সমান (=), তারপর range।
4. কলামের ওপর হিসাব করলে index বাদ।
5. পড়া বেশি হলে B-tree, বন্যার মতো লেখা হলে LSM।

## নিজেকে যাচাই করুন

**১. Primary key-তে আলাদা index লাগে?**

::: details উত্তর
না, নিজে থেকেই থাকে। কিন্তু foreign key-তে PostgreSQL নিজে দেয় না, আপনাকে দিতে হয়।
:::

**২. Hash index কখন?**

::: details উত্তর
শুধু সমান খোঁজায়। Range বা সাজানো পারে না, তাই B-tree-ই ডিফল্ট।
:::

**৩. UUID v4 primary key-তে সমস্যা কী?**

::: details উত্তর
এলোমেলো, তাই প্রতিটি লেখা গাছের নতুন জায়গায়। সময়-সাজানো id (UUID v7) ভালো ([অধ্যায় ৬২](./unique-id))।
:::

## হাতে-কলমে

Query: "একজন user-এর শেষ ২০টি বাকি (`due`) অর্ডার, নতুনটি আগে।" সবচেয়ে ভালো index-টি লিখুন আর `plan` দিয়ে দেখান আলাদা করে সাজাতে হচ্ছে না।

::: details সমাধান
```python
db.execute("CREATE INDEX due_latest ON orders (user_id, status, day)")
query = "SELECT * FROM orders WHERE user_id = 42 AND status = 'due' ORDER BY day DESC LIMIT 20"
for row in db.execute("EXPLAIN QUERY PLAN " + query):
    print(row[3])
```

```text [আউটপুট]
SEARCH orders USING INDEX due_latest (user_id=? AND status=?)
```

একটিই লাইন, `USE TEMP B-TREE FOR ORDER BY` নেই। Database সূচির শেষ মাথা থেকে উল্টো হেঁটে ২০টি তুলেই থামে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Index-এর দুটি দাম কী?
- `(a, b)` index-এ শুধু `b` দিয়ে খুঁজলে কী হয়, কেন?
- LSM-tree-র তিন ধাপ?
