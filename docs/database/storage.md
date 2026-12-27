# ২৪. ভেতরে কী আছে: page ও cache

> **এই অধ্যায় শেষে পারবেন:** একটি সারি disk-এ কোথায়, কীভাবে থাকে তা নিজের চোখে দেখতে, আর বলতে "দ্রুত" মানে আসলে **কম page পড়া**।
>
> **আগে জানা দরকার:** [SELECT](./select)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

রিনার গুদামে জিনিস থাকে বাক্সে। একটি চামচ লাগলেও পুরো **বাক্সটি** নামাতে হয়। নামানো বাক্স কিছুক্ষণ কাউন্টারেই থাকে, পরেরবার লাগলে আর গুদামে যেতে হয় না।

তুহিন একদিন হিসাব করল: "আমার সময় যায় চামচ খুঁজতে নয়, **বাক্স নামাতে**।" Database-এর পুরো গতির বিদ্যা এই এক বাক্যে।

## সহজ করে ভাবুন: বাক্স আর কাউন্টার

| গুদামে | PostgreSQL-এ |
| --- | --- |
| বাক্স | **page**, ৮ KB, সবসময় এক মাপ |
| চামচ | **tuple**, একটি সারির একটি রূপ |
| গুদামের তাক | টেবিলের ফাইল, একে বলে **heap** |
| কাউন্টার | **shared buffers**, memory-র cache |

```mermaid
flowchart TD
  Q[Query] --> C{"page কাউন্টারে আছে?"}
  C -->|"হ্যাঁ: hit"| R[সারি]
  C -->|"না: read"| D[(Disk)] --> B[Shared buffers] --> R
```

## কোডে দেখি

### ১. টেবিল মানে ফাইল

```sql
SELECT pg_relation_filepath('orders') AS file, pg_size_pretty(pg_relation_size('orders')) AS size,
       pg_relation_size('orders') / 8192 AS pages, 1000000 / (pg_relation_size('orders') / 8192) AS rows_per_page;
```

```text [নমুনা আউটপুট]
       file       | size  | pages | rows_per_page
------------------+-------+-------+---------------
 base/17291/17303 | 50 MB |  6433 |           155
(1 row)
```

দশ লাখ সারি কয়েক হাজার page-এ, প্রতিটিতে শ দেড়েক।

### ২. সারির ঠিকানা: ctid

প্রতিটি সারির একটি লুকানো ঠিকানা আছে, **(কোন page, কত নম্বর)**:

```sql
SELECT ctid, id, total FROM orders WHERE id IN (1, 2, 500000);
UPDATE orders SET total = total WHERE id = 1;
SELECT ctid, id, total FROM orders WHERE id = 1;
```

```text [আউটপুট]
   ctid    |   id   | total
-----------+--------+-------
 (0,1)     |      1 |   969
 (0,2)     |      2 |   228
 (3216,30) | 500000 |   135
(3 rows)

UPDATE 1
    ctid    | id | total
------------+----+-------
 (6432,108) |  1 |   969
(1 row)
```

`UPDATE`-এর পর ঠিকানা বদলে গেল, যদিও মান একই! PostgreSQL পুরোনো সারি বদলায় না, **নতুন একটি লেখে** ([অধ্যায় ৩৩](./mvcc))। তাই `ctid` কখনো নিজের code-এ চাবি হিসেবে রাখবেন না।

### ৩. একটি page খুলে দেখা

```sql
CREATE EXTENSION pageinspect;
CREATE TABLE tiny (id int, name text);
INSERT INTO tiny VALUES (1, 'tea'), (2, 'cake'), (3, repeat('x', 100));
SELECT lp AS slot, lp_off AS starts_at, lp_len AS bytes, t_ctid FROM heap_page_items(get_raw_page('tiny', 0));
SELECT lower AS slots_end, upper AS rows_start, upper - lower AS free_bytes FROM page_header(get_raw_page('tiny', 0));
```

```text [আউটপুট]
CREATE EXTENSION
CREATE TABLE
INSERT 0 3
 slot | starts_at | bytes | t_ctid
------+-----------+-------+--------
    1 |      8160 |    32 | (0,1)
    2 |      8120 |    33 | (0,2)
    3 |      7984 |   129 | (0,3)
(3 rows)

 slots_end | rows_start | free_bytes
-----------+------------+------------
        36 |       7984 |       7948
(1 row)
```

ছবিটি এমন:

```text
| header | slot 1 | slot 2 | slot 3 |  ...... ফাঁকা ......  | সারি ৩ | সারি ২ | সারি ১ |
```

Slot বাড়ে বাঁ থেকে, সারি ভরে ডান থেকে, মাঝে ফাঁকা। খেয়াল করুন, `(1, 'tea')`-র আসল তথ্য ৮ byte, অথচ সারিটি ৩২। বাকি ২৪ byte প্রতি সারির নিজের খাতা: কে বানাল, কে মুছল। তাই **কোটি কোটি ছোট সারি** ভাবনার চেয়ে বেশি জায়গা নেয়।

### ৪. বড় মান: TOAST

৮ KB-র বাক্সে ১ MB-র লেখা আঁটে কীভাবে? আঁটে না। বড় মান আগে চাপা হয়, তবু বড় হলে টুকরো হয়ে **পাশের একটি লুকানো টেবিলে** যায়, সারিতে থাকে শুধু ঠিকানা:

```sql
CREATE TABLE letters (id int, body text);
INSERT INTO letters SELECT 1, repeat('tea ', 100000);
INSERT INTO letters SELECT 2, string_agg(md5(n::text), '') FROM generate_series(1, 12500) n;
SELECT id, length(body), pg_column_size(body) AS stored FROM letters;
SELECT pg_relation_size('letters') AS heap, pg_table_size('letters') AS with_toast;
```

```text [নমুনা আউটপুট]
CREATE TABLE
INSERT 0 1
INSERT 0 1
 id | length | stored
----+--------+--------
  1 | 400000 |   1590
  2 | 400000 | 400000
(2 rows)

 heap | with_toast
------+------------
 8192 |     475136
(1 row)
```

দুটি লেখাই চার লাখ অক্ষর। একই শব্দ বারবার থাকলে চেপে প্রায় কিছুই না, এলোমেলো হলে প্রায় পুরোটা। লাভটি দেখুন: heap ছোটই আছে। তাই `SELECT id FROM letters` দ্রুত, আর `SELECT *` সব টুকরো কুড়িয়ে আনে। `SELECT *`-এর বিরুদ্ধে আরেকটি কারণ।

### ৫. Hit, না read?

`EXPLAIN (ANALYZE, BUFFERS)` বলে দেয় কত page কোথা থেকে এল। প্রথমে কাউন্টার খালি করে, তারপর একই query দুবার:

```sql
CREATE EXTENSION pg_buffercache;
SELECT buffers_evicted > 0 AS emptied FROM pg_buffercache_evict_relation('orders');
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY ON) SELECT sum(total) FROM orders WHERE id < 50000;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY ON) SELECT sum(total) FROM orders WHERE id < 50000;
```

```text [নমুনা আউটপুট]
CREATE EXTENSION
 emptied
---------
 t
(1 row)

                                 QUERY PLAN
-----------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   Buffers: shared hit=139 read=323
   ->  Index Scan using orders_pkey on orders (actual rows=49999.00 loops=1)
         Index Cond: (id < 50000)
         Index Searches: 1
         Buffers: shared hit=139 read=323
 Planning:
   Buffers: shared hit=9
 Planning Time: 0.079 ms
 Execution Time: 7.085 ms
(10 rows)

                                 QUERY PLAN
-----------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   Buffers: shared hit=462
   ->  Index Scan using orders_pkey on orders (actual rows=49999.00 loops=1)
         Index Cond: (id < 50000)
         Index Searches: 1
         Buffers: shared hit=462
 Planning Time: 0.052 ms
 Execution Time: 5.222 ms
(8 rows)
```

`hit` মানে কাউন্টারে পেয়েছে, `read` মানে আনতে হয়েছে। প্রথমবার টেবিলের ৩২৩টি page আনতে হলো, দ্বিতীয়বার একটিও না। (প্রথমবারের `hit`-গুলো index-এর, সেটি আমরা খালি করিনি।)

সময়ের তফাত এখানে সামান্য। কারণ `read` মানে সবসময় disk নয়: operating system-ও নিজের একটি cache রাখে, page-গুলো সম্ভবত সেখানেই ছিল। সত্যিকারের disk, বা network-এর ওপারের cloud disk হলে তফাত অনেক বড়। তাই ঘড়ির চেয়ে **page গোনা** বেশি ভরসার।

## বলুন তো, কত page?

`orders` থেকে একটি সারি পড়তে, index ছাড়া, কত page পড়তে হবে? আর ১০০০টি সারি পড়তে, যেগুলো সব আলাদা page-এ?

::: details উত্তর দেখুন
প্রথমটি: **সব page**, কারণ কোথায় আছে জানা নেই (পেলেও থামা যায় না, আরও থাকতে পারে)। দ্বিতীয়টি: অন্তত ১০০০ page। একই ১০০০ সারি পাশাপাশি থাকলে লাগত ৭টির মতো। একই উত্তর, দেড়শো গুণ তফাত। তাই "কয়টি সারি" নয়, **"কয়টি page"**।
:::

## সাধারণ ভুল

**১. সারির সংখ্যা দেখে গতি আন্দাজ।** দশ লাখ সরু সারি এক মুহূর্ত, দশ হাজার চওড়া সারি ধীর হতে পারে।

**২. "প্রথমবার ধীর, দ্বিতীয়বার দ্রুত" দেখে ভাবা query ঠিক হয়ে গেছে।** শুধু কাউন্টারে চলে এসেছে। মাপার সময় দুটিই দেখুন।

**৩. ছবি, PDF database-এ রাখা।** Backup ফুলে যায়, cache ভরে যায়। ফাইল রাখুন object storage-এ, database-এ ঠিকানা।

## পাঁচ লাইনে সারাংশ

1. সব পড়া-লেখা ৮ KB-র page ধরে।
2. সারির ঠিকানা (page, slot), `UPDATE`-এ বদলায়।
3. প্রতি সারিতে ২৪ byte-এর মতো নিজের খরচ।
4. বড় মান পাশের TOAST টেবিলে।
5. দ্রুত মানে কম page, আর সেগুলো memory-তে।

## নিজেকে যাচাই করুন

**১. ঘরের ক্রম বদলালে টেবিল ছোট হতে পারে?**

::: details উত্তর
পারে। `bigint` ৮-এর ঘরে বসতে চায়। `boolean, bigint, boolean, bigint` ক্রমে মাঝে মাঝে ৭ byte ফাঁকা থাকে। বড় মাপের ঘর আগে, ছোট পরে দিলে ফাঁক কমে। কোটি সারির টেবিলে ভাবার মতো, ছোট টেবিলে পড়ার সুবিধাই আগে।
:::

**২. `DELETE` করলে ফাইল ছোট হয় না কেন?**

::: details উত্তর
সারিটি শুধু মৃত বলে চিহ্ন পায়, বাক্সে জায়গাটি পরে নতুন সারির জন্য খালি হয়। ফাইল ছোট হয় না, কারণ মাঝখানের বাক্স ফেলে দেওয়া যায় না। বিস্তারিত [VACUUM](./vacuum)-এ।
:::

## হাতে-কলমে

একই দুটি তথ্য দুই ক্রমে রেখে মাপুন: `(boolean, bigint, boolean, bigint)` আর `(bigint, bigint, boolean, boolean)`, এক লাখ সারি করে।

::: details সমাধান
```sql
CREATE TABLE messy (a boolean, b bigint, c boolean, d bigint);
CREATE TABLE neat  (b bigint, d bigint, a boolean, c boolean);
INSERT INTO messy SELECT true, n, false, n FROM generate_series(1, 100000) n;
INSERT INTO neat SELECT n, n, true, false FROM generate_series(1, 100000) n;
SELECT pg_relation_size('messy') / 8192 AS messy_pages, pg_relation_size('neat') / 8192 AS neat_pages;
```

```text [আউটপুট]
CREATE TABLE
CREATE TABLE
INSERT 0 100000
INSERT 0 100000
 messy_pages | neat_pages
-------------+------------
         736 |        637
(1 row)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- বাক্স, চামচ, কাউন্টার: database-এ কোনটি কী?
- একটি page-এর ভেতরের ছবিটি আঁকুন।
- "দ্রুত" মানে কী?
