# ৬৩. Project: টাকার খাতা

> **এই অধ্যায় শেষে পারবেন:** দুই দিকে লেখা (double entry) টাকার খাতা বানাতে, যা এক পয়সাও হারায় না, দুবার পাঠায় না, আর যেকোনো দিনের হিসাব পরে দেখাতে পারে।
>
> **আগে জানা দরকার:** [Transaction](./transactions), [Deadlock](./deadlocks), [আগের project](./project-shop)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

মামার খাতায় শুধু একটি সংখ্যা: "হাতে আছে ৪,৮৫০"। গতকাল ছিল ৫,২০০। ৩৫০ কোথায় গেল? কেউ জানে না। সংখ্যাটি **বদলে গেছে**, গল্পটি নেই।

মিতুর খাতায় কখনো কাটাকাটি নেই। প্রতিটি লাইনে **কোথা থেকে, কোথায়, কত**। "হাতে আছে" তিনি লেখেন না, **যোগ করে** বের করেন। পাঁচশো বছর ধরে হিসাবরক্ষকেরা এভাবেই লেখেন।

## সহজ করে ভাবুন

টাকা কখনো জন্মায় না, মরে না, শুধু **জায়গা বদলায়**। তাই প্রতিটি লেনদেনের কমপক্ষে দুটি লাইন, আর যোগফল **শূন্য**:

```text
লেনদেন ৭: মিতু ১০০ পাঠালেন Bhola-কে, খরচ ২
   Mitu        −১০২
   Bhola       +১০০
   fees        +  ২
   ----------------
   যোগফল          ০
```

চার নিয়ম:

1. প্রতিটি লেনদেনের যোগফল শূন্য।
2. লেখা কখনো বদলায় না, মোছে না। ভুল হলে **উল্টো** একটি লেনদেন।
3. এক অনুরোধ, এক লেনদেন, যতবারই আসুক।
4. অতিথির খাতা শূন্যের নিচে নামে না।

## কোডে দেখি

### ১. টেবিল

```sql
CREATE TABLE accounts (
  id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name     text NOT NULL UNIQUE,
  overdraw boolean NOT NULL DEFAULT false,                 -- only our own accounts may go below zero
  balance  bigint NOT NULL DEFAULT 0,                      -- a copy, for speed. The truth is in entries
  CHECK (overdraw OR balance >= 0)
);
CREATE TABLE transfers (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id text NOT NULL UNIQUE,
  what       text NOT NULL,
  reverses   bigint UNIQUE REFERENCES transfers,           -- one transfer can be undone once
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE entries (
  transfer_id bigint NOT NULL REFERENCES transfers,
  account_id  bigint NOT NULL REFERENCES accounts,
  paisa       bigint NOT NULL CHECK (paisa <> 0),
  PRIMARY KEY (transfer_id, account_id)
);
CREATE INDEX entries_of_account ON entries (account_id, transfer_id) INCLUDE (paisa);
INSERT INTO accounts (name, overdraw) VALUES ('bank', true), ('fees', false), ('Mitu', false), ('Bhola', false);
```

টাকা **পয়সায়**, পূর্ণসংখ্যায়। `float` কখনো নয় ([অধ্যায় ৭](./types))।

### ২. নিয়মগুলো টেবিলের গায়ে

যোগফল শূন্য কি না, একটি লাইন দেখে বলা যায় না, সব লাইন বসার **পরে** দেখতে হয়। তাই `DEFERRED` trigger, `COMMIT`-এর মুহূর্তে:

```sql
CREATE FUNCTION must_balance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE total bigint;
BEGIN
  SELECT sum(paisa) INTO total FROM entries WHERE transfer_id = new.transfer_id;
  IF total <> 0 THEN
    RAISE EXCEPTION 'transfer % is off by % paisa', new.transfer_id, total USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER must_balance AFTER INSERT ON entries
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION must_balance();

CREATE FUNCTION never_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append only, write a reverse transfer', TG_TABLE_NAME;
END $$;
CREATE TRIGGER entries_stay BEFORE UPDATE OR DELETE OR TRUNCATE ON entries FOR EACH STATEMENT EXECUTE FUNCTION never_change();
CREATE TRIGGER transfers_stay BEFORE UPDATE OR DELETE OR TRUNCATE ON transfers FOR EACH STATEMENT EXECUTE FUNCTION never_change();

BEGIN;
INSERT INTO transfers (request_id, what) VALUES ('oops', 'a clerk forgot one side');
INSERT INTO entries VALUES (1, 3, 5000);
COMMIT;
```

```text [আউটপুট]
CREATE FUNCTION
CREATE TRIGGER
CREATE FUNCTION
CREATE TRIGGER
CREATE TRIGGER
BEGIN
INSERT 0 1
INSERT 0 1
ERROR:  transfer 1 is off by 5000 paisa
CONTEXT:  PL/pgSQL function must_balance() line 6 at RAISE
```

দুটি `INSERT`-ই চলল, কিন্তু `COMMIT` রাজি হলো না।

### ৩. টাকা পাঠানো

```sql
CREATE FUNCTION post(request text, about text, lines jsonb, undoes bigint DEFAULT NULL) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE number bigint; found_lines int;
BEGIN
  INSERT INTO transfers (request_id, what, reverses) VALUES (request, about, undoes)
  ON CONFLICT (request_id) DO NOTHING RETURNING id INTO number;
  IF number IS NULL THEN
    RETURN (SELECT id FROM transfers WHERE request_id = request);         -- seen before: the same answer
  END IF;
  PERFORM 1 FROM accounts WHERE name IN (SELECT jsonb_object_keys(lines)) ORDER BY id FOR UPDATE;
  INSERT INTO entries SELECT number, a.id, l.paisa::bigint FROM jsonb_each_text(lines) l(name, paisa) JOIN accounts a USING (name);
  GET DIAGNOSTICS found_lines = ROW_COUNT;
  IF found_lines <> (SELECT count(*) FROM jsonb_object_keys(lines)) THEN
    RAISE EXCEPTION 'unknown account';
  END IF;
  UPDATE accounts SET balance = balance + e.paisa FROM entries e WHERE e.transfer_id = number AND e.account_id = accounts.id;
  RETURN number;
END $$;

SELECT post('cash-1', 'Mitu brings cash', '{"bank": -50000, "Mitu": 50000}') AS t1;
SELECT post('send-1', 'Mitu to Bhola', '{"Mitu": -10200, "Bhola": 10000, "fees": 200}') AS t2;
SELECT post('send-1', 'Mitu to Bhola', '{"Mitu": -10200, "Bhola": 10000, "fees": 200}') AS again;
SELECT post('send-2', 'too much', '{"Bhola": -99999, "Mitu": 99999}');
SELECT name, balance FROM accounts ORDER BY id;
SELECT sum(balance) AS always_zero FROM accounts;
```

```text [আউটপুট]
CREATE FUNCTION
 t1
----
  2
(1 row)

 t2
----
  3
(1 row)

 again
-------
     3
(1 row)

ERROR:  new row for relation "accounts" violates check constraint "accounts_check"
DETAIL:  Failing row contains (4, Bhola, f, -89999).
CONTEXT:  SQL statement "UPDATE accounts SET balance = balance + e.paisa FROM entries e WHERE e.transfer_id = number AND e.account_id = accounts.id"
PL/pgSQL function post(text,text,jsonb,bigint) line 15 at SQL statement
 name  | balance
-------+---------
 bank  |  -50000
 fees  |     200
 Mitu  |   39800
 Bhola |   10000
(4 rows)

 always_zero
-------------
           0
(1 row)
```

(id মাঝে লাফ দিতে পারে, ব্যর্থ চেষ্টাও নম্বর খরচ করে। তাই id দিয়ে "কয়টি লেনদেন" গোনা যায় না।)

### ৪. ভুল শোধরানো: উল্টো লেখা

```sql
CREATE FUNCTION undo(number bigint, why text) RETURNS bigint LANGUAGE sql AS $$
  SELECT post('undo-' || number, why, (SELECT jsonb_object_agg(a.name, -e.paisa) FROM entries e JOIN accounts a ON a.id = e.account_id WHERE e.transfer_id = number), number)
$$;

DELETE FROM entries;
SELECT undo((SELECT id FROM transfers WHERE request_id = 'send-1'), 'wrong person') > 0 AS undone;
SELECT t.what, e.paisa FROM entries e JOIN transfers t ON t.id = e.transfer_id JOIN accounts a ON a.id = e.account_id WHERE a.name = 'Mitu' ORDER BY t.id;
```

```text [আউটপুট]
CREATE FUNCTION
ERROR:  entries is append only, write a reverse transfer
CONTEXT:  PL/pgSQL function never_change() line 3 at RAISE
 undone
--------
 t
(1 row)

       what       | paisa
------------------+--------
 Mitu brings cash |  50000
 Mitu to Bhola    | -10200
 wrong person     |  10200
(3 rows)
```

মিতুর টাকা ফিরেছে, আর **পুরো গল্পটি** খাতায় আছে: গিয়েছিল, ভুল ছিল, ফিরেছে।

### ৫. Statement, আর যেকোনো দিনের হিসাব

```sql
SELECT t.what, round(e.paisa / 100.0, 2) AS taka, round(sum(e.paisa) OVER (ORDER BY t.id) / 100.0, 2) AS balance_after
FROM entries e JOIN transfers t ON t.id = e.transfer_id WHERE e.account_id = 3 ORDER BY t.id;
```

```text [আউটপুট]
       what       |  taka   | balance_after
------------------+---------+---------------
 Mitu brings cash |  500.00 |        500.00
 Mitu to Bhola    | -102.00 |        398.00
 wrong person     |  102.00 |        500.00
(3 rows)
```

"৩১ মার্চ রাতে কত ছিল?" `WHERE t.at < '2026-04-01'` দিয়ে যোগ করলেই। শুধু `balance` রাখলে এই প্রশ্নের উত্তর **চিরকালের জন্য** হারিয়ে যেত।

### ৬. ঝড়: ১৬ জন, একসাথে, এলোমেলো

```python
import json
import random
import threading
from collections import Counter
import psycopg

URL = "postgresql://postgres:secret@localhost/play"
names = [f"guest{n}" for n in range(8)]
with psycopg.connect(URL, autocommit=True) as db:
    db.cursor().executemany("INSERT INTO accounts (name) VALUES (%s)", [[name] for name in names])
    for name in names:
        db.execute("SELECT post(%s, 'start', %s)", [f"start-{name}", json.dumps({"bank": -10_000, name: 10_000})])

seen = Counter()
def storm(seed):
    dice = random.Random(seed)
    with psycopg.connect(URL, autocommit=True) as db:
        for n in range(60):
            giver, taker = dice.sample(names, 2)
            taka = dice.randrange(1, 4000)
            request = f"storm-{seed}-{n}"
            for _ in range(dice.choice([1, 1, 2])):                     # sometimes the app sends it twice
                try:
                    db.execute("SELECT post(%s, 'storm', %s)", [request, json.dumps({giver: -taka, taker: taka})])
                    seen["ok"] += 1
                except psycopg.errors.CheckViolation:
                    seen["not enough"] += 1
                except psycopg.errors.DeadlockDetected:
                    seen["deadlock"] += 1

people = [threading.Thread(target=storm, args=[seed]) for seed in range(16)]
for one in people:
    one.start()
for one in people:
    one.join()

CHECK = """
SELECT (SELECT sum(balance) FROM accounts) AS all_money,
       (SELECT count(*) FROM accounts a WHERE balance <> (SELECT coalesce(sum(paisa), 0) FROM entries WHERE account_id = a.id)) AS wrong_copies,
       (SELECT count(*) FROM accounts WHERE balance < 0 AND NOT overdraw) AS below_zero,
       (SELECT count(*) FROM (SELECT 1 FROM entries GROUP BY transfer_id HAVING sum(paisa) <> 0) x) AS off_balance,
       (SELECT sum(balance) FROM accounts WHERE name LIKE 'guest%') AS with_guests"""
with psycopg.connect(URL) as db:
    print("deadlocks:", seen["deadlock"], "| some refused:", seen["not enough"] > 0)
    print(dict(zip(["all_money", "wrong_copies", "below_zero", "off_balance", "with_guests"], map(int, db.execute(CHECK).fetchone()))))
```

```text [আউটপুট]
deadlocks: 0 | some refused: True
{'all_money': 0, 'wrong_copies': 0, 'below_zero': 0, 'off_balance': 0, 'with_guests': 80000}
```

হাজারখানেক লেনদেন, দুবার পাঠানো, ঠোকাঠুকি। শেষে অতিথিদের কাছে ঠিক ৮ × ১০,০০০ = ৮০,০০০ পয়সা, এক পয়সাও এদিক-ওদিক নয়।

`CHECK` query-টি শুধু test-এর জন্য নয়। **প্রতি রাতে** production-এ চালান, শূন্য না হলে ফোন। এর নাম reconciliation।

## বলুন তো, কী হবে?

Payment company বলল, "আপনার অনুরোধ পেয়েছি কি না নিশ্চিত নই, আবার পাঠান।" আপনার app কী করবে?

::: details উত্তর দেখুন
**একই** `request_id` দিয়ে আবার। তারাও একই নিয়ম মানলে টাকা একবারই কাটবে। নতুন নম্বর বানালে দুবার। তাই নম্বরটি পাঠানোর **আগে** নিজের database-এ রেখে নিন, app মরে গেলেও যেন একই থাকে।
:::

## সাধারণ ভুল

**১. শুধু `UPDATE balance`।** টাকা মিলল না, কারণও জানা নেই। আগে লাইন, balance তার নকল।

**২. `float`।** `0.1 + 0.2` ঠিক `0.3` নয়, আর লাখ লাখ যোগের পর পয়সা হারায়।

**৩. একই transaction-এর ভেতরে bank-কে ডাকা।** ধরে রাখা lock, আর ফিরে যাওয়া transaction-এ bank-এর টাকা ফেরে না। "যাচ্ছে" নামে একটি মাঝের খাতা (`in_transit`) রাখুন: আগে সেখানে, bank "হ্যাঁ" বললে বাইরে, "না" বললে ফেরত।

## পাঁচ লাইনে সারাংশ

1. টাকা জন্মায় না, জায়গা বদলায়: যোগফল শূন্য।
2. শুধু যোগ করা যায়, বদল বা মোছা নয়।
3. `request_id` দুবার পাঠানো ঠেকায়।
4. Balance একটি নকল, রাতে মিলিয়ে দেখুন।
5. নিয়ম database-এ, app-এর ভালো আচরণে নয়।

## নিজেকে যাচাই করুন

**১. `bank` খাতা ঋণাত্মক কেন?**

::: details উত্তর
কারণ সেটি বাইরের পৃথিবী। অতিথিদের খাতায় যত আছে, ঠিক তত টাকা আমাদের আসল bank account-এ থাকার কথা। তাই এর উল্টো চিহ্নটি আসল statement-এর সঙ্গে প্রতিদিন মেলানো যায়।
:::

**২. সব লেনদেন `fees` খাতায় লেখে। ভিড়ে কী হবে?**

::: details উত্তর
একটি গরম সারি, সবাই লাইনে। `fees`-এর balance সঙ্গে সঙ্গে না বদলে শুধু `entries`-এ লিখুন, আর যোগফল বের করুন রাতে। অতিথির খাতায় সঙ্গে সঙ্গে লাগে, কারণ সেখানে সীমা যাচাই হয়। আমাদের নিজেদেরটিতে নয়।
:::

## হাতে-কলমে

`hold` যোগ করুন: অর্ডারের সময় টাকা **আটকে** রাখা, পরে নেওয়া বা ছাড়া। নতুন কোনো টেবিল ছাড়া। (ইশারা: আরেকটি খাতা।)

::: details সমাধান
```sql
INSERT INTO accounts (name) VALUES ('Mitu:held'), ('shop');
SELECT post('hold-9', 'order 9, held', '{"Mitu": -8000, "Mitu:held": 8000}') > 0 AS held;
SELECT name, balance FROM accounts WHERE name LIKE 'Mitu%' ORDER BY id;
SELECT post('take-9', 'order 9, delivered', '{"Mitu:held": -8000, "shop": 8000}') > 0 AS taken;
SELECT name, balance FROM accounts WHERE name LIKE 'Mitu%' OR name = 'shop' ORDER BY id;
```

```text [আউটপুট]
INSERT 0 2
 held
------
 t
(1 row)

   name    | balance
-----------+---------
 Mitu      |   42000
 Mitu:held |    8000
(2 rows)

 taken
-------
 t
(1 row)

   name    | balance
-----------+---------
 Mitu      |   42000
 Mitu:held |       0
 shop      |    8000
(3 rows)
```

আটকানোও একটি **জায়গা বদল**। নতুন নিয়ম লাগেনি, পুরোনো চারটিই পাহারা দিচ্ছে। ভালো নকশার লক্ষণ এটিই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- মামার খাতায় কোন প্রশ্নের উত্তর নেই?
- যোগফল শূন্যের নিয়মটি `COMMIT`-এর সময় কেন দেখা হয়?
- ভুল লেনদেন কীভাবে শোধরাবেন?
