# ৬৪. SQL interview: ১২টি সমস্যা

> **এই অধ্যায় শেষে পারবেন:** interview-তে সবচেয়ে বেশি আসা ১২ ধরনের SQL সমস্যা চিনতে, আর প্রতিটির একটি পরিষ্কার সমাধান মুখে বলতে বলতে লিখতে।
>
> **আগে জানা দরকার:** Part 1 আর 2
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

মিতু interview-তে। প্রশ্ন শুনেই তিনি লেখা শুরু করলেন না। বললেন, "তিনটি জিনিস জেনে নিই। সমান হলে কী চাই? `NULL` থাকতে পারে? যাঁর কিছু নেই, তাঁকে দেখাব?"

Interviewer হাসলেন। অর্ধেক নম্বর তিনি তখনই পেয়ে গেছেন।

## সহজ করে ভাবুন: পাঁচ ধাপ

**১. ফল কেমন দেখাবে, দুই সারি হাতে লিখুন** → **২. এক সারি মানে কী (grain)** → **৩. কোন টেবিল, কীভাবে জোড়া** → **৪. ধাপে ধাপে `WITH`** → **৫. ফাঁদ: সমান, `NULL`, খালি, দুবার গোনা**

প্রতিটি নিজে চেষ্টা করুন, **তারপর** খুলুন। সময় ১০ মিনিট করে।

## ১২টি সমস্যা

### ১. দ্বিতীয় সর্বোচ্চ

সবচেয়ে দামির **পরের** দামটি কত? একাধিক জিনিসের একই দাম হতে পারে।

::: details সমাধান
```sql
SELECT max(price) AS second FROM items WHERE price < (SELECT max(price) FROM items);
SELECT name, price FROM (SELECT name, price, dense_rank() OVER (ORDER BY price DESC) AS place FROM items) ranked WHERE place = 2;
```

```text [আউটপুট]
 second
--------
     70
(1 row)

    name     | price
-------------+-------
 mango juice |    70
(1 row)
```

দ্বিতীয়টি "N-তম"-ও পারে। `row_number` নয় `dense_rank`, কারণ দুটি জিনিস সমান দামি হলে দুটিই প্রথম।
:::

### ২. প্রতি দলে সেরা এক

প্রতি ধরনে (`kind`) সবচেয়ে দামি জিনিসটি।

::: details সমাধান
```sql
SELECT DISTINCT ON (kind) kind, name, price FROM items ORDER BY kind, price DESC, name;
SELECT kind, name, price FROM (SELECT *, row_number() OVER (PARTITION BY kind ORDER BY price DESC, name) AS place FROM items) x WHERE place = 1 ORDER BY kind;
```

```text [আউটপুট]
 kind  |    name     | price
-------+-------------+-------
 drink | mango juice |    70
 snack | cake        |    80
(2 rows)

 kind  |    name     | price
-------+-------------+-------
 drink | mango juice |    70
 snack | cake        |    80
(2 rows)
```

প্রথমটি শুধু PostgreSQL-এ, দ্বিতীয়টি সবখানে, আর `place <= 3` লিখলেই সেরা তিন।
:::

### ৩. যাঁরা কখনো করেননি

কোনোদিন অর্ডার করেননি, এমন অতিথি।

::: details সমাধান
```sql
SELECT name FROM guests g WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.guest_id = g.id);
SELECT count(*) AS with_not_in FROM guests WHERE id NOT IN (SELECT guest_id FROM orders);
```

```text [আউটপুট]
 name
-------
 Salma
(1 row)

 with_not_in
-------------
           0
(1 row)
```

দ্বিতীয়টি ফাঁদ: `guest_id`-তে একটি `NULL` থাকলেই `NOT IN` শূন্য দেয়। এটি বলতে পারাই আসল নম্বর।
:::

### ৪. নকল সারি মোছা

একই নামের কয়েকটি সারি, প্রথমটি রেখে বাকিগুলো মুছুন।

::: details সমাধান
```sql
CREATE TEMP TABLE emails (id int, email text);
INSERT INTO emails VALUES (1, 'a@x.com'), (2, 'b@x.com'), (3, 'a@x.com'), (4, 'a@x.com');
DELETE FROM emails later USING emails earlier WHERE later.email = earlier.email AND later.id > earlier.id;
SELECT * FROM emails ORDER BY id;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 4
DELETE 2
 id |  email
----+---------
  1 | a@x.com
  2 | b@x.com
(2 rows)
```

তারপর নিজে থেকে বলুন: "আর যেন না হয়, তাই `UNIQUE (email)`।"
:::

### ৫. চলতি যোগফল

প্রতিদিনের বিক্রি, আর সেদিন পর্যন্ত মোট।

::: details সমাধান
```sql
SELECT day, sum(qty * price) AS taka, sum(sum(qty * price)) OVER (ORDER BY day) AS so_far
FROM orders JOIN order_lines ON order_id = id WHERE status = 'paid' GROUP BY day ORDER BY day;
```

```text [আউটপুট]
    day     | taka | so_far
------------+------+--------
 2026-04-01 |  155 |    155
 2026-04-02 |  195 |    350
 2026-04-03 |  170 |    520
 2026-04-04 |   50 |    570
(4 rows)
```

`sum(sum(...))` অদ্ভুত দেখায়: ভেতরেরটি `GROUP BY`-এর, বাইরেরটি window-র, আর window চলে গোনার পরে।
:::

### ৬. একটানা দিন (gaps and islands)

কে টানা কতদিন এসেছেন, সবচেয়ে লম্বা ধারা কত?

::: details সমাধান
```sql
CREATE TEMP TABLE visits (name text, day date);
INSERT INTO visits VALUES ('Mitu', '2026-04-01'), ('Mitu', '2026-04-02'), ('Mitu', '2026-04-03'), ('Mitu', '2026-04-07'), ('Karim', '2026-04-02'), ('Karim', '2026-04-04');
WITH marked AS (
  SELECT name, day, day - row_number() OVER (PARTITION BY name ORDER BY day)::int AS island FROM (SELECT DISTINCT name, day FROM visits) v
), streaks AS (
  SELECT name, min(day) AS from_day, count(*) AS days FROM marked GROUP BY name, island
)
SELECT DISTINCT ON (name) name, from_day, days FROM streaks ORDER BY name, days DESC, from_day;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 6
 name  |  from_day  | days
-------+------------+------
 Karim | 2026-04-02 |    1
 Mitu  | 2026-04-01 |    3
(2 rows)
```

কৌশল: টানা দিনে তারিখও এক বাড়ে, ক্রমিকও এক বাড়ে। **বিয়োগফল একই থাকে**। ফাঁক পড়লেই বদলায়। `DISTINCT` জরুরি, এক দিনে দুবার এলে হিসাব ভাঙে।
:::

### ৭. মধ্যমা (median)

খাবারের মাঝের দাম।

::: details সমাধান
```sql
SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY price) AS median, round(avg(price), 1) AS average FROM items;
SELECT avg(price)::int AS by_hand FROM (SELECT price, row_number() OVER (ORDER BY price) AS n, count(*) OVER () AS total FROM items) x
WHERE n IN ((total + 1) / 2, (total + 2) / 2);
```

```text [আউটপুট]
 median | average
--------+---------
     25 |    40.0
(1 row)

 by_hand
---------
      25
(1 row)
```

হাতে লেখাটি জোড় আর বিজোড় দুটিতেই চলে, পূর্ণসংখ্যার ভাগের জোরে।
:::

### ৮. সারি থেকে কলাম (pivot)

প্রতি দিন এক সারি, পাশে `paid`, `due`, `cancelled`-এর সংখ্যা।

::: details সমাধান
```sql
SELECT day, count(*) FILTER (WHERE status = 'paid') AS paid, count(*) FILTER (WHERE status = 'due') AS due, count(*) FILTER (WHERE status = 'cancelled') AS cancelled
FROM orders GROUP BY day ORDER BY day;
```

```text [আউটপুট]
    day     | paid | due | cancelled
------------+------+-----+-----------
 2026-04-01 |    3 |   0 |         0
 2026-04-02 |    2 |   0 |         1
 2026-04-03 |    2 |   0 |         0
 2026-04-04 |    1 |   1 |         0
(4 rows)
```

`FILTER` না থাকলে (MySQL): `sum(CASE WHEN status = 'paid' THEN 1 ELSE 0 END)`।
:::

### ৯. আগেরটির সঙ্গে তুলনা

আগের অর্ডারের দিনের চেয়ে বেশি বিক্রি হয়েছে, এমন দিনগুলো।

::: details সমাধান
```sql
WITH daily AS (SELECT day, sum(qty * price) AS taka FROM orders JOIN order_lines ON order_id = id WHERE status <> 'cancelled' GROUP BY day)
SELECT * FROM (SELECT day, taka, lag(taka) OVER (ORDER BY day) AS before FROM daily) x WHERE taka > before ORDER BY day;
```

```text [আউটপুট]
    day     | taka | before
------------+------+--------
 2026-04-02 |  195 |    155
 2026-04-04 |  250 |    170
(2 rows)
```

`WHERE`-এ সরাসরি `lag()` লেখা যায় না, window চলে `WHERE`-এর পরে। তাই একটি বাইরের খাম। আর জিজ্ঞেস করুন: "আগের **দিন**, না আগের **খোলা** দিন?"
:::

### ১০. গাছ ধরে হাঁটা

কর্মচারী আর তাঁর ওপরের জন। রিনার নিচে (সরাসরি বা ঘুরে) কতজন?

::: details সমাধান
```sql
CREATE TEMP TABLE staff (name text PRIMARY KEY, boss text);
INSERT INTO staff VALUES ('Rina', NULL), ('Mitu', 'Rina'), ('Tuhin', 'Rina'), ('Rafi', 'Mitu'), ('Karim', 'Rafi');
WITH RECURSIVE under AS (
  SELECT name, 1 AS depth FROM staff WHERE boss = 'Rina'
  UNION ALL
  SELECT s.name, depth + 1 FROM staff s JOIN under ON s.boss = under.name
)
SELECT name, depth FROM under ORDER BY depth, name;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 5
 name  | depth
-------+-------
 Mitu  |     1
 Tuhin |     1
 Rafi  |     2
 Karim |     3
(4 rows)
```

চক্রের ভয় থাকলে `CYCLE name SET looped USING path` যোগ করুন।
:::

### ১১. একসাথে সবচেয়ে বেশি কতজন

ঢোকা আর বেরোনোর সময় আছে। সবচেয়ে ভিড়ের মুহূর্তে কতজন?

::: details সমাধান
```sql
CREATE TEMP TABLE stays (name text, came time, went time);
INSERT INTO stays VALUES ('Mitu', '10:00', '11:00'), ('Karim', '10:30', '12:00'), ('Bhola', '10:45', '10:50'), ('Tuhin', '11:00', '11:30');
WITH moments AS (SELECT came AS at, 1 AS change FROM stays UNION ALL SELECT went, -1 FROM stays)
SELECT at, sum(change) OVER (ORDER BY at, change) AS inside FROM moments ORDER BY inside DESC, at LIMIT 1;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 4
    at    | inside
----------+--------
 10:45:00 |      3
(1 row)
```

ঢোকা +১, বেরোনো -১, চলতি যোগফল। একই মুহূর্তে একজন বেরোলেন আরেকজন ঢুকলেন হলে আগে -১ (তাই `ORDER BY at, change`)। কোনটি আগে, জিজ্ঞেস করে নিন।
:::

### ১২. সব কটি কিনেছেন যিনি

যে অতিথি **প্রতিটি** `snack` অন্তত একবার কিনেছেন।

::: details সমাধান
```sql
SELECT g.name FROM guests g
JOIN orders o ON o.guest_id = g.id JOIN order_lines l ON l.order_id = o.id JOIN items i ON i.id = l.item_id
WHERE i.kind = 'snack'
GROUP BY g.id HAVING count(DISTINCT i.id) = (SELECT count(*) FROM items WHERE kind = 'snack');
SELECT g.name, count(DISTINCT i.id) AS kinds FROM guests g
JOIN orders o ON o.guest_id = g.id JOIN order_lines l ON l.order_id = o.id JOIN items i ON i.id = l.item_id
WHERE i.kind = 'snack' GROUP BY g.id ORDER BY kinds DESC, g.name;
```

```text [আউটপুট]
 name
------
(0 rows)

 name  | kinds
-------+-------
 Karim |     2
 Mitu  |     2
 Bhola |     1
 Tuhin |     1
(4 rows)
```

উত্তর **কেউ না**। খালি ফল পেলে থামবেন না, দ্বিতীয় query-র মতো একটি ধাপ খুলে দেখান: তিন রকম snack আছে, সবচেয়ে বেশি কেউ কিনেছেন দুই রকম। তাই খালিটাই ঠিক উত্তর, ভুল query নয়।
:::

## কোন কথায় কোন হাতিয়ার

| প্রশ্নে থাকলে | ভাবুন |
| --- | --- |
| "প্রতি ... এ সেরা N" | `row_number() OVER (PARTITION BY ...)` |
| "কখনো ... করেননি" | `NOT EXISTS` |
| "টানা", "একটানা" | তারিখ বিয়োগ `row_number` |
| "আগের তুলনায়" | `lag` |
| "এ পর্যন্ত মোট" | `sum() OVER (ORDER BY ...)` |
| "একসাথে কতজন" | +১, -১, চলতি যোগফল |
| "সব কটি" | `HAVING count(DISTINCT ...) = ` |
| "নিচের সবাই" | `WITH RECURSIVE` |

## বলুন তো, কোন ধরন?

"যে অতিথিরা গত ৩ মাসের **প্রতি** মাসে অন্তত একবার এসেছেন।"

::: details উত্তর দেখুন
"সব কটি" ধরন (১২): গত ৩ মাসে ছেঁকে, `HAVING count(DISTINCT date_trunc('month', day)) = 3`। অনেকে একে "টানা" (৬) ভেবে জটিল করেন। আগে সবচেয়ে সোজা ধরনটি খুঁজুন।
:::

## সাধারণ ভুল

**১. চুপচাপ লেখা।** তিনি আপনার **চিন্তা** দেখতে চান। মুখে বলুন, "প্রথমে প্রতিদিনের যোগ, তারপর তুলনা।"

**২. একটি বিশাল query।** ভুল খুঁজতে পারবেন না। `WITH` দিয়ে ছোট ধাপ, নাম দিয়ে।

**৩. শেষে পরীক্ষা না করা।** খালি টেবিল, সমান মান, `NULL`: এই তিনটি মুখে চালিয়ে দেখান।

## পাঁচ লাইনে সারাংশ

1. আগে প্রশ্ন করুন: সমান, `NULL`, খালি।
2. এক সারি মানে কী, বলে নিন।
3. ধরনটি চিনুন, তারপর হাতিয়ার।
4. `WITH` দিয়ে ধাপে ধাপে, মুখে বলতে বলতে।
5. শেষে নিজেই ভাঙার চেষ্টা করুন।

## নিজেকে যাচাই করুন

**১. `rank`, `dense_rank`, `row_number`: ১০০, ১০০, ৯০-এ কে কী দেয়?**

::: details উত্তর
`rank`: ১, ১, **৩**। `dense_rank`: ১, ১, **২**। `row_number`: ১, ২, ৩ (সমানদের মধ্যে ক্রম এলোমেলো, তাই ক্রমে আরেকটি ঘর দিন)।
:::

**২. "এই query দ্রুত করুন" বললে প্রথম কথা কী?**

::: details উত্তর
"আগে `EXPLAIN (ANALYZE, BUFFERS)` দেখি।" তারপর কত সারি, কোন index আছে, কতবার চলে। আন্দাজে index-এর নাম বলা নয় ([অধ্যায় ৩১](./slow-queries))।
:::

## হাতে-কলমে

শেষ একটি: প্রতিটি অতিথির জন্য "প্রথম অর্ডার থেকে দ্বিতীয় অর্ডার পর্যন্ত কত দিন"। একবারই এলে `NULL`, কখনো না এলে বাদ।

::: details সমাধান
```sql
WITH numbered AS (
  SELECT guest_id, day, row_number() OVER (PARTITION BY guest_id ORDER BY day, id) AS n FROM orders WHERE guest_id IS NOT NULL
)
SELECT g.name, max(day) FILTER (WHERE n = 2) - max(day) FILTER (WHERE n = 1) AS days_between
FROM numbered JOIN guests g ON g.id = guest_id GROUP BY g.id ORDER BY days_between NULLS LAST, g.name;
```

```text [আউটপুট]
 name  | days_between
-------+--------------
 Mitu  |            1
 Bhola |            2
 Karim |            2
 Nadia |
 Tuhin |
(5 rows)
```

তিনটি ধরন এক প্রশ্নে: ক্রমিক, pivot, আর `NULL`-এর ভাবনা।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- লেখার আগে কোন তিনটি প্রশ্ন?
- "টানা দিন"-এর কৌশলটি কেন কাজ করে?
- `NOT IN`-এর ফাঁদ কী?
