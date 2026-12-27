# ৯. JOIN: টেবিল জোড়া

> **এই অধ্যায় শেষে পারবেন:** কয়েক টেবিলের ডেটা জুড়ে এক উত্তর আনতে, আর join-এ সারি বেড়ে টাকা দ্বিগুণ হওয়ার ভুল ধরতে।
>
> **আগে জানা দরকার:** [GROUP BY](./group-by)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

অর্ডারের খাতায় লেখা: "অতিথি ৩, জিনিস ৬"। মানুষ বোঝে না। রিনা এক আঙুল রাখলেন অর্ডারের খাতায়, আরেক আঙুলে অতিথির খাতায় ৩ খুঁজলেন: Karim। তৃতীয় খাতায় ৬: cake। মুখে বললেন, "Karim কেক নিয়েছেন।"

তিন খাতা, এক বাক্য। Join মানে এই আঙুল মেলানো।

## সহজ করে ভাবুন: প্রতিটির সঙ্গে প্রতিটি, তারপর মিল

মনে মনে ভাবুন, database বাঁয়ের **প্রতিটি** সারির পাশে ডানের **প্রতিটি** সারি বসায়, তারপর যে জোড়াগুলো `ON`-এর শর্ত মানে শুধু সেগুলো রাখে। (আসলে অনেক চালাকি করে, [অধ্যায় ৩০](./join-algorithms), কিন্তু ফল এটিই।)

এভাবে ভাবলে দুটি কথা নিজে থেকেই বোঝা যায়:

- বাঁয়ের একজনের ডানে **তিনটি** মিল থাকলে সে **তিনবার** আসে।
- মিল না থাকলে **একবারও না**।

## কোডে দেখি

### ১. দুই খাতা

```sql
SELECT orders.id, guests.name, orders.day
FROM orders JOIN guests ON guests.id = orders.guest_id
ORDER BY orders.id;
```

```text [আউটপুট]
 id | name  |    day
----+-------+------------
  1 | Mitu  | 2026-04-01
  2 | Bhola | 2026-04-01
  4 | Mitu  | 2026-04-02
  5 | Karim | 2026-04-02
  6 | Tuhin | 2026-04-02
  7 | Mitu  | 2026-04-03
  8 | Bhola | 2026-04-03
  9 | Nadia | 2026-04-04
 10 | Karim | 2026-04-04
(9 rows)
```

৯ সারি, অথচ অর্ডার ১০টি। ৩ নম্বরের অতিথি `NULL`, আর `NULL` কারও সঙ্গে মেলে না। `JOIN` মানে `INNER JOIN`: দুই দিকেই থাকতে হবে।

### ২. ছোট নাম, আর চার খাতা

```sql
SELECT o.day, g.name AS guest, i.name AS item, l.qty, l.qty * l.price AS taka
FROM orders AS o
JOIN guests AS g ON g.id = o.guest_id
JOIN order_lines AS l ON l.order_id = o.id
JOIN items AS i ON i.id = l.item_id
WHERE o.day = '2026-04-02'
ORDER BY g.name, i.name;
```

```text [আউটপুট]
    day     | guest |   item    | qty | taka
------------+-------+-----------+-----+------
 2026-04-02 | Karim | milk tea  |   3 |   60
 2026-04-02 | Karim | samosa    |   3 |   30
 2026-04-02 | Mitu  | cake      |   1 |   80
 2026-04-02 | Mitu  | lemon tea |   1 |   25
 2026-04-02 | Tuhin | cake      |   1 |   80
(5 rows)
```

পড়ার কৌশল: এক টেবিল থেকে শুরু করে প্রতি `JOIN`-এ জিজ্ঞেস করুন, "**একটির বদলে কয়টি সারি হলো?**" অর্ডার থেকে অতিথিতে গেলে একটিই থাকে। অর্ডার থেকে লাইনে গেলে বাড়ে।

### ৩. জোড়া, তারপর ঢিবি

```sql
SELECT g.name, count(DISTINCT o.id) AS orders, sum(l.qty * l.price) AS taka
FROM guests g JOIN orders o ON o.guest_id = g.id JOIN order_lines l ON l.order_id = o.id
WHERE o.status = 'paid'
GROUP BY g.id ORDER BY taka DESC;
```

```text [আউটপুট]
 name  | orders | taka
-------+--------+------
 Bhola |      2 |  210
 Mitu  |      3 |  185
 Karim |      1 |   90
 Nadia |      1 |   50
(4 rows)
```

`count(*)` লিখলে অর্ডার নয়, **লাইন** গোনা হতো। তাই `count(DISTINCT o.id)`।

### ৪. টাকা দ্বিগুণ হওয়ার ভুল

প্রতি অর্ডারে কে কে কাজ করেছে, আর কত টাকার payment এসেছে, দুটি আলাদা খাতা:

```sql
CREATE TABLE payments (order_id int REFERENCES orders, taka int);
CREATE TABLE helpers (order_id int REFERENCES orders, name text);
INSERT INTO payments VALUES (8, 100), (8, 50);
INSERT INTO helpers VALUES (8, 'Tuhin'), (8, 'Rafi');

SELECT o.id, sum(p.taka) AS paid FROM orders o
JOIN payments p ON p.order_id = o.id JOIN helpers h ON h.order_id = o.id
WHERE o.id = 8 GROUP BY o.id;
```

```text [আউটপুট]
CREATE TABLE
CREATE TABLE
INSERT 0 2
INSERT 0 2
 id | paid
----+------
  8 |  300
(1 row)
```

আসলে ১৫০, দেখাল ৩০০! দুটি payment আর দুজন সাহায্যকারী মিলে ২ × ২ = ৪ সারি। `payments` আর `helpers`-এর **নিজেদের** মধ্যে কোনো সম্পর্ক নেই, তবু তারা একে অন্যকে গুণ করেছে।

সমাধান: আগে গুটিয়ে নিন, তারপর জুড়ুন:

```sql
SELECT o.id, p.paid, h.people FROM orders o
JOIN (SELECT order_id, sum(taka) AS paid FROM payments GROUP BY order_id) p ON p.order_id = o.id
JOIN (SELECT order_id, string_agg(name, ', ' ORDER BY name) AS people FROM helpers GROUP BY order_id) h ON h.order_id = o.id;
```

```text [আউটপুট]
 id | paid |   people
----+------+-------------
  8 |  150 | Rafi, Tuhin
(1 row)
```

### ৫. নিজের সঙ্গে নিজে

একই এলাকার অতিথি জোড়া:

```sql
SELECT a.name, b.name AS neighbour, a.area
FROM guests a JOIN guests b ON a.area = b.area AND a.id < b.id;
```

```text [আউটপুট]
 name  | neighbour |  area
-------+-----------+--------
 Mitu  | Karim     | Mirpur
 Bhola | Salma     | Banani
(2 rows)
```

একই টেবিল দুই নামে। `a.id < b.id` না দিলে সবাই **নিজের** প্রতিবেশী হতেন, আর প্রতি জোড়া দুবার আসত।

## বলুন তো, কয় সারি?

`items` (৭ সারি) আর `guests` (৬ সারি): `SELECT * FROM items, guests;`

::: details উত্তর দেখুন
**৪২।** শর্ত নেই, তাই প্রতিটির সঙ্গে প্রতিটি। একে বলে `CROSS JOIN`। কখনো কাজে লাগে (সব দিন × সব জিনিস), কিন্তু শর্ত ভুলে গেলে দশ লাখ × দশ লাখ সারি database-কে বসিয়ে দেয়। তাই কমা নয়, সবসময় `JOIN ... ON` লিখুন, ভুললে সঙ্গে সঙ্গে error।
:::

## সাধারণ ভুল

**১. সারি বাড়ল কেন না বুঝে `DISTINCT`।** `sum(DISTINCT ...)` আরও খারাপ: ৫০ টাকার দুটি আলাদা payment একটি হয়ে যায়। আগে গোটান।

**২. ভুল ঘরে জোড়া।** `ON o.id = g.id` চলবে, error নেই, উত্তর আবর্জনা। এক-দুটি সারি হাতে মিলিয়ে নিন।

**৩. `NATURAL JOIN`।** একই নামের সব ঘর ধরে নিজে জোড়ে। কাল দুই টেবিলেই `created_at` এলে চুপচাপ ভাঙবে।

## পাঁচ লাইনে সারাংশ

1. Join মানে মিল ধরে পাশাপাশি বসানো।
2. ডানে n মিল মানে n সারি, মিল না থাকলে শূন্য।
3. প্রতি `JOIN`-এ ভাবুন: সারি কি বাড়ল?
4. দুটি আলাদা "অনেক" একসাথে জুড়লে গুণ হয়, আগে গুটিয়ে নিন।
5. মোট টাকা একবার আলাদা করে মিলিয়ে দেখুন।

## নিজেকে যাচাই করুন

**১. `ON` আর `WHERE`-এ শর্ত রাখা, `INNER JOIN`-এ তফাত আছে?**

::: details উত্তর
ফলে নেই। পড়ার সুবিধার জন্য: টেবিল দুটি **কীভাবে** জোড়ে তা `ON`-এ, কোন সারি চাই তা `WHERE`-এ। `LEFT JOIN`-এ কিন্তু বিরাট তফাত, পরের অধ্যায়েই।
:::

**২. চার টেবিলের join কি খুব ধীর?**

::: details উত্তর
সাধারণত না। চাবিতে index থাকলে কয়েক হাজার সারির join এক-দুই মিলিসেকেন্ড। "Join ধীর" কথাটি আসে index ছাড়া বা লাখ লাখ সারি জোড়া থেকে। আগে মাপুন ([EXPLAIN](./explain))।
:::

## হাতে-কলমে

(১) প্রতি `kind`-এ মোট বিক্রি (cancelled বাদে)। (২) একই অর্ডারে একসাথে বিক্রি হওয়া জিনিসের জোড়া, যেমন milk tea আর samosa, কতবার।

::: details সমাধান
```sql
SELECT i.kind, sum(l.qty * l.price) AS taka
FROM order_lines l JOIN items i ON i.id = l.item_id JOIN orders o ON o.id = l.order_id
WHERE o.status <> 'cancelled' GROUP BY i.kind ORDER BY taka DESC;

SELECT a.name AS first, b.name AS second, count(*) AS times
FROM order_lines x JOIN order_lines y ON x.order_id = y.order_id AND x.item_id < y.item_id
JOIN items a ON a.id = x.item_id JOIN items b ON b.id = y.item_id
GROUP BY a.name, b.name ORDER BY times DESC, first, second LIMIT 3;
```

```text [আউটপুট]
 kind  | taka
-------+------
 drink |  435
 snack |  335
(2 rows)

   first   | second | times
-----------+--------+-------
 milk tea  | samosa |     2
 coffee    | bun    |     1
 lemon tea | cake   |     1
(3 rows)
```

দ্বিতীয়টিই "এটি যাঁরা কিনেছেন তাঁরা ওটিও কিনেছেন"-এর শুরু।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ৩ নম্বর অর্ডারটি join-এ হারাল কেন?
- টাকা দ্বিগুণ হওয়ার ভুলটি এঁকে দেখান।
- নিজের সঙ্গে জোড়ায় `a.id < b.id` কেন?
