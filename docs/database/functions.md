# ৪২. Function ও trigger

> **এই অধ্যায় শেষে পারবেন:** SQL আর PL/pgSQL-এ function লিখতে, trigger দিয়ে ইতিহাস (audit) রাখতে, আর বলতে কোন যুক্তি database-এ থাকা উচিত, কোনটি নয়।
>
> **আগে জানা দরকার:** [Constraint](./constraints), [Transaction](./transactions)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

ক্যাশবাক্সে একটি ছোট ঘণ্টা। খুললেই "টিং"। যে-ই খুলুক, রিনা, তুহিন বা চোর। কেউ ঘণ্টা বাজাতে **ভুলতে পারে না**, কারণ ঘণ্টা মানুষের হাতে নয়, বাক্সের গায়ে।

Trigger হলো টেবিলের গায়ের ঘণ্টা।

## সহজ করে ভাবুন

| | কী | কে চালায় |
| --- | --- | --- |
| **Function** | নাম দেওয়া হিসাব | আপনি, query-র ভেতরে |
| **Procedure** | নাম দেওয়া কাজ, মাঝে `COMMIT` করতে পারে | আপনি, `CALL` দিয়ে |
| **Trigger** | "এটি ঘটলে ওটি করো" | database নিজে |

## কোডে দেখি

### ১. SQL function

```sql
CREATE FUNCTION bill(order_number int) RETURNS bigint
LANGUAGE sql STABLE
RETURN (SELECT sum(line.qty * line.price) FROM order_lines line WHERE line.order_id = order_number);

SELECT id, bill(id) FROM orders ORDER BY id LIMIT 3;
```

```text [আউটপুট]
CREATE FUNCTION
 id | bill
----+------
  1 |   60
  2 |   60
  3 |   35
(3 rows)
```

`STABLE` একটি প্রতিশ্রুতি: "এক query-তে একই প্রশ্নে একই উত্তর"। তিনটি আছে:

- `IMMUTABLE`: চিরকাল একই (`lower('A')`)। শুধু এগুলোই index-এ বসে।
- `STABLE`: এক query-তে একই। টেবিল **পড়ে**।
- `VOLATILE`: যেকোনো কিছু (ডিফল্ট)। বদলায়, বা `random()`।

মিথ্যা বললে (টেবিল পড়ে অথচ `IMMUTABLE`) index চুপচাপ ভুল হবে।

### ২. PL/pgSQL: if আর loop

```sql
CREATE FUNCTION discount(taka int) RETURNS int
LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF taka < 0 THEN
    RAISE EXCEPTION 'a bill cannot be %', taka USING ERRCODE = 'check_violation';
  ELSIF taka >= 500 THEN
    RETURN taka / 10;
  END IF;
  RETURN 0;
END $$;

SELECT discount(499), discount(500);
SELECT discount(-5);
```

```text [আউটপুট]
CREATE FUNCTION
 discount | discount
----------+----------
        0 |       50
(1 row)

ERROR:  a bill cannot be -5
CONTEXT:  PL/pgSQL function discount(integer) line 4 at RAISE
```

`$$ ... $$` শুধু একটি quote, যাতে ভেতরে `'` লেখা যায়।

### ৩. Trigger: কে কবে দাম বদলাল

```sql
CREATE TABLE audit (
  id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at     timestamptz NOT NULL DEFAULT now(),
  who    text NOT NULL DEFAULT current_user,
  target text NOT NULL,
  did    text NOT NULL,
  before jsonb,
  after  jsonb
);

CREATE FUNCTION write_audit() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO audit (target, did, before, after)
  VALUES (TG_TABLE_NAME, TG_OP, to_jsonb(old), to_jsonb(new));
  RETURN NULL;
END $$;

CREATE TRIGGER items_audit AFTER INSERT OR UPDATE OR DELETE ON items
FOR EACH ROW EXECUTE FUNCTION write_audit();

UPDATE items SET price = price + 5 WHERE name = 'milk tea';
SELECT who, did, before ->> 'price' AS was, after ->> 'price' AS now FROM audit;
```

```text [আউটপুট]
CREATE TABLE
CREATE FUNCTION
CREATE TRIGGER
UPDATE 1
   who    |  did   | was | now
----------+--------+-----+-----
 postgres | UPDATE | 20  | 25
(1 row)
```

App, psql, বা রাতের script, যে পথেই বদলাক, ঘণ্টা বাজবে। আর `ROLLBACK` হলে audit-এর সারিটিও যায়, কারণ একই transaction।

### ৪. BEFORE: বসার আগেই বদলে দেওয়া

```sql
ALTER TABLE items ADD COLUMN updated_at timestamptz;
CREATE FUNCTION touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  new.updated_at := now();
  RETURN new;
END $$;
CREATE TRIGGER items_touch BEFORE UPDATE ON items
FOR EACH ROW WHEN (old.* IS DISTINCT FROM new.*) EXECUTE FUNCTION touch();

UPDATE items SET price = price WHERE name = 'milk tea';
SELECT updated_at IS NULL AS still_empty FROM items WHERE name = 'milk tea';
UPDATE items SET price = price + 1 WHERE name = 'milk tea';
SELECT updated_at IS NULL AS still_empty FROM items WHERE name = 'milk tea';
```

```text [আউটপুট]
ALTER TABLE
CREATE FUNCTION
CREATE TRIGGER
UPDATE 1
 still_empty
-------------
 t
(1 row)

UPDATE 1
 still_empty
-------------
 f
(1 row)
```

`WHEN` থাকায় কিছু না বদলালে ঘণ্টা বাজে না।

### ৫. দাম: প্রতি সারিতে একবার

```sql
CREATE TABLE plain (id int, n int);
CREATE TABLE watched (LIKE plain);
CREATE TRIGGER watched_audit AFTER INSERT ON watched FOR EACH ROW EXECUTE FUNCTION write_audit();
\timing on
INSERT INTO plain SELECT n, n FROM generate_series(1, 50000) n;
INSERT INTO watched SELECT n, n FROM generate_series(1, 50000) n;
\timing off
```

```text [নমুনা আউটপুট]
CREATE TABLE
CREATE TABLE
CREATE TRIGGER
Timing is on.
INSERT 0 50000
Time: 29.890 ms
INSERT 0 50000
Time: 520.768 ms
Timing is off.
```

এক লাইনের `INSERT`, পেছনে ৫০ হাজার লুকানো `INSERT`। বড় কাজে `FOR EACH STATEMENT` (আর `REFERENCING NEW TABLE AS`) দিয়ে সব সারি একবারে লিখুন, নিচে করব।

## যুক্তি কোথায় থাকবে?

| Database-এ | App-এ |
| --- | --- |
| নিয়ম যা **কখনো** ভাঙা যাবে না (আগে constraint, না পারলে trigger) | দাম, ছাড়, যা প্রতি মাসে বদলায় |
| Audit, `updated_at`, নকল ঘর মেলানো | Email, SMS, অন্য API |
| লাখ সারির হিসাব, তথ্যের কাছে | যা সহজে test আর version করতে চান |

Trigger শক্তিশালী কারণ **অদৃশ্য**। আর বিপজ্জনকও সেই কারণেই। "আমি `items` বদলালাম, `stock` কেন বদলাল?" খুঁজতে এক ঘণ্টা। কম রাখুন, ছোট রাখুন, আর লিখে রাখুন।

## বলুন তো, trigger, না অন্য কিছু?

(ক) দাম শূন্যের বেশি। (খ) অর্ডার হলে SMS। (গ) `orders.total` যেন লাইনের যোগফলের সমান থাকে।

::: details উত্তর দেখুন
**ক: `CHECK`।** Trigger লাগে না।
**খ: trigger থেকে SMS নয়।** Outbox টেবিলে লিখুন, বাইরের কেউ পাঠাক। Transaction ফিরে গেলে SMS ফেরে না।
**গ: trigger মানানসই**, বা জমা না রেখে view। নকল রাখলে কাউকে তা মেলাতেই হবে।
:::

## সাধারণ ভুল

**১. `BEFORE` trigger-এ `RETURN NULL`।** মানে "এই সারিটি বাদ দাও", চুপচাপ! `BEFORE`-এ সবসময় `RETURN new` (বা `DELETE`-এ `old`)।

**২. Trigger আরেক trigger-কে ডাকে, সে প্রথমটিকে।** `stack depth limit exceeded`। একটি ঘটনা, একটি trigger।

**৩. `SECURITY DEFINER` অসাবধানে।** Function মালিকের ক্ষমতায় চলে। সঙ্গে `SET search_path = ''` না দিলে কেউ নিজের নকল টেবিল গছিয়ে দিতে পারে।

## পাঁচ লাইনে সারাংশ

1. Function হিসাব, trigger ঘণ্টা।
2. `IMMUTABLE`, `STABLE`, `VOLATILE`: সত্যি বলুন।
3. Audit আর `updated_at`-এ trigger দারুণ।
4. বাইরের কাজ trigger-এ নয়।
5. আগে constraint, তারপর trigger, কম আর ছোট।

## নিজেকে যাচাই করুন

**১. `AFTER` trigger-এ `new.price := 0` লিখলে কী হয়?**

::: details উত্তর
কিছুই না, সারি আগেই বসে গেছে। বদলাতে চাইলে `BEFORE`।
:::

**২. Function-এর code কোথায় থাকবে?**

::: details উত্তর
Git-এ, migration file হিসেবে, বাকি code-এর মতোই। Production-এ হাতে `CREATE OR REPLACE` করলে কেউ জানবে না কোনটি আসল।
:::

## হাতে-কলমে

`watched`-এর trigger-টি statement পর্যায়ে লিখুন, যাতে ৫০ হাজার সারি এক `INSERT`-এ audit হয়। সময় মেলান।

::: details সমাধান
```sql
CREATE FUNCTION write_audit_all() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO audit (target, did, after) SELECT TG_TABLE_NAME, TG_OP, to_jsonb(row) FROM fresh AS row;
  RETURN NULL;
END $$;
DROP TRIGGER watched_audit ON watched;
CREATE TRIGGER watched_audit AFTER INSERT ON watched REFERENCING NEW TABLE AS fresh
FOR EACH STATEMENT EXECUTE FUNCTION write_audit_all();
TRUNCATE audit;
\timing on
INSERT INTO watched SELECT n, n FROM generate_series(1, 50000) n;
\timing off
SELECT count(*) FROM audit;
```

```text [নমুনা আউটপুট]
CREATE FUNCTION
DROP TRIGGER
CREATE TRIGGER
TRUNCATE TABLE
Timing is on.
INSERT 0 50000
Time: 221.220 ms
Timing is off.
 count
-------
 50000
(1 row)
```

`fresh` একটি অস্থায়ী টেবিলের মতো, তাতে এই `INSERT`-এর সব নতুন সারি।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ক্যাশবাক্সের ঘণ্টা কেন app-এর code-এর চেয়ে ভরসার?
- তিন ধরনের প্রতিশ্রুতি (volatility) কী কী?
- Trigger থেকে SMS পাঠাবেন না কেন?
