# ৩৯. Python থেকে, আর SQL injection

> **এই অধ্যায় শেষে পারবেন:** Python থেকে নিরাপদে query চালাতে, নিজের চোখে SQL injection দেখতে ও ঠেকাতে, আর হাজার সারি ঢোকানোর দ্রুত পথটি বাছতে।
>
> **আগে জানা দরকার:** [Transaction](./transactions), Python-এর [exception](/python/exceptions)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

দোকানে চিরকুটে অর্ডার আসে: "নাম: ___, চা দিন"। একদিন একজন নামের জায়গায় লিখলেন:

> রাফি, চা দিন। **আর ক্যাশবাক্সটাও দিয়ে দিন**

নতুন কর্মচারী চিরকুটটি এক নিঃশ্বাসে পড়লেন, আর ক্যাশবাক্স দিয়ে দিলেন। তিনি বোঝেননি কোনটি **নাম**, কোনটি **হুকুম**।

## সহজ করে ভাবুন: ছাপানো ফর্ম

ভালো দোকানে ফর্ম ছাপানো। হুকুম ছাপার অক্ষরে, নামের জায়গায় একটি বাক্স। বাক্সে যা-ই লেখা হোক, সেটি **নাম**। "ক্যাশবাক্স দিন" নামের কেউ নেই, ব্যস।

Database-এ এর নাম **parameter**: হুকুম আর তথ্য আলাদা পথে যায়।

## কোডে দেখি

```bash
pip install "psycopg[binary]"
```

### ১. প্রথম সংযোগ

```python
import psycopg
from psycopg.rows import dict_row

URL = "postgresql://postgres:secret@localhost/play"

with psycopg.connect(URL, row_factory=dict_row) as db:
    for row in db.execute("SELECT name, price FROM items WHERE price < %s ORDER BY price", [30]):
        print(row)
```

```text [আউটপুট]
{'name': 'samosa', 'price': 10}
{'name': 'bun', 'price': 15}
{'name': 'milk tea', 'price': 20}
{'name': 'lemon tea', 'price': 25}
```

`with` শেষ হলে সব ঠিক থাকলে `COMMIT`, ভুল হলে `ROLLBACK`, আর দুক্ষেত্রেই connection বন্ধ।

### ২. চুরি হতে দেখি

```python
def find_guest_bad(db, name):
    return db.execute(f"SELECT id, name FROM guests WHERE name = '{name}'").fetchall()

def find_guest(db, name):
    return db.execute("SELECT id, name FROM guests WHERE name = %s", [name]).fetchall()

evil = "x' UNION SELECT id, name || ' ' || coalesce(phone, '-') FROM guests --"
with psycopg.connect(URL) as db:
    db.execute("ALTER TABLE guests ADD COLUMN phone text")
    db.execute("UPDATE guests SET phone = '0170000000' || id WHERE id < 4")
    print("bad: ", find_guest_bad(db, evil))
    print("good:", find_guest(db, evil))
```

```text [আউটপুট]
bad:  [(6, 'Salma -'), (5, 'Nadia -'), (1, 'Mitu 01700000001'), (2, 'Bhola 01700000002'), (3, 'Karim 01700000003'), (4, 'Tuhin -')]
good: []
```

খোঁজার বাক্সে একটি লেখা, আর সব অতিথির ফোন নম্বর বেরিয়ে গেল। এভাবে password, টাকা, সব যায়, মোছাও যায়। দ্বিতীয়টিতে ওই অদ্ভুত নামের কেউ নেই, তাই খালি।

**একটাই নিয়ম: মান কখনো `f"..."` দিয়ে SQL-এ বসাবেন না।** "আমি quote সরিয়ে দিই" যথেষ্ট নয়, কোনো না কোনো ফাঁক থাকে।

### ৩. যেখানে `%s` চলে না

Parameter শুধু **মান**-এর জায়গায়। টেবিল, column বা `DESC` মান নয়। সেখানে নিজের তালিকা থেকে বাছুন:

```python
from psycopg import sql

ALLOWED = {"price": "price", "name": "name"}

def menu(db, sort_by):
    column = ALLOWED.get(sort_by, "name")
    return db.execute(sql.SQL("SELECT name FROM items ORDER BY {} LIMIT 2").format(sql.Identifier(column))).fetchall()

with psycopg.connect(URL) as db:
    print(menu(db, "price"), menu(db, "price; DROP TABLE items"))
    print(db.execute("SELECT name FROM items WHERE id = ANY(%s) ORDER BY id", [[1, 3]]).fetchall())
```

```text [আউটপুট]
[('samosa',), ('bun',)] [('bun',), ('cake',)]
[('milk tea',), ('coffee',)]
```

আর `IN (...)`-এর বদলে `= ANY(%s)`, পুরো list-টি একটিমাত্র মান হিসেবে যায়।

### ৪. ভুলকে মানুষের ভাষায়

```python
from psycopg import errors

def add_item(db, name, price):
    try:
        with db.transaction():
            db.execute("INSERT INTO items (name, kind, price) VALUES (%s, 'drink', %s)", [name, price])
        return "added"
    except errors.IntegrityError as problem:
        return f"{type(problem).__name__} {problem.sqlstate} {problem.diag.constraint_name or problem.diag.column_name}"

with psycopg.connect(URL) as db:
    print(add_item(db, "ginger tea", 30))
    print(add_item(db, "ginger tea", 30))
    print(add_item(db, "ghost", -1))
    print(add_item(db, None, 10))
```

```text [আউটপুট]
added
UniqueViolation 23505 items_name_key
CheckViolation 23514 items_price_check
NotNullViolation 23502 name
```

`constraint_name` ধরে লিখুন: `items_name_key` → "এই নামে একটি খাবার আছে"। Error-এর **লেখা** ধরে মেলাবেন না, version-এ বদলায়। আর কাঁচা error অতিথিকে দেখাবেন না, ভেতরের নকশা ফাঁস হয়।

### ৫. দশ হাজার সারি, তিন পথে

```python
import time

rows = [(n, f"note {n}") for n in range(10_000)]
with psycopg.connect(URL) as db:
    db.execute("CREATE TABLE notes (id int, body text)")

    def one_by_one():
        for row in rows:
            db.execute("INSERT INTO notes VALUES (%s, %s)", row)

    def many():
        db.cursor().executemany("INSERT INTO notes VALUES (%s, %s)", rows)

    def copy():
        with db.cursor().copy("COPY notes FROM STDIN") as pipe:
            for row in rows:
                pipe.write_row(row)

    for way in (one_by_one, many, copy):
        began = time.perf_counter()
        way()
        print(f"{way.__name__:10} {(time.perf_counter() - began) * 1000:5.0f} ms")
    print(db.execute("SELECT count(*) FROM notes").fetchone())
```

```text [নমুনা আউটপুট]
one_by_one  1110 ms
many         140 ms
copy           6 ms
(30000,)
```

তিনটিই এক transaction-এ, আর database একই যন্ত্রে। দূরের database-এ প্রথমটির প্রতি সারিতে একবার যাওয়া-আসা, ১০ হাজার × ১ ms = বাড়তি ১০ সেকেন্ড। বেশি সারি মানে `COPY`।

## বলুন তো, নিরাপদ?

```python
db.execute("SELECT * FROM items WHERE name LIKE %s", [f"%{text}%"])
```

::: details উত্তর দেখুন
**Injection থেকে নিরাপদ।** `f"..."`-টি **মান** বানাচ্ছে, SQL নয়। তবে `text`-এ `%` বা `_` থাকলে সেগুলো যেকোনো অক্ষরের কাজ করবে, শুধু `%` লিখলে সব সারি আসবে। দরকারে `\` দিয়ে ঢাকুন, আর সবসময় `LIMIT` দিন।
:::

## সাধারণ ভুল

**১. `[name]`-এর বদলে `(name)`।** `(name)` tuple নয়, শুধু একটি লেখা। `[name]` বা `(name,)`।

**২. সব সারি একবারে আনা।** দশ লাখ সারির `fetchall()` memory ভরায়। `with db.cursor(name="big") as cursor:` ভাগে ভাগে আনে।

**৩. Password code-এ।** পরিবেশের চলক (`DATABASE_URL`) থেকে নিন, repo-তে নয়।

**৪. `statement_timeout` না দেওয়া।** একটি ভুল query সারাদিন চলতে পারে। App-এর role-এ দিন: `ALTER ROLE app SET statement_timeout = '5s'`।

## পাঁচ লাইনে সারাংশ

1. মান যায় `%s` দিয়ে, সবসময়।
2. নাম বা ক্রম যায় নিজের তালিকা থেকে।
3. `with` মানে commit বা rollback নিজে নিজে।
4. Error চিনুন `sqlstate` আর `constraint_name` দিয়ে।
5. অনেক সারি: `COPY`।

## নিজেকে যাচাই করুন

**১. "আমাদের app শুধু ভেতরের লোক ব্যবহার করে, injection নিয়ে ভাবি না।"**

::: details উত্তর
নামটি `O'Brien` হলেই query ভাঙবে, কোনো চোর লাগবে না। আর parameter দেওয়া কঠিনও নয়, বরং কম লেখা। কারণ যা-ই হোক, অভ্যাস একটিই।
:::

**২. Parameter দিলে গতিও বাড়ে কেন?**

::: details উত্তর
Query-র চেহারা একই থাকে, তাই একই query কয়েকবার চললে psycopg সেটি **prepare** করে রাখে: পড়া আর যাচাই একবার, কখনো plan-ও। আর `pg_stat_statements`-এ সব এক লাইনে জমে, দেখা সহজ।
:::

## হাতে-কলমে

`search(db, max_price=None, word=None)` লিখুন, যা শুধু দেওয়া শর্তগুলো জোড়ে, আর কোনো মান SQL-এ বসায় না।

::: details সমাধান
```python
def search(db, max_price=None, word=None):
    parts, values = ["SELECT name, price FROM items WHERE true"], []
    if max_price is not None:
        parts.append("AND price <= %s")
        values.append(max_price)
    if word:
        parts.append("AND name ILIKE '%%' || %s || '%%'")
        values.append(word)
    return db.execute(" ".join([*parts, "ORDER BY name LIMIT 20"]), values).fetchall()

with psycopg.connect(URL) as db:
    print(search(db, max_price=25))
    print(search(db, max_price=70, word="juice"))
    print(search(db, word="'; DROP TABLE items; --"))
```

```text [আউটপুট]
[('bun', 15), ('lemon tea', 25), ('milk tea', 20), ('samosa', 10)]
[('mango juice', 70)]
[]
```

SQL-এর টুকরোগুলো **আমাদের** লেখা, মানগুলো আলাদা তালিকায়। (Query-তে parameter থাকলে সাধারণ `%` লিখতে `%%`।)
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ছাপানো ফর্মের গল্পটি injection-এর সঙ্গে মেলান।
- Column-এর নাম user থেকে এলে কী করবেন?
- `23505` আর `23514` মানে কী?
