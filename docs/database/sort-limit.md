# ৪. সাজানো, LIMIT ও DISTINCT

> **এই অধ্যায় শেষে পারবেন:** ফল সাজাতে, "সেরা তিনটি" তুলতে, একই জিনিস একবার দেখাতে, আর পাতা ভাগ করার ফাঁদটি এড়াতে।
>
> **আগে জানা দরকার:** [SELECT](./select)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

মিতু জিজ্ঞেস করলেন, "সবচেয়ে দামি তিনটি জিনিস কী?" তুহিন খাতার **প্রথম** তিনটি লাইন পড়ে শোনাল। "এগুলোই তো ওপরে লেখা!"

খাতার ওপরে থাকা মানে দামি হওয়া নয়। ওপরে থাকা মানে **কিছুই না**।

## সহজ করে ভাবুন: ঝুড়ি, লাইন নয়

টেবিল একটি **ঝুড়ি**। ভেতরে কোনো প্রথম বা শেষ নেই। আজ যে ক্রমে বেরোল, কাল একটি সারি বদলালে অন্য ক্রমে বেরোতে পারে। দেখুন:

```sql
SELECT id, name FROM guests;
UPDATE guests SET area = 'Mirpur' WHERE id = 1;
SELECT id, name FROM guests;
```

```text [আউটপুট]
 id | name
----+-------
  1 | Mitu
  2 | Bhola
  3 | Karim
  4 | Tuhin
  5 | Nadia
  6 | Salma
(6 rows)

UPDATE 1
 id | name
----+-------
  2 | Bhola
  3 | Karim
  4 | Tuhin
  5 | Nadia
  6 | Salma
  1 | Mitu
(6 rows)
```

মিতুর এলাকা **একই** ছিল, তবু সে নিচে নেমে গেল। কেন, তা [অধ্যায় ৩৩](./mvcc)-এ। এখন শুধু নিয়মটি: **ক্রম চাইলে `ORDER BY` বলতেই হবে।**

## কোডে দেখি

### ১. ORDER BY

```sql
SELECT name, kind, price FROM items ORDER BY kind, price DESC;
```

```text [আউটপুট]
    name     | kind  | price
-------------+-------+-------
 mango juice | drink |    70
 coffee      | drink |    60
 lemon tea   | drink |    25
 milk tea    | drink |    20
 cake        | snack |    80
 bun         | snack |    15
 samosa      | snack |    10
(7 rows)
```

আগে `kind` ধরে, সমান হলে `price` বড় থেকে ছোট (`DESC`)। উল্টোটি `ASC`, না লিখলে সেটিই।

### ২. সেরা তিন

```sql
SELECT name, price FROM items ORDER BY price DESC LIMIT 3;
```

```text [আউটপুট]
    name     | price
-------------+-------
 cake        |    80
 mango juice |    70
 coffee      |    60
(3 rows)
```

`ORDER BY` ছাড়া `LIMIT` মানে "যেকোনো তিনটি"। তুহিনের ভুলটিই।

সমান হলে? ধরুন সবচেয়ে বেশি `qty`-র দুটি লাইন চাই, কিন্তু সমান আছে অনেকে:

```sql
SELECT order_id, item_id, qty FROM order_lines ORDER BY qty DESC LIMIT 3;
SELECT order_id, item_id, qty FROM order_lines ORDER BY qty DESC FETCH FIRST 3 ROWS WITH TIES;
```

```text [আউটপুট]
 order_id | item_id | qty
----------+---------+-----
        5 |       1 |   3
        5 |       4 |   3
        1 |       1 |   2
(3 rows)

 order_id | item_id | qty
----------+---------+-----
        5 |       4 |   3
        5 |       1 |   3
       10 |       6 |   2
        1 |       4 |   2
        8 |       3 |   2
        8 |       5 |   2
        9 |       2 |   2
       10 |       1 |   2
        1 |       1 |   2
(9 rows)
```

`LIMIT` তিনটিতে কেটে দেয়, কে বাদ পড়ল বলে না। `WITH TIES` তৃতীয়জনের সমান সবাইকে রাখে।

### ৩. DISTINCT: একবার করে

```sql
SELECT DISTINCT area FROM guests ORDER BY area;
SELECT DISTINCT ON (guest_id) guest_id, day, id FROM orders WHERE guest_id IS NOT NULL ORDER BY guest_id, day DESC;
```

```text [আউটপুট]
   area
-----------
 Banani
 Dhanmondi
 Mirpur

(4 rows)

 guest_id |    day     | id
----------+------------+----
        1 | 2026-04-03 |  7
        2 | 2026-04-03 |  8
        3 | 2026-04-04 | 10
        4 | 2026-04-02 |  6
        5 | 2026-04-04 |  9
(5 rows)
```

দ্বিতীয়টি PostgreSQL-এর উপহার: প্রতি অতিথির **একটি** সারি, `ORDER BY` অনুযায়ী প্রথমটি। মানে প্রত্যেকের শেষ অর্ডার। এলাকার তালিকায় শেষ সারিটি ফাঁকা, সেটি Nadia-র "জানা নেই"।

### ৪. পাতা ভাগ করা, আর একটি ফাঁদ

প্রতি পাতায় চারটি অর্ডার, নতুন আগে:

```sql
SELECT id, day FROM orders ORDER BY day DESC, id DESC LIMIT 4;
INSERT INTO orders (guest_id, day) VALUES (2, '2026-04-05');
SELECT id, day FROM orders ORDER BY day DESC, id DESC LIMIT 4 OFFSET 4;
```

```text [আউটপুট]
 id |    day
----+------------
 10 | 2026-04-04
  9 | 2026-04-04
  8 | 2026-04-03
  7 | 2026-04-03
(4 rows)

INSERT 0 1
 id |    day
----+------------
  7 | 2026-04-03
  6 | 2026-04-02
  5 | 2026-04-02
  4 | 2026-04-02
(4 rows)
```

অতিথি প্রথম পাতা পড়ার সময় একটি নতুন অর্ডার এল। দ্বিতীয় পাতায় গিয়ে ৭ নম্বরটি **আবার** দেখলেন! `OFFSET` মানে "ওপর থেকে চারটি ফেলো", আর ওপরটা নড়ে গেছে।

ভালো পথ: শেষ দেখা সারিটি মনে রাখুন, আর তার **পরের**গুলো চান:

```sql
SELECT id, day FROM orders WHERE (day, id) < ('2026-04-03', 7) ORDER BY day DESC, id DESC LIMIT 4;
```

```text [আউটপুট]
 id |    day
----+------------
  6 | 2026-04-02
  5 | 2026-04-02
  4 | 2026-04-02
  3 | 2026-04-01
(4 rows)
```

এর নাম **keyset pagination**। দ্বিতীয় লাভ গতি: `OFFSET 100000` মানে এক লাখ সারি পড়ে ফেলে দেওয়া ([অধ্যায় ৩১](./slow-queries))।

## বলুন তো, কী হবে?

```sql
SELECT name FROM items ORDER BY kind LIMIT 1;
```

::: details উত্তর দেখুন
চারটি `drink`-এর যেকোনো একটি। এখন একই নাম বারবার আসতে পারে, কিন্তু কথা দেওয়া নেই। ফল **নিশ্চিত** করতে শেষে সবসময় একটি অনন্য ঘর দিন: `ORDER BY kind, id`।
:::

## সাধারণ ভুল

**১. "এতদিন তো ঠিক ক্রমেই আসত!"** টেবিল বড় হলে, index বসলে, বা version বদলালে ক্রম বদলায়। Test-ও তখনই ভাঙে।

**২. সংখ্যা `text` ঘরে রেখে সাজানো।** `'10'` আসে `'9'`-এর আগে, কারণ অক্ষর ধরে মেলানো হয়। সমাধান সাজানোতে নয়, [ঠিক type](./types)-এ।

**৩. বারবার আসা সারি ঢাকতে `DISTINCT`।** Join ভুল হলে সারি দ্বিগুণ হয়, আর `DISTINCT` সেটি লুকায়। আগে জানুন কেন দ্বিগুণ ([অধ্যায় ৯](./joins))।

## পাঁচ লাইনে সারাংশ

1. টেবিল ঝুড়ি, `ORDER BY` ছাড়া ক্রম নেই।
2. `LIMIT` সবসময় `ORDER BY`-এর সঙ্গে।
3. শেষে একটি অনন্য ঘর দিলে ফল নিশ্চিত।
4. `DISTINCT ON`: প্রতি দলের প্রথমটি।
5. পাতা ভাগে `OFFSET` নয়, শেষ দেখা চাবি।

## নিজেকে যাচাই করুন

**১. যে ঘরটি `SELECT`-এ নেই, তা দিয়ে সাজানো যায়?**

::: details উত্তর
যায়: `SELECT name FROM items ORDER BY price`। শুধু `DISTINCT` থাকলে যায় না, কারণ এক নামের পেছনে কয়েকটি দাম থাকলে কোনটি ধরে সাজাবে?
:::

**২. NULL কোথায় বসে?**

::: details উত্তর
PostgreSQL-এ ছোট থেকে বড় সাজালে **শেষে**, উল্টোটিতে **শুরুতে**। তাই `ORDER BY area DESC` দিলে Nadia সবার ওপরে। ঠিক করতে লিখুন `ORDER BY area DESC NULLS LAST`। MySQL আর SQLite উল্টো করে।
:::

## হাতে-কলমে

(১) সবচেয়ে নতুন দুজন অতিথি। (২) প্রতি `kind`-এর সবচেয়ে সস্তা জিনিসটি, এক query-তে।

::: details সমাধান
```sql
SELECT name, joined FROM guests ORDER BY joined DESC, id LIMIT 2;
SELECT DISTINCT ON (kind) kind, name, price FROM items ORDER BY kind, price, id;
```

```text [আউটপুট]
 name  |   joined
-------+------------
 Salma | 2026-03-15
 Nadia | 2026-03-01
(2 rows)

 kind  |   name   | price
-------+----------+-------
 drink | milk tea |    20
 snack | samosa   |    10
(2 rows)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- কেন `ORDER BY` ছাড়া `LIMIT` বিপজ্জনক?
- `OFFSET` দিয়ে পাতা ভাগে একই সারি দুবার আসে কীভাবে?
- `DISTINCT ON (guest_id)` কোন সারিটি রাখে?
