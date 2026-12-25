# ১৫. Database বাছা: SQL, NoSQL আর বাকিরা

> **এই অধ্যায় শেষে পারবেন:** ডেটা আর প্রশ্নের ধরন দেখে সাত রকম database-এর কোনটি মানায় তা কারণসহ বলতে।
>
> **আগে জানা দরকার:** [Requirement](./requirements), [হিসাব](./estimation)

## গল্প দিয়ে শুরু

রিনার দোকানে তিন রকম জিনিস রাখার জায়গা। **বাকির খাতা**: ঘর কাটা, প্রতি লাইনে নাম, তারিখ, টাকা, আর যোগফল মিলতেই হবে। **একটি ঝুড়ি**, যাতে গ্রাহকের চিরকুট, যেমন খুশি লেখা। আর হাতের কাছে **একটি স্লেট**: আজ কয় কাপ হলো, রাতে মুছে যায়।

কেউ জিজ্ঞেস করল, "কোনটা সেরা?" রিনা হাসলেন, "কোন কাজে?"

## সহজ করে ভাবুন: রাখার জায়গা অনেক রকম

| ধরন | দোকানে | উদাহরণ | সেরা যেখানে |
| --- | --- | --- | --- |
| Relational (SQL) | ঘর কাটা খাতা | PostgreSQL, MySQL | টাকা, অর্ডার, সম্পর্ক |
| Document | চিরকুটের ঝুড়ি | MongoDB | একেকটির একেক রকম গড়ন |
| Key-value | নম্বর লেখা locker | Redis, DynamoDB | চাবি দিয়ে সোজা তুলে আনা |
| Wide-column | প্রতি জিনিসের আলাদা রেজিস্টার | Cassandra | প্রচুর লেখা, জানা প্রশ্ন |
| Graph | কে কার আত্মীয় তার নকশা | Neo4j | বন্ধুর বন্ধুর বন্ধু |
| Time-series | থার্মোমিটারের খাতা | TimescaleDB, InfluxDB | সময় ধরে মাপ |
| Search | সূচিপত্র | Elasticsearch | লেখার ভেতরে খোঁজা |

## কোডে দেখি

### ১. SQL: সম্পর্ক আর নিয়ম

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
PRAGMA foreign_keys = ON;
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  total INTEGER NOT NULL CHECK (total > 0)
);
INSERT INTO users VALUES (1, 'mitu'), (2, 'bhola');
INSERT INTO orders VALUES (1, 1, 30), (2, 1, 50), (3, 2, 10);
""")
query = """SELECT name, COUNT(*), SUM(total) FROM users
JOIN orders ON orders.user_id = users.id GROUP BY name ORDER BY name"""
print(db.execute(query).fetchall())

for bad in ("INSERT INTO orders VALUES (4, 99, 10)", "INSERT INTO orders VALUES (5, 1, -10)"):
    try:
        db.execute(bad)
    except sqlite3.IntegrityError as error:
        print("refused:", error)
```

```text [আউটপুট]
[('bhola', 1, 10), ('mitu', 2, 80)]
refused: FOREIGN KEY constraint failed
refused: CHECK constraint failed: total > 0
```

দুটি উপহার: আগে না ভাবা **যেকোনো প্রশ্ন** করা যায়, আর ভুল ডেটা database নিজেই ফিরিয়ে দেয়।

### ২. Document: একসাথে যা লাগে, একসাথে রাখা

```python
order = {
    "_id": 1,
    "user": {"id": 1, "name": "Mitu"},
    "items": [{"name": "tea", "qty": 2}, {"name": "samosa", "qty": 1}],
    "note": "less sugar",
}
orders = {order["_id"]: order}
print(orders[1]["items"][0], "| one read, no join")
```

```text [আউটপুট]
{'name': 'tea', 'qty': 2} | one read, no join
```

পুরো অর্ডার এক টানে। দাম: মিতু নাম বদলালে তার **সব** অর্ডারের copy-তে বদলাতে হবে, অথবা মেনে নিতে হবে যে পুরোনো রসিদে পুরোনো নাম (রসিদে সেটিই তো ঠিক!)।

### ৩. SQL ভাবে ডেটা নিয়ে, NoSQL ভাবে প্রশ্ন নিয়ে

Cassandra বা DynamoDB-তে টেবিল বানানো হয় **প্রশ্ন ধরে**। "মিতুর শেষ অর্ডারগুলো" প্রশ্নের জন্য:

```python
from collections import defaultdict
import bisect

class WideColumn:
    def __init__(self):
        self.partitions = defaultdict(list)
    def put(self, partition_key, sort_key, value):
        bisect.insort(self.partitions[partition_key], (sort_key, value))
    def latest(self, partition_key, limit):
        return self.partitions[partition_key][-limit:][::-1]

by_user = WideColumn()
for day, user, item in [(1, "mitu", "tea"), (2, "bhola", "tea"), (3, "mitu", "cake"), (5, "mitu", "samosa")]:
    by_user.put(user, day, item)
print(by_user.latest("mitu", 2))
```

```text [আউটপুট]
[(5, 'samosa'), (3, 'cake')]
```

এই প্রশ্নটি লাখ কোটি সারিতেও একই গতিতে চলে, কারণ মিতুর সব এক জায়গায় সাজানো। কিন্তু "কে কে cake কিনেছেন?" জিজ্ঞেস করলে **সব** ঘাঁটতে হবে, অথবা cake ধরে আরেকটি টেবিলে আবার লিখতে হবে।

### ৪. Graph: সম্পর্কই যখন প্রশ্ন

```python
friends = {"mitu": {"karim", "rina"}, "karim": {"mitu", "bhola"}, "rina": {"mitu"}, "bhola": {"karim"}}

def within(start, steps):
    seen, edge = {start}, {start}
    for _ in range(steps):
        edge = {f for person in edge for f in friends[person]} - seen
        seen |= edge
    return sorted(seen - {start})

print("friends of friends of mitu:", within("mitu", 2))
```

```text [আউটপুট]
friends of friends of mitu: ['bhola', 'karim', 'rina']
```

SQL-এ প্রতি ধাপে একটি join। দুই ধাপ ঠিক আছে, পাঁচ ধাপে কষ্ট। সেখানেই graph database।

## বাছার সহজ পথ

```mermaid
flowchart TD
  A{টাকা, সম্পর্ক, অজানা প্রশ্ন?} -->|হ্যাঁ| P[PostgreSQL]
  A -->|না| B{শুধু চাবি দিয়ে তোলা?}
  B -->|হ্যাঁ, আর হারালে চলে| R[Redis]
  B -->|হ্যাঁ, বিশাল, হারানো চলবে না| D[DynamoDB বা Cassandra]
  B -->|না| C{কী ধরনের?}
  C -->|লেখার ভেতরে খোঁজা| E[Elasticsearch]
  C -->|সময় ধরে মাপ| T[Time-series]
  C -->|সম্পর্কের জাল| G[Graph]
```

**সন্দেহ থাকলে PostgreSQL।** সে JSON রাখে, মোটামুটি search পারে, map-এর দূরত্ব মাপে (PostGIS), এমনকি ছোট queue-ও। আরেকটি database আনা মানে আরেকটি backup, আরেকটি পাহারা, আর দুই জায়গায় ডেটা না মেলার নতুন সমস্যা।

### "NoSQL-ই scale করে", সত্যি?

অর্ধেক। NoSQL ভাগ করা (shard) শুরু থেকেই সহজ করে দেয়, কারণ সে join আর বড় transaction **ছেড়ে দিয়েছে**। SQL-ও shard হয়, শুধু কাজটি আপনার। আর একটি ভালো PostgreSQL সেকেন্ডে হাজার হাজার লেখা সামলায়, বেশির ভাগ app সেখানে কোনোদিন পৌঁছায় না।

মাঝামাঝি পথও আছে: **NewSQL** (CockroachDB, Spanner, YugabyteDB), SQL-এর মতো দেখতে, ভেতরে ভাগ করা। দাম: প্রতি লেখায় একটু বেশি সময়।

## বলুন তো, কোনটি বাছবেন?

(ক) ব্যাংকের হিসাব। (খ) Login session। (গ) ১০ লাখ sensor, প্রতি ১০ সেকেন্ডে তাপমাত্রা। (ঘ) পণ্যের তালিকা, যেখানে জুতার মাপ আছে আর ফোনের RAM। (ঙ) "আপনি হয়তো এঁদের চেনেন"।

::: details উত্তর দেখুন
ক: **PostgreSQL**। খ: **Redis**, মেয়াদসহ। গ: **time-series**, সেকেন্ডে এক লাখ লেখা, পুরোনো ডেটা নিজে ছোট হয়। ঘ: PostgreSQL-এর **JSONB** কলাম, বা document database। ঙ: ছোট হলে SQL, গভীর হলে **graph**।
:::

## সাধারণ ভুল

**১. "Schema নেই" মানে নিয়ম নেই ভাবা।** নিয়মটি শুধু database থেকে আপনার code-এ চলে এল, আর সেখানে ছয় মাসে পাঁচ রকম গড়ন জমে।

**২. জনপ্রিয় বলে বাছা।** আগে সবচেয়ে ঘন ঘন করা পাঁচটি প্রশ্ন লিখুন। প্রশ্নই database বেছে দেবে।

**৩. Redis-কে একমাত্র জায়গা বানানো।** Memory-র জিনিস, সেটিং না জানলে শেষ কয়েক সেকেন্ড হারায়। আসল copy database-এ।

## পাঁচ লাইনে সারাংশ

1. "কোনটা সেরা" নয়, "কোন কাজে"।
2. SQL: সম্পর্ক, নিয়ম, যেকোনো প্রশ্ন।
3. NoSQL: জানা প্রশ্ন, বিশাল পরিমাণ, সহজে ভাগ।
4. সন্দেহে PostgreSQL।
5. প্রতিটি নতুন database একটি নতুন দায়িত্ব।

## নিজেকে যাচাই করুন

**১. Denormalization কী?**

::: details উত্তর
একই তথ্য ইচ্ছা করে কয়েক জায়গায় রাখা, যেন পড়তে join না লাগে। পড়া দ্রুত, লেখা কঠিন।
:::

**২. এক system-এ কয়েক রকম database চলে?**

::: details উত্তর
খুব চলে (polyglot persistence)। অর্ডার PostgreSQL-এ, cache Redis-এ, search Elasticsearch-এ। শুধু ঠিক করুন **আসল copy কোনটি**।
:::

**৩. Vector database কী?**

::: details উত্তর
অর্থের মিল ধরে খোঁজার জন্য, AI app-এ লাগে ([অধ্যায় ৭৫](./ai-app))। PostgreSQL-এও extension দিয়ে হয়।
:::

## হাতে-কলমে

রিনার app-এর জন্য বাছুন: (১) মেনু আর অর্ডার, (২) "আজ কত কাপ" স্ক্রিন, (৩) চায়ের ছবি, (৪) "আদা" লিখে খোঁজা। মোট কয়টি আলাদা system লাগবে, সবচেয়ে কমে?

::: details সমাধান
সবচেয়ে কমে **দুটি**: PostgreSQL (১, ২, ৪) আর object storage (৩)। "আজ কত কাপ" একটি `COUNT`, ছোট দোকানে তাতেই হয়। "আদা" খোঁজা কয়েকশো জিনিসে `ILIKE` বা built-in full-text search। Redis আর Elasticsearch আনবেন যখন মাপ দেখাবে যে লাগছে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- সাত রকম database আর একটি করে কাজ বলুন।
- "NoSQL ভাবে প্রশ্ন নিয়ে" মানে কী?
- কেন সন্দেহে PostgreSQL?
