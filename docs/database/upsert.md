# ১৫. থাকলে বদলাও: UPSERT ও MERGE

> **এই অধ্যায় শেষে পারবেন:** "থাকলে বদলাও, না থাকলে ঢোকাও" এক নিরাপদ query-তে লিখতে, আর পুরো একটি তালিকা আরেকটির সঙ্গে মিলিয়ে দিতে।
>
> **আগে জানা দরকার:** [INSERT, UPDATE](./changing-data)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

গুদামের খাতায় দুধ ঢুকল। তুহিন খুঁজল "milk" আছে কি না। নেই দেখে নতুন লাইন লিখল। ঠিক সেই মুহূর্তে রাফিও খুঁজেছে, সে-ও দেখেছে নেই, সে-ও লিখেছে। এখন দুটি "milk", দুটিরই অর্ধেক হিসাব।

**দেখা আর লেখার মাঝের ফাঁকটি**ই সমস্যা। কাজটি এক শ্বাসে করতে হবে।

## সহজ করে ভাবুন: এক শ্বাসে

| দুই শ্বাসে (ভুল) | এক শ্বাসে |
| --- | --- |
| আছে কি? → না → ঢোকাও | "ঢোকাও। কেউ থাকলে বরং এটি করো।" |

এক শ্বাসের জন্য database-কে জানতে হবে "একই" মানে কী। তাই লাগবে একটি **UNIQUE** নিয়ম।

## কোডে দেখি

### ১. ON CONFLICT DO UPDATE

```sql
CREATE TABLE stock (item text PRIMARY KEY, qty int NOT NULL, updated int NOT NULL DEFAULT 1);
INSERT INTO stock (item, qty) VALUES ('milk', 10);

INSERT INTO stock (item, qty) VALUES ('milk', 5), ('sugar', 8)
ON CONFLICT (item) DO UPDATE
SET qty = stock.qty + excluded.qty, updated = stock.updated + 1
RETURNING item, qty, updated;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 1
 item  | qty | updated
-------+-----+---------
 milk  |  15 |       2
 sugar |   8 |       1
(2 rows)

INSERT 0 2
```

`stock.qty` হলো যা **ছিল**, `excluded.qty` যা **ঢুকতে চেয়েছিল** (ঢুকতে না পেরে বাদ পড়া সারিটি)। দুধ ১৫ হলো, চিনি নতুন।

### ২. DO NOTHING, আর একটি পুরোনো বিরক্তি

"Tag-টি বানাও, থাকলে থাক, কিন্তু `id` আমাকে দাও":

```sql
CREATE TABLE tags (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL UNIQUE);
INSERT INTO tags (name) VALUES ('hot') RETURNING id, name;
INSERT INTO tags (name) VALUES ('hot') ON CONFLICT (name) DO NOTHING RETURNING id, name;
INSERT INTO tags (name) VALUES ('hot'), ('cold') ON CONFLICT (name) DO SELECT RETURNING id, name;
```

```text [আউটপুট]
CREATE TABLE
 id | name
----+------
  1 | hot
(1 row)

INSERT 0 1
 id | name
----+------
(0 rows)

INSERT 0 0
 id | name
----+------
  1 | hot
  4 | cold
(2 rows)

INSERT 0 2
```

`DO NOTHING` থাকলে কিছুই ফেরত দেয় না, `id`-টিও না। `DO SELECT` (PostgreSQL 19 থেকে) আগেরটিকেই ফেরত দেয়। পুরোনো version-এ একটি অকাজের `DO UPDATE SET name = excluded.name` দিয়ে কাজ চালানো হতো, দাম: প্রতিবার একটি অকারণ লেখা।

`cold`-এর `id` খেয়াল করুন, ২ নয়। আটকে যাওয়া চেষ্টাগুলোও নম্বর খেয়ে ফেলেছে।

### ৩. শুধু নতুন হলে

দাম আসে দুই জায়গা থেকে, কখনো পুরোনো খবর পরে পৌঁছায়। পুরোনো যেন নতুনকে না মোছে:

```sql
CREATE TABLE prices (item text PRIMARY KEY, price int NOT NULL, at timestamptz NOT NULL);
INSERT INTO prices VALUES ('milk', 95, '2026-04-02 10:00+06');
INSERT INTO prices VALUES ('milk', 90, '2026-04-01 10:00+06')
ON CONFLICT (item) DO UPDATE SET price = excluded.price, at = excluded.at
WHERE excluded.at > prices.at;
SELECT item, price FROM prices;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 1
INSERT 0 0
 item | price
------+-------
 milk |    95
(1 row)
```

`INSERT 0 0`: পুরোনো খবরটি চুপচাপ ফিরে গেল।

### ৪. MERGE: পুরো তালিকা মেলানো

সরবরাহকারী নতুন তালিকা পাঠালেন। যা আছে তার দাম বদলাও, নতুন ঢোকাও, আর যা তালিকায় নেই তা **শূন্য** করো:

```sql
CREATE TABLE incoming (item text PRIMARY KEY, qty int NOT NULL);
INSERT INTO incoming VALUES ('milk', 20), ('ginger', 4);

MERGE INTO stock AS s USING incoming AS n ON n.item = s.item
WHEN MATCHED AND s.qty <> n.qty THEN UPDATE SET qty = n.qty
WHEN NOT MATCHED THEN INSERT (item, qty) VALUES (n.item, n.qty)
WHEN NOT MATCHED BY SOURCE THEN UPDATE SET qty = 0
RETURNING merge_action(), s.item, old.qty AS before, new.qty AS after;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 2
 merge_action |  item  | before | after
--------------+--------+--------+-------
 UPDATE       | milk   |     15 |    20
 INSERT       | ginger |        |     4
 UPDATE       | sugar  |      8 |     0
(3 rows)

MERGE 3
```

তিন দিকের মিল এক query-তে, আর কী হলো তার তালিকাও।

## বলুন তো, কোনটি?

একসাথে শত শত request একটি গণনা বাড়াচ্ছে, "না থাকলে বানাও"। `MERGE`, না `INSERT ... ON CONFLICT`?

::: details উত্তর দেখুন
**`ON CONFLICT`।** সেটি একসাথে অনেকের জন্যই বানানো: সবসময় হয় ঢোকে, নয় বদলায়। `MERGE` আগে মিল **দেখে**, পরে কাজ করে, তাই একই মুহূর্তে দুজন "নেই" দেখলে একজন `unique violation` পেতে পারেন। `MERGE` রাখুন এক জায়গা থেকে চলা বড় মেলানোর কাজে।
:::

## সাধারণ ভুল

**১. UNIQUE ছাড়া `ON CONFLICT`।** `there is no unique or exclusion constraint matching the ON CONFLICT specification`। নিয়মটি না থাকলে "একই" কথাটির মানেই নেই।

**২. এক `INSERT`-এ একই চাবি দুবার।** `ON CONFLICT DO UPDATE command cannot affect row a second time`। আগে `GROUP BY` দিয়ে গুটিয়ে নিন।

**৩. সব ঘর `excluded` দিয়ে ঢেকে দেওয়া।** নতুন সারিতে ফোন না থাকলে পুরোনো ফোনটিও মুছবে। `phone = coalesce(excluded.phone, contacts.phone)`।

## পাঁচ লাইনে সারাংশ

1. "আগে দেখো, পরে লেখো" দুজন হলে ভাঙে।
2. `ON CONFLICT (চাবি)` এক শ্বাসে, `UNIQUE` লাগবেই।
3. `excluded` হলো যে সারিটি ঢুকতে চেয়েছিল।
4. পুরোনো খবর ঠেকাতে `WHERE excluded.at > ...`।
5. পুরো তালিকা মেলাতে `MERGE`।

## নিজেকে যাচাই করুন

**১. Email-এ বড় হাত ছোট হাত মিলিয়ে `ON CONFLICT` করবেন কীভাবে?**

::: details উত্তর
`CREATE UNIQUE INDEX ON users (lower(email))`, তারপর `ON CONFLICT (lower(email))`। নিয়মটি যে রূপে, conflict-ও সেই রূপে লিখতে হয়।
:::

**২. RETURNING দেখে কীভাবে বুঝবেন সারিটি নতুন ঢুকল, না বদলাল?**

::: details উত্তর
`old` দিয়ে: `RETURNING old.item IS NULL AS is_new`। নতুন হলে আগের কিছু নেই। (PostgreSQL 18 থেকে।)
:::

## হাতে-কলমে

`visits(guest text, day date, times int)` টেবিলে একজনের এক দিনে একটিই সারি থাকবে। তিনবার এলে `times` হবে ৩। প্রতিবার জানান, আজ প্রথম এলেন কি না।

::: details সমাধান
```sql
CREATE TABLE visits (guest text, day date, times int NOT NULL DEFAULT 1, PRIMARY KEY (guest, day));
INSERT INTO visits (guest, day) VALUES ('Mitu', '2026-04-01') ON CONFLICT (guest, day) DO UPDATE SET times = visits.times + 1 RETURNING times, old.guest IS NULL AS first_today;
INSERT INTO visits (guest, day) VALUES ('Mitu', '2026-04-01') ON CONFLICT (guest, day) DO UPDATE SET times = visits.times + 1 RETURNING times, old.guest IS NULL AS first_today;
```

```text [আউটপুট]
CREATE TABLE
 times | first_today
-------+-------------
     1 | t
(1 row)

INSERT 0 1
 times | first_today
-------+-------------
     2 | f
(1 row)

INSERT 0 1
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দেখা আর লেখার মাঝের ফাঁকে কী ঘটতে পারে?
- `excluded` কী?
- `MERGE` আর `ON CONFLICT` কোনটি কখন?
