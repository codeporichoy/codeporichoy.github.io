# ৭৪. Payment: এক টাকারও ভুল নয়

> **এই অধ্যায় শেষে পারবেন:** একটি payment service নকশা করতে: দুবার টাকা কাটা ঠেকানো, খাতা যা কখনো মোছা হয় না, আর provider-এর সঙ্গে প্রতিদিন মেলানো।
>
> **আগে জানা দরকার:** [Idempotency](./idempotency), [Transaction](./transactions), [Saga ও outbox](./distributed-transactions)

## গল্প দিয়ে শুরু

মিতু ৮০০ টাকা দিলেন। চাকা ঘুরছে। "কিছু একটা সমস্যা হয়েছে, আবার চেষ্টা করুন।" মিতু আবার চাপলেন।

তিনটি সম্ভাবনা: টাকা একবার কেটেছে, দুবার কেটেছে, বা একবারও না। সবচেয়ে ভয়ের কথা, সেই মুহূর্তে **আপনার server-ও জানে না কোনটি**। বাকি সব অধ্যায়ে "একটু ভুল চলে" বলেছি। এখানে চলে না।

## সহজ করে ভাবুন: মুদির খাতা, দুই পাতায়

পুরোনো হিসাবরক্ষকেরা প্রতিটি লেনদেন **দুই জায়গায়** লেখেন: কোথা থেকে গেল, কোথায় এল। দুটির যোগ সব সময় শূন্য। আর কেউ রাবার ব্যবহার করেন না। ভুল হলে নিচে উল্টো আরেকটি লাইন।

পাঁচশো বছরের পুরোনো এই নিয়মই (**double-entry ledger**) আজও সব ব্যাংকের হৃৎপিণ্ড।

**মাপ:** দিনে ১০ লাখ payment, মানে মাত্র ~১২/s, ভিড়ে ১০০। একটি PostgreSQL হেসে সামলায়। এখানে কঠিন **গতি নয়, নিখুঁত হওয়া**।

```mermaid
flowchart LR
  O[Order] -->|intent + key| P[Payment service]
  P --> DB[(Payments + Ledger<br/>+ Outbox)]
  P -->|একই key| X[Provider: card, bKash]
  X -.->|webhook| P
  F[Provider-এর দিনের ফাইল] --> R[মেলানো]
  DB --> R --> A[অমিল হলে মানুষ]
```

## কোডে দেখি

### ১. খাতা

```python
import sqlite3

db = sqlite3.connect(":memory:", isolation_level=None)
db.executescript("""
CREATE TABLE entries (
  id INTEGER PRIMARY KEY, move TEXT NOT NULL, account TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount != 0), UNIQUE (move, account)
);
CREATE TRIGGER no_update BEFORE UPDATE ON entries BEGIN SELECT RAISE(ABORT, 'the ledger never changes'); END;
CREATE TRIGGER no_delete BEFORE DELETE ON entries BEGIN SELECT RAISE(ABORT, 'the ledger never changes'); END;
""")

def record(move, **amounts):
    if sum(amounts.values()) != 0:
        raise ValueError(f"{move}: does not add up to zero")
    db.execute("BEGIN IMMEDIATE")
    try:
        db.executemany("INSERT INTO entries (move, account, amount) VALUES (?, ?, ?)", [(move, a, n) for a, n in amounts.items()])
        db.execute("COMMIT")
    except sqlite3.Error:
        db.execute("ROLLBACK")
        raise

def balance(account):
    return db.execute("SELECT COALESCE(SUM(amount), 0) FROM entries WHERE account = ?", (account,)).fetchone()[0]

record("pay-1", provider=-80_000, shop=78_400, fees=1_600)
record("pay-2", provider=-50_000, shop=49_000, fees=1_000)
record("refund-2", provider=50_000, shop=-50_000)
print("shop:", balance("shop") / 100, "taka | fees:", balance("fees") / 100)
print("everything adds up to:", db.execute("SELECT SUM(amount) FROM entries").fetchone()[0])

for change in ("DELETE FROM entries WHERE move = 'pay-1'", "UPDATE entries SET amount = 1"):
    try:
        db.execute(change)
    except sqlite3.IntegrityError as error:
        print("refused:", error)
```

```text [আউটপুট]
shop: 774.0 taka | fees: 26.0
everything adds up to: 0
refused: the ledger never changes
refused: the ledger never changes
```

- সব **পয়সায়, পূর্ণ সংখ্যায়**। Float কখনো নয়।
- Balance কোথাও লেখা নেই, যোগ করে পাওয়া। দ্রুত পড়তে আলাদা একটি জমানো সংখ্যা রাখলেও **সত্য থাকে খাতায়**।
- Refund মানে মোছা নয়, উল্টো লাইন। দুই বছর পরেও বলা যাবে কী হয়েছিল।
- দোকান refund-এর ক্ষতি পুরো বইল, fee ফেরত এল না। এটি ব্যবসার নিয়ম, provider ভেদে আলাদা, কিন্তু **খাতায় পরিষ্কার দেখা যাচ্ছে**।

### ২. "জানি না" একটি অবস্থা

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> SENT: provider-কে ডাকার ঠিক আগে লেখা
  SENT --> PAID
  SENT --> FAILED
  SENT --> UNKNOWN: timeout
  UNKNOWN --> PAID: জিজ্ঞেস বা webhook
  UNKNOWN --> FAILED
```

```python
class Timeout(Exception):
    pass

class Provider:
    def __init__(self, lose_answers=0):
        self.done, self.lose = {}, lose_answers
    def charge(self, key, amount):
        if key not in self.done:
            self.done[key] = amount
        if self.lose:
            self.lose -= 1
            raise Timeout
        return "PAID"
    def status(self, key):
        return "PAID" if key in self.done else "NOT_FOUND"

class Payments:
    def __init__(self, provider):
        self.provider, self.rows = provider, {}

    def pay(self, order, amount):
        key = f"order-{order}"
        row = self.rows.setdefault(key, {"amount": amount, "state": "CREATED"})
        if row["amount"] != amount:
            raise ValueError("same order, different amount")
        if row["state"] in ("PAID", "FAILED"):
            return row["state"]
        row["state"] = "SENT"
        try:
            self._settle(key, self.provider.charge(key, amount))
        except Timeout:
            row["state"] = "UNKNOWN"
        return row["state"]

    def _settle(self, key, state):
        row = self.rows[key]
        if state == "PAID" and row["state"] != "PAID":
            record(key, provider=-row["amount"], shop=row["amount"])
        row["state"] = state

    def sweep(self):
        for key, row in self.rows.items():
            if row["state"] in ("SENT", "UNKNOWN") and self.provider.status(key) == "PAID":
                self._settle(key, "PAID")

bank = Provider(lose_answers=1)
p = Payments(bank)
print("first try :", p.pay(77, 80_000))
print("mitu again:", p.pay(77, 80_000))
print("charges at the bank:", bank.done, "| ledger lines:", db.execute("SELECT COUNT(*) FROM entries WHERE move = 'order-77'").fetchone()[0])
```

```text [আউটপুট]
first try : UNKNOWN
mitu again: PAID
charges at the bank: {'order-77': 80000} | ledger lines: 2
```

ব্যাংক টাকা নিয়েছিল, উত্তরটি পথে হারিয়েছে। দ্বিতীয় চাপে **একই key** গেছে, তাই ব্যাংক আবার কাটেনি। Timeout মানে "ব্যর্থ" নয়, মানে **জানি না**।

মিতু আর না চাপলে? `sweep()` কয়েক মিনিট পরপর ঝুলে থাকা সব payment-এর খবর নেয়। Webhook-ও আসে, আর দুটোই `_settle`-এ মেলে, যেখানে দ্বিতীয়বার খাতায় লেখা হয় না।

### ৩. একসাথে দুটি খরচ

Wallet-এ ৫০০ টাকা, একই মুহূর্তে দুটি ৪০০ টাকার খরচ। দুজনেই balance পড়ে "যথেষ্ট"। খাতায় যোগ হয় বলে কোনো সারির সংঘাতও নেই! তাই account-এর একটি সারিকে দরজা বানাতে হয়:

```python
db.executescript("CREATE TABLE wallets (id TEXT PRIMARY KEY, balance INT CHECK (balance >= 0)); INSERT INTO wallets VALUES ('mitu', 50000);")

def spend(who, amount, move):
    db.execute("BEGIN IMMEDIATE")
    try:
        db.execute("UPDATE wallets SET balance = balance - ? WHERE id = ?", (amount, who))
        db.executemany("INSERT INTO entries (move, account, amount) VALUES (?, ?, ?)", [(move, who, -amount), (move, "shop", amount)])
        db.execute("COMMIT")
        return "ok"
    except sqlite3.IntegrityError:
        db.execute("ROLLBACK")
        return "refused"

print(spend("mitu", 40_000, "w1"), spend("mitu", 40_000, "w2"), spend("mitu", 5_000, "w1"))
print("left:", db.execute("SELECT balance FROM wallets").fetchone()[0])
```

```text [আউটপুট]
ok refused refused
left: 10000
```

দ্বিতীয়টি থামাল `CHECK (balance >= 0)`, তৃতীয়টি থামাল `UNIQUE (move, account)`, কারণ `w1` আগেই হয়ে গেছে। **নিয়ম database-এ থাকলে code-এর ভুলও টাকা হারায় না।**

### ৪. প্রতিদিন মেলানো

যত যত্নই নিন, একদিন অমিল হবে। Provider প্রতিদিন একটি ফাইল দেয়। দুই তালিকা মেলান:

```python
def reconcile(ours, theirs):
    report = []
    for key in sorted(ours.keys() | theirs.keys()):
        a, b = ours.get(key), theirs.get(key)
        if a != b:
            why = "they have it, we do not" if a is None else "we have it, they do not" if b is None else "different amount"
            report.append((key, a, b, why))
    return report

ours = {"order-1": 800, "order-2": 500, "order-3": 120}
theirs = {"order-1": 800, "order-3": 210, "order-4": 999}
for line in reconcile(ours, theirs):
    print(*line)
```

```text [আউটপুট]
order-2 500 None we have it, they do not
order-3 120 210 different amount
order-4 None 999 they have it, we do not
```

শূন্য লাইন মানে ভালো দিন। প্রতিটি লাইন একজন মানুষের কাছে যায়, নিজে নিজে "ঠিক করা" হয় না। **এই ধাপ না থাকলে payment system অসম্পূর্ণ**, আর বেশিরভাগ মানুষ interview-তে এটিই ভোলেন।

## Interviewer-এর পরের প্রশ্ন

- **"Card নম্বর কোথায় রাখবেন?"** রাখব না। Provider-এর দেওয়া ঘরে গ্রাহক লেখেন, আমরা পাই একটি token। তাতে PCI-এর নিয়মও অনেক কমে ([অধ্যায় ৪৬](./encryption))।
- **"Webhook ভুয়া হলে?"** [সই মেলানো](./realtime), আর বড় অঙ্কে provider-কে সরাসরি জিজ্ঞেস।
- **"PAID হলো, কিন্তু order service মরে ছিল?"** Payment আর "PAID হয়েছে" খবর এক transaction-এ ([outbox](./distributed-transactions)), খবর যাবেই।
- **"দোকানের account-এ সেকেন্ডে হাজার লেখা?"** একটি wallet সারি গরম। দোকানের balance সঙ্গে সঙ্গে না বদলে খাতা থেকে মিনিটে একবার যোগ, বা কয়েকটি ভাগে। শুধু **খরচ করার** account-এ কঠোর দরজা লাগে।
- **"দুই provider?"** একজন বন্ধ থাকলে অন্যজন, তবে **UNKNOWN থাকা payment কখনো অন্যজনের কাছে নয়**। দুজনেই কেটে ফেলতে পারে।

## বলুন তো, কোথায় ভুল?

```python [চালাবেন না]
def pay(order):
    provider.charge(order.id, order.total)
    db.execute("INSERT INTO payments ...")
    send_receipt(order)
```

দুই লাইনের মাঝে server মরলে কী হয়? কোন ক্রমে লিখবেন?

::: details উত্তর দেখুন
`charge`-এর পরে মরলে টাকা কাটা, অথচ আমাদের কোথাও **কোনো চিহ্ন নেই**, `sweep()`-ও জানে না কাকে খুঁজবে। তাই আগে `SENT` লিখে commit, তারপর provider, তারপর ফল। মরলে অন্তত জানা থাকে "এটির খবর নিতে হবে"। আর রসিদ যাক outbox হয়ে, নাহলে `INSERT`-এর পরে মরলে রসিদ হারায়।
:::

## সাধারণ ভুল

**১. Timeout-কে ব্যর্থ ধরে "আবার চেষ্টা করুন", নতুন key দিয়ে।** এভাবেই মানুষ দুবার টাকা দেন। একই অর্ডার, একই key।

**২. `UPDATE balance` আছে, খাতা নেই।** একদিন সংখ্যাটি ভুল হবে, আর কেউ বলতে পারবে না কেন।

**৩. Order-এর মোট দাম ফোন থেকে নেওয়া।** ফোন ৮০০-কে ৮ পাঠাতে পারে। দাম হিসাব করে server।

## পাঁচ লাইনে সারাংশ

1. খাতা শুধু বাড়ে, যোগফল সব সময় শূন্য।
2. Timeout মানে "জানি না", ব্যর্থ নয়।
3. এক অর্ডার, এক key, যতবারই চাপুক।
4. ডাকার আগে লিখুন যে ডাকছেন।
5. প্রতিদিন মেলান, অমিল মানুষের কাছে।

## নিজেকে যাচাই করুন

**১. কেন strong consistency?**

::: details উত্তর
"একটু পুরোনো" balance মানে টাকা না থাকলেও খরচ। CAP-এ এখানে C বেছে নিই, দরকার হলে কিছুক্ষণ "পরে চেষ্টা করুন"।
:::

**২. Report-এর জন্য খাতা থেকে সরাসরি যোগ করা কি ঠিক?**

::: details উত্তর
Replica বা warehouse থেকে। টাকার পথে ভারী query নয়।
:::

**৩. টাকা আর ডলার এক খাতায়?**

::: details উত্তর
প্রতিটি লাইনে মুদ্রা, আর যোগফল শূন্য **প্রতি মুদ্রায় আলাদা**। বদলানো মানে দুটি মুদ্রার দুটি জোড়া লাইন।
:::

## হাতে-কলমে

`Payments.sweep` পরীক্ষা করুন: উত্তর হারানো একটি payment, মিতু আর ফিরলেন না। `sweep` দুবার চালান, খাতায় একবারই লেখা হয়েছে দেখান।

::: details সমাধান
```python
bank = Provider(lose_answers=1)
p = Payments(bank)
print(p.pay(78, 30_000))
p.sweep(); p.sweep()
print(p.rows["order-78"]["state"], db.execute("SELECT account, amount FROM entries WHERE move = 'order-78'").fetchall())
print("still zero:", db.execute("SELECT SUM(amount) FROM entries").fetchone()[0] == 0)
```

```text [আউটপুট]
UNKNOWN
PAID [('provider', -30000), ('shop', 30000)]
still zero: True
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Double-entry-র যোগফল কত, আর কেন?
- UNKNOWN থেকে বেরোনোর তিন পথ?
- Reconciliation কী ধরে যা code ধরে না?
