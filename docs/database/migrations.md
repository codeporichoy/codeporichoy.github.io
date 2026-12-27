# ২৩. চলন্ত app-এ schema বদলানো

> **এই অধ্যায় শেষে পারবেন:** ব্যস্ত টেবিলে ঘর যোগ, নাম বদল বা নতুন নিয়ম বসাতে, app এক মুহূর্তও না থামিয়ে।
>
> **আগে জানা দরকার:** [Constraint](./constraints)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

ভরা দুপুরে রিনা বললেন, "কাউন্টারটা একটু সরাও।" তুহিন সরাতে শুরু করল। বিশজন লাইনে দাঁড়িয়ে গেল, কেউ চা পেল না, দশ মিনিট।

পরেরবার সে অন্য পথ নিল। রাতে **নতুন** কাউন্টার পাশে বসাল। সকালে দুটিতেই চা দিল। সবাই নতুনটিতে গেলে পুরোনোটি তুলল। কেউ টেরই পেল না।

## সহজ করে ভাবুন: বাড়াও, সরাও, কমাও

বদলানোর সময় পুরোনো আর নতুন app **একসাথে** চলে, কয়েক মিনিট বা কয়েক দিন। তাই প্রতিটি ধাপে দুটিকেই চলতে হবে:

**১. বাড়াও:** নতুনটি পাশে যোগ করো → **২. দুটিতেই লেখো** → **৩. পুরোনো ডেটা ভরো** → **৪. নতুনটি থেকে পড়ো** → **৫. কমাও:** পুরোনোটি মোছো

ইংরেজিতে *expand and contract*। প্রতি ধাপ আলাদা deploy, আর শেষ ধাপ ছাড়া সবগুলো থেকে ফেরা যায়।

## কোডে দেখি

### ১. কোন বদল কত সময় আটকায়?

`ALTER TABLE` টেবিলের সবচেয়ে কড়া তালা নেয়, `SELECT`-ও অপেক্ষা করে। প্রশ্ন হলো **কতক্ষণ**। দশ লাখ সারিতে মাপি:

```sql
\timing on
ALTER TABLE orders ADD COLUMN note text;
ALTER TABLE orders ADD COLUMN source text NOT NULL DEFAULT 'counter';
ALTER TABLE orders ALTER COLUMN id TYPE bigint;
ALTER TABLE orders ADD CONSTRAINT day_is_sane CHECK (day > '2020-01-01');
\timing off
```

```text [নমুনা আউটপুট]
Timing is on.
ALTER TABLE
Time: 1.500 ms
ALTER TABLE
Time: 1.677 ms
ALTER TABLE
Time: 895.290 ms
ALTER TABLE
Time: 95.670 ms
Timing is off.
```

| বদল | কী করে | ব্যস্ত টেবিলে |
| --- | --- | --- |
| ঘর যোগ, স্থির `DEFAULT`-সহ | শুধু খাতার প্রথম পাতায় লেখে | নিরাপদ |
| Type বদল (`int` → `bigint`) | **পুরো টেবিল নতুন করে লেখে** | বিপদ |
| ঘর মোছা | শুধু চিহ্ন দেয় | নিরাপদ, কিন্তু ফেরা যায় না |
| `NOT NULL`, `CHECK`, foreign key | সব সারি **পড়ে** যাচাই করে | দুই ধাপে করুন |
| `CREATE INDEX` | লেখা আটকায় | `CONCURRENTLY` |

### ২. নিয়ম বসানো, দুই ধাপে

```sql
ALTER TABLE orders ADD CONSTRAINT total_is_positive CHECK (total > 0) NOT VALID;
INSERT INTO orders (id, guest_id, day, status, total) VALUES (2000000, 1, '2026-10-01', 'paid', -5);
ALTER TABLE orders VALIDATE CONSTRAINT total_is_positive;
```

```text [আউটপুট]
ALTER TABLE
ERROR:  new row for relation "orders" violates check constraint "total_is_positive"
DETAIL:  Failing row contains (2000000, 1, 2026-10-01, paid, -5, null, counter).
ALTER TABLE
```

প্রথম ধাপ এক মুহূর্তের: "এখন থেকে নতুন সবাই মানবে।" দ্বিতীয় ধাপ সব পুরোনো সারি পড়ে, কিন্তু হালকা তালায়, তখনও সবাই পড়তে ও লিখতে পারে। Foreign key-তেও ঠিক একই কৌশল।

### ৩. Index, কাউকে না আটকে

```sql
CREATE INDEX CONCURRENTLY orders_guest ON orders (guest_id);
SELECT indexrelid::regclass AS index, indisvalid FROM pg_index WHERE indrelid = 'orders'::regclass ORDER BY 1;
```

```text [আউটপুট]
CREATE INDEX
    index     | indisvalid
--------------+------------
 orders_pkey  | t
 orders_guest | t
(2 rows)
```

একটু বেশি সময় নেয়, transaction-এর ভেতরে চলে না, আর মাঝপথে ব্যর্থ হলে একটি অকেজো index রেখে যায় (`indisvalid = f`)। তখন `DROP INDEX CONCURRENTLY` করে আবার।

### ৪. নাম বদলানো, পাঁচ ধাপে

`orders.total` হবে `total_taka`। সোজা `RENAME` এক মুহূর্তের, কিন্তু সেই মুহূর্তে চলা পুরোনো app-টি **ভেঙে পড়ে**। তাই:

```sql
-- 1. expand
ALTER TABLE orders ADD COLUMN total_taka int;
-- 2. both are written, whichever app writes
CREATE FUNCTION copy_total() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.total_taka := coalesce(NEW.total_taka, NEW.total);
  NEW.total := NEW.total_taka;
  RETURN NEW;
END $$;
CREATE TRIGGER copy_total BEFORE INSERT ON orders FOR EACH ROW EXECUTE FUNCTION copy_total();
INSERT INTO orders (id, guest_id, day, status, total) VALUES (1000001, 1, '2026-10-01', 'paid', 60);
SELECT total, total_taka FROM orders WHERE id = 1000001;
```

```text [আউটপুট]
ALTER TABLE
CREATE FUNCTION
CREATE TRIGGER
INSERT 0 1
 total | total_taka
-------+------------
    60 |         60
(1 row)
```

তৃতীয় ধাপ, পুরোনো দশ লাখ সারি ভরা। এক `UPDATE`-এ করলে এক বিশাল transaction, সব সারি আটকে। তাই ছোট ছোট ভাগে:

```sql
CREATE PROCEDURE fill_total(size int) LANGUAGE plpgsql AS $$
DECLARE first int := 0;
BEGIN
  WHILE first <= 1000001 LOOP
    UPDATE orders SET total_taka = total WHERE id > first AND id <= first + size AND total_taka IS NULL;
    first := first + size;
    COMMIT;                      -- short locks, others can come in between
  END LOOP;
END $$;
CALL fill_total(50000);
SELECT count(*) FILTER (WHERE total_taka IS NULL) AS missing, count(*) FILTER (WHERE total_taka <> total) AS different FROM orders;
```

```text [আউটপুট]
CREATE PROCEDURE
CALL
 missing | different
---------+-----------
       0 |         0
(1 row)
```

চতুর্থ ধাপ: নতুন app শুধু `total_taka` পড়ে। কয়েক দিন চলুক। পঞ্চম:

```sql
DROP TRIGGER copy_total ON orders;
ALTER TABLE orders DROP COLUMN total;
```

(এই উদাহরণে শুধু `INSERT` সামলেছি। `total`-এর `UPDATE`-ও হয় এমন টেবিলে trigger-টিকে সেটিও দেখতে হবে।)

### ৫. নিরাপত্তার বেল্ট: lock_timeout

সবচেয়ে ভয়ের কথা: এক মুহূর্তের `ALTER`-ও ঘণ্টাখানেক সব আটকাতে পারে। কেউ একটি লম্বা `SELECT` চালাচ্ছেন, `ALTER` তাঁর জন্য অপেক্ষায়, আর **`ALTER`-এর পেছনে সবাই**:

```sql [জানালা ১]
BEGIN;
SELECT count(*) FROM guests;
```

```sql [জানালা ২]
SET lock_timeout = '500ms';
ALTER TABLE guests ADD COLUMN phone text;
```

```text [নমুনা আউটপুট]
SET
ERROR:  canceling statement due to lock timeout
CONTEXT:  waiting for AccessExclusiveLock on relation 17180 of database 17179
```

আধা সেকেন্ডে হাল ছেড়ে দিল, লাইন জমল না। একটু পরে আবার চেষ্টা করুন। **প্রতিটি migration-এর শুরুতে এই লাইনটি রাখুন।**

```sql [জানালা ১]
COMMIT;
```

## Migration ফাইল

হাতে production-এ `ALTER` নয়। প্রতিটি বদল একটি নম্বর দেওয়া ফাইল, git-এ, আর একটি যন্ত্র মনে রাখে কোনটি চলেছে: Alembic (Python), Django migrations, Prisma, Flyway, sqitch। ভেতরের কথা সবার এক: একটি ছোট টেবিল `schema_migrations(version)`।

## বলুন তো, নিরাপদ?

ব্যস্ত ৫ কোটি সারির টেবিলে: `ALTER TABLE posts ADD COLUMN seen_at timestamptz DEFAULT clock_timestamp()`।

::: details উত্তর দেখুন
**না।** Default স্থির নয়, প্রতি সারিতে আলাদা মান, তাই পুরো টেবিল নতুন করে লেখা হবে। `now()` হলে এক মুহূর্তের, কারণ এক query-তে `now()` একটিই মান। সন্দেহ হলে default ছাড়া যোগ করুন, তারপর default বসান, তারপর ভাগে ভাগে ভরুন।
:::

## সাধারণ ভুল

**১. Code আর schema এক deploy-তে।** দুটি কখনো একই সেকেন্ডে বদলায় না। আগে schema বাড়ান, পরে code।

**২. ঘর মোছা, যেটি পুরোনো app এখনো পড়ে।** মোছা সবসময় **শেষ** deploy।

**৩. ছোট test database-এ "চলেছে"।** সেখানে ১০০ সারি। আসলের মতো পরিমাণে সময় মাপুন।

## পাঁচ লাইনে সারাংশ

1. বাড়াও, দুটিতে লেখো, ভরো, পড়ো, কমাও।
2. স্থির default-সহ ঘর যোগ নিরাপদ, type বদল নয়।
3. নিয়ম: `NOT VALID`, পরে `VALIDATE`।
4. Index: `CONCURRENTLY`। ভরা: ছোট ভাগে।
5. প্রতিটি migration-এ `lock_timeout`।

## নিজেকে যাচাই করুন

**১. `int` থেকে `bigint` তাহলে কীভাবে করবেন, পুরো টেবিল না আটকে?**

::: details উত্তর
নাম বদলানোর মতোই: পাশে `id_big bigint`, trigger দিয়ে দুটিতে লেখা, ভাগে ভাগে ভরা, `CONCURRENTLY` unique index, তারপর এক ছোট transaction-এ চাবি অদলবদল। কয়েক দিনের কাজ, তাই শুরু থেকেই `bigint`।
:::

**২. "Rollback migration" লেখা কি জরুরি?**

::: details উত্তর
বাড়ানোর ধাপে সহজ আর দরকারি। কমানোর ধাপে মিথ্যা আশ্বাস: মোছা ঘরের **ডেটা** ফেরে না। তাই মোছার আগে অপেক্ষা, আর [backup](./backup)।
:::

## হাতে-কলমে

`orders.source`-এ শুধু `counter`, `phone`, `web` চলবে, এমন নিয়ম বসান, কাউকে না আটকে, `lock_timeout`-সহ।

::: details সমাধান
```sql
SET lock_timeout = '2s';
ALTER TABLE orders ADD CONSTRAINT known_source CHECK (source IN ('counter', 'phone', 'web')) NOT VALID;
SELECT source, count(*) FROM orders WHERE source NOT IN ('counter', 'phone', 'web') GROUP BY source;
ALTER TABLE orders VALIDATE CONSTRAINT known_source;
SELECT conname, convalidated FROM pg_constraint WHERE conname = 'known_source';
```

```text [আউটপুট]
SET
ALTER TABLE
 source | count
--------+-------
(0 rows)

ALTER TABLE
   conname    | convalidated
--------------+--------------
 known_source | t
(1 row)
```

মাঝের `SELECT` দেখে নেয় পুরোনো ভুল সারি আছে কি না, থাকলে `VALIDATE`-এর আগে সারানোর সুযোগ।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- কাউন্টার সরানোর পাঁচ ধাপ?
- কোন বদল পুরো টেবিল নতুন করে লেখে?
- এক মুহূর্তের `ALTER` কীভাবে এক ঘণ্টা সব আটকায়?
