# ৪৩. Role, GRANT ও row level security

> **এই অধ্যায় শেষে পারবেন:** app-কে শুধু দরকারি ক্ষমতা দিতে, কে কোন **সারি** দেখবে তা database-এ বেঁধে দিতে, আর সাধারণ ফাঁকগুলো বন্ধ করতে।
>
> **আগে জানা দরকার:** [SQL injection](./from-app), [View](./views)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

রিনা সব কর্মচারীকে **মাস্টার চাবি** দিয়েছিলেন, ঝামেলা কম। একদিন একজনের চাবি হারাল। শুধু রান্নাঘর নয়, ক্যাশবাক্স, গুদাম, বাড়ির দরজা, সব খোলা।

এখন প্রত্যেকের চাবি আলাদা। রাঁধুনির চাবিতে ক্যাশবাক্স খোলে না। হারালে ক্ষতি **একটি ঘরের**।

## সহজ করে ভাবুন

বেশির ভাগ app চলে `postgres` superuser দিয়ে, মানে মাস্টার চাবি। এক জায়গায় injection হলেই সব শেষ। তিন স্তরের বেড়া:

| স্তর | প্রশ্ন | হাতিয়ার |
| --- | --- | --- |
| দরজা | কে ঢুকবে, কোথা থেকে | password, `pg_hba.conf`, TLS |
| ঘর | কোন টেবিলে কী করতে পারবে | `GRANT` |
| তাক | টেবিলের **কোন সারি** | row level security |

## কোডে দেখি

### ১. App-এর নিজের চাবি

```sql
CREATE ROLE app LOGIN PASSWORD 'app-secret';
GRANT SELECT ON items TO app;
GRANT SELECT, INSERT ON orders, order_lines TO app;

SET ROLE app;
SELECT count(*) FROM items;
UPDATE items SET price = 1;
SELECT * FROM guests;
DROP TABLE orders;
RESET ROLE;
```

```text [আউটপুট]
CREATE ROLE
GRANT
GRANT
SET
 count
-------
     7
(1 row)

ERROR:  permission denied for table items
ERROR:  permission denied for table guests
ERROR:  must be owner of table orders
RESET
```

`SET ROLE` দিয়ে একই জানালায় অন্যের চোখে দেখা যায়, পরীক্ষার জন্য দারুণ। এখন app-এ injection হলেও চোর দাম বদলাতে, অতিথি দেখতে বা টেবিল মুছতে পারবে না।

### ২. দল আর ভবিষ্যৎ

একজন একজন করে নয়, **দলকে** দিন। আর নতুন টেবিলও যেন পায়:

```sql
CREATE ROLE reader;
GRANT USAGE ON SCHEMA public TO reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO reader;

CREATE ROLE tuhin LOGIN PASSWORD 'change-me' IN ROLE reader;
CREATE TABLE tables_made_later (n int);
SELECT has_table_privilege('tuhin', 'tables_made_later', 'SELECT') AS can_read,
       has_table_privilege('tuhin', 'tables_made_later', 'INSERT') AS can_write;
```

```text [আউটপুট]
CREATE ROLE
GRANT
GRANT
ALTER DEFAULT PRIVILEGES
CREATE ROLE
CREATE TABLE
 can_read | can_write
----------+-----------
 t        | f
(1 row)
```

(`pg_read_all_data` নামে তৈরি একটি দলও আছে।)

কিছু ঘর লুকাতে চাইলে column ধরেও দেওয়া যায়: `GRANT SELECT (id, name) ON guests TO app`।

### ৩. Row level security: কোন সারি কার

এখন একটি SaaS: অনেক দোকান, এক টেবিল। প্রতিটি query-তে `WHERE shop_id = ...` লিখতে হবে। একজন একদিন ভুলবেনই। তাই নিয়মটি টেবিলের গায়ে:

```sql
CREATE TABLE sales (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, shop_id int NOT NULL, taka int NOT NULL);
INSERT INTO sales (shop_id, taka) VALUES (1, 100), (1, 150), (2, 900);
GRANT SELECT, INSERT, UPDATE, DELETE ON sales TO app;

ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_shop ON sales
  USING (shop_id = current_setting('app.shop_id')::int)
  WITH CHECK (shop_id = current_setting('app.shop_id')::int);

SET ROLE app;
BEGIN;
SET LOCAL app.shop_id = '1';
SELECT * FROM sales;
UPDATE sales SET taka = 0 WHERE shop_id = 2;
INSERT INTO sales (shop_id, taka) VALUES (2, 5);
ROLLBACK;
SELECT * FROM sales;
RESET ROLE;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 3
GRANT
ALTER TABLE
CREATE POLICY
SET
BEGIN
SET
 id | shop_id | taka
----+---------+------
  1 |       1 |  100
  2 |       1 |  150
(2 rows)

UPDATE 0
ERROR:  new row violates row-level security policy for table "sales"
ROLLBACK
ERROR:  invalid input syntax for type integer: ""
RESET
```

চারটি জিনিস ঘটল:

1. `WHERE` ছাড়াই শুধু নিজের দোকান।
2. অন্যের সারি `UPDATE` করতে গিয়ে ০টি, যেন সারিটি **নেই**।
3. অন্যের নামে `INSERT` আটকাল।
4. দোকান বলা না থাকলে কিছুই আসে না, error। ভুলে গেলে দরজা **বন্ধ**, খোলা নয়।

`SET LOCAL` transaction শেষে মুছে যায়, তাই pool-এর পরেরজন আগেরজনের দোকান পান না। Python থেকে: `db.execute("SELECT set_config('app.shop_id', %s, true)", [str(shop)])`।

### ৪. কাদের ওপর খাটে না

```sql
SELECT count(*) AS owner_sees FROM sales;
CREATE VIEW all_sales AS SELECT * FROM sales;
CREATE VIEW safe_sales WITH (security_invoker = true) AS SELECT * FROM sales;
GRANT SELECT ON all_sales, safe_sales TO app;
SET ROLE app;
SET app.shop_id = '1';
SELECT (SELECT count(*) FROM all_sales) AS through_view, (SELECT count(*) FROM safe_sales) AS through_safe_view;
RESET ROLE;
```

```text [আউটপুট]
 owner_sees
------------
          3
(1 row)

CREATE VIEW
CREATE VIEW
GRANT
SET
SET
 through_view | through_safe_view
--------------+-------------------
            3 |                 2
(1 row)

RESET
```

**Superuser আর টেবিলের মালিক সব দেখেন।** তাই app কখনো মালিক হবে না: migration চালাবে এক role, app আরেক। আর সাধারণ view চলে **মালিকের** চোখে, তাই ফাঁক! `security_invoker = true` দিলে যিনি ডাকছেন তাঁর চোখে।

## দরজার তালিকা

- Database-এর port ইন্টারনেটে **খোলা নয়**। শুধু app-এর network থেকে।
- `pg_hba.conf`-এ `scram-sha-256`, কখনো দূর থেকে `trust` নয়। (পুরোনো MD5 password-এ PG 18 থেকেই সতর্কবার্তা আসে।)
- দূরের সংযোগে TLS, আর client-এ `sslmode=verify-full`। শুধু `require` server-এর পরিচয় যাচাই করে না।
- Password repo-তে নয়, আর মাঝে মাঝে বদলান।
- Backup file-ও database। সেটিও বন্ধ ঘরে, encrypt করে।

মানুষের password নিজের টেবিলে রাখলে **কখনো** সোজা লিখবেন না, `argon2`-র মতো ধীর hash। আর কার্ড নম্বর? রাখবেনই না, payment company রাখুক।

## বলুন তো, কত ক্ষমতা?

(ক) রিপোর্টের tool। (খ) Migration। (গ) প্রতি রাতে পুরোনো log মোছার script।

::: details উত্তর দেখুন
**ক:** `reader`, সঙ্গে `statement_timeout`, আর পারলে replica-তে।
**খ:** টেবিলের মালিক role, শুধু deploy-এর সময় ব্যবহার।
**গ:** শুধু ওই log টেবিলে `SELECT, DELETE`। তারিখ ধরে বাছতে `SELECT`-ও লাগে।
:::

## সাধারণ ভুল

**১. "পরে ঠিক করব" বলে app-এ `postgres` user।** পরে কেউ ঠিক করে না। প্রথম দিনেই দুটি role।

**২. RLS-এর ঘরে index না দেওয়া।** নিয়মটি প্রতি query-তে একটি লুকানো `WHERE`। `(shop_id, ...)` দিয়ে index শুরু করুন।

**৩. `GRANT ALL`।** এতে `TRUNCATE`-ও আছে, আর `TRUNCATE` RLS মানে না।

## পাঁচ লাইনে সারাংশ

1. যার যতটুকু লাগে, ততটুকু চাবি।
2. App মালিক নয়, superuser তো নয়ই।
3. দলকে দিন, মানুষকে দলে নিন।
4. অনেক দোকানের টেবিলে RLS, `SET LOCAL` দিয়ে।
5. View-তে `security_invoker`।

## নিজেকে যাচাই করুন

**১. RLS থাকলে app-এ `WHERE shop_id` লেখা বাদ?**

::: details উত্তর
লিখুন তবু, পড়তে পরিষ্কার আর planner-এর জন্যও ভালো। RLS হলো সেই দিনের জন্য, যেদিন কেউ ভুলবে।
:::

**২. RLS-এ আটকানো সারি কি সত্যিই পুরোপুরি অদৃশ্য?**

::: details উত্তর
পুরোপুরি নয়। যেমন email-এ সবার জন্য এক `UNIQUE` থাকলে, "এটি আগে থেকেই আছে" error দেখে অন্য দোকানের তথ্য আঁচ করা যায়। Unique-ও দোকান ধরে দিন: `UNIQUE (shop_id, email)`।
:::

## হাতে-কলমে

তুহিনকে এমন ক্ষমতা দিন, যাতে তিনি `guests`-এর নাম দেখেন কিন্তু এলাকা নয়, আর শুধু Mirpur-এর অতিথিদের। তিনটি query দিয়ে প্রমাণ করুন।

::: details সমাধান
```sql
REVOKE reader FROM tuhin;
GRANT USAGE ON SCHEMA public TO tuhin;
GRANT SELECT (id, name) ON guests TO tuhin;
ALTER TABLE guests ENABLE ROW LEVEL SECURITY;
CREATE POLICY only_mirpur ON guests FOR SELECT TO tuhin USING (area = 'Mirpur');

SET ROLE tuhin;
SELECT name FROM guests;
SELECT area FROM guests;
SELECT * FROM guests;
RESET ROLE;
```

```text [আউটপুট]
REVOKE ROLE
GRANT
GRANT
ALTER TABLE
CREATE POLICY
SET
 name
-------
 Mitu
 Karim
(2 rows)

ERROR:  permission denied for table guests
ERROR:  permission denied for table guests
RESET
```

নিয়মে `area` ব্যবহার হলো, অথচ তুহিন নিজে সেটি পড়তে পারেন না। তবু তিনি জানেন সবাই Mirpur-এর! কী ফাঁস হচ্ছে, সেটি ভাবা মানুষের কাজ।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- মাস্টার চাবির গল্পে ক্ষতিটা কোথায়?
- RLS কাদের ওপর খাটে না?
- `SET`-এর বদলে `SET LOCAL` কেন?
