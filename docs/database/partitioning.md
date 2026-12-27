# ৪৯. Partitioning: এক টেবিল, অনেক ড্রয়ার

> **এই অধ্যায় শেষে পারবেন:** বড় টেবিলকে মাস ধরে ভাগ করতে, পুরোনো মাস এক মুহূর্তে ফেলে দিতে, আর বলতে কখন ভাগ করা **উচিত নয়**।
>
> **আগে জানা দরকার:** [Index নকশা](./index-design), [VACUUM](./vacuum)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

রসিদের একটি বিশাল বস্তা, পাঁচ বছরের। হিসাবরক্ষক বললেন, "২০২৪-এর জানুয়ারির রসিদ ফেলে দিন।" তুহিন সারা দিন একটি একটি করে বাছলেন, বস্তার ভেতরে ফাঁকা জায়গা হলো, বস্তা ছোট হলো না।

পরের বছর থেকে **প্রতি মাসে একটি ড্রয়ার**। পুরোনো মাস? ড্রয়ারটি টেনে খুলে উল্টে দাও। দুই সেকেন্ড।

## সহজ করে ভাবুন

বাইরে থেকে টেবিল একটাই। ভেতরে অনেকগুলো, প্রতিটির নিজের file, নিজের index। Database নিজেই সারিকে ঠিক ড্রয়ারে রাখে, আর query-তে মাস বলা থাকলে শুধু ওই ড্রয়ার খোলে (**pruning**)।

| ধরন | ভাগ | কখন |
| --- | --- | --- |
| `RANGE` | তারিখ, id-র সীমা | log, অর্ডার, sensor |
| `LIST` | দেশ, দোকান | অল্প কয়েকটি, আলাদা দল |
| `HASH` | এলোমেলো সমান ভাগ | শুধু ভাগ করতে চান, পুরোনো ফেলা নেই |

## কোডে দেখি

### ১. ভাগ করা টেবিল

```sql
CREATE TABLE receipts (
  id       bigint NOT NULL,
  guest_id int NOT NULL,
  day      date NOT NULL,
  total    int NOT NULL,
  PRIMARY KEY (day, id)
) PARTITION BY RANGE (day);

DO $$
DECLARE month date;
BEGIN
  FOR month IN SELECT generate_series('2024-01-01'::date, '2026-12-01', '1 month')::date LOOP
    EXECUTE format('CREATE TABLE %I PARTITION OF receipts FOR VALUES FROM (%L) TO (%L)',
                   to_char(month, '"receipts_"YYYY_MM'), month, (month + interval '1 month')::date);
  END LOOP;
END $$;
INSERT INTO receipts SELECT id, guest_id, day, total FROM orders;
CREATE INDEX ON receipts (guest_id, day);
ANALYZE receipts;
SELECT tableoid::regclass AS drawer, count(*) FROM receipts GROUP BY 1 ORDER BY 1 LIMIT 3;
```

```text [আউটপুট]
CREATE TABLE
DO
INSERT 0 1000000
CREATE INDEX
ANALYZE
      drawer      | count
------------------+-------
 receipts_2024_01 | 30999
 receipts_2024_02 | 29000
 receipts_2024_03 | 31000
(3 rows)
```

Primary key-তে `day` রাখতেই হলো। কারণ প্রতিটি ড্রয়ার শুধু **নিজের** ভেতরে অনন্যতা দেখতে পারে। তাই "সব ড্রয়ার মিলিয়ে `id` অনন্য" PostgreSQL কথা দিতে পারে না।

### ২. Pruning

```sql
SET max_parallel_workers_per_gather = 0;
EXPLAIN (COSTS OFF) SELECT sum(total) FROM receipts WHERE day >= '2025-03-01' AND day < '2025-05-01';
EXPLAIN (COSTS OFF, SUMMARY OFF) SELECT sum(total) FROM receipts WHERE to_char(day, 'YYYY-MM') = '2025-03' AND day < '2024-04-01';
```

```text [আউটপুট]
SET
                                     QUERY PLAN
------------------------------------------------------------------------------------
 Aggregate
   ->  Append
         ->  Seq Scan on receipts_2025_03 receipts_1
               Filter: ((day >= '2025-03-01'::date) AND (day < '2025-05-01'::date))
         ->  Seq Scan on receipts_2025_04 receipts_2
               Filter: ((day >= '2025-03-01'::date) AND (day < '2025-05-01'::date))
(6 rows)

                                                              QUERY PLAN
--------------------------------------------------------------------------------------------------------------------------------------
 Aggregate
   ->  Append
         ->  Seq Scan on receipts_2024_01 receipts_1
               Filter: ((day < '2024-04-01'::date) AND (to_char((day)::timestamp with time zone, 'YYYY-MM'::text) = '2025-03'::text))
         ->  Seq Scan on receipts_2024_02 receipts_2
               Filter: ((day < '2024-04-01'::date) AND (to_char((day)::timestamp with time zone, 'YYYY-MM'::text) = '2025-03'::text))
         ->  Seq Scan on receipts_2024_03 receipts_3
               Filter: ((day < '2024-04-01'::date) AND (to_char((day)::timestamp with time zone, 'YYYY-MM'::text) = '2025-03'::text))
(8 rows)
```

৩৬টির মধ্যে মাত্র দুটি ড্রয়ার খুলল। দ্বিতীয়টিতে `to_char` কোনো সাহায্য করেনি, শুধু সোজা `day <`-টি করেছে। শর্ত সবসময় ভাগের ঘরটির ওপর, খোলা ভাবে।

### ৩. পুরোনো মাস ফেলা

```sql
\timing on
DELETE FROM orders WHERE day < '2024-02-01';
DROP TABLE receipts_2024_01;
\timing off
SELECT min(day) FROM receipts;
```

```text [নমুনা আউটপুট]
Timing is on.
DELETE 30999
Time: 41.246 ms
DROP TABLE
Time: 3.488 ms
Timing is off.
    min
------------
 2024-02-01
(1 row)
```

প্রথমটিতে প্রতিটি সারি ছোঁয়া, আর মৃত রূপ পড়ে থাকা। দ্বিতীয়টিতে শুধু file মোছা, আর জায়গা সঙ্গে সঙ্গে ফেরত। চালু দোকানে আগে আলাদা করুন, যেন কেউ না দাঁড়ায়: `ALTER TABLE receipts DETACH PARTITION receipts_2024_02 CONCURRENTLY`, তারপর archive বা `DROP`।

### ৪. ড্রয়ার নেই!

```sql
INSERT INTO receipts VALUES (1, 1, '2027-01-01', 50);
```

```text [আউটপুট]
ERROR:  no partition of relation "receipts" found for row
DETAIL:  Partition key of the failing row contains (day) = (2027-01-01).
```

বছরের প্রথম রাতে সব অর্ডার বন্ধ। এটি সত্যিই ঘটে। তাই একটি কাজ (cron বা **pg_partman**) সবসময় কয়েক মাস **আগাম** ড্রয়ার বানায়, আর না পারলে জানায়।

`DEFAULT` ড্রয়ারও রাখা যায়, সব অচেনা সারি সেখানে। কিন্তু সেটি ভরে গেলে নতুন ড্রয়ার বানাতে পুরোটা পড়তে হয়, টেবিল আটকে। তাই ওটি জাল, দরজা নয়, আর খালি না থাকলেই সতর্কবার্তা।

### ৫. যে query ভাগের ঘর বলে না

```sql
CREATE INDEX orders_guest ON orders (guest_id, day);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM orders WHERE guest_id = 777;
CREATE TEMP TABLE plan (line text);
DO $$ DECLARE one text; BEGIN
  FOR one IN EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT count(*) FROM receipts WHERE guest_id = 777 LOOP
    INSERT INTO plan VALUES (one);
  END LOOP; END $$;
SELECT count(*) FILTER (WHERE line LIKE '%Scan%') AS drawers_opened, (SELECT line FROM plan WHERE line LIKE '%Buffers%' LIMIT 1) AS pages FROM plan;
```

```text [নমুনা আউটপুট]
CREATE INDEX
                                   QUERY PLAN
--------------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   Buffers: shared hit=1 read=3
   ->  Index Only Scan using orders_guest on orders (actual rows=52.00 loops=1)
         Index Cond: (guest_id = 777)
         Heap Fetches: 0
         Index Searches: 1
         Buffers: shared hit=1 read=3
 Planning:
   Buffers: shared hit=19 read=1
(9 rows)

CREATE TABLE
DO
 drawers_opened |              pages
----------------+----------------------------------
             35 |   Buffers: shared hit=28 read=64
(1 row)
```

একই প্রশ্ন, আগে ৪টি page, এখন ৯২। `day` না বলায় ৩৫টি ড্রয়ারের **প্রতিটির** index-এ আলাদা করে নামতে হলো। ভাগ করা টেবিলে এমন query ধীর হয়, দ্রুত নয়।

## কখন ভাগ করবেন

হ্যাঁ, যদি: (১) নিয়মিত পুরোনো অংশ **ফেলতে** হয়, বা (২) টেবিল memory-র চেয়ে অনেক বড় (সাধারণত ৫০-১০০ GB ছাড়ালে), আর প্রায় সব query ভাগের ঘরটি বলে।

না, যদি শুধু "১ কোটি সারি হয়ে গেছে"। ভালো index-সহ ১ কোটি কিছুই না।

## বলুন তো, কোন ঘর ধরে ভাগ?

(ক) Sensor-এর তথ্য, ৯০ দিন রাখি। (খ) `guests`, ২০ লাখ সারি। (গ) SaaS: ৩টি বিশাল দোকান, ৫০০০টি ছোট।

::: details উত্তর দেখুন
**ক:** দিন ধরে `RANGE`, প্রতি রাতে সবচেয়ে পুরোনোটি `DROP`।
**খ:** ভাগই নয়।
**গ:** ভেবে দেখুন: ৩টি বড়র আলাদা `LIST`, বাকিরা একটি `DEFAULT`-এ। ৫০০০টি ড্রয়ার **নয়**, plan বানাতেই সময় যাবে।
:::

## সাধারণ ভুল

**১. খুব ছোট ভাগ।** ঘণ্টায় একটি, পাঁচ বছরে ৪৩ হাজার। কয়েক ডজন থেকে কয়েকশো ভালো।

**২. চালু টেবিলকে "ভাগ করা" বানানোর এক কমান্ড খোঁজা।** নেই। নতুন ভাগ করা টেবিল বানিয়ে, পুরোনোটিকে একটি ড্রয়ার হিসেবে `ATTACH` করুন, আর আগে থেকে একটি `CHECK ... NOT VALID` + `VALIDATE` দিন, যেন জোড়ার সময় পুরোটা না পড়ে।

**৩. ভাগ মানেই দ্রুত ভাবা।** Index-এর কাজ index করে। ভাগের আসল লাভ **রক্ষণাবেক্ষণে**: ফেলা, VACUUM, backup।

## পাঁচ লাইনে সারাংশ

1. বাইরে এক টেবিল, ভেতরে অনেক।
2. ভাগের ঘর query-তে থাকলে তবেই pruning।
3. পুরোনো ফেলা: `DETACH`, তারপর `DROP`।
4. Primary key আর unique-এ ভাগের ঘর থাকতেই হবে।
5. আগাম ড্রয়ার বানানোর কাজ আর সতর্কবার্তা রাখুন।

## নিজেকে যাচাই করুন

**১. Partitioning আর sharding-এর তফাত?**

::: details উত্তর
Partition একই server-এর ভেতরে, শুধু file আলাদা। Shard **আলাদা server**-এ ([অধ্যায় ৫০](./sharding))। প্রথমটি রক্ষণাবেক্ষণ সহজ করে, দ্বিতীয়টি লেখার ক্ষমতা বাড়ায়, অনেক বেশি দামে।
:::

**২. মাসের ড্রয়ারে `UPDATE receipts SET day = '2025-06-01'` করলে, সারিটি মে-তে থাকলে?**

::: details উত্তর
সারিটি মে থেকে মুছে জুনে বসে, নিজে নিজে। চলে, তবে সাধারণ `UPDATE`-এর চেয়ে দামি।
:::

## হাতে-কলমে

একটি function লিখুন `make_drawers(months_ahead)`, যা আজ থেকে (`2026-12-15` ধরুন) সামনের কয়েক মাসের ড্রয়ার বানায়, থাকলে কিছু করে না, আর কয়টি বানাল বলে।

::: details সমাধান
```sql
CREATE FUNCTION make_drawers(months_ahead int, today date DEFAULT current_date) RETURNS int LANGUAGE plpgsql AS $$
DECLARE month date; drawer text; made int := 0;
BEGIN
  FOR step IN 0..months_ahead LOOP
    month := date_trunc('month', today) + step * interval '1 month';
    drawer := to_char(month, '"receipts_"YYYY_MM');
    IF to_regclass(drawer) IS NULL THEN
      EXECUTE format('CREATE TABLE %I PARTITION OF receipts FOR VALUES FROM (%L) TO (%L)', drawer, month, (month + interval '1 month')::date);
      made := made + 1;
    END IF;
  END LOOP;
  RETURN made;
END $$;
SELECT make_drawers(3, '2026-12-15') AS first_run, make_drawers(3, '2026-12-15') AS second_run;
INSERT INTO receipts VALUES (1, 1, '2027-01-01', 50);
```

```text [আউটপুট]
CREATE FUNCTION
 first_run | second_run
-----------+------------
         3 |          0
(1 row)

INSERT 0 1
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রসিদের বস্তা আর ড্রয়ারের তফাত, database-এর ভাষায়?
- Pruning কখন হয় না?
- বছরের প্রথম রাতে কী ভাঙতে পারে?
