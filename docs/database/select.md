# ৩. SELECT: দরকারি সারি ও ঘর

> **এই অধ্যায় শেষে পারবেন:** একটি টেবিল থেকে ঠিক যে ঘর আর যে সারি চাই, শুধু সেটুকু তুলতে।
>
> **আগে জানা দরকার:** [প্রথম টেবিল](./first-table)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

মামা এসে বললেন, "মেনুটা দাও।" তুহিন পুরো খাতাটাই তুলে দিল: জিনিসের নাম, নম্বর, কেনা দাম, সব। মামা বললেন, "আমি শুধু জানতে চাই **৩০ টাকার কমে** কী আছে।"

ভালো প্রশ্নের দুটি অংশ: **কোন ঘরগুলো**, আর **কোন সারিগুলো**।

## সহজ করে ভাবুন: ছাঁকনি আর কাঁচি

```mermaid
flowchart TD
  T[পুরো টেবিল] --> W["WHERE: ছাঁকনি, সারি বাছে"] --> S["SELECT: কাঁচি, ঘর কাটে"] --> R[ফল]
```

লিখি `SELECT` আগে, কিন্তু কাজ হয় `FROM` → `WHERE` → `SELECT` ক্রমে। এই ক্রমটি মাথায় রাখলে অনেক error নিজে থেকে বোঝা যায়।

## কোডে দেখি

### ১. ঘর বাছা, আর নতুন ঘর বানানো

```sql
SELECT name, price FROM items;
SELECT name, price * 12 AS dozen FROM items WHERE kind = 'snack';
```

```text [আউটপুট]
    name     | price
-------------+-------
 milk tea    |    20
 lemon tea   |    25
 coffee      |    60
 samosa      |    10
 bun         |    15
 cake        |    80
 mango juice |    70
(7 rows)

  name  | dozen
--------+-------
 samosa |   120
 bun    |   180
 cake   |   960
(3 rows)
```

`AS dozen` ফলের ঘরটির নাম। টেবিলে কিছু বদলায়নি, শুধু দেখার সময় হিসাব হয়েছে।

### ২. WHERE: কোন সারি

```sql
SELECT name, price FROM items WHERE price < 30;
SELECT name, price FROM items WHERE price >= 20 AND kind = 'drink';
SELECT name, price FROM items WHERE price BETWEEN 15 AND 25;
SELECT name FROM guests WHERE area IN ('Mirpur', 'Banani');
```

```text [আউটপুট]
   name    | price
-----------+-------
 milk tea  |    20
 lemon tea |    25
 samosa    |    10
 bun       |    15
(4 rows)

    name     | price
-------------+-------
 milk tea    |    20
 lemon tea   |    25
 coffee      |    60
 mango juice |    70
(4 rows)

   name    | price
-----------+-------
 milk tea  |    20
 lemon tea |    25
 bun       |    15
(3 rows)

 name
-------
 Mitu
 Bhola
 Karim
 Salma
(4 rows)
```

| চিহ্ন | মানে |
| --- | --- |
| `=` | সমান (দুটি `==` নয়) |
| `<>` বা `!=` | সমান নয় |
| `BETWEEN a AND b` | a থেকে b, **দুই মাথাসহ** |
| `IN (...)` | এদের যেকোনো একটি |

### ৩. AND, OR আর বন্ধনী

"Drink বা snack, যা-ই হোক, ৫০ টাকার কমে।" প্রথমটি বন্ধনী ছাড়া:

```sql
SELECT name, kind, price FROM items WHERE kind = 'drink' OR kind = 'snack' AND price < 50;
SELECT name, kind, price FROM items WHERE (kind = 'drink' OR kind = 'snack') AND price < 50;
```

```text [আউটপুট]
    name     | kind  | price
-------------+-------+-------
 milk tea    | drink |    20
 lemon tea   | drink |    25
 coffee      | drink |    60
 samosa      | snack |    10
 bun         | snack |    15
 mango juice | drink |    70
(6 rows)

   name    | kind  | price
-----------+-------+-------
 milk tea  | drink |    20
 lemon tea | drink |    25
 samosa    | snack |    10
 bun       | snack |    15
(4 rows)
```

প্রথমটিতে `coffee` আর `mango juice` ঢুকে পড়েছে। কারণ `AND` আগে জোড়া লাগে, গুণ যেমন যোগের আগে। **`OR` থাকলেই বন্ধনী দিন**, দরকার না হলেও।

### ৪. লেখার ধাঁচ: LIKE

`%` মানে যেকোনো কিছু, `_` মানে ঠিক একটি অক্ষর:

```sql
SELECT name FROM items WHERE name LIKE '%tea';
SELECT name FROM guests WHERE name LIKE '_i%';
SELECT name FROM guests WHERE name = 'mitu';
SELECT name FROM guests WHERE name ILIKE 'mitu';
```

```text [আউটপুট]
   name
-----------
 milk tea
 lemon tea
(2 rows)

 name
------
 Mitu
(1 row)

 name
------
(0 rows)

 name
------
 Mitu
(1 row)
```

PostgreSQL-এ বড় হাত ছোট হাত আলাদা, তাই `'mitu'` কাউকে পায়নি। `ILIKE` সেই তফাত মানে না (এটি শুধু PostgreSQL-এর)। আর `'%tea%'` বড় টেবিলে ধীর, কারণ জানা যায় না কোন অক্ষর দিয়ে শুরু। সমাধান [অধ্যায় ৪৪](./search)-এ।

### ৫. নতুন নাম WHERE-এ চলে না, কেন?

```sql
SELECT name, price * 12 AS dozen FROM items WHERE dozen > 500;
```

```text [আউটপুট]
ERROR:  column "dozen" does not exist
LINE 1: SELECT name, price * 12 AS dozen FROM items WHERE dozen > 50...
                                                          ^
```

ক্রমটি মনে করুন: `WHERE` চলে `SELECT`-এর **আগে**। তখনো `dozen` নামটি জন্মায়নি। হিসাবটি আবার লিখুন: `WHERE price * 12 > 500`।

## বলুন তো, কয় সারি?

```sql
SELECT 'yes' FROM items WHERE price > 50;
```

::: details উত্তর দেখুন
তিন সারি, প্রতিটিতে `yes`। `SELECT`-এ কোনো ঘর চাইলেন কি না, তাতে সারির সংখ্যা বদলায় না। সারি ঠিক করে শুধু `WHERE`।
:::

## সাধারণ ভুল

**১. App-এর code-এ `SELECT *`।** হাতে দেখার সময় চমৎকার। Code-এ নয়: কাল কেউ একটি বড় ঘর যোগ করলে প্রতিটি query সেটিও টানবে, আর ঘরের ক্রম ধরে পড়া code ভাঙবে।

**২. সব এনে app-এ ছাঁকা।** `SELECT * FROM orders`, তারপর Python-এ `if`। দশ সারিতে টের পাবেন না, দশ লাখে server কাঁদবে। ছাঁকনি database-এ চালান।

**৩. `= NULL` লেখা।** এটি কখনোই মেলে না। কেন, তা জানতে [অধ্যায় ৬](./nulls)।

## পাঁচ লাইনে সারাংশ

1. `WHERE` সারি বাছে, `SELECT` ঘর বাছে।
2. কাজের ক্রম: `FROM`, `WHERE`, `SELECT`।
3. `BETWEEN` দুই মাথাই নেয়।
4. `OR` দেখলেই বন্ধনী।
5. `LIKE`-এ `%` অনেক, `_` একটি।

## নিজেকে যাচাই করুন

**১. `price BETWEEN 25 AND 15` কী দেবে?**

::: details উত্তর
শূন্য সারি, কোনো error ছাড়াই। মানে দাঁড়ায় `price >= 25 AND price <= 15`, যা অসম্ভব। ছোটটি আগে লিখুন।
:::

**২. "snack নয়, আবার ৮০ টাকারও নয়" কীভাবে লিখবেন?**

::: details উত্তর
`WHERE kind <> 'snack' AND price <> 80`। `NOT (kind = 'snack' OR price = 80)` একই কথা। `OR` দিয়ে লিখলে (`kind <> 'snack' OR price <> 80`) প্রায় সবাই ঢুকে পড়ে। মুখে "আবার" বা "ও" শুনে `OR` লেখা খুব সাধারণ ভুল।
:::

## হাতে-কলমে

(১) এপ্রিলের ২ ও ৩ তারিখের `paid` অর্ডার। (২) যাদের নামে `a` আছে কিন্তু এলাকা Banani নয়। (৩) `order_lines` থেকে প্রতি লাইনের মোট টাকা, শুধু যেগুলো ১০০ বা তার বেশি।

::: details সমাধান
```sql
SELECT id, guest_id, day FROM orders WHERE status = 'paid' AND day BETWEEN '2026-04-02' AND '2026-04-03';
SELECT name, area FROM guests WHERE name ILIKE '%a%' AND area <> 'Banani';
SELECT order_id, item_id, qty * price AS taka FROM order_lines WHERE qty * price >= 100;
```

```text [আউটপুট]
 id | guest_id |    day
----+----------+------------
  4 |        1 | 2026-04-02
  5 |        3 | 2026-04-02
  7 |        1 | 2026-04-03
  8 |        2 | 2026-04-03
(4 rows)

 name  |  area
-------+--------
 Karim | Mirpur
(1 row)

 order_id | item_id | taka
----------+---------+------
        8 |       3 |  120
       10 |       6 |  160
(2 rows)
```

দ্বিতীয়টি আবার দেখুন। Nadia-র নামে `a` আছে, এলাকা Banani নয়, তবু নেই! তাঁর এলাকা **জানা নেই**। রহস্যটি [অধ্যায় ৬](./nulls)-এ খুলবে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন ধাপের কাজের ক্রম কী?
- `AND` আর `OR` একসাথে থাকলে কোনটি আগে?
- `WHERE dozen > 500` কেন চলে না?
