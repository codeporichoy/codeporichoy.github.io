# ৬. NULL: জানি না

> **এই অধ্যায় শেষে পারবেন:** `NULL` কেন কারও সমান নয় তা বোঝাতে, আর যে তিন জায়গায় এটি চুপচাপ সারি হারায় তা এড়াতে।
>
> **আগে জানা দরকার:** [SELECT](./select)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

রিনা জিজ্ঞেস করলেন, "Nadia কি Banani থাকেন?" তুহিন বলল, "জানি না।" "তাহলে কি Banani **থাকেন না**?" তুহিন আবার বলল, "তা-ও জানি না।"

দুটি প্রশ্নই ঠিক উল্টো, তবু দুটির উত্তরই "জানি না"। `NULL` ঠিক এই তুহিন।

## সহজ করে ভাবুন: বন্ধ বাক্স

`NULL` শূন্য নয়, ফাঁকা লেখাও নয়। এটি একটি **বন্ধ বাক্স**, ভেতরে কী আছে জানা নেই। দুটি বন্ধ বাক্স কি একই জিনিস রাখে? জানি না। তাই:

```sql
\pset null '(null)'
SELECT 5 = NULL AS a, NULL = NULL AS b, NULL <> 5 AS c, NULL + 1 AS d, 'x' || NULL AS e;
```

```text [আউটপুট]
Null display is "(null)".
   a    |   b    |   c    |   d    |   e
--------+--------+--------+--------+--------
 (null) | (null) | (null) | (null) | (null)
(1 row)
```

সব "জানি না"। (প্রথম লাইনটি psql-কে বলে `NULL` দেখাতে, এমনিতে সে ফাঁকা রাখে।)

তাই SQL-এ সত্য-মিথ্যা দুটি নয়, **তিনটি**: `true`, `false`, আর `NULL`। আর `WHERE` রাখে **শুধু `true`**।

## কোডে দেখি

### ১. যে সারিটি দুই দিক থেকেই বাদ

```sql
SELECT count(*) FROM guests;
SELECT count(*) FROM guests WHERE area = 'Banani';
SELECT count(*) FROM guests WHERE area <> 'Banani';
```

```text [আউটপুট]
 count
-------
     6
(1 row)

 count
-------
     2
(1 row)

 count
-------
     3
(1 row)
```

২ আর ৩ মিলে ৫, অথচ মানুষ ৬ জন। Nadia দুটি থেকেই পড়ে গেছেন, কোনো error ছাড়া। ঠিক করে জিজ্ঞেস করুন:

```sql
SELECT name FROM guests WHERE area IS NULL;
SELECT name FROM guests WHERE area IS DISTINCT FROM 'Banani';
```

```text [আউটপুট]
 name
-------
 Nadia
(1 row)

 name
-------
 Mitu
 Karim
 Tuhin
 Nadia
(4 rows)
```

`IS DISTINCT FROM` হলো `<>`, কিন্তু `NULL`-কে একটি আলাদা মান ধরে। উত্তর সবসময় হ্যাঁ বা না।

### ২. গোনা আর যোগে

```sql
SELECT count(*) AS orders, count(guest_id) AS with_guest FROM orders;
SELECT sum(price), avg(price), count(*) FROM items WHERE kind = 'dessert';
```

```text [আউটপুট]
 orders | with_guest
--------+------------
     10 |          9
(1 row)

  sum   |  avg   | count
--------+--------+-------
 (null) | (null) |     0
(1 row)
```

- `count(*)` সারি গোনে, `count(ঘর)` শুধু যেখানে মান **আছে**।
- কিছু না থাকলে `count` দেয় ০, কিন্তু `sum` দেয় `NULL`! App-এ "মোট: null টাকা" এভাবেই আসে।

### ৩. COALESCE: জানা না থাকলে এটি ধরো

```sql
SELECT name, coalesce(area, 'unknown') AS area FROM guests WHERE id > 3;
SELECT coalesce(sum(price), 0) AS total FROM items WHERE kind = 'dessert';
SELECT 100 / nullif(0, 0) AS safe;
```

```text [আউটপুট]
 name  |   area
-------+-----------
 Tuhin | Dhanmondi
 Nadia | unknown
 Salma | Banani
(3 rows)

 total
-------
     0
(1 row)

  safe
--------
 (null)
(1 row)
```

`coalesce` বাঁ থেকে প্রথম জানা মানটি নেয়। `nullif(a, b)` উল্টো: a আর b সমান হলে `NULL`। তাই ০ দিয়ে ভাগের জায়গায় error-এর বদলে "জানি না"।

### ৪. NOT IN-এর বিখ্যাত ফাঁদ

"কোন অতিথি কোনোদিন অর্ডার করেননি?"

```sql
SELECT name FROM guests WHERE id NOT IN (SELECT guest_id FROM orders);
SELECT name FROM guests WHERE NOT EXISTS (SELECT 1 FROM orders WHERE orders.guest_id = guests.id);
```

```text [আউটপুট]
 name
------
(0 rows)

 name
-------
 Salma
(1 row)
```

প্রথমটি **কাউকে** পেল না, অথচ Salma আছেন! তালিকায় একটি `NULL` (তিন নম্বর অর্ডার, অচেনা মানুষ)। "Salma কি তালিকার কেউ নন?" "একজনকে তো চিনি না, হতেও পারেন তিনিই। জানি না।" একটি বন্ধ বাক্স পুরো উত্তর নষ্ট করল।

**নিয়ম: subquery-র সঙ্গে `NOT IN` নয়, `NOT EXISTS`।**

## বলুন তো, কোনটি `true`?

(ক) `NULL IS NULL` (খ) `NULL = NULL` (গ) `true OR NULL` (ঘ) `false AND NULL`

::: details উত্তর দেখুন
**ক: true।** `IS` প্রশ্নটি বাক্সটি নিয়ে, ভেতর নিয়ে নয়।
**খ: NULL।**
**গ: true।** বাক্সে যা-ই থাক, একটি সত্য হলেই চলে।
**ঘ: false।** যা-ই থাক, একটি মিথ্যা মানে সব মিথ্যা।
:::

## সাধারণ ভুল

**১. `WHERE area = NULL`।** সবসময় শূন্য সারি, error নেই। `IS NULL` লিখুন।

**২. ফাঁকা লেখা `''` আর `NULL` মিশিয়ে রাখা।** তখন "ফোন নেই" খুঁজতে দুটিই দেখতে হয়। একটি বাছুন। (Oracle-এ দুটি একই, PostgreSQL-এ নয়।)

**৩. সব ঘর `NULL` হতে দেওয়া।** ঘর বানানোর সময় জিজ্ঞেস করুন, "এটি না জানা কি **সত্যিই** সম্ভব?" না হলে `NOT NULL`। সন্দেহ থাকলে `NOT NULL` দিন, পরে তোলা সহজ, পরে বসানো কঠিন।

## পাঁচ লাইনে সারাংশ

1. `NULL` মানে "জানি না", শূন্য বা ফাঁকা নয়।
2. `=` বা `<>`-এর যেকোনো পাশে `NULL` থাকলে উত্তরও `NULL`।
3. `WHERE` শুধু `true` রাখে, তাই সারি চুপচাপ হারায়।
4. `count(ঘর)` আর `sum` `NULL` বাদ দিয়ে চলে, খালি হলে `sum` নিজেই `NULL`।
5. `NOT IN (subquery)`-র বদলে `NOT EXISTS`।

## নিজেকে যাচাই করুন

**১. `avg(price)`-এ `NULL` দাম থাকলে কী হয়?**

::: details উত্তর
সেটি বাদ যায়, ভাগের সংখ্যাতেও গোনা হয় না। ১০, ২০, `NULL`-এর গড় ১৫, ১০ নয়। "না জানা মানে শূন্য" চাইলে নিজে বলুন: `avg(coalesce(price, 0))`। কোনটি ঠিক, তা প্রশ্নের ওপর।
:::

**২. UNIQUE ঘরে দুটি `NULL` থাকতে পারে?**

::: details উত্তর
পারে, কারণ দুটি বন্ধ বাক্স সমান বলে জানা নেই। একটির বেশি না চাইলে `UNIQUE NULLS NOT DISTINCT` (PostgreSQL 15 থেকে)।
:::

## হাতে-কলমে

প্রতিটি অর্ডারের জন্য "অতিথির নম্বর, না জানা থাকলে ০" আর "এলাকা জানা না থাকলে শেষে" রেখে অতিথিদের তালিকা দেখান। তারপর বলুন কত **শতাংশ** অর্ডারে অতিথি জানা।

::: details সমাধান
```sql
SELECT id, coalesce(guest_id, 0) AS guest FROM orders WHERE day = '2026-04-01' ORDER BY id;
SELECT name, area FROM guests ORDER BY area NULLS LAST, name;
SELECT 100 * count(guest_id) / nullif(count(*), 0) AS percent_known FROM orders;
```

```text [আউটপুট]
 id | guest
----+-------
  1 |     1
  2 |     2
  3 |     0
(3 rows)

 name  |   area
-------+-----------
 Bhola | Banani
 Salma | Banani
 Tuhin | Dhanmondi
 Karim | Mirpur
 Mitu  | Mirpur
 Nadia | (null)
(6 rows)

 percent_known
---------------
            90
(1 row)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দুটি `NULL` সমান নয় কেন?
- কোন তিন জায়গায় `NULL` সারি বা টাকা হারায়?
- `NOT IN`-এর ফাঁদটি একজনকে বুঝিয়ে বলুন।
