# ৩৬. Deadlock ও lock-এর লাইন

> **এই অধ্যায় শেষে পারবেন:** deadlock ঘটাতে ও এড়াতে, আর বুঝতে কেন একটি নিরীহ `ALTER TABLE` পুরো দোকান থামিয়ে দেয়।
>
> **আগে জানা দরকার:** [Lock](./locks)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

রান্নাঘরে একটি ছুরি, একটি চপিং বোর্ড। করিম ছুরি নিয়ে বোর্ডের জন্য দাঁড়িয়ে। তুহিন বোর্ড নিয়ে ছুরির জন্য দাঁড়িয়ে। দুজনেই ভদ্র, দুজনেই অপেক্ষায়। **চিরকাল।**

রিনা এসে একজনকে বললেন, "তোমারটা রাখো, আবার শুরু করো।" আর নতুন নিয়ম: সবাই **আগে ছুরি, তারপর বোর্ড**। আর কোনোদিন আটকায়নি।

## সহজ করে ভাবুন

```mermaid
flowchart LR
  A["Transaction ক<br/>ধরে আছে: সারি ১"] -->|চায় সারি ২| B["Transaction খ<br/>ধরে আছে: সারি ২"]
  B -->|চায় সারি ১| A
```

তীরগুলো ঘুরে নিজের কাছে ফিরলেই deadlock। PostgreSQL এক সেকেন্ড (`deadlock_timeout`) আটকে থাকলে তীরগুলো মেলায়, চক্র পেলে একজনকে বাতিল করে।

## কোডে দেখি

```sql
CREATE TABLE accounts (id int PRIMARY KEY, taka int NOT NULL);
INSERT INTO accounts SELECT n, 1000 FROM generate_series(1, 10) n;
```

### ১. ঘটাই

```sql [জানালা ১]
BEGIN;
UPDATE accounts SET taka = taka - 10 WHERE id = 1;
```

```sql [জানালা ২]
BEGIN;
UPDATE accounts SET taka = taka - 20 WHERE id = 2;
```

```sql [জানালা ২: অপেক্ষা]
UPDATE accounts SET taka = taka + 20 WHERE id = 1;
```

```sql [জানালা ১]
UPDATE accounts SET taka = taka + 10 WHERE id = 2;
```

```text [নমুনা আউটপুট]
ERROR:  deadlock detected
DETAIL:  Process 704 waits for ShareLock on transaction 892; blocked by process 712.
Process 712 waits for ShareLock on transaction 891; blocked by process 704.
HINT:  See server log for query details.
CONTEXT:  while updating tuple (0,2) in relation "accounts"
```

একজন বাতিল, অন্যজন সঙ্গে সঙ্গে এগিয়ে গেলেন:

```text [জানালা ২-এর আউটপুট]
UPDATE 1
```

```sql [জানালা ১]
ROLLBACK;
```

```sql [জানালা ২]
COMMIT;
```

কে বাতিল হবেন তা আগে থেকে বলা যায় না। App-এর কাজ: `40P01` পেলে পুরোটা আবার।

### ২. এড়াই: সবাই এক ক্রমে

```python
import random
import threading
import time
import psycopg

URL = "postgresql://postgres:secret@localhost/play"

def run(in_order):
    dead = []
    def clerk(seed):
        dice = random.Random(seed)
        with psycopg.connect(URL) as db:
            for _ in range(8):
                pair = dice.sample([1, 2, 3], 2)
                if in_order:
                    pair.sort()
                try:
                    with db.transaction():
                        for account in pair:
                            db.execute("UPDATE accounts SET taka = taka + 1 WHERE id = %s", [account])
                            time.sleep(0.002)
                except psycopg.errors.DeadlockDetected:
                    dead.append(seed)
    clerks = [threading.Thread(target=clerk, args=[seed]) for seed in range(4)]
    for one in clerks:
        one.start()
    for one in clerks:
        one.join()
    return len(dead)

print("any order, deadlocks > 0:", run(in_order=False) > 0)
print("sorted by id, deadlocks:", run(in_order=True))
```

```text [আউটপুট]
any order, deadlocks > 0: True
sorted by id, deadlocks: 0
```

একটি `sort()`-ই পুরো ওষুধ। সবাই ছোট id আগে ধরলে চক্র তৈরিই হতে পারে না।

এক query-তে অনেক সারি? তখনও ক্রম ঠিক করুন: `SELECT ... WHERE id = ANY(...) ORDER BY id FOR UPDATE`, তারপর `UPDATE`।

### ৩. টেবিলের lock-এর লাইন

এবার আরও চালাক বিপদ। তিনজন:

```sql [জানালা ১]
BEGIN;
SELECT count(*) FROM accounts;
```

একটি লম্বা রিপোর্ট, শুধু পড়ছে। এবার migration:

```sql [জানালা ২: অপেক্ষা]
ALTER TABLE accounts ADD COLUMN phone text;
```

`ALTER` চায় সবচেয়ে কড়া lock (`ACCESS EXCLUSIVE`), তাই পাঠকের জন্যও দাঁড়ায়। এ পর্যন্ত ক্ষতি নেই। কিন্তু এবার একজন সাধারণ অতিথি এলেন, শুধু **পড়তে**:

```sql [জানালা ৩]
SET lock_timeout = '500ms';
SELECT taka FROM accounts WHERE id = 5;
```

```text [নমুনা আউটপুট]
SET
ERROR:  canceling statement due to lock timeout
LINE 1: SELECT taka FROM accounts WHERE id = 5;
                         ^
CONTEXT:  waiting for AccessShareLock on relation 17609 of database 17608
```

জানালা ১ শুধু পড়ছে, জানালা ৩-ও শুধু পড়বে। তবু আটকে! কারণ **লাইন**: `ALTER` আগে দাঁড়িয়েছে, তার পেছনে সবাই। এক মিলিসেকেন্ডের `ALTER` এভাবে পুরো site থামায়।

```sql [জানালা ১]
COMMIT;
```

**ওষুধ:** migration-এর শুরুতে `SET lock_timeout = '2s'`। না পেলে ছেড়ে দিক, একটু পরে আবার। তখন লাইন কখনো দুই সেকেন্ডের বেশি নয় ([অধ্যায় ২৩](./migrations))।

## কোন কাজে কোন lock

| কাজ | পড়া থামায়? | লেখা থামায়? |
| --- | --- | --- |
| `SELECT` | না | না |
| `INSERT`, `UPDATE`, `DELETE` | না | না (শুধু একই সারি) |
| `CREATE INDEX CONCURRENTLY`, `VACUUM` | না | না |
| `CREATE INDEX` | না | **হ্যাঁ** |
| বেশির ভাগ `ALTER TABLE`, `TRUNCATE`, `DROP` | **হ্যাঁ** | **হ্যাঁ** |

## বলুন তো, deadlock হতে পারে?

(ক) দুজন একই **একটি** সারি বদলাচ্ছেন। (খ) দুজন `WHERE city = 'Dhaka'` দিয়ে একই হাজার সারি বদলাচ্ছেন, একজন index ধরে, একজন পুরো পড়ে।

::: details উত্তর দেখুন
**ক: না।** একটি জিনিসে চক্র হয় না, শুধু দাঁড়ানো।
**খ: হ্যাঁ!** দুজন আলাদা **ক্রমে** সারিগুলো ধরছেন। এক query-র ভেতরেও ক্রম জরুরি। তাই আগে `ORDER BY id FOR UPDATE`।
:::

## সাধারণ ভুল

**১. Deadlock-এর উত্তরে `deadlock_timeout` বাড়ানো।** শুধু দেরিতে জানবেন। ক্রম ঠিক করুন।

**২. Foreign key-র কথা ভুলে যাওয়া।** সন্তান `INSERT` করলে বাবা-সারিতেও একটি হালকা lock পড়ে। "আমি তো ওই টেবিল ছুঁইনি" অনেক সময় সত্যি নয়।

**৩. Transaction-এর মাঝে মানুষের বা network-এর অপেক্ষা।** যত লম্বা ধরে রাখা, তত ঠোকাঠুকি।

## পাঁচ লাইনে সারাংশ

1. Deadlock মানে অপেক্ষার চক্র, database একজনকে বাতিল করে।
2. সবসময় একই ক্রমে ধরলে চক্র হয় না।
3. `40P01` পেলে পুরোটা আবার চালান।
4. অপেক্ষমাণ `ALTER`-এর পেছনে পাঠকও আটকায়।
5. Migration-এ সবসময় `lock_timeout`।

## নিজেকে যাচাই করুন

**১. Deadlock আর সাধারণ দাঁড়ানোর তফাত?**

::: details উত্তর
সাধারণ দাঁড়ানো একসময় শেষ হয়, সামনের জন commit করলেই। Deadlock নিজে নিজে **কখনো** শেষ হয় না, কাউকে হার মানতে হয়।
:::

**২. সকালে log-এ দেখলেন দিনে ৫টি deadlock। আতঙ্কিত হবেন?**

::: details উত্তর
না, আবার-চেষ্টা থাকলে অতিথি টেরই পাননি। Log-এ PostgreSQL দুটি query-ই লিখে রাখে, দেখে ক্রমটি ঠিক করুন। সংখ্যাটি হঠাৎ বাড়লে আগের দিনের deploy দেখুন।
:::

## হাতে-কলমে

একটি `deadlocks(waits)` লিখুন, যেখানে `waits = {"A": "B", "B": "C", "C": "A"}` মানে কে কার জন্য দাঁড়িয়ে। চক্র থাকলে চক্রটি দিন, নইলে `None`।

::: details সমাধান
```python
def deadlock(waits):
    for start in waits:
        path = [start]
        while path[-1] in waits:
            following = waits[path[-1]]
            if following in path:
                return path[path.index(following):]
            path.append(following)
    return None

print(deadlock({"A": "B", "B": "C", "C": "A"}))
print(deadlock({"A": "B", "B": "C"}))
print(deadlock({"X": "A", "A": "B", "B": "A"}))
```

```text [আউটপুট]
['A', 'B', 'C']
None
['A', 'B']
```

শেষটিতে X আটকে আছে, কিন্তু চক্রের **অংশ নয়**। তাকে বাতিল করে লাভ নেই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ছুরি আর বোর্ডের গল্পটি বলুন, ওষুধসহ।
- একটি `ALTER` কীভাবে শুধু-পাঠকদেরও থামায়?
- `lock_timeout` কোথায় দেবেন, কেন?
