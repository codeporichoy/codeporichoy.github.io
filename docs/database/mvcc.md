# ৩৩. MVCC: এক সারির অনেক রূপ

> **এই অধ্যায় শেষে পারবেন:** লুকানো `xmin` আর `xmax` দেখে বলতে কোন রূপটি কে দেখতে পায়, আর কেন PostgreSQL-এ পাঠক কখনো লেখকের জন্য দাঁড়ায় না।
>
> **আগে জানা দরকার:** [Transaction](./transactions), [Page](./storage)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

দেয়ালে মেনু। রিনা দাম বদলাচ্ছেন, কেউ তখন পড়ছেন। মুছে লিখলে পাঠক দেখবেন আধা মোছা "২"। তাই রিনা পুরোনোটি **মোছেন না**। পাশে নতুন একটি কাগজ লাগান, আর পুরোনোটির কোণায় লেখেন "১০টা পর্যন্ত"।

যিনি ১০টার আগে পড়া শুরু করেছেন, তিনি পুরোনোটি পড়ে শেষ করেন। নতুন যিনি এলেন, নতুনটি। কেউ কাউকে থামায় না।

## সহজ করে ভাবুন: জন্ম আর মৃত্যুর ছাপ

প্রতি সারির প্রতিটি **রূপে** দুটি লুকানো ঘর:

- `xmin`: কোন transaction-এ জন্ম।
- `xmax`: কোন transaction-এ মৃত্যু (০ মানে বেঁচে আছে)।

`UPDATE` = পুরোনোটির `xmax` লেখা + নতুন একটি রূপ জন্ম দেওয়া। `DELETE` = শুধু `xmax` লেখা।

আর প্রতিটি query হাতে রাখে একটি **snapshot**: "আমি শুরু করার মুহূর্তে কারা commit করে ফেলেছে।" যে রূপের জন্মদাতা commit করেছে, আর হত্যাকারী (থাকলে) করেনি, শুধু সেটিই দেখা যায়।

এর নাম **MVCC**, multi-version concurrency control।

## কোডে দেখি

### ১. ছাপ দেখা

```sql
CREATE EXTENSION pageinspect;
CREATE TABLE menu (id int PRIMARY KEY, price int NOT NULL);
INSERT INTO menu VALUES (1, 20);
UPDATE menu SET price = 22 WHERE id = 1;
UPDATE menu SET price = 25 WHERE id = 1;
SELECT ctid, xmin, xmax, * FROM menu;
SELECT lp AS slot, t_xmin AS born, t_xmax AS died, t_ctid AS next_version FROM heap_page_items(get_raw_page('menu', 0));
```

```text [নমুনা আউটপুট]
CREATE EXTENSION
CREATE TABLE
INSERT 0 1
UPDATE 1
UPDATE 1
 ctid  | xmin | xmax | id | price
-------+------+------+----+-------
 (0,3) | 1091 |    0 |  1 |    25
(1 row)

 slot | born | died | next_version
------+------+------+--------------
    1 | 1089 | 1090 | (0,2)
    2 | 1090 | 1091 | (0,3)
    3 | 1091 |    0 | (0,3)
(3 rows)
```

`SELECT` দেখায় একটি সারি, কিন্তু page-এ **তিনটি** রূপ। প্রথমটির মৃত্যু যে transaction-এ, দ্বিতীয়টির জন্ম ঠিক সেটিতেই। আর `next_version` শিকল ধরে নতুনটিতে নিয়ে যায়।

### ২. দুই পাঠক, দুই সত্য

```sql [জানালা ১]
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT price FROM menu;
```

```text [আউটপুট]
BEGIN
 price
-------
    25
(1 row)
```

```sql [জানালা ২]
UPDATE menu SET price = 30 WHERE id = 1;
SELECT price FROM menu;
```

```text [আউটপুট]
UPDATE 1
 price
-------
    30
(1 row)
```

```sql [জানালা ১]
SELECT price FROM menu;
COMMIT;
SELECT price FROM menu;
```

```text [আউটপুট]
 price
-------
    25
(1 row)

COMMIT
 price
-------
    30
(1 row)
```

প্রথমজন নিজের snapshot ধরে রেখেছিলেন, তাই তাঁর পৃথিবীতে দাম তখনও ২৫। দুই রূপই page-এ আছে, আর কেউ কারও জন্য **দাঁড়াননি**।

### ৩. নিজে বানাই

নিয়মটি এত ছোট যে ৩০ লাইনে লেখা যায়:

```python
class Store:
    def __init__(self):
        self.versions, self.next_id, self.committed = [], 1, set()

    def begin(self):
        me, self.next_id = self.next_id, self.next_id + 1
        return {"id": me, "sees": set(self.committed) | {me}}        # the snapshot

    def visible(self, version, tx):
        return version["born"] in tx["sees"] and version["died"] not in tx["sees"]

    def read(self, tx, key):
        return next((v["value"] for v in self.versions if v["key"] == key and self.visible(v, tx)), None)

    def write(self, tx, key, value):
        for version in self.versions:
            if version["key"] == key and self.visible(version, tx):
                version["died"] = tx["id"]
        self.versions.append({"key": key, "value": value, "born": tx["id"], "died": None})

    def commit(self, tx):
        self.committed.add(tx["id"])

store = Store()
first = store.begin()
store.write(first, "tea", 25)
store.commit(first)

reader, writer = store.begin(), store.begin()
store.write(writer, "tea", 30)
print("before commit:", store.read(reader, "tea"), store.read(writer, "tea"))
store.commit(writer)
print("after commit, old snapshot:", store.read(reader, "tea"), "new snapshot:", store.read(store.begin(), "tea"))
print("versions kept:", len(store.versions))
```

```text [আউটপুট]
before commit: 25 30
after commit, old snapshot: 25 new snapshot: 30
versions kept: 2
```

`ROLLBACK`? কিছুই করতে হয় না! `committed`-এ নামটি না উঠলে তার সব রূপ চিরকাল অদৃশ্য। PostgreSQL-এও ঠিক তা-ই, তাই দশ লাখ সারির `ROLLBACK`-ও এক মুহূর্তের।

(দুজন একই সারি লিখতে চাইলে? আমাদের খেলনায় দুটি রূপ জন্মাবে, ভুল। আসল database সেখানে [lock](./locks) নেয়।)

### ৪. দাম: মৃত রূপ

একটি মাত্র সারি, ২০০০ বার বদলাই:

```sql
CREATE TABLE counter (id int PRIMARY KEY, n int) WITH (autovacuum_enabled = off);
INSERT INTO counter VALUES (1, 0);
DO $$ BEGIN FOR i IN 1..2000 LOOP UPDATE counter SET n = n + 1; COMMIT; END LOOP; END $$;
SELECT n, pg_size_pretty(pg_relation_size('counter')) AS one_row FROM counter;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 1
DO
  n   |  one_row
------+------------
 2000 | 8192 bytes
(1 row)
```

ফুলল না! ২০০০ রূপ জন্মেছে, কিন্তু page ভরে এলে PostgreSQL পড়া-লেখার ফাঁকেই মৃতগুলো সরিয়ে নেয়, **যদি কেউ আর সেগুলো দেখতে না পায়**। এবার একজন পুরোনো snapshot হাতে বসে থাকুন:

```sql [জানালা ২]
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT n FROM counter;
```

```sql [জানালা ১]
DO $$ BEGIN FOR i IN 1..2000 LOOP UPDATE counter SET n = n + 1; COMMIT; END LOOP; END $$;
SELECT n, pg_size_pretty(pg_relation_size('counter')) AS one_row FROM counter;
```

```text [আউটপুট]
DO
  n   | one_row
------+---------
 4000 | 72 kB
(1 row)
```

```sql [জানালা ২]
COMMIT;
```

একই কাজ, নয় গুণ জায়গা। PostgreSQL জানে না পুরোনো পাঠক কোন রূপটি চাইবেন, তাই **সব** রেখে দেয়। একটি ঘন বদলানো সারি আর একটি ভুলে যাওয়া জানালা: বাস্তবে টেবিল ফোলার সবচেয়ে সাধারণ গল্প এটিই। বাকি মৃতদের সরানো হয় [VACUUM](./vacuum) দিয়ে।

## বলুন তো, কী দেখবেন?

জানালা ১ একটি লম্বা রিপোর্ট চালাচ্ছেন, ১০ মিনিট। মাঝপথে জানালা ২ ১০০টি অর্ডার ঢুকিয়ে commit করলেন। রিপোর্টে সেগুলো থাকবে?

::: details উত্তর দেখুন
**না।** Query-র snapshot নেওয়া হয় শুরুতে। আধাআধি দেখার চেয়ে এটি অনেক ভালো: রিপোর্টটি একটি **মুহূর্তের** সত্যি ছবি। দাম: ওই ১০ মিনিটে কোনো পুরোনো রূপ পরিষ্কার করা যায় না, কারণ রিপোর্টের লাগতে পারে।
:::

## সাধারণ ভুল

**১. একটি সারিতে সেকেন্ডে শত `UPDATE`।** প্রতিটি একটি নতুন রূপ। গণনা জমা রাখুন Redis-এ বা আলাদা সারিতে, মাঝে মাঝে যোগ করুন।

**২. চওড়া সারির ছোট একটি ঘর ঘন ঘন বদলানো।** `last_seen` বদলাতে পুরো সারি নতুন করে লেখা হয়। ঘন বদলানো ঘর আলাদা সরু টেবিলে।

**৩. একটি transaction খুলে ভুলে যাওয়া।** তার snapshot যতদিন বাঁচে, ততদিন মৃতরা জমে ([অধ্যায় ৩৭](./vacuum))।

## পাঁচ লাইনে সারাংশ

1. `UPDATE` মোছে না, নতুন রূপ লেখে।
2. `xmin` জন্ম, `xmax` মৃত্যু।
3. Snapshot ঠিক করে কোন রূপটি দেখা যায়।
4. পাঠক আর লেখক কেউ কাউকে আটকায় না।
5. দাম হলো মৃত রূপ, পরিষ্কার করে VACUUM।

## নিজেকে যাচাই করুন

**১. `count(*)` কেন সোজা একটি জমা রাখা সংখ্যা হতে পারে না?**

::: details উত্তর
কারণ একই মুহূর্তে দুজনের জন্য ঠিক উত্তর **আলাদা** হতে পারে, যে যার snapshot অনুযায়ী। তাই প্রতিবার গুনতে হয়, কে কোনটি দেখেন তা দেখে।
:::

**২. MySQL-ও MVCC। তফাত কোথায়?**

::: details উত্তর
MySQL (InnoDB) নতুনটি জায়গাতেই বসায়, পুরোনোটি সরিয়ে রাখে আলাদা **undo log**-এ। তাই টেবিল কম ফোলে, কিন্তু লম্বা transaction-এ পুরোনো রূপ খুঁজতে পেছনে হাঁটতে হয়, আর বড় `ROLLBACK` ধীর।
:::

## হাতে-কলমে

আমাদের `Store`-এ `vacuum()` লিখুন: যে রূপ **কোনো** চালু transaction আর দেখতে পারে না, সেটি ফেলে দেয়। প্রমাণ করুন পুরোনো পাঠক থাকতে ফেলে না।

::: details সমাধান
```python
def vacuum(store, active):
    """Keep a version when somebody who is still busy, or who starts now, can see it."""
    watchers = [*active, {"id": 0, "sees": set(store.committed)}]
    store.versions = [v for v in store.versions if any(store.visible(v, tx) for tx in watchers)]
    return len(store.versions)

print("reader still busy:", vacuum(store, [reader]))
print("nobody busy:", vacuum(store, []))
```

```text [আউটপুট]
reader still busy: 2
nobody busy: 1
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দেয়ালের মেনুর গল্পে `xmin` আর `xmax` কোনটি?
- একটি রূপ দেখা যাওয়ার দুই শর্ত?
- `ROLLBACK` এত দ্রুত কেন?
