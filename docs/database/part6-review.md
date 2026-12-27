# Part 6 রিভিশন

> App আর database-এর মাঝের পথটুকুতেই বেশির ভাগ ধীরতা আর বেশির ভাগ চুরি।
>
> **শুরু:** `play shop`

## এক পাতায় Part 6

| অধ্যায় | এক লাইনে |
| --- | --- |
| [৩৯. Python থেকে](./from-app) | ছাপানো ফর্ম: হুকুম আলাদা, মান আলাদা |
| [৪০. Pool](./pooling) | স্থায়ী কর্মচারী, প্রতিবার নিয়োগ নয় |
| [৪১. ORM](./orm) | দশবার বাজার নয়, একবার |
| [৪২. Function ও trigger](./functions) | বাক্সের গায়ের ঘণ্টা |
| [৪৩. Security](./security) | মাস্টার চাবি নয়, যার যার চাবি |
| [৪৪. Search](./search) | বইয়ের পেছনের নির্ঘণ্ট |
| [৪৫. Vector](./vectors) | অর্থের মানচিত্র |

## এক অনুরোধের পথ

**১. App pool থেকে connection নেয়** → **২. `BEGIN`** → **৩. `SET LOCAL app.shop_id`** → **৪. parameter দেওয়া query, N+1 ছাড়া** → **৫. `COMMIT`** → **৬. connection ফেরত** → **৭. তারপর SMS, payment**

## মিশ্র প্রশ্ন

**১. Pool ১০, প্রতি অনুরোধে ২০টি query, প্রতিটি ১ ms যাওয়া-আসা + ০.২ ms কাজ। সেকেন্ডে কত অনুরোধ? N+1 সারিয়ে ২টি query হলে?**

::: details উত্তর
আগে ২০ × ১.২ = ২৪ ms, দশটি connection-এ সেকেন্ডে প্রায় **৪১৬**। পরে ২.৪ ms, প্রায় **৪১৬০**। Database-এ এক টাকাও খরচ না করে দশ গুণ। পথটাই ছিল দামি।
:::

**২. RLS চালু, তবু এক দোকান আরেক দোকানের তথ্য দেখল। তিনটি সন্দেহ?**

::: details উত্তর
App টেবিলের মালিক বা superuser হিসেবে ঢুকছে। `SET` (LOCAL ছাড়া) আগের অনুরোধ থেকে connection-এ রয়ে গেছে। বা কোনো view `security_invoker` ছাড়া।
:::

**৩. Trigger দিয়ে `updated_at`, না ORM দিয়ে?**

::: details উত্তর
যদি **সব** লেখা ওই app দিয়ে আসে, ORM-ই চলে। Script, psql বা দ্বিতীয় app থাকলে trigger, কারণ সে কাউকে ভোলে না।
:::

**৪. খোঁজার পাতায় "আদা চা" লিখলে কিছু আসে না, অথচ "Ginger tea" আছে। কোন পথ?**

::: details উত্তর
শব্দ বা trigram দুটিই ব্যর্থ, অক্ষরই আলাদা। বহু ভাষা বোঝে এমন model-এর embedding, বা হাতে লেখা প্রতিশব্দের একটি টেবিল। ছোট মেনুতে দ্বিতীয়টি সোজা আর নিশ্চিত।
:::

## ছোট project: নিরাপদ অর্ডার

`place_order(guest, lines)` লিখুন: pool থেকে, এক transaction-এ, দাম **database থেকে** নিয়ে (অতিথির পাঠানো দাম নয়), সব লাইন এক query-তে, অচেনা খাবারে সব বাতিল। App চলবে ছোট ক্ষমতার role-এ।

::: details সমাধান
```sql
CREATE ROLE shop_app LOGIN PASSWORD 'shop-secret';
GRANT SELECT ON guests, items TO shop_app;
GRANT SELECT, INSERT ON orders, order_lines TO shop_app;
```

```python
from psycopg_pool import ConnectionPool

class UnknownItem(Exception):
    pass

pool = ConnectionPool("postgresql://shop_app:shop-secret@localhost/play", min_size=2, max_size=2, open=True)

def place_order(guest, lines):
    names, amounts = list(lines), list(lines.values())
    with pool.connection() as db:
        order = db.execute("INSERT INTO orders (guest_id, day) VALUES (%s, '2026-04-01') RETURNING id", [guest]).fetchone()[0]
        added = db.execute("""
            INSERT INTO order_lines (order_id, item_id, qty, price)
            SELECT %s, items.id, asked.qty, items.price
            FROM unnest(%s::text[], %s::int[]) AS asked(name, qty) JOIN items USING (name)
            RETURNING qty * price""", [order, names, amounts]).fetchall()
        if len(added) != len(lines):
            raise UnknownItem(names)
        return order, sum(row[0] for row in added)

print(place_order(1, {"milk tea": 2, "bun": 1}))
try:
    place_order(1, {"milk tea": 1, "pizza": 1})
except UnknownItem as problem:
    print("refused:", problem)
with pool.connection() as db:
    print(db.execute("SELECT count(*) FROM orders WHERE day = '2026-04-01'").fetchone())
pool.close()
```

```text [আউটপুট]
(11, 55)
refused: ['milk tea', 'pizza']
(4,)
```

`raise` হতেই `with` পুরোটা ফিরিয়ে দিল, খালি অর্ডারও রইল না। আর `unnest` দিয়ে যত লাইনই হোক, মাত্র দুটি query।
:::

## সামনে যাওয়ার আগে

- [ ] আমার code-এ কোথাও `f"SELECT ..."`-এ মান বসে না
- [ ] সব server মিলিয়ে মোট connection জানি
- [ ] গুরুত্বপূর্ণ পাতাগুলোর query-সংখ্যা test-এ বাঁধা
- [ ] App চলে নিজের ছোট ক্ষমতার role-এ

App চলছে। এবার **একে বাঁচিয়ে রাখা**: [Part 7](./backup)।
