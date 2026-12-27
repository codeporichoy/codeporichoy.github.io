# ২৮. GIN, GiST, BRIN, Hash

> **এই অধ্যায় শেষে পারবেন:** B-tree যেখানে হার মানে (লেখার মাঝখানে, তালিকার ভেতরে, সময়ের ঠোকাঠুকি, বিশাল log), সেখানে ঠিক index-টি বাছতে।
>
> **আগে জানা দরকার:** [B-tree](./btree)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

রান্নার বইয়ের পেছনে একটি সূচি থাকে: "আদা: পাতা ৪, ১৭, ৫২"। সামনের সূচিপত্র ধরে রান্নার **নাম** পাওয়া যায়, কিন্তু "আদা আছে এমন সব রান্না" পেতে পেছনেরটি লাগে।

একই বই, দুটি আলাদা সূচি, কারণ দুটি আলাদা **প্রশ্ন**।

## সহজ করে ভাবুন: কোন প্রশ্নে কোন সূচি

| Index | উপমা | প্রশ্ন |
| --- | --- | --- |
| **B-tree** | অভিধান | সমান, ছোট-বড়, ক্রম |
| **GIN** | বইয়ের পেছনের সূচি | এই তালিকা, JSON বা লেখার **ভেতরে** কি এটি আছে? |
| **GiST** | এলাকার map | ছুঁয়েছে? কাছে? ভেতরে? |
| **BRIN** | বাক্সের গায়ে "মার্চ থেকে এপ্রিল" | বিশাল, ক্রমে জমা ডেটায় সীমা |
| **Hash** | locker-এর নম্বর | শুধু সমান |

## কোডে দেখি

### ১. GIN: লেখার মাঝখানে খোঁজা

`LIKE '%7777%'` B-tree পারে না। `pg_trgm` লেখাকে তিন অক্ষরের টুকরোয় ভাঙে, আর GIN সেই টুকরোগুলোর পেছনের সূচি:

```sql
SET max_parallel_workers_per_gather = 0;
CREATE EXTENSION pg_trgm;
SELECT show_trgm('milk tea');
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT name FROM guests WHERE name LIKE '%7777%';
CREATE INDEX guests_name_trgm ON guests USING gin (name gin_trgm_ops);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT name FROM guests WHERE name LIKE '%7777%';
```

```text [নমুনা আউটপুট]
SET
CREATE EXTENSION
                     show_trgm
---------------------------------------------------
 {"  m","  t"," mi"," te","ea ",ilk,"lk ",mil,tea}
(1 row)

                   QUERY PLAN
------------------------------------------------
 Seq Scan on guests (actual rows=19.00 loops=1)
   Filter: (name ~~ '%7777%'::text)
   Rows Removed by Filter: 99981
 Planning Time: 0.304 ms
 Execution Time: 7.661 ms
(5 rows)

CREATE INDEX
                                QUERY PLAN
--------------------------------------------------------------------------
 Bitmap Heap Scan on guests (actual rows=19.00 loops=1)
   Recheck Cond: (name ~~ '%7777%'::text)
   Rows Removed by Index Recheck: 261
   Heap Blocks: exact=101
   ->  Bitmap Index Scan on guests_name_trgm (actual rows=280.00 loops=1)
         Index Cond: (name ~~ '%7777%'::text)
         Index Searches: 1
 Planning Time: 0.201 ms
 Execution Time: 0.243 ms
(9 rows)
```

GIN দেয় সম্ভাব্যদের তালিকা, তারপর টেবিলে গিয়ে আসল লেখা **মিলিয়ে** দেখে (`Recheck`)। খোঁজার লেখা তিন অক্ষরের কম হলে লাভ নেই।

### ২. GIN: তালিকার ভেতরে

```sql
CREATE TABLE posts (id int PRIMARY KEY, tags text[] NOT NULL);
INSERT INTO posts SELECT n, ARRAY['tag' || n % 1000, 'tag' || n % 777, 'all'] FROM generate_series(1, 200000) n;
CREATE INDEX posts_tags ON posts USING gin (tags);
VACUUM ANALYZE posts;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT id FROM posts WHERE tags @> ARRAY['tag5', 'tag12'];
```

```text [নমুনা আউটপুট]
CREATE TABLE
INSERT 0 200000
CREATE INDEX
VACUUM
                            QUERY PLAN
------------------------------------------------------------------
 Bitmap Heap Scan on posts (actual rows=1.00 loops=1)
   Recheck Cond: (tags @> '{tag5,tag12}'::text[])
   Heap Blocks: exact=1
   Buffers: shared hit=6
   ->  Bitmap Index Scan on posts_tags (actual rows=1.00 loops=1)
         Index Cond: (tags @> '{tag5,tag12}'::text[])
         Index Searches: 1
         Buffers: shared hit=5
 Planning:
   Buffers: shared hit=28
(10 rows)
```

দুটি tag-এর তালিকা আলাদা এনে মিলিয়েছে, টেবিলে গেছে শুধু যেগুলো দুটিতেই আছে সেগুলোর জন্য। দাম: এক সারি ঢোকাতে তিনটি সূচিতে লেখা, তাই GIN-এ লেখা ধীর।

### ৩. GiST: কাছের জন

GiST "ছুঁয়েছে কি?" আগেই দেখেছি [booking](./constraints)-এ। তার আরেক গুণ, দূরত্ব ধরে সাজানো। "আমার সবচেয়ে কাছের তিনটি দোকান":

```sql
CREATE TABLE shops (id int PRIMARY KEY, place point NOT NULL);
SELECT setseed(0.1) \gset
INSERT INTO shops SELECT n, point(random() * 100, random() * 100) FROM generate_series(1, 200000) n;
CREATE INDEX shops_place ON shops USING gist (place);
SELECT id, round((place <-> point(50, 50))::numeric, 3) AS distance FROM shops ORDER BY place <-> point(50, 50) LIMIT 3;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT id FROM shops ORDER BY place <-> point(50, 50) LIMIT 3;
```

```text [নমুনা আউটপুট]
CREATE TABLE
INSERT 0 200000
CREATE INDEX
   id   | distance
--------+----------
 110142 |    0.098
 150423 |    0.173
  94137 |    0.189
(3 rows)

                               QUERY PLAN
------------------------------------------------------------------------
 Limit (actual rows=3.00 loops=1)
   Buffers: shared hit=7
   ->  Index Scan using shops_place on shops (actual rows=3.00 loops=1)
         Order By: (place <-> '(50,50)'::point)
         Index Searches: 1
         Buffers: shared hit=7
(6 rows)
```

দুই লাখ দোকানের দূরত্ব না মেপেই। আসল পৃথিবীর map-এ লাগে **PostGIS** extension, যা গোল পৃথিবী বোঝে, কিন্তু ভেতরে এই GiST-ই।

### ৪. BRIN: বাক্সের গায়ে লেখা

`orders` ঢুকেছে দিনের ক্রমে। তাই পাশাপাশি page-এ কাছাকাছি দিন। BRIN প্রতি ১২৮ page-এর জন্য রাখে শুধু **সবচেয়ে ছোট আর বড়** মান:

```sql
CREATE INDEX day_btree ON orders (day);
CREATE INDEX day_brin ON orders USING brin (day) WITH (pages_per_range = 32);
SELECT relname, pg_size_pretty(pg_relation_size(oid)) AS size FROM pg_class WHERE relname IN ('day_btree', 'day_brin') ORDER BY 1;
DROP INDEX day_btree;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT count(*) FROM orders WHERE day BETWEEN '2025-03-01' AND '2025-03-07';
```

```text [নমুনা আউটপুট]
CREATE INDEX
CREATE INDEX
  relname  |  size
-----------+---------
 day_brin  | 24 kB
 day_btree | 7168 kB
(2 rows)

DROP INDEX
                                       QUERY PLAN
-----------------------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   Buffers: shared hit=72
   ->  Bitmap Heap Scan on orders (actual rows=7000.00 loops=1)
         Recheck Cond: ((day >= '2025-03-01'::date) AND (day <= '2025-03-07'::date))
         Rows Removed by Index Recheck: 2951
         Heap Blocks: lossy=64
         Buffers: shared hit=72
         ->  Bitmap Index Scan on day_brin (actual rows=640.00 loops=1)
               Index Cond: ((day >= '2025-03-01'::date) AND (day <= '2025-03-07'::date))
               Index Searches: 1
               Buffers: shared hit=8
 Planning:
   Buffers: shared hit=44
 Planning Time: 0.113 ms
 Execution Time: 0.871 ms
(15 rows)
```

৭ MB-র জায়গায় ২৪ **KB**, তিনশো ভাগের এক ভাগ। তবু ৬৪৩৩ page-এর মধ্যে পড়তে হলো মাত্র ৭২টি। কৌশলটি: "এই ৩২টি বাক্সে মার্চের প্রথম সপ্তাহ **থাকতে পারে**, বাকিগুলোয় অসম্ভব"। তারপর সন্দেহের বাক্সগুলো খুলে মিলিয়ে নেওয়া (`Rows Removed by Index Recheck`)।

শর্ত একটাই: ডেটা disk-এও ওই ক্রমে থাকতে হবে। `guest_id`-তে BRIN দিলে প্রতি বাক্সের গায়ে লেখা থাকত "১ থেকে ১,০০,০০০", একদম অকেজো। Log, sensor, পুরোনো অর্ডারে চমৎকার।

### ৫. Hash, আর একটি ছোট B-tree কৌশল

Hash শুধু `=` জানে। লম্বা চাবিতে (যেমন URL) ছোট হতে পারে, নইলে B-tree-ই নিন। আর ভাষার নিয়মে সাজানো database-এ `LIKE 'Guest 77%'`:

```sql
CREATE INDEX name_plain ON guests (name);
DROP INDEX guests_name_trgm;
EXPLAIN (COSTS OFF) SELECT name FROM guests WHERE name LIKE 'Guest 7777%';
CREATE INDEX name_pattern ON guests (name text_pattern_ops);
EXPLAIN (COSTS OFF) SELECT name FROM guests WHERE name LIKE 'Guest 7777%';
```

```text [নমুনা আউটপুট]
CREATE INDEX
DROP INDEX
               QUERY PLAN
-----------------------------------------
 Seq Scan on guests
   Filter: (name ~~ 'Guest 7777%'::text)
(2 rows)

CREATE INDEX
                                    QUERY PLAN
----------------------------------------------------------------------------------
 Index Only Scan using name_pattern on guests
   Index Cond: ((name ~>=~ 'Guest 7777'::text) AND (name ~<~ 'Guest 7778'::text))
   Filter: (name ~~ 'Guest 7777%'::text)
(3 rows)
```

প্রথম index-টি ভাষার ক্রমে সাজানো, আর `LIKE` চায় অক্ষরের নম্বরের ক্রম। `text_pattern_ops` সেই ক্রমে সাজায়।

## বলুন তো, কোন index?

(ক) `events` টেবিল, ২০০ কোটি সারি, `WHERE at` এক দিনের। (খ) `products.extra @> '{"color": "red"}'`। (গ) "এই গাড়ির ২ কিলোমিটারের মধ্যে কে?" (ঘ) `WHERE token = '...'`।

::: details উত্তর দেখুন
**ক: BRIN** (বা [partition](./partitioning), বা দুটিই)। **খ: GIN।** **গ: GiST** (PostGIS)। **ঘ: B-tree**, `UNIQUE`-সহ। Hash-ও চলে, কিন্তু `UNIQUE` দিতে পারে না।
:::

## সাধারণ ভুল

**১. ছোট টেবিলে GIN।** কয়েকশো সারির `LIKE '%...%'` এমনিতেই এক মিলিসেকেন্ডের কম।

**২. এলোমেলো ঢোকা ডেটায় BRIN।** `correlation` দেখে নিন: `SELECT correlation FROM pg_stats WHERE tablename = 'orders' AND attname = 'day'`। ১-এর কাছে হলে ভালো।

**৩. একই ঘরে তিন রকম index রেখে দেওয়া।** পরীক্ষার পর বাকিগুলো মুছুন।

## পাঁচ লাইনে সারাংশ

1. প্রশ্নের ধরনই index বাছে।
2. ভেতরে খোঁজা: GIN। ছোঁয়া, কাছে: GiST।
3. বিশাল আর ক্রমে জমা: BRIN, অবিশ্বাস্য ছোট।
4. `LIKE 'abc%'`: `text_pattern_ops`। `LIKE '%abc%'`: trigram।
5. বেশির ভাগ সময় উত্তর এখনো B-tree।

## নিজেকে যাচাই করুন

**১. GIN-এ লেখা ধীর। PostgreSQL কীভাবে একটু সামলায়?**

::: details উত্তর
নতুন সারির টুকরোগুলো প্রথমে একটি ছোট "পরে সাজাব" তালিকায় জমে (`fastupdate`), পরে একসাথে বসানো হয়। খোঁজার সময় ওই তালিকাটিও পড়তে হয়, তাই সেটি বড় হলে খোঁজা মাঝে মাঝে ধীর লাগে।
:::

**২. বানান ভুল করে "Gest 777" লিখলে trigram কি পাবে?**

::: details উত্তর
`LIKE` দিয়ে না, কিন্তু `similarity` দিয়ে হ্যাঁ: `WHERE name % 'Gest 777' ORDER BY name <-> 'Gest 777'`। কত টুকরো মেলে, তার ভাগ দেখে। [অধ্যায় ৪৪](./search)-এ করব।
:::

## হাতে-কলমে

`guest_id` আর `day`-র `correlation` দেখুন। তারপর `guest_id`-তে BRIN বানিয়ে দেখান সেটি কেন কাজে আসে না।

::: details সমাধান
```sql
SELECT attname, round(correlation::numeric, 3) AS correlation FROM pg_stats WHERE tablename = 'orders' AND attname IN ('day', 'guest_id') ORDER BY 1;
CREATE INDEX guest_brin ON orders USING brin (guest_id);
SET enable_seqscan = off;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM orders WHERE guest_id = 777;
RESET enable_seqscan;
```

```text [নমুনা আউটপুট]
 attname  | correlation
----------+-------------
 day      |       1.000
 guest_id |       0.000
(2 rows)

CREATE INDEX
SET
                                 QUERY PLAN
----------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   Buffers: shared hit=6447
   ->  Bitmap Heap Scan on orders (actual rows=52.00 loops=1)
         Recheck Cond: (guest_id = 777)
         Rows Removed by Index Recheck: 999948
         Heap Blocks: lossy=6433
         Buffers: shared hit=6447
         ->  Bitmap Index Scan on guest_brin (actual rows=64330.00 loops=1)
               Index Cond: (guest_id = 777)
               Index Searches: 1
               Buffers: shared hit=14
 Planning:
   Buffers: shared hit=21
(13 rows)

RESET
```

জোর করে চালালেও সব page পড়েছে: প্রতি বাক্সেই ৭৭৭ **থাকতে পারে**। (`enable_seqscan = off` শুধু পরীক্ষার জন্য, production-এ নয়।)
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- পাঁচ রকম index আর পাঁচটি উপমা?
- BRIN এত ছোট কেন, আর কোন শর্তে কাজ করে?
- `LIKE '%7777%'` কীভাবে দ্রুত হয়?
