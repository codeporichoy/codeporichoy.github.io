# ৪৮. Failover: একজন পড়ে গেলে

> **এই অধ্যায় শেষে পারবেন:** primary মরলে replica-কে তুলতে, "দুই রাজা" (split brain) কেন সবচেয়ে বড় বিপদ তা দেখাতে, আর app-কে নতুন primary খুঁজে নিতে শেখাতে।
>
> **আগে জানা দরকার:** [Replication](./replication)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

রিনা ফোন ধরছেন না। রাফি ভাবলেন, "রিনা আপা অসুস্থ, আমিই এখন মালিক।" খাতা খুলে অর্ডার নিতে লাগলেন।

আসলে রিনার শুধু **ফোনের charge** শেষ। তিনিও দোকানের অন্য দরজায় অর্ডার নিচ্ছেন। সন্ধ্যায় দুটি খাতা, দুটিতেই "অর্ডার ১১", দুজনের আলাদা। কোনটি সত্যি?

## সহজ করে ভাবুন

Failover-এর তিন কাজ, **এই ক্রমে**:

**১. নিশ্চিত হওয়া: সত্যিই মরেছে, না শুধু দেখা যাচ্ছে না?** → **২. পুরোনোকে আটকানো (fencing), যেন ফিরে এসে না লেখে** → **৩. নতুনকে তোলা, আর সবাইকে জানানো**

দ্বিতীয়টি বাদ দিলে split brain।

## কোডে দেখি

### ১. জোড়া তৈরি

```bash
docker network create shopnet > /dev/null
docker network connect shopnet db
docker exec db bash -c "echo 'host replication copier all scram-sha-256' >> \$PGDATA/pg_hba.conf"
docker exec db psql -qU postgres -c "CREATE ROLE copier REPLICATION LOGIN PASSWORD 'copy-secret'" -c "SELECT pg_reload_conf()" > /dev/null
docker run -d --name replica --network shopnet -p 5441:5432 -u postgres postgres:19 bash -c "
  pg_basebackup -d 'host=db user=copier password=copy-secret' -D /tmp/data -R -C -S replica_one -c fast &&
  postgres -D /tmp/data" > /dev/null
until docker exec replica pg_isready -q; do sleep 0.5; done
docker exec replica psql -U postgres play -c "SELECT count(*) AS orders FROM orders"
```

```text [আউটপুট]
 orders
--------
     10
(1 row)
```

### ২. Primary মরল, replica উঠল

```bash
docker kill db > /dev/null
docker exec replica psql -U postgres play -c "INSERT INTO orders (guest_id, day) VALUES (1, '2026-04-05')"
docker exec replica psql -U postgres play -c "SELECT pg_promote()" -c "SELECT pg_is_in_recovery() AS still_a_replica"
docker exec replica psql -U postgres play -c "INSERT INTO orders (guest_id, day) VALUES (1, '2026-04-05') RETURNING id"
```

```text [নমুনা আউটপুট]
ERROR:  cannot execute INSERT in a read-only transaction
 pg_promote
------------
 t
(1 row)

 still_a_replica
-----------------
 f
(1 row)

 id
----
 11
(1 row)

INSERT 0 1
```

`pg_promote()`-এর পর replica নিজেই রাজা। `id` লাফ দিতে পারে, স্বাভাবিক ([অধ্যায় ১৬](./keys))।

### ৩. দুই রাজা

এবার পুরোনোটি ফিরে এল, কিছুই না জেনে:

```bash
docker start db > /dev/null
until docker exec db pg_isready -q -h localhost; do sleep 0.5; done
docker exec db psql -U postgres play -c "SELECT pg_is_in_recovery() AS am_i_a_replica" -c "INSERT INTO orders (guest_id, day) VALUES (6, '2026-04-05') RETURNING id"
echo "old king:"; docker exec db psql -U postgres play -XAtc "SELECT id, guest_id FROM orders WHERE day = '2026-04-05'"
echo "new king:"; docker exec replica psql -U postgres play -XAtc "SELECT id, guest_id FROM orders WHERE day = '2026-04-05'"
```

```text [নমুনা আউটপুট]
 am_i_a_replica
----------------
 f
(1 row)

 id
----
 11
(1 row)

INSERT 0 1
old king:
11|6
new king:
11|1
```

দুটিই লেখা নিচ্ছে, দুজনের সত্য আলাদা, কেউ কোনো error দেয়নি। এই দুটিকে পরে মেলানো মানুষের কাজ, হাতে, দিনের পর দিন। তাই পুরোনোকে ফিরতে দেওয়ার **আগে** আটকান: যন্ত্র বন্ধ, network কাটা, বা disk সরানো।

### ৪. App কোথায় যাবে?

একটি ঠিকানায় দুজনের নাম দিন, আর বলুন "যে লিখতে পারে, তাকে দাও":

```bash
docker stop db > /dev/null
```

```python [চালাবেন না]
import psycopg

URL = "postgresql://postgres:secret@localhost:5432,localhost:5441/play?target_session_attrs=read-write&connect_timeout=2"
with psycopg.connect(URL) as db:
    print("writing to port", db.info.port)
```

প্রথমজন সাড়া না দিলে, বা replica হলে, পরেরজন। দুই রাজা থাকলে? সে **প্রথম** যে রাজি তাকেই নেবে, তাই fencing-এর বিকল্প নয়।

## নিজে নিজে: কে ঠিক করবে?

রাত তিনটায় মানুষ জাগিয়ে এগুলো করা কঠিন, আর ভুলও হয়। তাই একটি তত্ত্বাবধায়ক। তিনজন সাক্ষী ভোট দেয়, **দুজন** রাজি হলে তবেই নতুন রাজা ([consensus](/system-design/consensus))।

| পথ | কী |
| --- | --- |
| **Patroni** + etcd | সবচেয়ে চলতি, নিজের server-এ |
| **CloudNativePG** | Kubernetes-এ |
| **RDS Multi-AZ, Cloud SQL HA** ইত্যাদি | কেউ আপনার হয়ে করে |

মূল কৌশল **ইজারা (lease)**: রাজার চাবির মেয়াদ ৩০ সেকেন্ড, বারবার নবায়ন করতে হয়। সাক্ষীদের থেকে বিচ্ছিন্ন হলে নবায়ন হয় না, রাজা **নিজেই** নেমে যায়, তারপর নতুনজন ওঠে।

ফিরে আসা পুরোনোকে replica বানাতে `pg_rewind`: আলাদা হওয়ার মুহূর্তে ফিরিয়ে নতুনের পেছনে লাগায়, পুরো কপি ছাড়াই।

## বলুন তো, কী হারাল?

Async replica ২ সেকেন্ড পিছিয়ে ছিল। Primary-র disk পুড়ল, replica উঠল।

::: details উত্তর দেখুন
শেষ ২ সেকেন্ডের **commit হওয়া** লেখা। অতিথিরা "অর্ডার হয়েছে" দেখেছেন, অথচ নেই। এটি মানতে না পারলে sync (`ANY 1` দুই replica থেকে)। Payment-এর মতো জিনিসে payment company-র তালিকার সঙ্গে প্রতিদিন মেলানোও চাই।
:::

## সাধারণ ভুল

**১. খুব অধৈর্য।** ৩ সেকেন্ড সাড়া না পেলেই failover: ব্যস্ত মুহূর্তে অকারণে রাজা বদল, আর প্রতিটি বদলে ঝুঁকি।

**২. কোনোদিন মহড়া না দেওয়া।** শান্ত দিনে, সবাইকে জানিয়ে, ইচ্ছা করে বদল করুন (**switchover**)। প্রথমবার যেন আগুনের দিন না হয়।

**৩. App-এর connection আটকে থাকা।** Primary বদলেছে, pool-এ পুরোনো সংযোগ। Timeout, `max_lifetime`, আর আবার চেষ্টা। DNS দিয়ে ঠিকানা হলে তার TTL ছোট।

## পাঁচ লাইনে সারাংশ

1. নিশ্চিত হও, আটকাও, তারপর তোলো।
2. দুই রাজা মানে দুই সত্য, মেলানো প্রায় অসম্ভব।
3. ভোট তিনজনের, সিদ্ধান্ত দুজনের।
4. Async-এ failover মানে শেষ মুহূর্তটুকু হারানো।
5. মহড়া দিন, শান্ত দিনে।

## নিজেকে যাচাই করুন

**১. দুটি server, একজন আরেকজনকে দেখছে না। দুজনেই কি নিজেকে রাজা ভাববে না?**

::: details উত্তর
ভাববে, আর ঠিক সেজন্যই **দুজনের** দল নিজে সিদ্ধান্ত নিতে পারে না। তৃতীয় একজন সাক্ষী চাই, ছোট হলেও, অন্য জায়গায়।
:::

**২. Failover-এ মোট কতক্ষণ দোকান বন্ধ?**

::: details উত্তর
বোঝা (১০-৩০ সেকেন্ড) + আটকানো + তোলা (কয়েক সেকেন্ড) + app-এর নতুন সংযোগ। ভালো ব্যবস্থায় সাধারণত আধা থেকে এক মিনিট। নিজেরটা জানার উপায় একটাই, মহড়ায় ঘড়ি ধরা।
:::

## হাতে-কলমে

ইজারার খেলাটি লিখুন: তিন সাক্ষী, দুই server, মেয়াদ ৩ ধাপ। ৪র্থ ধাপে রাজা সাক্ষীদের থেকে বিচ্ছিন্ন হয়। প্রমাণ করুন কোনো ধাপে **দুজন** নিজেকে রাজা ভাবে না।

::: details সমাধান
```python
LEASE = 3

class Witnesses:
    holder, until = None, 0
    def ask(self, who, now):
        if self.holder in (None, who) or now >= self.until:
            self.holder, self.until = who, now + LEASE
        return self.until if self.holder == who else None

witnesses, lease = Witnesses(), {"db": 0, "replica": 0}
for now in range(1, 11):
    for server in lease:
        cut_off = server == "db" and now >= 4
        if not cut_off and (until := witnesses.ask(server, now)):
            lease[server] = until
    kings = [server for server, until in lease.items() if now < until]
    print(now, kings)
    assert len(kings) <= 1
```

```text [আউটপুট]
1 ['db']
2 ['db']
3 ['db']
4 ['db']
5 ['db']
6 ['replica']
7 ['replica']
8 ['replica']
9 ['replica']
10 ['replica']
```

৪ আর ৫ নম্বর ধাপে `db` বিচ্ছিন্ন, তবু নতুন কেউ ওঠে না, পুরোনো মেয়াদ ফুরানো পর্যন্ত সবাই অপেক্ষা করে। ওই দেরিটুকুই দুই রাজা এড়ানোর দাম। (আসলে দুই যন্ত্রের ঘড়ি পুরো এক নয়, তাই পুরোনো রাজা মেয়াদের একটু **আগেই** নামে।)
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ফোনের charge-এর গল্পে ভুলটি কোথায়?
- তিন কাজের ক্রম কী, কেন?
- ইজারা কীভাবে দুই রাজা ঠেকায়?
