# ১১. প্রশ্নের ভেতরে প্রশ্ন

> **এই অধ্যায় শেষে পারবেন:** এক query-র উত্তর আরেকটিতে ব্যবহার করতে, `IN`, `EXISTS` আর `LATERAL`-এর ঠিকটি বাছতে।
>
> **আগে জানা দরকার:** [JOIN](./joins), [LEFT JOIN](./outer-joins)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

"গড়ের চেয়ে দামি জিনিস কোনগুলো?" মামার প্রশ্ন। তুহিন আগে গড় বের করল: ৪০। কাগজে লিখল। তারপর তালিকা দেখল, ৪০-এর বেশি কোনগুলো।

দুটি প্রশ্ন, একটির উত্তর অন্যটির ভেতরে। কাগজের টুকরোটি বাদ দিলেই সেটি subquery।

## সহজ করে ভাবুন: উত্তরের আকার

ভেতরের প্রশ্নটি কী **আকারের** উত্তর দেয়, তা-ই ঠিক করে কোথায় বসবে:

| উত্তরের আকার | কোথায় বসে |
| --- | --- |
| একটি মান | যেখানে সংখ্যা বা লেখা বসে |
| এক ঘরের তালিকা | `IN (...)`, `= ANY (...)` |
| আছে কি নেই | `EXISTS (...)` |
| পুরো টেবিল | `FROM`-এ, একটি নামসহ |

## কোডে দেখি

### ১. একটি মান

```sql
SELECT name, price, price - (SELECT avg(price) FROM items)::int AS above
FROM items WHERE price > (SELECT avg(price) FROM items) ORDER BY price;
```

```text [আউটপুট]
    name     | price | above
-------------+-------+-------
 coffee      |    60 |    20
 mango juice |    70 |    30
 cake        |    80 |    40
(3 rows)
```

ভেতরেরটি একবারই চলে, কারণ বাইরের কোনো সারির ওপর নির্ভর করে না।

### ২. EXISTS: আছে কি?

"কারা কোনোদিন কফি নিয়েছেন?" Join দিয়ে, আর `EXISTS` দিয়ে:

```sql
SELECT g.name FROM guests g JOIN orders o ON o.guest_id = g.id
JOIN order_lines l ON l.order_id = o.id WHERE l.item_id = 3;

SELECT g.name FROM guests g WHERE EXISTS (
  SELECT 1 FROM orders o JOIN order_lines l ON l.order_id = o.id
  WHERE o.guest_id = g.id AND l.item_id = 3);
```

```text [আউটপুট]
 name
-------
 Bhola
 Bhola
(2 rows)

 name
-------
 Bhola
(1 row)
```

Bhola দুবার কফি নিয়েছেন, তাই join-এ দুবার এলেন। প্রশ্ন ছিল "কারা", "কতবার" নয়। `EXISTS` প্রথম মিলটি পেয়েই থামে, আর সারি কখনো বাড়ায় না।

**কৌশল:** অন্য টেবিলের কোনো ঘর **দেখাতে** হলে `JOIN`, শুধু **যাচাই** করতে হলে `EXISTS`।

### ৩. বাইরেরটির সঙ্গে বাঁধা: correlated

প্রতি `kind`-এর মধ্যে সবচেয়ে দামি:

```sql
SELECT kind, name, price FROM items AS outside
WHERE price = (SELECT max(price) FROM items WHERE kind = outside.kind);
```

```text [আউটপুট]
 kind  |    name     | price
-------+-------------+-------
 snack | cake        |    80
 drink | mango juice |    70
(2 rows)
```

ভেতরের প্রশ্নটি `outside.kind` দেখছে, মানে বাইরের প্রতি সারির জন্য নতুন প্রশ্ন। ছোট টেবিলে ঠিক, বড় টেবিলে index না থাকলে ধীর। একই কাজ [window function](./windows) একবার পড়েই করে।

### ৪. LATERAL: প্রত্যেকের জন্য সেরা দুটি

"প্রতি অতিথির **শেষ দুটি** অর্ডার।" `GROUP BY` পারে না (এক লাইন দেয়), `LIMIT 2` পারে না (সবার মিলিয়ে দুটি)। দরকার প্রতি সারির জন্য আলাদা `LIMIT`:

```sql
SELECT g.name, last.id, last.day
FROM guests g
CROSS JOIN LATERAL (
  SELECT id, day FROM orders o WHERE o.guest_id = g.id ORDER BY day DESC, id DESC LIMIT 2
) AS last
WHERE g.id <= 3 ORDER BY g.id, last.day DESC;
```

```text [আউটপুট]
 name  | id |    day
-------+----+------------
 Mitu  |  7 | 2026-04-03
 Mitu  |  4 | 2026-04-02
 Bhola |  8 | 2026-04-03
 Bhola |  2 | 2026-04-01
 Karim | 10 | 2026-04-04
 Karim |  5 | 2026-04-02
(6 rows)
```

`LATERAL` মানে "ডানের প্রশ্নটি বাঁয়ের সারি দেখতে পাবে"। Python-এ ভাবুন: `for guest in guests:` তারপর ভেতরে একটি query। অর্ডার না থাকা মানুষও রাখতে চাইলে `LEFT JOIN LATERAL (...) ON true`।

### ৫. FROM-এর ভেতরে: আগে গোটাও

```sql
SELECT avg(taka)::numeric(6,1) AS average_order, max(taka) AS biggest
FROM (SELECT order_id, sum(qty * price) AS taka FROM order_lines GROUP BY order_id) AS totals;
```

```text [আউটপুট]
 average_order | biggest
---------------+---------
          85.0 |     200
(1 row)
```

`avg(sum(...))` লেখা যায় না, কারণ ঢিবির ঢিবি এক ধাপে হয় না। দুই ধাপে হয়।

## বলুন তো, কী হবে?

```sql
SELECT name FROM guests WHERE id = (SELECT guest_id FROM orders WHERE day = '2026-04-02');
```

::: details উত্তর দেখুন
Error: `more than one row returned by a subquery used as an expression`। `=` একটি মান চায়, তিনটি এল। `IN` লিখুন। ভয়ের কথা: test-এর ছোট ডেটায় একটিই সারি থাকলে এটি **চলে**, production-এ একদিন ভাঙে।
:::

## সাধারণ ভুল

**১. `NOT IN (subquery)`।** `NULL` থাকলে সব হারায় ([অধ্যায় ৬](./nulls))। `NOT EXISTS`।

**২. ঘরের নাম ভুল, তবু চলল।** `WHERE id IN (SELECT guest_id FROM items)` চালালে error হওয়ার কথা, কারণ `items`-এ `guest_id` নেই। কিন্তু **বাইরের** টেবিলে ওই নাম থাকলে সেটিই ধরে নেয়, চুপচাপ, আর সব সারি মেলে। তাই subquery-তে সবসময় টেবিলের নাম লিখুন: `o.guest_id`।

**৩. পাঁচ তলা গভীর subquery।** চলবে, কিন্তু কেউ পড়তে পারবে না। পরের অধ্যায়ের `WITH` এর জন্যই।

## পাঁচ লাইনে সারাংশ

1. ভেতরের উত্তরের আকার দেখে জায়গা বাছুন।
2. দেখাতে `JOIN`, যাচাই করতে `EXISTS`।
3. বাইরের সারি দেখলে correlated, প্রতি সারিতে চলে।
4. প্রতিজনের সেরা n: `LATERAL`।
5. ভেতরের ঘরে সবসময় টেবিলের নাম।

## নিজেকে যাচাই করুন

**১. `EXISTS (SELECT 1 ...)`-এ `1` কেন? `SELECT *` দিলে ধীর?**

::: details উত্তর
না, একই। `EXISTS` শুধু দেখে সারি এল কি না, ঘরগুলো পড়েই না। `1` একটি রেওয়াজ: "মানটি নিয়ে মাথা ঘামাচ্ছি না।"
:::

**২. `IN` আর `EXISTS`-এর কোনটি দ্রুত?**

::: details উত্তর
আজকের PostgreSQL-এ সাধারণত একই, planner দুটিকেই semi join বানায়। যেটি পড়তে পরিষ্কার সেটি লিখুন। তফাত থাকে শুধু `NOT`-এর বেলায়, `NULL`-এর কারণে।
:::

## হাতে-কলমে

(১) যে অর্ডারগুলো গড় অর্ডারের চেয়ে বড়। (২) যাঁরা lemon tea নিয়েছেন, কিন্তু **কখনো** cake নেননি।

::: details সমাধান
```sql
WITH totals AS (SELECT order_id, sum(qty * price) AS taka FROM order_lines GROUP BY order_id)
SELECT * FROM totals WHERE taka > (SELECT avg(taka) FROM totals) ORDER BY order_id;

SELECT g.name FROM guests g
WHERE EXISTS (SELECT 1 FROM orders o JOIN order_lines l ON l.order_id = o.id WHERE o.guest_id = g.id AND l.item_id = 2)
  AND NOT EXISTS (SELECT 1 FROM orders o JOIN order_lines l ON l.order_id = o.id WHERE o.guest_id = g.id AND l.item_id = 6);
```

```text [আউটপুট]
 order_id | taka
----------+------
        4 |  105
        5 |   90
        8 |  150
       10 |  200
(4 rows)

 name
-------
 Nadia
(1 row)
```

Mitu বাদ, কারণ তিনি দুটিই নিয়েছেন। প্রথম সমাধানে `WITH` চুপিচুপি ঢুকে পড়েছে। পরের অধ্যায় সেটিই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- উত্তরের চার আকার আর তাদের জায়গা?
- কখন `JOIN` নয়, `EXISTS`?
- `LATERAL` ছাড়া "প্রতিজনের শেষ দুটি" কেন কঠিন?
