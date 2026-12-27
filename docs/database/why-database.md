# ১. Database কী, আর কেন খাতা নয়

> **এই অধ্যায় শেষে পারবেন:** একটি সাধারণ ফাইল কোন চারটি জায়গায় হেরে যায় তা নিজে চালিয়ে দেখাতে, আর database ঠিক কী কাজ করে দেয় তা এক বাক্যে বলতে।
>
> **আগে জানা দরকার:** একটু programming। Python জানলে সুবিধা, না জানলেও গল্পটি বোঝা যাবে।

## গল্প দিয়ে শুরু

রিনার চায়ের দোকানে বাকির হিসাব থাকে একটি খাতায়। প্রথম মাসে চমৎকার চলল। তারপর:

- **ভোলা কাকা আর মিতু একসাথে** খাতা টানলেন। দুজনই "মোট ৫০০" দেখে নিজের টাকা যোগ করে লিখলেন। একজনের লেখা হারিয়ে গেল।
- লেখার মাঝপথে **বিদ্যুৎ গেল**। অর্ধেক লাইন।
- করিম জিজ্ঞেস করলেন, "মার্চে আমি মোট কত দিয়েছি?" রিনা **পুরো খাতা** উল্টালেন।
- একদিন দেখা গেল এক জায়গায় লেখা টাকা "বিশ", আরেক জায়গায় "-২০"। **কেউ আটকায়নি।**

খাতার দোষ নেই। খাতা শুধু লেখা রাখে। পাহারা দেয় না।

## সহজ করে ভাবুন: খাতা নয়, খাতার পাহারাদার

Database মানে শুধু ডেটা রাখার জায়গা নয়। ভাবুন একজন পাহারাদার, যাঁর ঘরে খাতাটি থাকে। কেউ নিজে খাতায় হাত দেয় না, সবাই তাঁকে **বলে**, আর তিনি চারটি কথা দেন:

| কথা | মানে | কঠিন নাম |
| --- | --- | --- |
| একসাথে এলে সামলাব | দুজনের লেখা মিশবে না | concurrency |
| একবার "হয়েছে" বললে থাকবে | বিদ্যুৎ গেলেও | durability |
| তাড়াতাড়ি খুঁজে দেব | পুরো খাতা না উল্টে | index |
| ভুল জিনিস ঢুকতে দেব না | টাকার ঘরে "বিশ" নয় | constraint |

এই পাহারাদারটি একটি program: **DBMS**, মানে database management system। PostgreSQL, MySQL, SQLite, MongoDB, সবই তাই। আর তাঁকে যে ভাষায় বলি, সেটি বেশির ভাগ সময় **SQL**।

```mermaid
flowchart LR
  A[App] -->|SQL| D[(DBMS)]
  B[Report] -->|SQL| D
  C[মানুষ] -->|SQL| D
  D --> F[ফাইল]
```

## কোডে দেখি

ফাইল দিয়ে চেষ্টা করি, আর ভাঙতে দেখি।

### ১. একসাথে দুজন

দুটি কাজের লোক একই ফাইলের সংখ্যাটি পড়ে, ১ যোগ করে, লেখে। প্রত্যেকে ২০০ বার। শেষে ৪০০ হওয়ার কথা:

```python
import pathlib
import threading
import time

book = pathlib.Path("total.txt")
book.write_text("0")

def helper():
    for _ in range(200):
        total = int(book.read_text() or 0)
        time.sleep(0.0001)              # a moment to think
        book.write_text(str(total + 1))

helpers = [threading.Thread(target=helper) for _ in range(2)]
for one in helpers:
    one.start()
for one in helpers:
    one.join()
print("should be 400, is", book.read_text())
```

```text [নমুনা আউটপুট]
should be 400, is 48
```

কোনো error নেই। শুধু টাকা **নেই**। একজনের পড়া আর লেখার ফাঁকে অন্যজন লিখেছেন, আর সেই লেখা মুছে গেছে। কখনো আবার লেখার মাঝখানে **ফাঁকা** ফাইল পড়ে গোনা শূন্য থেকে শুরু হয়েছে। এর নাম lost update, আর এটি সবচেয়ে ভয়ের ভুল, কারণ চুপচাপ হয়।

### ২. মাঝপথে থেমে যাওয়া

নতুন করে পুরো ফাইল লিখতে গিয়ে program মাঝখানে পড়ে গেল:

```python
import json

debts = {"Mitu": 60, "Bhola": 45, "Karim": 90}
file = pathlib.Path("debts.json")
file.write_text(json.dumps(debts))

debts["Mitu"] = 0
text = json.dumps(debts)
with file.open("w") as out:
    out.write(text[: len(text) // 2])   # the power goes here

try:
    json.loads(file.read_text())
except json.JSONDecodeError as error:
    print("on disk:", file.read_text())
    print("lost everyone:", error)
```

```text [আউটপুট]
on disk: {"Mitu": 0, "Bhola
lost everyone: Unterminated string starting at: line 1 column 13 (char 12)
```

মিতুর একটি ঘর বদলাতে গিয়ে **সবার** হিসাব গেল।

### ৩. খোঁজা

দশ লাখ লাইনের খাতায় একজনকে খোঁজা, একবার সব পড়ে, একবার সূচি দেখে:

```python
rows = [(number, f"guest{number}") for number in range(1_000_000)]
index = {name: number for number, name in rows}

def timed(work):
    start = time.perf_counter()
    work()
    return (time.perf_counter() - start) * 1000

slow = timed(lambda: next(row for row in rows if row[1] == "guest999999"))
fast = timed(lambda: rows[index["guest999999"]])
print(f"read everything: {slow:.1f} ms, with an index: {fast:.4f} ms")
```

```text [নমুনা আউটপুট]
read everything: 18.5 ms, with an index: 0.0036 ms
```

সূচি বানানো সহজ। কঠিন হলো প্রতিটি বদলের পর সেটি **ঠিক রাখা**, বিদ্যুৎ গেলেও। Database সেটি নিজে করে।

### ৪. একই কাজ, এবার database-এ

Python-এর ভেতরে SQLite নামে একটি ছোট database আছেই:

```python
import sqlite3

db = sqlite3.connect("shop.db", autocommit=True)
db.execute("CREATE TABLE debts (name TEXT PRIMARY KEY, taka INTEGER NOT NULL CHECK (typeof(taka) = 'integer' AND taka >= 0))")
db.execute("INSERT INTO debts VALUES ('Mitu', 0)")

def helper():
    mine = sqlite3.connect("shop.db", autocommit=True, timeout=30)
    for _ in range(200):
        mine.execute("UPDATE debts SET taka = taka + 1 WHERE name = 'Mitu'")

helpers = [threading.Thread(target=helper) for _ in range(2)]
for one in helpers:
    one.start()
for one in helpers:
    one.join()
print(db.execute("SELECT * FROM debts").fetchall())

for wrong in ("'twenty'", "-20"):
    try:
        db.execute(f"UPDATE debts SET taka = {wrong}")
    except sqlite3.IntegrityError as error:
        print("refused:", error)
```

```text [আউটপুট]
[('Mitu', 400)]
refused: CHECK constraint failed: typeof(taka) = 'integer' AND taka >= 0
refused: CHECK constraint failed: typeof(taka) = 'integer' AND taka >= 0
```

৪০০। একটিও হারায়নি, আর ভুল দুটি দরজাতেই আটকে গেছে। খেয়াল করুন, আমরা **কীভাবে** করতে হবে বলিনি (পড়ো, যোগ করো, লেখো), বলেছি **কী চাই**: `taka = taka + 1`। SQL-এর মূল কথা এটিই।

## কত রকম database

এই বইয়ের বেশির ভাগ **relational** database নিয়ে, মানে ঘর কাটা টেবিল আর তাদের সম্পর্ক। কারণ বেশির ভাগ app-এর জন্য এটিই ঠিক শুরু, আর এটি জানলে বাকিগুলো কী ছেড়ে দিয়ে কী পেয়েছে তা বোঝা যায়। Part 8-এ আসবে [Redis](./redis), [MongoDB](./mongodb), [Cassandra-র মতো](./wide-column) আর [analytics](./analytics) database।

আর হাতে চালানোর জন্য **PostgreSQL**: বিনামূল্যের, মুক্ত, প্রায় সব জায়গায় চলে, আর নিয়মকানুন কড়া। কড়া শিক্ষকের কাছে শেখা ভালো।

## বলুন তো, কোনটিতে database লাগবে?

(ক) একটি script-এর setting, একজনই বদলান। (খ) দোকানের অর্ডার, তিনটি ফোন থেকে আসে। (গ) প্রতিদিন তৈরি হওয়া একটি PDF।

::: details উত্তর দেখুন
**ক: না।** একজন লেখেন, ছোট, একবারে পড়া হয়। একটি ফাইলই ভালো।
**খ: হ্যাঁ।** একসাথে অনেকে, টাকা, আর পরে নানা প্রশ্ন।
**গ: PDF-টি নয়**, সেটি ফাইল হিসেবে থাক। তবে কোন PDF কোথায়, কার, কবে, সেই তালিকাটি database-এ।
:::

## সাধারণ ভুল

**১. "আমার app ছোট, JSON ফাইলেই চলবে।"** ছোট হওয়া সমস্যা নয়, **একসাথে দুজন** হওয়া সমস্যা। Web server একাই একসাথে অনেক request চালায়। ছোট app-এর জন্য SQLite-ও একটি ফাইলই, কিন্তু পাহারাদারসহ।

**২. Excel-কে database ভাবা।** দেখতে টেবিল, কিন্তু যেকোনো ঘরে যেকোনো কিছু লেখা যায়।

**৩. Database-কে শুধু গুদাম ভাবা।** তাহলে সব নিয়ম app-এর code-এ লিখবেন, আর দ্বিতীয় একটি app এলেই নিয়ম ভাঙবে।

## পাঁচ লাইনে সারাংশ

1. Database হলো ডেটা আর তার পাহারাদার, একসাথে।
2. চার কথা: একসাথে সামলানো, টিকে থাকা, দ্রুত খোঁজা, ভুল আটকানো।
3. ফাইলে সবচেয়ে ভয়ের ভুলটি চুপচাপ হয়: lost update।
4. SQL-এ বলি **কী চাই**, কীভাবে নয়।
5. শুরু relational দিয়ে, আর হাতে PostgreSQL।

## নিজেকে যাচাই করুন

**১. ফাইলে লেখার আগে একটি lock বসালে কি প্রথম সমস্যাটি যায়?**

::: details উত্তর
যায়, যদি **সবাই** lock মানে, একই machine-এ থাকে, আর lock ধরে কেউ মরে গেলে কী হবে তা ভাবা থাকে। তারপর বিদ্যুৎ যাওয়া, খোঁজা আর ভুল ডেটা এখনো বাকি। একে একে সব সারালে আপনি একটি database বানিয়ে ফেলবেন। [Part 9](./build-log)-এ ঠিক সেটিই করব, শেখার জন্য।
:::

**২. Database আর DBMS কি এক?**

::: details উত্তর
কড়া অর্থে না: database হলো ডেটা, DBMS হলো যে program সেটি চালায়। মুখের কথায় দুটিকেই "database" বলা হয়, এই বইয়েও।
:::

## হাতে-কলমে

ধরন ২-এর ভাঙাটি database ছাড়াই সারান: ফাইল এমনভাবে লিখুন যেন মাঝপথে থামলে **পুরোনোটি** অক্ষত থাকে।

::: details সমাধান
```python
import os

def safe_write(path, text, crash=False):
    new = path.with_suffix(".new")
    with new.open("w") as out:
        out.write(text[: len(text) // 2] if crash else text)
        out.flush()
        os.fsync(out.fileno())          # really on the disk, not only in memory
    if crash:
        return
    os.replace(new, path)               # the switch happens in one step

safe_write(file, json.dumps({"Mitu": 60, "Bhola": 45}))
safe_write(file, json.dumps({"Mitu": 0, "Bhola": 45}), crash=True)
print(json.loads(file.read_text()))
```

```text [আউটপুট]
{'Mitu': 60, 'Bhola': 45}
```

আগে পাশে লেখা, তারপর এক ধাপে নাম বদল। প্রতিবার পুরো ফাইল লিখতে হয়, তাই বড় ডেটায় চলে না। Database একই লক্ষ্যে পৌঁছায় অনেক কম লিখে, সেই কৌশলের নাম [WAL](./wal)।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- পাহারাদারের চারটি কথা কী কী?
- Lost update কীভাবে হয়, আর কেন ভয়ের?
- `taka = taka + 1` লেখা কেন "পড়ো, যোগ করো, লেখো"-র চেয়ে ভালো?
