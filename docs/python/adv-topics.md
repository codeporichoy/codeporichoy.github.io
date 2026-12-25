# ৫৮. Modern Python ও পরের পথ

> **এই অধ্যায় শেষে পারবেন:** সাম্প্রতিক Python-এর দরকারি সুবিধাগুলো কাজে লাগাতে, আর এরপর কী শিখবেন তা ঠিক করতে।
>
> **আগে জানা দরকার:** আগের Part-গুলো

## গল্প দিয়ে শুরু

ইন্টারনেটে পাওয়া একটি উত্তর ২০১৪ সালের। কাজ করে, কিন্তু তিন লাইনের জায়গায় দশ লাইন। Python প্রতি বছর অক্টোবরে নতুন সংস্করণ আনে। সব মুখস্থ করার দরকার নেই, কিন্তু **কী কী আছে** জানা থাকলে খুঁজে নেওয়া যায়।

## সহজ করে ভাবুন: রান্নাঘরের নতুন যন্ত্র

ছুরি দিয়ে সব রান্নাই হয়, তবু ব্লেন্ডার এলে কিছু কাজ সহজ হয়ে যায়। Python-এর নতুন সুবিধাগুলোও তেমন: পুরনো উপায় বাতিল হয় না, কিছু কাজ ছোট হয়। তাই প্রতিটির বেলায় প্রশ্ন একটাই: **এটা আমার কোন কাজটা সহজ করে?**

## কোডে দেখি

### ১. Walrus `:=`, নাম দাও আর ব্যবহারও করো (3.8)

```python
import re

lines = ["দাম: 250", "স্টক নেই", "দাম: 80"]
print([int(m[1]) for line in lines if (m := re.search(r"দাম: (\d+)", line))])
```

```text [আউটপুট]
[250, 80]
```

একই হিসাব দুবার লেখা বাঁচায়। পড়তে কষ্ট হলে আলাদা লাইনই ভালো।

### ২. match দিয়ে গঠন চেনা (3.10)

```python
def describe(event):
    match event:
        case {"type": "order", "total": total} if total > 1000:
            return f"বড় অর্ডার: {total}"
        case {"type": "order", "total": total}:
            return f"অর্ডার: {total}"
        case {"type": "refund", "reason": str(reason)}:
            return f"ফেরত: {reason}"
        case _:
            return "অচেনা"

print(describe({"type": "order", "total": 1500, "id": 7}))
print(describe({"type": "refund", "reason": "ভাঙা"}))
```

```text [আউটপুট]
বড় অর্ডার: 1500
ফেরত: ভাঙা
```

API বা webhook-এর নানা চেহারার ডেটায় দারুণ মানায়।

আরও তিনটি নকশা জানলে `match` পুরো হাতে আসে: বাকিটুকু ধরা (`*rest`), class মেলানো, আর মিলিয়ে নাম দেওয়া (`as`):

```python
from dataclasses import dataclass

@dataclass
class Point:
    x: int
    y: int

def read(shape):
    match shape:
        case Point(x=0, y=0):
            return "কেন্দ্র"
        case Point(x, y) if x == y:
            return f"কোনাকুনি {x}"
        case [Point() as first, *rest]:
            return f"পথ, শুরু {first.x},{first.y}, আরও {len(rest)}টি"
        case int() | float():
            return "সংখ্যা"
        case _:
            return "অচেনা"

print(read(Point(0, 0)), "|", read(Point(4, 4)))
print(read([Point(1, 2), Point(3, 4)]), "|", read(5), "|", read("x"))
```

```text [আউটপুট]
কেন্দ্র | কোনাকুনি 4
পথ, শুরু 1,2, আরও 1টি | সংখ্যা | অচেনা
```

`int()` এখানে কিছু বানাচ্ছে না, জিজ্ঞেস করছে "এটি কি int?"।

### ৩. নির্দিষ্ট কয়েকটি মান: Enum

```python
from enum import StrEnum, auto

class Status(StrEnum):
    NEW = auto()
    PAID = auto()

print(Status.PAID, Status("new") is Status.NEW)
try:
    Status("piad")
except ValueError as error:
    print(error)
```

```text [আউটপুট]
paid True
'piad' is not a valid Status
```

ছড়ানো-ছিটানো `"paid"` লেখার বদলে। বানান ভুল সাথে সাথে ধরা পড়ে। (`StrEnum` 3.11 থেকে।)

### ৪. একসাথে কয়েকটি ভুল (3.11)

```python
def validate(form):
    errors = []
    if not form.get("name"):
        errors.append(ValueError("নাম দিন"))
    if form.get("age", 0) < 18:
        errors.append(ValueError("বয়স ১৮+ হতে হবে"))
    if errors:
        raise ExceptionGroup("ফর্মে ভুল", errors)

try:
    validate({"age": 10})
except* ValueError as group:
    for error in group.exceptions:
        print("-", error)
```

```text [আউটপুট]
- নাম দিন
- বয়স ১৮+ হতে হবে
```

ব্যবহারকারী এক এক করে নয়, সব ভুল একসাথে জানলেন। `asyncio.TaskGroup`-ও এভাবেই ভুল জানায়।

`except*` সাধারণ `except`-এর মতো একটিতে থামে না। দলে নানা ধরনের ভুল থাকলে **প্রতিটি** অংশ নিজের ভাগ পায়:

```python
try:
    raise ExceptionGroup("সিঙ্ক", [ValueError("দাম ভুল"), OSError("ডিস্ক ভরা"), ValueError("নাম খালি")])
except* ValueError as group:
    print("ডেটা:", [str(e) for e in group.exceptions])
except* OSError as group:
    print("যন্ত্র:", [str(e) for e in group.exceptions])
```

```text [আউটপুট]
ডেটা: ['দাম ভুল', 'নাম খালি']
যন্ত্র: ['ডিস্ক ভরা']
```

কেউ না ধরলে বাকি অংশ উপরে চলে যায়।

### ৫. নিজেকে দেখা: introspection

```python
import inspect

def greet(name: str, polite: bool = True) -> str:
    """নাম ধরে সম্ভাষণ জানায়।"""
    return f"হ্যালো {name}"

print(inspect.signature(greet))
print(inspect.getdoc(greet))
print([m for m in dir("") if m.startswith("is")][:3])
```

```text [আউটপুট]
(name: str, polite: bool = True) -> str
নাম ধরে সম্ভাষণ জানায়।
['isalnum', 'isalpha', 'isascii']
```

FastAPI ঠিক এভাবেই আপনার ফাংশনের hint পড়ে ইনপুট যাচাই আর ডকুমেন্ট বানায়। অচেনা কিছুর সামনে `dir(x)` ও `help(x)` হলো আপনার টর্চ।

### ৬. f-string-এর সাবধানী ভাই: t-string (3.14)

f-string সাথে সাথে লেখা বানিয়ে ফেলে, তাই কেউ নামের ঘরে HTML লিখলে আপনার পাতায় ঢুকে পড়ে। **t-string** লেখা বানায় না, টুকরোগুলো আলাদা রেখে দেয়, যেন আপনি আগে দেখে নিতে পারেন:

```python
from html import escape
from string.templatelib import Interpolation

def html(template):
    return "".join(
        escape(str(part.value)) if isinstance(part, Interpolation) else part
        for part in template
    )

name = "<script>চুরি()</script>"
print(html(t"<b>{name}</b>"))
print(type(t"{name}").__name__)
```

```text [আউটপুট]
<b>&lt;script&gt;চুরি()&lt;/script&gt;</b>
Template
```

আপনার লেখা `<b>` ঠিক আছে, বাইরে থেকে আসা অংশটুকু নিরীহ হয়ে গেছে। নিজে কম লিখবেন, তবে SQL ও HTML-এর লাইব্রেরিতে এটি দেখতে শুরু করবেন।

### ৭. কোন সংস্করণে কী

| সংস্করণ | মনে রাখার মতো |
| --- | --- |
| 3.10 | `match`, `int \| None` |
| 3.11 | গতি, পরিষ্কার error, `TaskGroup`, `tomllib` |
| 3.12 | `def f[T](...)`, `itertools.batched` |
| 3.13 | নতুন REPL, পরীক্ষামূলক GIL-ছাড়া build ও [JIT](./python-internals) |
| 3.14 | t-string (`t"..."`), [annotation দরকারের সময় হিসাব](./advanced-type-hints), GIL-ছাড়া build আনুষ্ঠানিকভাবে সমর্থিত, [`InterpreterPoolExecutor`](./concurrency) |

নতুন সংস্করণে যাওয়ার আগে **What's New** পাতা পড়ুন ও test চালান।

## বলুন তো, আউটপুট কী?

```python
data = {"type": "order"}
match data:
    case {"type": "order", "total": t}:
        print("দাম আছে")
    case {"type": "order"}:
        print("দাম নেই")
```

::: details উত্তর দেখুন
```text [আউটপুট]
দাম নেই
```
ডিকশনারির নকশায় লেখা চাবিগুলো **থাকতেই হবে**, বাড়তি থাকলে সমস্যা নেই। প্রথমটিতে `total` চাই, নেই।
:::

## সাধারণ ভুল

**১. নতুন দেখেই সবখানে বসানো।** সহকর্মী ও সার্ভারের Python কোন সংস্করণ? `requires-python` মিলিয়ে নিন।

**২. `match`-এ ধ্রুবকের নাম লেখা।** `case PAID:` তুলনা করে না, **যা আসে তাকেই** PAID নামে রাখে! বিন্দুসহ লিখুন: `case Status.PAID:`।

**৩. শেখা মানে শুধু পড়া।** পরের অংশটি সেই জন্যই।

## এরপর কোথায়?

৫৮টি অধ্যায় শেষ, অভিনন্দন! ভাষাটি এখন হাতে আছে। এবার **একটি** দিক বেছে গভীরে যান:

| যদি ভালো লাগে | পথ |
| --- | --- |
| ওয়েব, সার্ভিস | [Backend](/backend/) → [Django](/django/) বা [FastAPI](/fastapi/) → [Docker](/docker/) |
| AI, LLM | [AI Engineering](/ai-engineering/) |
| চাকরির ইন্টারভিউ | [DSA](/dsa/) → [System Design](/system-design/) |
| ডেটা | [Pandas](./data-processing) → SQL → পরিসংখ্যান → [Machine Learning](./machine-learning) |

যে পথেই যান, তিনটি অভ্যাস রাখুন:

1. **প্রতি মাসে একটি ছোট প্রজেক্ট শেষ করুন।** দশটি অর্ধেকের চেয়ে একটি শেষ করা ভালো।
2. **ভালো কোড পড়ুন।** `requests` বা `rich`-এর একটি ফাইল খুলে দেখুন, এখন বুঝবেন।
3. **কাউকে শেখান।** বোঝাতে পারলেই নিজের বোঝা পাকা।

## পাঁচ লাইনে সারাংশ

1. `:=` মান নাম দেয় ও সাথে সাথে ব্যবহার করে।
2. গঠন চিনতে `match`, নির্দিষ্ট মানে `Enum`।
3. অনেক ভুল একসাথে `ExceptionGroup`।
4. অচেনা কিছু চিনতে `dir`, `help`, `inspect`।
5. এক দিক বেছে, প্রজেক্ট করে এগোন।

## নিজেকে যাচাই করুন

**১. `Status` Enum না সাধারণ স্ট্রিং, পার্থক্য কোথায় টের পাবেন?**

::: details উত্তর
বানান ভুলে (সাথে সাথে error), editor-এ (নিজে নাম বলে দেয়), আর কোথায় কোথায় ব্যবহার হচ্ছে খুঁজতে।
:::

**২. পুরনো Stack Overflow উত্তর পেলে কী যাচাই করবেন?**

::: details উত্তর
তারিখ, নিচের নতুন উত্তর, আর অফিশিয়াল ডকুমেন্টে ওই ফাংশনের পাতায় নতুন কোনো পদ্ধতির কথা আছে কি না।
:::

## হাতে-কলমে

Part 1-এর আপনার প্রথম প্রজেক্টটি আবার খুলুন, নতুন করে লিখুন। দুটি পাশাপাশি রাখুন। পার্থক্যটুকুই আপনার শেখা।

## রিভিশন

- এই অধ্যায়ের কোন দুটি জিনিস কাল থেকেই ব্যবহার করবেন?
- `case PAID:` ফাঁদটি কী?
- আপনার পরের পথ কোনটি, প্রথম প্রজেক্ট কী?
