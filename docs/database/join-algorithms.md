# ৩০. Join চালানোর তিন উপায়

> **এই অধ্যায় শেষে পারবেন:** nested loop, hash আর merge join নিজে Python-এ লিখতে, আর plan দেখে বলতে planner কেন সেটি বেছেছে।
>
> **আগে জানা দরকার:** [JOIN](./joins), [Planner](./planner)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

দুটি তালিকা মেলাতে হবে: ১০০টি রসিদ, আর ১০০০ অতিথির নাম।

- **তুহিন** প্রতিটি রসিদ হাতে নিয়ে নামের তালিকায় খোঁজে।
- **রিনা** আগে নামগুলো দেয়ালে খোপে খোপে সাজান (ক অক্ষর এই খোপে...), তারপর রসিদ ধরে সোজা খোপে হাত দেন।
- **মামা** দুটি তালিকাই নম্বরের ক্রমে সাজিয়ে দুই আঙুল পাশাপাশি নামান।

তিনজনই ঠিক উত্তর পান। কে আগে শেষ করবেন, তা তালিকার মাপের ওপর।

## সহজ করে ভাবুন

| উপায় | কে | সেরা যখন | দরকার |
| --- | --- | --- | --- |
| **Nested loop** | তুহিন | বাইরের দিকে অল্প সারি | ভেতরে index |
| **Hash join** | রিনা | একটি ছোট, একটি বড়, শর্ত `=` | ছোটটি memory-তে আঁটা |
| **Merge join** | মামা | দুটিই বড়, আর আগে থেকে সাজানো | সাজানো ইনপুট |

## কোডে দেখি

### ১. তিনটিই, নিজের হাতে

```python
from collections import defaultdict

guests = [(number, f"guest{number}") for number in range(1000)]
bills = [(number * 7 % 1000, number) for number in range(100)]
looked = 0

def nested_loop(outer, inner):
    global looked
    for guest_id, bill in outer:
        for number, name in inner:
            looked += 1
            if number == guest_id:
                yield bill, name

def hash_join(outer, inner):
    global looked
    boxes = defaultdict(list)
    for number, name in inner:
        looked += 1
        boxes[number].append(name)
    for guest_id, bill in outer:
        looked += 1
        for name in boxes[guest_id]:
            yield bill, name

def merge_join(outer, inner):
    global looked
    left, right, at = sorted(outer), sorted(inner), 0
    for guest_id, bill in left:
        while right[at][0] < guest_id:      # the finger only moves down
            at += 1
            looked += 1
        looked += 1
        if right[at][0] == guest_id:
            yield bill, right[at][1]

for way in (nested_loop, hash_join, merge_join):
    looked = 0
    answer = sorted(way(bills, guests))
    print(f"{way.__name__:12} {len(answer)} rows, looked {looked:,} times, first {answer[0]}")
```

```text [আউটপুট]
nested_loop  100 rows, looked 100,000 times, first (0, 'guest0')
hash_join    100 rows, looked 1,100 times, first (0, 'guest0')
merge_join   100 rows, looked 793 times, first (0, 'guest0')
```

একই উত্তর, এক লাখ বনাম এগারোশো বার তাকানো। কিন্তু `guests`-এ index থাকলে তুহিন প্রতি রসিদে তাকাত মাত্র তিন-চার বার, মোট চারশো, আর **সে-ই জিতত**। (`merge_join`-টি সহজ করা: ডান দিকে একই চাবি দুবার থাকলে সেটি আরেকটু লম্বা হয়।)

### ২. PostgreSQL কাকে বাছে

```sql
SET max_parallel_workers_per_gather = 0;
CREATE INDEX ON orders (day);
CREATE INDEX ON orders (guest_id);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT g.name, o.total FROM orders o JOIN guests g ON g.id = o.guest_id WHERE o.id <= 20;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT g.name, o.total FROM orders o JOIN guests g ON g.id = o.guest_id WHERE o.day >= '2026-01-01';
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT g.id, o.total FROM orders o JOIN guests g ON g.id = o.guest_id ORDER BY g.id LIMIT 100;
```

```text [নমুনা আউটপুট]
SET
CREATE INDEX
CREATE INDEX
                                 QUERY PLAN
----------------------------------------------------------------------------
 Nested Loop (actual rows=20.00 loops=1)
   ->  Index Scan using orders_pkey on orders o (actual rows=20.00 loops=1)
         Index Cond: (id <= 20)
         Index Searches: 1
   ->  Index Scan using guests_pkey on guests g (actual rows=1.00 loops=20)
         Index Cond: (id = o.guest_id)
         Index Searches: 20
 Planning Time: 0.549 ms
 Execution Time: 0.250 ms
(9 rows)

                                    QUERY PLAN
-----------------------------------------------------------------------------------
 Hash Join (actual rows=269001.00 loops=1)
   Hash Cond: (o.guest_id = g.id)
   ->  Index Scan using orders_day_idx on orders o (actual rows=269001.00 loops=1)
         Index Cond: (day >= '2026-01-01'::date)
         Index Searches: 1
   ->  Hash (actual rows=100000.00 loops=1)
         Buckets: 131072  Batches: 1  Memory Usage: 5712kB
         ->  Seq Scan on guests g (actual rows=100000.00 loops=1)
 Planning Time: 0.151 ms
 Execution Time: 97.345 ms
(10 rows)

                                        QUERY PLAN
-------------------------------------------------------------------------------------------
 Limit (actual rows=100.00 loops=1)
   ->  Merge Join (actual rows=100.00 loops=1)
         Merge Cond: (o.guest_id = g.id)
         ->  Index Scan using orders_guest_id_idx on orders o (actual rows=100.00 loops=1)
               Index Searches: 1
         ->  Index Only Scan using guests_pkey on guests g (actual rows=1.00 loops=1)
               Heap Fetches: 0
               Index Searches: 1
 Planning Time: 0.144 ms
 Execution Time: 0.105 ms
(10 rows)
```

ঠিক তিনজনই এলেন:

1. মাত্র ২০টি অর্ডার: **nested loop**, `loops=20`, প্রতিবার index-এ এক খোঁজা।
2. আড়াই লাখ অর্ডার: **hash join**, ছোট তালিকাটি (`guests`) খোপে।
3. ক্রমে প্রথম ১০০টি: **merge join**, দুটি index-ই আগে থেকে সাজানো, তাই ১০০ পেয়েই থামল। কিছু সাজাতে হয়নি।

### ৩. ভুল আন্দাজে তুহিন আটকে যায়

Planner যদি ভাবে বাইরে ৫ সারি আসবে, nested loop নেয়। আসলে এক লাখ এলে তুহিন এক লাখবার খোঁজে। জোর করে দেখি:

```sql
SET enable_hashjoin = off; SET enable_mergejoin = off;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT sum(o.total) FROM orders o JOIN guests g ON g.id = o.guest_id AND g.area = 'Banani' WHERE o.day >= '2025-01-01';
RESET enable_hashjoin; RESET enable_mergejoin;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT sum(o.total) FROM orders o JOIN guests g ON g.id = o.guest_id AND g.area = 'Banani' WHERE o.day >= '2025-01-01';
```

```text [নমুনা আউটপুট]
SET
SET
                                         QUERY PLAN
---------------------------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   ->  Nested Loop (actual rows=128499.00 loops=1)
         ->  Seq Scan on guests g (actual rows=20000.00 loops=1)
               Filter: (area = 'Banani'::text)
               Rows Removed by Filter: 80000
         ->  Index Scan using orders_guest_id_idx on orders o (actual rows=6.42 loops=20000)
               Index Cond: (guest_id = g.id)
               Filter: (day >= '2025-01-01'::date)
               Rows Removed by Filter: 4
               Index Searches: 20000
 Planning Time: 0.133 ms
 Execution Time: 143.595 ms
(12 rows)

RESET
RESET
                                       QUERY PLAN
-----------------------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   ->  Hash Join (actual rows=128499.00 loops=1)
         Hash Cond: (o.guest_id = g.id)
         ->  Index Scan using orders_day_idx on orders o (actual rows=634001.00 loops=1)
               Index Cond: (day >= '2025-01-01'::date)
               Index Searches: 1
         ->  Hash (actual rows=20000.00 loops=1)
               Buckets: 32768  Batches: 1  Memory Usage: 960kB
               ->  Seq Scan on guests g (actual rows=20000.00 loops=1)
                     Filter: (area = 'Banani'::text)
                     Rows Removed by Filter: 80000
 Planning Time: 0.178 ms
 Execution Time: 103.755 ms
(13 rows)
```

জোর করে পাঠালে তুহিনকে ২০,০০০ বার খুঁজতে হলো (`loops=20000`), সময় বেশি। এখানে তফাত দেড় গুণের কম, কারণ সব page memory-তে আর ভেতরে index আছে। যেকোনো একটি না থাকলে তফাতটি সেকেন্ড বনাম মিনিট হয়ে যায়।

### ৪. Hash উপচে গেলে

```sql
SET work_mem = '256kB';
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF) SELECT count(*) FROM orders o JOIN guests g ON g.id = o.guest_id;
RESET work_mem;
```

```text [নমুনা আউটপুট]
SET
                               QUERY PLAN
------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   ->  Hash Join (actual rows=1000000.00 loops=1)
         Hash Cond: (o.guest_id = g.id)
         ->  Seq Scan on orders o (actual rows=1000000.00 loops=1)
         ->  Hash (actual rows=100000.00 loops=1)
               Buckets: 16384  Batches: 16  Memory Usage: 359kB
               ->  Seq Scan on guests g (actual rows=100000.00 loops=1)
(7 rows)

RESET
```

`Batches` ১-এর বেশি মানে খোপগুলো memory-তে আঁটেনি, দুটি তালিকাই ভাগ ভাগ করে disk-এ রেখে কাজ হয়েছে। চলে, কিন্তু ধীরে।

## বলুন তো, কোনটি?

(ক) একজন অতিথির profile আর তাঁর শেষ ৫ অর্ডার। (খ) রাতের রিপোর্ট: এক বছরের সব অর্ডার × সব অতিথি। (গ) `ON a.start < b.finish`, দুটি বড় টেবিল।

::: details উত্তর দেখুন
**ক: nested loop**, index দিয়ে। Web app-এর বেশির ভাগ query এমন।
**খ: hash join।**
**গ: nested loop, বাধ্য হয়ে।** Hash শুধু `=` পারে। এমন query-ই সবচেয়ে ধীর হয়, তাই শর্তে অন্তত একটি `=` জোগাড় করার চেষ্টা করুন।
:::

## সাধারণ ভুল

**১. "Nested loop খারাপ" মুখস্থ করা।** অল্প সারিতে সেটিই সেরা। খারাপ হয় যখন `loops` হাজার ছাড়ায়, আর ভেতরে `Seq Scan`।

**২. Join ঘরের type না মেলা।** `text` = `int` হলে index আর hash দুটিই যায়। `REFERENCES` থাকলে এমন হয় না।

**৩. Hash দেখে ভাবা index অকেজো।** অনেক সারি লাগলে index-এ লাফানোর চেয়ে পুরোটা একবার পড়া সস্তা।

## পাঁচ লাইনে সারাংশ

1. Nested loop: অল্প বাইরে, index ভেতরে।
2. Hash: ছোটটি খোপে, বড়টি ধরে ধরে।
3. Merge: দুই সাজানো তালিকা, দুই আঙুল।
4. ভুল আন্দাজ মানে ভুল উপায়।
5. `loops` আর `Batches`, দুটি সংখ্যা দেখুন।

## নিজেকে যাচাই করুন

**১. `Memoize` ধাপটি কী?**

::: details উত্তর
Nested loop-এর ভেতরে একটি ছোট খাতা: একই অতিথিকে আবার খুঁজতে হলে আগের উত্তরটিই দেয়। বাইরের তালিকায় একই চাবি বারবার এলে লাভ। `Hits` আর `Misses` দেখায় কতটা কাজে লাগল।
:::

**২. পাঁচ টেবিলের join-এ planner-এর আসল কঠিন কাজ কী?**

::: details উত্তর
**ক্রম**। পাঁচ টেবিল ১২০ ভাবে সাজানো যায়, প্রতি ধাপে তিন উপায়। যে ক্রমে সারি তাড়াতাড়ি কমে, সেটি সেরা। ১২টির বেশি হলে PostgreSQL সব না দেখে এলোমেলো ভালো একটি খোঁজে (GEQO)।
:::

## হাতে-কলমে

Python-এর `nested_loop`-এ একটি "index" দিন (`bisect` দিয়ে সাজানো তালিকায় খোঁজা), আর `looked` গুনে দেখান সে এখন কতবার তাকায়।

::: details সমাধান
```python
import math

def index_loop(outer, inner):
    global looked
    ordered = sorted(inner)                      # the index was there before the query
    for guest_id, bill in outer:
        low, high = 0, len(ordered)
        while low < high:
            looked += 1
            middle = (low + high) // 2
            low, high = (middle + 1, high) if ordered[middle][0] < guest_id else (low, middle)
        yield bill, ordered[low][1]

looked = 0
answer = sorted(index_loop(bills, guests))
print(len(answer), "rows, looked", looked, "times, at most", len(bills) * math.ceil(math.log2(len(guests) + 1)))
```

```text [আউটপুট]
100 rows, looked 999 times, at most 1000
```

দুই ভাগে ভাগে দশবার। B-tree প্রতি পায়ে দুই নয়, শত শত ভাগ করে, তাই তিন-চার page-এই হয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তুহিন, রিনা আর মামার পদ্ধতির নাম কী কী?
- কোনটি শুধু `=` পারে?
- Planner ভুল করে nested loop নিলে plan-এ কী দেখবেন?
