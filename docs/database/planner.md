# ২৯. Planner কীভাবে আন্দাজ করে

> **এই অধ্যায় শেষে পারবেন:** planner-এর আন্দাজ কোথা থেকে আসে তা দেখাতে, আর আন্দাজ ভুল হলে `ANALYZE`, extended statistics বা ঠিক লেখা দিয়ে সারাতে।
>
> **আগে জানা দরকার:** [EXPLAIN](./explain)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

বিয়েবাড়ির অর্ডার: "মেহমান আসবেন।" কতজন? রিনা জানেন না, কিন্তু রান্না **এখনই** শুরু করতে হবে। দশজন হলে ছোট হাঁড়ি, হাজার হলে ডেকচি। তিনি গত তিন বছরের খাতা দেখলেন আর আন্দাজ করলেন ৩০০।

আন্দাজ ৩০০ আর এলেন ৩২০, সমস্যা নেই। এলেন **১৫,০০০**, আর হাতে ছোট হাঁড়ি। Planner-এর ধীর query-র গল্প প্রায় সবসময় এটিই।

## সহজ করে ভাবুন: নমুনা, আর দামের খাতা

Planner একটি query চালানোর নানা পথ ভাবে, প্রতিটির **দাম** হিসাব করে, সস্তাটি নেয়। দাম লাগে দুটি জিনিস থেকে:

1. **কয় সারি?** `ANALYZE` টেবিলের একটি নমুনা দেখে (ডিফল্টে ৩০,০০০ সারি) পরিসংখ্যান রাখে।
2. **কোন কাজের কত দাম?** একটি page ক্রমে পড়া ১, এলোমেলো জায়গা থেকে ৪, এক সারি দেখা ০.০১।

## কোডে দেখি

### ১. পরিসংখ্যানের খাতা

```sql
SELECT attname, n_distinct, most_common_vals::text::text[] AS common, most_common_freqs AS freqs
FROM pg_stats WHERE tablename = 'orders' AND attname = 'status';
SELECT n_distinct, (most_common_vals::text::int[])[1:3] AS common, most_common_freqs[1:3] AS freqs, (histogram_bounds::text::int[])[1:4] AS histogram
FROM pg_stats WHERE tablename = 'orders' AND attname = 'guest_id';
```

```text [নমুনা আউটপুট]
 attname | n_distinct |        common        |             freqs
---------+------------+----------------------+--------------------------------
 status  |          3 | {paid,cancelled,due} | {0.9396667,0.0498,0.010533334}
(1 row)

 n_distinct | common  |               freqs               |    histogram
------------+---------+-----------------------------------+------------------
      61367 | {1,2,8} | {0.0032666668,0.0010666667,0.001} | {25,189,291,391}
(1 row)
```

তিন রকম তথ্য: কত আলাদা মান, সবচেয়ে ঘন মান আর তাদের ভাগ, আর বাকিদের সমান ভাগে কাটা সীমা (histogram)।

### ২. একই query, আলাদা পথ

```sql
SET max_parallel_workers_per_gather = 0;
CREATE INDEX ON orders (guest_id);
EXPLAIN SELECT * FROM orders WHERE guest_id = 1;
EXPLAIN SELECT * FROM orders WHERE guest_id = 60000;
EXPLAIN SELECT * FROM orders WHERE guest_id < 60000;
```

```text [নমুনা আউটপুট]
SET
CREATE INDEX
                                      QUERY PLAN
--------------------------------------------------------------------------------------
 Bitmap Heap Scan on orders  (cost=41.74..5530.63 rows=3267 width=21)
   Recheck Cond: (guest_id = 1)
   ->  Bitmap Index Scan on orders_guest_id_idx  (cost=0.00..40.93 rows=3267 width=0)
         Index Cond: (guest_id = 1)
(4 rows)

                                    QUERY PLAN
-----------------------------------------------------------------------------------
 Bitmap Heap Scan on orders  (cost=4.55..66.36 rows=16 width=21)
   Recheck Cond: (guest_id = 60000)
   ->  Bitmap Index Scan on orders_guest_id_idx  (cost=0.00..4.54 rows=16 width=0)
         Index Cond: (guest_id = 60000)
(4 rows)

                           QUERY PLAN
----------------------------------------------------------------
 Seq Scan on orders  (cost=0.00..18933.00 rows=776206 width=21)
   Filter: (guest_id < 60000)
(2 rows)
```

তিনটি আন্দাজই বাস্তবের খুব কাছে, আর পথ আলাদা। অতিথি ১ ঘন মানের তালিকায় আছেন, তাই ৩২৬৭ (আসলে ৩২১০)। অতিথি ৬০০০০ নেই, তাই "বাকিদের গড়"। আর তৃতীয়টিতে চার ভাগের তিন ভাগ সারি লাগবে, তাই index ফেলে সোজা পুরোটা পড়া।

### ৩. দামের হিসাব, হাতে

```sql
EXPLAIN SELECT * FROM orders WHERE total > 0;
SELECT relpages, reltuples, relpages * 1.0 + reltuples * 0.01 + reltuples * 0.0025 AS my_cost FROM pg_class WHERE relname = 'orders';
```

```text [নমুনা আউটপুট]
                           QUERY PLAN
----------------------------------------------------------------
 Seq Scan on orders  (cost=0.00..18933.00 rows=999903 width=21)
   Filter: (total > 0)
(2 rows)

 relpages | reltuples | my_cost
----------+-----------+---------
     6433 |     1e+06 |   18933
(1 row)
```

হুবহু এক: page × ১, সারি × ০.০১, আর শর্ত যাচাই × ০.০০২৫। কোনো জাদু নেই।

### ৪. ভুল আন্দাজ ১: পুরোনো নমুনা

```sql
CREATE TABLE fresh (id int, kind text) WITH (autovacuum_enabled = off);
INSERT INTO fresh SELECT n, 'old' FROM generate_series(1, 1000) n;
ANALYZE fresh;
INSERT INTO fresh SELECT n, 'new' FROM generate_series(1, 100000) n;
EXPLAIN SELECT * FROM fresh WHERE kind = 'new';
ANALYZE fresh;
EXPLAIN SELECT * FROM fresh WHERE kind = 'new';
```

```text [নমুনা আউটপুট]
CREATE TABLE
INSERT 0 1000
ANALYZE
INSERT 0 100000
                       QUERY PLAN
--------------------------------------------------------
 Seq Scan on fresh  (cost=0.00..1564.50 rows=1 width=8)
   Filter: (kind = 'new'::text)
(2 rows)

ANALYZE
                         QUERY PLAN
-------------------------------------------------------------
 Seq Scan on fresh  (cost=0.00..1709.50 rows=100064 width=8)
   Filter: (kind = 'new'::text)
(2 rows)
```

আগে ভেবেছিল **১** সারি, আসলে এক লাখ। Autovacuum সাধারণত নিজেই `ANALYZE` চালায়, কিন্তু এক মিনিট মতো দেরিতে। তাই **বড় ডেটা ঢোকানোর পরপরই নিজে `ANALYZE` চালান**।

### ৫. ভুল আন্দাজ ২: জোড়া বাঁধা ঘর

Planner ভাবে দুটি শর্ত একে অন্যের কথা জানে না, তাই সম্ভাবনা **গুণ** করে। কিন্তু শহর আর এলাকা জোড়া বাঁধা:

```sql
CREATE TABLE homes (city text, area text);
INSERT INTO homes SELECT CASE WHEN n % 10 < 5 THEN 'Dhaka' ELSE 'Sylhet' END, CASE WHEN n % 10 < 5 THEN 'Mirpur' ELSE 'Zindabazar' END FROM generate_series(1, 100000) n;
ANALYZE homes;
EXPLAIN SELECT * FROM homes WHERE city = 'Dhaka' AND area = 'Mirpur';
CREATE STATISTICS homes_together (dependencies, mcv) ON city, area FROM homes;
ANALYZE homes;
EXPLAIN SELECT * FROM homes WHERE city = 'Dhaka' AND area = 'Mirpur';
```

```text [নমুনা আউটপুট]
CREATE TABLE
INSERT 0 100000
ANALYZE
                           QUERY PLAN
----------------------------------------------------------------
 Seq Scan on homes  (cost=0.00..2089.00 rows=24774 width=15)
   Filter: ((city = 'Dhaka'::text) AND (area = 'Mirpur'::text))
(2 rows)

CREATE STATISTICS
ANALYZE
                           QUERY PLAN
----------------------------------------------------------------
 Seq Scan on homes  (cost=0.00..2089.00 rows=50223 width=14)
   Filter: ((city = 'Dhaka'::text) AND (area = 'Mirpur'::text))
(2 rows)
```

অর্ধেক × অর্ধেক = সিকি ভেবেছিল। "এই দুটি একসাথে দেখো" বলতেই ঠিক। এখানে দ্বিগুণের ভুল, কিন্তু চার-পাঁচটি জোড়া শর্তে ভুলটি **হাজার গুণ** হতে পারে।

### ৬. ভুল আন্দাজ ৩: planner যা দেখতে পায় না

`WHERE lower(name) = ...` বা `WHERE total * 2 > 100`: এর কোনো নমুনা নেই, তাই একটি বাঁধা আন্দাজ (`=` হলে আধা শতাংশ)। সমাধান: শর্তটি সোজা করে লেখা, অথবা ওই হিসাবের index, তাতে `ANALYZE` তারও নমুনা রাখে।

## বলুন তো, কী বদলাবেন?

SSD-তে চলা server। Planner বারবার `Seq Scan` নেয়, অথচ জোর করে index দিলে তিন গুণ দ্রুত। আন্দাজের সারির সংখ্যা ঠিক।

::: details উত্তর দেখুন
সারি ঠিক, তাই **দাম** ভুল। `random_page_cost = 4` ঘোরা চাকতির যুগের সংখ্যা। SSD-তে এলোমেলো পড়া প্রায় ক্রমের মতোই, তাই ১.১ দিন ([অধ্যায় ৫২](./tuning))। আর `enable_seqscan = off` production-এ নয়, সেটি শুধু পরীক্ষার জন্য।
:::

## সাধারণ ভুল

**১. Planner-কে বোকা ভেবে জোর করা।** আগে দেখুন আন্দাজ আর আসল সারি মেলে কি না। না মিললে সমস্যা তথ্যে।

**২. বড় migration-এর পরে `ANALYZE` ভোলা।** সকালে সব ধীর, আর দুপুরে রহস্যজনকভাবে ঠিক।

**৩. একটি দামি query-র জন্য পুরো server-এর setting বদলানো।** Setting শুধু ওই transaction-এ দিন: `SET LOCAL ...`।

## পাঁচ লাইনে সারাংশ

1. Planner নমুনা থেকে সারি আন্দাজ করে, তারপর দাম।
2. একই query, আলাদা মান, আলাদা plan হতেই পারে।
3. বড় বদলের পরে `ANALYZE`।
4. জোড়া বাঁধা ঘরে `CREATE STATISTICS`।
5. ভুল plan-এ আগে "আন্দাজ বনাম আসল" মেলান।

## নিজেকে যাচাই করুন

**১. Prepared statement-এ `guest_id = $1`। Planner মান না জেনে কী করে?**

::: details উত্তর
প্রথম পাঁচবার আসল মান দেখে আলাদা plan বানায়, তারপর একটি সাধারণ (generic) plan-এর দাম কাছাকাছি হলে সেটিই রেখে দেয়। মান খুব অসমান হলে (অতিথি ১ বনাম ৬০০০০) সেটি ভুল হতে পারে, তখন `plan_cache_mode = force_custom_plan`।
:::

**২. PostgreSQL-এ কি query-তে "এই index-টি নাও" বলা যায়?**

::: details উত্তর
SQL-এ না। PostgreSQL 19-এ `pg_plan_advice` নামের একটি extension এসেছে, আগে থেকে আছে `pg_hint_plan`। শেষ অস্ত্র হিসেবে ভালো। আগে তথ্য ঠিক করুন, কারণ আজকের ঠিক পরামর্শ ডেটা বদলালে কালকের ভুল।
:::

## হাতে-কলমে

`orders`-এ `status = 'due' AND guest_id = 1`-এর আন্দাজ আর আসল মেলান। তারপর `day` আর `id`-র সম্পর্ক planner জানে না, এমন একটি query লিখে ভুল আন্দাজ দেখান।

::: details সমাধান
```sql
EXPLAIN (ANALYZE, TIMING OFF, BUFFERS OFF, SUMMARY OFF) SELECT * FROM orders WHERE status = 'due' AND guest_id = 1;
EXPLAIN (ANALYZE, TIMING OFF, BUFFERS OFF, SUMMARY OFF) SELECT * FROM orders WHERE id > 900000 AND day < '2025-01-01';
```

```text [নমুনা আউটপুট]
                                                     QUERY PLAN
--------------------------------------------------------------------------------------------------------------------
 Bitmap Heap Scan on orders  (cost=40.94..5537.99 rows=34 width=21) (actual rows=29.00 loops=1)
   Recheck Cond: (guest_id = 1)
   Filter: (status = 'due'::text)
   Rows Removed by Filter: 3180
   Heap Blocks: exact=2526
   ->  Bitmap Index Scan on orders_guest_id_idx  (cost=0.00..40.93 rows=3267 width=0) (actual rows=3209.00 loops=1)
         Index Cond: (guest_id = 1)
         Index Searches: 1
(8 rows)

                                                 QUERY PLAN
-------------------------------------------------------------------------------------------------------------
 Index Scan using orders_pkey on orders  (cost=0.42..3812.71 rows=36610 width=21) (actual rows=0.00 loops=1)
   Index Cond: (id > 900000)
   Filter: (day < '2025-01-01'::date)
   Rows Removed by Filter: 100000
   Index Searches: 1
(5 rows)
```

দ্বিতীয়টিতে planner ভাবছে নম্বর আর দিন আলাদা কথা, তাই হাজার হাজার সারি আশা করছে। আমরা জানি বড় নম্বর মানে নতুন দিন, তাই একটিও নেই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Planner কোন দুটি জিনিস থেকে দাম বানায়?
- আন্দাজ ভুল হওয়ার তিন কারণ?
- বড় ডেটা ঢোকানোর পর প্রথম কাজ কী?
