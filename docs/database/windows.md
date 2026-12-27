# ১৩. Window function: সারি না হারিয়ে হিসাব

> **এই অধ্যায় শেষে পারবেন:** ক্রম (rank), চলমান যোগফল, আগের সারির সঙ্গে তুলনা আর "প্রতি দলে সেরা n" এক query-তে করতে।
>
> **আগে জানা দরকার:** [GROUP BY](./group-by), [WITH](./cte)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

ভোলা কাকা জিজ্ঞেস করলেন, "আজ পর্যন্ত মোট কত হলো, প্রতিদিন পাশে লিখে দাও।" তুহিন `GROUP BY` দিয়ে মোট বের করল: একটি সংখ্যা। কিন্তু কাকা চান **প্রতিটি দিন থাকবে**, পাশে সেদিন পর্যন্ত যোগফল।

`GROUP BY` রসিদ ঢিবি করে রসিদ হারায়। এখানে রসিদ হারানো চলবে না।

## সহজ করে ভাবুন: জানালা দিয়ে পাশের সারি দেখা

প্রতি সারি নিজের জায়গায় দাঁড়িয়ে একটি **জানালা** দিয়ে আশপাশের সারি দেখে, হিসাব করে, আর উত্তরটি নিজের পাশে লেখে।

```text
হিসাব(...) OVER (PARTITION BY কাদের সঙ্গে  ORDER BY কোন ক্রমে)
```

- `PARTITION BY`: কোন দলের সারি দেখব (না দিলে সবাই)।
- `ORDER BY`: কোন ক্রমে। দিলে জানালা হয় "শুরু থেকে আমার পর্যন্ত"।

## কোডে দেখি

প্রথমে প্রতি অর্ডারের মোট একটি view-তে রাখি, যেন বারবার লিখতে না হয়:

```sql
CREATE VIEW totals AS
SELECT o.id, o.guest_id, o.day, sum(l.qty * l.price)::int AS taka
FROM orders o JOIN order_lines l ON l.order_id = o.id
WHERE o.status <> 'cancelled' GROUP BY o.id;
```

### ১. চলমান যোগফল

```sql
SELECT day, sum(taka) AS today, sum(sum(taka)) OVER (ORDER BY day) AS so_far
FROM totals GROUP BY day ORDER BY day;
```

```text [আউটপুট]
    day     | today | so_far
------------+-------+--------
 2026-04-01 |   155 |    155
 2026-04-02 |   195 |    350
 2026-04-03 |   170 |    520
 2026-04-04 |   250 |    770
(4 rows)
```

`sum(sum(taka))` দেখে ভয় নেই: ভেতরেরটি দিনের ঢিবি, বাইরেরটি জানালা। জানালা চলে `GROUP BY`-এর **পরে**।

### ২. ক্রম: তিন রকম

```sql
SELECT order_id, item_id, qty,
       row_number() OVER w, rank() OVER w, dense_rank() OVER w
FROM order_lines WHERE order_id >= 7
WINDOW w AS (ORDER BY qty DESC) ORDER BY qty DESC, order_id, item_id;
```

```text [আউটপুট]
 order_id | item_id | qty | row_number | rank | dense_rank
----------+---------+-----+------------+------+------------
        8 |       3 |   2 |          1 |    1 |          1
        8 |       5 |   2 |          2 |    1 |          1
        9 |       2 |   2 |          3 |    1 |          1
       10 |       1 |   2 |          4 |    1 |          1
       10 |       6 |   2 |          5 |    1 |          1
        7 |       1 |   1 |          6 |    6 |          2
(6 rows)
```

সমান হলে তফাত: `row_number` তবু আলাদা নম্বর দেয় (কে আগে, তা ভাগ্য), `rank` সমানদের একই দেয় আর পরে **লাফ** দেয় (দুজন প্রথম হলে কেউ দ্বিতীয় নেই), `dense_rank` লাফ দেয় না।

### ৩. প্রতি দলে সেরা দুটি

```sql
SELECT kind, name, price FROM (
  SELECT *, row_number() OVER (PARTITION BY kind ORDER BY price DESC, id) AS place FROM items
) AS ranked
WHERE place <= 2 ORDER BY kind, place;
```

```text [আউটপুট]
 kind  |    name     | price
-------+-------------+-------
 drink | mango juice |    70
 drink | coffee      |    60
 snack | cake        |    80
 snack | bun         |    15
(4 rows)
```

`WHERE place <= 2` সোজা লেখা যায় না, কারণ `WHERE` জানালার আগে চলে। তাই এক ধাপ বাইরে।

### ৪. আগের সারির সঙ্গে: lag

প্রতি অতিথির দুই অর্ডারের মাঝে কত দিন?

```sql
SELECT g.name, o.day, o.day - lag(o.day) OVER (PARTITION BY o.guest_id ORDER BY o.day, o.id) AS days_since
FROM orders o JOIN guests g ON g.id = o.guest_id
WHERE g.id <= 3 ORDER BY g.id, o.day;
```

```text [আউটপুট]
 name  |    day     | days_since
-------+------------+------------
 Mitu  | 2026-04-01 |
 Mitu  | 2026-04-02 |          1
 Mitu  | 2026-04-03 |          1
 Bhola | 2026-04-01 |
 Bhola | 2026-04-03 |          2
 Karim | 2026-04-02 |
 Karim | 2026-04-04 |          2
(7 rows)
```

প্রথম অর্ডারের আগে কিছু নেই, তাই ফাঁকা। `lead` পরেরটি দেখে।

মাঝে মাপ না থাকলে শেষ জানা মানটি ধরে রাখা (PostgreSQL 19 থেকে `IGNORE NULLS`):

```sql
SELECT hour, degrees, coalesce(degrees, lag(degrees) IGNORE NULLS OVER (ORDER BY hour)) AS filled
FROM (VALUES (8, 90), (9, NULL), (10, NULL), (11, 85)) AS kettle(hour, degrees);
```

```text [আউটপুট]
 hour | degrees | filled
------+---------+--------
    8 |      90 |     90
    9 |         |     90
   10 |         |     90
   11 |      85 |     85
(4 rows)
```

### ৫. জানালার মাপ: চলমান গড়

শেষ তিন অর্ডারের গড়, আর মোটের কত শতাংশ:

```sql
SELECT id, taka,
       round(avg(taka) OVER (ORDER BY id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)) AS last_three,
       round(100.0 * taka / sum(taka) OVER (), 1) AS percent
FROM totals ORDER BY id;
```

```text [আউটপুট]
 id | taka | last_three | percent
----+------+------------+---------
  1 |   60 |         60 |     7.8
  2 |   60 |         60 |     7.8
  3 |   35 |         52 |     4.5
  4 |  105 |         67 |    13.6
  5 |   90 |         77 |    11.7
  7 |   20 |         72 |     2.6
  8 |  150 |         87 |    19.5
  9 |   50 |         73 |     6.5
 10 |  200 |        133 |    26.0
(9 rows)
```

`OVER ()` খালি মানে জানালা পুরো দেয়াল জুড়ে: সবাইকে দেখা যায়।

## বলুন তো, কেন একই?

`ORDER BY day` দিয়ে চলমান যোগফল নিলে একই দিনের তিনটি অর্ডারের পাশে **একই** যোগফল আসে, ধাপে ধাপে বাড়ে না। কেন?

::: details উত্তর দেখুন
ডিফল্ট জানালা হলো `RANGE`: "আমার **সমান** ক্রমের সবাইসহ"। এক দিনের সবাই সমান, তাই সবাই একসাথে ঢোকে। ধাপে ধাপে চাইলে ক্রমটি অনন্য করুন (`ORDER BY day, id`) বা `ROWS` লিখুন।
:::

## সাধারণ ভুল

**১. `last_value` সবসময় নিজের মান দেয়।** কারণ জানালা শেষ হয় নিজের সারিতেই। উল্টো সাজিয়ে `first_value` নিন, বা জানালা বড় করুন: `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`।

**২. "সেরা একটি" চাইতে `rank`।** সমান হলে দুটি আসবে। একটিই চাইলে `row_number`, আর শেষে `id`।

**৩. `OVER`-এর `ORDER BY`-কে ফলের ক্রম ভাবা।** সেটি শুধু জানালার ক্রম। ফলের জন্য শেষে আলাদা `ORDER BY`।

## পাঁচ লাইনে সারাংশ

1. Window হিসাব করে, সারি রাখে।
2. `PARTITION BY` দল, `ORDER BY` ক্রম, `ROWS` মাপ।
3. প্রতি দলে সেরা n: `row_number`, তারপর বাইরে ছাঁকা।
4. `lag` আর `lead` পাশের সারি আনে।
5. জানালা চলে `WHERE` আর `GROUP BY`-এর পরে।

## নিজেকে যাচাই করুন

**১. একই জিনিস দুবার ঢুকে গেছে। একটি রেখে বাকিগুলো মুছবেন কীভাবে?**

::: details উত্তর
`row_number() OVER (PARTITION BY name ORDER BY id)` নিয়ে যাদের নম্বর ১-এর বেশি তাদের `id` ধরে `DELETE`। তারপর `UNIQUE` বসান, যেন আর না হয়।
:::

**২. "প্রতিজনের শেষ অর্ডার" তিনভাবে করা যায়। কোন তিন?**

::: details উত্তর
`DISTINCT ON` (ছোট, শুধু PostgreSQL), `row_number() = 1` (সব database-এ), `LATERAL ... LIMIT 1` (মানুষ কম, অর্ডার বেশি, আর index থাকলে সবচেয়ে দ্রুত)।
:::

## হাতে-কলমে

প্রতি দিনের বিক্রি, আগের দিনের চেয়ে কত **শতাংশ** বাড়ল বা কমল, আর দিনটি বিক্রিতে কত নম্বর।

::: details সমাধান
```sql
WITH days AS (SELECT day, sum(taka) AS taka FROM totals GROUP BY day)
SELECT day, taka,
       round(100.0 * (taka - lag(taka) OVER (ORDER BY day)) / lag(taka) OVER (ORDER BY day)) AS change,
       rank() OVER (ORDER BY taka DESC) AS place
FROM days ORDER BY day;
```

```text [আউটপুট]
    day     | taka | change | place
------------+------+--------+-------
 2026-04-01 |  155 |        |     4
 2026-04-02 |  195 |     26 |     2
 2026-04-03 |  170 |    -13 |     3
 2026-04-04 |  250 |     47 |     1
(4 rows)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `GROUP BY` আর window-র মূল তফাত?
- `rank`, `dense_rank`, `row_number` সমান হলে কে কী করে?
- `WHERE place <= 2` সোজা লেখা যায় না কেন?
