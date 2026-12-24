# ৪০. Database (SQLite ও SQLAlchemy)

> **এই অধ্যায় শেষে পারবেন:** Python থেকে ডেটাবেসে তথ্য রাখতে, খুঁজতে, আর টাকার হিসাবের মতো কাজ অর্ধেক হয়ে থেকে যাওয়া ঠেকাতে।
>
> **আগে জানা দরকার:** [ফাইল](./file-handling), [Context Manager](./context-managers)

## গল্প দিয়ে শুরু

`expenses.json`-এ ৫ লাখ খরচ জমেছে। একটি যোগ করতে পুরো ফাইল পড়তে ও লিখতে হয়। দুজন একসাথে লিখলে একজনের হিসাব হারায়। "মার্চ মাসের খাবার খরচ" বের করতে সব ঘাঁটতে হয়। ফাইলের দিন শেষ।

## সহজ করে ভাবুন: লাইব্রেরিয়ান

JSON ফাইল হলো বইয়ের স্তূপ, নিজে খুঁজুন। ডেটাবেস হলো লাইব্রেরিয়ান: আপনি বলেন **কী চান** (SQL), কোথায় কীভাবে খুঁজবে সে জানে। একসাথে দশজন এলেও সামলায়।

## কোডে দেখি

SQLite Python-এর সাথেই আসে। পুরো ডেটাবেস একটি ফাইল, সার্ভার লাগে না।

### ১. টেবিল, রাখা, খোঁজা

```python
import sqlite3

db = sqlite3.connect(":memory:")   # বাস্তবে "shop.db"
db.row_factory = sqlite3.Row

db.execute("""
    CREATE TABLE accounts (
        id INTEGER PRIMARY KEY,
        owner TEXT NOT NULL UNIQUE,
        balance INTEGER NOT NULL CHECK (balance >= 0)
    )
""")

with db:
    db.executemany(
        "INSERT INTO accounts (owner, balance) VALUES (?, ?)",
        [("রিনা", 500), ("করিম", 80), ("মিতা", 300)],
    )

rows = db.execute(
    "SELECT owner, balance FROM accounts WHERE balance > ? ORDER BY balance DESC", (100,)
)
for row in rows:
    print(row["owner"], row["balance"])
```

```text [আউটপুট]
রিনা 500
মিতা 300
```

- `?`-তে মান বসান, **কখনো f-string নয়** ([কেন](./security))।
- `CHECK`, `NOT NULL`, `UNIQUE`: নিয়মগুলো ডেটাবেস নিজেই পাহারা দেয়।
- `Row` দিলে `row["owner"]` লেখা যায়।

### ২. Transaction: হয় পুরোটা, নয় কিছুই না

টাকা পাঠানো মানে দুটি কাজ: একজনের কমা, আরেকজনের বাড়া। মাঝখানে গোলমাল হলে?

```python
def transfer(db, sender, receiver, amount):
    with db:
        db.execute("UPDATE accounts SET balance = balance + ? WHERE owner = ?", (amount, receiver))
        db.execute("UPDATE accounts SET balance = balance - ? WHERE owner = ?", (amount, sender))

def balances(db):
    return {row["owner"]: row["balance"] for row in db.execute("SELECT * FROM accounts")}

transfer(db, "রিনা", "করিম", 100)
print(balances(db))

try:
    transfer(db, "করিম", "রিনা", 9999)
except sqlite3.IntegrityError:
    print("ব্যর্থ, সব আগের মতো:", balances(db))
```

```text [আউটপুট]
{'রিনা': 400, 'করিম': 180, 'মিতা': 300}
ব্যর্থ, সব আগের মতো: {'রিনা': 400, 'করিম': 180, 'মিতা': 300}
```

দ্বিতীয়বারে রিনার টাকা **আগে বেড়েছিল**, তারপর করিমেরটি ঋণাত্মক হতে গিয়ে আটকায়। `with db:` পুরোটাই ফিরিয়ে নিয়েছে (**rollback**)। সফল হলে নিজেই `commit` করে। সাবধান: `with db:` সংযোগ বন্ধ করে না, শেষে `db.close()` দিন।

### ৩. দুই টেবিল জোড়া

```python
db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, account_id INTEGER REFERENCES accounts(id), item TEXT)")
with db:
    db.executemany("INSERT INTO orders (account_id, item) VALUES (?, ?)", [(1, "চা"), (1, "কেক"), (2, "চা")])

query = """
    SELECT a.owner, COUNT(o.id) AS total
    FROM accounts a LEFT JOIN orders o ON o.account_id = a.id
    GROUP BY a.id ORDER BY total DESC
"""
print([tuple(row) for row in db.execute(query)])
```

```text [আউটপুট]
[('রিনা', 2), ('করিম', 1), ('মিতা', 0)]
```

`LEFT JOIN` বলে মিতাও এসেছে, যার কোনো অর্ডার নেই। শুধু `JOIN` হলে বাদ পড়ত।

### ৪. SQLAlchemy: টেবিলকে class হিসেবে

```bash
python -m pip install sqlalchemy
```

```python
from sqlalchemy import create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column

class Base(DeclarativeBase):
    pass

class Product(Base):
    __tablename__ = "products"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    price: Mapped[int]

engine = create_engine("sqlite:///:memory:")
Base.metadata.create_all(engine)

with Session(engine) as session, session.begin():
    session.add_all([Product(name="চা", price=10), Product(name="কেক", price=50)])

with Session(engine) as session:
    cheap = session.scalars(select(Product).where(Product.price < 20)).all()
    print([p.name for p in cheap])
```

```text [আউটপুট]
['চা']
```

এর নাম **ORM**। সুবিধা: type hint, কম SQL, আর `create_engine(...)`-এর ঠিকানা বদলালে PostgreSQL-এও প্রায় একই কোড। তবু SQL শিখুন: ধীর query ঠিক করতে ওটাই লাগবে।

### ৫. কোনটি কখন?

| ডেটাবেস | মানায় |
| --- | --- |
| SQLite | নিজের টুল, মোবাইল অ্যাপ, ছোট সাইট, test |
| PostgreSQL, MySQL | অনেক ব্যবহারকারী একসাথে লেখে এমন ওয়েব অ্যাপ |
| MongoDB | গঠন বারবার বদলায় এমন document |
| Redis | cache, session, গণনা |

নিশ্চিত না হলে **PostgreSQL**। সংযোগের driver: `psycopg` (PostgreSQL), `pymongo` (MongoDB)।

## বলুন তো, সমস্যা কোথায়?

```python [চালাবেন না]
for order in session.scalars(select(Order)):
    print(order.customer.name)
```

::: details উত্তর দেখুন
১০০টি অর্ডার মানে ১টি query অর্ডারের জন্য, আর প্রতিটির গ্রাহকের জন্য আলাদা একটি করে: ১০১টি। এর নাম **N+1 সমস্যা**, ORM-এ ধীরগতির এক নম্বর কারণ। সমাধান: `select(Order).options(selectinload(Order.customer))`।
:::

## সাধারণ ভুল

**১. Commit ভোলা।** `with db:` ছাড়া লিখলে `db.commit()` দিতে হয়, নাহলে প্রোগ্রাম বন্ধ হলে তথ্য নেই।

**২. এক মানের টাপলে কমা ভোলা।** `("রিনা")` নয়, `("রিনা",)`। নাহলে প্রতিটি অক্ষরকে আলাদা মান ভাবে।

**৩. খোঁজার কলামে index না থাকা।** `CREATE INDEX idx_owner ON accounts(owner)`। বইয়ের শেষের সূচির মতো।

**৪. টাকা `REAL`-এ রাখা।** [০.১ + ০.২](./variables) মনে আছে? পয়সায় `INTEGER` রাখুন।

## পাঁচ লাইনে সারাংশ

1. কী চান বলুন SQL-এ, খোঁজা ডেটাবেসের কাজ।
2. মান সবসময় `?` দিয়ে।
3. একসাথে হওয়ার কাজ এক transaction-এ।
4. নিয়ম (`UNIQUE`, `CHECK`) ডেটাবেসেই বসান।
5. ORM সুবিধা দেয়, N+1-এ সতর্ক থাকুন।

## নিজেকে যাচাই করুন

**১. "এই ইমেইল আছে কি?" দেখে তারপর insert। দুজন একসাথে এলে?**

::: details উত্তর
দুজনেই "নেই" দেখে দুজনেই ঢোকায়। `UNIQUE` দিন আর `IntegrityError` ধরুন।
:::

**২. `DELETE FROM accounts` লিখে `WHERE` ভুলে গেলেন।**

::: details উত্তর
সব শেষ। তাই আগে একই `WHERE` দিয়ে `SELECT` চালিয়ে দেখুন, আর backup রাখুন।
:::

## হাতে-কলমে

খরচের খাতা SQLite-এ নিন: `add_expense`, `total_by_category(month)`। তারিখ রাখুন `"2026-12-25"` আকারে।

::: details সমাধান
```python
book = sqlite3.connect(":memory:")
book.execute("CREATE TABLE expenses (day TEXT NOT NULL, category TEXT NOT NULL, amount INTEGER NOT NULL)")

def add_expense(day, category, amount):
    with book:
        book.execute("INSERT INTO expenses VALUES (?, ?, ?)", (day, category, amount))

def total_by_category(month):
    return dict(book.execute(
        "SELECT category, SUM(amount) FROM expenses WHERE day LIKE ? GROUP BY category ORDER BY 2 DESC",
        (f"{month}-%",),
    ))

add_expense("2026-12-01", "খাবার", 250)
add_expense("2026-12-09", "বই", 400)
add_expense("2026-12-20", "খাবার", 200)
add_expense("2026-11-30", "খাবার", 999)
print(total_by_category("2026-12"))
```

```text [আউটপুট]
{'খাবার': 450, 'বই': 400}
```
:::

## রিভিশন

- টাকা পাঠানোর গল্পে transaction কী বাঁচাল?
- `JOIN` আর `LEFT JOIN` এর পার্থক্য?
- N+1 সমস্যা কী?
