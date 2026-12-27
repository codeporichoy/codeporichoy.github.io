# ২৫. Index: B-tree

> **এই অধ্যায় শেষে পারবেন:** B-tree কীভাবে তিন-চার ধাপে দশ লাখ থেকে একটি খুঁজে পায় তা এঁকে দেখাতে, আর কোন শর্তে index কাজে লাগে তা বলতে।
>
> **আগে জানা দরকার:** [Page ও cache](./storage)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

মিতুর দাদুর অভিধান। "চা" শব্দটি খুঁজতে তিনি প্রথম পাতা থেকে পড়া শুরু করেন না। মাঝখানে খোলেন, "ম"। বেশি হয়ে গেছে, বাঁয়ে যান। "ঘ"। একটু ডানে। "চ"। চার-পাঁচ বারে পেয়ে যান।

পারেন, কারণ অভিধান **সাজানো**। টেবিল সাজানো নয়, এলোমেলো ঝুড়ি। Index হলো পাশে রাখা একটি সাজানো তালিকা: শব্দ, আর সেটি কোন পাতায়।

## সহজ করে ভাবুন: পথের সাইনবোর্ড

এক লম্বা সাজানো তালিকাও পড়তে সময় লাগে। তাই তালিকাটি page-এ ভাগ করে, ওপরে সাইনবোর্ড বসানো হয়, দরকারে সাইনবোর্ডের ওপরে সাইনবোর্ড:

```mermaid
flowchart TD
  R["Root: ১ | ৩৩৩ | ৬৬৬"] --> A["১ থেকে ৩৩২"]
  R --> B["৩৩৩ থেকে ৬৬৫"]
  R --> C["৬৬৬ থেকে ..."]
  B --> L1["Leaf: ৩৩৩, ৩৩৪, ...<br/>→ সারির ঠিকানা"]
  B --> L2["Leaf: ৫০০, ৫০১, ...<br/>→ সারির ঠিকানা"]
  L1 -.->|পাশের leaf| L2
```

একটি page-এ কয়েকশো চাবি ধরে। তাই তিন তলাতেই কোটি পেরিয়ে যায়: ৩০০ × ৩০০ × ৩০০ = ২ কোটি ৭০ লাখ। আর নিচের leaf-গুলো একে অন্যের হাত ধরা, তাই "এখান থেকে ওখান পর্যন্ত" পড়াও সহজ।

## কোডে দেখি

### ১. আগে আর পরে

```sql
SET max_parallel_workers_per_gather = 0;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT * FROM guests WHERE email = 'guest77777@example.com';
CREATE INDEX guests_email ON guests (email);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT * FROM guests WHERE email = 'guest77777@example.com';
```

```text [নমুনা আউটপুট]
SET
                     QUERY PLAN
----------------------------------------------------
 Seq Scan on guests (actual rows=1.00 loops=1)
   Filter: (email = 'guest77777@example.com'::text)
   Rows Removed by Filter: 99999
   Buffers: shared hit=951
 Planning:
   Buffers: shared hit=65
 Planning Time: 0.438 ms
 Execution Time: 8.267 ms
(8 rows)

CREATE INDEX
                             QUERY PLAN
--------------------------------------------------------------------
 Index Scan using guests_email on guests (actual rows=1.00 loops=1)
   Index Cond: (email = 'guest77777@example.com'::text)
   Index Searches: 1
   Buffers: shared hit=1 read=3
 Planning:
   Buffers: shared hit=21 read=1
 Planning Time: 0.190 ms
 Execution Time: 0.046 ms
(8 rows)
```

`Buffers` দেখুন: ৯৫১ page থেকে **৪**। সময় আট মিলিসেকেন্ড থেকে তার শতভাগের এক ভাগের কাছাকাছি। আর টেবিল দশ গুণ হলে প্রথমটি দশ গুণ হবে, দ্বিতীয়টি প্রায় একই থাকবে।

### ২. গাছটি সত্যিই দেখি

```sql
CREATE EXTENSION pageinspect;
SELECT level AS floors_above_leaf, root FROM bt_metap('guests_email');
SELECT itemoffset AS n, ctid AS child, convert_from(substr(decode(replace(data, ' ', ''), 'hex'), 2, 22), 'UTF8') AS from_here
FROM bt_page_items('guests_email', (SELECT root::int FROM bt_metap('guests_email'))) WHERE itemoffset BETWEEN 2 AND 5;
```

```text [নমুনা আউটপুট]
CREATE EXTENSION
 floors_above_leaf | root
-------------------+------
                 2 |  164
(1 row)

 n |  child  |       from_here
---+---------+------------------------
 2 | (163,1) | guest38869@example.com
 3 | (323,1) | guest67735@example.com
 4 | (482,1) | guest96601@example.com
(3 rows)
```

Leaf-এর ওপরে দুই তলা, মোট তিন। Root-এ মাত্র কয়েকটি সাইনবোর্ড: "guest38869-এর আগে হলে প্রথম দরজা, guest67735 পর্যন্ত হলে দ্বিতীয়..." (অক্ষর ধরে সাজানো, তাই `guest100` আসে `guest20`-এর আগে।) তিনটি page নেমে ঠিকানা, আর চতুর্থটি টেবিলের। আগের `Buffers`-এর ৪ ঠিক এখান থেকেই।

### ৩. কোন প্রশ্নে কাজে লাগে

সাজানো তালিকা যা পারে, index তা-ই পারে:

| প্রশ্ন | Index লাগে? | কেন |
| --- | --- | --- |
| `email = 'x'` | হ্যাঁ | সোজা নেমে যাওয়া |
| `day >= '...' AND day < '...'` | হ্যাঁ | শুরুতে নেমে পাশে হাঁটা |
| `ORDER BY id DESC LIMIT 5` | হ্যাঁ | শেষ থেকে পাঁচ পা |
| `name LIKE 'Mi%'` | হ্যাঁ* | "Mi" থেকে শুরু |
| `name LIKE '%tu'` | না | অভিধানে শেষ অক্ষর ধরে খোঁজা যায় না |
| `lower(email) = 'x'` | না | তালিকাটি `email`-এর, `lower(email)`-এর নয় |
| `price * 2 > 100` | না | লিখুন `price > 50` |

(* ভাষার নিয়মে সাজানো database-এ `text_pattern_ops` লাগে, [অধ্যায় ২৮](./other-indexes)।)

```sql
EXPLAIN (COSTS OFF) SELECT * FROM guests WHERE lower(email) = 'guest5@example.com';
CREATE INDEX guests_lower_email ON guests (lower(email));
EXPLAIN (COSTS OFF) SELECT * FROM guests WHERE lower(email) = 'guest5@example.com';
EXPLAIN (COSTS OFF) SELECT * FROM orders ORDER BY id DESC LIMIT 5;
```

```text [নমুনা আউটপুট]
                      QUERY PLAN
-------------------------------------------------------
 Seq Scan on guests
   Filter: (lower(email) = 'guest5@example.com'::text)
(2 rows)

CREATE INDEX
                           QUERY PLAN
-----------------------------------------------------------------
 Bitmap Heap Scan on guests
   Recheck Cond: (lower(email) = 'guest5@example.com'::text)
   ->  Bitmap Index Scan on guests_lower_email
         Index Cond: (lower(email) = 'guest5@example.com'::text)
(4 rows)

                      QUERY PLAN
-------------------------------------------------------
 Limit
   ->  Index Scan Backward using orders_pkey on orders
(2 rows)
```

`Backward`: শেষ leaf থেকে উল্টো হাঁটা। দশ লাখ সারি **সাজাতে হয়নি**।

### ৪. দাম: প্রতিটি লেখায়

```sql
CREATE TABLE plain (LIKE orders);
CREATE TABLE heavy (LIKE orders);
CREATE INDEX ON heavy (guest_id); CREATE INDEX ON heavy (day); CREATE INDEX ON heavy (total); CREATE INDEX ON heavy (status, day);
\timing on
INSERT INTO plain SELECT * FROM orders WHERE id <= 200000;
INSERT INTO heavy SELECT * FROM orders WHERE id <= 200000;
\timing off
SELECT pg_size_pretty(pg_table_size('heavy')) AS table_size, pg_size_pretty(pg_indexes_size('heavy')) AS index_size;
```

```text [নমুনা আউটপুট]
CREATE TABLE
CREATE TABLE
CREATE INDEX
CREATE INDEX
CREATE INDEX
CREATE INDEX
Timing is on.
INSERT 0 200000
Time: 128.533 ms
INSERT 0 200000
Time: 1112.636 ms (00:01.113)
Timing is off.
 table_size | index_size
------------+------------
 10 MB      | 9520 kB
(1 row)
```

চারটি index থাকায় ঢোকাতে সময় লাগল প্রায় **নয় গুণ**, আর index-গুলো মিলে টেবিলের সমান জায়গা নিল। প্রতিটি নতুন সারিতে চারটি অভিধানেও লিখতে হয়েছে।

## বলুন তো, index কি কাজে লাগবে?

`orders.status`-এ index দিলাম। ৯৪% `paid`। (ক) `WHERE status = 'paid'` (খ) `WHERE status = 'due'`

::: details উত্তর দেখুন
**ক: না।** প্রায় সব সারিই লাগবে। Index-এ গিয়ে ৯ লাখ বার টেবিলে লাফানোর চেয়ে সোজা পুরোটা পড়া দ্রুত। Planner সেটিই করবে।
**খ: হ্যাঁ।** ১%। আরও ভালো: শুধু `due`-দের জন্য ছোট একটি index ([অধ্যায় ২৭](./index-design))।
:::

## সাধারণ ভুল

**১. প্রতি ঘরে একটি করে index, "যদি লাগে"।** প্রতিটি `INSERT`-এ দাম। আগে query, পরে index।

**২. "Index দিলাম, তবু Seq Scan!"** টেবিল ছোট হলে, বা সারি অনেক লাগলে সেটিই ঠিক। Planner আপনার শত্রু নয় ([অধ্যায় ২৯](./planner))।

**৩. `PRIMARY KEY` বা `UNIQUE` ঘরে আবার index।** ওগুলোর index এমনিতেই আছে।

## পাঁচ লাইনে সারাংশ

1. Index হলো পাশে রাখা সাজানো তালিকা, সারির ঠিকানাসহ।
2. B-tree তিন-চার পা নেমে কোটির মধ্যে একটি পায়।
3. `=`, সীমা, ক্রম, শুরুর অক্ষর: চারটিই পারে।
4. ঘরের ওপর হিসাব বসালে index চেনে না, হিসাবটিরই index দিন।
5. প্রতিটি index প্রতিটি লেখায় দাম নেয়।

## নিজেকে যাচাই করুন

**১. ১০ কোটি সারিতে গাছ কয় তলা উঁচু হবে?**

::: details উত্তর
১০ লাখে ৩ তলা হলে, প্রতি তলা ৩০০-র মতো গুণ, তাই ১০ কোটিতে ৪। একশো গুণ ডেটা, **এক পা** বেশি। আর ওপরের তলাগুলো প্রায় সবসময় memory-তে থাকে।
:::

**২. `bigint`-এর চেয়ে লম্বা `text`-এর index উঁচু হতে পারে কেন?**

::: details উত্তর
চাবি লম্বা হলে এক page-এ কম ধরে, তাই প্রতি তলায় কম ভাগ, আর গাছ লম্বা। PostgreSQL সাইনবোর্ডে চাবির শুধু দরকারি অংশটুকু রাখে, তাই তফাত ততটা ভয়ের নয়।
:::

## হাতে-কলমে

`orders`-এ "১ মার্চ ২০২৫-এর সব অর্ডার" খুঁজুন: index ছাড়া আর index-সহ কত page (`Buffers`) লাগে মাপুন।

::: details সমাধান
```sql
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT count(*) FROM orders WHERE day = '2025-03-01';
CREATE INDEX orders_day ON orders (day);
VACUUM orders;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT count(*) FROM orders WHERE day = '2025-03-01';
```

```text [নমুনা আউটপুট]
                       QUERY PLAN
--------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   Buffers: shared hit=6433
   ->  Seq Scan on orders (actual rows=1000.00 loops=1)
         Filter: (day = '2025-03-01'::date)
         Rows Removed by Filter: 999000
         Buffers: shared hit=6433
 Planning:
   Buffers: shared hit=10
 Planning Time: 0.072 ms
 Execution Time: 38.237 ms
(10 rows)

CREATE INDEX
VACUUM
                                   QUERY PLAN
--------------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   Buffers: shared hit=1 read=4
   ->  Index Only Scan using orders_day on orders (actual rows=1000.00 loops=1)
         Index Cond: (day = '2025-03-01'::date)
         Heap Fetches: 0
         Index Searches: 1
         Buffers: shared hit=1 read=4
 Planning:
   Buffers: shared hit=6
 Planning Time: 0.083 ms
 Execution Time: 0.119 ms
(11 rows)
```

`Index Only Scan`: উত্তরটি index-এই ছিল, টেবিলে যেতেই হয়নি।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- অভিধান দিয়ে B-tree বোঝান।
- কোন তিন রকম শর্তে সাধারণ index কাজে আসে না?
- বেশি index-এর দাম কোথায় দিতে হয়?
