# ৩৩. Functional Programming

> **এই অধ্যায় শেষে পারবেন:** এমন ফাংশন লিখতে যা পরীক্ষা করা সহজ, আর ছোট ফাংশন জুড়ে বড় কাজ করাতে।
>
> **আগে জানা দরকার:** [ল্যাম্বডা ও ক্লোজার](./advanced-functions), [Generator](./iter-gen)

## গল্প দিয়ে শুরু

একটি ফাংশন সকালে ঠিক চলে, বিকেলে ভুল ফল দেয়। কোড একই! দুই ঘণ্টা পর জানা গেল সেটি একটি global `rate` পড়ে, আর দুপুরে অন্য কেউ সেটি বদলেছে। ফাংশনের **লুকানো ইনপুট** ছিল।

## সহজ করে ভাবুন: ক্যালকুলেটর বনাম মেজাজি রাঁধুনি

ক্যালকুলেটরে `2 + 3` দিলে সবসময় ৫, আর ঘরের আর কিছু বদলায় না। এটি **pure function**। মেজাজি রাঁধুনি একই উপকরণে একেক দিন একেক স্বাদ দেন, আর যাওয়ার সময় ফ্রিজের জিনিসও সরিয়ে যান (**side effect**)।

## কোডে দেখি

### ১. Pure বনাম impure

```python
prices = [100, 200]

def add_vat_impure(items):
    for i in range(len(items)):
        items[i] = items[i] * 1.15

def add_vat(items, rate):
    return [round(p * (1 + rate), 2) for p in items]

print(add_vat(prices, 0.15), prices)
add_vat_impure(prices)
print(len(prices), prices != [100, 200])
```

```text [আউটপুট]
[115.0, 230.0] [100, 200]
2 True
```

প্রথমটি ডাকলে আসল লিস্ট অক্ষত। দ্বিতীয়টি চুপচাপ আপনার ডেটা বদলে দিল।

সব ফাংশন pure হয় না: ফাইল লেখা, ইমেইল পাঠানো তো side effect-ই। কৌশল হলো **হিসাবটুকু pure রেখে side effect-কে কিনারায় ঠেলে দেওয়া**।

```mermaid
flowchart LR
    R["ফাইল পড়া<br/>(কিনারা)"] --> P["হিসাব<br/>(pure, test সহজ)"] --> W["ফল লেখা<br/>(কিনারা)"]
```

### ২. partial: অর্ধেক ভরা ফর্ম

```python
from functools import partial

def send(channel, to, text):
    return f"[{channel}] {to}: {text}"

sms = partial(send, "SMS")
print(sms("0171", "হ্যালো"))

from_binary = partial(int, base=2)
print(from_binary("1010"))
print(sms.func.__name__, sms.args)
```

```text [আউটপুট]
[SMS] 0171: হ্যালো
10
send ('SMS',)
```

`lambda to, text: send("SMS", to, text)`-ও একই কাজ করে। তবে `partial` মান ধরে রাখে **বানানোর সময়**, তাই লুপের ভেতরে `lambda`-র বিখ্যাত ফাঁদটি (সবাই শেষ মান পায়) এতে নেই:

```python
jobs = [partial(print, "কাজ", n) for n in (1, 2)]
for job in jobs:
    job()
```

```text [আউটপুট]
কাজ 1
কাজ 2
```

মাঝের ঘর ফাঁকা রাখতে 3.14 থেকে আছে `functools.Placeholder`:

```python
from functools import Placeholder

to_rina = partial(send, Placeholder, "রিনা")
print(to_rina("Email", "হ্যালো"))
```

```text [আউটপুট]
[Email] রিনা: হ্যালো
```

### ৩. ধাপ জুড়ে পাইপলাইন

```python
def read(lines):
    return (line.strip() for line in lines)

def only_errors(lines):
    return (line for line in lines if line.startswith("ERROR"))

def messages(lines):
    return (line.removeprefix("ERROR ") for line in lines)

raw = ["INFO ok\n", "ERROR db down\n", "ERROR timeout\n"]
print(list(messages(only_errors(read(raw)))))
```

```text [আউটপুট]
['db down', 'timeout']
```

প্রতিটি ধাপ ছোট, আলাদা করে পরীক্ষা করা যায়, আর generator বলে বড় ফাইলেও মেমরি বাড়ে না।

### ৪. itertools-এর কয়েকটি রত্ন

```python
from itertools import accumulate, chain, groupby, pairwise

print(list(chain([1, 2], [3])))
print(list(accumulate([10, 20, 30])))
print([b - a for a, b in pairwise([5, 8, 6])])

words = sorted(["আম", "কলা", "আতা", "কমলা"])
print({letter: len(list(group)) for letter, group in groupby(words, key=lambda w: w[0])})
```

```text [আউটপুট]
[1, 2, 3]
[10, 30, 60]
[3, -2]
{'আ': 2, 'ক': 2}
```

`groupby` শুধু **পাশাপাশি** থাকা জিনিস দলে ভাগ করে, তাই আগে `sorted`।

### ৫. টাইপ দেখে আলাদা কাজ: singledispatch

`if isinstance(x, list): ... elif isinstance(x, dict): ...` লম্বা হতে থাকলে:

```python
from datetime import date
from functools import singledispatch

@singledispatch
def show(value):
    return str(value)

@show.register
def _(value: list):
    return ", ".join(show(v) for v in value)

@show.register
def _(value: date):
    return f"{value:%d/%m/%Y}"

@show.register
def _(value: bool):
    return "হ্যাঁ" if value else "না"

print(show([date(2026, 2, 21), True, 5]))
```

```text [আউটপুট]
21/02/2026, হ্যাঁ, 5
```

প্রথমটি সবার জন্য ডিফল্ট, বাকিগুলো hint দেখে নির্দিষ্ট টাইপের। লাভ: অন্য ফাইল থেকেও নতুন টাইপ যোগ করা যায়, মূল ফাংশনে হাত না দিয়ে। দেখে শুধু **প্রথম** argument-এর টাইপ। Class-এর ভেতরে `singledispatchmethod`।

## বলুন তো, আউটপুট কী?

```python
numbers = [1, 2, 3]
doubled = map(lambda n: n * 2, numbers)
numbers.append(4)
print(list(doubled))
print(list(doubled))
```

::: details উত্তর দেখুন
```text [আউটপুট]
[2, 4, 6, 8]
[]
```
`map` অলস: `list()` ডাকার আগে কিছুই করেনি, তাই ৪-ও পেয়েছে। আর একবার শেষ হলে খালি।
:::

## সাধারণ ভুল

**১. সব কিছু `map`/`filter`/`lambda` দিয়ে।** `list(map(lambda x: x * 2, filter(lambda x: x > 0, xs)))` এর চেয়ে `[x * 2 for x in xs if x > 0]` পরিষ্কার।

**২. `groupby`-র আগে না সাজানো।** একই দল কয়েক টুকরো হয়ে যায়।

**৩. "pure" ফাংশনের ভেতরে `datetime.now()` বা `random`।** লুকানো ইনপুট। সময়টি argument হিসেবে নিন, test-ও সহজ হবে।

## পাঁচ লাইনে সারাংশ

1. Pure: একই ইনপুটে একই ফল, বাইরের কিছু বদলায় না।
2. হিসাব pure রাখুন, side effect কিনারায়।
3. `partial` কিছু argument আগেই ভরে রাখে।
4. ছোট generator জুড়ে পাইপলাইন।
5. পরিষ্কার হলে comprehension-ই ভালো।

## নিজেকে যাচাই করুন

**১. Pure function test করা সহজ কেন?**

::: details উত্তর
শুধু ইনপুট দিয়ে ফল মেলান। ডেটাবেস, সময় বা ফাইল তৈরি করে রাখতে হয় না।
:::

**২. `@cache` কেন শুধু pure function-এ নিরাপদ?**

::: details উত্তর
সে ধরে নেয় একই ইনপুটে ফল একই। ফল বদলালে পুরনো ফল ফেরত দেবে।
:::

## হাতে-কলমে

এই impure ফাংশন দুটি লুকানো জিনিস ব্যবহার করে। Pure করুন।

```python [চালাবেন না]
rate = 0.1

def is_offer_active_price(price):
    if datetime.now().month == 12:
        return price * (1 - rate)
    return price
```

::: details সমাধান
```python
def offer_price(price, rate, month):
    return price * (1 - rate) if month == 12 else price

print(offer_price(200, 0.1, month=12), offer_price(200, 0.1, month=5))
```

```text [আউটপুট]
180.0 200
```
ডিসেম্বরের অপেক্ষা না করেই পরীক্ষা হয়ে গেল।
:::

## রিভিশন

- মেজাজি রাঁধুনির দুটি সমস্যা কী?
- "Side effect কিনারায়" মানে কী?
- `partial` আর closure-এর মিল কোথায়?
