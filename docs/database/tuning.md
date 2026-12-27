# ৫২. Tuning: কোন চাবি ঘোরাবেন

> **এই অধ্যায় শেষে পারবেন:** দশটির কম সেটিং দিয়ে একটি নতুন server ঠিকঠাক সাজাতে, `pgbench` দিয়ে লাভ মাপতে, আর কোন চাবিতে হাত দেবেন না তা জানতে।
>
> **আগে জানা দরকার:** [EXPLAIN](./explain), [WAL](./wal)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

নতুন চুলা এল, factory-র সেটিংয়ে। আগুন একদম কম, কারণ কোম্পানি জানে না চুলাটি ছোট ঘরে যাবে, না বড় হোটেলে। তুহিন সব কটি চাবি ঘোরাতে লাগলেন, ইন্টারনেটে যা পেলেন তা-ই দিয়ে। ভাত পুড়ল, চা ঠান্ডা।

রিনা চাবিগুলো আগের জায়গায় ফেরালেন। তারপর **একটি** ঘোরালেন, এক হাঁড়ি রাঁধলেন, দেখলেন। তারপর পরেরটি।

## সহজ করে ভাবুন

PostgreSQL-এর ৩৫০-এর বেশি সেটিং। আপনার লাগবে এগুলো, একটি ১৬ GB, SSD-সহ, শুধু-database server-এর জন্য:

| সেটিং | শুরু | ডিফল্ট | কী |
| --- | --- | --- | --- |
| `shared_buffers` | ৪ GB (RAM-এর ২৫%) | ১২৮ MB | নিজের page-এর তাক |
| `effective_cache_size` | ১২ GB (৭৫%) | ৪ GB | শুধু planner-কে **জানানো**, memory নেয় না |
| `work_mem` | ১৬-৬৪ MB | ৪ MB | প্রতি sort বা hash-এর টেবিল |
| `maintenance_work_mem` | ১ GB | ৬৪ MB | index বানানো, VACUUM |
| `random_page_cost` | ১.১ | ৪ | SSD-তে লাফ দেওয়া সস্তা |
| `max_wal_size` | ৮-১৬ GB | ১ GB | checkpoint কম ঘন |
| `max_connections` | ১০০-২০০, সঙ্গে [pool](./pooling) | ১০০ | |

তারপর? **Query আর index।** সেটিং দেয় দেড়-দুই গুণ। একটি index দেয় হাজার গুণ।

## কোডে দেখি

### ১. work_mem: টেবিল ছোট হলে মেঝেতে

```sql
SET max_parallel_workers_per_gather = 0;
SET work_mem = '4MB';
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT guest_id, day, sum(total) FROM orders GROUP BY guest_id, day;
SET work_mem = '256MB';
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT guest_id, day, sum(total) FROM orders GROUP BY guest_id, day;
RESET work_mem;
```

```text [নমুনা আউটপুট]
SET
SET
                        QUERY PLAN
-----------------------------------------------------------
 HashAggregate (actual rows=984690.00 loops=1)
   Group Key: guest_id, day
   Batches: 21  Memory Usage: 8257kB  Disk Usage: 28360kB
   ->  Seq Scan on orders (actual rows=1000000.00 loops=1)
 Planning Time: 0.462 ms
 Execution Time: 719.946 ms
(6 rows)

SET
                        QUERY PLAN
-----------------------------------------------------------
 HashAggregate (actual rows=984690.00 loops=1)
   Group Key: guest_id, day
   Batches: 1  Memory Usage: 73753kB
   ->  Seq Scan on orders (actual rows=1000000.00 loops=1)
 Planning Time: 0.057 ms
 Execution Time: 501.341 ms
(6 rows)

RESET
```

৪ MB-তে ২১ দফায়, disk-এ ২৮ MB ফেলে আবার তুলে। যথেষ্ট জায়গা পেলে এক দফায়, disk ছাড়া। (Hash-এর জন্য PostgreSQL নিজে থেকে `work_mem`-এর দ্বিগুণ নেয়, `hash_mem_multiplier`।)

সাবধান, এটি **প্রতি ধাপে, প্রতি জনে**। ৬৪ MB × ৩টি ধাপ × ১০০ জন = ১৯ GB। তাই সবার জন্য মাঝারি, আর ভারী রিপোর্টের জন্য আলাদা করে:

```sql
CREATE ROLE reports LOGIN PASSWORD 'change-me';
ALTER ROLE reports SET work_mem = '256MB';
```

### ২. random_page_cost: planner-এর চশমা

```sql
CREATE INDEX orders_guest ON orders (guest_id);
VACUUM ANALYZE orders;
SET random_page_cost = 4;
EXPLAIN (ANALYZE, TIMING OFF, BUFFERS OFF) SELECT o.id FROM guests g JOIN orders o ON o.guest_id = g.id WHERE g.id BETWEEN 50000 AND 53000;
SET random_page_cost = 1.1;
EXPLAIN (ANALYZE, TIMING OFF, BUFFERS OFF) SELECT o.id FROM guests g JOIN orders o ON o.guest_id = g.id WHERE g.id BETWEEN 50000 AND 53000;
```

```text [নমুনা আউটপুট]
CREATE INDEX
VACUUM
SET
                                                          QUERY PLAN
-------------------------------------------------------------------------------------------------------------------------------
 Hash Join  (cost=126.41..19184.52 rows=28960 width=4) (actual rows=20905.00 loops=1)
   Hash Cond: (o.guest_id = g.id)
   ->  Seq Scan on orders o  (cost=0.00..16433.00 rows=1000000 width=8) (actual rows=1000000.00 loops=1)
   ->  Hash  (cost=90.21..90.21 rows=2896 width=4) (actual rows=3001.00 loops=1)
         Buckets: 4096  Batches: 1  Memory Usage: 138kB
         ->  Index Only Scan using guests_pkey on guests g  (cost=0.29..90.21 rows=2896 width=4) (actual rows=3001.00 loops=1)
               Index Cond: ((id >= 50000) AND (id <= 53000))
               Heap Fetches: 0
               Index Searches: 1
 Planning Time: 0.298 ms
 Execution Time: 59.454 ms
(11 rows)

SET
                                                       QUERY PLAN
-------------------------------------------------------------------------------------------------------------------------
 Nested Loop  (cost=0.72..10897.88 rows=28960 width=4) (actual rows=20905.00 loops=1)
   ->  Index Only Scan using guests_pkey on guests g  (cost=0.29..67.01 rows=2896 width=4) (actual rows=3001.00 loops=1)
         Index Cond: ((id >= 50000) AND (id <= 53000))
         Heap Fetches: 0
         Index Searches: 1
   ->  Index Scan using orders_guest on orders o  (cost=0.42..3.58 rows=16 width=8) (actual rows=6.97 loops=3001)
         Index Cond: (guest_id = g.id)
         Index Searches: 3001
 Planning Time: 0.219 ms
 Execution Time: 13.270 ms
(10 rows)
```

ডিফল্ট ৪ মানে "এলোমেলো একটি page আনা পরপর পড়ার চার গুণ দামি", ঘোরানো disk-এর যুগের হিসাব। তাই planner পুরো টেবিল পড়ল। চশমা বদলাতেই সে ৩০০০ বার index-এ লাফ দিল, আর তা কয়েক গুণ দ্রুত। Query একটুও বদলাইনি।

### ৩. pgbench: নিজের চোখে মাপা

`pgbench` PostgreSQL-এর সঙ্গেই আসে। একটি ব্যাংকের মতো কাজ বানায়, আর সেকেন্ডে কত transaction (tps) গোনে:

```bash
docker exec db createdb -U postgres bench
docker exec db pgbench -U postgres -i -s 10 -q bench > /dev/null 2>&1
run() { docker exec db pgbench -U postgres -c 8 -j 4 -T 8 bench 2>&1 | grep -E "^latency average|^tps"; }
echo "as it is:"; run
docker exec db psql -qU postgres -c "ALTER SYSTEM SET synchronous_commit = off" -c "SELECT pg_reload_conf()" > /dev/null
echo "without waiting for the disk:"; run
docker exec db psql -qU postgres -c "ALTER SYSTEM RESET synchronous_commit" -c "SELECT pg_reload_conf()" > /dev/null
```

```text [নমুনা আউটপুট]
as it is:
latency average = 3.133 ms
tps = 2553.353687 (without initial connection time)
without waiting for the disk:
latency average = 0.548 ms
tps = 14609.794812 (without initial connection time)
```

এই কাজে বাধা ছিল commit-এর সময় disk-এর অপেক্ষা, CPU বা memory নয়। তাই এখানে `shared_buffers` বাড়ালে লাভ সামান্যই হতো। **আগে বাধা খুঁজুন, তারপর চাবি।** (`synchronous_commit = off`-এর দাম [অধ্যায় ৩৮](./wal)-এ, টাকার কাজে নয়।)

মাপার নিয়ম: একবারে একটি বদল, কয়েকবার চালানো, লম্বা সময় (আসলে অন্তত কয়েক মিনিট, checkpoint-সহ), আর নিজের query দিয়ে (`pgbench -f my.sql`)।

### ৪. কোনটি কোথা থেকে এল

```sql
SELECT name, setting, unit, source FROM pg_settings WHERE name IN ('work_mem', 'shared_buffers', 'random_page_cost') ORDER BY name;
SELECT name, context FROM pg_settings WHERE name IN ('work_mem', 'shared_buffers', 'max_wal_size') ORDER BY name;
```

```text [নমুনা আউটপুট]
       name       | setting | unit |       source
------------------+---------+------+--------------------
 random_page_cost | 1.1     |      | session
 shared_buffers   | 16384   | 8kB  | configuration file
 work_mem         | 4096    | kB   | default
(3 rows)

      name      |  context
----------------+------------
 max_wal_size   | sighup
 shared_buffers | postmaster
 work_mem       | user
(3 rows)
```

`context`: `user` মানে যেকোনো সময়, `sighup` মানে `pg_reload_conf()`, `postmaster` মানে **restart**।

## কোন লক্ষণে কোন চাবি

| লক্ষণ | চাবি |
| --- | --- |
| Plan-এ `Disk: ... kB`, `temp_files` বাড়ছে | `work_mem` |
| Log-এ `checkpoints are occurring too frequently` | `max_wal_size` |
| SSD-তেও index ছেড়ে Seq Scan | `random_page_cost` |
| Disk পড়া অনেক, RAM খালি | `shared_buffers` |
| Index বানাতে ঘণ্টা | `maintenance_work_mem`, `max_parallel_maintenance_workers` |
| সব ঠিক, একটি query ধীর | কোনো চাবি নয়, **query** |

Linux-এ বড় `shared_buffers`-এর সঙ্গে huge pages লাভ দেয়, আর `vm.overcommit_memory = 2` দিলে memory ফুরালে kernel পুরো database মারার বদলে একটি query error পায়।

## বলুন তো, কী করবেন?

একজন বললেন, "আমার ৩২ GB RAM, তাই `work_mem = 2GB` দিলাম, দারুণ দ্রুত!"

::: details উত্তর দেখুন
একা পরীক্ষায় দ্রুত। ভিড়ের দিনে ২০ জন, প্রত্যেকে দুটি sort: ৮০ GB চাই। Linux তখন process মারতে শুরু করে (OOM), আর PostgreSQL-এর একজন মরলে **সবাই** একবার restart হয়। ওই একটি query-র জন্য `SET LOCAL work_mem`।
:::

## সাধারণ ভুল

**১. ইন্টারনেটের "সেরা config" হুবহু।** কার যন্ত্র, কোন version, কী কাজ? PGTune-এর মতো হিসাব **শুরু** হিসেবে ভালো, শেষ হিসেবে নয়।

**২. `enable_seqscan = off` production-এ।** এটি প্রশ্ন করার যন্ত্র, ওষুধ নয়।

**৩. একসাথে দশটি বদল।** ভালো হলে কোনটির জন্য জানবেন না, খারাপ হলেও না।

## পাঁচ লাইনে সারাংশ

1. সাতটি সেটিং ঠিক করুন, বাকিগুলো থাক।
2. `work_mem` গুণ হয়, সাবধানে।
3. SSD-তে `random_page_cost = 1.1`।
4. আগে বাধা খুঁজুন, একটি বদলান, মাপুন।
5. হাজার গুণ আসে query আর index থেকে।

## নিজেকে যাচাই করুন

**১. `shared_buffers` ৭৫% দিলে আরও ভালো নয় কেন?**

::: details উত্তর
Linux নিজেও file-এর page memory-তে রাখে, তাই একই page দুবার জমে, আর sort, connection, VACUUM-এর জায়গা থাকে না। ২৫% ভালো শুরু, বিশেষ কাজে ৪০% পর্যন্ত, মেপে।
:::

**২. Container-এ চালালে কী বাড়তি?**

::: details উত্তর
`--shm-size` বাড়ান, parallel query-র জন্য (ডিফল্ট ৬৪ MB, কম পড়লে `could not resize shared memory segment`)। আর container-এর memory সীমা ধরে হিসাব করুন, পুরো যন্ত্রের নয়।
:::

## হাতে-কলমে

একটি function লিখুন `settings(ram_gb, connections)`, যা ওপরের টেবিলের মান দেয়, আর `work_mem` এমন রাখে যেন সবাই একসাথে দুটি ধাপ করলেও RAM-এর এক-চতুর্থাংশের বেশি না লাগে।

::: details সমাধান
```python
def settings(ram_gb, connections):
    ram = ram_gb * 1024
    work = max(4, min(256, ram // 4 // (connections * 2)))
    return {
        "shared_buffers": f"{ram // 4}MB",
        "effective_cache_size": f"{ram * 3 // 4}MB",
        "maintenance_work_mem": f"{min(2048, ram // 16)}MB",
        "work_mem": f"{work}MB",
        "random_page_cost": "1.1",
        "max_wal_size": "8GB",
        "max_connections": str(connections),
    }

for name, value in settings(16, 100).items():
    print(f"ALTER SYSTEM SET {name} = '{value}';")
print("with 500 connections:", settings(16, 500)["work_mem"])
```

```text [আউটপুট]
ALTER SYSTEM SET shared_buffers = '4096MB';
ALTER SYSTEM SET effective_cache_size = '12288MB';
ALTER SYSTEM SET maintenance_work_mem = '1024MB';
ALTER SYSTEM SET work_mem = '20MB';
ALTER SYSTEM SET random_page_cost = '1.1';
ALTER SYSTEM SET max_wal_size = '8GB';
ALTER SYSTEM SET max_connections = '100';
with 500 connections: 4MB
```

Connection বাড়ালে প্রত্যেকের ভাগ কমে। Pool ছোট রাখার আরেকটি কারণ।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `effective_cache_size` কি memory নেয়?
- `work_mem = 64MB` মানে ১০০ জনে সর্বোচ্চ কত?
- কোন সেটিং বদলাতে restart লাগে, কীভাবে জানবেন?
