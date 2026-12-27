# Part 2 রিভিশন

> এখন এক query-তে একটি দোকানের প্রায় যেকোনো প্রশ্নের উত্তর দিতে পারেন।
>
> **শুরু:** `play shop`

## এক পাতায় Part 2

| অধ্যায় | এক লাইনে |
| --- | --- |
| [৮. GROUP BY](./group-by) | ঢিবি করো, প্রতি ঢিবিতে এক লাইন |
| [৯. JOIN](./joins) | আঙুল মেলানো, n মিল মানে n সারি |
| [১০. LEFT JOIN](./outer-joins) | যা ঘটেনি তা-ও খবর |
| [১১. Subquery](./subqueries) | দেখাতে JOIN, যাচাই করতে EXISTS |
| [১২. WITH](./cte) | ধাপের নাম দাও, গাছ হাঁটো |
| [১৩. Window](./windows) | হিসাব করো, সারি রাখো |
| [১৪. লেখা ও তারিখ](./text-dates) | ধোয়া, কাটা, জোড়া, আর কার আজ |
| [১৫. UPSERT](./upsert) | দেখা আর লেখা এক শ্বাসে |

## কাজের আসল ক্রম

**১. FROM ও JOIN** → **২. WHERE** → **৩. GROUP BY** → **৪. HAVING** → **৫. window** → **৬. SELECT ও DISTINCT** → **৭. ORDER BY** → **৮. LIMIT**

"এই নামটি এখানে চেনে না কেন?" প্রশ্নের উত্তর প্রায় সবসময় এই লাইনে।

## মিশ্র প্রশ্ন

**১. রিপোর্টের মোট বিক্রি আসলের ঠিক দ্বিগুণ। প্রথম সন্দেহ?**

::: details উত্তর
একটি `JOIN` প্রতি সারিকে দুবার করেছে: ডান দিকে প্রতি অর্ডারে দুটি মিল। যোগ করার আগে গোটান, বা `EXISTS` দিন।
:::

**২. "প্রতি মাসে নতুন অতিথি কতজন", মানে যাঁর প্রথম অর্ডার সেই মাসে। ভাবনাটি বলুন।**

::: details উত্তর
দুই ধাপ। আগে প্রতি অতিথির প্রথম দিন: `min(day) GROUP BY guest_id`। তারপর সেই দিনগুলোকে মাসে ঢিবি করে `count(*)`। এক ধাপে করতে গেলে সবাই আটকান।
:::

**৩. `LEFT JOIN` দিলাম, তবু শূন্য বিক্রির জিনিস আসছে না। দুটি সম্ভাব্য কারণ?**

::: details উত্তর
`WHERE`-এ ডান টেবিলের শর্ত, অথবা পরে একটি `INNER JOIN`। দুটিই ফাঁকা সারি ফেলে দেয়।
:::

**৪. "সেরা তিন অতিথি" চাইতে `row_number`, না `rank`?**

::: details উত্তর
পুরস্কার ঠিক তিনটি হলে `row_number` আর একটি ন্যায্য দ্বিতীয় শর্ত (যেমন কে আগে পৌঁছেছেন)। সমান হলে সবাই পাবেন হলে `rank`। প্রশ্নটি SQL-এর নয়, রিনার।
:::

## ছোট project: মাসের রিপোর্ট

এক query-তে, `WITH` দিয়ে: প্রতি অতিথির (অর্ডার না করা মানুষসহ) টেকা অর্ডারের সংখ্যা, মোট টাকা, মোটের ক্রম, শেষ কবে এসেছেন, আর প্রিয় জিনিস (সবচেয়ে বেশি `qty`, সমান হলে নামের ক্রমে প্রথমটি)।

::: details সমাধান
```sql
WITH bought AS (
  SELECT o.guest_id, o.id AS order_id, o.day, i.name AS item, l.qty, l.qty * l.price AS taka
  FROM orders o JOIN order_lines l ON l.order_id = o.id JOIN items i ON i.id = l.item_id
  WHERE o.status <> 'cancelled' AND o.guest_id IS NOT NULL
), sums AS (
  SELECT guest_id, count(DISTINCT order_id) AS orders, sum(taka) AS taka, max(day) AS last_visit
  FROM bought GROUP BY guest_id
), favourite AS (
  SELECT DISTINCT ON (guest_id) guest_id, item FROM bought
  GROUP BY guest_id, item ORDER BY guest_id, sum(qty) DESC, item
)
SELECT g.name, coalesce(s.orders, 0) AS orders, coalesce(s.taka, 0) AS taka,
       rank() OVER (ORDER BY coalesce(s.taka, 0) DESC) AS place, s.last_visit, f.item AS favourite
FROM guests g LEFT JOIN sums s ON s.guest_id = g.id LEFT JOIN favourite f ON f.guest_id = g.id
ORDER BY place, g.name;
```

```text [আউটপুট]
 name  | orders | taka | place | last_visit | favourite
-------+--------+------+-------+------------+-----------
 Karim |      2 |  290 |     1 | 2026-04-04 | milk tea
 Bhola |      2 |  210 |     2 | 2026-04-03 | coffee
 Mitu  |      3 |  185 |     3 | 2026-04-03 | milk tea
 Nadia |      1 |   50 |     4 | 2026-04-04 | lemon tea
 Salma |      0 |    0 |     5 |            |
 Tuhin |      0 |    0 |     5 |            |
(6 rows)
```

Tuhin আর Salma দুজনই পঞ্চম, শূন্য টাকায়। প্রতি ধাপ আলাদা চালিয়ে হাতে মিলিয়ে নিন। এমন রিপোর্ট লেখা মানে এই মেলানোটাই।
:::

## সামনে যাওয়ার আগে

- [ ] প্রতি `JOIN`-এ বলতে পারি সারি বাড়বে কি না
- [ ] ডানের শর্ত কেন `ON`-এ, উদাহরণসহ বলতে পারি
- [ ] প্রতি দলে সেরা n অন্তত দুভাবে লিখতে পারি
- [ ] কাজের আট ধাপের ক্রম মুখস্থ নয়, বুঝি

এতদিন অন্যের বানানো টেবিলে প্রশ্ন করেছি। এবার **নিজে** টেবিল নকশা করা: [Part 3](./keys)।
