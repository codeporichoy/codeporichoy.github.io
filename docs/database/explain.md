# ২৬. EXPLAIN পড়া

> **এই অধ্যায় শেষে পারবেন:** যেকোনো query plan ভেতর থেকে বাইরে পড়তে, আর তিনটি লাল পতাকা দেখে সমস্যার জায়গায় সোজা আঙুল রাখতে।
>
> **আগে জানা দরকার:** [B-tree](./btree)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

"আজ চা আসতে এত দেরি কেন?" মামা রেগে গেলেন। তুহিন আন্দাজে চুলা বদলাতে যাচ্ছিল। রিনা থামালেন, "আগে ঘড়ি ধরে দেখো কোন ধাপে কত সময়।" দেখা গেল চা হয় দুই মিনিটে, আট মিনিট যায় **দুধ আনতে**।

`EXPLAIN ANALYZE` হলো সেই ঘড়ি, প্রতিটি ধাপে।

## সহজ করে ভাবুন: রান্নার নিয়ম, ভেতর থেকে

SQL-এ বলেন **কী চাই**। Planner বানায় **কীভাবে**: একটি গাছ। সবচেয়ে ভেতরের ধাপ আগে চলে, তার সারি ওপরে যায়।

- `EXPLAIN`: পরিকল্পনা, আন্দাজের সংখ্যাসহ। Query **চলে না**।
- `EXPLAIN ANALYZE`: সত্যিই **চালায়**, আসল সংখ্যাসহ। `UPDATE` হলে সত্যিই বদলায়! তখন `BEGIN` ... `ROLLBACK`-এর ভেতরে।

## কোডে দেখি

### ১. প্রথম plan

```sql
SET max_parallel_workers_per_gather = 0;
EXPLAIN ANALYZE SELECT g.area, count(*) FROM orders o JOIN guests g ON g.id = o.guest_id
WHERE o.day = '2025-03-01' GROUP BY g.area;
```

```text [নমুনা আউটপুট]
SET
                                                                 QUERY PLAN
--------------------------------------------------------------------------------------------------------------------------------------------
 GroupAggregate  (cost=22186.22..22193.74 rows=5 width=15) (actual time=64.925..64.997 rows=5.00 loops=1)
   Group Key: g.area
   Buffers: shared hit=7387
   ->  Sort  (cost=22186.22..22188.71 rows=996 width=7) (actual time=64.895..64.926 rows=1000.00 loops=1)
         Sort Key: g.area
         Sort Method: quicksort  Memory: 34kB
         Buffers: shared hit=7387
         ->  Hash Join  (cost=3201.00..22136.61 rows=996 width=7) (actual time=41.729..64.761 rows=1000.00 loops=1)
               Hash Cond: (o.guest_id = g.id)
               Buffers: shared hit=7384
               ->  Seq Scan on orders o  (cost=0.00..18933.00 rows=996 width=4) (actual time=17.787..40.473 rows=1000.00 loops=1)
                     Filter: (day = '2025-03-01'::date)
                     Rows Removed by Filter: 999000
                     Buffers: shared hit=6433
               ->  Hash  (cost=1951.00..1951.00 rows=100000 width=11) (actual time=23.317..23.318 rows=100000.00 loops=1)
                     Buckets: 131072  Batches: 1  Memory Usage: 5399kB
                     Buffers: shared hit=951
                     ->  Seq Scan on guests g  (cost=0.00..1951.00 rows=100000 width=11) (actual time=0.017..10.371 rows=100000.00 loops=1)
                           Buffers: shared hit=951
 Planning:
   Buffers: shared hit=220
 Planning Time: 0.665 ms
 Execution Time: 65.208 ms
(23 rows)
```

ভেতর থেকে পড়ি:

1. `Seq Scan on orders`: দশ লাখ সারি পড়ে সেদিনের ১০০০টি রাখল। `Rows Removed by Filter: 999000`।
2. `Seq Scan on guests`, তার ওপর `Hash`: সব অতিথি একটি তালিকায় সাজাল।
3. `Hash Join`: দুটি মেলাল।
4. `Sort`, `GroupAggregate`: এলাকা ধরে সাজিয়ে গুনল।

মোট ৬৫ মিলিসেকেন্ডের ৪০-ই প্রথম ধাপে। দুধ আনতে যাওয়া ধরা পড়ল।

### ২. একটি লাইন, অংশে অংশে

```text
Seq Scan on orders o  (cost=0.00..18933.00 rows=996 width=4) (actual time=17.787..40.473 rows=1000.00 loops=1)
```

| অংশ | মানে |
| --- | --- |
| `cost=0.00..18933.00` | প্রথম সারি আর সব সারির **আন্দাজি** দাম। সময় নয়, planner-এর নিজের মুদ্রা |
| `rows=996` | আন্দাজ: কয় সারি বেরোবে |
| `width=4` | প্রতি সারি কত byte |
| `actual time=17.787..40.473` | আসল মিলিসেকেন্ড, প্রথম আর শেষ সারি |
| `rows=1000.00 loops=1` | আসল সারি, আর ধাপটি কতবার চলেছে |

**ফাঁদ:** `actual` সংখ্যাগুলো **প্রতি loop-এর গড়**। `loops=1000` হলে সময় আর সারি হাজার দিয়ে গুণ করুন।

### ৩. তিন লাল পতাকা

**পতাকা ১: অনেক পড়ে অল্প রাখা।** `Rows Removed by Filter: 999000`। হাজারটির জন্য দশ লাখ পড়া। ওষুধ: index।

**পতাকা ২: আন্দাজ আর আসলে বিরাট তফাত।** `rows=5` কিন্তু `actual rows=50000`। Planner ভুল মানচিত্র নিয়ে হাঁটছে। ওষুধ: [statistics](./planner)।

**পতাকা ৩: memory উপচে disk।** `Sort Method: external merge  Disk: ...`:

```sql
SET work_mem = '1MB';
EXPLAIN (ANALYZE, COSTS OFF, SUMMARY OFF) SELECT * FROM guests ORDER BY name;
SET work_mem = '64MB';
EXPLAIN (ANALYZE, COSTS OFF, SUMMARY OFF) SELECT * FROM guests ORDER BY name;
RESET work_mem;
```

```text [নমুনা আউটপুট]
SET
                                 QUERY PLAN
----------------------------------------------------------------------------
 Sort (actual time=87.541..105.004 rows=100000.00 loops=1)
   Sort Key: name
   Sort Method: external merge  Disk: 5568kB
   Buffers: shared hit=951, temp read=1389 written=1398
   ->  Seq Scan on guests (actual time=0.006..2.445 rows=100000.00 loops=1)
         Buffers: shared hit=951
 Planning:
   Buffers: shared hit=6
(8 rows)

SET
                                 QUERY PLAN
----------------------------------------------------------------------------
 Sort (actual time=249.790..251.701 rows=100000.00 loops=1)
   Sort Key: name
   Sort Method: quicksort  Memory: 9463kB
   Buffers: shared hit=951
   ->  Seq Scan on guests (actual time=0.006..2.415 rows=100000.00 loops=1)
         Buffers: shared hit=951
(6 rows)

RESET
```

`work_mem` হলো প্রতি সাজানোর টেবিলের মাপ। ছোট হলে কাগজ মেঝেতে নামিয়ে ভাগে ভাগে সাজাতে হয় (`external merge`)।

কিন্তু সময়গুলো দেখুন: এখানে মেঝেরটিই **দ্রুত**! তিনবার চালিয়েও একই। মেঝেটি আসলে operating system-এর memory-তে ছিল, আর ছোট ছোট ভাগ সাজানো হয়তো processor-এর জন্য আরামের। তাই পতাকা মানে "এখানে তাকান", "এটিই দোষী" নয়। Disk সত্যিই ব্যস্ত থাকলে বা ভাগ অনেক হলে ছবিটি উল্টে যায়। মাপুন, তারপর বদলান।

### ৪. প্রথম পতাকা সারানো

```sql
CREATE INDEX orders_day ON orders (day);
EXPLAIN ANALYZE SELECT g.area, count(*) FROM orders o JOIN guests g ON g.id = o.guest_id
WHERE o.day = '2025-03-01' GROUP BY g.area;
```

```text [নমুনা আউটপুট]
CREATE INDEX
                                                                QUERY PLAN
------------------------------------------------------------------------------------------------------------------------------------------
 HashAggregate  (cost=3240.45..3240.50 rows=5 width=15) (actual time=12.556..12.558 rows=5.00 loops=1)
   Group Key: g.area
   Batches: 1  Memory Usage: 32kB
   Buffers: shared hit=959 read=4
   ->  Hash Join  (cost=3201.43..3235.47 rows=996 width=7) (actual time=12.119..12.445 rows=1000.00 loops=1)
         Hash Cond: (o.guest_id = g.id)
         Buffers: shared hit=959 read=4
         ->  Index Scan using orders_day on orders o  (cost=0.42..31.86 rows=996 width=4) (actual time=0.029..0.122 rows=1000.00 loops=1)
               Index Cond: (day = '2025-03-01'::date)
               Index Searches: 1
               Buffers: shared hit=8 read=4
         ->  Hash  (cost=1951.00..1951.00 rows=100000 width=11) (actual time=12.007..12.007 rows=100000.00 loops=1)
               Buckets: 131072  Batches: 1  Memory Usage: 5399kB
               Buffers: shared hit=951
               ->  Seq Scan on guests g  (cost=0.00..1951.00 rows=100000 width=11) (actual time=0.009..4.964 rows=100000.00 loops=1)
                     Buffers: shared hit=951
 Planning:
   Buffers: shared hit=33 read=1
 Planning Time: 0.269 ms
 Execution Time: 12.596 ms
(20 rows)
```

৬৫ থেকে ১৩ মিলিসেকেন্ড। `orders`-এর ধাপ ৪০ থেকে ০.১২। এখন পুরো সময়টাই `guests` পড়ায়। এভাবেই চলে: সবচেয়ে বড় ধাপটি সারান, আবার মাপুন, নতুন সবচেয়ে বড়টি দেখুন। আর যখন যথেষ্ট, **থামুন**।

### ৫. কয়েকটি পরিচিত নাম

| ধাপ | মানে |
| --- | --- |
| `Seq Scan` | পুরো টেবিল পড়া |
| `Index Scan` | গাছ বেয়ে, তারপর টেবিলে |
| `Index Only Scan` | গাছেই উত্তর |
| `Bitmap Heap Scan` | আগে সব ঠিকানা জোগাড়, page-এর ক্রমে সাজিয়ে, তারপর টেবিলে |
| `Hash Join`, `Nested Loop`, `Merge Join` | [জোড়ার তিন উপায়](./join-algorithms) |
| `HashAggregate`, `GroupAggregate` | ঢিবি করা |
| `Gather` | কয়েকজন মিলে কাজ করেছে, ফল এক জায়গায় |

## বলুন তো, সময় কোথায় যাচ্ছে?

```text
Nested Loop (actual time=0.05..900.00 rows=1000 loops=1)
  -> Index Scan on orders (actual time=0.02..2.00 rows=1000 loops=1)
  -> Seq Scan on helpers (actual time=0.01..0.89 rows=1 loops=1000)
```

::: details উত্তর দেখুন
`helpers`-এর `Seq Scan`। দেখতে ০.৮৯ মিলিসেকেন্ড, কিন্তু **হাজারবার**, মানে ৮৯০। ওপরের ধাপের সময়ে নিচেরগুলোও ধরা থাকে, তাই প্রতি ধাপের নিজের সময় = তার মোট, বাদ বাচ্চাদের মোট। ওষুধ: `helpers`-এর join ঘরে index।
:::

## সাধারণ ভুল

**১. `cost`-কে মিলিসেকেন্ড ভাবা।** তুলনা করুন একই query-র দুই plan-এ, দুই query-তে নয়।

**২. ছোট ডেটায় plan দেখা।** ১০০ সারিতে সবসময় `Seq Scan`। Production-এর মতো পরিমাণ লাগবে।

**৩. একবার মেপে রায়।** প্রথমবার disk, দ্বিতীয়বার memory। `Buffers`-এর `shared hit` আর `read` দেখুন, সেটি ঘড়ির চেয়ে স্থির।

## পাঁচ লাইনে সারাংশ

1. ভেতর থেকে বাইরে পড়ুন।
2. `EXPLAIN` আন্দাজ, `ANALYZE` সত্যিই চালায়।
3. `loops` দিয়ে গুণ করতে ভুলবেন না।
4. তিন পতাকা: অনেক ফেলা, আন্দাজে ভুল, disk-এ উপচানো।
5. সময়ের সঙ্গে `Buffers`-ও দেখুন।

## নিজেকে যাচাই করুন

**১. Production-এ একটি query মাঝে মাঝে ধীর, হাতে চালালে দ্রুত। Plan ধরবেন কীভাবে?**

::: details উত্তর
`auto_explain`: যেকোনো query ৫০০ মিলিসেকেন্ড পেরোলে তার plan log-এ লিখবে (`auto_explain.log_min_duration`)। হাতে চালালে মান আলাদা, cache আলাদা, অন্যরাও নেই। ([অধ্যায় ৫১](./monitoring))
:::

**২. `EXPLAIN DELETE FROM guests` কি নিরাপদ?**

::: details উত্তর
হ্যাঁ, `ANALYZE` ছাড়া কিছুই চলে না। `EXPLAIN ANALYZE DELETE` কিন্তু সত্যিই মোছে।
:::

## হাতে-কলমে

"সবচেয়ে দামি পাঁচটি অর্ডার" (`ORDER BY total DESC LIMIT 5`) এর plan দেখুন। `top-N heapsort` কী? তারপর একটি index দিয়ে ধাপটি সরান।

::: details সমাধান
```sql
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT id, total FROM orders ORDER BY total DESC LIMIT 5;
CREATE INDEX orders_total ON orders (total);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT id, total FROM orders ORDER BY total DESC LIMIT 5;
```

```text [নমুনা আউটপুট]
                           QUERY PLAN
-----------------------------------------------------------------
 Limit (actual rows=5.00 loops=1)
   Buffers: shared hit=6436
   ->  Sort (actual rows=5.00 loops=1)
         Sort Key: total DESC
         Sort Method: top-N heapsort  Memory: 25kB
         Buffers: shared hit=6436
         ->  Seq Scan on orders (actual rows=1000000.00 loops=1)
               Buffers: shared hit=6433
 Planning:
   Buffers: shared hit=10
 Planning Time: 0.095 ms
 Execution Time: 106.092 ms
(12 rows)

CREATE INDEX
                                    QUERY PLAN
-----------------------------------------------------------------------------------
 Limit (actual rows=5.00 loops=1)
   Buffers: shared hit=4 read=3
   ->  Index Scan Backward using orders_total on orders (actual rows=5.00 loops=1)
         Index Searches: 1
         Buffers: shared hit=4 read=3
 Planning:
   Buffers: shared hit=16 read=1
 Planning Time: 0.190 ms
 Execution Time: 0.060 ms
(9 rows)
```

`top-N heapsort`: সব সাজায় না, হাতে শুধু সেরা পাঁচটি রেখে বাকিদের পার করে। তবু দশ লাখ পড়তে হয়। Index থাকলে শেষ মাথা থেকে পাঁচ পা।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একটি plan কোন দিক থেকে পড়বেন?
- তিন লাল পতাকা আর তাদের ওষুধ?
- `loops=1000` দেখলে কী করবেন?
