# Part 5 রিভিশন

> একা ঠিক, ভিড়ে ভুল: এই Part-এর সব গল্প এই এক কথার।
>
> **শুরু:** `play`

## এক পাতায় Part 5

| অধ্যায় | এক লাইনে |
| --- | --- |
| [৩২. Transaction](./transactions) | পেন্সিলে লিখে এক মুহূর্তে কালি |
| [৩৩. MVCC](./mvcc) | পুরোনো কাগজ থাকে, পাশে নতুন |
| [৩৪. Isolation](./isolation) | ছবি কখন তোলা হয় |
| [৩৫. Lock](./locks) | প্লেটে হাত রাখা |
| [৩৬. Deadlock](./deadlocks) | ছুরি আগে, বোর্ড পরে |
| [৩৭. VACUUM](./vacuum) | খালি কাপ তোলা |
| [৩৮. WAL](./wal) | আগে টুকে রাখা |

## লক্ষণ দেখে রোগ

| যা দেখছেন | সম্ভাব্য কারণ | প্রথম ওষুধ |
| --- | --- | --- |
| গুদামের সংখ্যা মাঝে মাঝে ভুল, error নেই | lost update | এক শ্বাসের `UPDATE`, বা `FOR UPDATE` |
| `could not serialize access` | দুজনের ঠোকাঠুকি ধরা পড়েছে | পুরোটা আবার |
| `deadlock detected` | উল্টো ক্রমে ধরা | এক ক্রম, আর আবার চেষ্টা |
| হঠাৎ সব query দাঁড়িয়ে | লম্বা transaction + অপেক্ষমাণ `ALTER` | `pg_blocking_pids`, পরে `lock_timeout` |
| টেবিল ফুলছে, VACUUM চললেও | পুরোনো snapshot | `idle in transaction` খুঁজুন |
| হাজার সারি ঢোকাতে অনেক সময় | প্রতিটিতে আলাদা commit | এক transaction |

## মিশ্র প্রশ্ন

**১. দুজন একসাথে একই username নিতে চান। App আগে `SELECT` দিয়ে দেখে, তারপর `INSERT`। কোন isolation level দেবেন?**

::: details উত্তর
কোনোটি নয়, একটি `UNIQUE` দিন। দুজনের `INSERT`-এর একজন error পাবেন, যেকোনো level-এ। যে নিয়ম constraint-এ লেখা যায়, তা সবসময় সবচেয়ে সোজা।
:::

**২. একটি লম্বা রিপোর্ট production database-এ ৩ ঘণ্টা চলে। শুধু পড়ে। তবু কী কী ক্ষতি?**

::: details উত্তর
ওই ৩ ঘণ্টায় কোনো মৃত রূপ সরানো যায় না, সব ঘন বদলানো টেবিল ফোলে। আর কেউ `ALTER` দিলে পুরো টেবিল দাঁড়িয়ে যায়। রিপোর্ট replica-য় বা analytics-এর জায়গায় পাঠান।
:::

**৩. `COMMIT` সফল, এক সেকেন্ড পরে server-এর disk **পুড়ে গেল**। WAL কি বাঁচাবে?**

::: details উত্তর
না, WAL-ও ওই disk-এ। WAL বাঁচায় হঠাৎ মরা থেকে, disk হারানো থেকে নয়। তার জন্য অন্য যন্ত্রে replica আর backup। এগুলো [Part 7](./backup)-এ।
:::

**৪. `SERIALIZABLE` দিলে কি আর `FOR UPDATE` লাগে না?**

::: details উত্তর
ঠিক উত্তরের জন্য লাগে না, যদি **সব** লেখক Serializable হয় আর আবার-চেষ্টা থাকে। তবে একই সারিতে খুব ভিড় হলে বারবার ফেরত আসে, সেখানে `FOR UPDATE` দিয়ে শান্ত লাইন বানানো দ্রুত।
:::

## ছোট project: সিনেমার আসন

৫০টি আসন, ২০০ জন একসাথে, প্রত্যেকে একটি **নির্দিষ্ট নয়**, "যেকোনো একটি" আসন চান। শর্ত: কেউ দুটি পাবেন না, এক আসন দুজন পাবেন না, আর কেউ অকারণে দাঁড়াবেন না।

::: details সমাধান
```python
import threading
from collections import Counter
import psycopg
from psycopg_pool import ConnectionPool

URL = "postgresql://postgres:secret@localhost/play"
with psycopg.connect(URL) as db:
    db.execute("CREATE TABLE seats (id int PRIMARY KEY, guest int UNIQUE)")
    db.execute("INSERT INTO seats SELECT n FROM generate_series(1, 50) n")

BOOK = """
UPDATE seats SET guest = %(guest)s
WHERE id = (SELECT id FROM seats WHERE guest IS NULL ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
RETURNING id
"""
answers = []
with ConnectionPool(URL, min_size=10, max_size=10) as pool:
    def visitor(guest):
        for _ in range(2):                                   # everybody clicks twice
            try:
                with pool.connection() as db:
                    row = db.execute(BOOK, {"guest": guest}).fetchone()
                answers.append("seat" if row else "full")
            except psycopg.errors.UniqueViolation:
                answers.append("already has one")
    crowd = [threading.Thread(target=visitor, args=[guest]) for guest in range(200)]
    for one in crowd:
        one.start()
    for one in crowd:
        one.join()

print("seats given:", Counter(answers)["seat"], "clicks:", len(answers))
with psycopg.connect(URL) as db:
    print("seats, different guests:", db.execute("SELECT count(guest), count(DISTINCT guest) FROM seats").fetchone())
```

```text [আউটপুট]
seats given: 50 clicks: 400
seats, different guests: (50, 50)
```

তিনটি অস্ত্র একসাথে: `SKIP LOCKED` (কেউ দাঁড়ায় না), এক শ্বাসের `UPDATE` (এক আসন এক জনের), `UNIQUE (guest)` (দুবার click-এ দ্বিতীয়টি আটকায়)।

একটি সূক্ষ্ম কথা: `SKIP LOCKED` "এখন ব্যস্ত" আসনও বাদ দেয়। ব্যস্ত আসনটি পরে `ROLLBACK` হলে শেষ মুহূর্তের কেউ "শেষ" শুনে থাকতে পারেন, যদিও একটি ফিরে এসেছে। তাই "শেষ" দেখালে একটু পরে আবার চেষ্টার বোতাম রাখুন।
:::

## সামনে যাওয়ার আগে

- [ ] দুটি জানালা খুলে lost update ঘটাতে ও সারাতে পারি
- [ ] কে কাকে আটকেছে, এক query-তে দেখাতে পারি
- [ ] Transaction ছোট রাখি, ভেতরে network-এর কাজ নেই
- [ ] VACUUM আর WAL কেন আছে, গল্প দিয়ে বোঝাতে পারি

Database-কে চিনলাম। এবার **app আর database-এর মাঝের পথ**: [Part 6](./from-app)।
