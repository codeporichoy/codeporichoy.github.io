# ১৪. লেখা, তারিখ ও CASE

> **এই অধ্যায় শেষে পারবেন:** এলোমেলো লেখা পরিষ্কার করতে, তারিখ ধরে মাস বা সপ্তাহের রিপোর্ট বানাতে, আর `CASE` দিয়ে query-র ভেতরেই সিদ্ধান্ত নিতে।
>
> **আগে জানা দরকার:** [Type](./types), [GROUP BY](./group-by)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

ফোন নম্বরের খাতা এল পাশের দোকান থেকে। কেউ লিখেছেন `01711 000001`, কেউ `+8801711-000001`, কেউ সামনে দুটি ফাঁকা দিয়ে। তুহিন খুঁজে দেখল "একই" নম্বর তিনবার, কিন্তু database বলছে তিনটি আলাদা মানুষ।

Computer-এর কাছে একটি ফাঁকা জায়গাও একটি অক্ষর।

## সহজ করে ভাবুন: ধোয়া, কাটা, জোড়া

লেখার প্রায় সব কাজ তিন রকম:

| কাজ | হাতিয়ার |
| --- | --- |
| **ধোয়া** | `trim`, `lower`, `replace`, `regexp_replace` |
| **কাটা** | `split_part`, `left`, `right`, `substring` |
| **জোড়া** | `\|\|`, `concat_ws`, `format`, `string_agg` |

## কোডে দেখি

### ১. ফোন নম্বর ধোয়া

```sql
CREATE TABLE contacts (name text, phone text);
INSERT INTO contacts VALUES ('  karim ahmed', '01711 000001'), ('Karim Ahmed', '+8801711-000001'), ('SALMA  BEGUM ', '01811000002');

SELECT initcap(regexp_replace(trim(name), '\s+', ' ', 'g')) AS name,
       '0' || right(regexp_replace(phone, '\D', '', 'g'), 10) AS phone
FROM contacts;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 3
    name     |    phone
-------------+-------------
 Karim Ahmed | 01711000001
 Karim Ahmed | 01711000001
 Salma Begum | 01811000002
(3 rows)
```

`\D` মানে অঙ্ক ছাড়া সব। সেগুলো ফেলে শেষ ১০ অঙ্ক রাখলে `+880` থাকুক বা না থাকুক, একই নম্বর। এবার প্রথম দুজন যে এক, তা দেখা যায়।

আরও ভালো: **ঢোকার সময়ই** ধুয়ে রাখুন, আর `CHECK (phone ~ '^01[0-9]{9}$')` দিয়ে নোংরা ঢোকা বন্ধ করুন।

### ২. কাটা আর জোড়া

```sql
SELECT split_part('rina@shop.example', '@', 2) AS domain,
       concat_ws(', ', 'House 5', NULL, 'Mirpur') AS address,
       format('%s bought %s for %s taka', 'Mitu', 'tea', 20) AS line,
       lpad('7', 4, '0') AS code;
```

```text [আউটপুট]
    domain    |     address     |            line             | code
--------------+-----------------+-----------------------------+------
 shop.example | House 5, Mirpur | Mitu bought tea for 20 taka | 0007
(1 row)
```

`concat_ws` `NULL` এড়িয়ে জোড়ে। `||` দিলে একটি `NULL` পুরো ঠিকানাটিই `NULL` করে দিত।

### ৩. মাস আর সপ্তাহ ধরে

```sql
SELECT date_trunc('week', day)::date AS week, count(*) FROM orders GROUP BY week ORDER BY week;
SELECT to_char(day, 'Dy') AS weekday, extract(isodow FROM day) AS number, count(*)
FROM orders GROUP BY weekday, number ORDER BY number;
```

```text [আউটপুট]
    week    | count
------------+-------
 2026-03-30 |    10
(1 row)

 weekday | number | count
---------+--------+-------
 Wed     |      3 |     3
 Thu     |      4 |     3
 Fri     |      5 |     2
 Sat     |      6 |     2
(4 rows)
```

`date_trunc` তারিখটিকে নিচে নামিয়ে সপ্তাহের (বা মাসের) শুরুতে আনে, তাই ঢিবি করা যায়। সপ্তাহ শুরু **সোমবার**। শনিবার থেকে চাইলে দুই দিন এগিয়ে কাটুন, তারপর দুই দিন ফেরান: `date_trunc('week', day + 2)::date - 2`।

`to_char(day, 'Dy')` দিয়ে **সাজাবেন না**: অক্ষর ধরে Fri আসে সবার আগে।

### ৪. রাত ১১টার অর্ডার কোন দিনের?

```sql
SET timezone = 'UTC';
SELECT at, at::date AS utc_day, (at AT TIME ZONE 'Asia/Dhaka')::date AS dhaka_day
FROM (VALUES (timestamptz '2026-04-01 23:30+06'), (timestamptz '2026-04-02 02:00+06')) AS late(at);
```

```text [আউটপুট]
SET
           at           |  utc_day   | dhaka_day
------------------------+------------+------------
 2026-04-01 17:30:00+00 | 2026-04-01 | 2026-04-01
 2026-04-01 20:00:00+00 | 2026-04-01 | 2026-04-02
(2 rows)
```

দ্বিতীয় অর্ডারটি ঢাকায় ২ এপ্রিল, UTC-তে এখনো ১। Server প্রায় সবসময় UTC-তে চলে। তাই "আজকের বিক্রি" হিসাবে **কার আজ** তা বলতেই হবে: `AT TIME ZONE`।

### ৫. CASE: যদি, নইলে

```sql
SELECT name, price,
       CASE WHEN price < 20 THEN 'cheap'
            WHEN price < 60 THEN 'normal'
            ELSE 'special' END AS size
FROM items ORDER BY price;
```

```text [আউটপুট]
    name     | price |  size
-------------+-------+---------
 samosa      |    10 | cheap
 bun         |    15 | cheap
 milk tea    |    20 | normal
 lemon tea   |    25 | normal
 coffee      |    60 | special
 mango juice |    70 | special
 cake        |    80 | special
(7 rows)
```

ওপর থেকে নিচে, **প্রথম** যেটি মেলে। তাই দ্বিতীয় শর্তে "২০ বা বেশি" লিখতে হয় না।

`CASE` দিয়ে সারি থেকে ঘর বানানোও যায় (pivot), তবে `FILTER` পরিষ্কার:

```sql
SELECT o.day, coalesce(sum(l.qty * l.price) FILTER (WHERE i.kind = 'drink'), 0) AS drink,
       coalesce(sum(l.qty * l.price) FILTER (WHERE i.kind = 'snack'), 0) AS snack
FROM orders o JOIN order_lines l ON l.order_id = o.id JOIN items i ON i.id = l.item_id
GROUP BY o.day ORDER BY o.day;
```

```text [আউটপুট]
    day     | drink | snack
------------+-------+-------
 2026-04-01 |   120 |    35
 2026-04-02 |    85 |   190
 2026-04-03 |   140 |    30
 2026-04-04 |    90 |   160
(4 rows)
```

## বলুন তো, কী আসবে?

```sql
SELECT length('চা'), octet_length('চা'), upper('straße');
```

::: details উত্তর দেখুন
`2`, `6`, আর `STRASSE` বা `STRAßE` (database-এর ভাষার setting-এর ওপর)। "চা" চোখে একটি অক্ষর, কিন্তু ভেতরে দুটি চিহ্ন: চ আর আ-কার। প্রতিটি UTF-8-এ তিন byte। তাই বাংলায় `left(name, 1)` দিয়ে "প্রথম অক্ষর" কাটলে আ-কার হারায়।
:::

## সাধারণ ভুল

**১. `WHERE to_char(day, 'YYYY-MM') = '2026-04'`।** চলে, কিন্তু প্রতি সারিতে হিসাব লাগে আর [index](./btree) কাজে আসে না। লিখুন `day >= '2026-04-01' AND day < '2026-05-01'`।

**২. `CASE`-এ `ELSE` ভোলা।** না মিললে `NULL`, আর যোগফল চুপচাপ কম হয়।

**৩. বাংলা নাম এলোমেলো ক্রমে সাজানো।** সাধারণ সেটিং অক্ষরের নম্বর ধরে সাজায়। অভিধানের ক্রম চাইলে `ORDER BY name COLLATE "bn-x-icu"`।

## পাঁচ লাইনে সারাংশ

1. লেখা: ধোয়া, কাটা, জোড়া।
2. ঢোকার সময় ধুলে সারাজীবন আরাম।
3. `date_trunc` দিয়ে মাস বা সপ্তাহের ঢিবি।
4. "আজ" মানে কার আজ, `AT TIME ZONE`।
5. `CASE` প্রথম মিলটি নেয়, `ELSE` ভুলবেন না।

## নিজেকে যাচাই করুন

**১. শেষ ৭ দিনের অর্ডার কীভাবে চাইবেন?**

::: details উত্তর
`WHERE day > current_date - 7`। `current_date` চলে session-এর timezone-এ, তাই আগে `SET timezone = 'Asia/Dhaka'`, বা app-এর connection-এ একবার ঠিক করে দিন।
:::

**২. `age(date '2026-04-01', date '2000-05-20')` কী দেয়?**

::: details উত্তর
`25 years 10 mons 12 days`, একটি `interval`। শুধু বছর চাইলে `extract(year FROM age(...))`। ৩৬৫ দিয়ে ভাগ করলে অধিবর্ষে এক দিনের ভুল হয়, জন্মদিনে তা বোঝা যায়।
:::

## হাতে-কলমে

প্রতি অতিথির জন্য একটি বাক্য: `Mitu (Mirpur) joined in January, 3 orders`। এলাকা না থাকলে বন্ধনী বাদ।

::: details সমাধান
```sql
SELECT concat_ws(' ', g.name, '(' || g.area || ')', 'joined in', to_char(g.joined, 'FMMonth') || ',', count(o.id), CASE count(o.id) WHEN 1 THEN 'order' ELSE 'orders' END) AS line
FROM guests g LEFT JOIN orders o ON o.guest_id = g.id GROUP BY g.id ORDER BY g.id;
```

```text [আউটপুট]
                     line
-----------------------------------------------
 Mitu (Mirpur) joined in January, 3 orders
 Bhola (Banani) joined in January, 2 orders
 Karim (Mirpur) joined in February, 2 orders
 Tuhin (Dhanmondi) joined in February, 1 order
 Nadia joined in March, 1 order
 Salma (Banani) joined in March, 0 orders
(6 rows)
```

`'(' || NULL || ')'` হয় `NULL`, আর `concat_ws` সেটি এড়িয়ে যায়। `NULL`-এর স্বভাবটি এবার কাজে লাগল।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ফোন নম্বর ধোয়ার দুই ধাপ?
- `||` আর `concat_ws`-এর তফাত কোথায় ধরা পড়ে?
- রাত ২টার অর্ডার ভুল দিনে যায় কেন?
