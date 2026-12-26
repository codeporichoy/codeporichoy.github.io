# ৫০. SOLID: বদলানো সহজ রাখার পাঁচ নিয়ম

> **এই অধ্যায় শেষে পারবেন:** পাঁচটি নিয়ম ভাঙা code চিনে সারাতে, আর কখন নিয়ম মানা বাড়াবাড়ি তা বলতে।
>
> **আগে জানা দরকার:** [LLD কী](./lld-intro)

## গল্প দিয়ে শুরু

রিনার দোকানে একটি সুইচবোর্ড, যেখানে ফ্যান, বাতি আর ফ্রিজ এক সুইচে। বাতি নেভাতে গেলে ফ্রিজও বন্ধ। কেউ ভুল তার জোড়েনি, সব "কাজ করে"। শুধু **একটা বদলাতে গেলে আরেকটা নড়ে**।

খারাপ code ঠিক এমন। আজ চলে। কাল `discount` বদলাতে গিয়ে `receipt` ভাঙে।

## সহজ করে ভাবুন: পাঁচ অক্ষর

| অক্ষর | এক কথায় | দোকানে |
| --- | --- | --- |
| **S**ingle responsibility | বদলানোর কারণ একটি | এক সুইচ, এক বাতি |
| **O**pen/closed | যোগ করা যায়, না কেটে | নতুন plug, দেয়াল না ভেঙে |
| **L**iskov substitution | বদলি যেন ধোঁকা না দেয় | যে plug-এ ২২০ লেখা, সেখানে ২২০-ই |
| **I**nterface segregation | যা লাগে না তা চাপাবেন না | চায়ের কাপ কিনতে পুরো ডিনার সেট নয় |
| **D**ependency inversion | নিয়মের ওপর ভর, যন্ত্রের ওপর নয় | যেকোনো কোম্পানির বাতি একই holder-এ |

## কোডে দেখি

### S: এক class, এক কারণ

```python
class BadOrder:
    def __init__(self, lines): self.lines = lines
    def total(self): return sum(self.lines)
    def receipt_html(self): return f"<b>{self.total()}</b>"
    def save_to_mysql(self): ...
    def email_customer(self): ...
```

চারজন আলাদা মানুষ এটি বদলাতে চাইবেন: হিসাবরক্ষক, ডিজাইনার, DBA, marketing। ভাঙলে:

```python
class Order:
    def __init__(self, lines): self.lines = lines
    def total(self): return sum(self.lines)

def receipt_text(order): return f"Total: {order.total()} taka"
def receipt_html(order): return f"<b>{order.total()}</b>"

order = Order([30, 24])
print(receipt_text(order), "|", receipt_html(order))
```

```text [আউটপুট]
Total: 54 taka | <b>54</b>
```

"এক কাজ" মানে এক method নয়। প্রশ্ন করুন: **কে এসে বদলাতে বলবেন?** এক class-এ একজনই।

### O: নতুন ধরন, পুরোনো code না ছুঁয়ে

```python
def bad_fee(kind, amount):
    if kind == "cash": return 0
    elif kind == "card": return amount * 2 // 100
    elif kind == "bkash": return amount * 18 // 1000
    raise ValueError(kind)

FEES = {}
def fee_for(kind):
    def register(fn):
        FEES[kind] = fn
        return fn
    return register

@fee_for("cash")
def _(amount): return 0
@fee_for("card")
def _(amount): return amount * 2 // 100

@fee_for("nagad")
def _(amount): return amount * 15 // 1000

print({kind: fn(1000) for kind, fn in FEES.items()})
```

```text [আউটপুট]
{'cash': 0, 'card': 20, 'nagad': 15}
```

`nagad` যোগ হলো, আগের একটি লাইনও না বদলে। তবে তিনটি স্থির `if`-এর জন্য এত কিছু বাড়াবাড়ি। **তৃতীয়বার** একই জায়গায় `elif` যোগ করতে গেলে তখন।

### L: বদলি যেন কথা রাখে

```python
class Account:
    def __init__(self, balance): self.balance = balance
    def withdraw(self, amount):
        self.balance -= amount
        return amount

class FixedDeposit(Account):
    def withdraw(self, amount):
        raise PermissionError("locked until 2030")

def pay_rent(account):
    return f"paid {account.withdraw(500)}"

print(pay_rent(Account(2000)))
try:
    print(pay_rent(FixedDeposit(2000)))
except PermissionError as error:
    print("surprise:", error)
```

```text [আউটপুট]
paid 500
surprise: locked until 2030
```

বাংলায় "fixed deposit এক ধরনের account" ঠিকই শোনায়। Code-এ নয়, কারণ `Account`-এর প্রতিশ্রুতি ছিল **তোলা যায়**। ঠিক গড়ন: `Account` (শুধু জমা দেখা), আর `Withdrawable` আলাদা। বিখ্যাত square/rectangle ধাঁধাটিও এটিই।

### I: ছোট ছোট চুক্তি

```python
from typing import Protocol

class Cooks(Protocol):
    def cook(self, item: str) -> str: ...

class TakesMoney(Protocol):
    def take(self, amount: int) -> str: ...

class Karim:
    def cook(self, item): return f"Karim makes {item}"

class Rina:
    def cook(self, item): return f"Rina makes {item}"
    def take(self, amount): return f"Rina takes {amount}"

def kitchen(person: Cooks): return person.cook("tea")
def counter(person: TakesMoney): return person.take(10)

print(kitchen(Karim()), "|", kitchen(Rina()), "|", counter(Rina()))
```

```text [আউটপুট]
Karim makes tea | Rina makes tea | Rina takes 10
```

একটি বড় `Worker` চুক্তিতে করিমকেও `take` লিখতে হতো, ভেতরে `raise NotImplementedError`। ওই লাইনটি দেখলেই বুঝবেন চুক্তি বেশি বড়।

### D: যন্ত্রের ওপর নয়, চুক্তির ওপর ভর

```python
class OrderService:
    def __init__(self, store, notify):
        self.store, self.notify = store, notify
    def place(self, order_id, item):
        self.store[order_id] = item
        self.notify(f"order {order_id}: {item}")

inbox = []
service = OrderService(store={}, notify=inbox.append)
service.place(42, "tea")
print(service.store, inbox)
```

```text [আউটপুট]
{42: 'tea'} ['order 42: tea']
```

`OrderService` জানে না পেছনে PostgreSQL না dict, SMS না email। তাই **test লিখতে কোনো server লাগে না**, আর কোম্পানি বদলাতে এক লাইন। বাইরে থেকে দেওয়ার এই অভ্যাসের নাম **dependency injection**, আর এর জন্য কোনো framework লাগে না।

পুরো app এভাবে সাজালে নাম হয় **hexagonal architecture** (ports and adapters): মাঝখানে ব্যবসার নিয়ম, চারপাশে চুক্তি (port), আর সেখানে লাগানো যন্ত্র (adapter): database, SMS, web। Database বদলালে শুধু একটি adapter বদলায়।

## আরও তিনটি ছোট নিয়ম

- **DRY** (একই জ্ঞান এক জায়গায়): দুটি code দেখতে এক হলেই এক নয়। একই **কারণে** বদলালে তবেই এক করুন।
- **KISS**: সবচেয়ে সরলটি, যাতে কাজ হয়।
- **YAGNI**: "একদিন লাগবে" মানে আজ লাগবে না।

SOLID আর YAGNI টানাটানি করে, আর সেটিই ঠিক। **প্রথমবার সরল লিখুন। একই জায়গায় দ্বিতীয়বার ব্যথা পেলে নিয়ম আনুন।** ৪০ লাইনের script-এ পাঁচটি interface কোনো গুণ নয়।

## বলুন তো, কোন নিয়ম ভাঙছে?

(ক) `class Penguin(Bird): def fly(self): raise Exception`। (খ) `ReportService`-এর ভেতরে `self.db = MySQLConnection("10.0.0.5")`। (গ) নতুন ভাষা যোগ করতে ৯টি ফাইলে `elif lang ==`। (ঘ) `User` class-এ `to_pdf()`।

::: details উত্তর দেখুন
ক: **L** (আর সম্ভবত I)। খ: **D**, test করতে আসল MySQL লাগবে। গ: **O**, একটি টেবিলে সব ভাষা রাখুন। ঘ: **S**, PDF-এর চেহারা বদলালে `User`-এ হাত দিতে হবে কেন?
:::

## সাধারণ ভুল

**১. প্রতিটি class-এর জন্য একটি interface।** বাস্তবায়ন একটিই হলে সেটি শুধু বাড়তি ফাইল। দ্বিতীয়টি (বা test-এর নকলটি) এলে তখন।

**২. S-কে "এক class-এ এক method" ভাবা।** ৫০টি এক-লাইনের class-এ পথ হারিয়ে যায়। কারণ গুনুন, method নয়।

**৩. Inheritance দিয়ে code ভাগ করা।** শুধু "এক ধরনের" আর "কথা রাখে", দুটোই সত্যি হলে। নাহলে ভেতরে রাখুন।

## পাঁচ লাইনে সারাংশ

1. **S:** কে বদলাতে বলবেন? একজন।
2. **O:** নতুন ধরন মানে নতুন code, পুরোনোটি কাটা নয়।
3. **L:** বদলি আগেরজনের প্রতিশ্রুতি রাখে।
4. **I:** ছোট চুক্তি, **D:** চুক্তির ওপর ভর।
5. তৃতীয় ব্যথার আগে নিয়ম নয়।

## নিজেকে যাচাই করুন

**১. Python-এ interface নেই, তাহলে?**

::: details উত্তর
`Protocol` (আকার মিললেই হয়) বা `ABC` (নাম লিখে মানতে হয়)। প্রায়ই একটি function পাঠালেই চলে।
:::

**২. সবচেয়ে কাজের কোনটি?**

::: details উত্তর
বেশির ভাগ মানুষ বলবেন D, কারণ সেটি test করা সহজ করে, আর test সহজ হলে বাকি চারটি নিজে চোখে পড়ে।
:::

**৩. DI container লাগে?**

::: details উত্তর
বড় Java/C# app-এ চল আছে। Python-এ শুরুর জায়গায় হাতে জুড়ে দেওয়াই সাধারণত যথেষ্ট।
:::

## হাতে-কলমে

এই code-এ দুটি নিয়ম ভাঙা। সারান, যাতে SMS ছাড়া test করা যায় আর WhatsApp যোগ করতে `remind` না বদলায়।

```python [চালাবেন না]
def remind(user, channel):
    if channel == "sms":
        TwilioClient(KEY).send(user.phone, "pay please")
    elif channel == "email":
        SmtpServer("mail").send(user.email, "pay please")
```

::: details সমাধান
```python
def remind(user, channels):
    for send in channels:
        send(user, "pay please")

sent = []
sms = lambda user, text: sent.append(("sms", user["phone"], text))
whatsapp = lambda user, text: sent.append(("whatsapp", user["phone"], text))

remind({"phone": "017"}, [sms, whatsapp])
print(sent)
```

```text [আউটপুট]
[('sms', '017', 'pay please'), ('whatsapp', '017', 'pay please')]
```

O আর D। `remind` এখন কোনো কোম্পানির নামই জানে না।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- পাঁচ অক্ষর, প্রতিটির দোকানি রূপ?
- Fixed deposit কোন নিয়ম ভাঙল?
- কখন SOLID মানবেন না?
