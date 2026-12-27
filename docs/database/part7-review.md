# Part 7 রিভিশন

> Production মানে "চলছে" নয়। মানে "ভাঙলেও জানি কী করব"।
>
> **শুরু:** `play shop`

## এক পাতায় Part 7

| অধ্যায় | এক লাইনে |
| --- | --- |
| [৪৬. Backup](./backup) | কালো ছবি: ফিরিয়ে না দেখলে backup নয় |
| [৪৭. Replication](./replication) | রাফি শুনে শুনে লেখেন, একটু পিছিয়ে |
| [৪৮. Failover](./failover) | আগে আটকাও, পরে তোলো |
| [৪৯. Partitioning](./partitioning) | মাসে মাসে ড্রয়ার |
| [৫০. Sharding](./sharding) | তিন শাখা, তিন খাতা, শেষ অস্ত্র |
| [৫১. Monitoring](./monitoring) | কাঁটা দেখুন, আলো জ্বলার আগে |
| [৫২. Tuning](./tuning) | এক চাবি, এক হাঁড়ি |
| [৫৩. Version বদল](./upgrades) | দুই দোকান একসাথে, তারপর সাইনবোর্ড |

## কোন বিপদে কে বাঁচায়

| বিপদ | Replica | Backup + WAL | Constraint, role |
| --- | --- | --- | --- |
| Server পুড়ল | ✅ | ✅ (দেরিতে) | |
| ভুল `DELETE` | ❌ | ✅ | ক্ষমতা কম থাকলে ঘটতই না |
| Password চুরি, সব মুছল | ❌ | ✅ যদি **আলাদা চাবিতে** | ✅ কিছুটা |
| পুরো শহরে বিদ্যুৎ নেই | ✅ অন্য শহরে হলে | ✅ অন্য শহরে হলে | |
| নীরবে ভুল হিসাব | ❌ | কিছুটা, যদি জানেন কবে থেকে | ✅ |

## মিশ্র প্রশ্ন

**১. নতুন startup, ২০ GB, এক server। টাকা কম। প্রথম তিনটি কাজ?**

::: details উত্তর
(১) Backup + WAL অন্য জায়গায়, ফেরানোর মহড়াসহ। (২) Disk, connection আর backup-এর alarm। (৩) App-এর আলাদা ছোট role। Replica আর failover এর **পরে**। আর পারলে শুরুতে managed database নিন, এই তিনটির দুটি সে করে।
:::

**২. "৯৯.৯৯% চালু" চাই, একজনমাত্র engineer। কী বলবেন?**

::: details উত্তর
৯৯.৯৯% মানে বছরে ৫২ মিনিট। একজন মানুষ ঘুমান। তাই নিজে নিজে failover হয় এমন managed সেবা, বা লক্ষ্যটি সৎভাবে ৯৯.৯% (বছরে প্রায় ৯ ঘণ্টা) করা।
:::

**৩. রাত ৩টা, disk ১০০%, database বন্ধ। কী **করবেন না**, কী করবেন?**

::: details উত্তর
`pg_wal`-এ হাত দেবেন **না**। আগে disk বাড়ান, বা ওই disk-এর অন্য কিছু (পুরোনো log) সরান। চালু হলে কারণ: পড়ে থাকা slot, ব্যর্থ `archive_command`, বা একটি বিশাল temp file। তারপর ৭০%-এর alarm, যেন আর রাত ৩টায় না হয়।
:::

**৪. লেখার চাপ দ্বিগুণ হবে এক বছরে। ক্রমে কী কী দেখবেন?**

::: details উত্তর
অকারণ index মোছা (প্রতিটি লেখার খরচ), ছোট commit জোড়া দেওয়া, HOT update-এর সুযোগ, ভালো disk, বড় server, ভারী log আলাদা database-এ, পুরোনো তথ্য partition করে ফেলা। Shard তার পরে, হয়তো কখনোই নয়।
:::

## ছোট project: দুর্ঘটনার খাতা (runbook)

একটি script লিখুন, যা যেকোনো database-এ চালালে এক পাতার স্বাস্থ্য-রিপোর্ট দেয়: version, আকার, connection, সবচেয়ে পুরোনো transaction, কে কাকে আটকেছে, সবচেয়ে বড় টেবিল, আর শেষ কথা "এখন কী করবেন"।

::: details সমাধান
```python
import psycopg

URL = "postgresql://postgres:secret@localhost/play"

def report(url):
    with psycopg.connect(url, autocommit=True, options="-c statement_timeout=3s") as db:
        one = lambda query: db.execute(query).fetchone()[0]
        advice = []
        print("version     ", one("SHOW server_version").split(".")[0])
        used = one("SELECT 100 * count(*) / current_setting('max_connections')::int FROM pg_stat_activity")
        print("connections ", "fine" if used < 70 else f"{used}% used")
        if used >= 70:
            advice.append("find the app without a pool")
        blocked = db.execute("""
            SELECT waiting.pid, blocker.pid, blocker.state FROM pg_stat_activity waiting
            CROSS JOIN LATERAL unnest(pg_blocking_pids(waiting.pid)) AS by(pid)
            JOIN pg_stat_activity blocker ON blocker.pid = by.pid""").fetchall()
        print("blocked     ", len(blocked))
        advice += [f"a session that is '{state}' blocks others: SELECT pg_terminate_backend(<its pid>)" for _, _, state in blocked]
        biggest = one("SELECT string_agg(relname, ', ') FROM (SELECT relname FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace ORDER BY pg_total_relation_size(oid) DESC, relname LIMIT 2) big")
        print("biggest     ", biggest)
        print("do now      ", advice or "nothing")

report(URL)

import threading, time
holder = psycopg.connect(URL)
holder.execute("UPDATE items SET price = 21 WHERE id = 1")
def late():
    with psycopg.connect(URL) as db:
        db.execute("UPDATE items SET price = 22 WHERE id = 1")
waiting = threading.Thread(target=late)
waiting.start()
time.sleep(0.5)
print("-----")
report(URL)
holder.rollback()
waiting.join()
```

```text [আউটপুট]
version      19
connections  fine
blocked      0
biggest      items, guests
do now       nothing
-----
version      19
connections  fine
blocked      1
biggest      items, guests
do now       ["a session that is 'idle in transaction' blocks others: SELECT pg_terminate_backend(<its pid>)"]
```

এমন একটি script আগে থেকে থাকলে রাত ৩টায় কিছু **মনে করতে** হয় না। নিজের দলের জন্য শেষে ফোন নম্বর আর backup ফেরানোর কমান্ডও লিখে রাখুন।
:::

## সামনে যাওয়ার আগে

- [ ] গত ৩০ দিনে একটি backup ফিরিয়ে দেখেছি
- [ ] আমাদের RPO আর RTO লেখা আছে
- [ ] Primary মরলে কে কী করবে, লেখা আছে
- [ ] Disk আর connection-এর alarm আসে, পরীক্ষা করেছি

PostgreSQL-কে এখন ভালোই চেনেন। এবার দেখি **কখন অন্য কাউকে ডাকবেন**: [Part 8](./redis)।
