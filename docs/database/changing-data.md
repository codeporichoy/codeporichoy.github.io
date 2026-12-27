# ৫. INSERT, UPDATE, DELETE

> **এই অধ্যায় শেষে পারবেন:** নিরাপদে সারি ঢোকাতে, বদলাতে ও মুছতে, আর `WHERE` ভুলে গেলে ফিরিয়ে আনতে।
>
> **আগে জানা দরকার:** [SELECT](./select)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

দুধের দাম বেড়েছে, রিনা বললেন, "Milk tea-র দাম ২২ করো।" তুহিন লিখল, "দাম = ২২"। Enter। এক সেকেন্ড পরে দেখল কেকও ২২ টাকা, কফিও ২২ টাকা, সিঙাড়াও ২২ টাকা।

Database ঠিক তা-ই করেছে, যা বলা হয়েছে। "কোনটির" কথাটি কেউ বলেনি।

## সহজ করে ভাবুন: আগে আঙুল রাখুন, পরে কলম

খাতায় কিছু কাটার আগে আমরা আঙুল রেখে দেখি ঠিক লাইনে আছি কি না। Database-এও তা-ই:

**১. `SELECT` দিয়ে দেখুন** → **২. `BEGIN`** → **৩. বদলান** → **৪. সংখ্যাটি মেলান** → **৫. `COMMIT`, নয়তো `ROLLBACK`**

## কোডে দেখি

### ১. INSERT, আর যা ঢুকল তা ফেরত

```sql
INSERT INTO guests (name, area, joined) VALUES ('Rafi', 'Uttara', '2026-04-05') RETURNING id, name;
INSERT INTO items (name, kind, price) VALUES ('green tea', 'drink', 30), ('toast', 'snack', 12) RETURNING *;
```

```text [আউটপুট]
 id | name
----+------
  7 | Rafi
(1 row)

INSERT 0 1
 id |   name    | kind  | price
----+-----------+-------+-------
  8 | green tea | drink |    30
  9 | toast     | snack |    12
(2 rows)

INSERT 0 2
```

`id` আমরা দিইনি, database নিজে দিয়েছে। `RETURNING` সেটি সঙ্গে সঙ্গে ফেরত দেয়, আলাদা `SELECT` লাগে না। আর "শেষ id কত?" খুঁজতে `max(id)` চালাবেন না: মাঝখানে অন্য কেউ ঢুকলে ভুল পাবেন।

ঘরের নামগুলো সবসময় লিখুন। `INSERT INTO items VALUES (...)` টেবিলে নতুন ঘর এলেই ভাঙে।

### ২. UPDATE, আগে আর পরে

```sql
UPDATE items SET price = price + 2 WHERE name = 'milk tea' RETURNING name, old.price AS before, new.price AS after;
```

```text [আউটপুট]
   name   | before | after
----------+--------+-------
 milk tea |     20 |    22
(1 row)

UPDATE 1
```

`old` আর `new` PostgreSQL 18 থেকে। "কত থেকে কত হলো" এক query-তেই, খাতায় লিখে রাখার জন্য দারুণ।

### ৩. তুহিনের ভুল, আর ফেরার পথ

```sql
BEGIN;
UPDATE items SET price = 22;
SELECT name, price FROM items ORDER BY id LIMIT 3;
ROLLBACK;
SELECT name, price FROM items ORDER BY id LIMIT 3;
```

```text [আউটপুট]
BEGIN
UPDATE 9
   name    | price
-----------+-------
 milk tea  |    22
 lemon tea |    22
 coffee    |    22
(3 rows)

ROLLBACK
   name    | price
-----------+-------
 milk tea  |    22
 lemon tea |    25
 coffee    |    60
(3 rows)
```

`BEGIN`-এর পরে সব কিছু পেন্সিলে লেখা। `COMMIT` দিলে কালি, `ROLLBACK` দিলে মোছা। `UPDATE 9` দেখেই বোঝার কথা ছিল: একটি বদলাতে গিয়ে **নয়টি**! `BEGIN` ছাড়া চালালে প্রতিটি query নিজে নিজেই কালি হয়ে যায়।

### ৪. অন্য টেবিল দেখে বদলানো

যাঁরা কোনোদিন অর্ডার করেননি, তাঁদের এলাকায় `(new)` যোগ করি। আর `due` অর্ডারগুলো `paid`, যদি অতিথি Karim হন:

```sql
UPDATE orders SET status = 'paid' FROM guests
WHERE orders.guest_id = guests.id AND guests.name = 'Karim' AND orders.status = 'due'
RETURNING orders.id, guests.name, orders.status;
UPDATE guests SET area = area || ' (new)' WHERE id NOT IN (SELECT guest_id FROM orders WHERE guest_id IS NOT NULL) RETURNING name, area;
```

```text [আউটপুট]
 id | name  | status
----+-------+--------
 10 | Karim | paid
(1 row)

UPDATE 1
 name  |     area
-------+--------------
 Salma | Banani (new)
 Rafi  | Uttara (new)
(2 rows)

UPDATE 2
```

### ৫. DELETE

```sql
DELETE FROM items WHERE name = 'toast' RETURNING name;
DELETE FROM items WHERE name = 'coffee';
```

```text [আউটপুট]
 name
-------
 toast
(1 row)

DELETE 1
ERROR:  update or delete on table "items" violates foreign key constraint "order_lines_item_id_fkey" on table "order_lines"
DETAIL:  Key (id)=(3) is still referenced from table "order_lines".
```

`coffee` মোছা গেল না! পুরোনো দুটি অর্ডারে কফি আছে। মুছলে সেই রসিদগুলোয় একটি অজানা জিনিসের দাম থাকত। এই পাহারার নাম [foreign key](./relations)।

তাই ব্যবসার ডেটা সাধারণত মোছা হয় না, **বন্ধ** করা হয়। যেমন `sold_until date` ঘরে একটি তারিখ বসানো।

## বলুন তো, কয়টি বদলাবে?

```sql
UPDATE items SET price = 25 WHERE price = 25;
```

::: details উত্তর দেখুন
`UPDATE 1`। Lemon tea আগে থেকেই ২৫, তবু এটি "বদল" হিসেবে গোনা হয়, আর ভেতরে সত্যিই নতুন করে লেখা হয় ([MVCC](./mvcc))। সংখ্যাটি বলে কয় সারি **মিলেছে**, কয়টির মান আলাদা হয়েছে তা নয়। বড় টেবিলে তাই `AND price <> 25` যোগ করলে অনেক লেখা বাঁচে।
:::

## সাধারণ ভুল

**১. `WHERE` ছাড়া `UPDATE` বা `DELETE`।** অভ্যাস করুন: আগে `SELECT ... WHERE ...` লিখুন, ফল দেখুন, তারপর একই `WHERE` রেখে শুরুটা বদলান।

**২. হাজার সারি একটি একটি করে `INSERT`।** এক `INSERT`-এ অনেক সারি দিন, আর লাখ লাখ হলে `COPY`। তফাত প্রায়ই দশ গুণের বেশি ([অধ্যায় ৩৯](./from-app))।

**৩. `BEGIN` দিয়ে চা খেতে যাওয়া।** খোলা transaction অন্যদের আটকে রাখে ([অধ্যায় ৩৫](./locks))। Commit না হলে বেরোনোর সময় সব মুছেও যায়।

## পাঁচ লাইনে সারাংশ

1. আগে `SELECT`, পরে বদল।
2. হাতে বদলালে `BEGIN` দিয়ে, সংখ্যা মিলিয়ে `COMMIT`।
3. `RETURNING` যা বদলাল তা ফেরত দেয়, `old` আর `new`-সহ।
4. `UPDATE n` মানে n সারি মিলেছে।
5. ব্যবসার ইতিহাস মুছবেন না, বন্ধ করুন।

## নিজেকে যাচাই করুন

**১. `TRUNCATE items` আর `DELETE FROM items`-এ তফাত কী?**

::: details উত্তর
দুটিই টেবিল খালি করে। `DELETE` প্রতিটি সারি ধরে ধরে চিহ্ন দেয়, ধীর, কিন্তু অন্যরা পড়তে পারে। `TRUNCATE` পুরো ফাইলটি বদলে দেয়, এক মুহূর্তে, কিন্তু টেবিলটি সবার জন্য আটকে, আর `WHERE` চলে না। PostgreSQL-এ দুটিই `ROLLBACK` করা যায় (অনেক database-এ `TRUNCATE` যায় না)।
:::

**২. ভুল `INSERT`-এর পর `ROLLBACK` করলেন। পরের সারির `id` কি আগেরটিই পাবে?**

::: details উত্তর
না, একটি সংখ্যা ফাঁকা যাবে। নম্বর দেওয়ার যন্ত্রটি পেছনে ফেরে না, কারণ ফিরলে একসাথে দুজনকে অপেক্ষা করতে হতো। `id`-তে ফাঁক স্বাভাবিক। ফাঁকহীন নম্বর লাগলে (যেমন আইনি চালান) আলাদা করে বানাতে হয়।
:::

## হাতে-কলমে

সব drink-এর দাম ১০% বাড়ান, পূর্ণ টাকায়, আর আগের ও পরের দাম দেখান। আগে `BEGIN`, দেখে নিয়ে `COMMIT`।

::: details সমাধান
```sql
BEGIN;
UPDATE items SET price = round(price * 1.1) WHERE kind = 'drink' RETURNING name, old.price AS before, new.price AS after;
COMMIT;
```

```text [আউটপুট]
BEGIN
    name     | before | after
-------------+--------+-------
 coffee      |     60 |    66
 mango juice |     70 |    77
 green tea   |     30 |    33
 milk tea    |     22 |    24
 lemon tea   |     25 |    28
(5 rows)

UPDATE 5
COMMIT
```

`price * 1.1` দেয় ভগ্নাংশ, `round` তা পূর্ণ করে। Milk tea ২২ থেকে ২৪.২, তাই ২৪।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- হাতে বদলানোর পাঁচ ধাপ?
- `RETURNING` কেন `max(id)`-এর চেয়ে ভালো?
- `coffee` মোছা গেল না কেন?
