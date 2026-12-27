# ২০. ইচ্ছা করে copy রাখা

> **এই অধ্যায় শেষে পারবেন:** কখন নিয়ম ভেঙে একই তথ্য দুবার রাখা লাভজনক তা মেপে বলতে, আর copy-টি যেন মিথ্যা না হয় তার ব্যবস্থা করতে।
>
> **আগে জানা দরকার:** [Normalization](./normalization)
>
> **শুরু:** `play big`

## গল্প দিয়ে শুরু

মিতু জিজ্ঞেস করেন, "আমার মোট কত জমল?" প্রতিবার রিনা সব রসিদ খুঁজে যোগ করেন। দিনে একবার হলে ঠিক আছে। এখন সবাই **প্রতি ঘণ্টায়** জিজ্ঞেস করে।

রিনা মিতুর কার্ডের কোণায় পেন্সিলে লিখলেন: "মোট ১৮৫"। এবার উত্তর এক সেকেন্ডে। কিন্তু নতুন একটি দায়িত্ব জন্মাল: **প্রতি অর্ডারে** কোণাটি বদলাতে হবে। একবার ভুললেই মিথ্যা।

## সহজ করে ভাবুন: কোণার পেন্সিল

Copy রাখা মানে একটি বিনিময়:

| পেলেন | দিলেন |
| --- | --- |
| পড়া দ্রুত | লেখা ধীর |
| সহজ query | copy ঠিক রাখার code |
| | একদিন না মেলার ঝুঁকি |

তাই তিনটি প্রশ্ন, **তিনটিরই** উত্তর "হ্যাঁ" হলে তবে:

1. পড়া কি **সত্যিই** ধীর? (মেপেছেন?)
2. Index দিয়ে হয় না?
3. পড়া কি লেখার চেয়ে **অনেক** বেশি?

## কোডে দেখি

### ১. আগে মাপুন, আর index দিন

```sql
\timing on
SELECT sum(total) FROM orders WHERE guest_id = 7920 AND status = 'paid';
CREATE INDEX ON orders (guest_id);
SELECT sum(total) FROM orders WHERE guest_id = 7920 AND status = 'paid';
\timing off
```

```text [নমুনা আউটপুট]
Timing is on.
 sum
------
 8830
(1 row)

Time: 24.299 ms
CREATE INDEX
Time: 267.804 ms
 sum
------
 8830
(1 row)

Time: 0.466 ms
Timing is off.
```

দশ লাখ অর্ডার, তবু index-এর পরে এক মিলিসেকেন্ডেরও কম। বেশির ভাগ "copy রাখতে হবে" এখানেই শেষ, কারণ একজনের অর্ডার মাত্র কয়েকটি।

### ২. যেখানে index-ও পারে না

"সবচেয়ে বেশি খরচ করা দশজন" সব অর্ডার ছাড়া বলা যায় না:

```sql
SELECT guest_id, sum(total) AS spent FROM orders WHERE status = 'paid' GROUP BY guest_id ORDER BY spent DESC, guest_id LIMIT 3;
```

```text [আউটপুট]
 guest_id |  spent
----------+---------
        1 | 1525296
        2 |  625041
        3 |  469803
(3 rows)
```

Home page-এ প্রতি দর্শকের জন্য এটি চালানো যায় না। এবার copy-র পালা।

### ৩. পাশে মোট, একই transaction-এ

```sql
CREATE TABLE guest_totals (guest_id int PRIMARY KEY REFERENCES guests, spent bigint NOT NULL, orders int NOT NULL);
INSERT INTO guest_totals SELECT guest_id, sum(total), count(*) FROM orders WHERE status = 'paid' GROUP BY guest_id;
CREATE INDEX ON guest_totals (spent DESC);
SELECT * FROM guest_totals ORDER BY spent DESC, guest_id LIMIT 3;

BEGIN;
INSERT INTO orders VALUES (1000001, 1, '2026-10-01', 'paid', 500);
INSERT INTO guest_totals VALUES (1, 500, 1)
  ON CONFLICT (guest_id) DO UPDATE SET spent = guest_totals.spent + excluded.spent, orders = guest_totals.orders + 1;
COMMIT;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 99755
CREATE INDEX
 guest_id |  spent  | orders
----------+---------+--------
        1 | 1525296 |   3020
        2 |  625041 |   1222
        3 |  469803 |    957
(3 rows)

BEGIN
INSERT 0 1
INSERT 0 1
COMMIT
```

দুটি লেখা **এক** transaction-এ, তাই অর্ডার ঢুকে মোট না বাড়া অসম্ভব। `spent + 500` লেখা, app-এ যোগ করে বসানো নয়, নইলে [lost update](./why-database)।

### ৪. নিজের ঘর থেকেই হিসাব: generated column

Copy যদি **একই সারির** ঘর থেকে হয়, database নিজেই ঠিক রাখে, ভুল হওয়া অসম্ভব:

```sql
ALTER TABLE guests ADD COLUMN email_domain text GENERATED ALWAYS AS (split_part(email, '@', 2)) STORED;
ALTER TABLE orders ADD COLUMN with_vat numeric GENERATED ALWAYS AS (total * 1.05) VIRTUAL;
SELECT id, email_domain FROM guests WHERE id = 1;
SELECT id, total, with_vat FROM orders WHERE id = 1;
UPDATE orders SET with_vat = 1 WHERE id = 1;
```

```text [আউটপুট]
ALTER TABLE
ALTER TABLE
 id | email_domain
----+--------------
  1 | example.com
(1 row)

 id | total | with_vat
----+-------+----------
  1 |   969 |  1017.45
(1 row)

ERROR:  column "with_vat" can only be updated to DEFAULT
DETAIL:  Column "with_vat" is a generated column.
```

`STORED` লেখার সময় হিসাব করে রেখে দেয়, `VIRTUAL` (PostgreSQL 18 থেকে, আর সেটিই ডিফল্ট) পড়ার সময় হিসাব করে, জায়গা নেয় না।

### ৫. মিলিয়ে দেখার script

Copy থাকলে তার পাহারাও থাকবে, প্রতি রাতে একবার:

```sql
UPDATE guest_totals SET spent = spent - 10 WHERE guest_id = 5;    -- somebody's bug
WITH truth AS (SELECT guest_id, sum(total) AS spent FROM orders WHERE status = 'paid' GROUP BY guest_id)
SELECT coalesce(t.guest_id, c.guest_id) AS guest, t.spent AS truth, c.spent AS copy
FROM truth t FULL JOIN guest_totals c USING (guest_id) WHERE t.spent IS DISTINCT FROM c.spent;
```

```text [আউটপুট]
UPDATE 1
 guest | truth  |  copy
-------+--------+--------
     5 | 339354 | 339344
(1 row)
```

একজন ধরা পড়লেন। **আসলটি** সবসময় `orders`। Copy ভাঙলে আসল থেকে আবার বানানো যায়, উল্টোটি নয়।

## বলুন তো, copy, না আলাদা তথ্য?

(ক) `order_lines.price`। (খ) `orders.guest_name`, যেন join না লাগে। (গ) `posts.comment_count`।

::: details উত্তর দেখুন
**ক: আলাদা তথ্য** ([আগের অধ্যায়](./normalization))।
**খ: copy, আর সাধারণত অকারণ।** চাবি ধরে একটি join প্রায় বিনামূল্যে। তবে "রসিদে সেদিনের নাম থাকতে হবে" আইন হলে সেটি আলাদা তথ্য।
**গ: copy, আর প্রায়ই লাভের।** তালিকায় ৫০টি post-এর পাশে সংখ্যা চাই, মন্তব্য বাড়ে ধীরে, পড়া হয় হাজারবার।
:::

## সাধারণ ভুল

**১. শুরু থেকেই copy, "scale-এর জন্য"।** যে সমস্যা নেই তার দাম আজ থেকে দিচ্ছেন।

**২. Copy ঠিক রাখার code পাঁচ জায়গায়।** একটি ভুলবেই। এক function-এ রাখুন, বা [trigger](./functions)-এ।

**৩. একটি জনপ্রিয় সারির counter।** ভাইরাল post-এ সেকেন্ডে হাজার মন্তব্য একই `comment_count` সারিতে লাইনে দাঁড়ায় ([lock](./locks))। তখন counter-টি ১০টি সারিতে ভাগ করুন, পড়ার সময় যোগ।

## পাঁচ লাইনে সারাংশ

1. Copy মানে দ্রুত পড়া, ধীর লেখা, আর একটি দায়িত্ব।
2. আগে মাপুন, তারপর index, তারপর copy।
3. আসল আর copy এক transaction-এ বদলান।
4. একই সারির হিসাব: generated column।
5. রাতে মিলিয়ে দেখুন, আসলটি কোনটি তা লিখে রাখুন।

## নিজেকে যাচাই করুন

**১. একটু পুরোনো মোট চললে সহজতর পথ আছে?**

::: details উত্তর
আছে: [materialized view](./views), প্রতি ঘণ্টায় নতুন করে। Code প্রায় নেই, দাম হলো এক ঘণ্টা পুরোনো সংখ্যা। "কতটা পুরোনো চলবে?" প্রশ্নটিই পথ বেছে দেয়।
:::

**২. Status `paid` থেকে `cancelled` হলে `guest_totals`-এর কী করবেন?**

::: details উত্তর
কমাতে হবে, একই transaction-এ। এ জন্যই copy কঠিন: `INSERT` মনে থাকে, `UPDATE` আর `DELETE` ভোলা হয়। হাতে-কলমে দেখুন।
:::

## হাতে-কলমে

`cancel(order_id)`-এর SQL লিখুন: অর্ডার বাতিল করবে, মোট কমাবে, আর দুবার চালালেও একবারই কমাবে।

::: details সমাধান
```sql
UPDATE guest_totals SET spent = (SELECT sum(total) FROM orders WHERE status = 'paid' AND guest_id = 5) WHERE guest_id = 5;   -- repair first

PREPARE cancel(int) AS
WITH changed AS (
  UPDATE orders SET status = 'cancelled' WHERE id = $1 AND status = 'paid' RETURNING guest_id, total
)
UPDATE guest_totals t SET spent = t.spent - c.total, orders = t.orders - 1 FROM changed c WHERE t.guest_id = c.guest_id
RETURNING old.spent AS before, new.spent AS after;

EXECUTE cancel(1000001);
EXECUTE cancel(1000001);
```

```text [আউটপুট]
UPDATE 1
PREPARE
 before  |  after
---------+---------
 1525796 | 1525296
(1 row)

UPDATE 1
 before | after
--------+-------
(0 rows)

UPDATE 0
```

`AND status = 'paid'` দ্বিতীয়বার কাউকে পায় না, তাই কিছুই কমে না।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Copy রাখার আগের তিন প্রশ্ন?
- `STORED` আর `VIRTUAL`-এর তফাত?
- কেন প্রতি রাতে মেলানো দরকার, আর কোনটিকে সত্য ধরবেন?
