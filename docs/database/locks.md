# ৩৫. Lock: আগে আমি

> **এই অধ্যায় শেষে পারবেন:** `FOR UPDATE` দিয়ে পড়ে-ভেবে-লেখা কাজ নিরাপদ করতে, `SKIP LOCKED` দিয়ে কাজের লাইন (queue) বানাতে, আর কে কাকে আটকেছে তা দেখতে।
>
> **আগে জানা দরকার:** [Isolation](./isolation)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

শেষ এক টুকরো কেক। করিম আর মিতু দুজনেই তাকিয়ে আছেন। রিনা একটি নিয়ম করলেন: যিনি **আগে প্লেটে হাত রাখবেন**, তিনি ভেবে দেখার সময় পাবেন। অন্যজন ততক্ষণ দাঁড়াবেন। প্রথমজন নিলে দ্বিতীয়জন জানবেন শেষ। না নিলে দ্বিতীয়জনের পালা।

হাত রাখাটাই lock।

## সহজ করে ভাবুন: কে কার জন্য দাঁড়ায়

| একজন করছেন | অন্যজন চান | দাঁড়াতে হয়? |
| --- | --- | --- |
| পড়া | পড়া | না |
| পড়া | লেখা | না (MVCC) |
| লেখা, সারি ৫ | লেখা, সারি ৭ | না |
| লেখা, সারি ৫ | লেখা, সারি ৫ | **হ্যাঁ** |
| `FOR UPDATE`, সারি ৫ | `FOR UPDATE`, সারি ৫ | **হ্যাঁ** |

Lock ছাড়ে শুধু `COMMIT` বা `ROLLBACK`-এ, query শেষ হলে নয়।

## কোডে দেখি

```sql
CREATE TABLE stock (item text PRIMARY KEY, qty int NOT NULL CHECK (qty >= 0));
INSERT INTO stock VALUES ('cake', 1), ('bun', 5);
```

### ১. FOR UPDATE: হাত রেখে পড়া

```sql [জানালা ১]
BEGIN;
SELECT qty FROM stock WHERE item = 'cake' FOR UPDATE;
```

```text [আউটপুট]
BEGIN
 qty
-----
   1
(1 row)
```

```sql [জানালা ২: অপেক্ষা]
BEGIN;
SELECT qty FROM stock WHERE item = 'cake' FOR UPDATE;
```

জানালা ২ এখন আটকে আছে, কোনো উত্তর নেই। (সাধারণ `SELECT` দিলে আটকাত না।)

```sql [জানালা ১]
UPDATE stock SET qty = qty - 1 WHERE item = 'cake';
COMMIT;
```

সঙ্গে সঙ্গে জানালা ২ জেগে ওঠে, আর দেখে **নতুন** সংখ্যা:

```text [জানালা ২-এর আউটপুট]
BEGIN
 qty
-----
   0
(1 row)
```

```sql [জানালা ২]
ROLLBACK;
```

### ২. না দাঁড়ানোর দুই পথ

```sql [জানালা ১]
BEGIN;
SELECT * FROM stock WHERE item = 'bun' FOR UPDATE;
```

```sql [জানালা ২]
SELECT * FROM stock WHERE item = 'bun' FOR UPDATE NOWAIT;
SELECT * FROM stock FOR UPDATE SKIP LOCKED;
```

```text [আউটপুট]
ERROR:  could not obtain lock on row in relation "stock"
 item | qty
------+-----
 cake |   0
(1 row)
```

```sql [জানালা ১]
COMMIT;
```

`NOWAIT`: "ব্যস্ত হলে এখনই বলো।" `SKIP LOCKED`: "ব্যস্তগুলো বাদ দিয়ে যা আছে দাও।"

### ৩. SKIP LOCKED দিয়ে কাজের লাইন

SMS পাঠানোর কাজ জমা হয় টেবিলে, কয়েকজন কর্মী তুলে নেয়। দুজন যেন একই কাজ না নেয়, আর একজন মরে গেলে কাজটি যেন না হারায়:

```python
import threading
import psycopg

URL = "postgresql://postgres:secret@localhost/play"
with psycopg.connect(URL) as db:
    db.execute("CREATE TABLE jobs (id int PRIMARY KEY, done_by text)")
    db.execute("INSERT INTO jobs SELECT n FROM generate_series(1, 200) n")

def worker(name):
    with psycopg.connect(URL) as db:
        while True:
            with db.transaction():
                job = db.execute("SELECT id FROM jobs WHERE done_by IS NULL ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED").fetchone()
                if job is None:
                    return
                # the real work goes here. If this process dies, the lock is gone and the job is free again
                db.execute("UPDATE jobs SET done_by = %s WHERE id = %s AND done_by IS NULL", [name, job[0]])

workers = [threading.Thread(target=worker, args=[f"worker{number}"]) for number in range(4)]
for one in workers:
    one.start()
for one in workers:
    one.join()
with psycopg.connect(URL) as db:
    print(db.execute("SELECT count(*), count(done_by), count(DISTINCT done_by) > 1 FROM jobs").fetchone())
```

```text [আউটপুট]
(200, 200, True)
```

২০০টি কাজ, সবগুলো হয়েছে, একাধিক কর্মী মিলে, কেউ কারও জন্য দাঁড়ায়নি। আলাদা queue server ছাড়াই অনেক দূর যাওয়া যায়।

### ৪. Optimistic: হাত না রেখে, শেষে মিলিয়ে

মানুষ একটি form খুলে পাঁচ মিনিট ভাবেন। ততক্ষণ lock রাখা যায় না। তাই সারিতে একটি `version`, আর লেখার সময় যাচাই:

```sql
CREATE TABLE recipes (id int PRIMARY KEY, body text NOT NULL, version int NOT NULL DEFAULT 1);
INSERT INTO recipes VALUES (1, 'tea, milk');
-- both people opened version 1
UPDATE recipes SET body = 'tea, milk, ginger', version = version + 1 WHERE id = 1 AND version = 1;
UPDATE recipes SET body = 'tea, milk, sugar', version = version + 1 WHERE id = 1 AND version = 1;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 1
UPDATE 1
UPDATE 0
```

দ্বিতীয়জন পেলেন `UPDATE 0`। App বলবে, "আপনি লেখার সময় আরেকজন বদলেছেন, আগে দেখে নিন।"

### ৫. কে কাকে আটকেছে?

```sql [জানালা ১]
BEGIN;
UPDATE stock SET qty = 4 WHERE item = 'bun';
```

```sql [জানালা ২: অপেক্ষা]
UPDATE stock SET qty = 3 WHERE item = 'bun';
```

```sql [জানালা ৩]
SELECT waiting.query AS waiting, blocker.state AS blocker_state, blocker.query AS blocker_last_query
FROM pg_stat_activity waiting
CROSS JOIN LATERAL unnest(pg_blocking_pids(waiting.pid)) AS by(pid)
JOIN pg_stat_activity blocker ON blocker.pid = by.pid;
```

```text [আউটপুট]
                   waiting                    |    blocker_state    |              blocker_last_query
----------------------------------------------+---------------------+----------------------------------------------
 UPDATE stock SET qty = 3 WHERE item = 'bun'; | idle in transaction | UPDATE stock SET qty = 4 WHERE item = 'bun';
(1 row)
```

`idle in transaction`: transaction খুলে বসে আছেন, কিছু করছেন না। সবচেয়ে সাধারণ অপরাধী। জরুরি হলে `SELECT pg_terminate_backend(pid)`।

```sql [জানালা ১]
COMMIT;
```

## বলুন তো, কোন পদ্ধতি?

(ক) শেষ কেক বিক্রি। (খ) দুজন editor একই লেখা খুলেছেন। (গ) প্রতি রাতের রিপোর্ট যেন দুই server-এ দুবার না চলে।

::: details উত্তর দেখুন
**ক:** এক শ্বাসের `UPDATE ... WHERE qty > 0`, lock-ও লাগে না। মাঝে ভাবনা থাকলে `FOR UPDATE`।
**খ: optimistic**, `version` দিয়ে।
**গ: advisory lock**: `SELECT pg_try_advisory_lock(42)`। কোনো সারির নয়, একটি নম্বরের lock। যে পায় সে চালায়, অন্যজন ফিরে যায়।
:::

## সাধারণ ভুল

**১. `FOR UPDATE` নিয়ে payment company-কে ডাকা।** তারা ১০ সেকেন্ড নিলে সবাই ১০ সেকেন্ড দাঁড়ায়। আগে `reserved` লিখে commit, তারপর ডাকুন।

**২. Transaction ছাড়া `FOR UPDATE`।** Query শেষ হতেই lock ছেড়ে যায়, কোনো লাভ নেই।

**৩. `idle in transaction`-এর সীমা না দেওয়া।** `idle_in_transaction_session_timeout = '1min'`। ভুলে যাওয়া জানালা নিজেই বন্ধ হোক।

## পাঁচ লাইনে সারাংশ

1. একই সারি দুজন লিখলে দ্বিতীয়জন দাঁড়ান, commit পর্যন্ত।
2. পড়ে-ভেবে-লেখা: `FOR UPDATE`।
3. কাজের লাইন: `FOR UPDATE SKIP LOCKED`।
4. মানুষের ভাবনার সময়: `version` মিলিয়ে।
5. আটকে গেলে `pg_blocking_pids`।

## নিজেকে যাচাই করুন

**১. `FOR UPDATE`-এর হালকা রূপ `FOR SHARE` কখন?**

::: details উত্তর
"আমি বদলাব না, কিন্তু অন্য কেউও যেন না বদলায়।" কয়েকজন একসাথে নিতে পারেন। Foreign key যাচাই ভেতরে এর আরও হালকা একটি রূপ (`FOR KEY SHARE`) নেয়।
:::

**২. দুই লাখ সারি lock করলে memory শেষ হয়?**

::: details উত্তর
না, PostgreSQL সারির lock রাখে **সারির গায়েই** (`xmax`-এ), memory-তে নয়। তাই সংখ্যার সীমা নেই, আর row lock বেশি হলে পুরো টেবিলে lock বসানোর (escalation) ব্যাপারও নেই। দাম: `FOR UPDATE`-ও disk-এ লেখে।
:::

## হাতে-কলমে

৫০ জন একসাথে ১০টি cake কিনতে চান। তিন কৌশলে চালিয়ে দেখান কয়টি বিক্রি হলো আর গুদামে কত: (১) পড়ে, তারপর সংখ্যা বসিয়ে, (২) `FOR UPDATE`, (৩) এক শ্বাসে।

::: details সমাধান
```python
def naive(db):
    qty = db.execute("SELECT qty FROM stock WHERE item = 'cake'").fetchone()[0]
    if qty > 0:
        db.execute("UPDATE stock SET qty = %s WHERE item = 'cake'", [qty - 1])
    return qty > 0

def careful(db):
    qty = db.execute("SELECT qty FROM stock WHERE item = 'cake' FOR UPDATE").fetchone()[0]
    if qty > 0:
        db.execute("UPDATE stock SET qty = %s WHERE item = 'cake'", [qty - 1])
    return qty > 0

def one_breath(db):
    return db.execute("UPDATE stock SET qty = qty - 1 WHERE item = 'cake' AND qty > 0").rowcount == 1

for buy in (naive, careful, one_breath):
    with psycopg.connect(URL) as db:
        db.execute("UPDATE stock SET qty = 10 WHERE item = 'cake'")
    sold, together = [], threading.Barrier(50)
    def guest():
        with psycopg.connect(URL) as db:
            together.wait()
            sold.append(buy(db))
    crowd = [threading.Thread(target=guest) for _ in range(50)]
    for one in crowd:
        one.start()
    for one in crowd:
        one.join()
    with psycopg.connect(URL) as db:
        print(f"{buy.__name__:11} sold {sum(sold)}, left {db.execute("SELECT qty FROM stock WHERE item = 'cake'").fetchone()[0]}")
```

```text [নমুনা আউটপুট]
naive       sold 50, left 9
careful     sold 10, left 0
one_breath  sold 10, left 0
```

প্রথমটিতে ১০টির বেশি বিক্রি, আর কেউ কোনো error দেখেনি। বাকি দুটিতে ঠিক ১০।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Lock কখন ছাড়ে?
- `SKIP LOCKED` queue-তে কর্মী মরে গেলে কাজটির কী হয়?
- Optimistic আর `FOR UPDATE` কোনটি কখন?
