# ৩৪. Isolation: কে কী দেখে

> **এই অধ্যায় শেষে পারবেন:** তিনটি isolation level-এর তফাত চালিয়ে দেখাতে, আর lost update ও write skew চিনে ঠিক ওষুধটি দিতে।
>
> **আগে জানা দরকার:** [MVCC](./mvcc)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

নিয়ম: রাতে অন্তত **একজন** পাহারায় থাকবেন। আজ দুজন আছেন, তুহিন আর রাফি। দুজনেরই জ্বর। তুহিন খাতা দেখলেন: "দুজন আছে, আমি গেলেও একজন থাকবে।" ছুটি নিলেন। **ঠিক একই মুহূর্তে** রাফিও খাতা দেখলেন, তিনিও ভাবলেন তা-ই।

দুজনের যুক্তিই ঠিক। রাতে দোকানে **কেউ নেই**।

## সহজ করে ভাবুন: ছবি কখন তোলা হয়

| Level | Snapshot (ছবি) | যা এখনো ঘটতে পারে |
| --- | --- | --- |
| **Read Committed** (ডিফল্ট) | **প্রতি query**-তে নতুন | এক transaction-এ একই প্রশ্নে দুই উত্তর |
| **Repeatable Read** | **transaction-এ একবার** | পাহারার গল্পটি (write skew) |
| **Serializable** | একবার, আর সম্পর্কও নজরে | কিছু না, কিন্তু মাঝে মাঝে "আবার চেষ্টা করুন" |

(SQL-এর চতুর্থটি, Read Uncommitted, PostgreSQL-এ Read Committed-ই। অন্যের পেন্সিল এখানে কখনো দেখা যায় না।)

## কোডে দেখি

```sql
CREATE TABLE accounts (name text PRIMARY KEY, taka int NOT NULL);
INSERT INTO accounts VALUES ('Mitu', 100), ('Bhola', 100);
CREATE TABLE guards (name text PRIMARY KEY, on_duty boolean NOT NULL);
INSERT INTO guards VALUES ('Tuhin', true), ('Rafi', true);
```

### ১. Read Committed: পায়ের নিচে মাটি নড়ে

```sql [জানালা ১]
BEGIN;
SELECT sum(taka) FROM accounts;
```

```text [আউটপুট]
BEGIN
 sum
-----
 200
(1 row)
```

```sql [জানালা ২]
UPDATE accounts SET taka = taka + 50 WHERE name = 'Mitu';
```

```sql [জানালা ১]
SELECT sum(taka) FROM accounts;
COMMIT;
```

```text [আউটপুট]
 sum
-----
 250
(1 row)

COMMIT
```

একই transaction, একই প্রশ্ন, দুই উত্তর। ছোট কাজে সমস্যা নেই। কিন্তু রিপোর্টের প্রথম পাতার মোট আর শেষ পাতার মোট না মিললে সমস্যা।

### ২. Lost update

App আগে পড়ে, হিসাব করে, তারপর **সংখ্যাটি বসায়**। দুজন একসাথে:

```sql [জানালা ১]
BEGIN;
SELECT taka FROM accounts WHERE name = 'Bhola';
```

```sql [জানালা ২]
BEGIN;
SELECT taka FROM accounts WHERE name = 'Bhola';
UPDATE accounts SET taka = 100 + 30 WHERE name = 'Bhola';
COMMIT;
```

```sql [জানালা ১]
UPDATE accounts SET taka = 100 + 20 WHERE name = 'Bhola';
COMMIT;
SELECT taka FROM accounts WHERE name = 'Bhola';
```

```text [আউটপুট]
UPDATE 1
COMMIT
 taka
------
  120
(1 row)
```

১৫০ হওয়ার কথা, হলো ১২০। ৩০ টাকা হারাল, error নেই। **Read Committed এটি আটকায় না।**

### ৩. Repeatable Read ধরে ফেলে

```sql [জানালা ১]
UPDATE accounts SET taka = 100 WHERE name = 'Bhola';
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT taka FROM accounts WHERE name = 'Bhola';
```

```sql [জানালা ২]
UPDATE accounts SET taka = 100 + 30 WHERE name = 'Bhola';
```

```sql [জানালা ১]
UPDATE accounts SET taka = 100 + 20 WHERE name = 'Bhola';
ROLLBACK;
SELECT taka FROM accounts WHERE name = 'Bhola';
```

```text [আউটপুট]
ERROR:  could not serialize access due to concurrent update
ROLLBACK
 taka
------
  130
(1 row)
```

"তোমার ছবি তোলার পর সারিটি বদলেছে।" এবার app-এর কাজ: পুরো transaction **আবার** চালানো। তখন ১৩০ পড়বে, ১৫০ লিখবে।

### ৪. পাহারার গল্প: write skew

```sql [জানালা ১]
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT count(*) FROM guards WHERE on_duty;
```

```sql [জানালা ২]
BEGIN ISOLATION LEVEL REPEATABLE READ;
SELECT count(*) FROM guards WHERE on_duty;
UPDATE guards SET on_duty = false WHERE name = 'Rafi';
COMMIT;
```

```sql [জানালা ১]
UPDATE guards SET on_duty = false WHERE name = 'Tuhin';
COMMIT;
SELECT count(*) AS guards_tonight FROM guards WHERE on_duty;
```

```text [আউটপুট]
UPDATE 1
COMMIT
 guards_tonight
----------------
              0
(1 row)
```

দুজন **আলাদা** সারি বদলেছেন, তাই Repeatable Read কোনো ঠোকাঠুকি দেখেনি। এবার Serializable:

```sql [জানালা ১]
UPDATE guards SET on_duty = true;
BEGIN ISOLATION LEVEL SERIALIZABLE;
SELECT count(*) FROM guards WHERE on_duty;
```

```sql [জানালা ২]
BEGIN ISOLATION LEVEL SERIALIZABLE;
SELECT count(*) FROM guards WHERE on_duty;
UPDATE guards SET on_duty = false WHERE name = 'Rafi';
COMMIT;
```

```sql [জানালা ১]
UPDATE guards SET on_duty = false WHERE name = 'Tuhin';
COMMIT;
SELECT count(*) AS guards_tonight FROM guards WHERE on_duty;
```

```text [আউটপুট]
ERROR:  could not serialize access due to read/write dependencies among transactions
DETAIL:  Reason code: Canceled on identification as a pivot, during write.
HINT:  The transaction might succeed if retried.
ROLLBACK
 guards_tonight
----------------
              1
(1 row)
```

Database লক্ষ রাখে কে কী **পড়েছিল**। "যেন সবাই একে একে এসেছে" এই কথাটি না রাখা গেলে একজনকে ফেরায়।

## কোন ওষুধ কখন

| সমস্যা | সবচেয়ে সহজ ওষুধ |
| --- | --- |
| এক সারির যোগ-বিয়োগ | `SET taka = taka + 20`, এক শ্বাসে |
| পড়ে, ভেবে, একই সারি লেখা | [`SELECT ... FOR UPDATE`](./locks) |
| লম্বা রিপোর্ট | Repeatable Read |
| কয়েক সারি দেখে সিদ্ধান্ত | Serializable + আবার চেষ্টা, বা একটি নিয়ম ([EXCLUDE](./constraints)) |

বেশির ভাগ app Read Committed-এ থেকে প্রথম দুটি দিয়ে চলে। টাকা আর booking-এ Serializable ভাবার মতো।

## বলুন তো, নিরাপদ?

Read Committed-এ দুজন একসাথে: `UPDATE accounts SET taka = taka + 10 WHERE name = 'Mitu'`।

::: details উত্তর দেখুন
**হ্যাঁ।** দ্বিতীয়জন প্রথমজনের commit পর্যন্ত দাঁড়ান, তারপর সারিটির **নতুন** রূপ আবার পড়ে যোগ করেন। দুটি ১০-ই থাকে। বিপদ শুধু যখন app আগে পড়ে, পরে একটি পূর্ণ সংখ্যা বসায়।
:::

## সাধারণ ভুল

**১. "Transaction দিয়েছি, তাই নিরাপদ।"** `BEGIN` শুধু "সব বা কিছুই না" দেয়। অন্যের সঙ্গে ঠোকাঠুকি আলাদা কথা।

**২. Serializable দিয়ে আবার চেষ্টার code না লেখা।** `40001` error স্বাভাবিক ঘটনা, দুর্ঘটনা নয়। **পুরো** transaction আবার, শুধু শেষ query নয়।

**৩. App-এ একা test করে "ঠিক আছে" বলা।** একা কখনো ঠোকাঠুকি হয় না। দুটি জানালা খুলুন, এই অধ্যায়ের মতো।

## পাঁচ লাইনে সারাংশ

1. Read Committed: প্রতি query-তে নতুন ছবি।
2. Repeatable Read: এক ছবি, একই সারির ঠোকাঠুকি ধরে।
3. Serializable: যেন একে একে, দরকারে ফেরত।
4. ফেরত পেলে পুরোটা আবার চালান।
5. সংখ্যা বসাবেন না, যোগ করুন।

## নিজেকে যাচাই করুন

**১. "Phantom read" কী?**

::: details উত্তর
একই শর্তে দ্বিতীয়বার খুঁজে **নতুন সারি** পাওয়া, যা মাঝখানে কেউ ঢুকিয়েছে। Read Committed-এ হয়। SQL-এর নিয়মে Repeatable Read-এও হতে পারে, কিন্তু PostgreSQL-এ হয় না, কারণ ছবি একটাই।
:::

**২. আবার চেষ্টা কতবার?**

::: details উত্তর
কয়েকবার, প্রতিবার একটু বেশি আর একটু **এলোমেলো** সময় দাঁড়িয়ে, যেন দুজন আবার একই তালে না আসেন। পাঁচবারেও না হলে মানুষকে বলুন, আর log-এ লিখুন। ঘন ঘন হলে নকশা দেখুন, সবাই একটি সারিতে ভিড় করছে।
:::

## হাতে-কলমে

Python-এ `run_serializable(work)` লিখুন, যা `40001` এলে আবার চালায়। দুটি thread দিয়ে পাহারার গল্প চালিয়ে দেখান, শেষে সবসময় অন্তত একজন থাকেন। (`pip install "psycopg[binary]"`)

::: details সমাধান
```python
import random
import threading
import time
import psycopg

URL = "postgresql://postgres:secret@localhost/play"

def run_serializable(work, tries=10):
    with psycopg.connect(URL) as db:
        db.isolation_level = psycopg.IsolationLevel.SERIALIZABLE
        for number in range(tries):
            try:
                with db.transaction():
                    return work(db)
            except psycopg.errors.SerializationFailure:
                time.sleep(random.random() * 0.02 * (number + 1))
        raise RuntimeError("still busy")

def leave(name):
    def work(db):
        if db.execute("SELECT count(*) FROM guards WHERE on_duty").fetchone()[0] < 2:
            return f"{name} stays"
        time.sleep(0.05)
        db.execute("UPDATE guards SET on_duty = false WHERE name = %s", [name])
        return f"{name} goes home"
    return run_serializable(work)

with psycopg.connect(URL, autocommit=True) as db:
    for night in range(5):
        db.execute("UPDATE guards SET on_duty = true")
        both = [threading.Thread(target=leave, args=[name]) for name in ("Tuhin", "Rafi")]
        for one in both:
            one.start()
        for one in both:
            one.join()
        print("night", night, "guards:", db.execute("SELECT count(*) FROM guards WHERE on_duty").fetchone()[0])
```

```text [আউটপুট]
night 0 guards: 1
night 1 guards: 1
night 2 guards: 1
night 3 guards: 1
night 4 guards: 1
```

যিনি ফেরত পেয়ে আবার চেষ্টা করেন, তিনি এবার দেখেন একজনই বাকি, আর থেকে যান।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন level-এ ছবি কখন তোলা হয়?
- Lost update আর write skew-এর তফাত?
- `40001` পেলে কী করবেন?
