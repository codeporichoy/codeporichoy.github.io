# ২৬. ডিজাইন প্যাটার্ন (Python-এর মতো করে)

> **এই অধ্যায় শেষে পারবেন:** বারবার আসা কয়েকটি নকশার সমস্যা চিনতে, আর Python-এ তার সবচেয়ে সরল সমাধান লিখতে।
>
> **আগে জানা দরকার:** [Inheritance ও Composition](./oop-intermediate), [ক্লোজার](./advanced-functions)

## গল্প দিয়ে শুরু

একটি চেকআউট ফাংশনে শুরুতে ছিল একটি `if`: বিকাশ না নগদ। তারপর কার্ড, কুপন, কিস্তি... এখন ৪০টি `elif`, আর নতুন কিছু যোগ করতে সবাই ভয় পায়। এই সমস্যা আপনার আগে হাজারজনের হয়েছে, আর সমাধানটির একটি নামও আছে।

## সহজ করে ভাবুন: রান্নার কৌশল

প্যাটার্ন রেসিপি নয়, **কৌশল**: "ভাজার আগে মসলা কষিয়ে নাও"। হুবহু কপি করার কোড নয়, চেনা সমস্যার চেনা ধরন। আর নাম থাকায় কথা বলা সহজ: "এখানে Strategy দাও" বললেই সবাই বোঝে।

## কোডে দেখি

### ১. Strategy: বদলানো যায় এমন নিয়ম

**সমস্যা:** একই কাজের কয়েকটি নিয়ম, আর `elif` বাড়ছেই।

```python
def no_discount(total):
    return total

def eid_discount(total):
    return total * 0.8

def flat_100(total):
    return max(total - 100, 0)

DISCOUNTS = {"none": no_discount, "eid": eid_discount, "flat": flat_100}

def checkout(total, code="none"):
    return DISCOUNTS[code](total)

print(checkout(500, "eid"), checkout(500, "flat"))
```

```text [আউটপুট]
400.0 400
```

বইয়ে এর জন্য কয়েকটি class দেখবেন। Python-এ ফাংশন পাঠানো যায়, তাই একটি ডিকশনারিই যথেষ্ট। নতুন ছাড় মানে একটি ফাংশন ও একটি লাইন, `checkout`-এ হাত পড়ে না।

### ২. Factory: কোনটি বানাব, এক জায়গায়

**সমস্যা:** ধরন দেখে object বানানোর কোড ছড়িয়ে আছে নানা জায়গায়।

```python
import json

class JsonExporter:
    def export(self, data):
        return json.dumps(data)

class CsvExporter:
    def export(self, data):
        return ",".join(f"{k}={v}" for k, v in data.items())

EXPORTERS = {"json": JsonExporter, "csv": CsvExporter}

def make_exporter(kind):
    try:
        return EXPORTERS[kind]()
    except KeyError:
        raise ValueError(f"অচেনা ধরন: {kind}") from None

print(make_exporter("csv").export({"a": 1, "b": 2}))
```

```text [আউটপুট]
a=1,b=2
```

### ৩. Observer: ঘটলে জানিয়ে দিও

**সমস্যা:** অর্ডার হলে ইমেইল যাবে, স্টক কমবে, পয়েন্ট যোগ হবে। অর্ডারের কোড কি সবাইকে চিনবে?

```python
class Event:
    def __init__(self):
        self._handlers = []

    def subscribe(self, handler):
        self._handlers.append(handler)

    def emit(self, data):
        for handler in self._handlers:
            handler(data)

order_placed = Event()
order_placed.subscribe(lambda order: print("ইমেইল:", order))
order_placed.subscribe(lambda order: print("স্টক কমাও:", order))
order_placed.emit("চা x2")
```

```text [আউটপুট]
ইমেইল: চা x2
স্টক কমাও: চা x2
```

YouTube-এ subscribe করার মতো: চ্যানেল জানে না কে কী করবে, শুধু জানায়।

### ৪. Singleton: একটিই থাকবে

**সমস্যা:** পুরো প্রোগ্রামে একটিই সেটিংস চাই।

```python
from functools import cache

class Settings:
    def __init__(self):
        print("সেটিংস পড়ছি")
        self.debug = True

@cache
def get_settings():
    return Settings()

print(get_settings() is get_settings())
```

```text [আউটপুট]
সেটিংস পড়ছি
True
```

আরও সরল: `settings.py` মডিউলে `settings = Settings()` লিখুন। মডিউল একবারই চলে, তাই সেটিই singleton। `__new__` নিয়ে কসরতের দরকার নেই।

### ৫. Adapter: বেমানান সকেট

**সমস্যা:** বাইরের লাইব্রেরির method-এর নাম আপনার কোডের সাথে মেলে না।

```python
class OldGateway:
    def make_payment_in_paisa(self, paisa):
        return f"{paisa} পয়সা নেওয়া হলো"

class GatewayAdapter:
    def __init__(self, gateway):
        self._gateway = gateway

    def pay(self, taka):
        return self._gateway.make_payment_in_paisa(taka * 100)

print(GatewayAdapter(OldGateway()).pay(50))
```

```text [আউটপুট]
5000 পয়সা নেওয়া হলো
```

লাইব্রেরি বদলালে শুধু adapter বদলায়, বাকি প্রোগ্রাম নয়।

## বলুন তো, কোন প্যাটার্ন?

১. ব্যবহারকারী থিম বদলালে মেনু, চার্ট, আইকন সবাই রং বদলাবে।
২. রুট খোঁজা: হেঁটে, বাসে, গাড়িতে, ব্যবহারকারী বেছে নেবেন।

::: details উত্তর দেখুন
১. **Observer**: একটি ঘটনা, অনেক শ্রোতা।
২. **Strategy**: একই কাজ, বদলানো যায় এমন নিয়ম।
:::

## সাধারণ ভুল

**১. সমস্যা আসার আগেই প্যাটার্ন।** দুটি বিকল্পের জন্য `if-else`-ই ভালো। তৃতীয় বা চতুর্থটি এলে ভাবুন।

**২. Java-র মতো হুবহু লেখা।** একটি method-ওয়ালা class দেখলে ভাবুন ফাংশনেই হয় কি না।

**৩. সবকিছু Singleton।** লুকানো global-এর মতো: পরীক্ষা করা কঠিন, কে বদলাল জানা যায় না। যার দরকার তাকে argument হিসেবে দিন।

## পাঁচ লাইনে সারাংশ

1. প্যাটার্ন হলো চেনা সমস্যার চেনা সমাধানের নাম।
2. Strategy: নিয়ম বদলায়। Factory: বানানো এক জায়গায়।
3. Observer: ঘটনা জানানো। Adapter: বেমানান মেলানো।
4. Singleton চাইলে মডিউলই যথেষ্ট।
5. Python-এ অনেক প্যাটার্ন শুধু একটি ফাংশন বা ডিকশনারি।

## নিজেকে যাচাই করুন

**১. Python-এর `@decorator` আর Decorator pattern কি এক?**

::: details উত্তর
ধারণা একই: মূল জিনিস না ছুঁয়ে চারপাশে ক্ষমতা যোগ। `@` হলো তার ভাষাগত সুবিধা। দেখুন [Decorator](./adv-decorators)।
:::

**২. `sorted(items, key=...)` কোন প্যাটার্ন?**

::: details উত্তর
Strategy। কী দেখে সাজাবে সেই নিয়ম আপনি পাঠাচ্ছেন।
:::

## হাতে-কলমে

নিচের `elif`-এর সারি Strategy দিয়ে লিখুন, যেন `calculate`-এ আর হাত না দিয়ে নতুন চিহ্ন যোগ করা যায়।

```python [চালাবেন না]
def calculate(a, sign, b):
    if sign == "+":
        return a + b
    elif sign == "-":
        return a - b
    elif sign == "*":
        return a * b
```

::: details সমাধান
```python
import operator

OPERATIONS = {"+": operator.add, "-": operator.sub, "*": operator.mul}

def calculate(a, sign, b):
    return OPERATIONS[sign](a, b)

OPERATIONS["%"] = operator.mod
print(calculate(6, "*", 7), calculate(7, "%", 4))
```

```text [আউটপুট]
42 3
```
:::

## রিভিশন

- পাঁচটি প্যাটার্নের প্রতিটির সমস্যা এক বাক্যে বলুন।
- কখন প্যাটার্ন **না** নেওয়া ভালো?
- মডিউল কীভাবে singleton?
