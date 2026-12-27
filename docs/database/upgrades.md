# ৫৩. Version বদল ও logical replication

> **এই অধ্যায় শেষে পারবেন:** ছোট আর বড় version-এর তফাত বুঝে বদলাতে, `pg_upgrade` আর logical replication-এর মধ্যে বাছতে, আর প্রায় না থামিয়ে পুরোনো server থেকে নতুনে যেতে।
>
> **আগে জানা দরকার:** [Replication](./replication), [Failover](./failover)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

দোকান নতুন বাড়িতে যাবে। উপায় এক: সাত দিন বন্ধ, সব সরাও, খোলো। উপায় দুই: পুরোনো দোকান চালু থাকুক। নতুন বাড়িতে সব **কপি** করো, পুরোনো খাতায় যা নতুন লেখা হয়, তা-ও রোজ পাঠাও। একদিন সকালে দুটি হুবহু এক। তখন সাইনবোর্ডটি সরাও। বন্ধ? **পাঁচ মিনিট**।

## সহজ করে ভাবুন

- **ছোট বদল** (১৯.১ → ১৯.২): শুধু ভুল সারানো, file একই। নতুন program বসিয়ে restart। তিন মাসে একবার, **দেরি না করে**।
- **বড় বদল** (১৮ → ১৯): ভেতরের file-এর গড়ন বদলায়, পরিকল্পনা লাগে। প্রতিটি বড় version পাঁচ বছর সমর্থন পায়।

| পথ | থামতে হয় | কখন |
| --- | --- | --- |
| `pg_dump` + `pg_restore` | পুরো সময় (ঘণ্টা) | ছোট database |
| **`pg_upgrade --link`** (বা `--swap`) | কয়েক মিনিট | বেশির ভাগের জন্য |
| **Logical replication** | কয়েক সেকেন্ড | থামা চলবে না, বা ফেরার পথ চাই |

**Physical** replica file-এর হুবহু কপি, তাই version এক হতে হয়। **Logical** পাঠায় অর্থ: "এই টেবিলে এই সারি বসেছে।" তাই দুই version, আলাদা index, এমনকি কয়েকটি মাত্র টেবিল, সব চলে।

## কোডে দেখি: ১৮ থেকে ১৯, দোকান খোলা রেখে

### ১. পুরোনো দোকান, চালু

```bash
docker network create shopnet > /dev/null
docker network connect shopnet db
docker run -d --name db18 --network shopnet -e POSTGRES_PASSWORD=secret postgres:18 -c wal_level=logical > /dev/null
until docker exec db18 pg_isready -q -h localhost; do sleep 0.5; done
docker exec db18 createdb -U postgres play
docker exec db18 psql -qU postgres play -c "
CREATE TABLE guests (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL);
CREATE TABLE orders (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, guest_id int NOT NULL REFERENCES guests, taka int NOT NULL);
INSERT INTO guests (name) VALUES ('Mitu'), ('Karim');
INSERT INTO orders (guest_id, taka) SELECT 1 + n % 2, 10 + n % 50 FROM generate_series(1, 5000) n;"
docker exec db18 psql -U postgres play -XAtc "SHOW server_version" | cut -d. -f1
docker exec db psql -U postgres play -XAtc "SHOW server_version" | cut -d. -f1
```

```text [আউটপুট]
18
19
```

### ২. নকশা কপি, তারপর তথ্য আসা শুরু

Logical replication **তথ্য** পাঠায়, নকশা নয়। তাই আগে schema:

```bash
docker exec db18 pg_dump -U postgres --schema-only play | docker exec -i db psql -qU postgres play > /dev/null
docker exec db18 psql -qU postgres play -c "CREATE PUBLICATION moving FOR ALL TABLES"
docker exec db psql -U postgres play -c "CREATE SUBSCRIPTION moving CONNECTION 'host=db18 user=postgres password=secret dbname=play' PUBLICATION moving"
until [ "$(docker exec db psql -U postgres play -XAtc "SELECT bool_and(srsubstate = 'r') FROM pg_subscription_rel")" = t ]; do sleep 0.3; done
docker exec db psql -U postgres play -c "SELECT count(*), sum(taka) FROM orders"
```

```text [আউটপুট]
NOTICE:  created replication slot "moving" on publisher
CREATE SUBSCRIPTION
 count |  sum
-------+--------
  5000 | 172500
(1 row)
```

`srsubstate = 'r'` মানে ready: প্রথম কপি শেষ, এখন শুধু নতুনগুলো আসছে। দেখি:

```bash
docker exec db18 psql -qU postgres play -c "INSERT INTO orders (guest_id, taka) VALUES (1, 777)" -c "UPDATE guests SET name = 'Mitu Apa' WHERE id = 1"
sleep 1
docker exec db psql -U postgres play -c "SELECT max(taka) AS newest FROM orders" -c "SELECT name FROM guests WHERE id = 1"
```

```text [আউটপুট]
 newest
--------
    777
(1 row)

   name
----------
 Mitu Apa
(1 row)
```

`UPDATE` আর `DELETE` পাঠাতে প্রতিটি টেবিলে **primary key** (বা `REPLICA IDENTITY`) চাই, নইলে পুরোনো server-এই error আসে।

### ৩. ফাঁদ: sequence

এখনই নতুন server-এ একটি অর্ডার নিলে?

```bash
docker exec db psql -U postgres play -c "INSERT INTO orders (guest_id, taka) VALUES (2, 1)"
```

```text [আউটপুট]
ERROR:  duplicate key value violates unique constraint "orders_pkey"
DETAIL:  Key (id)=(1) already exists.
```

সারি এসেছে, কিন্তু "পরের নম্বর কত" আসেনি। নতুন server ভাবছে ১ থেকে শুরু। (দুই দিকেই PostgreSQL 19 বা নতুন হলে `CREATE PUBLICATION ... FOR ALL SEQUENCES` আর `ALTER SUBSCRIPTION ... REFRESH SEQUENCES` এটি করে দেয়। ১৮-তে হাতে।)

### ৪. সাইনবোর্ড সরানো

**১. পুরোনোতে লেখা বন্ধ** → **২. শেষটুকু পৌঁছানো পর্যন্ত অপেক্ষা** → **৩. sequence মেলানো** → **৪. গোনা মেলানো** → **৫. app-এর ঠিকানা বদল** → **৬. subscription মোছা**

```bash
docker exec db18 psql -qU postgres -c "ALTER DATABASE play SET default_transaction_read_only = on"
last=$(docker exec db18 psql -U postgres -XAtc "SELECT pg_current_wal_lsn()")
until [ "$(docker exec db18 psql -U postgres -XAtc "SELECT confirmed_flush_lsn >= '$last' FROM pg_replication_slots WHERE slot_name = 'moving'")" = t ]; do sleep 0.2; done
docker exec db psql -U postgres play -qXAt -c "SELECT setval(pg_get_serial_sequence('orders', 'id'), max(id)) FROM orders" -c "SELECT setval(pg_get_serial_sequence('guests', 'id'), max(id)) FROM guests" > /dev/null
for server in db18 db; do docker exec $server psql -U postgres play -XAtc "SELECT count(*), sum(taka), max(id) FROM orders"; done
docker exec db psql -U postgres play -c "ALTER SUBSCRIPTION moving DISABLE" -c "DROP SUBSCRIPTION moving"
docker exec db psql -U postgres play -c "ANALYZE" -c "INSERT INTO orders (guest_id, taka) VALUES (2, 1) RETURNING id"
```

```text [আউটপুট]
5001|173277|5001
5001|173277|5001
ALTER SUBSCRIPTION
NOTICE:  dropped replication slot "moving" on publisher
DROP SUBSCRIPTION
ANALYZE
  id
------
 5002
(1 row)

INSERT 0 1
```

দুই দিকে গোনা, যোগফল, শেষ id, তিনটিই এক। নতুন অর্ডার নিল ৫০০২, কোনো ঠোকাঠুকি নেই। দোকান বন্ধ ছিল শুধু প্রথম থেকে পঞ্চম ধাপ, এখানে এক সেকেন্ডের মতো।

ভয় থাকলে উল্টো দিকেও একটি subscription (নতুন → পুরোনো) চালু রাখুন কদিন। সমস্যা হলে ফেরার পথ।

## সহজ পথ: pg_upgrade

একটু থামা চললে এটিই নিন:

```bash [চালাবেন না]
pg_upgrade --old-datadir /data/18 --new-datadir /data/19 \
  --old-bindir /usr/lib/postgresql/18/bin --new-bindir /usr/lib/postgresql/19/bin --link --check
```

`--check` শুধু পরীক্ষা, কিছু বদলায় না। তারপর সেটি ছাড়া আবার। `--link` তথ্য কপি না করে জোড়া দেয়, তাই ১ TB-ও কয়েক মিনিট। দাম: নতুনটি একবার চালু হলে পুরোনোটিতে আর **ফেরা যায় না**, backup ছাড়া। PostgreSQL 18 থেকে planner-এর পরিসংখ্যানও সঙ্গে আসে, তবু শেষে `vacuumdb --all --analyze-in-stages --missing-stats-only`।

Managed database-এ "blue/green deployment" নামে যে বোতামটি থাকে, ভেতরে প্রায় এই অধ্যায়ের কাজটিই।

## বদলের আগের তালিকা

- [ ] Release notes-এর **Migration** অংশ পড়েছি, মাঝের প্রতিটি version-এর
- [ ] Extension-গুলোর নতুন version আছে
- [ ] Staging-এ আসল তথ্যের কপি দিয়ে মহড়া, ঘড়ি ধরে
- [ ] প্রধান ২০টি query-র plan আগে-পরে মেলানো
- [ ] Backup, আর সেটি ফেরানো পরীক্ষিত

## বলুন তো, কোন পথ?

(ক) ২ GB, রাতে এক ঘণ্টা বন্ধ চলে। (খ) ৮০০ GB, দশ মিনিট চলে। (গ) ৮০০ GB, payment, ১০ সেকেন্ডের বেশি নয়।

::: details উত্তর দেখুন
**ক:** `pg_dump`, সবচেয়ে সোজা। **খ:** `pg_upgrade --link`। **গ:** logical replication, মহড়াসহ।
:::

## সাধারণ ভুল

**১. বদলের সময় `ALTER TABLE`।** নকশার বদল logical replication পাঠায় না। দুই দিক আলাদা হলে থেমে যায়। ওই কদিন migration বন্ধ।

**২. পুরোনো major-এ পড়ে থাকা।** সমর্থন শেষ মানে নিরাপত্তার ভুলও আর সারবে না।

**৩. Subscription ফেলে রাখা।** পুরোনোতে slot থেকে যায়, WAL জমে, disk ভরে।

## পাঁচ লাইনে সারাংশ

1. ছোট বদল দ্রুত আর নিয়মিত।
2. বড় বদলে সাধারণত `pg_upgrade --link`।
3. প্রায় না থামতে logical replication।
4. Sequence আর নকশা আলাদা করে মেলান।
5. মহড়া, গোনা, আর ফেরার পথ।

## নিজেকে যাচাই করুন

**১. Logical replication-এর আরও তিনটি ব্যবহার?**

::: details উত্তর
কয়েকটি টেবিল analytics-এ পাঠানো। বড় টেবিলের নকশা বদলে নতুন জায়গায় সরানো। এক service ভেঙে আলাদা database করা। আর Debezium-এর মতো tool একই পথে বদলগুলো event হিসেবে বিলি করে।
:::

**২. নতুন server-এ কেউ ভুলে একটি সারি লিখল, তারপর পুরোনো থেকে একই id এল?**

::: details উত্তর
Primary key-র ঠোকাঠুকি, subscription থেমে বারবার চেষ্টা করে, log-এ error। ভুল সারিটি মুছলে আবার চলে। তাই বদলের আগে পর্যন্ত নতুনটিতে app-কে শুধু পড়ার ক্ষমতা দিন।
:::

## হাতে-কলমে

"গোনা মিলল" যথেষ্ট নয়, মাঝের একটি সারি আলাদা হতে পারে। দুই server-এর `orders`-এর প্রতি ১০০০ id-র একটি করে ছাপ (hash) বানিয়ে মেলান। তারপর নতুনটিতে একটি সারি নষ্ট করে দেখান কোন ভাগে।

::: details সমাধান
```bash
print="SELECT id / 1000 AS part, md5(string_agg(o::text, ',' ORDER BY id)) FROM orders o WHERE id <= 5001 GROUP BY 1 ORDER BY 1"
compare() { diff <(docker exec db18 psql -U postgres play -XAtc "$print") <(docker exec db psql -U postgres play -XAtc "$print") > /dev/null && echo "the same" || echo "DIFFERENT"; }
compare
docker exec db psql -qU postgres play -c "UPDATE orders SET taka = taka + 1 WHERE id = 3500"
compare
diff <(docker exec db18 psql -U postgres play -XAtc "$print") <(docker exec db psql -U postgres play -XAtc "$print") | grep '^>' | cut -d'|' -f1
```

```text [আউটপুট]
the same
DIFFERENT
> 3
```

৩ নম্বর ভাগ, মানে id ৩০০০ থেকে ৩৯৯৯। পাঁচ হাজার সারি না পাঠিয়েই জায়গাটি ধরা গেল।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ছোট আর বড় version বদলের তফাত?
- Physical আর logical replication কী কী পাঠায়?
- সাইনবোর্ড সরানোর ছয় ধাপ?
