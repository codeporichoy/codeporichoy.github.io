# ২৯. Decorator: Function সাজানো

> **এই অধ্যায় শেষে পারবেন:** ফাংশনের ভেতরে হাত না দিয়ে তাতে নতুন ক্ষমতা যোগ করতে, আর `@` চিহ্নের রহস্য বুঝতে।
>
> **আগে জানা দরকার:** [ক্লোজার](./advanced-functions), [ফাংশনে \*args ও \*\*kwargs](./functions)

## গল্প দিয়ে শুরু

ওয়েবসাইট ধীর। কোন ফাংশন কত সময় নেয় দেখতে হবে। ৩০টি ফাংশনের প্রতিটির শুরুতে ও শেষে সময় মাপার কোড বসাবেন? আর কাজ শেষে ৩০ জায়গা থেকে মুছবেন? Decorator-এ লাগে প্রতিটির মাথায় একটি শব্দ: `@timed`।

## সহজ করে ভাবুন: উপহারের মোড়ক

উপহার একই থাকে, মোড়ক বাড়তি কিছু যোগ করে। Decorator একটি ফাংশন নেয়, মোড়কে ভরে, মোড়ানো ফাংশনটি ফেরত দেয়।

```mermaid
sequenceDiagram
    participant U as আপনি
    participant W as মোড়ক (wrapper)
    participant F as আসল ফাংশন
    U->>W: tea(2)
    Note over W: আগে কিছু
    W->>F: tea(2)
    F-->>W: ফল
    Note over W: পরে কিছু
    W-->>U: ফল
```

## কোডে দেখি

### ১. ধাপে ধাপে, @ ছাড়া

```python
def announce(func):
    def wrapper():
        print("শুরু")
        func()
        print("শেষ")
    return wrapper

def greet():
    print("হ্যালো")

greet = announce(greet)
greet()
```

```text [আউটপুট]
শুরু
হ্যালো
শেষ
```

`@announce` ঠিক এই লাইনটিরই ছোট রূপ: `greet = announce(greet)`। আর কোনো জাদু নেই।

### ২. যেকোনো ফাংশনের জন্য: মূল ছাঁচ

```python
from functools import wraps

def logged(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        result = func(*args, **kwargs)
        print(f"{func.__name__}{args} = {result}")
        return result
    return wrapper

@logged
def add(a, b):
    """দুটি সংখ্যা যোগ করে।"""
    return a + b

add(2, 3)
print(add.__name__, "|", add.__doc__)
```

```text [আউটপুট]
add(2, 3) = 5
add | দুটি সংখ্যা যোগ করে।
```

তিনটি জিনিস মনে রাখুন:

1. `*args, **kwargs`: যেকোনো argument যেন পার হয়।
2. `return result`: আসল ফল ফেরত দিতে ভুলবেন না।
3. `@wraps(func)`: নাম ও docstring বাঁচিয়ে রাখে। না দিলে `add.__name__` হয়ে যেত `wrapper`।

### ৩. Argument-সহ decorator

```python
def retry(times):
    def decorator(func):
        @wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except ConnectionError:
                    print(f"চেষ্টা {attempt} ব্যর্থ")
                    if attempt == times:
                        raise
        return wrapper
    return decorator

replies = iter([ConnectionError(), "ডেটা পেলাম"])

@retry(times=3)
def fetch():
    reply = next(replies)
    if isinstance(reply, Exception):
        raise reply
    return reply

print(fetch())
```

```text [আউটপুট]
চেষ্টা 1 ব্যর্থ
ডেটা পেলাম
```

তিন স্তর কেন? `retry(3)` আগে চলে এবং একটি decorator **বানিয়ে দেয়**, তারপর সেটি `fetch`-কে মোড়ে। অর্থাৎ `fetch = retry(3)(fetch)`।

### ৪. তৈরি decorator, যা রোজ দেখবেন

| Decorator | কাজ |
| --- | --- |
| `@property`, `@classmethod` | [আগের Part-এ](./oop-advanced) দেখেছেন |
| `@functools.cache` | একই argument-এ আগের ফল |
| `@dataclass` | class-এ method বসিয়ে দেয় |
| `@app.get("/users")` | FastAPI, Flask-এ URL-এর সাথে ফাংশন জোড়া |
| `@pytest.fixture` | test-এর প্রস্তুতি |

`@dataclass` দেখায় যে class-ও মোড়ানো যায়: decorator class নেয়, বাড়তি জিনিস বসিয়ে ফেরত দেয়।

## বলুন তো, আউটপুট কী?

```python
def star(func):
    @wraps(func)
    def wrapper():
        return "*" + func() + "*"
    return wrapper

def dash(func):
    @wraps(func)
    def wrapper():
        return "-" + func() + "-"
    return wrapper

@star
@dash
def word():
    return "চা"

print(word())
```

::: details উত্তর দেখুন
```text [আউটপুট]
*-চা-*
```
**নিচেরটি আগে মোড়ে**: `star(dash(word))`। মোড়ক খোলার সময় বাইরেরটি আগে হাতে আসে।
:::

## সাধারণ ভুল

**১. `return` ভুলে যাওয়া।** wrapper ফল ফেরত না দিলে সব ফাংশন হঠাৎ `None` দেয়।

**২. Argument-ওয়ালা decorator ব্র্যাকেট ছাড়া।** `@retry` লিখলে `times`-এর জায়গায় ফাংশনটি ঢুকে যায়, আর অদ্ভুত error আসে। `@retry(times=3)`।

**৩. কোড কখন চলে গুলিয়ে ফেলা।** `decorator(func)`-এর ভেতরের কোড চলে `def` পড়ার সময়, একবার। `wrapper`-এর ভেতরেরটি প্রতি ডাকে।

**৪. `async` ফাংশনে সাধারণ wrapper।** `func()` তখন ফল নয়, coroutine দেয়। wrapper-ও `async def` করে `await func(...)` লিখুন।

## পাঁচ লাইনে সারাংশ

1. `@d` মানে `f = d(f)`।
2. ছাঁচ: `@wraps(func)`, `*args, **kwargs`, `return result`।
3. Argument চাইলে আরেক স্তর বাইরে।
4. একাধিক হলে নিচেরটি আগে মোড়ে।
5. একই আগে-পরের কাজ অনেক ফাংশনে লাগলে decorator।

## নিজেকে যাচাই করুন

**১. Decorator-এর ভেতরের `wrapper` কীভাবে `func`-কে মনে রাখে?**

::: details উত্তর
Closure। ১৪ নম্বর অধ্যায়ের `make_discount`-এর মতোই।
:::

**২. Login যাচাইয়ে decorator কেন মানায়?**

::: details উত্তর
অনেক পাতায় একই "আগে দেখো" কাজ। আর `@login_required` দেখেই বোঝা যায় কোন পাতা সুরক্ষিত।
:::

## হাতে-কলমে

গল্পের `@timed` লিখুন, যা নাম ও সময় দেখায়। `time.perf_counter()` নিন।

::: details সমাধান
```python
import time

def timed(func):
    @wraps(func)
    def wrapper(*args, **kwargs):
        start = time.perf_counter()
        try:
            return func(*args, **kwargs)
        finally:
            seconds = time.perf_counter() - start
            print(f"{func.__name__}: {seconds:.1f} সেকেন্ড")
    return wrapper

@timed
def slow():
    time.sleep(0.2)
    return "শেষ"

print(slow())
```

```text [আউটপুট]
slow: 0.2 সেকেন্ড
শেষ
```
`finally` থাকায় ফাংশনে error হলেও সময় দেখা যায়।
:::

## রিভিশন

- `@` ছাড়া একটি decorator প্রয়োগ করুন।
- মূল ছাঁচটি না দেখে লিখুন।
- `retry(3)`-এ তিন স্তর কেন?
