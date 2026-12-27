# ৩৭. VACUUM: ফেলে যাওয়া সারি

> **এই অধ্যায় শেষে পারবেন:** টেবিল কেন ফোলে তা মেপে দেখাতে, autovacuum-কে ঠিকঠাক চালাতে, আর যে লম্বা transaction সব আটকে রাখে তাকে ধরতে।
>
> **আগে জানা দরকার:** [MVCC](./mvcc)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

দোকানে খাওয়া শেষে কাপগুলো টেবিলেই থাকে। কেউ তোলে না। এক ঘণ্টা পরে সব টেবিল ভরা, অথচ **খালি কাপে**। নতুন অতিথি বসার জায়গা নেই, রিনা আরও টেবিল কিনছেন।

তুহিন ঘুরে ঘুরে খালি কাপ তুলতে লাগলেন। টেবিল কমেনি, কিন্তু **জায়গা খালি হলো**, আর নতুন টেবিল লাগল না। তবে যে টেবিলে কেউ এখনো বসে, সেখানে তিনি হাত দেন না।

## সহজ করে ভাবুন

| | কী করে | টেবিল থামে? | Disk ফেরত দেয়? |
| --- | --- | --- | --- |
| `VACUUM` | মৃত রূপ সরিয়ে জায়গাটি **আবার ব্যবহারের** জন্য চিহ্ন দেয় | না | সাধারণত না |
| **autovacuum** | একই, নিজে নিজে | না | সাধারণত না |
| `VACUUM FULL` | পুরো টেবিল নতুন করে লেখে | **হ্যাঁ, পুরো সময়** | হ্যাঁ |
| `REPACK (CONCURRENTLY)` (PG 19) | নতুন করে লেখে, পাশে পাশে | শুধু শেষ মুহূর্তে | হ্যাঁ |

## কোডে দেখি

### ১. ফোলা

পরীক্ষার জন্য autovacuum বন্ধ (আসলে কখনো করবেন না):

```sql
CREATE TABLE cups (id int PRIMARY KEY, state text NOT NULL) WITH (autovacuum_enabled = off);
INSERT INTO cups SELECT n, 'full' FROM generate_series(1, 200000) n;
SELECT pg_size_pretty(pg_relation_size('cups')) AS new;
UPDATE cups SET state = 'half';
UPDATE cups SET state = 'done';
SELECT pg_size_pretty(pg_relation_size('cups')) AS after_two_updates;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 200000
   new
---------
 8656 kB
(1 row)

UPDATE 200000
UPDATE 200000
 after_two_updates
-------------------
 25 MB
(1 row)
```

২ লাখ সারিই আছে, কিন্তু জায়গা তিন গুণ। এবার তুহিন:

```sql
VACUUM (VERBOSE, PROCESS_TOAST false) cups;
```

```text [নমুনা আউটপুট]
INFO:  vacuuming "play.public.cups"
INFO:  finished vacuuming "play.public.cups": index scans: 1
pages: 0 removed, 3244 remain, 3244 scanned (100.00% of total), 0 eagerly scanned
tuples: 200000 removed, 200000 remain, 0 are dead but not yet removable
removable cutoff: 25118, which was 0 XIDs old when operation ended
new relfrozenxid: 25117, which is 3 XIDs ahead of previous value
frozen: 0 pages from table (0.00% of total) had 0 tuples frozen
visibility map: 3244 pages set all-visible, 2161 pages set all-frozen (0 were all-visible)
index scan needed: 2163 pages from table (66.68% of total) had 399986 dead item identifiers removed
index "cups_pkey": pages: 1144 in total, 0 newly deleted, 0 currently deleted, 0 reusable
avg read rate: 0.000 MB/s, avg write rate: 0.536 MB/s
buffer usage: 9820 hits, 0 reads, 4 dirtied
WAL usage: 5469 records, 4 full page images, 2354401 bytes, 32768 full page image bytes, 0 buffers full
memory usage: dead item storage 0.33 MB accumulated across 1 reset (limit 64.00 MB each)
system usage: CPU: user: 0.05 s, system: 0.00 s, elapsed: 0.05 s
VACUUM
```

দুটি লাইন দেখুন। `dead item identifiers removed`: প্রায় ৪ লাখ মৃতের ঠিকানা index আর টেবিল থেকে মুছল। আর `tuples: 200000 removed`: দ্বিতীয় দফার ২ লাখ (প্রথম দফারগুলো দ্বিতীয় `UPDATE` নিজেই পথে যেতে যেতে খালি করেছিল, শুধু ঠিকানা পড়ে ছিল)। আর তারপর?

```sql
SELECT pg_size_pretty(pg_relation_size('cups')) AS after_vacuum;
UPDATE cups SET state = 'full';
SELECT pg_size_pretty(pg_relation_size('cups')) AS after_another_update;
```

```text [আউটপুট]
 after_vacuum
--------------
 25 MB
(1 row)

UPDATE 200000
 after_another_update
----------------------
 25 MB
(1 row)
```

File ছোট হয়নি, কিন্তু পরের ২ লাখ নতুন রূপ **পুরোনো জায়গায়** বসেছে, এক page-ও বাড়েনি। সুস্থ টেবিল এমনই: একটু ফোলা, কিন্তু স্থির।

### ২. সত্যিই ছোট করতে

```sql
REPACK (CONCURRENTLY) cups;
SELECT pg_size_pretty(pg_relation_size('cups')) AS after_repack;
```

```text [আউটপুট]
REPACK
 after_repack
--------------
 8704 kB
(1 row)
```

PostgreSQL 19-এর নতুন কমান্ড। আগে `VACUUM FULL` দিতে হতো (টেবিল পুরো বন্ধ), বা `pg_repack` extension। `CONCURRENTLY`-র জন্য টেবিলে primary key চাই, আর কাজের সময় পুরো টেবিলের সমান **বাড়তি** disk।

### ৩. যে সব আটকে রাখে

```sql [জানালা ২]
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT count(*) FROM cups;
```

এই জানালা খুলে কেউ চা খেতে গেলেন। এদিকে:

```sql [জানালা ১]
UPDATE cups SET state = 'gone';
VACUUM cups;
SELECT n_live_tup AS alive, n_dead_tup AS dead FROM pg_stat_user_tables WHERE relname = 'cups';
SELECT state, xact_start < now() AS older_than_me, left(query, 30) AS last_query FROM pg_stat_activity WHERE backend_xmin IS NOT NULL AND pid <> pg_backend_pid();
```

```text [নমুনা আউটপুট]
UPDATE 200000
VACUUM
 alive  |  dead
--------+--------
 200000 | 200000
(1 row)

        state        | older_than_me |         last_query
---------------------+---------------+----------------------------
 idle in transaction | t             | SELECT count(*) FROM cups;
(1 row)
```

VACUUM চলল, কিন্তু ২ লাখ মৃত রূপ **সরল না**। ওই জানালার snapshot-এ সেগুলো এখনো জীবিত। শেষ query-টি অপরাধীকে দেখায়।

```sql [জানালা ২]
COMMIT;
```

```sql [জানালা ১]
VACUUM cups;
SELECT n_live_tup AS alive, n_dead_tup AS dead FROM pg_stat_user_tables WHERE relname = 'cups';
```

```text [নমুনা আউটপুট]
VACUUM
 alive  | dead
--------+------
 200000 |    0
(1 row)
```

### ৪. HOT: যে `UPDATE` index-এ যায় না

নতুন রূপটি **একই page**-এ জায়গা পেলে, আর কোনো index করা column না বদলালে, index-এ নতুন কিছু লেখা লাগে না। এর নাম HOT update। Page-এ জায়গা রাখতে `fillfactor`:

```sql
CREATE TABLE tight (id int PRIMARY KEY, n int);
CREATE TABLE roomy (id int PRIMARY KEY, n int) WITH (fillfactor = 50);
INSERT INTO tight SELECT n, 0 FROM generate_series(1, 50000) n;
INSERT INTO roomy SELECT n, 0 FROM generate_series(1, 50000) n;
UPDATE tight SET n = 1;
UPDATE roomy SET n = 1;
SELECT pg_stat_force_next_flush();
SELECT relname, n_tup_upd AS updates, n_tup_hot_upd AS hot FROM pg_stat_user_tables WHERE relname IN ('tight', 'roomy') ORDER BY relname;
```

```text [নমুনা আউটপুট]
CREATE TABLE
CREATE TABLE
INSERT 0 50000
INSERT 0 50000
UPDATE 50000
UPDATE 50000
 pg_stat_force_next_flush
--------------------------

(1 row)

 relname | updates |  hot
---------+---------+-------
 roomy   |   50000 | 50000
 tight   |   50000 |     0
(2 rows)
```

একই কাজ, কিন্তু অর্ধেক খালি page-এ প্রায় সব HOT। দাম দ্বিগুণ জায়গা। তাই শুধু ঘন `UPDATE` হওয়া টেবিলে, আর সাধারণত ৮০-৯০।

## Autovacuum-এর হিসাব

মৃত রূপ **৫০ + মোটের ২০%** ছাড়ালে সে আসে। ১০০০ সারির টেবিলে ২৫০, চমৎকার। **১০ কোটি**-র টেবিলে ২ কোটি মৃত জমা পর্যন্ত অপেক্ষা! বড় টেবিলে তাই:

```sql
ALTER TABLE roomy SET (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.01);
```

(PG 18 থেকে একটি উপরের সীমাও আছে, `autovacuum_vacuum_max_threshold`, ডিফল্ট ১০ কোটি।)

VACUUM আরও তিনটি কাজ করে: visibility map আঁকে (যাতে [index-only scan](./index-design) কাজ করে), পরিসংখ্যান নেয় (`ANALYZE`, autovacuum-এর সঙ্গী), আর খুব পুরোনো সারিকে "সবার জন্য পুরোনো" ছাপ দেয় (**freeze**)। Transaction-এর নম্বর ৩২ bit, প্রায় ৪০০ কোটি, ঘুরে আবার আসে। Freeze না হলে একদিন database লেখা বন্ধ করে দেয়, নিজেকে বাঁচাতে।

## বলুন তো, কী করবেন?

`orders` ৪০ GB, আসল তথ্য ১০ GB। কেউ বললেন "autovacuum database ধীর করে, বন্ধ করে দিই"।

::: details উত্তর দেখুন
**ঠিক উল্টো।** ফুলেছে কারণ সে **যথেষ্ট** চলেনি। (১) লম্বা transaction আর পড়ে থাকা replication slot খুঁজুন, (২) scale factor কমান, `autovacuum_vacuum_cost_limit` বাড়ান, (৩) একবার `REPACK (CONCURRENTLY)`। কাপ না তোলাটা সমাধান নয়।
:::

## সাধারণ ভুল

**১. দিনে `VACUUM FULL`।** পুরো সময় কেউ পড়তেও পারবে না।

**২. লাখ সারি `DELETE` করে disk কমার অপেক্ষা।** কমবে না, জায়গাটি পরের `INSERT` পাবে। নিয়মিত পুরোনো তথ্য ফেলতে হলে [partition](./partitioning) ফেলে দিন, এক মুহূর্তে শেষ।

**৩. বড় `INSERT`/`DELETE`-এর পর `ANALYZE` না দেওয়া।** Planner পুরোনো ছবি দেখে ভুল পথ নেয়। হাতে একবার চালান।

## পাঁচ লাইনে সারাংশ

1. মৃত রূপ জমলে টেবিল ফোলে।
2. VACUUM জায়গা খালি করে, সাধারণত file ছোট করে না।
3. ছোট করতে `REPACK (CONCURRENTLY)`।
4. লম্বা transaction সব পরিষ্কার আটকে রাখে।
5. বড় টেবিলে autovacuum-কে **বেশি** চালান, কম নয়।

## নিজেকে যাচাই করুন

**১. শুধু `INSERT` হয়, এমন টেবিলে VACUUM লাগে?**

::: details উত্তর
মৃত রূপ নেই, তবু লাগে: visibility map (index-only scan) আর freeze-এর জন্য। PG 13 থেকে autovacuum অনেক `INSERT`-এর পরেও আসে।
:::

**২. Index-ও কি ফোলে?**

::: details উত্তর
হ্যাঁ। মৃত ঘর VACUUM খালি করে, কিন্তু আধখালি page জোড়া লাগে কম। `REINDEX INDEX CONCURRENTLY` নতুন করে বানায়, লেখা না থামিয়ে।
:::

## হাতে-কলমে

একটি query লিখুন, যা প্রতিটি টেবিলের মৃত রূপের শতকরা হার আর শেষ vacuum-এর সময় দেখায়, খারাপটি আগে।

::: details সমাধান
```sql
SELECT relname, n_live_tup AS alive, n_dead_tup AS dead, round(100.0 * n_dead_tup / nullif(n_live_tup + n_dead_tup, 0)) AS dead_percent,
       coalesce(last_autovacuum, last_vacuum) IS NOT NULL AS ever_vacuumed
FROM pg_stat_user_tables
ORDER BY dead_percent DESC NULLS LAST, relname;
```

```text [নমুনা আউটপুট]
 relname | alive  | dead  | dead_percent | ever_vacuumed
---------+--------+-------+--------------+---------------
 roomy   |  50000 | 50000 |           50 | f
 tight   |  50000 | 50000 |           50 | f
 cups    | 200000 |     0 |            0 | t
(3 rows)
```

২০%-এর উপরে আর বড় টেবিল হলে নজর দিন। ছোট টেবিলে ৫০%-ও কিছু না।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- VACUUM-এর পর file কেন ছোট হলো না, তবু লাভ কী?
- কে VACUUM-কে আটকে রাখে, কীভাবে ধরবেন?
- HOT update-এর দুই শর্ত?
