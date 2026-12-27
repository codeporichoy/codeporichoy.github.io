# ৩১. ধীর query খোঁজা ও সারানো

> **এই অধ্যায় শেষে পারবেন:** হাজার query-র মধ্যে আসল দোষীটি খুঁজে পেতে, আর সাতটি চেনা ধাঁচের প্রতিটি সারাতে।
>
> **আগে জানা দরকার:** [EXPLAIN](./explain), [Index নকশা](./index-design)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

"দোকান ধীর," সবাই বলে। তুহিন সবচেয়ে ধীর কাজটি ধরল: মাসে একবার গুদাম গোনা, তিন ঘণ্টা। রিনা মাথা নাড়লেন, "চায়ে চিনি মেশাতে তিন সেকেন্ড বেশি লাগে, কিন্তু দিনে **দুই হাজারবার**। আগে সেটা।"

ধীর মানে শুধু একবারে কত সময় নয়। **মোট সময় = একবারের সময় × কতবার।**

## সহজ করে ভাবুন: পাঁচ পা

**১. মোট সময়ে সবার ওপরেরটি ধরুন** → **২. `EXPLAIN ANALYZE`** → **৩. পতাকা দেখুন** → **৪. একটিমাত্র জিনিস বদলান** → **৫. আবার মাপুন**

## কোডে দেখি

### ১. দোষী ধরা: pg_stat_statements

এটি প্রতি ধরনের query-র হিসাব রাখে। একবার চালু করতে হয়, server আবার চালিয়ে:

```bash
docker exec db psql -U postgres -c "ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements'"
docker restart db > /dev/null
until docker exec db pg_isready -q -h localhost; do sleep 0.5; done
docker exec db psql -U postgres play -c "CREATE EXTENSION pg_stat_statements"
```

একটু ভিড় বানাই, তারপর দেখি:

```bash
docker exec db bash -c "for n in \$(seq 1 300); do echo \"SELECT * FROM orders WHERE guest_id = \$n;\"; done | psql -U postgres play > /dev/null"
docker exec db psql -U postgres play -c "SELECT area, count(*) FROM guests GROUP BY area" > /dev/null
docker exec db psql -U postgres play -c "SELECT left(query, 48) AS query, calls, round(total_exec_time) AS total_ms, round(mean_exec_time::numeric, 1) AS mean_ms FROM pg_stat_statements WHERE query LIKE 'SELECT%FROM%s %' AND query NOT LIKE '%pg_stat%' ORDER BY total_exec_time DESC LIMIT 2"
```

```text [নমুনা আউটপুট]
                      query                      | calls | total_ms | mean_ms
-------------------------------------------------+-------+----------+---------
 SELECT * FROM orders WHERE guest_id = $1        |   300 |     5964 |    19.9
 SELECT area, count(*) FROM guests GROUP BY area |     1 |       15 |    14.7
(2 rows)
```

মানগুলো `$1` হয়ে গেছে, তাই ৩০০টি একসাথে গোনা। প্রতিটি একা দেখলে কেউ "ধীর" বলত না।

### ২. ধাঁচ ১: ঘরের ওপর হিসাব

```sql
SET max_parallel_workers_per_gather = 0;
CREATE INDEX orders_day ON orders (day);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT count(*) FROM orders WHERE to_char(day, 'YYYY-MM') = '2025-03';
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT count(*) FROM orders WHERE day >= '2025-03-01' AND day < '2025-04-01';
```

```text [নমুনা আউটপুট]
SET
CREATE INDEX
                                          QUERY PLAN
-----------------------------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   ->  Seq Scan on orders (actual rows=31000.00 loops=1)
         Filter: (to_char((day)::timestamp with time zone, 'YYYY-MM'::text) = '2025-03'::text)
         Rows Removed by Filter: 969000
 Planning Time: 0.243 ms
 Execution Time: 269.758 ms
(6 rows)

                                    QUERY PLAN
----------------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   ->  Index Only Scan using orders_day on orders (actual rows=31000.00 loops=1)
         Index Cond: ((day >= '2025-03-01'::date) AND (day < '2025-04-01'::date))
         Heap Fetches: 0
         Index Searches: 1
 Planning Time: 0.124 ms
 Execution Time: 1.792 ms
(7 rows)
```

**ওষুধ:** ঘরটিকে একা রাখুন, হিসাব অন্য পাশে নিন।

### ৩. ধাঁচ ২: গভীর OFFSET

```sql
\timing on
SELECT id FROM orders ORDER BY id DESC LIMIT 1 OFFSET 900000;
SELECT id FROM orders WHERE id < 100001 ORDER BY id DESC LIMIT 1;
\timing off
```

```text [নমুনা আউটপুট]
Timing is on.
   id
--------
 100000
(1 row)

Time: 67.366 ms
   id
--------
 100000
(1 row)

Time: 0.323 ms
Timing is off.
```

**ওষুধ:** [keyset pagination](./sort-limit)।

### ৪. ধাঁচ ৩: সব গুনে "১–২০, মোট ১০,০০,০০০"

```sql
\timing on
SELECT count(*) FROM orders;
SELECT reltuples::bigint AS about FROM pg_class WHERE relname = 'orders';
SELECT count(*) FROM (SELECT 1 FROM orders WHERE status = 'paid' LIMIT 1001) AS few;
\timing off
```

```text [নমুনা আউটপুট]
Timing is on.
  count
---------
 1000000
(1 row)

Time: 26.089 ms
  about
---------
 1000000
(1 row)

Time: 0.594 ms
 count
-------
  1001
(1 row)

Time: 0.394 ms
Timing is off.
```

**ওষুধ:** ঠিক সংখ্যা কি সত্যিই লাগে? "প্রায় ১০ লাখ" প্রায় বিনামূল্যে, "১০০০+" খুব সস্তা।

### ৫. ধাঁচ ৪: OR দুই ঘরে

```sql
CREATE INDEX orders_guest ON orders (guest_id);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT o.id FROM orders o JOIN guests g ON g.id = o.guest_id WHERE o.id = 5 OR g.email = 'guest70000@example.com';
CREATE INDEX guests_email ON guests (email);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF)
SELECT o.id FROM orders o WHERE o.id = 5
UNION
SELECT o.id FROM orders o JOIN guests g ON g.id = o.guest_id WHERE g.email = 'guest70000@example.com';
```

```text [নমুনা আউটপুট]
CREATE INDEX
                                QUERY PLAN
---------------------------------------------------------------------------
 Hash Join (actual rows=5.00 loops=1)
   Hash Cond: (o.guest_id = g.id)
   Join Filter: ((o.id = 5) OR (g.email = 'guest70000@example.com'::text))
   Rows Removed by Join Filter: 999995
   ->  Seq Scan on orders o (actual rows=1000000.00 loops=1)
   ->  Hash (actual rows=100000.00 loops=1)
         Buckets: 131072  Batches: 1  Memory Usage: 6775kB
         ->  Seq Scan on guests g (actual rows=100000.00 loops=1)
 Planning Time: 0.456 ms
 Execution Time: 264.928 ms
(10 rows)

CREATE INDEX
                                          QUERY PLAN
----------------------------------------------------------------------------------------------
 Unique (actual rows=5.00 loops=1)
   ->  Sort (actual rows=5.00 loops=1)
         Sort Key: o.id
         Sort Method: quicksort  Memory: 25kB
         ->  Append (actual rows=5.00 loops=1)
               ->  Index Only Scan using orders_pkey on orders o (actual rows=1.00 loops=1)
                     Index Cond: (id = 5)
                     Heap Fetches: 0
                     Index Searches: 1
               ->  Nested Loop (actual rows=4.00 loops=1)
                     ->  Index Scan using guests_email on guests g (actual rows=1.00 loops=1)
                           Index Cond: (email = 'guest70000@example.com'::text)
                           Index Searches: 1
                     ->  Bitmap Heap Scan on orders o_1 (actual rows=4.00 loops=1)
                           Recheck Cond: (guest_id = g.id)
                           Heap Blocks: exact=4
                           ->  Bitmap Index Scan on orders_guest (actual rows=4.00 loops=1)
                                 Index Cond: (guest_id = g.id)
                                 Index Searches: 1
 Planning Time: 0.281 ms
 Execution Time: 0.112 ms
(21 rows)
```

`OR` দুই টেবিলে ছড়ালে কোনো একটি index যথেষ্ট নয়। **ওষুধ:** দুটি সহজ query, `UNION` দিয়ে জোড়া।

### ৬. বাকি তিন ধাঁচ

| ধাঁচ | লক্ষণ | ওষুধ |
| --- | --- | --- |
| **৫. N+1** | একই ছোট query শত শত বার | একটি join বা `= ANY($1)` ([অধ্যায় ৪১](./orm)) |
| **৬. অকারণ ঘর** | চওড়া সারি, `SELECT *`, TOAST | শুধু দরকারি ঘর |
| **৭. অপেক্ষা, কাজ নয়** | Plan দ্রুত, তবু ধীর | [Lock](./locks) বা connection-এর লাইন |

## বলুন তো, আগে কোনটি?

(ক) গড়ে ৪০০০ মিলিসেকেন্ড, দিনে ৫ বার। (খ) গড়ে ১২ মিলিসেকেন্ড, দিনে ২০ লাখ বার। (গ) গড়ে ৯০০ মিলিসেকেন্ড, দিনে ৩০০ বার, checkout-এ।

::: details উত্তর দেখুন
Server-এর চাপ কমাতে **খ**: দিনে প্রায় ৬.৭ ঘণ্টা কাজ, বাকিগুলো সেকেন্ড আর মিনিট। কিন্তু মানুষের কষ্ট কমাতে **গ**: টাকা দেওয়ার সময় এক সেকেন্ড দাঁড়ানো। দুটি আলাদা তালিকা: "server কী নিয়ে ব্যস্ত" আর "মানুষ কোথায় দাঁড়ায়"।
:::

## সাধারণ ভুল

**১. না মেপে index।** আগে-পরের দুটি plan রাখুন, লাভ না হলে index-টি মুছুন।

**২. একসাথে তিন বদল।** কোনটি কাজ করল জানবেন না।

**৩. সব দোষ database-এর।** Query ৫ মিলিসেকেন্ড, পাতা ২ সেকেন্ড। বাকি সময় app-এ, network-এ, বা ৪০০টি query-তে।

## পাঁচ লাইনে সারাংশ

1. মোট সময় = একবার × কতবার।
2. `pg_stat_statements` দিয়ে শুরু, আন্দাজে নয়।
3. ঘরটিকে একা রাখুন, হিসাব অন্য পাশে।
4. গভীর `OFFSET` আর অকারণ `count(*)` বাদ।
5. একটি বদল, আবার মাপা।

## নিজেকে যাচাই করুন

**১. `mean_ms` ছোট, কিন্তু `max` বিশাল। কী হতে পারে?**

::: details উত্তর
হয় কোনো মানে (অতিথি ১) অনেক সারি, নয় lock-এ আটকেছিল, নয় প্রথমবার disk থেকে এসেছিল। `stddev_exec_time` বড় হলে গড়ের ওপর ভরসা করবেন না।
:::

**২. Query ঠিক, index ঠিক, তবু দিনে দিনে ধীর। কী দেখবেন?**

::: details উত্তর
টেবিলে মৃত সারি জমছে কি না ([VACUUM](./vacuum)), আর ডেটা বেড়ে memory ছাড়িয়েছে কি না (`shared read` বাড়ছে)। দুটিই ধীরে ধীরে আসে, হঠাৎ নয়।
:::

## হাতে-কলমে

"গত সাত দিনের `due` অর্ডার, অতিথির নামসহ, নতুন আগে, ২০টি" query-টি লিখুন, plan দেখুন, আর একটি index দিয়ে `Rows Removed` শূন্যে নামান। (ডেটার শেষ দিন `2026-09-27`।)

::: details সমাধান
```sql
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF)
SELECT o.id, g.name, o.total FROM orders o JOIN guests g ON g.id = o.guest_id
WHERE o.status = 'due' AND o.day > '2026-09-20' ORDER BY o.day DESC, o.id DESC LIMIT 20;
CREATE INDEX due_newest ON orders (day, id) WHERE status = 'due';
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF)
SELECT o.id, g.name, o.total FROM orders o JOIN guests g ON g.id = o.guest_id
WHERE o.status = 'due' AND o.day > '2026-09-20' ORDER BY o.day DESC, o.id DESC LIMIT 20;
```

```text [নমুনা আউটপুট]
                                           QUERY PLAN
------------------------------------------------------------------------------------------------
 Limit (actual rows=20.00 loops=1)
   ->  Incremental Sort (actual rows=20.00 loops=1)
         Sort Key: o.day DESC, o.id DESC
         Presorted Key: o.day
         Full-sort Groups: 1  Sort Method: quicksort  Average Memory: 26kB  Peak Memory: 26kB
         ->  Nested Loop (actual rows=24.00 loops=1)
               ->  Index Scan Backward using orders_day on orders o (actual rows=24.00 loops=1)
                     Index Cond: (day > '2026-09-20'::date)
                     Filter: (status = 'due'::text)
                     Rows Removed by Filter: 3076
                     Index Searches: 1
               ->  Index Scan using guests_pkey on guests g (actual rows=1.00 loops=24)
                     Index Cond: (id = o.guest_id)
                     Index Searches: 24
 Planning Time: 0.161 ms
 Execution Time: 0.530 ms
(16 rows)

CREATE INDEX
                                        QUERY PLAN
------------------------------------------------------------------------------------------
 Limit (actual rows=20.00 loops=1)
   ->  Nested Loop (actual rows=20.00 loops=1)
         ->  Index Scan Backward using due_newest on orders o (actual rows=20.00 loops=1)
               Index Cond: (day > '2026-09-20'::date)
               Index Searches: 1
         ->  Index Scan using guests_pkey on guests g (actual rows=1.00 loops=20)
               Index Cond: (id = o.guest_id)
               Index Searches: 20
 Planning Time: 0.293 ms
 Execution Time: 0.129 ms
(10 rows)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রিনা কেন চিনি মেশানোটি আগে সারাতে বললেন?
- সাত ধাঁচের অন্তত পাঁচটি বলুন।
- "মোট কত" সস্তায় দেখানোর দুই উপায়?
