# ৩২. Transaction: সব, নয়তো কিছুই না

> **এই অধ্যায় শেষে পারবেন:** কয়েকটি বদলকে এক অটুট কাজে বাঁধতে, মাঝপথে ভুল হলে নিরাপদে ফিরতে, আর ACID-এর চার অক্ষর গল্প দিয়ে বোঝাতে।
>
> **আগে জানা দরকার:** [INSERT, UPDATE](./changing-data)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

মিতু ভোলা কাকাকে ১০০ টাকা পাঠালেন। কাজ দুটি: মিতুর খাতা থেকে ১০০ কমানো, কাকার খাতায় ১০০ বাড়ানো। প্রথমটি হলো। তারপর **বিদ্যুৎ গেল**।

মিতুর টাকা গেছে। কাকা পাননি। ১০০ টাকা এখন কোথাও নেই।

দুটি কাজ আসলে **একটি** কাজ। হয় দুটিই, নয় একটিও না।

## সহজ করে ভাবুন: পেন্সিল আর কালি

`BEGIN` বললে পেন্সিলে লেখা শুরু। `COMMIT` বললে এক মুহূর্তে সব কালি। `ROLLBACK`, বা বিদ্যুৎ যাওয়া, বা connection কাটা: সব পেন্সিল মুছে যায়। অর্ধেক কালি বলে কিছু **নেই**।

| অক্ষর | কথা | দোকানে |
| --- | --- | --- |
| **A**tomicity | সব, নয়তো কিছুই না | টাকা মাঝপথে হারায় না |
| **C**onsistency | নিয়ম ভাঙা অবস্থায় থামে না | খাতা ঋণাত্মক হয় না |
| **I**solation | অন্যের পেন্সিল দেখা যায় না | আধা কাজ কেউ দেখে না |
| **D**urability | কালি মানে কালি | "হয়েছে" বলার পর বিদ্যুৎ গেলেও থাকে |

## কোডে দেখি

### ১. টাকা পাঠানো

```sql
CREATE TABLE accounts (name text PRIMARY KEY, taka int NOT NULL CHECK (taka >= 0));
INSERT INTO accounts VALUES ('Mitu', 150), ('Bhola', 50);

BEGIN;
UPDATE accounts SET taka = taka - 100 WHERE name = 'Mitu';
UPDATE accounts SET taka = taka + 100 WHERE name = 'Bhola';
COMMIT;
SELECT * FROM accounts ORDER BY name;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 2
BEGIN
UPDATE 1
UPDATE 1
COMMIT
 name  | taka
-------+------
 Bhola |  150
 Mitu  |   50
(2 rows)
```

### ২. মাঝপথে ভুল

এবার মিতুর আছে ৫০, পাঠাতে চান ১০০। আগে কাকাকে দিই, তারপর মিতুর থেকে নিই:

```sql
BEGIN;
UPDATE accounts SET taka = taka + 100 WHERE name = 'Bhola';
UPDATE accounts SET taka = taka - 100 WHERE name = 'Mitu';
SELECT * FROM accounts;
COMMIT;
SELECT * FROM accounts ORDER BY name;
```

```text [আউটপুট]
BEGIN
UPDATE 1
ERROR:  new row for relation "accounts" violates check constraint "accounts_taka_check"
DETAIL:  Failing row contains (Mitu, -50).
ERROR:  current transaction is aborted, commands ignored until end of transaction block
ROLLBACK
 name  | taka
-------+------
 Bhola |  150
 Mitu  |   50
(2 rows)
```

তিনটি জিনিস দেখুন:

1. একটি ভুলের পর PostgreSQL ওই transaction-এর **আর কিছুই শোনে না**: `current transaction is aborted`।
2. আমরা `COMMIT` বললাম, উত্তর এল **`ROLLBACK`**।
3. কাকার ১০০ টাকাও ফিরে গেছে।

App-এ `COMMIT`-এর উত্তর না দেখে "পাঠানো হয়েছে" বলা তাই ভুল। ভালো driver নিজেই error দেয়।

### ৩. SAVEPOINT: মাঝপথে একটি খুঁটি

দশটি জিনিস ঢোকাচ্ছেন, একটি ভুল হলে শুধু সেটি বাদ যাক:

```sql
BEGIN;
INSERT INTO accounts VALUES ('Karim', 10);
SAVEPOINT before_risky;
INSERT INTO accounts VALUES ('Mitu', 999);
ROLLBACK TO before_risky;
INSERT INTO accounts VALUES ('Tuhin', 20);
COMMIT;
SELECT string_agg(name, ', ' ORDER BY name) FROM accounts;
```

```text [আউটপুট]
BEGIN
INSERT 0 1
SAVEPOINT
ERROR:  duplicate key value violates unique constraint "accounts_pkey"
DETAIL:  Key (name)=(Mitu) already exists.
ROLLBACK
INSERT 0 1
COMMIT
        string_agg
---------------------------
 Bhola, Karim, Mitu, Tuhin
(1 row)
```

### ৪. অন্যরা কী দেখে

দুটি terminal খুলুন, দুটিতেই `docker exec -it db psql -U postgres play`:

```sql [জানালা ১]
BEGIN;
UPDATE accounts SET taka = 0 WHERE name = 'Karim';
SELECT taka FROM accounts WHERE name = 'Karim';
```

```text [আউটপুট]
BEGIN
UPDATE 1
 taka
------
    0
(1 row)
```

```sql [জানালা ২]
SELECT taka FROM accounts WHERE name = 'Karim';
```

```text [আউটপুট]
 taka
------
   10
(1 row)
```

একই মুহূর্তে দুই জানালায় দুই উত্তর। দ্বিতীয়জন পেন্সিল দেখেন না, আর **অপেক্ষাও করেন না**।

```sql [জানালা ১]
COMMIT;
```

```sql [জানালা ২]
SELECT taka FROM accounts WHERE name = 'Karim';
```

```text [আউটপুট]
 taka
------
    0
(1 row)
```

### ৫. Schema-ও transaction-এ

```sql
BEGIN;
ALTER TABLE accounts ADD COLUMN phone text;
DROP TABLE accounts;
ROLLBACK;
SELECT count(*) FROM accounts;
```

```text [আউটপুট]
BEGIN
ALTER TABLE
DROP TABLE
ROLLBACK
 count
-------
     4
(1 row)
```

PostgreSQL-এ `CREATE`, `ALTER`, `DROP`-ও ফেরানো যায়। তাই migration হয় পুরোটা, নয় কিছুই না। (MySQL-এ `ALTER` নিজে নিজেই commit করে ফেলে।)

## কোথায় শুরু, কোথায় শেষ

Transaction-এর ভেতরে শুধু database-এর কাজ। **বাইরের কাজ নয়**:

**১. হিসাব, যাচাই** → **২. `BEGIN`** → **৩. কয়েকটি দ্রুত query** → **৪. `COMMIT`** → **৫. SMS, email, payment company**

SMS পাঠিয়ে তারপর `ROLLBACK` হলে SMS ফেরে না। আর payment company-র উত্তরের জন্য ৫ সেকেন্ড দাঁড়ালে সারিগুলো ৫ সেকেন্ড আটকে।

"কিন্তু commit-এর পরে SMS-এর আগে server মরলে?" তখন একই transaction-এ একটি `outbox` টেবিলে লিখুন "এই SMS পাঠাতে হবে", আর আলাদা একজন সেটি পড়ে পাঠাক। Project-এ করব ([অধ্যায় ৬২](./project-shop))।

## বলুন তো, একটি transaction, না কয়েকটি?

(ক) অর্ডার, তার লাইন, আর গুদাম কমানো। (খ) ১০ লাখ পুরোনো সারি মোছা। (গ) অর্ডার রাখা, আর "কতজন দেখলেন" গোনা।

::: details উত্তর দেখুন
**ক: একটি।** যেকোনোটি বাদ পড়লে মিথ্যা।
**খ: অনেক ছোট।** একটি হলে লম্বা সময় আটকে রাখে, আর শেষ মুহূর্তে ভুল হলে সব আবার।
**গ: আলাদা।** গোনা ভুল হলেও অর্ডার বাঁচুক।
:::

## সাধারণ ভুল

**১. Error ধরে চুপচাপ এগিয়ে যাওয়া।** `try/except`-এর পর একই transaction-এ পরের query চালালে `aborted`। হয় পুরোটা ফেরান, নয় `SAVEPOINT`।

**২. `BEGIN` ভুলে যাওয়া pool-এর connection-এ।** Commit না করে ফেরত দিলে পরেরজন আপনার আধা কাজ পায় ([অধ্যায় ৪০](./pooling))। Driver-এর `with` ব্যবহার করুন।

**৩. "আমার একটিমাত্র `UPDATE`, transaction লাগে না।"** ঠিক, কারণ প্রতিটি query **নিজেই** একটি transaction। দশ হাজার সারির `UPDATE`-ও মাঝপথে থামে না।

## পাঁচ লাইনে সারাংশ

1. দুটি বদল আসলে এক কাজ হলে `BEGIN` ... `COMMIT`।
2. একটি ভুলে পুরোটা বাতিল, `COMMIT` তখন `ROLLBACK` দেয়।
3. ছোট অংশ বাঁচাতে `SAVEPOINT`।
4. Commit না হওয়া কিছু অন্যরা দেখে না।
5. ভেতরে ছোট আর দ্রুত, বাইরের কাজ বাইরে।

## নিজেকে যাচাই করুন

**১. `COMMIT` পাঠালেন, উত্তর আসার আগে network গেল। টাকা গেছে কি?**

::: details উত্তর
জানা নেই! হয়তো commit হয়েছে, উত্তরটি হারিয়েছে। না জেনে আবার চালালে দুবার যেতে পারে। তাই প্রতিটি কাজে একটি অনন্য নম্বর দিন (`UNIQUE request_id`), দ্বিতীয়বার আটকে যাবে। এর নাম [idempotency](/system-design/idempotency)।
:::

**২. ACID-এর C কি database একাই দেয়?**

::: details উত্তর
না, আপনি যে নিয়ম বলেছেন (`CHECK`, foreign key) শুধু সেগুলো মানায়। "দুই খাতার যোগফল সমান" নিয়মটি না বললে, ভুল অঙ্কের transaction-ও সে আনন্দে commit করবে।
:::

## হাতে-কলমে

`transfer`-কে এক query-তে লিখুন, যেখানে টাকা কম থাকলে **কোনো error ছাড়াই** শূন্য সারি ফেরত আসে, আর কারও টাকা বদলায় না।

::: details সমাধান
```sql
PREPARE transfer(text, text, int) AS
WITH taken AS (
  UPDATE accounts SET taka = taka - $3 WHERE name = $1 AND taka >= $3 RETURNING name
)
UPDATE accounts SET taka = taka + $3 WHERE name = $2 AND EXISTS (SELECT 1 FROM taken) RETURNING name, taka;

EXECUTE transfer('Bhola', 'Mitu', 100);
EXECUTE transfer('Bhola', 'Mitu', 100);
SELECT sum(taka) AS all_money FROM accounts;
```

```text [আউটপুট]
PREPARE
 name | taka
------+------
 Mitu |  150
(1 row)

UPDATE 1
 name | taka
------+------
(0 rows)

UPDATE 0
 all_money
-----------
       220
(1 row)
```

এক query মানে এক transaction, `BEGIN` ছাড়াই। আর যাচাই (`taka >= $3`) আর কমানো এক শ্বাসে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ACID-এর চার অক্ষর, দোকানের উদাহরণসহ।
- `COMMIT` বললে কখন `ROLLBACK` আসে?
- SMS কেন transaction-এর বাইরে?
