# ২১. View ও materialized view

> **এই অধ্যায় শেষে পারবেন:** বারবার লেখা query-কে একটি নাম দিতে, আর ভারী রিপোর্টের উত্তর জমিয়ে রেখে কাউকে না আটকে নতুন করতে।
>
> **আগে জানা দরকার:** [JOIN](./joins), [ইচ্ছা করে copy](./denormalization)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

রিনা প্রতিদিন একই চশমা পরে খাতা দেখেন: "বাতিলগুলো বাদ, মোটসহ, নামসহ"। একদিন তুহিনকে বললেন, "এই চশমাটা দেয়ালে ঝোলালাম। যে দেখবে, সে এটা পরে দেখবে।"

মামা অন্য পথ নিলেন। তিনি রোজ সকালে পুরো রিপোর্টের একটি **ছবি** তুলে দেয়ালে টাঙান। দেখতে এক পলক, কিন্তু ছবিটি সকালের।

চশমা হলো view। ছবি হলো materialized view।

## সহজ করে ভাবুন

| | View (চশমা) | Materialized view (ছবি) |
| --- | --- | --- |
| জমা রাখে | শুধু query-টি | উত্তরটিও |
| সবসময় তাজা | হ্যাঁ | না, `REFRESH` করলে তাজা |
| গতি | ভেতরের query যত | একটি টেবিল পড়ার মতো |
| Index | নিজের নেই | দেওয়া যায় |

## কোডে দেখি

### ১. চশমা

```sql
CREATE VIEW sales AS
SELECT o.id AS order_id, o.day, g.name AS guest, i.name AS item, i.kind, l.qty, l.qty * l.price AS taka
FROM orders o JOIN order_lines l ON l.order_id = o.id JOIN items i ON i.id = l.item_id
LEFT JOIN guests g ON g.id = o.guest_id
WHERE o.status <> 'cancelled';

SELECT kind, sum(taka) FROM sales GROUP BY kind ORDER BY kind;
SELECT item, qty FROM sales WHERE guest = 'Bhola' ORDER BY item;
```

```text [আউটপুট]
CREATE VIEW
 kind  | sum
-------+-----
 drink | 435
 snack | 335
(2 rows)

  item  | qty
--------+-----
 bun    |   2
 coffee |   1
 coffee |   2
(3 rows)
```

"বাতিল বাদ" নিয়মটি এখন **এক জায়গায়**। কাল `refunded` যোগ হলে একটি view বদলালেই সব রিপোর্ট ঠিক।

### ২. View কি ধীর?

```sql
EXPLAIN (COSTS OFF) SELECT item, qty FROM sales WHERE order_id = 8;
```

```text [আউটপুট]
                          QUERY PLAN
---------------------------------------------------------------
 Nested Loop
   ->  Index Scan using orders_pkey on orders o
         Index Cond: (id = 8)
         Filter: (status <> 'cancelled'::text)
   ->  Hash Join
         Hash Cond: (i.id = l.item_id)
         ->  Seq Scan on items i
         ->  Hash
               ->  Bitmap Heap Scan on order_lines l
                     Recheck Cond: (order_id = 8)
                     ->  Bitmap Index Scan on order_lines_pkey
                           Index Cond: (order_id = 8)
(12 rows)
```

PostgreSQL view-টি **খুলে** আপনার query-র সঙ্গে মিশিয়ে নেয়, তারপর একসাথে পরিকল্পনা করে। শর্তটি একদম ভেতরে নেমে গেছে (`order_id = 8`)। `guests`-এর নামগন্ধ নেই, কারণ কেউ `guest` চায়নি! View নিজে কোনো দাম নেয় না।

### ৩. ছবি

```sql
CREATE MATERIALIZED VIEW daily AS
SELECT day, count(DISTINCT order_id) AS orders, sum(taka) AS taka FROM sales GROUP BY day;
CREATE UNIQUE INDEX ON daily (day);

INSERT INTO orders (guest_id, day) VALUES (1, '2026-04-05');
INSERT INTO order_lines VALUES (11, 6, 1, 80);
SELECT max(day) FROM daily;
REFRESH MATERIALIZED VIEW CONCURRENTLY daily;
SELECT * FROM daily ORDER BY day DESC LIMIT 2;
```

```text [আউটপুট]
SELECT 4
CREATE INDEX
INSERT 0 1
INSERT 0 1
    max
------------
 2026-04-04
(1 row)

REFRESH MATERIALIZED VIEW
    day     | orders | taka
------------+--------+------
 2026-04-05 |      1 |   80
 2026-04-04 |      2 |  250
(2 rows)
```

নতুন অর্ডারটি ছবিতে আসেনি, যতক্ষণ না `REFRESH` হলো।

`CONCURRENTLY` ছাড়া `REFRESH` চলাকালে কেউ ছবিটি **পড়তেও** পারে না। সঙ্গে দিলে পারে, শুধু একটি `UNIQUE` index চাই, যেন কোন সারি বদলাল তা মেলানো যায়। দুটিতেই পুরো query আবার চলে, শুধু নতুন অংশ নয়।

কে `REFRESH` চালাবে? কেউ নিজে থেকে না। Cron, app-এর scheduler, বা `pg_cron` extension।

### ৪. View দিয়ে লুকানো

```sql
CREATE VIEW guests_public AS SELECT id, name FROM guests;
CREATE ROLE helper;
GRANT SELECT ON guests_public TO helper;
SET ROLE helper;
SELECT name FROM guests_public WHERE id = 1;
SELECT area FROM guests;
RESET ROLE;
```

```text [আউটপুট]
CREATE VIEW
CREATE ROLE
GRANT
SET
 name
------
 Mitu
(1 row)

ERROR:  permission denied for table guests
RESET
```

সাহায্যকারী নাম দেখেন, এলাকা দেখেন না। View চলে তার **মালিকের** অনুমতিতে। যিনি দেখছেন তাঁর অনুমতিতে চালাতে `WITH (security_invoker = true)`, [row level security](./security) ব্যবহার করলে এটি জরুরি।

## বলুন তো, চশমা, না ছবি?

(ক) ব্যাংকের balance। (খ) গত বছরের মাসভিত্তিক রিপোর্ট, ২০ সেকেন্ড লাগে। (গ) "চালু পণ্য", মানে `deleted_at IS NULL`।

::: details উত্তর দেখুন
**ক: চশমা** (বা আসল টেবিল)। পুরোনো balance মানে ঝগড়া।
**খ: ছবি।** গত বছর বদলায় না, রাতে একবার যথেষ্ট।
**গ: চশমা।** ছোট শর্ত, সবখানে লাগে।
:::

## সাধারণ ভুল

**১. View-এর ওপর view, তার ওপর view।** চতুর্থ তলায় কেউ জানে না নিচে কতগুলো join চলছে। দুই তলার বেশি হলে থামুন।

**২. View-এ `SELECT *`।** ঘরগুলো বানানোর দিনেই ঠিক হয়ে যায়। টেবিলে নতুন ঘর এলে view-এ আসে না।

**৩. ছবির বয়স না দেখানো।** রিপোর্টে লিখুন "সকাল ৬টা পর্যন্ত"। নইলে কেউ বলবেন "সংখ্যা ভুল", আর আপনি এক ঘণ্টা খুঁজবেন।

## পাঁচ লাইনে সারাংশ

1. View একটি নাম দেওয়া query, কিছু জমা রাখে না।
2. নিয়ম এক জায়গায়, আর গতিতে কোনো দাম নেই।
3. Materialized view উত্তর জমায়, `REFRESH` পর্যন্ত পুরোনো।
4. `CONCURRENTLY` চাইলে `UNIQUE` index।
5. View দিয়ে ঘর লুকানো যায়।

## নিজেকে যাচাই করুন

**১. View-এ `INSERT` করা যায়?**

::: details উত্তর
সহজ view-এ (এক টেবিল, কোনো `GROUP BY` নেই) যায়, PostgreSQL আসল টেবিলে পাঠিয়ে দেয়। `WITH CHECK OPTION` দিলে এমন সারি ঢোকানো যায় না যা view নিজেই দেখাবে না। জটিল view-এ না।
:::

**২. টেবিলের একটি ঘর মুছতে গিয়ে error: "other objects depend on it"। কেন?**

::: details উত্তর
কোনো view সেই ঘর ব্যবহার করে। ভালো খবর: না বললে জানতেনই না কী ভাঙছেন। আগে view বদলান, তারপর ঘর। না পড়ে `CASCADE` দেবেন না, view-গুলোও মুছে যাবে।
:::

## হাতে-কলমে

`top_items` materialized view: প্রতি জিনিসের মোট বিক্রি আর ক্রম, শূন্যসহ। তারপর এমন একটি query লিখুন, যেটি বলে ছবিটি এখনো ঠিক আছে কি না।

::: details সমাধান
```sql
CREATE MATERIALIZED VIEW top_items AS
SELECT i.name, coalesce(sum(s.taka), 0) AS taka, rank() OVER (ORDER BY coalesce(sum(s.taka), 0) DESC) AS place
FROM items i LEFT JOIN sales s ON s.item = i.name GROUP BY i.name;
SELECT * FROM top_items ORDER BY place LIMIT 3;

UPDATE order_lines SET qty = 5 WHERE order_id = 2;
SELECT (SELECT sum(taka) FROM top_items) AS picture, (SELECT sum(taka) FROM sales) AS truth;
```

```text [আউটপুট]
SELECT 7
   name   | taka | place
----------+------+-------
 cake     |  320 |     1
 coffee   |  180 |     2
 milk tea |  180 |     2
(3 rows)

UPDATE 1
 picture | truth
---------+-------
     850 |  1090
(1 row)
```

দুটি মোট না মিললে ছবিটি পুরোনো। সস্তা একটি পরীক্ষা, নজর রাখার তালিকায় ([অধ্যায় ৫১](./monitoring)) রাখার মতো।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চশমা আর ছবির তফাত?
- View কেন ধীর নয়?
- `REFRESH ... CONCURRENTLY`-র কী লাগে, আর কেন?
