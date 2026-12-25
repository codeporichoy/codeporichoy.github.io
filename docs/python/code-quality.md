# ৩৮. Code Quality: Ruff ও mypy

> **এই অধ্যায় শেষে পারবেন:** এমন কোড লিখতে যা অন্যরা (এবং ছয় মাস পরের আপনি) সহজে পড়তে পারে, আর একঘেয়ে যাচাই যন্ত্রের হাতে দিতে।
>
> **আগে জানা দরকার:** [ফাংশন](./functions), [Type Hint](./type-hints), [Testing](./testing)

## গল্প দিয়ে শুরু

ছয় মাস আগের একটি ফাইল খুললেন:

```python [চালাবেন না]
def f(l,x):
  r=[]
  for i in l:
      if i[2]>x and i[3]==1: r.append(i[0])
  return r
```

কে লিখেছে এটা? ... আপনি নিজেই।

## সহজ করে ভাবুন: গোছানো রান্নাঘর

রান্না এলোমেলো রান্নাঘরেও হয়। কিন্তু অন্য কেউ এসে লবণ খুঁজতে আধঘণ্টা। কোড **লেখা হয় একবার, পড়া হয় বহুবার**, তাই পাঠকের জন্য গোছান।

## কোডে দেখি

### ১. একই কোড, গোছানোর পর

```python
from dataclasses import dataclass

@dataclass
class Student:
    name: str
    marks: int
    is_active: bool

def active_students_above(students: list[Student], min_marks: int) -> list[str]:
    return [s.name for s in students if s.is_active and s.marks > min_marks]

students = [Student("রিনা", 91, True), Student("করিম", 95, False)]
print(active_students_above(students, 80))
```

```text [আউটপুট]
['রিনা']
```

কোনো comment নেই, তবু সব পরিষ্কার। **ভালো নামই সবচেয়ে ভালো comment।**

### ২. PEP 8: সবার এক নিয়ম

| জিনিস | নিয়ম |
| --- | --- |
| ভ্যারিয়েবল, ফাংশন | `snake_case` |
| Class | `PascalCase` |
| ধ্রুবক | `UPPER_CASE` |
| ভেতরের ফাঁকা | ৪ space, tab নয় |
| import | standard, তারপর ইনস্টল করা, তারপর নিজের |

মুখস্থ করার দরকার নেই, যন্ত্র করবে।

### ৩. যন্ত্রের হাতে দিন: ruff

```bash
python -m pip install ruff mypy
ruff format .        # সাজিয়ে দেয়
ruff check --fix .   # ভুল ও বাড়তি জিনিস ধরে
mypy .               # টাইপ মেলায়
```

`ruff` একাই পুরনো তিনটি টুলের (Black, Flake8, isort) কাজ করে, আর খুব দ্রুত। পুরনো প্রজেক্টে ওই নামগুলো দেখবেন।

`ruff` কী ধরে, একটি নমুনা:

```python [চালাবেন না]
import os

def greet(name):
    message = f"হ্যালো"
    return name
```

```text
F401 `os` imported but unused
F541 f-string without any placeholders
F841 Local variable `message` is assigned to but never used
```

তৃতীয়টি সত্যিকারের বাগ: `message` ফেরত দেওয়ার কথা ছিল!

### ৪. ভুলে যাওয়ার সুযোগ না রাখা: pre-commit

`.pre-commit-config.yaml` (`rev`-এ সাম্প্রতিক version বসান, অথবা `pre-commit autoupdate` চালান):

```yaml
repos:
  - repo: https://github.com/astral-sh/ruff-pre-commit
    rev: v0.14.0
    hooks:
      - id: ruff-check
        args: [--fix]
      - id: ruff-format
```

```bash
python -m pip install pre-commit
pre-commit install
```

এখন প্রতি commit-এর আগে নিজেই চলবে।

**CI (Continuous Integration)** হলো শেষ পাহারাদার: প্রতিটি push ও PR-এ GitHub নিজের পরিষ্কার কম্পিউটারে সব যাচাই চালায়। তাই "আমার কম্পিউটারে তো চলে" আর খাটে না। `.github/workflows/test.yml`:

```yaml
name: test
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        python-version: ["3.12", "3.14"]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: ${{ matrix.python-version }}
      - run: python -m pip install -r requirements.txt ruff mypy pytest
      - run: ruff check .
      - run: mypy .
      - run: pytest
```

`matrix` থাকায় দুটি Python সংস্করণে আলাদা করে চলে। `"3.12"` উদ্ধৃতি চিহ্নে লিখুন, নাহলে YAML `3.10`-কে `3.1` পড়ে। একটি ধাপ ব্যর্থ হলে PR-এ লাল চিহ্ন আসে।

### ৫. ছোট ফাংশন, আগে বেরিয়ে যাওয়া

```python
def shipping_cost(order):
    if not order["items"]:
        return 0
    if order["total"] > 1000:
        return 0
    return 60 if order["city"] == "Dhaka" else 120

print(shipping_cost({"items": ["চা"], "total": 200, "city": "Dhaka"}))
```

```text [আউটপুট]
60
```

বিশেষ অবস্থা আগে মিটিয়ে দিলে মূল কাজটি সোজা থাকে, `if`-এর ভেতরে `if` জমে না।

### ৬. SOLID, এক লাইনে করে

| অক্ষর | মানে | চেনার উপায় |
| --- | --- | --- |
| **S** | এক জিনিসের এক দায়িত্ব | বর্ণনায় "এবং" লাগছে? |
| **O** | নতুন ক্ষমতা যোগ হবে, পুরনোটা না বদলে | প্রতিবার `elif` যোগ হচ্ছে? |
| **L** | সন্তান অভিভাবকের জায়গায় চলবে | override করে error দিচ্ছেন? |
| **I** | ছোট ছোট interface | খালি method লিখতে হচ্ছে? |
| **D** | নির্দিষ্ট জিনিস নয়, ধারণার উপর নির্ভর | test-এ নকল বসানো যায় না? |

## বলুন তো, কোন comment-টি রাখবেন?

```python [চালাবেন না]
count += 1  # count এক বাড়াও
time.sleep(1)  # bKash API সেকেন্ডে একটির বেশি অনুরোধ নেয় না
```

::: details উত্তর দেখুন
দ্বিতীয়টি। প্রথমটি কোডের কথাই আবার বলে। দ্বিতীয়টি বলে **কেন**, যা কোড পড়ে জানা অসম্ভব, আর যা না জানলে কেউ লাইনটি "অপ্রয়োজনীয়" ভেবে মুছে দিত।
:::

## সাধারণ ভুল

**১. বেশি চালাক কোড।** এক লাইনে পাঁচ কাজ করা দক্ষতা নয়। সহজটি লিখুন।

**২. একবার মিললেই এক করা।** দুই জায়গায় একই তিন লাইন থাকলেই ফাংশন বানাতে হবে না। তারা কি **একই কারণে** বদলাবে? না হলে আলাদা থাকুক।

**৩. Test ছাড়া গোছানো।** আগে test, তারপর refactor। নাহলে ভাঙল কি না জানবেন কীভাবে?

**৪. গোছানো আর নতুন কাজ এক commit-এ।** পর্যালোচক কোনটি দেখবেন? আলাদা রাখুন।

## পাঁচ লাইনে সারাংশ

1. কোড লেখা একবার, পড়া বহুবার।
2. ভালো নাম > comment। Comment বলবে "কেন"।
3. সাজানো ও ভুল ধরা `ruff`, টাইপ `mypy`।
4. `pre-commit` ও CI-তে বসান, যাতে মনে রাখতে না হয়।
5. ছোট ফাংশন, আগে বেরিয়ে যাওয়া।

## নিজেকে যাচাই করুন

**১. `data`, `info`, `temp` নামগুলোর সমস্যা কী?**

::: details উত্তর
কিছুই বলে না। সব ভ্যারিয়েবলই তো data। `unpaid_orders` বলুন।
:::

**২. ফাংশনের parameter ৮টি। কী ইঙ্গিত?**

::: details উত্তর
হয় ফাংশনটি অনেক কাজ করছে, নয়তো কয়েকটি parameter মিলে আসলে একটি জিনিস (`dataclass`)।
:::

## হাতে-কলমে

আপনার সবচেয়ে পুরনো Python ফাইলটি নিন। (১) `ruff check` চালান। (২) তিনটি নাম ভালো করুন। (৩) সবচেয়ে বড় ফাংশনটি ভাগ করুন। প্রতিটির পর চালিয়ে দেখুন।

## রিভিশন

- "ভালো নামই সবচেয়ে ভালো comment" মানে কী?
- `ruff` আর `mypy` কে কী ধরে?
- কোন comment মূল্যবান?
