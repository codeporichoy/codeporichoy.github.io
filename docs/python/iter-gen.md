# ২৮. Iterator ও Generator

> **এই অধ্যায় শেষে পারবেন:** বিশাল ডেটা একবারে মেমরিতে না তুলে, একটি একটি করে প্রসেস করার কোড লিখতে।
>
> **আগে জানা দরকার:** [Loops](./loops), [Functions](./functions), [Lists](./lists)

## গল্প দিয়ে শুরু

আপনার সার্ভারে একটি লগ ফাইল আছে, সাইজ ২০ GB। বস বললেন, "এর মধ্যে কতগুলো ERROR আছে বের করো।" আপনি লিখলেন:

```python [চালাবেন না]
lines = open("server.log").readlines()
errors = [line for line in lines if "ERROR" in line]
print(len(errors))
```

আপনার ল্যাপটপে RAM ৮ GB। `readlines()` পুরো ২০ GB একসাথে মেমরিতে তুলতে চায়, তাই প্রোগ্রাম মাঝপথেই থেমে যায়।

অথচ ভেবে দেখুন, একটি লাইনে ERROR আছে কি না জানতে বাকি লাইনগুলো হাতে রাখার দরকার নেই। **একটি লাইন পড়ুন, দেখুন, ছেড়ে দিন, পরেরটি নিন।** এই অধ্যায় ঠিক এই কৌশলটি নিয়ে।

## সহজ করে ভাবুন: গরম রুটি

বাসায় ১০০ জন মেহমান। রুটি দেওয়ার দুটি উপায় আছে।

- **উপায় ১:** ১০০টি রুটি আগে বানিয়ে টেবিলে সাজিয়ে রাখা। অনেক জায়গা লাগে, আর প্রথম মেহমানকেও সব রুটি শেষ হওয়া পর্যন্ত বসে থাকতে হয়।
- **উপায় ২:** কেউ চাইলে তখন একটি রুটি বানিয়ে দেওয়া। টেবিলে জায়গা লাগে মাত্র একটি রুটির।

| রান্নাঘর | Python |
| --- | --- |
| টেবিলে সাজানো ১০০ রুটি | `list` |
| যে রাঁধুনি চাইলে একটি করে দেন | generator |
| "আরেকটি দিন" বলা | `next()` |
| রুটি হাতে তুলে দেওয়া | `yield` |
| "আটা শেষ" | `StopIteration` |

দরকার হলে তবেই কাজ করার এই অভ্যাসের নাম **lazy evaluation**।

## কোডে দেখি

### ১. for লুপ ভেতরে কী করে

`for` লুপ আসলে বারবার "আরেকটি দিন" বলে। সেটি নিজের হাতে করে দেখি:

```python
fruits = ["আম", "জাম"]
it = iter(fruits)

print(next(it))
print(next(it))

try:
    next(it)
except StopIteration:
    print("শেষ!")
```

```text [আউটপুট]
আম
জাম
শেষ!
```

- `iter(fruits)` লিস্ট থেকে একটি **iterator** বানায়। iterator মনে রাখে এখন কোথায় আছে।
- `next(it)` পরের আইটেমটি দেয়।
- আইটেম ফুরালে `StopIteration` আসে। `for` লুপ এটি নিজেই ধরে ফেলে, তাই আপনি কখনো দেখেন না।

দুটি শব্দ আলাদা করে মনে রাখুন। **Iterable** হলো যার উপর লুপ চলে (লিস্ট, স্ট্রিং, ফাইল)। **Iterator** হলো যে একটি একটি করে আইটেম বের করে দেয়।

### ২. yield দিয়ে প্রথম generator

ফাংশনের ভেতরে `yield` থাকলেই সেটি generator ফাংশন হয়ে যায়।

```python
def roti_maker(count):
    print("চুলা জ্বালালাম")
    for n in range(1, count + 1):
        yield f"রুটি {n}"
    print("আটা শেষ")

for roti in roti_maker(2):
    print("খাচ্ছি:", roti)
```

```text [আউটপুট]
চুলা জ্বালালাম
খাচ্ছি: রুটি 1
খাচ্ছি: রুটি 2
আটা শেষ
```

`return` ফাংশন **শেষ** করে দেয়। `yield` একটি মান দিয়ে ফাংশনকে **থামিয়ে রাখে**, আর পরের `next()` এলে ঠিক সেখান থেকেই আবার চলে।

```mermaid
sequenceDiagram
    participant L as for লুপ
    participant G as roti_maker
    L->>G: next()
    Note over G: চুলা জ্বালায়, yield পর্যন্ত চলে
    G-->>L: রুটি 1
    Note over G: এখানেই থেমে থাকে
    L->>G: next()
    G-->>L: রুটি 2
    L->>G: next()
    G-->>L: StopIteration
    Note over L: লুপ শেষ
```

### ৩. মেমরির পার্থক্য

```python
import sys

numbers_list = [n * n for n in range(1_000_000)]
numbers_gen = (n * n for n in range(1_000_000))

print("list বড়:", sys.getsizeof(numbers_list) > 8_000_000)
print("generator ছোট:", sys.getsizeof(numbers_gen) < 1_000)
print(sum(numbers_list) == sum(numbers_gen))
```

```text [আউটপুট]
list বড়: True
generator ছোট: True
True
```

লিস্টটি নিজেই ৮ MB-এর বেশি জায়গা নেয় (ভেতরের সংখ্যাগুলো বাদেই)। generator নেয় ১ KB-এরও কম, অথচ যোগফল একই। দশ লাখের জায়গায় একশ কোটি হলেও generator-এর সাইজ বাড়বে না।

`(n * n for n in ...)` এর নাম **generator expression**। দেখতে list comprehension-এর মতো, শুধু `[ ]` এর বদলে `( )`।

### ৪. গল্পের সমাধান

Python-এর ফাইল অবজেক্ট নিজেই একটি iterator, একটি করে লাইন দেয়। তাই ২০ GB-এর সমস্যাটি এভাবে মিটে যায়:

```python
from pathlib import Path

Path("server.log").write_text("INFO start\nERROR db down\nINFO retry\nERROR timeout\n")

def find_errors(path):
    with open(path) as file:
        for line in file:
            if "ERROR" in line:
                yield line.strip()

print(sum(1 for _ in find_errors("server.log")))
print(next(find_errors("server.log")))
```

```text [আউটপুট]
2
ERROR db down
```

যেকোনো মুহূর্তে মেমরিতে থাকে মাত্র একটি লাইন আর ছোট একটি বাফার।

### ৫. অসীম ধারাও সম্ভব

যে ধারার শেষ নেই, তাকে লিস্টে রাখা যায় না। generator-এ যায়, কারণ যতটুকু চাইবেন ততটুকুই তৈরি হবে।

```python
from itertools import islice

def ticket_numbers():
    n = 1
    while True:
        yield f"T-{n:03}"
        n += 1

print(list(islice(ticket_numbers(), 3)))
```

```text [আউটপুট]
['T-001', 'T-002', 'T-003']
```

`itertools` মডিউলে এমন আরও তৈরি টুল আছে: `count`, `cycle`, `chain`।

### ৬. আরেকজনের হাতে তুলে দেওয়া: yield from

ফোল্ডারের ভেতরে ফোল্ডার, তার ভেতরে ফাইল। কত গভীর জানা নেই:

```python
def all_files(folder):
    for name, content in folder.items():
        if isinstance(content, dict):
            yield from all_files(content)
        else:
            yield name

disk = {"cv.pdf": 1, "ছবি": {"eid.jpg": 1, "কক্সবাজার": {"sea.jpg": 1}}}
print(list(all_files(disk)))
```

```text [আউটপুট]
['cv.pdf', 'eid.jpg', 'sea.jpg']
```

`yield from x` মানে "`x` যা যা দেয়, সব আমার হয়ে দাও"। শুধু `yield all_files(content)` লিখলে ফাইলের নাম নয়, একটি generator বস্তুই বেরিয়ে আসত।

### ৭. ভেতরে মান পাঠানো: send

`yield` শুধু দেয় না, নিতেও পারে:

```python
def running_average():
    total = count = 0
    average = None
    while True:
        total += yield average
        count += 1
        average = total / count

avg = running_average()
next(avg)            # প্রথম yield পর্যন্ত এগিয়ে নাও
print(avg.send(10), avg.send(20))
```

```text [আউটপুট]
10.0 15.0
```

নতুন কোডে `send` কমই লাগে, class দিয়ে প্রায়ই সহজ হয়। তবু জেনে রাখুন: "থামো, মান নাও, আবার চলো", এই ক্ষমতার উপরেই [async](./async) গড়ে উঠেছে।

## বলুন তো, আউটপুট কী?

আগে নিজে ভাবুন, সম্ভব হলে খাতায় লিখুন। তারপর উত্তর খুলুন। ভুল হলেও এতে মনে থাকে বেশি।

**ধাঁধা ১**

```python
def greet():
    print("হ্যালো")
    yield 1

g = greet()
print("তৈরি")
```

::: details উত্তর দেখুন
```text [আউটপুট]
তৈরি
```
"হ্যালো" আসেনি! generator ফাংশন ডাকলে ভেতরের কোড চলে না, শুধু রাঁধুনি এসে দাঁড়ান। কেউ `next()` না বলা পর্যন্ত কাজ শুরু হয় না।
:::

**ধাঁধা ২**

```python
squares = (n * n for n in [1, 2, 3])
print(sum(squares))
print(sum(squares))
```

::: details উত্তর দেখুন
```text [আউটপুট]
14
0
```
প্রথম `sum` সব মান নিয়ে ফেলেছে। generator **একবারই** ব্যবহার করা যায়, তাই দ্বিতীয়বার কিছুই বাকি নেই।
:::

## সাধারণ ভুল

**১. একই generator দুবার ব্যবহার করা।** ধাঁধা ২-এর মতো, কোনো error আসে না, শুধু ফল ভুল হয়। তাই ধরা কঠিন। একাধিকবার লাগলে লিস্ট বানিয়ে রাখুন, অথবা generator ফাংশনটি আবার ডাকুন।

**২. `len()` বা index চাওয়া।**

```python
gen = (n for n in range(5))
try:
    len(gen)
except TypeError as error:
    print(error)
```

```text [আউটপুট]
object of type 'generator' has no len()
```

রাঁধুনি জানেন না মোট কতজন চাইবে। গুনতে হলে `sum(1 for _ in gen)`, তবে তাতে generator খরচ হয়ে যাবে।

**৩. সব জায়গায় generator বসানো।** ১০টি আইটেমের জন্য লিস্টই ভালো: বারবার পড়া যায়, index করা যায়, দেখাও সহজ।

| দরকার | নিন |
| --- | --- |
| ডেটা বিশাল বা অসীম | generator |
| একবার পড়লেই চলে | generator |
| বারবার পড়তে হবে | list |
| `len`, index বা sort লাগবে | list |

## পাঁচ লাইনে সারাংশ

1. Iterator `next()` দিয়ে একটি একটি করে আইটেম দেয়, ফুরালে `StopIteration`।
2. ফাংশনে `yield` থাকলে সেটি generator।
3. `return` শেষ করে, `yield` থামিয়ে রাখে।
4. Generator মেমরি বাঁচায়, কারণ মান তৈরি হয় চাওয়ার পর।
5. Generator একবারই চলে; আবার লাগলে নতুন করে বানান।

## নিজেকে যাচাই করুন

**১. লিস্ট কি iterator?**

::: details উত্তর
না, লিস্ট iterable। `next([1, 2])` দিলে `TypeError` আসে। আগে `iter()` দিয়ে iterator বানাতে হয়।
:::

**২. `for` লুপ কীভাবে বোঝে যে থামতে হবে?**

::: details উত্তর
iterator যখন `StopIteration` দেয়, `for` সেটি ধরে লুপ শেষ করে।
:::

**৩. `sum([n * n for n in data])` আর `sum(n * n for n in data)`, বড় ডেটায় কোনটি কম মেমরি নেয়?**

::: details উত্তর
দ্বিতীয়টি। প্রথমটি যোগ করার আগে পুরো লিস্ট বানায়, দ্বিতীয়টি একটি করে মান তৈরি করেই যোগ করে।
:::

## হাতে-কলমে

`batches(items, size)` নামে একটি generator লিখুন, যা ডেটাকে ছোট ছোট ভাগে দেয়। `batches([1, 2, 3, 4, 5], 2)` থেকে আসবে `[1, 2]`, `[3, 4]`, `[5]`। হাজার হাজার ইমেইল ১০০টি করে পাঠানোর মতো কাজে এটি লাগে।

::: details ইঙ্গিত
একটি খালি লিস্ট রাখুন। আইটেম যোগ করতে থাকুন। `size` পূর্ণ হলে `yield` করে নতুন লিস্ট শুরু করুন। শেষে কিছু বাকি থাকলে কী হবে?
:::

::: details সমাধান
```python
def batches(items, size):
    batch = []
    for item in items:
        batch.append(item)
        if len(batch) == size:
            yield batch
            batch = []
    if batch:
        yield batch

for batch in batches([1, 2, 3, 4, 5], 2):
    print(batch)
```

```text [আউটপুট]
[1, 2]
[3, 4]
[5]
```

শেষের `if batch` বাদ দিলে `[5]` হারিয়ে যেত। Python 3.12 থেকে `itertools.batched` একই কাজ করে, তবে লিস্টের বদলে tuple দেয়।
:::

## রিভিশন

বই বন্ধ করে নিজের ভাষায় উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার চেষ্টা করুন। নিচের বোতামে চাপ দিলে [বইয়ের প্রথম পাতা](./) আপনাকে সময়মতো মনে করিয়ে দেবে।

- গরম রুটির গল্পে `yield` কোনটি, `next()` কোনটি?
- `yield` আর `return` এর পার্থক্য কী?
- কখন generator না নিয়ে লিস্ট নেবেন?
