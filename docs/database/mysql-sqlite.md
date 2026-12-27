# ৫৮. MySQL আর SQLite: পরিচিত প্রতিবেশী

> **এই অধ্যায় শেষে পারবেন:** PostgreSQL-এর জ্ঞান নিয়ে MySQL-এ কোথায় হোঁচট খাবেন আগে থেকে জানতে, আর SQLite কখন সবচেয়ে ভালো পছন্দ তা বলতে।
>
> **আগে জানা দরকার:** [Transaction](./transactions), [Isolation](./isolation)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

করিম ঢাকায় বাস চালান, দারুণ। একদিন অন্য দেশে গাড়ি নিলেন, সেখানে রাস্তার **উল্টো দিকে** চলে। Steering, brake, clutch সব এক। শুধু অভ্যাসের কয়েকটি জায়গায় বিপদ। সেই কয়টি জানলে দশ মিনিটেই চালানো যায়।

## সহজ করে ভাবুন

| | PostgreSQL | MySQL (InnoDB) | SQLite |
| --- | --- | --- | --- |
| কী | server | server | একটি **file**, app-এর ভেতরে |
| লেখক | অনেক | অনেক | একবারে **একজন** |
| টেবিল সাজানো | এলোমেলো (heap) | primary key-র ক্রমে | `rowid`-র ক্রমে |
| মানায় | জটিল query, নানা type, extension | সরল দ্রুত web, বিশাল অভিজ্ঞতা | mobile, desktop, ছোট site, test |

## MySQL: সাতটি হোঁচট

```bash
docker run -d --name mysql -m 900m -e MYSQL_ROOT_PASSWORD=secret -e MYSQL_DATABASE=play mysql:8.4 --innodb-buffer-pool-size=128M > /dev/null
until docker exec mysql mysql -h 127.0.0.1 -uroot -psecret play -e "SELECT 1" > /dev/null 2>&1; do sleep 1; done
ask() { docker exec mysql mysql -uroot -psecret play -t --force -e "$1" 2>&1 | grep -v "Using a password"; }
ask "CREATE TABLE guests (id int AUTO_INCREMENT PRIMARY KEY, name varchar(50) UNIQUE, taka int); INSERT INTO guests (name, taka) VALUES ('Mitu', 10);
     SELECT name = 'mitu' AS same_name FROM guests;"
ask "INSERT INTO guests (name, taka) VALUES ('MITU', 5);"
ask "START TRANSACTION; INSERT INTO guests (name) VALUES ('Karim'); CREATE TABLE other (id int); ROLLBACK; SELECT count(*) AS still_here FROM guests WHERE name = 'Karim';"
ask "INSERT INTO guests (name, taka) VALUES ('Mitu', 7) ON DUPLICATE KEY UPDATE taka = taka + 7; SELECT name, taka FROM guests ORDER BY id;"
ask "SELECT 1 || 0 AS pipes, CONCAT('a', 'b') AS joined, 7 / 2 AS seven_half, 7 DIV 2 AS whole; SELECT @@transaction_isolation AS level;"
```

```text [আউটপুট]
+-----------+
| same_name |
+-----------+
|         1 |
+-----------+
ERROR 1062 (23000) at line 1: Duplicate entry 'MITU' for key 'guests.name'
+------------+
| still_here |
+------------+
|          1 |
+------------+
+-------+------+
| name  | taka |
+-------+------+
| Mitu  |   17 |
| Karim | NULL |
+-------+------+
+-------+--------+------------+-------+
| pipes | joined | seven_half | whole |
+-------+--------+------------+-------+
|     1 | ab     |     3.5000 |     3 |
+-------+--------+------------+-------+
+-----------------+
| level           |
+-----------------+
| REPEATABLE-READ |
+-----------------+
```

যা দেখলেন, আর আরও কটি:

1. **ছোট-বড় হাতের অক্ষর সমান।** `'Mitu' = 'mitu'` সত্যি, তাই `UNIQUE`-ও দুজনকে এক ভাবে। (Collation-এর `ci` মানে case insensitive।)
2. **`CREATE`, `ALTER` নিজে commit করে।** `ROLLBACK`-এর পরও Karim রয়ে গেছেন! তাই migration মাঝপথে ভাঙলে হাতে সারাতে হয়।
3. **`ON CONFLICT` নয়, `ON DUPLICATE KEY UPDATE`**, আর `RETURNING` নেই।
4. **`||` মানে "অথবা"**, লেখা জোড়া নয়।
5. **`7 / 2` = 3.5**, PostgreSQL-এ ৩।
6. **Isolation ডিফল্ট Repeatable Read**, আর পড়া-লেখার মিশ্রণে PostgreSQL-এর Repeatable Read-এর মতো আচরণ করে না: ঠোকাঠুকিতে error না দিয়ে নতুন মানের ওপর লেখে।
7. লেখার জন্য সবসময় **`utf8mb4`** (৮.০ থেকে ডিফল্ট)। পুরোনো `utf8`-এ 😀 আঁটে না।

ভেতরের বড় তফাত: InnoDB-তে টেবিলটিই একটি B-tree, **primary key ধরে সাজানো**। তাই primary key ধরে সীমা খোঁজা ভীষণ দ্রুত, কিন্তু প্রতিটি অন্য index সারির ঠিকানা হিসেবে primary key **বয়ে বেড়ায়**। লম্বা, এলোমেলো key (UUIDv4) এখানে দ্বিগুণ ক্ষতি।

## SQLite: server নেই, তাতেই জোর

আপনার ফোনে এই মুহূর্তে শত শত SQLite database আছে। Python-এর সঙ্গেই আসে:

### ১. যা জানলে চমক কম

```python
import sqlite3

db = sqlite3.connect("shop.db", autocommit=True)
db.execute("CREATE TABLE loose (n int)")
db.execute("INSERT INTO loose VALUES ('not a number at all')")
print(db.execute("SELECT n, typeof(n) FROM loose").fetchall())

db.execute("CREATE TABLE tight (n int) STRICT")
try:
    db.execute("INSERT INTO tight VALUES ('not a number at all')")
except sqlite3.IntegrityError as problem:
    print(problem)

db.execute("CREATE TABLE guests (id INTEGER PRIMARY KEY, name TEXT) STRICT")
db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, guest_id INTEGER REFERENCES guests) STRICT")
db.execute("INSERT INTO orders VALUES (1, 999)")
print("guest 999 does not exist, and the order is in:", db.execute("SELECT count(*) FROM orders").fetchone()[0])
db.execute("DELETE FROM orders")
db.execute("PRAGMA foreign_keys = ON")
try:
    db.execute("INSERT INTO orders VALUES (1, 999)")
except sqlite3.IntegrityError as problem:
    print(problem)
```

```text [আউটপুট]
[('not a number at all', 'text')]
cannot store TEXT value in INT column tight.n
guest 999 does not exist, and the order is in: 1
FOREIGN KEY constraint failed
```

দুটি ডিফল্ট চমকে দেয়: type ঢিলে (`STRICT` দিন), আর foreign key **বন্ধ** (প্রতি connection-এ চালু করুন)।

### ২. চারটি লাইন, প্রতিবার

```python
def open_db(path):
    db = sqlite3.connect(path, autocommit=True)
    db.execute("PRAGMA journal_mode = WAL")          # readers and the one writer no longer stop each other
    db.execute("PRAGMA synchronous = NORMAL")
    db.execute("PRAGMA busy_timeout = 5000")         # wait for the writer, no error at once
    db.execute("PRAGMA foreign_keys = ON")
    return db

import time

db = open_db("shop.db")
db.execute("CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT) STRICT")
began = time.perf_counter()
db.execute("BEGIN")
db.executemany("INSERT INTO notes (body) VALUES (?)", ((f"note {n}",) for n in range(200_000)))
db.execute("COMMIT")
print(f"200,000 rows in {(time.perf_counter() - began) * 1000:.0f} ms")
began = time.perf_counter()
for n in range(1, 10_001):
    db.execute("SELECT body FROM notes WHERE id = ?", (n,)).fetchone()
print(f"one lookup: {(time.perf_counter() - began) * 100:.1f} microseconds")
```

```text [নমুনা আউটপুট]
200,000 rows in 141 ms
one lookup: 4.0 microseconds
```

একটি খোঁজা কয়েক **মাইক্রোসেকেন্ড**, কারণ কোনো network নেই। তাই SQLite-এ [N+1](./orm)-ও প্রায় সমস্যা নয়।

### ৩. একজনই লেখক

```python
first, second = open_db("shop.db"), open_db("shop.db")
second.execute("PRAGMA busy_timeout = 100")
first.execute("BEGIN IMMEDIATE")
first.execute("INSERT INTO notes (body) VALUES ('first')")
print("reading is fine:", second.execute("SELECT count(*) FROM notes").fetchone()[0])
try:
    second.execute("BEGIN IMMEDIATE")
except sqlite3.OperationalError as problem:
    print("writing:", problem)
first.execute("COMMIT")
second.execute("BEGIN IMMEDIATE")
second.execute("COMMIT")
print("now it is free")
```

```text [আউটপুট]
reading is fine: 200000
writing: database is locked
now it is free
```

প্রতিটি লেখা এক মিলিসেকেন্ডের কম হলে, একজন লেখকও সেকেন্ডে হাজার লেখা। বেশির ভাগ ছোট site-এর জন্য ঢের।

## কোনটি কখন

**SQLite:** এক server-এর app, mobile, desktop, যন্ত্রের ভেতরে, আর পড়া-প্রধান ছোট site। Backup: `VACUUM INTO 'copy.db'`, বা **Litestream** দিয়ে সারাক্ষণ S3-তে। **নয়**, যখন একাধিক server একই database-এ লেখে, বা file network disk-এ।

**MySQL:** দল আগে থেকেই জানে, WordPress বা পুরোনো system, বা বিশাল sharding (Vitess)। চমৎকার database, নতুন কিছুর জন্যও।

**PostgreSQL:** কিছু না জানলে এটিই।

## বলুন তো, কী ভুল হতে পারে?

"আমাদের test চলে SQLite-এ, production PostgreSQL-এ। দ্রুত হয়।"

::: details উত্তর দেখুন
Type ঢিলে, তাই ভুল type test-এ পাস। Lock আর isolation আলাদা, তাই ঠোকাঠুকি ধরা পড়ে না। `jsonb`, `ON CONFLICT`-এর সূক্ষ্ম তফাত, sequence আলাদা। Test-ও **একই** database-এ চালান, container-এ কয়েক সেকেন্ডেই ওঠে।
:::

## সাধারণ ভুল

**১. MySQL-এ `utf8` লিখে ভাবা UTF-8।** `utf8mb4` লিখুন।

**২. চালু SQLite file `cp` দিয়ে backup।** WAL-এর অংশ আলাদা file-এ থাকে, কপি আধা হতে পারে। `VACUUM INTO` বা `.backup`।

**৩. "SQLite খেলনা।"** এটি পৃথিবীর সবচেয়ে বেশি ব্যবহৃত database engine-গুলোর একটি, আর অবিশ্বাস্য রকম পরীক্ষিত। সীমা আলাদা, মান নয়।

## পাঁচ লাইনে সারাংশ

1. SQL-এর ৯০% একই, বিপদ বাকি ১০%-এ।
2. MySQL: অক্ষর সমান, DDL নিজে commit করে।
3. InnoDB-র টেবিল primary key ধরে সাজানো, key ছোট রাখুন।
4. SQLite: `STRICT`, WAL, `busy_timeout`, `foreign_keys`।
5. Test আর production একই database-এ।

## নিজেকে যাচাই করুন

**১. MySQL-এ `guests` টেবিলে `email` index দিয়ে খুঁজলে ভেতরে কয়টি গাছে নামতে হয়?**

::: details উত্তর
দুটি। `email`-এর গাছ থেকে primary key, তারপর টেবিলের গাছ থেকে সারি। PostgreSQL-এ একটি গাছ, তারপর সোজা page-এর ঠিকানা।
:::

**২. একটি blog, দিনে ৫০ হাজার পাঠক, লেখক তিনজন। SQLite চলবে?**

::: details উত্তর
আরামসে। গড়ে সেকেন্ডে একটিরও কম পাতা, ভিড়ে হয়তো কুড়িটি, আর লেখা প্রায় নেই। একটি server আর একটি file, রাতে S3-তে কপি।
:::

## হাতে-কলমে

SQLite-এর চালু file-এর নিরাপদ কপি নিন, আর প্রমাণ করুন কপিটি সুস্থ আর সারি সমান।

::: details সমাধান
```python
db.execute("VACUUM INTO 'copy.db'")
copy = open_db("copy.db")
print(copy.execute("PRAGMA integrity_check").fetchone()[0],
      copy.execute("SELECT count(*) FROM notes").fetchone() == db.execute("SELECT count(*) FROM notes").fetchone())
for one in (db, first, second, copy):
    one.close()
```

```text [আউটপুট]
ok True
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- MySQL-এর তিনটি হোঁচট, যা চুপচাপ ভুল করায়?
- SQLite খুললেই কোন চার লাইন?
- Test অন্য database-এ চালানোর বিপদ?
