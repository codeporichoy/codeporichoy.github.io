# Part 1 রিভিশন

> একটি টেবিল নিয়ে যা করা যায়, তার প্রায় সবটাই এখন আপনার হাতে।
>
> **শুরু:** `play shop`

## এক পাতায় Part 1

| অধ্যায় | এক লাইনে |
| --- | --- |
| [১. Database কী](./why-database) | ডেটা আর তার পাহারাদার |
| [২. প্রথম টেবিল](./first-table) | ঘর কাটা, ভরা, দেখা |
| [৩. SELECT](./select) | ছাঁকনি সারি বাছে, কাঁচি ঘর কাটে |
| [৪. সাজানো](./sort-limit) | টেবিল ঝুড়ি, ক্রম বলতে হয় |
| [৫. বদলানো](./changing-data) | আগে আঙুল, পরে কলম |
| [৬. NULL](./nulls) | "জানি না", তাই কারও সমান নয় |
| [৭. Type](./types) | কৌটার মাপ আজ, শান্তি পাঁচ বছর |

## মিশ্র প্রশ্ন

**১. এই query-টি কেন ভুল উত্তর দিতে পারে, যদিও error নেই?** `SELECT name FROM items WHERE price > 20 LIMIT 1` ("২০ টাকার বেশি সবচেয়ে সস্তা জিনিস")

::: details উত্তর
`ORDER BY price` নেই। ২০-র বেশি যেকোনো একটি আসবে। আজ হয়তো lemon tea-ই এল, তাই ভুলটি চোখে পড়ল না।
:::

**২. `UPDATE guests SET area = 'Banani' WHERE name = 'Salma'` দেখাল `UPDATE 3`। কী করবেন?**

::: details উত্তর
`BEGIN` দিয়ে শুরু করলে `ROLLBACK`। তিনজন Salma আছেন। এবার `id` দিয়ে বদলান। নাম কখনো পরিচয় নয় ([অধ্যায় ১৬](./keys))।
:::

**৩. "ছাড় নেই" কীভাবে রাখবেন: `0`, না `NULL`?**

::: details উত্তর
`0`। আমরা **জানি** ছাড় নেই। `NULL` মানে "ছাড় ঠিক হয়নি" বা "কেউ লেখেনি"। দুটি আলাদা হলে দুটিই রাখুন, নয়তো `NOT NULL DEFAULT 0`।
:::

**৪. `WHERE day = '2026-04-01'` চলছিল। ঘরটি `timestamptz` হতেই শূন্য সারি। কেন?**

::: details উত্তর
এখন মানে দাঁড়ায় "ঠিক মধ্যরাত"। পুরো দিন চাইলে: `WHERE at >= '2026-04-01' AND at < '2026-04-02'`। শেষে `BETWEEN` নয়, কারণ দুই মাথাই নেয়, পরের দিনের মধ্যরাতও ঢুকে যেত।
:::

## ছোট project: দোকানের প্রশ্নোত্তর

`play shop` খুলে, উত্তর না দেখে, এক এক query-তে:

1. ৫০ টাকার কমে সব drink, সস্তা আগে।
2. এপ্রিলের ২ তারিখে কয়টি অর্ডার **টেকা** (cancelled নয়)?
3. কোন কোন এলাকা থেকে অতিথি আসেন, "জানা নেই"-সহ, একবার করে।
4. মার্চে আসা অতিথিরা।
5. নতুন জিনিস `ginger tea`, drink, ৩৫ টাকা। ঢুকিয়ে তার `id` ফেরত নিন।
6. ভুলে দুবার দাম বদলানো ঠেকাতে: milk tea-র দাম ২২ করুন **শুধু যদি** এখনো ২০ থাকে। দুবার চালান।

::: details সমাধান
```sql
SELECT name, price FROM items WHERE kind = 'drink' AND price < 50 ORDER BY price;
SELECT count(*) FROM orders WHERE day = '2026-04-02' AND status <> 'cancelled';
SELECT DISTINCT coalesce(area, 'unknown') AS area FROM guests ORDER BY area;
SELECT name, joined FROM guests WHERE joined >= '2026-03-01' AND joined < '2026-04-01' ORDER BY joined;
INSERT INTO items (name, kind, price) VALUES ('ginger tea', 'drink', 35) RETURNING id;
UPDATE items SET price = 22 WHERE name = 'milk tea' AND price = 20;
UPDATE items SET price = 22 WHERE name = 'milk tea' AND price = 20;
```

```text [আউটপুট]
   name    | price
-----------+-------
 milk tea  |    20
 lemon tea |    25
(2 rows)

 count
-------
     2
(1 row)

   area
-----------
 Banani
 Dhanmondi
 Mirpur
 unknown
(4 rows)

 name  |   joined
-------+------------
 Nadia | 2026-03-01
 Salma | 2026-03-15
(2 rows)

 id
----
  8
(1 row)

INSERT 0 1
UPDATE 1
UPDATE 0
```

শেষেরটি দেখুন: দ্বিতীয়বার `UPDATE 0`। "যা দেখেছিলাম তা এখনো থাকলে তবেই" কৌশলটির নাম **optimistic lock**, আর [অধ্যায় ৩৫](./locks)-এ এটি বড় কাজে লাগবে।
:::

## সামনে যাওয়ার আগে

- [ ] `WHERE`, `ORDER BY`, `LIMIT` না দেখে লিখতে পারি
- [ ] হাতে `UPDATE` করার আগে `BEGIN` দিই
- [ ] `NULL` কোথায় সারি হারায়, তিনটি জায়গা বলতে পারি
- [ ] টাকা, মুহূর্ত, দিন আর ফোনের type জানি

এবার একটি নয়, কয়েকটি টেবিলকে একসাথে প্রশ্ন করা: [Part 2](./group-by)।
