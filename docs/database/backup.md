# ৪৬. Backup, আর সময়ে ফেরা

> **এই অধ্যায় শেষে পারবেন:** `pg_dump` দিয়ে backup নিতে ও **ফেরাতে**, আর "ভুল `DELETE`-এর ঠিক এক সেকেন্ড আগে" ফিরে যেতে।
>
> **আগে জানা দরকার:** [WAL](./wal)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

মিতু প্রতি রাতে খাতার ছবি তুলে রাখেন। দুই বছর। একদিন খাতা হারাল। ছবির folder খুললেন: সব **কালো**। দুই বছর ধরে lens-এর ঢাকনা লাগানো ছিল।

ছবি তোলা হচ্ছিল। কেউ কোনোদিন **খুলে দেখেনি**।

## সহজ করে ভাবুন

দুটি প্রশ্ন আগে, টাকার হিসাবে:

- **RPO**: কতটুকু তথ্য হারানো সহ্য হয়? এক দিন? এক মিনিট?
- **RTO**: ফিরতে কতক্ষণ লাগলে চলে?

| পদ্ধতি | কী | হারায় | ফিরতে |
| --- | --- | --- | --- |
| `pg_dump` | SQL দিয়ে লেখা কপি | শেষ কপির পর সব | বড় হলে ঘণ্টা (index আবার বানায়) |
| `pg_basebackup` + WAL জমা | file-এর কপি + খাতা | কয়েক সেকেন্ড | কপি করার সময় + খাতা চালানো |

[Replica](./replication) **backup নয়**। ভুল `DELETE` সেখানেও এক সেকেন্ডে পৌঁছে যায়।

## কোডে দেখি

### ১. pg_dump: নিন, আর ফেরান

```bash
docker exec db pg_dump -U postgres -Fc -f /tmp/shop.dump play
docker exec db bash -c "pg_restore --list /tmp/shop.dump | grep 'TABLE DATA'"
docker exec db createdb -U postgres restored
docker exec db pg_restore -U postgres -d restored --exit-on-error /tmp/shop.dump
docker exec db psql -U postgres restored -c "SELECT count(*) AS orders, max(day) AS newest FROM orders"
```

```text [নমুনা আউটপুট]
3493; 0 19193 TABLE DATA public guests postgres
3495; 0 19204 TABLE DATA public items postgres
3498; 0 19235 TABLE DATA public order_lines postgres
3497; 0 19219 TABLE DATA public orders postgres
 orders |   newest
--------+------------
     10 | 2026-04-04
(1 row)
```

`-Fc` চাপানো file, যেখান থেকে একটি টেবিলও আলাদা ফেরানো যায় (`-t orders`)। বড় হলে `-Fd -j 4` চারজন মিলে। Role আর password এতে **নেই**, সেগুলো `pg_dumpall --globals-only`।

`pg_dump` চলার সময় দোকান খোলা থাকে, আর কপিটি শুরুর মুহূর্তের একটি snapshot।

### ২. সময়ে ফেরা (PITR)

ধাপ তিনটি: WAL জমানো চালু, একটি মূল কপি, তারপর দুর্ঘটনা।

```bash
docker exec -u postgres db mkdir -p /tmp/wal
docker exec db psql -qU postgres -c "ALTER SYSTEM SET archive_mode = on" -c "ALTER SYSTEM SET archive_command = 'test ! -f /tmp/wal/%f && cp %p /tmp/wal/%f'"
docker restart db > /dev/null
until docker exec db pg_isready -q -h localhost; do sleep 0.5; done
docker exec -u postgres db pg_basebackup -D /tmp/base -c fast
docker exec -u postgres db bash -c "pg_verifybackup /tmp/base"
```

```text [আউটপুট]
backup successfully verified
```

(জানালাগুলো আবার খুলতে হবে: `docker exec -it db psql -U postgres play`।) দিন চলছে। দুটি ভালো কাজ, তারপর একটি ভুল:

```bash
docker exec db psql -qU postgres play -c "INSERT INTO guests (name, area, joined) VALUES ('Rafi', 'Uttara', '2026-04-01')"
sleep 1
docker exec db psql -U postgres play -XAtc "SELECT now()" > just_before.txt
sleep 1
docker exec db psql -U postgres play -c "DELETE FROM order_lines"
docker exec db psql -qU postgres -XAtc "SELECT pg_switch_wal()" > /dev/null
sleep 1
```

```text [আউটপুট]
DELETE 16
```

`WHERE` ছিল না। সব লাইন শেষ। এবার **পাশে** একটি নতুন server, মূল কপি থেকে, খাতা চালিয়ে ঠিক আগের মুহূর্ত পর্যন্ত:

```bash
docker exec -u postgres db bash -c "
cp -r /tmp/base /tmp/past
touch /tmp/past/recovery.signal
cat >> /tmp/past/postgresql.auto.conf <<EOF
restore_command = 'cp /tmp/wal/%f %p'
recovery_target_time = '$(cat just_before.txt)'
recovery_target_action = 'promote'
archive_mode = off
EOF
pg_ctl -D /tmp/past -o '-p 5499' -l /tmp/past.log -w start > /dev/null
"
docker exec db bash -c "grep -oE 'recovery stopping before commit|archive recovery complete' /tmp/past.log"
docker exec db psql -U postgres -p 5499 play -c "SELECT (SELECT count(*) FROM order_lines) AS lines, (SELECT max(name) FILTER (WHERE id = 7) FROM guests) AS newest_guest"
```

```text [আউটপুট]
recovery stopping before commit
archive recovery complete
 lines | newest_guest
-------+--------------
    16 | Rafi
(1 row)
```

রাফি আছেন (মূল কপির **পরে** এসেছিলেন), লাইনগুলোও আছে, শুধু `DELETE`-টি ঘটেনি।

এবার হারানো সারিগুলো আসল জায়গায়:

```bash
docker exec db bash -c "pg_dump -U postgres -p 5499 --data-only -t order_lines play | psql -qU postgres play > /dev/null"
docker exec db psql -U postgres play -c "SELECT count(*) AS lines FROM order_lines"
docker exec -u postgres db pg_ctl -D /tmp/past stop -m fast
docker exec db rm -rf /tmp/past /tmp/base /tmp/wal
```

```text [আউটপুট]
 lines
-------
    16
(1 row)

waiting for server to shut down.... done
server stopped
```

(পরীক্ষা শেষে `ALTER SYSTEM RESET archive_mode`, `RESET archive_command` দিয়ে restart করুন, বা container নতুন করে বানান।)

এখানে সব এক container-এ, শুধু শেখার জন্য। আসলে `/tmp/wal` থাকবে **অন্য** যন্ত্রে, অন্য শহরে, আর এমন account-এ যেটি production-এর চাবি দিয়ে মোছা যায় না।

## আসল জীবনে

হাতে লেখা `cp` নয়, তৈরি হাতিয়ার: **pgBackRest**, **WAL-G**, **Barman**। এরা S3-এ পাঠায়, encrypt করে, পুরোনো মোছে, ভাগে ভাগে নেয়। Managed database (RDS, Cloud SQL ইত্যাদি) এগুলো নিজে করে, তবু **ফেরানোর মহড়া** আপনার।

**৩-২-১:** ৩টি কপি, ২ ধরনের জায়গায়, ১টি অন্য শহরে।

## বলুন তো, যথেষ্ট?

"প্রতি রাতে `pg_dump` হয় cron-এ, একই server-এর disk-এ। দুই বছর কোনো সমস্যা হয়নি।"

::: details উত্তর দেখুন
চারটি ফুটো। (১) Disk গেলে দুটিই যায়। (২) দিনের যেকোনো সময় হারালে সারাদিনের অর্ডার শেষ। (৩) `cron` চুপচাপ থেমে গেলে কে জানাবে? (৪) কেউ কোনোদিন ফিরিয়ে দেখেনি। "সমস্যা হয়নি" মানে "এখনো **পরীক্ষা** হয়নি"।
:::

## সাধারণ ভুল

**১. Backup-এর খবর আছে, ফেরানোর নেই।** প্রতি সপ্তাহে নিজে নিজে: শেষ backup খালি server-এ ফেরাও, সারি গোনো, সবচেয়ে নতুন তারিখ দেখো, না মিললে ফোন।

**২. ভুলের পর তাড়াহুড়ায় আসল database-এর **ওপরেই** ফেরানো।** আগে পাশে ফেরান, মেলান, তারপর শুধু যা দরকার।

**৩. `archive_command` ব্যর্থ হচ্ছে, কেউ দেখেনি।** WAL জমতে জমতে disk ভরে database থামে। `pg_stat_archiver`-এর `failed_count`-এ নজর।

## পাঁচ লাইনে সারাংশ

1. আগে RPO আর RTO ঠিক করুন।
2. `pg_dump` ছোট আর সরানোর জন্য, WAL-সহ backup বড় আর সময়ে ফেরার জন্য।
3. Replica backup নয়।
4. যে backup ফেরানো হয়নি, সেটি backup নয়।
5. কপি অন্য জায়গায়, অন্য চাবিতে।

## নিজেকে যাচাই করুন

**১. ৫০০ GB database, RTO ৩০ মিনিট। `pg_dump` চলবে?**

::: details উত্তর
প্রায় নিশ্চয়ই না, সব index আবার বানাতে হয়। File-এর কপি, disk snapshot, বা একটি তৈরি replica-ই পথ। আর এই উত্তর পাবেন শুধু **একবার করে মেপে**।
:::

**২. ভুলটি ঠিক কখন হয়েছে জানা নেই। কী করবেন?**

::: details উত্তর
একটু আগের সময়ে ফিরুন, `recovery_target_action = 'pause'` দিয়ে, দেখুন, তারপর সামনে এগোন। Transaction-এর নম্বর জানলে `recovery_target_xid`। আর বিপজ্জনক কাজের আগে `SELECT pg_create_restore_point('before cleanup')` দিয়ে নাম রেখে দিন।
:::

## হাতে-কলমে

একটি `restore_drill.sh` লিখুন: dump নেয়, নতুন database-এ ফেরায়, দুই জায়গার সারি মেলায়, না মিললে ভুল code দিয়ে শেষ হয়।

::: details সমাধান
```bash
count="SELECT string_agg(format('%s=%s', relname, (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I', relname), false, true, '')))[1]), ' ' ORDER BY relname) FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace"
docker exec db bash -c "pg_dump -U postgres -Fc play > /tmp/drill.dump && dropdb -U postgres --if-exists drill && createdb -U postgres drill && pg_restore -U postgres -d drill /tmp/drill.dump"
real=$(docker exec db psql -U postgres play -XAtc "$count")
copy=$(docker exec db psql -U postgres drill -XAtc "$count")
echo "real: $real"
echo "copy: $copy"
[ "$real" = "$copy" ] && echo "drill passed" || { echo "DRILL FAILED"; exit 1; }
```

```text [আউটপুট]
NOTICE:  database "drill" does not exist, skipping
real: guests=7 items=7 order_lines=16 orders=10
copy: guests=7 items=7 order_lines=16 orders=10
drill passed
```

চালু দোকানে গোনার ফাঁকে নতুন অর্ডার আসবে, তাই সেখানে "প্রায় সমান, আর সবচেয়ে নতুনটি এক ঘণ্টার কম পুরোনো" মেলান।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- মিতুর কালো ছবির শিক্ষা কী?
- RPO আর RTO নিজের কথায়?
- সময়ে ফেরার জন্য কোন দুটি জিনিস লাগে?
