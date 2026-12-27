# ৬২. Project: রিনার দোকানের পুরো database

> **এই অধ্যায় শেষে পারবেন:** খালি কাগজ থেকে একটি দোকানের database বানাতে: প্রয়োজন, নকশা, নিয়ম, অর্ডার নেওয়া, SMS-এর লাইন, index, ক্ষমতা, আর ভিড়ের পরীক্ষা।
>
> **আগে জানা দরকার:** Part 1 থেকে 6
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

রিনার দোকান এখন online-এও অর্ডার নেয়। তিনি বললেন, "কেক একটা থাকলে দুজনকে বিক্রি কোরো না। দাম বদলালে পুরোনো রসিদ যেন না বদলায়। আর অর্ডার হলে অতিথি যেন SMS পান, **ঠিক একবার**।"

তিনটি বাক্য। প্রতিটির পেছনে এই বইয়ের একটি করে Part।

## সহজ করে ভাবুন: বানানোর ক্রম

**১. বাক্য থেকে নিয়ম** → **২. নিয়ম থেকে টেবিল আর constraint** → **৩. প্রধান কাজগুলো (query)** → **৪. সেই query-র index** → **৫. ক্ষমতা** → **৬. ভিড়ে পরীক্ষা**

| রিনা যা বললেন | Database-এ |
| --- | --- |
| "একটা থাকলে দুজনকে নয়" | `CHECK (stock >= 0)` + এক শ্বাসে কমানো |
| "পুরোনো রসিদ বদলাবে না" | লাইনে তখনকার দামের কপি |
| "SMS ঠিক একবার" | outbox, একই transaction-এ |
| "দুবার click করলে?" | `UNIQUE request_id` |
| "বাতিল করলে গুদামে ফেরত" | অবস্থা বদলের নিয়ম |

## কোডে দেখি

### ১. নকশা

```sql
CREATE TYPE order_state AS ENUM ('placed', 'paid', 'cancelled');

CREATE TABLE guests (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone     text NOT NULL UNIQUE CHECK (phone ~ '^01[3-9][0-9]{8}$'),
  name      text NOT NULL CHECK (name <> ''),
  joined_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE items (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL UNIQUE,
  price int  NOT NULL CHECK (price > 0),
  stock int  NOT NULL CHECK (stock >= 0),
  sold  boolean NOT NULL DEFAULT true
);

CREATE TABLE orders (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  guest_id   bigint NOT NULL REFERENCES guests,
  request_id uuid NOT NULL UNIQUE,
  state      order_state NOT NULL DEFAULT 'placed',
  total      int NOT NULL CHECK (total > 0),
  placed_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE order_lines (
  order_id bigint NOT NULL REFERENCES orders ON DELETE CASCADE,
  item_id  bigint NOT NULL REFERENCES items,
  qty      int NOT NULL CHECK (qty BETWEEN 1 AND 50),
  price    int NOT NULL CHECK (price > 0),
  PRIMARY KEY (order_id, item_id)
);

CREATE TABLE outbox (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  phone   text NOT NULL,
  body    text NOT NULL,
  sent_at timestamptz
);

INSERT INTO guests (phone, name) VALUES ('01711111111', 'Mitu'), ('01822222222', 'Karim');
INSERT INTO items (name, price, stock) VALUES ('tea', 20, 100), ('bun', 15, 50), ('cake', 80, 1);
```

`total` একটি জমা রাখা নকল (লাইন থেকে বের করা যায়)। রেখেছি কারণ রসিদ আর তালিকার পাতায় বারবার লাগে, আর অর্ডার হওয়ার পর লাইন বদলায় না।

### ২. অর্ডার নেওয়া

পুরো কাজটি একটি function-এ, এক transaction-এ:

```sql
CREATE FUNCTION place_order(asked_by bigint, request uuid, wanted jsonb) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
  new_id bigint; bill int; got int;
BEGIN
  SELECT id INTO new_id FROM orders WHERE request_id = request;
  IF FOUND THEN RETURN new_id; END IF;                            -- the second click gets the first order

  -- lock the items in one fixed order, so two orders can never wait for each other
  PERFORM 1 FROM items WHERE name IN (SELECT jsonb_object_keys(wanted)) ORDER BY id FOR UPDATE;

  SELECT count(*), sum(i.price * w.qty::int) INTO got, bill
  FROM jsonb_each_text(wanted) AS w(name, qty) JOIN items i ON i.name = w.name AND i.sold;
  IF got IS DISTINCT FROM (SELECT count(*) FROM jsonb_object_keys(wanted)) OR got = 0 THEN
    RAISE EXCEPTION 'unknown item' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO orders (guest_id, request_id, total) VALUES (asked_by, request, bill) RETURNING id INTO new_id;
  INSERT INTO order_lines (order_id, item_id, qty, price)
    SELECT new_id, i.id, w.qty::int, i.price FROM jsonb_each_text(wanted) AS w(name, qty) JOIN items i USING (name);
  UPDATE items SET stock = stock - line.qty FROM order_lines line WHERE line.order_id = new_id AND line.item_id = items.id;
  INSERT INTO outbox (phone, body)
    SELECT phone, format('Order %s: %s taka', new_id, bill) FROM guests WHERE id = asked_by;
  RETURN new_id;
END $$;

SELECT place_order(1, '00000000-0000-0000-0000-000000000001', '{"tea": 2, "cake": 1}') AS first_click;
SELECT place_order(1, '00000000-0000-0000-0000-000000000001', '{"tea": 2, "cake": 1}') AS second_click;
SELECT place_order(2, '00000000-0000-0000-0000-000000000002', '{"cake": 1}');
SELECT place_order(2, '00000000-0000-0000-0000-000000000003', '{"tea": 1, "pizza": 1}');
SELECT name, stock FROM items ORDER BY id;
SELECT body FROM outbox;
```

```text [আউটপুট]
CREATE FUNCTION
 first_click
-------------
           1
(1 row)

 second_click
--------------
            1
(1 row)

ERROR:  new row for relation "items" violates check constraint "items_stock_check"
DETAIL:  Failing row contains (3, cake, 80, -1, t).
CONTEXT:  SQL statement "UPDATE items SET stock = stock - line.qty FROM order_lines line WHERE line.order_id = new_id AND line.item_id = items.id"
PL/pgSQL function place_order(bigint,uuid,jsonb) line 20 at SQL statement
ERROR:  unknown item
CONTEXT:  PL/pgSQL function place_order(bigint,uuid,jsonb) line 14 at RAISE
 name | stock
------+-------
 tea  |    98
 bun  |    50
 cake |     0
(3 rows)

       body
-------------------
 Order 1: 120 taka
(1 row)
```

কেক শেষ, তাই Karim পেলেন `items_stock_check`। App সেটি দেখে বলবে "কেক এইমাত্র শেষ"। আর কোনো ব্যর্থ চেষ্টার SMS নেই, কারণ `outbox`-ও একই transaction-এ ফিরে গেছে।

### ৩. দাম বদলালে পুরোনো রসিদ

```sql
UPDATE items SET price = 25 WHERE name = 'tea';
SELECT i.name, line.qty, line.price AS then_price, i.price AS now_price FROM order_lines line JOIN items i ON i.id = line.item_id WHERE order_id = 1 ORDER BY i.id;
```

```text [আউটপুট]
UPDATE 1
 name | qty | then_price | now_price
------+-----+------------+-----------
 tea  |   2 |         20 |        25
 cake |   1 |         80 |        80
(2 rows)
```

### ৪. অবস্থার নিয়ম

`placed` থেকে `paid` বা `cancelled`। `paid` থেকে আর কোথাও নয়। বাতিলে গুদামে ফেরত:

```sql
CREATE FUNCTION order_moves() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF old.state <> 'placed' THEN
    RAISE EXCEPTION 'an order that is % cannot become %', old.state, new.state USING ERRCODE = 'check_violation';
  END IF;
  IF new.state = 'cancelled' THEN
    UPDATE items SET stock = stock + line.qty FROM order_lines line WHERE line.order_id = new.id AND line.item_id = items.id;
  END IF;
  RETURN new;
END $$;
CREATE TRIGGER order_moves BEFORE UPDATE OF state ON orders
FOR EACH ROW WHEN (old.state IS DISTINCT FROM new.state) EXECUTE FUNCTION order_moves();

UPDATE orders SET state = 'cancelled' WHERE id = 1;
SELECT name, stock FROM items ORDER BY id;
UPDATE orders SET state = 'paid' WHERE id = 1;
```

```text [আউটপুট]
CREATE FUNCTION
CREATE TRIGGER
UPDATE 1
 name | stock
------+-------
 tea  |   100
 bun  |    50
 cake |     1
(3 rows)

ERROR:  an order that is cancelled cannot become paid
CONTEXT:  PL/pgSQL function order_moves() line 4 at RAISE
```

### ৫. SMS-এর কর্মী

```python
import json
import threading
import uuid
import psycopg

URL = "postgresql://postgres:secret@localhost/play"

def send_waiting(sms, name="worker"):
    with psycopg.connect(URL) as db:
        while True:
            with db.transaction():
                row = db.execute("SELECT id, phone, body FROM outbox WHERE sent_at IS NULL ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED").fetchone()
                if row is None:
                    return
                sms(row[0], row[1], row[2])
                db.execute("UPDATE outbox SET sent_at = now() WHERE id = %s", [row[0]])

send_waiting(lambda number, phone, body: print("SMS", phone, "|", body))
```

```text [আউটপুট]
SMS 01711111111 | Order 1: 120 taka
```

SMS গেল, আর ঠিক তখনই server মরল, `sent_at` লেখা হলো না। তাহলে **আবার যাবে**। "ঠিক একবার" network-এর ওপারে কেউ কথা দিতে পারে না। তাই `outbox.id` SMS কোম্পানিকে পাঠান, তারা একই নম্বর দুবার পেলে দ্বিতীয়টি ফেলে দেয় ([idempotency](/system-design/idempotency))।

### ৬. ভিড়: কথা রাখল কি?

গুদামে ৫টি কেক, ৬০ জন একসাথে, প্রত্যেকে দুবার click, উল্টোপাল্টা ক্রমে জিনিস:

```python
import random
from collections import Counter

with psycopg.connect(URL, autocommit=True) as db:
    db.execute("UPDATE items SET stock = CASE name WHEN 'cake' THEN 5 ELSE 1000 END")

answers = Counter()
def visitor(number):
    request, names = uuid.uuid4(), ["tea", "bun", "cake"]
    random.shuffle(names)
    with psycopg.connect(URL, autocommit=True) as db:
        for _ in range(2):
            try:
                db.execute("SELECT place_order(%s, %s, %s)", [1 + number % 2, request, json.dumps({name: 1 for name in names})])
                answers["ok"] += 1
            except psycopg.Error as problem:
                answers[problem.diag.constraint_name or problem.sqlstate] += 1

crowd = [threading.Thread(target=visitor, args=[number]) for number in range(60)]
for one in crowd:
    one.start()
for one in crowd:
    one.join()

with psycopg.connect(URL) as db:
    print(dict(answers))
    print("cakes left:", db.execute("SELECT stock FROM items WHERE name = 'cake'").fetchone()[0],
          "| cakes sold:", db.execute("SELECT sum(qty) FROM order_lines JOIN items ON items.id = item_id JOIN orders ON orders.id = order_id WHERE name = 'cake' AND state <> 'cancelled'").fetchone()[0],
          "| wrong totals:", db.execute("SELECT count(*) FROM orders WHERE total <> (SELECT sum(qty * price) FROM order_lines WHERE order_id = orders.id)").fetchone()[0])
```

```text [আউটপুট]
{'ok': 10, 'items_stock_check': 110}
cakes left: 0 | cakes sold: 5 | wrong totals: 0
```

৫টি কেক, ৫ জন, প্রত্যেকের দুই click-এ এক অর্ডার (তাই ১০টি "ok")। একটিও deadlock নয়, কারণ সবাই একই ক্রমে lock নেয়।

### ৭. প্রধান query আর তাদের index

```sql
CREATE INDEX orders_of_guest ON orders (guest_id, placed_at DESC);
CREATE INDEX lines_of_item ON order_lines (item_id);
CREATE INDEX outbox_waiting ON outbox (id) WHERE sent_at IS NULL;
CREATE INDEX orders_open ON orders (placed_at) WHERE state = 'placed';

SELECT i.name, sum(line.qty) AS sold, sum(line.qty * line.price) AS taka
FROM order_lines line JOIN orders o ON o.id = line.order_id AND o.state <> 'cancelled' JOIN items i ON i.id = line.item_id
GROUP BY i.name ORDER BY taka DESC;
```

```text [আউটপুট]
CREATE INDEX
CREATE INDEX
CREATE INDEX
CREATE INDEX
 name | sold | taka
------+------+------
 cake |    5 |  400
 tea  |    5 |  125
 bun  |    5 |   75
(3 rows)
```

প্রতিটি index-এর পেছনে একটি নাম করা প্রশ্ন আছে: "আমার অর্ডার", "এই খাবার কে কিনেছে" (আর foreign key), "কোন SMS বাকি", "কোন অর্ডার ঝুলে আছে"। প্রশ্ন ছাড়া index নেই।

### ৮. ক্ষমতা

```sql
CREATE ROLE shop_app LOGIN PASSWORD 'change-me';
ALTER ROLE shop_app SET statement_timeout = '5s';
ALTER ROLE shop_app SET idle_in_transaction_session_timeout = '30s';
GRANT SELECT ON guests, items, orders, order_lines TO shop_app;
GRANT INSERT ON guests TO shop_app;
REVOKE EXECUTE ON FUNCTION place_order FROM public;
ALTER FUNCTION place_order SECURITY DEFINER SET search_path = public, pg_temp;
GRANT EXECUTE ON FUNCTION place_order TO shop_app;

SET ROLE shop_app;
SELECT place_order(2, '00000000-0000-0000-0000-000000000009', '{"bun": 2}') > 0 AS can_order;
UPDATE items SET price = 1;
RESET ROLE;
```

```text [আউটপুট]
CREATE ROLE
ALTER ROLE
ALTER ROLE
GRANT
GRANT
REVOKE
ALTER FUNCTION
GRANT
SET
 can_order
-----------
 t
(1 row)

ERROR:  permission denied for table items
RESET
```

App অর্ডার **নিতে** পারে, কিন্তু সরাসরি দাম, গুদাম বা অর্ডার ছুঁতে পারে না। ভেতরের নিয়মগুলো এড়ানোর পথই নেই।

## বলুন তো, পরের ধাপ কী?

রিনা বললেন, "অতিথি অর্ডার দিয়ে ১৫ মিনিটে টাকা না দিলে বাতিল করে কেক ফেরত নিন।"

::: details উত্তর দেখুন
প্রতি মিনিটে একটি কাজ: `UPDATE orders SET state = 'cancelled' WHERE state = 'placed' AND placed_at < now() - interval '15 minutes'`। গুদামে ফেরানো trigger-ই করবে, আর `orders_open` index খোঁজা দ্রুত রাখবে। ঠিক ওই মুহূর্তে টাকা এলে? দুজন একই সারির lock-এর জন্য দাঁড়াবেন, পরেরজন নিয়মে আটকাবেন। তখন টাকা ফেরত দেওয়ার ব্যবস্থা লাগবে।
:::

## সাধারণ ভুল

**১. সব যুক্তি function-এ।** এখানে অর্ডার নেওয়া ছোট আর কড়া নিয়মের, তাই মানিয়েছে। ছাড়, কুপন, প্রতি মাসে বদলানো নিয়ম app-এ থাকুক।

**২. ভিড়ের পরীক্ষা বাদ দেওয়া।** `৬` নম্বরটি ছাড়া আপনি **ভাবছেন** ঠিক আছে। চালালে **জানেন**।

**৩. `numeric` আর একক গুলিয়ে ফেলা।** এখানে টাকা পূর্ণসংখ্যা। পয়সা লাগলে সব জায়গায় পয়সায় (`bigint`), বা `numeric(12,2)`, মিশিয়ে নয়।

## পাঁচ লাইনে সারাংশ

1. বাক্য থেকে নিয়ম, নিয়ম থেকে constraint।
2. এক কাজ, এক transaction, SMS-এর চিঠিসহ।
3. `request_id` দুবার click সামলায়।
4. একই ক্রমে lock, তাই deadlock নেই।
5. ভিড়ে চালিয়ে গুনে প্রমাণ করুন।

## নিজেকে যাচাই করুন

**১. `place_order`-এর শুরুতে দেখে নিলাম `request_id` আছে কি না। একই মুহূর্তে দুই click এলে?**

::: details উত্তর
দুজনেই "নেই" দেখতে পারেন। তারপর দ্বিতীয়জন items-এর lock-এ দাঁড়ান, পরে `INSERT`-এ `UNIQUE`-এ আটকান, error পান, আর কিছুই দুবার হয় না। App `orders_request_id_key` দেখে আবার ডাকলে প্রথম অর্ডারটিই পায়। শুরুর দেখাটি সুবিধা, **নিয়মটি হলো `UNIQUE`**।
:::

**২. গরম দিনে সবাই "tea" কিনছেন। কোথায় আটকাবে?**

::: details উত্তর
`tea`-র একটি সারিতে, সবাই একজনের পেছনে একজন। Transaction ২ ms হলে সেকেন্ডে ৫০০ অর্ডার, একটি দোকানের জন্য ঢের। তার বেশি লাগলে গুদামকে কয়েক সারিতে ভাগ, বা চায়ের মতো "শেষ হয় না" জিনিসের গুদামই না গোনা।
:::

## হাতে-কলমে

"একসাথে সবচেয়ে বেশি কেনা হয় কোন দুটি জিনিস" (আর কতটি অর্ডারে), একটি query-তে।

::: details সমাধান
```sql
SELECT a_item.name AS one, b_item.name AS other, count(*) AS together
FROM order_lines a
JOIN order_lines b ON b.order_id = a.order_id AND b.item_id > a.item_id
JOIN items a_item ON a_item.id = a.item_id
JOIN items b_item ON b_item.id = b.item_id
JOIN orders o ON o.id = a.order_id AND o.state <> 'cancelled'
GROUP BY 1, 2 ORDER BY together DESC, one, other;
```

```text [আউটপুট]
 one | other | together
-----+-------+----------
 bun | cake  |        5
 tea | bun   |        5
 tea | cake  |        5
(3 rows)
```

`b.item_id > a.item_id` থাকায় প্রতিটি জোড়া একবার আসে, আর নিজের সঙ্গে নিজে নয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রিনার তিন বাক্যের তিন সমাধান?
- Outbox একই transaction-এ না হলে কী কী ভুল হতে পারে?
- App-এর role কী কী পারে না, আর তাতে কী লাভ?
