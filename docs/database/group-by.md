# ৮. গোনা ও যোগ: GROUP BY

> **এই অধ্যায় শেষে পারবেন:** "প্রতি দিনে কত", "প্রতি জিনিসে কত" ধরনের প্রশ্নের উত্তর এক query-তে দিতে, আর `WHERE` ও `HAVING`-এর তফাত ধরতে।
>
> **আগে জানা দরকার:** [SELECT](./select), [NULL](./nulls)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

মাস শেষে রিনা এক গাদা রসিদ নিয়ে বসলেন। প্রথমে তারিখ ধরে আলাদা আলাদা **ঢিবি** করলেন। তারপর প্রতিটি ঢিবি গুনে একটি কাগজে লিখলেন: "১ তারিখ: ৩টি, ২ তারিখ: ৩টি..."

দশটি রসিদ থেকে চারটি লাইন। এই ঢিবি করাটাই `GROUP BY`।

## সহজ করে ভাবুন: ঢিবি, তারপর এক লাইন

```mermaid
flowchart TD
  A[সব সারি] --> B["WHERE: কিছু ফেলে দাও"] --> C["GROUP BY: ঢিবি করো"] --> D["HAVING: কিছু ঢিবি ফেলে দাও"] --> E["SELECT: ঢিবি প্রতি এক লাইন"]
```

নিয়মটি একটিই: ঢিবি হওয়ার পরে আলাদা রসিদ আর **নেই**। প্রতি ঢিবি থেকে শুধু দুই রকম কথা বলা যায়: যা ধরে ঢিবি করেছেন, আর পুরো ঢিবির হিসাব (`count`, `sum`, `avg`, `min`, `max`)।

## কোডে দেখি

### ১. প্রতি দিনে কত

```sql
SELECT day, count(*) AS orders FROM orders GROUP BY day ORDER BY day;
SELECT item_id, sum(qty) AS sold, sum(qty * price) AS taka FROM order_lines GROUP BY item_id ORDER BY taka DESC;
```

```text [আউটপুট]
    day     | orders
------------+--------
 2026-04-01 |      3
 2026-04-02 |      3
 2026-04-03 |      2
 2026-04-04 |      2
(4 rows)

 item_id | sold | taka
---------+------+------
       6 |    4 |  320
       3 |    3 |  180
       1 |    9 |  180
       2 |    3 |   75
       4 |    5 |   50
       5 |    3 |   45
(6 rows)
```

৭ নম্বর জিনিস (mango juice) তালিকায় নেই। যার কোনো সারি নেই, তার ঢিবিও নেই। "শূন্য"-সহ দেখাতে লাগে [LEFT JOIN](./outer-joins)।

### ২. বিখ্যাত error-টি

```sql
SELECT day, status, count(*) FROM orders GROUP BY day;
```

```text [আউটপুট]
ERROR:  column "orders.status" must appear in the GROUP BY clause or be used in an aggregate function
LINE 1: SELECT day, status, count(*) FROM orders GROUP BY day;
                    ^
```

২ তারিখের ঢিবিতে `paid`-ও আছে, `cancelled`-ও। এক লাইনে কোনটি লিখবে? হয় `status`-ও ঢিবির ভাগে আনুন, নয় তার হিসাব চান। (পুরোনো MySQL যেকোনো একটি বসিয়ে দিত, চুপচাপ। Error-ই ভালো।)

### ৩. WHERE আগে, HAVING পরে

"বাতিল বাদে, যে দিনগুলোয় অন্তত তিনটি অর্ডার":

```sql
SELECT day, count(*) AS orders FROM orders
WHERE status <> 'cancelled'
GROUP BY day HAVING count(*) >= 3 ORDER BY day;
```

```text [আউটপুট]
    day     | orders
------------+--------
 2026-04-01 |      3
(1 row)
```

`WHERE` একটি **রসিদ** দেখে, `HAVING` একটি **ঢিবি** দেখে। রসিদ দেখেই যা ফেলা যায়, তা `WHERE`-এ ফেলুন, কম ঢিবি করতে হবে।

### ৪. এক সারিতে কয়েক রকম গোনা: FILTER

```sql
SELECT count(*) AS total,
       count(*) FILTER (WHERE status = 'paid') AS paid,
       count(*) FILTER (WHERE status = 'due') AS due,
       count(DISTINCT guest_id) AS guests,
       string_agg(DISTINCT status, ', ') AS kinds
FROM orders;
```

```text [আউটপুট]
 total | paid | due | guests |        kinds
-------+------+-----+--------+----------------------
    10 |    8 |   1 |      5 | cancelled, due, paid
(1 row)
```

তিনটি আলাদা query-র বদলে একবার পড়েই সব। আর `count(DISTINCT ...)` একই জনকে একবার গোনে।

### ৫. মোট যোগফলের সারি: ROLLUP

```sql
SELECT coalesce(day::text, 'all days') AS day, coalesce(status, 'all') AS status, count(*)
FROM orders WHERE day <= '2026-04-02'
GROUP BY ROLLUP (day, status) ORDER BY orders.day NULLS LAST, orders.status NULLS LAST;
```

```text [আউটপুট]
    day     |  status   | count
------------+-----------+-------
 2026-04-01 | paid      |     3
 2026-04-01 | all       |     3
 2026-04-02 | cancelled |     1
 2026-04-02 | paid      |     2
 2026-04-02 | all       |     3
 all days   | all       |     6
(6 rows)
```

প্রতি দিনের পরে সেই দিনের মোট, শেষে সব মিলিয়ে। Excel-এর "Subtotal"।

## বলুন তো, কয় সারি?

```sql
SELECT count(*) FROM orders WHERE day = '2030-01-01';
SELECT day, count(*) FROM orders WHERE day = '2030-01-01' GROUP BY day;
```

::: details উত্তর দেখুন
প্রথমটি **এক** সারি, মান ০। `GROUP BY` না থাকলে পুরোটা একটিই ঢিবি, খালি হলেও। দ্বিতীয়টি **শূন্য** সারি: কোনো ঢিবি তৈরিই হয়নি। App-এ দ্বিতীয়টির প্রথম সারি পড়তে গেলেই ভাঙবে।
:::

## সাধারণ ভুল

**১. গড়ের গড়।** সোমবার ১ জন ১০০ টাকা, মঙ্গলবার ৯৯ জন ১০ টাকা করে। দুই দিনের গড়ের গড় ৫৫, আসল গড় প্রায় ১১। মূল সারি থেকেই গড় করুন, বা যোগফল আর সংখ্যা আলাদা রাখুন।

**২. `count(*)`-এর জায়গায় `count(ঘর)`।** `NULL` বাদ পড়ে। কখনো সেটিই চান, কখনো ভুল।

**৩. নাম ধরে ঢিবি।** দুজন `Salma` এক ঢিবিতে মিশে যাবেন। `GROUP BY guests.id` লিখুন, তাতে PostgreSQL ওই টেবিলের বাকি ঘরগুলোও দেখাতে দেয়, কারণ primary key ধরলে সারি একটিই।

## পাঁচ লাইনে সারাংশ

1. `GROUP BY` ঢিবি করে, প্রতি ঢিবিতে এক লাইন।
2. `SELECT`-এ শুধু ঢিবির চাবি আর হিসাব।
3. `WHERE` সারি ছাঁকে, `HAVING` ঢিবি ছাঁকে।
4. `FILTER` এক পড়ায় কয়েক রকম গোনে।
5. যার সারি নেই, তার ঢিবিও নেই।

## নিজেকে যাচাই করুন

**১. `HAVING day > '2026-04-02'` চলবে?**

::: details উত্তর
চলবে, কারণ `day` ঢিবির চাবি। কিন্তু লেখা উচিত `WHERE`-এ: আগে ছাঁকলে কম কাজ, আর পড়তেও পরিষ্কার। `HAVING` রাখুন শুধু `count` বা `sum`-এর শর্তে।
:::

**২. সবচেয়ে বেশি অর্ডার কোন দিনে, শুধু সেই দিনটি চাই। কীভাবে?**

::: details উত্তর
`GROUP BY day ORDER BY count(*) DESC LIMIT 1`। কিন্তু দুই দিন সমান হলে একটি হারায়, তখন `FETCH FIRST 1 ROW WITH TIES`।
:::

## হাতে-কলমে

`order_lines` থেকে: (১) প্রতি অর্ডারের মোট টাকা, শুধু ১০০ টাকার বেশি যেগুলো। (২) প্রতি জিনিসের সবচেয়ে বড় `qty`, আর কয়টি অর্ডারে এসেছে।

::: details সমাধান
```sql
SELECT order_id, sum(qty * price) AS taka FROM order_lines GROUP BY order_id HAVING sum(qty * price) > 100 ORDER BY taka DESC;
SELECT item_id, max(qty) AS most, count(*) AS orders FROM order_lines GROUP BY item_id ORDER BY item_id;
```

```text [আউটপুট]
 order_id | taka
----------+------
       10 |  200
        8 |  150
        4 |  105
(3 rows)

 item_id | most | orders
---------+------+--------
       1 |    3 |      5
       2 |    2 |      2
       3 |    2 |      2
       4 |    3 |      2
       5 |    2 |      2
       6 |    2 |      3
(6 rows)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ঢিবি থেকে কোন দুই রকম কথা বলা যায়?
- `WHERE` আর `HAVING`-এর তফাত রসিদ আর ঢিবি দিয়ে বলুন।
- গড়ের গড় কেন ভুল?
