# Part 8 রিভিশন

> একটি ভালো চুলা, আর দরকার হলে একটি করে যন্ত্র।
>
> **শুরু:** `play shop`

## এক পাতায় Part 8

| অধ্যায় | এক লাইনে | সবচেয়ে ভালো | সবচেয়ে খারাপ |
| --- | --- | --- | --- |
| [৫৪. Redis](./redis) | চুলার পাশের ট্রে | গরম, ছোট, হারালে চলে | একমাত্র কপি |
| [৫৫. MongoDB](./mongodb) | মামার এক থলে | পুরো document একসাথে | সম্পর্ক, রিপোর্ট |
| [৫৬. Wide column](./wide-column) | ডাকঘরের খোপ | বিশাল লেখা, জানা প্রশ্ন | নতুন প্রশ্ন |
| [৫৭. Analytics](./analytics) | শুধু টাকার খাতা | কোটি সারির যোগ | একটি সারি বদলানো |
| [৫৮. MySQL, SQLite](./mysql-sqlite) | রাস্তার উল্টো দিক | চেনা web / এক file | DDL ফেরানো / অনেক লেখক |
| [৫৯. বাছাই](./choosing) | "PostgreSQL-এ কেন হবে না?" | | |

## মিশ্র প্রশ্ন

**১. একটি খাবার ডেলিভারি app। কোন তথ্য কোথায়?**

::: details উত্তর
অর্ডার, টাকা, রেস্তোরাঁ: PostgreSQL। চালকের **এই মুহূর্তের** অবস্থান: Redis (হারালে ৫ সেকেন্ডে আবার আসে)। অবস্থানের ইতিহাস: partition করা টেবিল, খুব বড় হলে wide column। রেস্তোরাঁ খোঁজা: PostgreSQL, পরে search engine। মাসিক রিপোর্ট: column store। **প্রথম দিনে:** PostgreSQL আর হয়তো Redis।
:::

**২. MongoDB-তে `"orders"` list অতিথির document-এ। এক বছর পরে সবচেয়ে ভালো ক্রেতাদের পাতা সবচেয়ে ধীর। কেন?**

::: details উত্তর
যাঁর যত অর্ডার, তাঁর document তত বড়, আর নাম দেখাতেও পুরোটা আসে। সবচেয়ে দামি মানুষটির সবচেয়ে খারাপ অভিজ্ঞতা। অর্ডার আলাদা collection-এ, অতিথির কাছে শুধু শেষ পাঁচটি।
:::

**৩. Cassandra-তে `QUORUM` দিয়ে পড়া আর লেখা। তবু দুজন একসাথে শেষ টিকিট কিনতে পারেন কি?**

::: details উত্তর
পারেন। Quorum দেয় নতুনটি **পড়ার** নিশ্চয়তা, "পড়ে, ভেবে, লেখা"-র নয়। দুজনেই "১টি আছে" পড়তে পারেন। Lightweight transaction (`IF`) লাগে, যা ধীর। টিকিট তাই SQL-এ সহজ।
:::

**৪. "Dashboard ধীর, তাই ClickHouse আনি।" আগে কোন তিনটি চেষ্টা?**

::: details উত্তর
(১) Query-র plan আর index। (২) Materialized view, ৫ মিনিটে একবার। (৩) Replica-য় চালানো। তারপরও না হলে, হ্যাঁ।
:::

## ছোট project: একই প্রশ্ন, চার জায়গায়

"কোন খাবার থেকে কত টাকা" প্রশ্নটি PostgreSQL, DuckDB, SQLite, আর খালি Python-এ করুন। চারটির উত্তর এক কি না দেখান।

::: details সমাধান
```python
import sqlite3
from collections import Counter
import duckdb
import psycopg

ASK = "SELECT name, sum(qty * order_lines.price) AS taka FROM order_lines JOIN items ON items.id = item_id GROUP BY name"

with psycopg.connect("postgresql://postgres:secret@localhost/play") as db:
    lines = db.execute("SELECT item_id, qty, price FROM order_lines").fetchall()
    items = db.execute("SELECT id, name FROM items").fetchall()
    answers = {"PostgreSQL": db.execute(ASK).fetchall()}

for name, other in (("SQLite", sqlite3.connect(":memory:")), ("DuckDB", duckdb.connect())):
    other.execute("CREATE TABLE order_lines (item_id INTEGER, qty INTEGER, price INTEGER)")
    other.execute("CREATE TABLE items (id INTEGER, name TEXT)")
    other.executemany("INSERT INTO order_lines VALUES (?, ?, ?)", lines)
    other.executemany("INSERT INTO items VALUES (?, ?)", items)
    answers[name] = other.execute(ASK).fetchall()

names, taka = dict(items), Counter()
for item, qty, price in lines:
    taka[names[item]] += qty * price
answers["Python"] = list(taka.items())

for name, rows in answers.items():
    print(f"{name:10}", sorted((item, int(money)) for item, money in rows)[:3])
print("all the same:", len({tuple(sorted((item, int(money)) for item, money in rows)) for rows in answers.values()}) == 1)
```

```text [আউটপুট]
PostgreSQL [('bun', 45), ('cake', 320), ('coffee', 180)]
SQLite     [('bun', 45), ('cake', 320), ('coffee', 180)]
DuckDB     [('bun', 45), ('cake', 320), ('coffee', 180)]
Python     [('bun', 45), ('cake', 320), ('coffee', 180)]
all the same: True
```

`ASK` একটি অক্ষরও বদলায়নি। এজন্যই SQL শেখার দাম পঞ্চাশ বছরেও কমেনি।
:::

## সামনে যাওয়ার আগে

- [ ] পাঁচ ধরনের database-এর প্রতিটির একটি ভালো আর একটি খারাপ ব্যবহার বলতে পারি
- [ ] Cache আর সত্যের তফাত জানি
- [ ] নিজের project-এর database বাছার চিঠি লিখেছি

এবার পর্দা সরিয়ে **নিজেই database বানাব**: [Part 9](./build-log)।
