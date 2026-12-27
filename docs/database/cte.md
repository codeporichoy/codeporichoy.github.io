# ১২. WITH: ধাপে ধাপে, আর recursion

> **এই অধ্যায় শেষে পারবেন:** লম্বা query-কে নাম দেওয়া ধাপে ভাঙতে, আর গাছের মতো ডেটা (কে কার অধীনে, কিসের ভেতরে কী) এক query-তে হাঁটতে।
>
> **আগে জানা দরকার:** [Subquery](./subqueries)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

রিনা রান্নার নিয়ম লেখেন এভাবে: "প্রথমে আদা বাটো। এর নাম **আদা-বাটা**। তারপর দুধ জ্বাল দাও, এর নাম **ঘন দুধ**। শেষে আদা-বাটা আর ঘন দুধ মেশাও।"

মামা লেখেন: "যে দুধ জ্বাল দেওয়া হয়েছে তাতে যে আদা বাটা হয়েছে তা মেশাও।" একই চা, কিন্তু পড়তে গিয়ে মাথা ঘোরে। Subquery-র ভেতরে subquery হলো মামার রান্না। `WITH` হলো রিনার।

## সহজ করে ভাবুন: ধাপের নাম

```sql [চালাবেন না]
WITH step_one AS (SELECT ...),
     step_two AS (SELECT ... FROM step_one)
SELECT ... FROM step_two;
```

প্রতি ধাপ একটি ছোট, অস্থায়ী টেবিলের মতো। শুধু এই query-তেই বাঁচে। পোশাকি নাম **common table expression**, ছোট করে CTE।

## কোডে দেখি

### ১. ধাপে ধাপে

"প্রত্যেক অতিথি গড়ে প্রতি অর্ডারে কত খরচ করেন, আর সবার গড়ের চেয়ে বেশি না কম?"

```sql
WITH order_totals AS (
  SELECT o.id, o.guest_id, sum(l.qty * l.price) AS taka
  FROM orders o JOIN order_lines l ON l.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.id
), per_guest AS (
  SELECT guest_id, count(*) AS orders, avg(taka) AS average FROM order_totals GROUP BY guest_id
)
SELECT g.name, p.orders, round(p.average) AS average,
       CASE WHEN p.average > (SELECT avg(taka) FROM order_totals) THEN 'above' ELSE 'below' END AS side
FROM per_guest p JOIN guests g ON g.id = p.guest_id
ORDER BY average DESC;
```

```text [আউটপুট]
 name  | orders | average | side
-------+--------+---------+-------
 Karim |      2 |     145 | above
 Bhola |      2 |     105 | above
 Mitu  |      3 |      62 | below
 Nadia |      1 |      50 | below
(4 rows)
```

`order_totals` দুবার ব্যবহার হলো, একবার লেখা। আর ভুল খুঁজতে হলে যেকোনো ধাপে থেমে `SELECT * FROM order_totals` দিয়ে দেখা যায়।

### ২. বদলানো আর দেখা, এক query-তে

পুরোনো অর্ডার আলাদা খাতায় সরানো, মাঝখানে কিছু হারানোর সুযোগ ছাড়া:

```sql
CREATE TABLE cancelled_lines (LIKE order_lines);
WITH moved AS (
  DELETE FROM order_lines l USING orders o
  WHERE o.id = l.order_id AND o.status = 'cancelled'
  RETURNING l.*
)
INSERT INTO cancelled_lines SELECT * FROM moved RETURNING *;
```

```text [আউটপুট]
CREATE TABLE
 order_id | item_id | qty | price
----------+---------+-----+-------
        6 |       6 |   1 |    80
(1 row)

INSERT 0 1
```

হয় দুটিই হলো, নয় একটিও না।

### ৩. Recursion: গাছ হাঁটা

মেনুর ভাগ, ভাগের ভেতরে ভাগ:

```sql
CREATE TABLE menu (id int PRIMARY KEY, name text NOT NULL, parent int REFERENCES menu);
INSERT INTO menu VALUES (1, 'Menu', NULL), (2, 'Drinks', 1), (3, 'Snacks', 1), (4, 'Hot', 2), (5, 'Cold', 2), (6, 'Milk tea', 4), (7, 'Coffee', 4), (8, 'Juice', 5), (9, 'Cake', 3);

WITH RECURSIVE tree AS (
  SELECT id, name, 0 AS depth, name AS path FROM menu WHERE parent IS NULL     -- where we start
  UNION ALL
  SELECT m.id, m.name, t.depth + 1, t.path || ' > ' || m.name                  -- one step further
  FROM menu m JOIN tree t ON m.parent = t.id
)
SELECT repeat('  ', depth) || name AS menu, path FROM tree ORDER BY path;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 9
      menu      |              path
----------------+--------------------------------
 Menu           | Menu
   Drinks       | Menu > Drinks
     Cold       | Menu > Drinks > Cold
       Juice    | Menu > Drinks > Cold > Juice
     Hot        | Menu > Drinks > Hot
       Coffee   | Menu > Drinks > Hot > Coffee
       Milk tea | Menu > Drinks > Hot > Milk tea
   Snacks       | Menu > Snacks
     Cake       | Menu > Snacks > Cake
(9 rows)
```

কীভাবে চলে, তা ঢেউ দিয়ে ভাবুন:

**১. শুরু:** Menu → **২. প্রথম ঢেউ:** Drinks, Snacks → **৩. দ্বিতীয়:** Hot, Cold, Cake → **৪. তৃতীয়:** Milk tea, Coffee, Juice → **৫. নতুন কেউ নেই, থামো**

প্রতি ঢেউ শুধু **আগের ঢেউয়ের** সারিগুলো দেখে।

### ৪. চক্র: যে গাছ নিজের লেজ কামড়ায়

ভুল করে Menu-কে Hot-এর নিচে বসালে হাঁটা কোনোদিন থামবে না। PostgreSQL-কে চক্র ধরতে বলুন:

```sql
UPDATE menu SET parent = 4 WHERE id = 1;
WITH RECURSIVE walk AS (
  SELECT id, name, parent FROM menu WHERE id = 6
  UNION ALL
  SELECT m.id, m.name, m.parent FROM menu m JOIN walk w ON m.id = w.parent
) CYCLE id SET looped USING trail
SELECT name, looped, trail FROM walk;
```

```text [আউটপুট]
UPDATE 1
   name   | looped |         trail
----------+--------+-----------------------
 Milk tea | f      | {(6)}
 Hot      | f      | {(6),(4)}
 Drinks   | f      | {(6),(4),(2)}
 Menu     | f      | {(6),(4),(2),(1)}
 Hot      | t      | {(6),(4),(2),(1),(4)}
(5 rows)
```

Milk tea থেকে ওপরে উঠতে উঠতে আবার Hot-এ ফিরল, `looped` সত্যি হলো, আর থামল। `CYCLE` না দিলে query চলতেই থাকত, disk ভরে না যাওয়া পর্যন্ত।

## বলুন তো, WITH কি query-কে দ্রুত করে?

::: details উত্তর দেখুন
সাধারণত না, ধীরও না। একবার ব্যবহৃত CTE-কে PostgreSQL (১২ থেকে) ভেতরে মিশিয়ে ফেলে, যেন subquery লিখেছেন। দুবার ব্যবহার হলে একবার হিসাব করে রেখে দেয়। ইচ্ছা জোর করে বলা যায়: `AS MATERIALIZED` বা `AS NOT MATERIALIZED`। `WITH` লিখুন **মানুষের** জন্য।
:::

## সাধারণ ভুল

**১. Recursion-এ `UNION ALL`-এর বদলে কিছু না ভেবে `UNION`।** `UNION` হুবহু একই সারি বাদ দেয়, তাই কিছু চক্র থামে। কিন্তু `depth` ঘর থাকলে প্রতি সারি আলাদা, থামে না। ভরসা করুন `CYCLE`-এ।

**২. একই টেবিল বদলে ওই query-তেই আবার পড়া।** `WITH x AS (UPDATE ...) SELECT * FROM সেই টেবিল` দেখায় **পুরোনো** অবস্থা। নতুনটি পেতে `RETURNING`।

**৩. ধাপের নাম `t1`, `t2`।** নামই তো `WITH`-এর লাভ। `order_totals`, `per_guest` লিখুন।

## পাঁচ লাইনে সারাংশ

1. `WITH` ধাপের নাম দেয়, পড়া সহজ হয়।
2. যেকোনো ধাপে থেমে দেখা যায়, তাই ভুল ধরা সহজ।
3. `DELETE ... RETURNING` আর `INSERT` এক query-তে।
4. Recursion: শুরু, এক পা, নতুন কেউ না থাকলে থামা।
5. চক্রের ভয় থাকলে `CYCLE`।

## নিজেকে যাচাই করুন

**১. ১ থেকে ৫ পর্যন্ত সংখ্যা recursion দিয়ে কীভাবে?**

::: details উত্তর
`WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 5) SELECT i FROM n`। কাজে `generate_series(1, 5)` লিখবেন, কিন্তু থামার শর্তটি কোথায় বসে তা বুঝতে এটি সেরা উদাহরণ।
:::

**২. "কারও নিচে মোট কতজন কাজ করেন" কীভাবে বের করবেন?**

::: details উত্তর
ওই একজন দিয়ে শুরু করে নিচের দিকে হাঁটুন (`m.manager = t.id`), শেষে `count(*) - 1`। ওপরের দিকে হাঁটলে (`m.id = t.manager`) পাবেন তাঁর বসদের শিকল।
:::

## হাতে-কলমে

চক্রটি ঠিক করে, প্রতি ভাগের নিচে (নিজেসহ সব গভীরতায়) মোট কয়টি আছে দেখান। ইঙ্গিত: প্রতিটি থেকে শুরু করুন।

::: details সমাধান
```sql
UPDATE menu SET parent = NULL WHERE id = 1;
WITH RECURSIVE below AS (
  SELECT id AS top, id FROM menu
  UNION ALL
  SELECT b.top, m.id FROM below b JOIN menu m ON m.parent = b.id
)
SELECT m.name, count(*) AS size FROM below b JOIN menu m ON m.id = b.top
GROUP BY m.id HAVING count(*) > 1 ORDER BY size DESC, m.name;
```

```text [আউটপুট]
UPDATE 1
  name  | size
--------+------
 Menu   |    9
 Drinks |    6
 Hot    |    3
 Cold   |    2
 Snacks |    2
(5 rows)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রিনার আর মামার রান্নার নিয়মে তফাত কী?
- Recursion-এর দুই অংশ কী কী, আর কখন থামে?
- এক query-তে মোছা আর অন্য টেবিলে রাখা কীভাবে?
