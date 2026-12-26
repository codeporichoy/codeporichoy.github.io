# ১১. Idempotency: দুবার চাপলেও একবার

> **এই অধ্যায় শেষে পারবেন:** এমন API বানাতে যেখানে একই request দুবার এলেও টাকা একবারই কাটে।
>
> **আগে জানা দরকার:** [API design](./api-design)

## গল্প দিয়ে শুরু

ভোলা কাকা app-এ ৫০০ টাকা শোধ করতে "Pay" চাপলেন। চাকা ঘুরছে, ঘুরছে, তারপর "network error"। তিনি আবার চাপলেন। SMS এল দুটি: ৫০০, ৫০০।

প্রথমবার টাকা **কেটেছিল**। শুধু "কেটেছি" খবরটি ফেরার পথে হারিয়েছে। Client-এর দিক থেকে "কাজ হয়নি" আর "কাজ হয়েছে কিন্তু খবর আসেনি" **হুবহু একই দেখায়**। Distributed system-এর অর্ধেক কষ্ট এই এক বাক্যে।

## সহজ করে ভাবুন: Lift-এর বোতাম

Lift-এর বোতাম দশবার চাপলেও একটি lift-ই আসে। এটি **idempotent**: একবার আর দশবারের ফল এক। আর চায়ের দোকানে "এক কাপ!" দশবার বললে দশ কাপ আসে। আমাদের কাজ দ্বিতীয়টিকে প্রথমটির মতো বানানো।

| Method | Idempotent? | কেন |
| --- | --- | --- |
| GET | হ্যাঁ | কিছু বদলায় না |
| PUT | হ্যাঁ | "দাম ১০ করো" দশবারেও ১০ |
| DELETE | হ্যাঁ | নেই তো নেই-ই |
| POST | **না** | প্রতিবার নতুন |

## কোডে দেখি

### ১. সমস্যাটি নিজে দেখুন

```python
class Bank:
    def __init__(self):
        self.balance = 2000
    def pay(self, amount):
        self.balance -= amount
        return "paid"

def call(function, *args, lose_reply=False):
    result = function(*args)
    if lose_reply:
        raise TimeoutError("no reply")
    return result

bank = Bank()
try:
    call(bank.pay, 500, lose_reply=True)
except TimeoutError:
    call(bank.pay, 500)
print("balance:", bank.balance)
```

```text [আউটপুট]
balance: 1000
```

১৫০০ থাকার কথা। Retry ছাড়া টাকা হারায়, retry দিলে দুবার কাটে। দুটোই ভুল।

### ২. সমাধান: idempotency key

Client প্রতিটি **ইচ্ছার** জন্য একটি অনন্য key বানায়। Retry-তে key একই থাকে, নতুন পেমেন্টে নতুন।

```python
class SafeBank(Bank):
    def __init__(self):
        super().__init__()
        self.done = {}
    def pay(self, key, amount):
        if key in self.done:
            return self.done[key]
        result = super().pay(amount)
        self.done[key] = result
        return result

bank = SafeBank()
key = "bhola-debt-42-try"
try:
    call(bank.pay, key, 500, lose_reply=True)
except TimeoutError:
    print("retry says:", call(bank.pay, key, 500))
print("balance:", bank.balance)
```

```text [আউটপুট]
retry says: paid
balance: 1500
```

দ্বিতীয়বার কাজ হয়নি, আগের **উত্তরটিই** ফেরত গেছে। HTTP-তে key যায় `Idempotency-Key` header-এ।

### ৩. লুকানো ফুটো: একসাথে দুটি

ওপরের code-এ `if key in done` আর `done[key] = ...`-এর মাঝে ফাঁক। দুটি request ঠিক একসাথে এলে দুজনেই দেখবে "নেই"। তাই দেখা আর দখল নেওয়া হতে হবে **এক ধাপে**, আর টাকা কাটার সাথে একই transaction-এ। Database-এর unique নিয়ম এ কাজে নিখুঁত:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE account (name TEXT PRIMARY KEY, balance INTEGER);
CREATE TABLE payments (key TEXT PRIMARY KEY, amount INTEGER);
INSERT INTO account VALUES ('bhola', 2000);
""")

def pay(key, amount):
    try:
        with db:
            db.execute("INSERT INTO payments VALUES (?, ?)", (key, amount))
            db.execute("UPDATE account SET balance = balance - ? WHERE name = 'bhola'", (amount,))
        return "paid"
    except sqlite3.IntegrityError:
        return "already paid"

print(pay("k1", 500), "|", pay("k1", 500), "|", pay("k2", 100))
print("balance:", db.execute("SELECT balance FROM account").fetchone()[0])
```

```text [আউটপুট]
paid | already paid | paid
balance: 1400
```

`INSERT` ব্যর্থ হলে টাকাও কাটে না, কারণ দুটি এক `with db` (transaction)-এর ভেতরে। মাঝপথে বিদ্যুৎ গেলেও হয় দুটোই আছে, নয় কোনোটিই নেই।

### ৪. একই key, অন্য অঙ্ক?

```python
def pay_checked(key, amount):
    row = db.execute("SELECT amount FROM payments WHERE key = ?", (key,)).fetchone()
    if row and row[0] != amount:
        return "422: this key was used for another amount"
    return pay(key, amount)

print(pay_checked("k1", 999))
```

```text [আউটপুট]
422: this key was used for another amount
```

এটি client-এর bug। চুপচাপ পুরোনো উত্তর দিলে ভোলা ভাববেন ৯৯৯ শোধ হয়েছে।

## Retry-র আদব

Idempotent হলেই যত খুশি retry নয়। তিনটি নিয়ম:

1. **একটু থেমে, বাড়িয়ে:** ১, ২, ৪, ৮ সেকেন্ড (exponential backoff)
2. **একটু এলোমেলো** (jitter): নাহলে হাজার client ঠিক একই সেকেন্ডে আবার আসে
3. **সীমা:** ৩–৫ বারের পরে থেমে মানুষকে জানান

```python
import random

rng = random.Random(1)
for attempt in range(4):
    ceiling = 2 ** attempt
    print(f"try {attempt + 1}: wait up to {ceiling} s, this time {rng.uniform(0, ceiling):.2f}")
```

```text [আউটপুট]
try 1: wait up to 1 s, this time 0.13
try 2: wait up to 2 s, this time 1.69
try 3: wait up to 4 s, this time 3.06
try 4: wait up to 8 s, this time 2.04
```

গভীরে [অধ্যায় ৪১](./fault-tolerance)-এ।

## বলুন তো, কোনগুলো idempotent?

(ক) `balance = 500` (খ) `balance = balance - 500` (গ) "42 নম্বর অর্ডারের status 'paid' করো" (ঘ) "SMS পাঠাও" (ঙ) set-এ একটি id যোগ

::: details উত্তর দেখুন
ক, গ, ঙ: হ্যাঁ, দশবারেও ফল এক। খ, ঘ: না। খ-কে বাঁচাতে key, ঘ-কে বাঁচাতে "এই অর্ডারের SMS গেছে" দাগ। দাগ দেওয়ার কৌশলটিই সব জায়গায় ঘুরেফিরে আসে।
:::

## সাধারণ ভুল

**১. Server-এ key বানানো।** প্রতি request-এ নতুন key হবে, লাভ শূন্য। Key আসবে **client** থেকে, বোতাম চাপার মুহূর্তে।

**২. Retry-তে নতুন key।** তখন সেটি নতুন পেমেন্ট। একটি ইচ্ছা = একটি key।

**৩. শুধু বোতামটি disable করা।** ভালো অভ্যাস, কিন্তু net-এর retry, app বন্ধ-চালু, বা load balancer-এর দ্বিতীয় চেষ্টা আটকায় না।

## পাঁচ লাইনে সারাংশ

1. "হয়নি" আর "খবর আসেনি" বাইরে থেকে এক দেখায়।
2. Idempotent: একবার আর দশবারের ফল এক।
3. একটি ইচ্ছা = client-এর একটি key।
4. Key লেখা আর কাজ করা একই transaction-এ।
5. Retry: থেমে, এলোমেলো, সীমা রেখে।

## নিজেকে যাচাই করুন

**১. Key কতদিন রাখবেন?**

::: details উত্তর
যতক্ষণ retry আসতে পারে, সাধারণত ২৪ ঘণ্টা থেকে কয়েক দিন। টাকার ক্ষেত্রে চিরকাল রাখাও স্বাভাবিক।
:::

**২. UUID দুজনের এক হতে পারে?**

::: details উত্তর
বাস্তবে না। তবু key-র সাথে user id মিলিয়ে রাখুন, যেন একজনের key অন্যজন না পায়।
:::

**৩. GET-এ key লাগে?**

::: details উত্তর
না, এমনিতেই নিরাপদ।
:::

## হাতে-কলমে

"কাপ যোগ করো" কাজটিকে (`cups += 1`) idempotent বানান, একটি set দিয়ে। একই message তিনবার এলেও কাপ একটি।

::: details সমাধান
```python
cups, seen = 0, set()

def add_cup(message_id):
    global cups
    if message_id in seen:
        return
    seen.add(message_id)
    cups += 1

for message_id in ("m1", "m1", "m2", "m1"):
    add_cup(message_id)
print("cups:", cups)
```

```text [আউটপুট]
cups: 2
```

[Queue](./message-queues)-র consumer ঠিক এভাবেই লেখা হয়, কারণ queue একই message দুবার দিতেই পারে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ভোলার টাকা দুবার কাটল কেন?
- Key কে বানায়, কখন?
- Key লেখা আর টাকা কাটা কেন এক transaction-এ?
