# ৫৭. Analytics: column ধরে রাখা

> **এই অধ্যায় শেষে পারবেন:** row store আর column store-এর তফাত নিজে মেপে দেখাতে, DuckDB দিয়ে কোটি সারির হিসাব এক মুহূর্তে করতে, আর production থেকে তথ্য কীভাবে warehouse-এ যায় বুঝতে।
>
> **আগে জানা দরকার:** [Page](./storage), [Window function](./windows)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

মামা জানতে চান, "সারা বছরে মোট কত টাকার বিক্রি?" রিনার কাছে এক লাখ রসিদ, প্রতিটিতে নাম, ঠিকানা, খাবার, টাকা। শুধু টাকার জন্য প্রতিটি রসিদ তুলে পুরোটা দেখতে হচ্ছে।

মিতু আরেকটি খাতা রেখেছিলেন: **শুধু টাকা**, এক পাতায় এক হাজার, একটির নিচে একটি। যোগ করতে দশ মিনিট।

## সহজ করে ভাবুন

| | Row store (PostgreSQL) | Column store (DuckDB, ClickHouse, BigQuery) |
| --- | --- | --- |
| পাশাপাশি থাকে | এক **সারির** সব ঘর | এক **ঘরের** সব মান |
| দারুণ | একটি অর্ডার আনা, বদলানো | এক কোটি অর্ডারের যোগ |
| খারাপ | সারা বছরের গড় | একটি সারি বদলানো |
| চাপানো (compression) | কম | অনেক, কারণ পাশাপাশি মান একই রকম |
| নাম | **OLTP** (দোকানের কাজ) | **OLAP** (বসে হিসাব) |

## কোডে দেখি

```bash
pip install duckdb "psycopg[binary]"
```

### ১. একই তথ্য, দুই বাড়ি

DuckDB আলাদা server নয়, SQLite-এর মতো program-এর ভেতরেই চলে। PostgreSQL থেকে বের করে Parquet file-এ রাখি (column ধরে রাখার সবচেয়ে চলতি ধরন):

```python
import os
import time
import duckdb
import psycopg

URL = "postgresql://postgres:secret@localhost/play"
with psycopg.connect(URL) as db, open("orders.csv", "wb") as file:
    with db.cursor().copy("COPY orders TO STDOUT (FORMAT csv, HEADER)") as pipe:
        for piece in pipe:
            file.write(piece)

duck = duckdb.connect()
duck.execute("COPY (SELECT * FROM 'orders.csv') TO 'orders.parquet'")
with psycopg.connect(URL) as db:
    print("PostgreSQL:", db.execute("SELECT pg_relation_size('orders')").fetchone()[0] // 1_000_000, "MB")
for name in ("orders.csv", "orders.parquet"):
    print(f"{name}:", os.path.getsize(name) // 1_000_000, "MB")
```

```text [নমুনা আউটপুট]
PostgreSQL: 52 MB
orders.csv: 32 MB
orders.parquet: 9 MB
```

### ২. একই প্রশ্ন, দুজনকে

```python
QUESTION = "SELECT status, count(*), sum(total), avg(total) FROM {} GROUP BY status ORDER BY status"
ONE_ROW = "SELECT * FROM {} WHERE id = 654321"

def best(work, times=5):
    took = []
    for _ in range(times):
        began = time.perf_counter()
        answer = work()
        took.append((time.perf_counter() - began) * 1000)
    return min(took), answer

with psycopg.connect(URL) as db:
    for title, query in (("the whole year", QUESTION), ("one order", ONE_ROW)):
        a, left = best(lambda: db.execute(query.format("orders")).fetchall())
        b, right = best(lambda: duck.execute(query.format("'orders.parquet'")).fetchall())
        print(f"{title:15} PostgreSQL {a:6.2f} ms   DuckDB {b:6.2f} ms   same count: {left[0][:2] == right[0][:2]}")
```

```text [নমুনা আউটপুট]
the whole year  PostgreSQL  53.79 ms   DuckDB   3.38 ms   same count: True
one order       PostgreSQL   0.12 ms   DuckDB   3.30 ms   same count: True
```

দুটি প্রশ্ন, দুই উল্টো ফল। পুরো বছরের হিসাবে DuckDB দশ গুণের বেশি এগিয়ে, আর একটি অর্ডার আনতে PostgreSQL প্রায় ততটাই। কেউ "ভালো" নয়, কাজ আলাদা।

### ৩. কেন এত তফাত

নিজে মাপি, একই সংখ্যাগুলো দুভাবে সাজিয়ে:

```python
import array
import struct
import zlib

rows = duck.execute("SELECT id, guest_id, epoch(day)::BIGINT // 86400, total FROM 'orders.parquet' ORDER BY id LIMIT 200000").fetchall()
by_row = b"".join(struct.pack("<iiii", *row) for row in rows)
columns = [array.array("i", column).tobytes() for column in zip(*rows)]

print("to add up the totals, bytes to read: rows", len(by_row), " columns", len(columns[3]))
print("squeezed: rows", len(zlib.compress(by_row)) // 1000, "KB  columns", sum(len(zlib.compress(c)) for c in columns) // 1000, "KB")
print("the day column alone:", len(columns[2]) // 1000, "KB ->", len(zlib.compress(columns[2])) // 1000, "KB")
```

```text [নমুনা আউটপুট]
to add up the totals, bytes to read: rows 3200000  columns 800000
squeezed: rows 1516 KB  columns 1182 KB
the day column alone: 800 KB -> 1 KB
```

তিন লাভ একসাথে: **কম পড়া** (শুধু দরকারি ঘর), **বেশি চাপানো** (একই রকম মান পাশাপাশি), আর CPU এক টানে হাজার মান যোগ করে।

### ৪. File-এর ওপরই SQL

```python
print(duck.sql("""
    SELECT date_trunc('month', day) AS month, sum(total) AS taka,
           round(100.0 * sum(total) / lag(sum(total)) OVER (ORDER BY month) - 100, 1) AS growth
    FROM 'orders.parquet' WHERE day < '2024-05-01' GROUP BY month ORDER BY month
"""))
```

```text [আউটপুট]
┌─────────────────────┬──────────┬────────┐
│        month        │   taka   │ growth │
│      timestamp      │  int128  │ double │
├─────────────────────┼──────────┼────────┤
│ 2024-01-01 00:00:00 │ 15673529 │   NULL │
│ 2024-02-01 00:00:00 │ 14636526 │   -6.6 │
│ 2024-03-01 00:00:00 │ 15725432 │    7.4 │
│ 2024-04-01 00:00:00 │ 15209139 │   -3.3 │
└─────────────────────┴──────────┴────────┘
```

যা শিখেছেন ([window function](./windows), CTE), সব এখানেও। আর `'logs/*.parquet'` বা S3-র ঠিকানা দিলেও চলে।

## Production থেকে সেখানে যাওয়া

| পথ | টাটকা | কখন |
| --- | --- | --- |
| রাতে এক dump | এক দিন পুরোনো | শুরু, ছোট |
| `updated_at` ধরে নতুনগুলো | ঘণ্টা | চলে, তবে **মোছা** ধরা পড়ে না |
| **CDC** ([WAL](./wal) পড়ে) | সেকেন্ড | বড়, মোছাসহ সব |

**ELT:** আগে কাঁচা তথ্য warehouse-এ, তারপর সেখানেই SQL (প্রায়ই **dbt**) দিয়ে গোছানো। কাঁচাটি থাকে বলে হিসাবে ভুল হলে আবার বানানো যায়।

গোছানোর চলতি নকশা **star schema**: মাঝে **fact** (বিক্রি: কত, কবে, কে, কী), চারপাশে **dimension** (অতিথি, খাবার, তারিখ)। এখানে নকল রাখা দোষের নয়, লেখা একবার, পড়া হাজারবার।

## কোনটি কখন

- রিপোর্ট কয়েক সেকেন্ড, তথ্য কয়েক GB: PostgreSQL-ই, replica-তে, [materialized view](./views) দিয়ে।
- একজন analyst, laptop, কয়েকশো GB পর্যন্ত file: **DuckDB**।
- সেকেন্ডে লাখ ঘটনা, live dashboard: **ClickHouse**।
- পুরো কোম্পানি, server সামলানো নয়: **BigQuery, Snowflake, Redshift**। দাম সাধারণত **কত পড়লেন** বা কতক্ষণ চালালেন তা দিয়ে, তাই `SELECT *` সেখানে টাকার ভুল।

## বলুন তো, কোথায় চালাবেন?

(ক) "আমার শেষ ১০টি অর্ডার"। (খ) "গত তিন বছরে কোন এলাকায় কোন ঋতুতে চা বেশি"। (গ) Checkout।

::: details উত্তর দেখুন
**ক, গ: PostgreSQL। খ: column store**, বা অন্তত replica। একই production server-এ খ চালালে ক আর গ-এর অতিথিরা দাঁড়িয়ে থাকবেন।
:::

## সাধারণ ভুল

**১. Column store-কে app-এর মূল database বানানো।** একটি একটি `UPDATE` সেখানে ভীষণ দামি।

**২. একটি একটি করে `INSERT`।** Column store চায় হাজার হাজার একসাথে।

**৩. দুই জায়গায় "বিক্রি"র দুই মানে।** Finance বলে ফেরত বাদ, marketing বলে সহ। সংজ্ঞা **এক** জায়গায় লিখুন, code-এর মতো review করে।

## পাঁচ লাইনে সারাংশ

1. দোকান চলে সারি ধরে, হিসাব হয় ঘর ধরে।
2. Column store কম পড়ে, বেশি চাপায়।
3. DuckDB: file-এর ওপর SQL, server ছাড়া।
4. Production থেকে dump, তারপর CDC।
5. ভারী রিপোর্ট কখনো production primary-তে নয়।

## নিজেকে যাচাই করুন

**১. একই যন্ত্রে PostgreSQL-এ একটি covering index দিলে তফাত কমত?**

::: details উত্তর
হ্যাঁ, `(status) INCLUDE (total)` অনেকটা ছোট একটি "দুই ঘরের খাতা"। কিন্তু প্রতিটি নতুন প্রশ্নে নতুন index চাই, আর প্রতিটি লেখার দাম বাড়ায়।
:::

**২. "আমাদের big data আছে, ৪০ GB।"**

::: details উত্তর
একটি laptop-এ DuckDB-ই যথেষ্ট। বড় মানে সাধারণত তখন, যখন **একটি** যন্ত্রে আঁটে না, আর আজকের একটি যন্ত্র অনেক বড়।
:::

## হাতে-কলমে

প্রতি মাসে নতুন অতিথি (সেই মাসে **প্রথম** অর্ডার) কতজন, আর তাঁদের কতজন পরের মাসেও ফিরলেন? DuckDB-তে, প্রথম তিন মাস।

::: details সমাধান
```python
print(duck.execute("""
    WITH months AS (SELECT DISTINCT guest_id, date_trunc('month', day) AS month FROM 'orders.parquet'),
         firsts AS (SELECT guest_id, min(month) AS first_month FROM months GROUP BY guest_id)
    SELECT strftime(first_month, '%Y-%m'), count(*) AS new_guests, count(back.guest_id) AS came_back
    FROM firsts LEFT JOIN months back ON back.guest_id = firsts.guest_id AND back.month = first_month + INTERVAL 1 MONTH
    WHERE first_month < '2024-04-01'
    GROUP BY first_month ORDER BY first_month
""").fetchall())
```

```text [আউটপুট]
[('2024-01', 24088, 6976), ('2024-02', 15920, 4223), ('2024-03', 12531, 2910)]
```

একে বলে **cohort**। প্রথম মাসে সবাই "নতুন", কারণ তার আগের তথ্য নেই। তাই প্রথম মাসটি পড়ার সময় বাদ দিন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- মিতুর "শুধু টাকা" খাতাটি কেন দ্রুত? তিন কারণ।
- OLTP আর OLAP, একটি করে উদাহরণ?
- `updated_at` ধরে আনলে কী হারায়?
