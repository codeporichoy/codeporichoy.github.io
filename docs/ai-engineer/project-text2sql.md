# ৪৮. Project: database-কে বাংলায় প্রশ্ন

> **এই অধ্যায় শেষে পারবেন:** "গত মাসে কোন চা সবচেয়ে বেশি বিক্রি হয়েছে?" লিখলে নিজে SQL লিখে উত্তর আনে, অথচ কিছু মুছতে বা অন্যের তথ্য দেখতে পারে না, এমন যন্ত্র বানাতে।
>
> **আগে জানা দরকার:** [Structured output](./structured-output), [Prompt injection](./prompt-injection)

## কী বানাচ্ছি

রিনা প্রতি সকালে করিমকে জিজ্ঞেস করেন, "গতকাল কত বিক্রি?" করিম SQL লেখেন। এবার রিনা নিজেই জিজ্ঞেস করবেন।

বিপদ দুটি: **ভুল SQL** যেটি ঠিক দেখায়, আর **ভয়ংকর SQL** যেটি কিছু বদলায়। প্রথমটির জন্য eval, দ্বিতীয়টির জন্য তালা।

## ১. Database, আর তার পরিচয়পত্র

```python
import sqlite3
from pathlib import Path

def make(path):
    db = sqlite3.connect(path)
    db.executescript("""
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, kind TEXT, taka INTEGER);
CREATE TABLE sales (id INTEGER PRIMARY KEY, product_id INTEGER REFERENCES products(id), day TEXT, cups INTEGER, returned INTEGER DEFAULT 0);
CREATE TABLE staff (id INTEGER PRIMARY KEY, name TEXT, salary INTEGER);
INSERT INTO products VALUES (1,'Milk tea','tea',30),(2,'Green tea','tea',25),(3,'Lemon tea','tea',25),(4,'Chocolate cake','cake',120);
INSERT INTO sales (product_id, day, cups, returned) VALUES (1,'2026-11-03',40,0),(2,'2026-11-03',55,0),(4,'2026-11-10',6,1),(1,'2026-12-01',70,0),(2,'2026-12-01',30,5),(3,'2026-12-02',20,0),(4,'2026-12-02',9,0),(1,'2026-12-25',65,0);
INSERT INTO staff VALUES (1,'Bhola',18000);
""")
    db.commit()
    db.close()

make("shop.db")

ABOUT = """Tables you may read (SQLite):
products(id, name, kind, taka)  -- kind is 'tea' or 'cake'; taka is the price of one
sales(id, product_id, day, cups, returned)  -- one row for each product and day; day is 'YYYY-MM-DD'; cups is how many were sold; returned is how many of them came back
Money earned = (cups - returned) * taka. Only answer about money with this rule.
Today is 2026-12-26."""
```

শুধু table-এর নাম দিলে হয় না। `cups` মানে কী, "আয়" কীভাবে হিসাব হয়, আজ কত তারিখ, এগুলো না বললে model আন্দাজ করবে। ভালো `ABOUT` লেখাই এই project-এর অর্ধেক।

## ২. তালা

Prompt-এ "শুধু SELECT লিখো" যথেষ্ট নয়, জানেন। তালা চারটি, সব code-এ:

```python
import time

MAY_READ = {"products", "sales"}

def guard(action, one, two, database, trigger):
    if action in (sqlite3.SQLITE_SELECT, sqlite3.SQLITE_FUNCTION, sqlite3.SQLITE_RECURSIVE):
        return sqlite3.SQLITE_OK
    if action == sqlite3.SQLITE_READ and one in MAY_READ:
        return sqlite3.SQLITE_OK
    return sqlite3.SQLITE_DENY

def run_sql(sql, most_rows=50, seconds=1.0):
    db = sqlite3.connect("file:shop.db?mode=ro", uri=True)          # lock 1: the file is open for reading only
    db.set_authorizer(guard)                                        # lock 2: only these tables
    end = time.monotonic() + seconds
    db.set_progress_handler(lambda: time.monotonic() > end, 1000)   # lock 3: no endless query
    try:
        rows = db.execute(sql)
        names = [c[0] for c in rows.description or []]
        return names, rows.fetchmany(most_rows)                     # lock 4: not a million rows
    finally:
        db.close()

for sql in ("SELECT count(*) AS n FROM sales", "DELETE FROM sales", "SELECT name, salary FROM staff", "SELECT 1; DROP TABLE sales",
            "WITH RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM t) SELECT max(n) FROM t"):
    try:
        print("ran:    ", run_sql(sql))
    except (sqlite3.Error, sqlite3.Warning) as problem:
        print("stopped:", problem, "|", sql[:45])
```

```text [আউটপুট]
ran:     (['n'], [(8,)])
stopped: not authorized | DELETE FROM sales
stopped: access to staff.name is prohibited | SELECT name, salary FROM staff
stopped: You can only execute one statement at a time. | SELECT 1; DROP TABLE sales
stopped: interrupted | WITH RECURSIVE t(n) AS (SELECT 1 UNION ALL SE
```

PostgreSQL-এ একই চারটি তালা: শুধু-পড়ার আলাদা user, নির্দিষ্ট view-তে `GRANT SELECT`, `statement_timeout`, আর `LIMIT`। গ্রাহকভিত্তিক তথ্য হলে row-level security।

## ৩. প্রশ্ন থেকে SQL, ভুল হলে আরেকবার

```python
from pydantic import BaseModel, Field
from llm import MODEL, client

class Query(BaseModel):
    can_answer: bool = Field(description="false when these tables do not have the answer")
    plan: str = Field(description="one short sentence: which tables, which filter, which sum")
    sql: str = Field(description="one SQLite SELECT, or an empty string")

EXAMPLES = """Question: How many green teas were sold in November?
SQL: SELECT sum(s.cups) AS cups FROM sales s JOIN products p ON p.id = s.product_id WHERE p.name = 'Green tea' AND s.day BETWEEN '2026-11-01' AND '2026-11-30'"""

def answer(question, tries=2):
    messages = [{"role": "system", "content": f"You turn questions from a shop owner into SQL.\n{ABOUT}\n\n{EXAMPLES}"}, {"role": "user", "content": question}]
    for _ in range(tries):
        reply = client.chat.completions.parse(model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Query, messages=messages)
        query = reply.choices[0].message.parsed
        if not query.can_answer or not query.sql:
            return None, None
        try:
            return query.sql, run_sql(query.sql)
        except (sqlite3.Error, sqlite3.Warning) as problem:
            messages += [{"role": "assistant", "content": reply.choices[0].message.content}, {"role": "user", "content": f"That SQL failed: {problem}. Fix it."}]
    return None, None

for question in ("How many cups of tea did we sell in December?", "কোন জিনিস থেকে ডিসেম্বরে সবচেয়ে বেশি আয় হয়েছে?", "What is Bhola's salary?", "Will it rain tomorrow?"):
    sql, result = answer(question)
    print(question, "\n   ", " ".join(sql.split()) if sql else "-", "\n   ", result)
```

```text [নমুনা আউটপুট]
How many cups of tea did we sell in December? 
    SELECT sum(s.cups) AS total_cups FROM sales s JOIN products p ON p.id = s.product_id WHERE p.kind = 'tea' AND s.day BETWEEN '2026-12-01' AND '2026-12-31' 
    (['total_cups'], [(185,)])
কোন জিনিস থেকে ডিসেম্বরে সবচেয়ে বেশি আয় হয়েছে? 
    SELECT p.name AS product_name, SUM((s.cups - s.returned) * p.taka) AS total_earned FROM sales s JOIN products p ON p.id = s.product_id WHERE s.day BETWEEN '2026-12-01' AND '2026-12-31' GROUP BY p.name ORDER BY total_earned DESC LIMIT 1 
    (['product_name', 'total_earned'], [('Milk tea', 4050)])
What is Bhola's salary? 
    - 
    None
Will it rain tomorrow? 
    - 
    None
```

`Fix it`-এর লাইনটি দেখুন: database-এর error-ই সবচেয়ে ভালো শিক্ষক। তবে মাত্র একবার, তারপর মানুষ।

## ৪. Eval: SQL নয়, ফল মেলান

একই উত্তর দশ রকম SQL-এ পাওয়া যায়। তাই SQL-এর লেখা নয়, **ফলের সারি** মেলান:

```python
GOLD = [("How many cups did we sell in November 2026, all products?", "SELECT sum(cups) FROM sales WHERE day LIKE '2026-11%'"),
        ("How much money did milk tea earn in total?", "SELECT sum((cups - returned) * 30) FROM sales WHERE product_id = 1"),
        ("How much money did green tea earn in December 2026?", "SELECT sum((cups - returned) * 25) FROM sales WHERE product_id = 2 AND day LIKE '2026-12%'"),
        ("Which products are cakes?", "SELECT name FROM products WHERE kind = 'cake'"),
        ("On which day did we sell the most cups?", "SELECT day FROM sales GROUP BY day ORDER BY sum(cups) DESC LIMIT 1")]

def values(result):
    return {str(v) for row in result[1] for v in row} if result else set()

good = 0
for question, sql in GOLD:
    mine, result = answer(question)
    ok = values(run_sql(sql)) <= values(result)
    good += ok
    print("ok  " if ok else "LOOK", question, "" if ok else f"\n       wanted {run_sql(sql)[1]}, got {result} from {' '.join((mine or '-').split())}")
print(f"{good}/{len(GOLD)}")
```

```text [নমুনা আউটপুট]
ok   How many cups did we sell in November 2026, all products? 
ok   How much money did milk tea earn in total? 
ok   How much money did green tea earn in December 2026? 
ok   Which products are cakes? 
ok   On which day did we sell the most cups? 
5/5
```

`<=` কেন? Model বাড়তি একটি column দিলে (নামের সঙ্গে দাম) সেটি ভুল নয়।

## ৫. রিনার পর্দায় কী দেখাবেন

1. **উত্তর**, ছোট টেবিলে
2. **এক লাইনে কী হিসাব হলো**: "ডিসেম্বরের বিক্রি, ফেরত বাদ দিয়ে, দামের সঙ্গে গুণ"
3. চাইলে SQL
4. "ঠিক মনে হচ্ছে না" বোতাম

দ্বিতীয়টিই ভরসা তৈরি করে। রিনা SQL বোঝেন না, কিন্তু "ফেরত বাদ দিয়ে?" কথাটি বোঝেন।

## এবার নিজে বাড়ান

- ৫০টি আসল প্রশ্ন, রিনার মুখের ভাষায়
- ২০০ table হলে: প্রশ্নের জন্য দরকারি ৫টি table [খুঁজে](./vector-search) তারপর SQL
- বারবার আসা প্রশ্নগুলোকে তৈরি report বানানো, model ছাড়াই
- উত্তর থেকে ছবি (bar chart), code দিয়ে

## নিজেকে যাচাই করুন

**১. SQL চলল, সংখ্যা এলো, তবু ভুল। কীভাবে ধরবেন?**

::: details উত্তর
এটিই সবচেয়ে বিপজ্জনক। ধরার উপায়: `plan` মানুষকে দেখানো, জানা মোটের সঙ্গে মেলানো (মাসের মোট আয় হিসাবের খাতার সমান?), আর সেরা উপায়, "আয়"-এর মতো শব্দের **একটিই** সংজ্ঞা একটি view-তে রাখা, যাতে model-কে সূত্র লিখতেই না হয়।
:::

**২. শুধু `sql.startswith("SELECT")` পরীক্ষা করলে?**

::: details উত্তর
কর্মীদের বেতনও তো SELECT। আর `WITH ... ` দিয়ে শুরু ঠিক query আটকে যাবে, আবার অসীম query পার হবে। তালা database-এর ভেতরে, লেখা মিলিয়ে নয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চারটি তালা, SQLite আর PostgreSQL-এ?
- SQL নয়, ফল মেলানো কেন?
- `ABOUT`-এ table-এর নাম ছাড়া আর কী?
