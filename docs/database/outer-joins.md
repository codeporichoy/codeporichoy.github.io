# ১০. LEFT JOIN: যারা নেই তারাও

> **এই অধ্যায় শেষে পারবেন:** "শূন্য"-সহ রিপোর্ট বানাতে, "কে কে করেনি" খুঁজতে, আর `LEFT JOIN`-কে ভুল করে `INNER` বানিয়ে ফেলা এড়াতে।
>
> **আগে জানা দরকার:** [JOIN](./joins), [NULL](./nulls)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

রিনা চাইলেন, "প্রতি জিনিস কত বিক্রি হলো, তালিকা দাও।" তুহিন দিল ছয়টি। রিনা ভ্রু কুঁচকালেন, "Mango juice কই?" "ওটা তো একটাও বিক্রি হয়নি।" "সেটাই তো আমার **জানা দরকার** ছিল!"

যা ঘটেনি, তা-ও খবর। `INNER JOIN` সেই খবর চুপচাপ ফেলে দেয়।

## সহজ করে ভাবুন: হাজিরা খাতা

শিক্ষক হাজিরা নেন নামের তালিকা ধরে। কেউ না এলে নামটি বাদ যায় না, পাশে **ফাঁকা** থাকে। `LEFT JOIN` তা-ই: বাঁয়ের সবাই থাকবে, ডানে মিল না থাকলে ডানের ঘরগুলো `NULL`।

| Join | কে কে থাকে |
| --- | --- |
| `INNER` | দুই দিকেই যারা আছে |
| `LEFT` | বাঁয়ের সবাই |
| `RIGHT` | ডানের সবাই (উল্টে `LEFT` লিখুন, পড়া সহজ) |
| `FULL` | দুই দিকের সবাই |

## কোডে দেখি

### ১. শূন্যসহ রিপোর্ট

```sql
SELECT i.name, coalesce(sum(l.qty), 0) AS sold
FROM items i LEFT JOIN order_lines l ON l.item_id = i.id
GROUP BY i.id ORDER BY sold DESC, i.name;
```

```text [আউটপুট]
    name     | sold
-------------+------
 milk tea    |    9
 samosa      |    5
 cake        |    4
 bun         |    3
 coffee      |    3
 lemon tea   |    3
 mango juice |    0
(7 rows)
```

Mango juice এল, `0`-সহ।

### ২. count-এর ফাঁদ

```sql
SELECT g.name, count(*) AS wrong, count(o.id) AS right
FROM guests g LEFT JOIN orders o ON o.guest_id = g.id
GROUP BY g.id ORDER BY g.id;
```

```text [আউটপুট]
 name  | wrong | right
-------+-------+-------
 Mitu  |     3 |     3
 Bhola |     2 |     2
 Karim |     2 |     2
 Tuhin |     1 |     1
 Nadia |     1 |     1
 Salma |     1 |     0
(6 rows)
```

Salma-র একটিও অর্ডার নেই, তবু `count(*)` বলছে ১! কারণ তাঁর **সারি**টি আছে, শুধু ডান দিক ফাঁকা। `LEFT JOIN`-এর পরে সবসময় ডান টেবিলের একটি ঘর গুনুন।

### ৩. শর্তটি কোথায় বসল?

"সবাইকে দেখাও, সঙ্গে ৩ এপ্রিলের অর্ডার, থাকলে।"

```sql
SELECT g.name, o.id FROM guests g LEFT JOIN orders o ON o.guest_id = g.id
WHERE o.day = '2026-04-03' ORDER BY g.id;

SELECT g.name, o.id FROM guests g LEFT JOIN orders o ON o.guest_id = g.id AND o.day = '2026-04-03'
ORDER BY g.id;
```

```text [আউটপুট]
 name  | id
-------+----
 Mitu  |  7
 Bhola |  8
(2 rows)

 name  | id
-------+----
 Mitu  |  7
 Bhola |  8
 Karim |
 Tuhin |
 Nadia |
 Salma |
(6 rows)
```

প্রথমটিতে `LEFT` কোনো কাজেই এল না। মিল না থাকা মানুষের `o.day` হলো `NULL`, আর `WHERE` `NULL` ফেলে দেয়। এটি সবচেয়ে বেশি দেখা ভুলগুলোর একটি।

**নিয়ম:** ডান টেবিলের শর্ত `ON`-এ, বাঁ টেবিলের শর্ত `WHERE`-এ।

### ৪. কে কে নেই: anti join

```sql
SELECT g.name FROM guests g LEFT JOIN orders o ON o.guest_id = g.id WHERE o.id IS NULL;
SELECT i.name FROM items i WHERE NOT EXISTS (SELECT 1 FROM order_lines l WHERE l.item_id = i.id);
```

```text [আউটপুট]
 name
-------
 Salma
(1 row)

    name
-------------
 mango juice
(1 row)
```

দুটি লেখার ধরন, একই কাজ। PostgreSQL ভেতরেও দুটিকে একইভাবে চালায়। `NOT EXISTS` পড়তে সহজ: "এমন জিনিস, যার কোনো বিক্রি নেই।"

### ৫. ফাঁকা দিনগুলো: generate_series

বিক্রি না হওয়া দিন কোনো টেবিলেই নেই। তাই দিনের তালিকা আগে **বানান**:

```sql
SELECT d::date AS day, count(o.id) AS orders
FROM generate_series(date '2026-04-01', date '2026-04-06', interval '1 day') AS d
LEFT JOIN orders o ON o.day = d
GROUP BY d ORDER BY d;
```

```text [আউটপুট]
    day     | orders
------------+--------
 2026-04-01 |      3
 2026-04-02 |      3
 2026-04-03 |      2
 2026-04-04 |      2
 2026-04-05 |      0
 2026-04-06 |      0
(6 rows)
```

৫ আর ৬ তারিখে শূন্য। Chart আঁকার আগে এটি না করলে রেখাটি ওই দুই দিন লাফ দিয়ে পার হয়ে যেত, যেন কিছুই হয়নি।

## বলুন তো, কয় সারি?

১০টি অর্ডার, ৬ জন অতিথি, ১টি অর্ডারের অতিথি জানা নেই, ১ জনের কোনো অর্ডার নেই। `orders FULL JOIN guests`?

::: details উত্তর দেখুন
**১১।** মিল আছে ৯টি, সঙ্গে অচেনা অর্ডারটি (ডান ফাঁকা), আর Salma (বাঁ ফাঁকা)। দুটি তালিকা মিলিয়ে **দুই দিকেরই** গরমিল ধরতে `FULL JOIN` চমৎকার, যেমন ব্যাংকের হিসাব আর নিজের খাতা।
:::

## সাধারণ ভুল

**১. `LEFT JOIN`-এর পরে `INNER JOIN`।** `guests LEFT JOIN orders ... JOIN order_lines ON l.order_id = o.id` লিখলে যাঁর অর্ডার নেই তিনি আবার হারান। শিকলের বাকিগুলোও `LEFT` লাগবে।

**২. সবখানে `LEFT JOIN`, "নিরাপদ" ভেবে।** তাহলে পাঠক বোঝেন না কোথায় সত্যিই ফাঁকা থাকতে পারে। `guest_id NOT NULL` হলে `JOIN`-ই ঠিক।

**৩. `IS NULL` এমন ঘরে, যেটি এমনিতেই `NULL` হতে পারে।** "নেই" খুঁজতে ডানের **primary key** দেখুন।

## পাঁচ লাইনে সারাংশ

1. `LEFT JOIN`: বাঁয়ের সবাই, ডান ফাঁকা হতে পারে।
2. ডানের শর্ত `ON`-এ, `WHERE`-এ নয়।
3. গুনতে হলে `count(ডানের ঘর)`।
4. "কে নেই": `NOT EXISTS`।
5. ফাঁকা দিন চাইলে দিনের তালিকা আগে বানান।

## নিজেকে যাচাই করুন

**১. `WHERE o.day = '2026-04-03' OR o.day IS NULL` দিলে কি অংশ ৩-এর প্রথমটি ঠিক হয়?**

::: details উত্তর
না! Karim-এর অর্ডার আছে, কিন্তু অন্য দিনে। তাঁর সারিগুলোর `day` `NULL` নয়, আবার ৩ তারিখও নয়, তাই তিনি পুরো বাদ। শর্ত `ON`-এ রাখাই একমাত্র ঠিক পথ।
:::

**২. কোনো query-তে অতিথির সংখ্যা কমে গেল। প্রথমে কী দেখবেন?**

::: details উত্তর
কোন `JOIN`-এ কমল। একটি একটি করে `JOIN` যোগ করে `count(DISTINCT g.id)` দেখুন। যেখানে কমে, সেখানে হয় মিল নেই, নয় `WHERE` ফাঁকাদের ফেলছে।
:::

## হাতে-কলমে

প্রতি **এলাকা**য় কতজন অতিথি আর মোট কত `paid` অর্ডার, শূন্যসহ। এলাকা জানা না থাকলে `unknown`।

::: details সমাধান
```sql
SELECT coalesce(g.area, 'unknown') AS area, count(DISTINCT g.id) AS guests, count(o.id) AS paid_orders
FROM guests g LEFT JOIN orders o ON o.guest_id = g.id AND o.status = 'paid'
GROUP BY g.area ORDER BY paid_orders DESC, area;
```

```text [আউটপুট]
   area    | guests | paid_orders
-----------+--------+-------------
 Mirpur    |      2 |           4
 Banani    |      2 |           2
 unknown   |      1 |           1
 Dhanmondi |      1 |           0
(4 rows)
```

`count(DISTINCT g.id)`, কারণ join-এর পরে একজন কয়েকবার এসেছেন। Dhanmondi শূন্য: Tuhin-এর একমাত্র অর্ডারটি বাতিল।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `WHERE`-এ ডানের শর্ত দিলে কী হয়, আর কেন?
- `count(*)` কোথায় মিথ্যা বলে?
- ফাঁকা দিন দেখানোর কৌশলটি কী?
