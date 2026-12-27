# ২৭. কয়েক ঘরের index, আর ছোট index

> **এই অধ্যায় শেষে পারবেন:** একটি query দেখে তার জন্য ঠিক index-টি নকশা করতে: ঘরের ক্রম, সঙ্গে রাখা ঘর, আর শুধু দরকারি সারি।
>
> **আগে জানা দরকার:** [B-tree](./btree), [EXPLAIN](./explain)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

ফোনবুক সাজানো থাকে পদবি ধরে, তারপর নাম। "Ahmed, Karim" খোঁজা সহজ। "যেকোনো Ahmed" সহজ। কিন্তু "যেকোনো **Karim**"? পুরো বই পড়তে হবে, কারণ Karim-রা সব পদবিতে ছড়ানো।

বইটি কোন ক্রমে সাজাবেন, তা ঠিক করে মানুষ কী **জিজ্ঞেস** করে।

## সহজ করে ভাবুন: আগে সমান, পরে সীমা

কয়েক ঘরের index বানানোর একটিই সূত্র:

> **আগে `=`-এর ঘর, তারপর সাজানো বা সীমার (`<`, `>`, `BETWEEN`) ঘর।**

কারণ `=` আপনাকে একটি একটানা টুকরোয় নামিয়ে আনে, আর সেই টুকরোর ভেতরে পরের ঘরটি **সাজানো**ই থাকে।

## কোডে দেখি

### ১. ক্রমের জোর

"অতিথি ৫০০-র গত তিন মাসের অর্ডার, নতুন আগে।"

```sql
SET max_parallel_workers_per_gather = 0;
CREATE INDEX day_first ON orders (day, guest_id);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT * FROM orders WHERE guest_id = 500 AND day >= '2026-07-01' ORDER BY day DESC;
CREATE INDEX guest_first ON orders (guest_id, day);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT * FROM orders WHERE guest_id = 500 AND day >= '2026-07-01' ORDER BY day DESC;
```

```text [নমুনা আউটপুট]
SET
CREATE INDEX
                                QUERY PLAN
--------------------------------------------------------------------------
 Index Scan Backward using day_first on orders (actual rows=3.00 loops=1)
   Index Cond: ((day >= '2026-07-01'::date) AND (guest_id = 500))
   Index Searches: 89
   Buffers: shared hit=184 read=92
 Planning:
   Buffers: shared hit=81 read=1
(6 rows)

CREATE INDEX
                                 QUERY PLAN
----------------------------------------------------------------------------
 Index Scan Backward using guest_first on orders (actual rows=3.00 loops=1)
   Index Cond: ((guest_id = 500) AND (day >= '2026-07-01'::date))
   Index Searches: 1
   Buffers: shared hit=3 read=3
 Planning:
   Buffers: shared hit=22 read=1
(6 rows)
```

একই তিনটি সারি। প্রথম index-এ ২৭৬ page আর ৮৯ বার গাছে নামা (`Index Searches`), কারণ প্রতিটি **দিনে** গিয়ে ৫০০ নম্বরকে খুঁজতে হয়েছে। দ্বিতীয়টিতে ৬ page, একবার নামা। দুটিতেই `Sort` ধাপ নেই, কিন্তু কেবল দ্বিতীয়টি সোজা জায়গামতো পৌঁছায়।

### ২. বাঁ দিকের নিয়ম

`(guest_id, day)` index কোন কোন শর্তে চলে?

| শর্ত | চলে? |
| --- | --- |
| `guest_id = 5` | হ্যাঁ, বাঁ ঘর |
| `guest_id = 5 AND day = '...'` | হ্যাঁ, পুরোটা |
| `day = '...'` একা | সাধারণত না, বাঁ ঘর নেই |

তাই `(guest_id, day)` থাকলে আলাদা `(guest_id)` index লাগে না।

PostgreSQL 18 থেকে তৃতীয়টিতেও একটি চালাকি আছে, **skip scan**: বাঁ ঘরে **অল্প কয়েকটি আলাদা মান** থাকলে প্রতিটি মান ধরে লাফিয়ে লাফিয়ে খোঁজে:

```sql
CREATE INDEX by_status ON orders (status, total);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT id FROM orders WHERE total = 999;
```

```text [নমুনা আউটপুট]
CREATE INDEX
                             QUERY PLAN
--------------------------------------------------------------------
 Index Scan using by_status on orders (actual rows=1066.00 loops=1)
   Index Cond: (total = 999)
   Index Searches: 5
   Buffers: shared hit=1020 read=8
 Planning:
   Buffers: shared hit=22 read=1
(6 rows)
```

`status`-এর তিন মান, তাই কয়েকবার নামলেই হয় (`Index Searches`)। `guest_id`-তে এক লাখ মান থাকলে এটি কাজে আসত না।

### ৩. Covering: টেবিলে যেতেই হবে না

```sql
VACUUM orders;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT day, total FROM orders WHERE guest_id = 1;
CREATE INDEX guest_covering ON orders (guest_id, day) INCLUDE (total);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT day, total FROM orders WHERE guest_id = 1;
```

```text [নমুনা আউটপুট]
VACUUM
                              QUERY PLAN
----------------------------------------------------------------------
 Bitmap Heap Scan on orders (actual rows=3209.00 loops=1)
   Recheck Cond: (guest_id = 1)
   Heap Blocks: exact=2526
   Buffers: shared hit=2528 read=6
   ->  Bitmap Index Scan on guest_first (actual rows=3209.00 loops=1)
         Index Cond: (guest_id = 1)
         Index Searches: 1
         Buffers: shared hit=2 read=6
(8 rows)

CREATE INDEX
                                  QUERY PLAN
------------------------------------------------------------------------------
 Index Only Scan using guest_covering on orders (actual rows=3209.00 loops=1)
   Index Cond: (guest_id = 1)
   Heap Fetches: 0
   Index Searches: 1
   Buffers: shared hit=1 read=15
 Planning:
   Buffers: shared hit=22 read=1
(7 rows)
```

অতিথি ১-এর তিন হাজার অর্ডার আড়াই হাজার আলাদা page-এ ছড়ানো, সবগুলো নামাতে হয়েছিল। এখন উত্তর পুরোটাই index-এ, পাশাপাশি: ২৫৩৪ page থেকে ১৬।

`INCLUDE`-এর ঘর দিয়ে সাজানো হয় না, শুধু সঙ্গে রাখা হয়। `Heap Fetches: 0` দেখলে বুঝবেন সত্যিই টেবিলে যায়নি। সংখ্যাটি বাড়তে থাকলে [VACUUM](./vacuum) পিছিয়ে আছে।

### ৪. Partial: শুধু দরকারি সারি

"সব বাকি (`due`) অর্ডার" রোজ দেখা হয়, আর সেগুলো মোট অর্ডারের ১%:

```sql
CREATE INDEX all_status ON orders (status);
CREATE INDEX only_due ON orders (day) WHERE status = 'due';
SELECT relname, pg_size_pretty(pg_relation_size(oid)) AS size FROM pg_class WHERE relname IN ('all_status', 'only_due') ORDER BY 1;
EXPLAIN (COSTS OFF) SELECT id, guest_id FROM orders WHERE status = 'due' AND day >= '2026-09-01' ORDER BY day;
```

```text [নমুনা আউটপুট]
CREATE INDEX
CREATE INDEX
  relname   |  size
------------+---------
 all_status | 6800 kB
 only_due   | 112 kB
(2 rows)

                QUERY PLAN
-------------------------------------------
 Index Scan using only_due on orders
   Index Cond: (day >= '2026-09-01'::date)
(2 rows)
```

ছোট index মানে memory-তে সবসময় থাকে, আর `paid` অর্ডার ঢোকাতে এর কোনো দাম লাগে না। শর্ত: query-তে `status = 'due'` **স্পষ্ট** থাকতে হবে।

### ৫. কোনটি অকেজো?

```sql
SELECT pg_stat_force_next_flush();
SELECT indexrelname AS index, idx_scan AS used, pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes WHERE relname = 'orders' ORDER BY idx_scan, indexrelname;
```

```text [নমুনা আউটপুট]
 pg_stat_force_next_flush
--------------------------

(1 row)

     index      | used |  size
----------------+------+---------
 all_status     |    0 | 6800 kB
 only_due       |    0 | 112 kB
 orders_pkey    |    0 | 21 MB
 guest_covering |    1 | 30 MB
 guest_first    |    2 | 21 MB
 by_status      |    5 | 7280 kB
 day_first      |   89 | 21 MB
(7 rows)
```

`used` গোনে গাছে নামার সংখ্যা, তাই `day_first`-এর একটি query-ই ৮৯। `used = 0` মানে গোনা শুরুর পর কেউ ছোঁয়নি। কয়েক সপ্তাহ দেখে, replica-গুলোতেও দেখে, তবে মুছুন। `UNIQUE` index মুছবেন না, সেটি নিয়ম মানায়, গতি নয়।

## বলুন তো, কোন index?

`WHERE area = 'Mirpur' AND active AND joined > '2026-01-01' ORDER BY joined LIMIT 20`, যেখানে ৯৫% মানুষ active।

::: details উত্তর দেখুন
`(area, joined)`। আগে `=`, তারপর সীমা আর ক্রম একই ঘরে। `active` প্রায় সবার সত্যি, তাই index-এ রেখে লাভ কম, ছেঁকে নিলেই হয়। উল্টো হলে, মানে ৫% active, `WHERE active` দিয়ে partial index চমৎকার হতো।
:::

## সাধারণ ভুল

**১. তিন ঘরে তিনটি আলাদা index, "মিলিয়ে নেবে" ভেবে।** PostgreSQL মেলাতে পারে (`BitmapAnd`), কিন্তু একটি ঠিক index-এর চেয়ে সবসময় ধীর।

**২. সবচেয়ে "আলাদা" ঘরটি আগে, এই পুরোনো পরামর্শ।** `=` আর সীমার নিয়মটিই আসল।

**৩. প্রতি query-তে নতুন index।** দশটি query-র তালিকা নিয়ে বসুন, দু-তিনটি index-এ প্রায় সব ঢাকা যায়।

## পাঁচ লাইনে সারাংশ

1. আগে `=`, পরে সীমা বা ক্রম।
2. বাঁ ঘর ছাড়া index সাধারণত অচল।
3. `INCLUDE` দিয়ে টেবিলে যাওয়া বাঁচে।
4. `WHERE` দিয়ে ছোট, সস্তা index।
5. অব্যবহৃত index খুঁজে মুছুন।

## নিজেকে যাচাই করুন

**১. `ORDER BY day DESC, id` আর index `(day, id)`। কাজে লাগবে?**

::: details উত্তর
পুরোটা না। গাছ সামনে বা পেছনে হাঁটা যায়, কিন্তু একটি ঘর উল্টো আর অন্যটি সোজা নয়। `(day DESC, id)` index বানান, বা `ORDER BY day DESC, id DESC` চাইলে পুরোনোটিই পেছন থেকে চলবে।
:::

**২. Index-এ `total` রাখলে কী ক্ষতি?**

::: details উত্তর
`total` বদলালেই index-ও বদলাতে হয়, আর HOT নামের একটি সস্তা `UPDATE`-এর পথ বন্ধ হয় ([অধ্যায় ৩৭](./vacuum))। ঘন ঘন বদলানো ঘর index-এ না রাখাই ভালো।
:::

## হাতে-কলমে

"প্রতি এলাকার নতুন দশজন অতিথি" পাতার query: `SELECT id, name FROM guests WHERE area = $1 ORDER BY id DESC LIMIT 10`। এমন index দিন যাতে টেবিলে না গিয়েই উত্তর আসে, আর মেপে দেখান।

::: details সমাধান
```sql
CREATE INDEX area_newest ON guests (area, id) INCLUDE (name);
VACUUM guests;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) SELECT id, name FROM guests WHERE area = 'Uttara' ORDER BY id DESC LIMIT 10;
```

```text [নমুনা আউটপুট]
CREATE INDEX
VACUUM
                                       QUERY PLAN
----------------------------------------------------------------------------------------
 Limit (actual rows=10.00 loops=1)
   Buffers: shared hit=1 read=3
   ->  Index Only Scan Backward using area_newest on guests (actual rows=10.00 loops=1)
         Index Cond: (area = 'Uttara'::text)
         Heap Fetches: 0
         Index Searches: 1
         Buffers: shared hit=1 read=3
 Planning:
   Buffers: shared hit=17
(9 rows)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ফোনবুক দিয়ে বাঁ দিকের নিয়মটি বোঝান।
- `INCLUDE` আর চাবির ঘরের তফাত?
- Partial index কখন সেরা?
