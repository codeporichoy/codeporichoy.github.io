# ১৪. Lambda ও Closure

> **এই অধ্যায় শেষে পারবেন:** ফাংশনকে সাধারণ মানের মতো পাঠাতে, মনে রাখতে পারে এমন ফাংশন বানাতে, আর নিজেকে ডাকা ফাংশন লিখতে।
>
> **আগে জানা দরকার:** [ফাংশন](./functions), [কমপ্রিহেনশন](./comprehensions)

## গল্প দিয়ে শুরু

পণ্যের তালিকা কখনো দাম দিয়ে সাজাতে হয়, কখনো নাম, কখনো রেটিং দিয়ে। প্রতিটির জন্য আলাদা সাজানোর কোড? না। সাজানোর কোড একটিই, শুধু **"কী দেখে সাজাব"** সেই নিয়মটি বাইরে থেকে পাঠানো হয়। আর সেই নিয়মটি নিজেই একটি ফাংশন।

## সহজ করে ভাবুন: রেসিপির কার্ড

ফাংশন হলো রেসিপির কার্ড। কার্ড আপনি রান্না করতে পারেন (`f()`), আবার কার্ডটি **অন্যের হাতে দিতেও** পারেন (`f`)। Python-এ ফাংশনও একটি মান: ভ্যারিয়েবলে রাখা যায়, লিস্টে রাখা যায়, পাঠানো যায়।

## কোডে দেখি

### ১. ফাংশন পাঠানো, আর lambda

```python
products = [("চা", 10), ("কেক", 120), ("বিস্কুট", 25)]

def by_price(product):
    return product[1]

print(sorted(products, key=by_price))
print(max(products, key=lambda p: p[1]))
```

```text [আউটপুট]
[('চা', 10), ('বিস্কুট', 25), ('কেক', 120)]
('কেক', 120)
```

`lambda p: p[1]` হলো নামহীন এক লাইনের ফাংশন, `by_price`-এর মতোই। একবার ব্যবহারের ছোট নিয়মে ভালো। নাম দিতে হলে `def` লিখুন।

### ২. map, filter, reduce

```python
from functools import reduce

numbers = [1, 2, 3, 4]
print(list(map(lambda n: n * 10, numbers)))
print(list(filter(lambda n: n % 2 == 0, numbers)))
print(reduce(lambda a, b: a * b, numbers))
```

```text [আউটপুট]
[10, 20, 30, 40]
[2, 4]
24
```

`map` সবাইকে বদলায়, `filter` বাছাই করে, `reduce` সবাইকে মিলিয়ে এক করে। প্রথম দুটির কাজ কমপ্রিহেনশনে সাধারণত বেশি পরিষ্কার: `[n * 10 for n in numbers]`।

### ৩. Closure: মনে রাখা ফাংশন

```python
def make_discount(percent):
    def apply(price):
        return price * (100 - percent) / 100
    return apply

eid = make_discount(20)
student = make_discount(10)
print(eid(500), student(500))
```

```text [আউটপুট]
400.0 450.0
```

`make_discount` শেষ হয়ে গেছে, তবু `eid` মনে রেখেছে `percent` ছিল ২০। ভেতরের ফাংশন জন্মের সময়ের পরিবেশ সাথে নিয়ে যায়। একেই বলে **closure**।

বাইরের মান বদলাতে চাইলে `nonlocal`:

```python
def make_counter():
    count = 0
    def step():
        nonlocal count
        count += 1
        return count
    return step

token = make_counter()
token()
print(token())
```

```text [আউটপুট]
2
```

[Decorator](./adv-decorators) পুরোটাই closure-এর উপর দাঁড়িয়ে।

### ৪. Recursion: নিজেকে ডাকা

ফোল্ডারের ভেতরে ফোল্ডার, তার ভেতরে আরও। কত গভীর, আগে জানা নেই। সমস্যাটি নিজের ভেতরেই নিজের ছোট রূপ রাখে।

```python
def total_size(folder):
    size = 0
    for item in folder:
        if isinstance(item, list):
            size += total_size(item)
        else:
            size += item
    return size

print(total_size([10, [20, 30, [5]], 1]))
```

```text [আউটপুট]
66
```

দুটি জিনিস লাগবেই:

1. **থামার শর্ত:** যখন আর ছোট করার কিছু নেই (এখানে সাধারণ সংখ্যা)।
2. **ছোট হওয়া:** প্রতি ডাকে সমস্যাটি আগের চেয়ে ছোট।

## বলুন তো, আউটপুট কী?

```python
functions = []
for i in range(3):
    functions.append(lambda: i)

print([f() for f in functions])
```

::: details উত্তর দেখুন
```text [আউটপুট]
[2, 2, 2]
```
closure `i`-এর **মান** নয়, `i` **নামটি** মনে রাখে। ডাকার সময় `i` হয়ে গেছে ২। তখনকার মান ধরে রাখতে: `lambda i=i: i`।
:::

## সাধারণ ভুল

**১. থামার শর্ত নেই।**

```python
def forever(n):
    return forever(n + 1)

try:
    forever(0)
except RecursionError:
    print("RecursionError: বেশি গভীর")
```

```text [আউটপুট]
RecursionError: বেশি গভীর
```

Python ডিফল্টে প্রায় ১০০০ স্তরে থামিয়ে দেয়। শুধু গোনার কাজে লুপ নিন, গাছের মতো গঠনে recursion।

**২. ফাংশন পাঠানোর জায়গায় ডেকে ফেলা।** `sorted(x, key=by_price())` ভুল, `key=by_price` ঠিক। কার্ড দিন, রান্না নয়।

**৩. একই হিসাব বারবার।** সরল recursive fibonacci `fib(35)`-এ কোটি বার ডাকে। `functools.cache` বসালে প্রতিটি একবার:

```python
from functools import cache

@cache
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(80))
```

```text [আউটপুট]
23416728348467685
```

**৪. `nonlocal` ভোলা।**

```python
def make_counter():
    count = 0
    def step():
        count += 1
        return count
    return step

try:
    make_counter()()
except UnboundLocalError as error:
    print(type(error).__name__)
```

```text [আউটপুট]
UnboundLocalError
```

ফাংশনের ভেতরে কোথাও `count = ...` থাকলে Python পুরো ফাংশনে `count`-কে **ভেতরের** নাম ধরে, আর তার তো এখনো মান নেই। শুধু পড়তে, বা `list.append` করতে `nonlocal` লাগে না; লাগে নামে নতুন মান বসাতে। নাম খোঁজার ক্রম: ভেতর → ঘিরে থাকা ফাংশন → ফাইল (`global`) → Python-এর নিজের নাম। মনে রাখুন **LEGB**: Local, Enclosing, Global, Built-in।

## পাঁচ লাইনে সারাংশ

1. ফাংশনও একটি মান, পাঠানো ও রাখা যায়।
2. `lambda` ছোট, একবারের, নামহীন ফাংশন।
3. Closure জন্মের সময়ের নামগুলো মনে রাখে।
4. Recursion-এ থামার শর্ত ও ছোট হওয়া, দুটোই চাই।
5. বারবার একই হিসাব হলে `@cache`।

## নিজেকে যাচাই করুন

**১. শব্দগুলো শেষ অক্ষর দেখে সাজাবেন কীভাবে?**

::: details উত্তর
`sorted(words, key=lambda w: w[-1])`
:::

**২. ৫! (factorial) recursion-এ থামার শর্ত কী?**

::: details উত্তর
`n <= 1` হলে ১ ফেরত। নাহলে `n * factorial(n - 1)`।
:::

## হাতে-কলমে

`flatten` লিখুন যা যেকোনো গভীরতার লিস্টকে সমান করে: `[1, [2, [3]], 4]` থেকে `[1, 2, 3, 4]`।

::: details সমাধান
```python
def flatten(items):
    result = []
    for item in items:
        if isinstance(item, list):
            result.extend(flatten(item))
        else:
            result.append(item)
    return result

print(flatten([1, [2, [3]], 4]))
```

```text [আউটপুট]
[1, 2, 3, 4]
```
:::

## রিভিশন

- `f` আর `f()` এর পার্থক্য রেসিপির কার্ড দিয়ে বলুন।
- `eid` কীভাবে ২০ মনে রাখল?
- Recursion-এর দুটি শর্ত কী?
