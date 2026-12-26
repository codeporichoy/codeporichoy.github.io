# ১৭. Transaction, ACID ও Isolation

> **এই অধ্যায় শেষে পারবেন:** চারটি বিখ্যাত concurrency সমস্যা চিনতে, আর isolation level বা lock দিয়ে ঠিক ততটুকুই আটকাতে যতটুকু দরকার।
>
> **আগে জানা দরকার:** [Database বাছা](./choosing-database)

## গল্প দিয়ে শুরু

শেষ সিঙ্গারা একটি। মিতু app-এ দেখল "১টি আছে", ভোলা কাকাও দেখলেন "১টি আছে"। দুজনেই চাপলেন। দুজনেই পেলেন "অর্ডার সফল"। রান্নাঘরে করিম একটি সিঙ্গারা হাতে দাঁড়িয়ে।

দুটি code-ই ঠিক ছিল। ভুলটা ছিল **একসাথে** চলায়।

## সহজ করে ভাবুন: ACID, দোকানের ভাষায়

| অক্ষর | মানে | দোকানে |
| --- | --- | --- |
| **A**tomicity | সবটা, নয় কিছুই না | টাকা নিলে চা দেবেনই, নাহলে টাকা ফেরত |
| **C**onsistency | নিয়ম কখনো ভাঙে না | বাকি ঋণাত্মক হয় না |
| **I**solation | একজনের আধা কাজ অন্যজন দেখে না | হিসাবের মাঝে কেউ খাতা টানে না |
| **D**urability | "হয়েছে" বললে হয়েছে | কলমে লেখা, বিদ্যুৎ গেলেও থাকে |

A, C, D আপনি প্রায় বিনা চেষ্টায় পান। **I-তেই** যত কাণ্ড, কারণ পুরো isolation দামি, আর তাই ডিফল্টে পুরোটা থাকে না।

## কোডে দেখি

### ১. Atomicity: মাঝপথে ভাঙলে

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE account (name TEXT PRIMARY KEY, balance INTEGER CHECK (balance >= 0));
INSERT INTO account VALUES ('mitu', 100), ('rina', 0);
""")

def transfer(amount):
    with db:
        db.execute("UPDATE account SET balance = balance + ? WHERE name = 'rina'", (amount,))
        db.execute("UPDATE account SET balance = balance - ? WHERE name = 'mitu'", (amount,))

for amount in (60, 60):
    try:
        transfer(amount)
        print("sent", amount, db.execute("SELECT * FROM account").fetchall())
    except sqlite3.IntegrityError:
        print("refused", amount, db.execute("SELECT * FROM account").fetchall())
```

```text [আউটপুট]
sent 60 [('mitu', 40), ('rina', 60)]
refused 60 [('mitu', 40), ('rina', 60)]
```

দ্বিতীয়বার রিনার খাতায় ৬০ যোগ হয়ে **গিয়েছিল**, তারপর মিতুর টাকা কম পড়ায় দুটোই ফিরে গেছে।

### ২. Lost update

```python
class Store:
    def __init__(self, stock):
        self.stock = stock

store = Store(10)
karim_sees = store.stock
rina_sees = store.stock
store.stock = karim_sees - 1
store.stock = rina_sees - 1
print("sold 2, stock says:", store.stock)
```

```text [আউটপুট]
sold 2, stock says: 9
```

পড়ো → হিসাব করো → লেখো। মাঝে অন্যজন ঢুকলে তার কাজ মুছে যায়। তিনটি ওষুধ:

```python
def atomic(db, item):
    """1. let the database do the maths"""
    return db.execute("UPDATE items SET stock = stock - 1 WHERE name = ? AND stock > 0", (item,)).rowcount == 1

def optimistic(db, item, seen_version):
    """2. write only if nobody changed it since I looked"""
    return db.execute("UPDATE items SET stock = stock - 1, version = version + 1 "
                      "WHERE name = ? AND version = ? AND stock > 0", (item, seen_version)).rowcount == 1

db.executescript("CREATE TABLE items (name TEXT, stock INT, version INT); INSERT INTO items VALUES ('samosa', 1, 7), ('tea', 5, 1);")
print("atomic    : mitu", atomic(db, "samosa"), "| bhola", atomic(db, "samosa"))
print("optimistic: mitu", optimistic(db, "tea", 1), "| bhola", optimistic(db, "tea", 1))
```

```text [আউটপুট]
atomic    : mitu True | bhola False
optimistic: mitu True | bhola False
```

তৃতীয়টি **pessimistic**: `SELECT ... FOR UPDATE`, খাতাটি হাতে তুলে নেওয়া, শেষ না করা পর্যন্ত অন্যরা দাঁড়িয়ে।

| ওষুধ | কখন |
| --- | --- |
| Atomic update | হিসাব এক লাইনে হলে, সবার আগে এটি |
| Optimistic (version) | সংঘাত কম, বা মাঝে মানুষ ভাবছে (form খোলা) |
| Pessimistic (lock) | সংঘাত বেশি, কাজ ছোট |

### ৩. চারটি সমস্যা, চারটি level

| সমস্যা | কী ঘটে |
| --- | --- |
| Dirty read | অন্যের **এখনো পাকা না হওয়া** লেখা দেখে ফেলা |
| Non-repeatable read | একই সারি দুবার পড়ে দুই রকম |
| Phantom | একই প্রশ্নে দ্বিতীয়বার নতুন সারি হাজির |
| Write skew | দুজন আলাদা সারি বদলান, দুটি মিলে নিয়ম ভাঙে |

| Level | Dirty | Non-repeatable | Phantom | Write skew |
| --- | --- | --- | --- | --- |
| Read uncommitted | ঘটে | ঘটে | ঘটে | ঘটে |
| **Read committed** (PostgreSQL ডিফল্ট) | না | ঘটে | ঘটে | ঘটে |
| Repeatable read | না | না | SQL মানে ঘটতে পারে* | ঘটে |
| Serializable | না | না | না | না |

*PostgreSQL-এর repeatable read-এ phantom-ও ঘটে না, কারণ সে শুরুর মুহূর্তের একটি ছবি (snapshot) দেখে।

### ৪. MVCC: পড়া কেন লেখাকে আটকায় না

```python
class MVCC:
    def __init__(self):
        self.versions, self.clock = {}, 0
    def write(self, key, value):
        self.clock += 1
        self.versions.setdefault(key, []).append((self.clock, value))
    def read(self, key, snapshot):
        return [v for t, v in self.versions[key] if t <= snapshot][-1]

m = MVCC()
m.write("tea", 10)
report_started = m.clock
m.write("tea", 12)
print("report still sees:", m.read("tea", report_started))
print("new readers see  :", m.read("tea", m.clock))
```

```text [আউটপুট]
report still sees: 10
new readers see  : 12
```

পুরোনো version রেখে দেওয়া হয়, তাই লম্বা রিপোর্ট নিজের মুহূর্তের ছবি দেখে, আর লেখা চলতেই থাকে। পুরোনোগুলো পরে ঝাড়ু দিতে হয় (PostgreSQL-এর VACUUM)। ঘণ্টা ধরে খোলা transaction তাই ক্ষতিকর: ঝাড়ু দেওয়া আটকে থাকে।

### ৫. Write skew: সবচেয়ে চালাক সমস্যা

নিয়ম: রাতে অন্তত একজন থাকতেই হবে। করিম আর রিনা দুজনেই একসাথে ছুটি চাইলেন:

```python
def try_leave(on_duty_seen, person, db_state):
    if sum(on_duty_seen.values()) >= 2:
        db_state[person] = False

duty = {"karim": True, "rina": True}
snapshot_a, snapshot_b = dict(duty), dict(duty)
try_leave(snapshot_a, "karim", duty)
try_leave(snapshot_b, "rina", duty)
print(duty, "-> on duty:", sum(duty.values()))
```

```text [আউটপুট]
{'karim': False, 'rina': False} -> on duty: 0
```

দুজনেই দেখলেন "দুজন আছি, একজন গেলে চলে"। দুজন **আলাদা সারি** বদলেছেন, তাই version মিলিয়েও ধরা পড়ে না। ওষুধ: `SERIALIZABLE` (database বুঝে একজনকে ফিরিয়ে দেয়, আপনি আবার চেষ্টা করেন), বা দুটি সারিই `FOR UPDATE` দিয়ে ধরা।

## বলুন তো, কোন সমস্যা?

(ক) সিনেমার একই seat দুজনকে। (খ) রিপোর্টের প্রথম পাতায় মোট ১০০, শেষ পাতায় ১০৩। (গ) দুজন একই wiki পাতা edit করলেন, প্রথমজনের লেখা নেই। (ঘ) Cancel হওয়া payment-এর টাকা balance-এ দেখা গিয়েছিল।

::: details উত্তর দেখুন
ক: **lost update** ধরনের (বা phantom, seat আলাদা সারি হলে)। সবচেয়ে সহজ ওষুধ `UNIQUE (show_id, seat)`। খ: **non-repeatable read / phantom**, snapshot-এ (repeatable read) চালান। গ: **lost update**, optimistic version। ঘ: **dirty read**।
:::

## সাধারণ ভুল

**১. Transaction-এর ভেতরে API ডাকা বা email পাঠানো।** Lock ধরে ৩ সেকেন্ড অপেক্ষা, আর rollback হলেও email ফেরে না। বাইরে করুন ([অধ্যায় ৩২](./distributed-transactions)-এর outbox)।

**২. দুই জায়গায় উল্টো ক্রমে lock।** Deadlock। সব সময় একই ক্রমে ধরুন, যেমন ছোট id আগে।

**৩. Serializable দিয়ে retry না লেখা।** সে মাঝে মাঝে "আবার চেষ্টা করুন" ফেরত দেয়। সেটি error নয়, চুক্তির অংশ।

## পাঁচ লাইনে সারাংশ

1. ACID: সবটা-নয়-কিছুই-না, নিয়ম, আলাদা, স্থায়ী।
2. পড়ো-ভাবো-লেখো মানেই lost update-এর ঝুঁকি।
3. আগে atomic update, তারপর version, তারপর lock।
4. MVCC-তে পাঠক লেখককে আটকায় না।
5. Write skew আটকায় শুধু serializable বা সবগুলো সারির lock।

## নিজেকে যাচাই করুন

**১. Unique constraint কেন এত প্রিয়?**

::: details উত্তর
Code-এর সব ফাঁক পেরিয়ে দুজন একসাথে এলেও database একজনকেই নেবে।
:::

**২. NoSQL-এ transaction নেই?**

::: details উত্তর
অনেকে এক document বা এক partition-এর ভেতরে দেয়, কেউ কেউ বেশি। সীমাটি পড়ে নিন।
:::

**৩. Durability কি disk নষ্ট হলেও?**

::: details উত্তর
এক machine-এ না। সেজন্য [replication](./replication) আর backup।
:::

## হাতে-কলমে

`optimistic`-কে ব্যবহার করে `buy(item)` লিখুন, যেটি version না মিললে নিজে আবার পড়ে তিনবার পর্যন্ত চেষ্টা করে।

::: details সমাধান
```python
def buy(item, interfere=lambda: None):
    for attempt in range(1, 4):
        stock, version = db.execute("SELECT stock, version FROM items WHERE name = ?", (item,)).fetchone()
        if stock == 0:
            return "sold out"
        interfere()
        if optimistic(db, item, version):
            return f"bought on try {attempt}"
    return "too busy, try later"

others = iter([True])
def someone_else():
    if next(others, False):
        db.execute("UPDATE items SET stock = stock - 1, version = version + 1 WHERE name = 'tea'")

print(buy("tea", someone_else))
print(db.execute("SELECT stock FROM items WHERE name = 'tea'").fetchone()[0], "left")
```

```text [আউটপুট]
bought on try 2
2 left
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ACID-এর কোন অক্ষরে সবচেয়ে বেশি কাণ্ড, কেন?
- Lost update-এর তিন ওষুধ, কোনটি কখন?
- Write skew একটি গল্পে বলুন।
