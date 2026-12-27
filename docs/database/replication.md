# ৪৭. Replication: একই খাতার কপি

> **এই অধ্যায় শেষে পারবেন:** একটি জ্যান্ত replica বানাতে, পিছিয়ে থাকা (lag) মাপতে, আর "এইমাত্র রাখলাম, দেখাচ্ছে না" সমস্যাটি সারাতে।
>
> **আগে জানা দরকার:** [WAL](./wal), [Backup](./backup)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

রিনার বড় খাতা একটাই, সবাই সেটিই দেখতে চান। তিনি রাফিকে বসালেন: "আমি যা টুকে রাখি, শুনে তুমিও তোমার খাতায় লেখো।" এখন যাঁরা শুধু **দেখতে** চান, রাফির কাছে যান।

রাফি এক মুহূর্ত পিছিয়ে। মিতু রিনার কাছে অর্ডার দিয়েই রাফিকে জিজ্ঞেস করলেন, "আমার অর্ডার?" রাফি: "এমন কিছু তো নেই!"

## সহজ করে ভাবুন

**১. Primary-তে লেখা** → **২. WAL** → **৩. replica-য় পাঠানো** → **৪. replica-র disk-এ** → **৫. replica-র page-এ (replay), এখন দেখা যায়**

| | `COMMIT` ফেরে কখন | হারানোর ভয় | গতি |
| --- | --- | --- | --- |
| **Async** (ডিফল্ট) | ২-এর পরে | primary হঠাৎ মরলে শেষ মুহূর্তেরটুকু | দ্রুত |
| **Sync** (`on`) | ৪-এর পরে | না | এক যাওয়া-আসা বেশি |
| **`remote_apply`** | ৫-এর পরে | না, আর replica-তে পড়াও টাটকা | সবচেয়ে ধীর |

## কোডে দেখি

### ১. Replica বানানো

```bash
docker network create shopnet > /dev/null
docker network connect shopnet db
docker exec db bash -c "echo 'host replication copier all scram-sha-256' >> \$PGDATA/pg_hba.conf"
docker exec db psql -qU postgres -c "CREATE ROLE copier REPLICATION LOGIN PASSWORD 'copy-secret'" -c "SELECT pg_reload_conf()" > /dev/null
docker run -d --name replica --network shopnet -u postgres postgres:19 bash -c "
  pg_basebackup -d 'host=db user=copier password=copy-secret' -D /tmp/data -R -C -S replica_one -c fast &&
  postgres -D /tmp/data" > /dev/null
until docker exec replica pg_isready -q; do sleep 0.5; done
docker exec replica psql -U postgres play -c "SELECT pg_is_in_recovery() AS i_am_a_replica, (SELECT count(*) FROM orders) AS orders"
```

```text [আউটপুট]
 i_am_a_replica | orders
----------------+--------
 t              |     10
(1 row)
```

এক কমান্ডেই: `pg_basebackup` কপি নিল, `-R` লিখে দিল কার কাছ থেকে শুনতে হবে, আর `-C -S` একটি **slot** বানাল। Slot মানে primary মনে রাখে "রাফি কোন পর্যন্ত শুনেছে", তার আগের WAL ফেলে না।

### ২. লেখা যায়, দেখা যায়

```bash
docker exec db psql -qU postgres play -c "INSERT INTO guests (name, area, joined) VALUES ('Rafi', 'Uttara', '2026-04-01')"
sleep 0.5
docker exec replica psql -U postgres play -c "SELECT name, area FROM guests WHERE name = 'Rafi'" -c "DELETE FROM guests"
```

```text [আউটপুট]
 name |  area
------+--------
 Rafi | Uttara
(1 row)

ERROR:  cannot execute DELETE in a read-only transaction
```

Replica শুধু পড়ে। ভুল `DELETE` এখানে দিলে আটকায়, কিন্তু primary-তে দিলে দুই জায়গা থেকেই যায়।

### ৩. কতটা পিছিয়ে?

```bash
docker exec db psql -U postgres -c "SELECT application_name, state, sync_state, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS bytes_behind FROM pg_stat_replication" -c "SELECT slot_name, active, wal_status FROM pg_replication_slots"
```

```text [নমুনা আউটপুট]
 application_name |   state   | sync_state | bytes_behind
------------------+-----------+------------+--------------
 walreceiver      | streaming | async      |            0
(1 row)

  slot_name  | active | wal_status
-------------+--------+------------
 replica_one | t      | reserved
(1 row)
```

`bytes_behind` শূন্য মানে তাল মিলিয়ে চলছে। এই সংখ্যাটি একটানা বাড়তে থাকলে ফোন বাজা উচিত।

### ৪. "আমার অর্ডার কই?"

রাফিকে ইচ্ছা করে ৩ সেকেন্ড পিছিয়ে দিই, যেন সমস্যাটি চোখে পড়ে:

```bash
docker exec replica psql -qU postgres -c "ALTER SYSTEM SET recovery_min_apply_delay = '3s'" -c "SELECT pg_reload_conf()" > /dev/null
sleep 1
bookmark=$(docker exec db psql -U postgres play -qXAt -c "INSERT INTO orders (guest_id, day) VALUES (1, '2026-05-01')" -c "SELECT pg_current_wal_insert_lsn()")
docker exec replica psql -U postgres play -c "SELECT count(*) AS too_early FROM orders WHERE day = '2026-05-01'"
docker exec replica psql -U postgres play -c "WAIT FOR LSN '$bookmark' WITH (TIMEOUT '10s')" -c "SELECT count(*) AS after_waiting FROM orders WHERE day = '2026-05-01'"
```

```text [আউটপুট]
 too_early
-----------
         0
(1 row)

 status
---------
 success
(1 row)

 after_waiting
---------------
             1
(1 row)
```

`WAIT FOR LSN` PostgreSQL 19-এর নতুন কমান্ড। লেখার পর app খাতার **পাতা নম্বর** (LSN) মনে রাখে, আর replica-কে বলে "এই পাতা পর্যন্ত পৌঁছাও, তারপর দেখাও"। আগের version-এ তিনটি পথ, এখনো চলে:

- নিজের লেখা জিনিস নিজে দেখলে কয়েক সেকেন্ড **primary** থেকে।
- টাকা, গুদাম, login: সবসময় primary।
- বাকি সব (মেনু, রিপোর্ট, খোঁজা): replica।

### ৫. Sync, আর তার ফাঁদ

```bash
docker exec replica psql -qU postgres -c "ALTER SYSTEM RESET recovery_min_apply_delay" -c "SELECT pg_reload_conf()" > /dev/null
docker exec db psql -qU postgres -c "ALTER SYSTEM SET synchronous_standby_names = '*'" -c "SELECT pg_reload_conf()" > /dev/null
sleep 1
docker exec db psql -U postgres -c "SELECT sync_state FROM pg_stat_replication"
docker stop replica > /dev/null
```

```text [আউটপুট]
 sync_state
------------
 sync
(1 row)
```

রাফি এখন অসুস্থ। রিনা একটি অর্ডার লিখতে চান:

```sql [জানালা ২: অপেক্ষা]
INSERT INTO orders (guest_id, day) VALUES (2, '2026-05-02');
```

আটকে গেল! "রাফি না শোনা পর্যন্ত হয়েছে বলব না।" নিরাপত্তার নিয়মই দোকান থামাল। সেটিংটি তুলে নিলে ছাড়ে:

```bash
docker exec db psql -qU postgres -c "ALTER SYSTEM RESET synchronous_standby_names" -c "SELECT pg_reload_conf()" > /dev/null
```

```text [জানালা ২-এর আউটপুট]
INSERT 0 1
```

তাই sync চাইলে অন্তত **দুটি** replica, আর নিয়ম "যেকোনো একজন শুনলেই হবে": `ANY 1 (a, b)`।

## বলুন তো, replica সাহায্য করবে?

(ক) পড়া বেশি, CPU ১০০%। (খ) **লেখা** বেশি, disk হাঁপাচ্ছে। (গ) একটি query ৪০ সেকেন্ড নেয়।

::: details উত্তর দেখুন
**ক: হ্যাঁ**, পড়া ভাগ হয়।
**খ: না।** প্রতিটি replica-কেও **সব** লেখা লিখতে হয়। এখানে [partition](./partitioning), শেষে [shard](./sharding)।
**গ: না।** সেখানেও ৪০ সেকেন্ডই লাগবে। [Index](./index-design) দেখুন।
:::

## সাধারণ ভুল

**১. বন্ধ replica-র slot ফেলে রাখা।** Primary তার জন্য WAL জমাতেই থাকে, disk ভরে **primary-ও** থামে। `max_slot_wal_keep_size` দিন, আর পুরোনো slot মুছুন।

**২. Replica-তে লম্বা রিপোর্ট বাতিল।** `canceling statement due to conflict with recovery`: primary যে মৃত রূপ মুছেছে, রিপোর্টের তা লাগত। `max_standby_streaming_delay` বাড়ান, বা রিপোর্টের আলাদা replica।

**৩. সব `SELECT` চোখ বুজে replica-তে।** `SELECT ... FOR UPDATE`, বা "আগে দেখি আছে কি না" ধরনের পড়া primary-তে।

## পাঁচ লাইনে সারাংশ

1. Replica WAL শুনে একই খাতা লেখে।
2. পড়া ভাগ হয়, লেখা নয়।
3. Async-এ একটু পিছিয়ে, sync-এ আটকে যাওয়ার ঝুঁকি।
4. নিজের লেখা দেখতে primary, বা `WAIT FOR LSN`।
5. Lag আর slot-এ সবসময় নজর।

## নিজেকে যাচাই করুন

**১. Replica কেন backup নয়, আবার বলুন।**

::: details উত্তর
ভুল `DELETE`, নষ্ট migration, চোরের কাজ: সব সেখানেও হুবহু যায়। Replica বাঁচায় **যন্ত্র** মরা থেকে, backup বাঁচায় **ভুল** থেকে।
:::

**২. Replica-তে আলাদা index দেওয়া যায়, শুধু রিপোর্টের জন্য?**

::: details উত্তর
না, physical replica file ধরে হুবহু কপি। আলাদা index বা আলাদা version চাইলে [logical replication](./upgrades)।
:::

## হাতে-কলমে

একটি `Router` লিখুন: পড়া যায় replica-য়, লেখা primary-তে, আর একজন কিছু লেখার পর ৫ সেকেন্ড তাঁর পড়াও primary থেকে। ঘড়ি বাইরে থেকে দিন, যেন test করা যায়।

::: details সমাধান
```python
class Router:
    def __init__(self, clock, sticky=5):
        self.clock, self.sticky, self.wrote = clock, sticky, {}

    def for_write(self, guest):
        self.wrote[guest] = self.clock()
        return "primary"

    def for_read(self, guest):
        fresh = self.clock() - self.wrote.get(guest, float("-inf")) < self.sticky
        return "primary" if fresh else "replica"

now = 100
router = Router(lambda: now)
print(router.for_read("Mitu"), router.for_write("Mitu"), router.for_read("Mitu"), router.for_read("Karim"))
now = 106
print(router.for_read("Mitu"))
```

```text [আউটপুট]
replica primary primary replica
replica
```

`wrote` এক server-এর memory-তে। Server কয়েকটি হলে সময়টি cookie বা session-এ রাখুন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- "এমন কিছু তো নেই!" সমস্যার তিন সমাধান?
- Sync replica একটি থাকলে কী বিপদ?
- ফেলে রাখা slot কীভাবে primary-কে মারে?
