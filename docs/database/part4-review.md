# Part 4 রিভিশন

> গতি জাদু নয়। কম page, ঠিক আন্দাজ, আর মাপার অভ্যাস।
>
> **শুরু:** `play big`

## এক পাতায় Part 4

| অধ্যায় | এক লাইনে |
| --- | --- |
| [২৪. Page](./storage) | চামচ নয়, বাক্স নামাতে সময় যায় |
| [২৫. B-tree](./btree) | অভিধান, আর সাইনবোর্ডের তলা |
| [২৬. EXPLAIN](./explain) | প্রতিটি ধাপে ঘড়ি |
| [২৭. Index নকশা](./index-design) | আগে `=`, পরে সীমা |
| [২৮. অন্য index](./other-indexes) | প্রশ্নই index বাছে |
| [২৯. Planner](./planner) | মেহমান কত, তার আন্দাজ |
| [৩০. Join-এর উপায়](./join-algorithms) | তুহিন, রিনা, মামা |
| [৩১. ধীর query](./slow-queries) | একবার × কতবার |

## মিশ্র প্রশ্ন

**১. একই query staging-এ ৫ মিলিসেকেন্ড, production-এ ৫ সেকেন্ড। চারটি সম্ভাব্য কারণ?**

::: details উত্তর
ডেটা বেশি আর plan আলাদা। Index-টি production-এ নেই। `ANALYZE` পুরোনো। Lock-এর অপেক্ষা। আগে production-এর plan দেখুন (`auto_explain`), বাকিটা সেখান থেকেই বেরোবে।
:::

**২. `(area, status, day)` index আছে। `WHERE area = 'Uttara' AND day > '2026-01-01'` এটি কতটা কাজে লাগাবে?**

::: details উত্তর
`area` দিয়ে টুকরোয় নামবে। `status` বাদ পড়ায় `day` একটানা সাজানো নেই। `status`-এর মান অল্প বলে skip scan প্রতিটি status ধরে নামতে পারে, অনেক মান হলে পারত না। এই query-টিই প্রধান হলে `(area, day)`।
:::

**৩. Index দিলে `SELECT` দ্রুত হলো, কিন্তু রাতের import দ্বিগুণ সময় নিচ্ছে। কী করবেন?**

::: details উত্তর
প্রথমে অব্যবহৃত index মুছুন। তারপরও লাগলে: নতুন টেবিলে index ছাড়া ঢুকিয়ে শেষে index বানান। একবারে সাজিয়ে বানানো, একটি একটি করে বসানোর চেয়ে অনেক সস্তা।
:::

**৪. `EXPLAIN`-এ `rows=1`, আসলে `rows=80000`, আর ওপরে `Nested Loop`। ব্যাখ্যা করুন।**

::: details উত্তর
Planner একজন মেহমান ভেবে তুহিনকে পাঠিয়েছে, এসেছেন আশি হাজার। Nested loop নয়, **আন্দাজ** সারান: `ANALYZE`, জোড়া ঘরের statistics, বা শর্তটি সোজা করে লেখা।
:::

## ছোট project: একটি ধীর পাতা সারানো

"আমার অর্ডার" পাতা: একজনের বাতিল নয় এমন অর্ডার, নতুন আগে, ১০টি করে, আর ওপরে মোট খরচ। তিনটি জিনিস মাপুন (page): শুরুতে, index-এর পরে, আর দ্বিতীয় পাতা keyset দিয়ে। অতিথি ১ ধরে, যিনি সবচেয়ে বেশি অর্ডার করেন।

::: details সমাধান
```sql
SET max_parallel_workers_per_gather = 0;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT id, day, total FROM orders WHERE guest_id = 1 AND status <> 'cancelled' ORDER BY day DESC, id DESC LIMIT 10;
CREATE INDEX my_orders ON orders (guest_id, day, id) INCLUDE (total) WHERE status <> 'cancelled';
VACUUM orders;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT id, day, total FROM orders WHERE guest_id = 1 AND status <> 'cancelled' ORDER BY day DESC, id DESC LIMIT 10;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT id, day, total FROM orders WHERE guest_id = 1 AND status <> 'cancelled' AND (day, id) < ('2026-06-01', 882000) ORDER BY day DESC, id DESC LIMIT 10;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT sum(total) FROM orders WHERE guest_id = 1 AND status <> 'cancelled';
```

```text [নমুনা আউটপুট]
SET
                                QUERY PLAN
--------------------------------------------------------------------------
 Limit (actual rows=10.00 loops=1)
   Buffers: shared hit=6439
   ->  Sort (actual rows=10.00 loops=1)
         Sort Key: day DESC, id DESC
         Sort Method: top-N heapsort  Memory: 25kB
         Buffers: shared hit=6439
         ->  Seq Scan on orders (actual rows=3049.00 loops=1)
               Filter: ((status <> 'cancelled'::text) AND (guest_id = 1))
               Rows Removed by Filter: 996951
               Buffers: shared hit=6433
 Planning:
   Buffers: shared hit=88
 Planning Time: 0.387 ms
 Execution Time: 48.583 ms
(14 rows)

CREATE INDEX
VACUUM
                                      QUERY PLAN
--------------------------------------------------------------------------------------
 Limit (actual rows=10.00 loops=1)
   Buffers: shared hit=1 read=3
   ->  Index Only Scan Backward using my_orders on orders (actual rows=10.00 loops=1)
         Index Cond: (guest_id = 1)
         Heap Fetches: 0
         Index Searches: 1
         Buffers: shared hit=1 read=3
 Planning:
   Buffers: shared hit=3
 Planning Time: 0.106 ms
 Execution Time: 0.056 ms
(11 rows)

                                        QUERY PLAN
-------------------------------------------------------------------------------------------
 Limit (actual rows=10.00 loops=1)
   Buffers: shared hit=3 read=1
   ->  Index Only Scan Backward using my_orders on orders (actual rows=10.00 loops=1)
         Index Cond: ((guest_id = 1) AND (ROW(day, id) < ROW('2026-06-01'::date, 882000)))
         Heap Fetches: 0
         Index Searches: 1
         Buffers: shared hit=3 read=1
 Planning Time: 0.058 ms
 Execution Time: 0.044 ms
(9 rows)

                                  QUERY PLAN
-------------------------------------------------------------------------------
 Aggregate (actual rows=1.00 loops=1)
   Buffers: shared hit=5 read=10
   ->  Index Only Scan using my_orders on orders (actual rows=3049.00 loops=1)
         Index Cond: (guest_id = 1)
         Heap Fetches: 0
         Index Searches: 1
         Buffers: shared hit=5 read=10
 Planning:
   Buffers: shared hit=3
 Planning Time: 0.060 ms
 Execution Time: 0.309 ms
(11 rows)
```

একটি index তিনটি প্রশ্নেরই উত্তর দিল, টেবিল একবারও না ছুঁয়ে (`Heap Fetches: 0`)। হাজার হাজার page থেকে কয়েকটি।
:::

## সামনে যাওয়ার আগে

- [ ] একটি plan ভেতর থেকে পড়ে সবচেয়ে দামি ধাপটি দেখাতে পারি
- [ ] একটি query দেখে তার index লিখতে পারি, ঘরের ক্রমসহ
- [ ] আন্দাজ ভুল হলে কোথায় হাত দেব জানি
- [ ] "আগে মাপি, একটি বদলাই, আবার মাপি" অভ্যাস হয়েছে

এতক্ষণ একা ছিলাম। এবার দোকানে **একসাথে অনেকে**: [Part 5](./transactions)।
