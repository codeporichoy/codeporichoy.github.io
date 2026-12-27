# ৪১. ORM ও N+1 সমস্যা

> **এই অধ্যায় শেষে পারবেন:** SQLAlchemy দিয়ে টেবিলকে class হিসেবে ব্যবহার করতে, পেছনে কোন SQL চলছে দেখতে, আর N+1 ধরে সারাতে।
>
> **আগে জানা দরকার:** [Join](./joins), [Python থেকে](./from-app)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

করিম বাজারে যাবেন, ফর্দে ১০টি জিনিস। তিনি গেলেন, চাল কিনে **ফিরলেন**। আবার গেলেন, ডাল কিনে ফিরলেন। আবার, লবণ। দশবার।

"একবারে সব আনলে না কেন?" করিম: "আমি তো প্রতিবার শুধু পরেরটার কথা ভেবেছি।"

## সহজ করে ভাবুন

**ORM** (object relational mapper) সারিকে object বানায়। `order.guest.name` লিখলেই নাম। সুন্দর, কিন্তু ওই ছোট্ট `.guest`-এর পেছনে **একটি query** থাকতে পারে। Loop-এর ভেতরে লিখলে দশ অর্ডারে দশটি: ১টি তালিকার জন্য + N-টি প্রত্যেকের জন্য = **N+1**।

## কোডে দেখি

```bash
pip install sqlalchemy "psycopg[binary]"
```

### ১. টেবিল থেকে class

```python
from sqlalchemy import ForeignKey, create_engine, event, func, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, joinedload, mapped_column, relationship, selectinload

class Base(DeclarativeBase):
    pass

class Guest(Base):
    __tablename__ = "guests"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    orders: Mapped[list["Order"]] = relationship(back_populates="guest")

class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    guest_id: Mapped[int | None] = mapped_column(ForeignKey("guests.id"))
    guest: Mapped[Guest | None] = relationship(back_populates="orders")

engine = create_engine("postgresql+psycopg://postgres:secret@localhost/play")

sent = []
@event.listens_for(engine, "before_cursor_execute")
def remember(connection, cursor, statement, *rest):
    sent.append(" ".join(statement.split()))

with Session(engine) as session:
    karim = session.scalars(select(Guest).where(Guest.name == "Karim")).one()
    print(karim.name, len(karim.orders))
print(*sent, sep="\n")
```

```text [আউটপুট]
Karim 2
SELECT guests.id, guests.name FROM guests WHERE guests.name = %(name_1)s::VARCHAR
SELECT orders.id, orders.guest_id FROM orders WHERE %(param_1)s::INTEGER = orders.guest_id
```

`sent` তালিকাটি এই অধ্যায়ের আসল নায়ক: ORM **কী পাঠাল**, সেটি দেখা। (SQLAlchemy-তে `echo=True` দিলেও ছাপে।)

### ২. N+1

```python
def count_queries(work):
    sent.clear()
    with Session(engine) as session:
        answer = work(session)
    return len(sent), answer

def slow(session):
    orders = session.scalars(select(Order).order_by(Order.id)).all()
    return [order.guest.name if order.guest else "-" for order in orders]

print(count_queries(slow))
```

```text [আউটপুট]
(6, ['Mitu', 'Bhola', '-', 'Mitu', 'Karim', 'Tuhin', 'Mitu', 'Bhola', 'Nadia', 'Karim'])
```

(একই অতিথি দুবার এলে session মনে রাখে, তাই সংখ্যাটি অর্ডারের সমান নয়।) এখানে ক্ষতি নেই। কিন্তু ১০০ সারির পাতায় ১০০টি query, প্রতিটি ১ ms দূরে, আর কোনো একটি query-ও "ধীর" নয়, তাই slow log-এ আসে না।

### ৩. দুই ওষুধ

```python
def with_join(session):
    orders = session.scalars(select(Order).options(joinedload(Order.guest)).order_by(Order.id)).all()
    return [order.guest.name if order.guest else "-" for order in orders]

def with_in(session):
    guests = session.scalars(select(Guest).options(selectinload(Guest.orders)).order_by(Guest.id)).all()
    return {guest.name: len(guest.orders) for guest in guests}

print(count_queries(with_join))
print(sent[0], "\n")
print(count_queries(with_in))
print(sent[1])
```

```text [আউটপুট]
(1, ['Mitu', 'Bhola', '-', 'Mitu', 'Karim', 'Tuhin', 'Mitu', 'Bhola', 'Nadia', 'Karim'])
SELECT orders.id, orders.guest_id, guests_1.id AS id_1, guests_1.name FROM orders LEFT OUTER JOIN guests AS guests_1 ON guests_1.id = orders.guest_id ORDER BY orders.id

(2, {'Mitu': 3, 'Bhola': 2, 'Karim': 2, 'Tuhin': 1, 'Nadia': 1, 'Salma': 0})
SELECT orders.guest_id, orders.id FROM orders WHERE orders.guest_id IN (%(primary_keys_1)s::INTEGER, %(primary_keys_2)s::INTEGER, %(primary_keys_3)s::INTEGER, %(primary_keys_4)s::INTEGER, %(primary_keys_5)s::INTEGER, %(primary_keys_6)s::INTEGER)
```

| | কী করে | কখন |
| --- | --- | --- |
| `joinedload` | এক query, `LEFT JOIN` | প্রতিটির **একটি** করে (অর্ডারের অতিথি) |
| `selectinload` | দুই query, দ্বিতীয়টিতে সব id একসাথে | প্রতিটির **অনেক** (অতিথির অর্ডারগুলো) |

উল্টোটা করলে, মানে "অনেক"-এ join করলে, বাবা-সারি বারবার আসে ([অধ্যায় ১০](./outer-joins))।

### ৪. হিসাব database-এ

```python
def python_counts(session):
    return {guest.name: len(guest.orders) for guest in session.scalars(select(Guest))}

def database_counts(session):
    query = select(Guest.name, func.count(Order.id)).outerjoin(Order).group_by(Guest.id)
    return dict(session.execute(query).all())

one, two = count_queries(python_counts), count_queries(database_counts)
print(one[0], two[0], one[1] == two[1])
```

```text [আউটপুট]
7 1 True
```

গোনার জন্য সব সারি Python-এ আনা মানে বাজার থেকে পুরো দোকান তুলে এনে চাল মাপা।

## ORM, না SQL?

দুটিই। সাধারণ কাজে (একটি আনা, রাখা, বদলানো) ORM সময় বাঁচায়, injection ঠেকায়। রিপোর্ট, window function, বড় `UPDATE`-এ সোজা SQL (`session.execute(text("..."), {...})`)। যিনি SQL জানেন, তিনিই ORM ভালো চালান।

## বলুন তো, কয়টি query?

```python
for guest in session.scalars(select(Guest).options(selectinload(Guest.orders))):
    for order in guest.orders:
        print(order.guest.name)
```

::: details উত্তর দেখুন
**দুটি।** একটি অতিথিদের, একটি সব অর্ডারের। `order.guest` আবার আনতে হয় না, session সেই অতিথিকে id ধরে আগেই চেনে।
:::

## সাধারণ ভুল

**১. Template বা JSON বানানোর সময় N+1।** Code-এ loop চোখে পড়ে না, serializer ভেতরে `.guest` ছোঁয়। Test-এ query-র **সংখ্যা** গুনুন (নিচের কাজ)।

**২. ভয়ে সব জায়গায় সবকিছু আগেভাগে আনা।** তালিকার পাতায় শুধু নাম লাগে, অথচ ৫টি টেবিল join। যা দেখাবেন, তা-ই আনুন।

**৩. একটি একটি করে বদলানো।** `for item in items: item.price += 5`-এ অনেক `UPDATE`। এক কথায়: `update(Item).values(price=Item.price + 5)`।

## পাঁচ লাইনে সারাংশ

1. ORM সারিকে object বানায়, SQL লুকায়।
2. Loop-এর ভেতরে `.সম্পর্ক` মানে N+1-এর গন্ধ।
3. একটি করে: `joinedload`, অনেক করে: `selectinload`।
4. হিসাব database-এ।
5. পাঠানো SQL দেখুন, গুনুন।

## নিজেকে যাচাই করুন

**১. Django, Prisma, TypeORM-এ একই সমস্যা?**

::: details উত্তর
হ্যাঁ, নাম আলাদা। Django: `select_related` (join), `prefetch_related` (`IN`)। Prisma: `include`। ধারণা একটাই, একবার শিখলে সব জায়গায়।
:::

**২. ORM ছাড়া নিজের code-এও কি N+1 হয়?**

::: details উত্তর
হয়, loop-এর ভেতরে `db.execute(...)` লিখলেই। ওষুধও এক: একটি join, বা id-গুলো জমিয়ে `WHERE id = ANY(%s)`।
:::

## হাতে-কলমে

একটি `max_queries(n)` context manager লিখুন, যা ভেতরে বেশি query হলে test ফেল করায়, আর প্রথম কয়েকটি দেখায়।

::: details সমাধান
```python
import contextlib

@contextlib.contextmanager
def max_queries(limit):
    before = len(sent)
    yield
    used = sent[before:]
    if len(used) > limit:
        raise AssertionError(f"{len(used)} queries, wanted at most {limit}. The last one: {used[-1][:70]}")

with Session(engine) as session, max_queries(1):
    with_join(session)
print("join: fine")
try:
    with Session(engine) as session, max_queries(1):
        slow(session)
except AssertionError as problem:
    print(problem)
```

```text [আউটপুট]
join: fine
6 queries, wanted at most 1. The last one: SELECT guests.id, guests.name FROM guests WHERE guests.id = %(pk_1)s::
```

প্রতিটি গুরুত্বপূর্ণ পাতার test-এ একটি করে দিন। ছয় মাস পরে কেউ একটি `.guest` যোগ করলে সঙ্গে সঙ্গে ধরা পড়বে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- করিমের বাজারের গল্পে "+1" কোনটি?
- `joinedload` আর `selectinload` কোনটি কখন?
- Slow log কেন N+1 ধরে না?
