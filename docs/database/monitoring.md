# ৫১. Monitoring: database-এর নাড়ি

> **এই অধ্যায় শেষে পারবেন:** দশটি query দিয়ে একটি database-এর স্বাস্থ্য দেখতে, কোন সংখ্যায় ফোন বাজবে ঠিক করতে, আর গত রাতের ধীরতার সূত্র খুঁজতে।
>
> **আগে জানা দরকার:** [ধীর query](./slow-queries), [VACUUM](./vacuum)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

মামার গাড়ির dashboard-এ একটি মাত্র আলো: "Engine নষ্ট"। জ্বলল যখন, গাড়ি তখন রাস্তার মাঝে থেমে গেছে।

নতুন গাড়িতে তেলের কাঁটা, তাপের কাঁটা। গরম **হতে শুরু করলেই** মামা থামেন, পানি দেন। গাড়ি কখনো থামে না।

## সহজ করে ভাবুন: চার কাঁটা, এক দেয়াল

| কাঁটা | প্রশ্ন | কোথায় |
| --- | --- | --- |
| **ধীরতা** | query কত সময় নেয় | `pg_stat_statements` |
| **ভিড়** | কতজন কাজে, কতজন দাঁড়িয়ে | `pg_stat_activity` |
| **ভুল** | rollback, deadlock, বাতিল | `pg_stat_database`, log |
| **ভরে যাওয়া** | disk, connection, CPU | server + নিচের query |

আর দেয়াল: যা ধীরে ধীরে এগোয়, তারপর এক দিন **থামায়**: disk, transaction নম্বর, ফেলে রাখা slot।

## কোডে দেখি

### ১. এই মুহূর্তে কে কী করছে

একটি জানালায় ভুলে যাওয়া transaction বানাই:

```sql [জানালা ২]
BEGIN;
UPDATE guests SET name = 'x' WHERE id = 1;
```

```sql [জানালা ৩: অপেক্ষা]
UPDATE guests SET name = 'y' WHERE id = 1;
```

```sql [জানালা ১]
SELECT state, wait_event_type AS waits_for, count(*), max(now() - xact_start) > interval '0' AS in_transaction, left(max(query), 42) AS example
FROM pg_stat_activity WHERE backend_type = 'client backend' AND pid <> pg_backend_pid()
GROUP BY 1, 2 ORDER BY 1;
```

```text [আউটপুট]
        state        | waits_for | count | in_transaction |                  example
---------------------+-----------+-------+----------------+--------------------------------------------
 active              | Lock      |     1 | t              | UPDATE guests SET name = 'y' WHERE id = 1;
 idle in transaction | Client    |     1 | t              | UPDATE guests SET name = 'x' WHERE id = 1;
(2 rows)
```

`idle` অনেক থাকা স্বাভাবিক (pool)। **`idle in transaction`** সন্দেহজনক। `waits_for`-এ `Lock` মানে কারও জন্য দাঁড়িয়ে, `IO` মানে disk।

```sql [জানালা ২]
ROLLBACK;
```

### ২. সারাদিনের হিসাব

```sql
SELECT pg_stat_force_next_flush();
SELECT xact_commit > 0 AS commits, xact_rollback AS rollbacks, deadlocks, temp_files,
       round(100.0 * blks_hit / nullif(blks_hit + blks_read, 0), 1) AS cache_hit_percent
FROM pg_stat_database WHERE datname = current_database();
```

```text [নমুনা আউটপুট]
 pg_stat_force_next_flush
--------------------------

(1 row)

 commits | rollbacks | deadlocks | temp_files | cache_hit_percent
---------+-----------+-----------+------------+-------------------
 t       |         1 |         0 |          1 |             100.0
(1 row)
```

এই সংখ্যাগুলো **জমতে থাকে**, শুরু থেকে। একা অর্থহীন, দুই সময়ের **তফাত** দেখুন। Monitoring tool ঠিক সেটিই করে, প্রতি মিনিটে।

`cache_hit_percent` হঠাৎ ৯৯ থেকে ৯০-এ নামলে খবর। কিন্তু ৯৯% মানেই ভালো নয়, একটি বাজে query memory থেকেই কোটি page পড়তে পারে।

### ৩. টেবিল আর index

```sql
SELECT count(*) FROM orders WHERE guest_id = 5;
SELECT count(*) FROM orders WHERE guest_id = 6;
CREATE INDEX nobody_uses_me ON orders (total);
SELECT pg_stat_force_next_flush();
SELECT relname, seq_scan, seq_tup_read, coalesce(idx_scan, 0) AS idx_scan, pg_size_pretty(pg_total_relation_size(relid)) AS size
FROM pg_stat_user_tables ORDER BY seq_tup_read DESC;
SELECT indexrelname AS never_used, pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes JOIN pg_index USING (indexrelid)
WHERE idx_scan = 0 AND NOT indisunique;
```

```text [নমুনা আউটপুট]
 count
-------
   711
(1 row)

 count
-------
   683
(1 row)

CREATE INDEX
 pg_stat_force_next_flush
--------------------------

(1 row)

 relname | seq_scan | seq_tup_read | idx_scan |  size
---------+----------+--------------+----------+---------
 orders  |        9 |      3000000 |        0 | 79 MB
 guests  |        1 |            0 |        2 | 9856 kB
(2 rows)

   never_used   |  size
----------------+---------
 nobody_uses_me | 7096 kB
(1 row)
```

প্রথমটি বলে কোথায় index **নেই** (বড় টেবিল, অনেক `seq_scan`)। দ্বিতীয়টি বলে কোনটি **অকারণ**। মোছার আগে replica-তেও দেখুন, হিসাব প্রতি server-এ আলাদা। আর মাসের শেষের রিপোর্ট হয়তো মাসে একবারই লাগায়।

### ৪. দেয়াল

```sql
SELECT 'connections' AS wall, count(*)::numeric AS now, current_setting('max_connections')::numeric AS at_most FROM pg_stat_activity
UNION ALL
SELECT 'transaction age', max(age(datfrozenxid)), 2000000000 FROM pg_database
UNION ALL
SELECT 'WAL kept for slots (MB)', coalesce(max(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) / 1048576, 0)::int, 10000 FROM pg_replication_slots
UNION ALL
SELECT 'database size (MB)', pg_database_size(current_database()) / 1048576, 100000;
```

```text [নমুনা আউটপুট]
          wall           | now |  at_most
-------------------------+-----+------------
 connections             |  10 |        100
 transaction age         |  69 | 2000000000
 WAL kept for slots (MB) |   0 |      10000
 database size (MB)      |  95 |     100000
(4 rows)
```

(শেষ দুটির সীমা আপনার disk অনুযায়ী বসান।) Disk-এ শুধু "কত ভরা" নয়, "**এই গতিতে কত দিন**"।

### ৫. Log-কে কথা বলানো

```sql
ALTER SYSTEM SET log_min_duration_statement = '100ms';
ALTER SYSTEM SET log_temp_files = 0;
ALTER SYSTEM SET log_autovacuum_min_duration = '1s';
ALTER SYSTEM SET session_preload_libraries = 'auto_explain';
ALTER SYSTEM SET auto_explain.log_min_duration = '100ms';
SELECT pg_reload_conf();
SHOW log_lock_waits;
```

```text [আউটপুট]
ALTER SYSTEM
ALTER SYSTEM
ALTER SYSTEM
ALTER SYSTEM
ALTER SYSTEM
 pg_reload_conf
----------------
 t
(1 row)

 log_lock_waits
----------------
 on
(1 row)
```

```bash
sleep 1
docker exec db psql -U postgres play -c "SELECT pg_sleep(0.2)" > /dev/null
sleep 0.5
docker logs --since 3s db 2>&1 | grep -A3 "duration:" | cut -c1-90
```

```text [নমুনা আউটপুট]
2026-12-27 07:43:37.386 UTC [133] LOG:  duration: 200.234 ms  plan:
	Query Text: SELECT pg_sleep(0.2)
	Result  (cost=0.00..0.01 rows=1 width=4)
2026-12-27 07:43:37.386 UTC [133] LOG:  duration: 200.662 ms  statement: SELECT pg_sleep(0
```

`auto_explain` ধীর query-র সঙ্গে তার **plan**-ও লিখে রাখে। রাত তিনটায় কী হয়েছিল, সকালে পড়তে পারবেন। (`log_lock_waits` PostgreSQL 19 থেকে শুরুতেই চালু।)

## কোন সংখ্যায় ফোন, কোনটিতে শুধু চিঠি

| সংখ্যা | দিনে দেখুন | এখনই ফোন |
| --- | --- | --- |
| Disk | ৭০% | ৮৫%, বা ৩ দিনে ভরবে |
| Connection | সীমার ৭০% | ৯০% |
| সবচেয়ে লম্বা transaction | ১০ মিনিট | ১ ঘণ্টা |
| Replica পিছিয়ে | ১০ সেকেন্ড | ৫ মিনিট |
| `age(datfrozenxid)` | ৫০ কোটি | ১০০ কোটি |
| শেষ সফল **ফেরানো** backup | ৭ দিন | ৩০ দিন |
| অতিথির চোখে ধীরতা (p95) | দ্বিগুণ | লক্ষ্যের বাইরে ১০ মিনিট |

হাতে query চালিয়ে নয়, `postgres_exporter` + Prometheus + Grafana, বা managed database-এর নিজের dashboard। Monitoring-এর user-কে superuser নয়, `pg_monitor` role দিন।

## বলুন তো, কোন কাঁটা?

"প্রতিদিন দুপুর ২টায় পাঁচ মিনিট সব ধীর।" কোথায় দেখবেন, কোন ক্রমে?

::: details উত্তর দেখুন
(১) ২টায় চলে এমন কাজ: cron, রিপোর্ট, backup। (২) ওই সময়ের `wait_event`: `Lock`, `IO`, না CPU? (৩) `pg_stat_statements`-এ ২টার আগে-পরের তফাত। (৪) log-এ checkpoint আর autovacuum। নিয়মিত সময় মানে প্রায় সবসময় **ঘড়ি ধরে চলা** কোনো কাজ।
:::

## সাধারণ ভুল

**১. সব কিছুতে alarm।** দিনে ৫০টি বাজলে কেউ দেখে না, আসলটিও না। ফোন শুধু তখন, যখন **মানুষকে এখনই কিছু করতে হবে**।

**২. গড় দেখা।** গড় ২০ ms, অথচ একশোজনে একজন ৫ সেকেন্ড দাঁড়ান। p95, p99 দেখুন।

**৩. Database পড়লে monitoring-ও পড়ে।** একই server-এ রাখবেন না।

## পাঁচ লাইনে সারাংশ

1. চার কাঁটা: ধীরতা, ভিড়, ভুল, ভরে যাওয়া।
2. দেয়াল আগে থেকে দেখুন: disk, transaction নম্বর, slot।
3. জমা সংখ্যার তফাত দেখুন, মান নয়।
4. `auto_explain` আর log চালু রাখুন, দুর্ঘটনার আগে।
5. ফোন কম, কিন্তু প্রতিটি আসল।

## নিজেকে যাচাই করুন

**১. CPU ৩০%, disk শান্ত, তবু সব ধীর। কী হতে পারে?**

::: details উত্তর
সবাই **দাঁড়িয়ে**: lock, বা pool-এর লাইনে (app-এর দিকে)। `pg_stat_activity`-র `wait_event_type` আর app-এর pool-এর অপেক্ষার সময় দেখুন।
:::

**২. Materialized view পুরোনো হয়ে আছে, কেউ টের পায়নি। কীভাবে ধরবেন?**

::: details উত্তর
শেষ refresh-এর সময় একটি টেবিলে লিখুন (refresh সফল হলে একই script-এ), আর "শেষ সফল refresh ২ ঘণ্টার পুরোনো" হলে alarm। যে কাজ **না হলে** সমস্যা, তার জন্য error নয়, **নীরবতা** ধরতে হয়।
:::

## হাতে-কলমে

একটি Python script লিখুন, যা কয়েকটি নিয়ম (নাম, query, সীমা) চালায়, আর সীমা ছাড়ালে "PAGE" লেখে। একটি ২ সেকেন্ডের পুরোনো transaction দিয়ে দেখান।

::: details সমাধান
```python
import time
import psycopg

URL = "postgresql://postgres:secret@localhost/play"
RULES = [
    ("connections %", "SELECT 100 * count(*) / current_setting('max_connections')::int FROM pg_stat_activity", 90),
    ("oldest transaction s", "SELECT coalesce(max(extract(epoch FROM now() - xact_start)), 0)::int FROM pg_stat_activity WHERE backend_type = 'client backend' AND pid <> pg_backend_pid()", 1),
    ("people waiting for a lock", "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock'", 5),
]

def look():
    with psycopg.connect(URL, autocommit=True, options="-c statement_timeout=2s") as db:
        for name, query, limit in RULES:
            value = db.execute(query).fetchone()[0]
            print("PAGE" if value > limit else "ok  ", name)

forgotten = psycopg.connect(URL)
forgotten.execute("SELECT 1")
time.sleep(2.2)
look()
forgotten.close()
print("-- after closing it")
look()
```

```text [আউটপুট]
ok   connections %
PAGE oldest transaction s
ok   people waiting for a lock
-- after closing it
ok   connections %
ok   oldest transaction s
ok   people waiting for a lock
```

`statement_timeout` দেওয়া, যেন অসুস্থ database-এ পরীক্ষকও আটকে না যায়। আর script নিজে না চললে কে জানাবে, সেটিও ভাবুন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চার কাঁটা আর তিন দেয়াল?
- `idle` আর `idle in transaction`-এর তফাত?
- কোন কাজের জন্য "নীরবতা" ধরতে হয়?
