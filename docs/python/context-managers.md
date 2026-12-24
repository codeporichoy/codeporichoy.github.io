# ২৯. Context Manager (with)

> **এই অধ্যায় শেষে পারবেন:** "শুরু করলে শেষও করতে হবে" এমন কাজ নিরাপদে করতে, আর নিজের `with` বানাতে।
>
> **আগে জানা দরকার:** [Exception](./exceptions), [Generator](./iter-gen), [Decorator](./adv-decorators)

## গল্প দিয়ে শুরু

ডেটাবেসে একসাথে ১০টি সংযোগ খোলা যায়। কোড সংযোগ নেয়, কাজ করে, ফেরত দেয়। একদিন মাঝখানে একটি error হলো, ফেরত দেওয়ার লাইনটি আর চলল না। দশবার এমন হওয়ার পর পুরো সাইট বন্ধ: সব সংযোগ হাতে, কেউ ফেরত দেয়নি।

## সহজ করে ভাবুন: হোটেলের চাবি

ঢুকলে চাবি নেন (**enter**), বেরোলে ফেরত দেন (**exit**)। আপনি খুশি হয়ে বেরোন বা রাগ করে, চাবি ফেরত দিতেই হবে। `with` হলো দরজায় দাঁড়ানো কর্মী, যিনি চাবি না নিয়ে কাউকে বেরোতে দেন না।

## কোডে দেখি

### ১. with আসলে কী করে

```python
class Room:
    def __enter__(self):
        print("চাবি নিলাম")
        return "রুম ১০১"

    def __exit__(self, exc_type, exc, traceback):
        print("চাবি ফেরত")
        return False

with Room() as room:
    print("আছি:", room)

try:
    with Room():
        raise ValueError("এসি নষ্ট")
except ValueError as error:
    print("অভিযোগ:", error)
```

```text [আউটপুট]
চাবি নিলাম
আছি: রুম ১০১
চাবি ফেরত
চাবি নিলাম
চাবি ফেরত
অভিযোগ: এসি নষ্ট
```

- `__enter__` যা ফেরত দেয়, তাই `as`-এর পরের নামে বসে।
- Error হলেও `__exit__` চলে।
- `__exit__` থেকে `True` দিলে error গিলে ফেলা হয়। তাই প্রায় সবসময় `False` (বা কিছুই না)।

### ২. সহজ পথ: @contextmanager

```python
from contextlib import contextmanager

@contextmanager
def room(number):
    print("চাবি নিলাম", number)
    try:
        yield f"রুম {number}"
    finally:
        print("চাবি ফেরত", number)

with room(101) as r:
    print("আছি:", r)
```

```text [আউটপুট]
চাবি নিলাম 101
আছি: রুম 101
চাবি ফেরত 101
```

`yield`-এর আগের অংশ ঢোকা, পরের অংশ বেরোনো। এক জায়গায় পুরো গল্প। **`try/finally` বাদ দেবেন না**, নাহলে error হলে চাবি ফেরত হবে না।

### ৩. বাস্তব কাজ: সাময়িক বদল

```python
import os

@contextmanager
def env(name, value):
    old = os.environ.get(name)
    os.environ[name] = value
    try:
        yield
    finally:
        if old is None:
            del os.environ[name]
        else:
            os.environ[name] = old

with env("APP_MODE", "test"):
    print(os.environ["APP_MODE"])
print("APP_MODE" in os.environ)
```

```text [আউটপুট]
test
False
```

### ৪. তৈরি যা আছে

```python
from contextlib import suppress
from pathlib import Path
from tempfile import TemporaryDirectory

with suppress(FileNotFoundError):
    Path("nai.txt").unlink()

with TemporaryDirectory() as folder:
    (Path(folder) / "a.txt").write_text("কাজ")
    print(Path(folder).exists())
print(Path(folder).exists())
```

```text [আউটপুট]
True
False
```

আরও দেখবেন: `open()`, `threading.Lock()`, ডেটাবেসের transaction, `pytest.raises()`। একসাথে দুটিও চলে: `with open("a") as src, open("b", "w") as dst:`।

## বলুন তো, আউটপুট কী?

```python
@contextmanager
def risky():
    print("খুললাম")
    yield
    print("বন্ধ করলাম")

try:
    with risky():
        raise RuntimeError
except RuntimeError:
    print("ভুল")
```

::: details উত্তর দেখুন
```text [আউটপুট]
খুললাম
ভুল
```
"বন্ধ করলাম" আসেনি! error এসে পড়ে ঠিক `yield`-এর জায়গায়, তাই পরের লাইন চলে না। এ কারণেই `try/finally`।
:::

## সাধারণ ভুল

**১. `yield`-এর চারপাশে `try/finally` না দেওয়া।** উপরের ধাঁধা।

**২. `with`-এর বাইরে জিনিসটি ব্যবহার।** ব্লক শেষ মানে ফাইল বন্ধ: `ValueError: I/O operation on closed file`।

**৩. `__exit__` থেকে ভুলে `True`।** সব error অদৃশ্য হয়ে যায়।

**৪. একটি `@contextmanager` object দুবার ব্যবহার।** ভেতরে generator, একবারই চলে। প্রতিবার নতুন করে ডাকুন: `with room(101):`।

## পাঁচ লাইনে সারাংশ

1. `with` ঢোকা ও বেরোনোর কাজ জোড়ায় বাঁধে।
2. Error হলেও বেরোনোর কাজ হয়।
3. Class দিয়ে: `__enter__`, `__exit__`।
4. সহজে: `@contextmanager` + `try/yield/finally`।
5. "শেষে অবশ্যই করতে হবে" শুনলেই `with` ভাবুন।

## নিজেকে যাচাই করুন

**১. `with` কি `try/finally`-এর বদলি?**

::: details উত্তর
`with` হলো `try/finally`-কে নাম দিয়ে বারবার ব্যবহারযোগ্য করা। একবারের কাজে `try/finally`-ও ঠিক আছে।
:::

**২. টাকা এক অ্যাকাউন্ট থেকে আরেকটিতে যাবে। Transaction-এর `__exit__` কী করবে?**

::: details উত্তর
Error না হলে commit, error হলে rollback। `exc_type is None` দেখে বোঝা যায়।
:::

## হাতে-কলমে

`timer("নাম")` context manager লিখুন যা ব্লকের সময় দেখায়।

::: details সমাধান
```python
import time

@contextmanager
def timer(label):
    start = time.perf_counter()
    try:
        yield
    finally:
        print(f"{label}: {time.perf_counter() - start:.1f} সেকেন্ড")

with timer("ঘুম"):
    time.sleep(0.1)
```

```text [আউটপুট]
ঘুম: 0.1 সেকেন্ড
```
পুরো ফাংশন মাপতে decorator, কয়েকটি লাইন মাপতে context manager।
:::

## রিভিশন

- হোটেলের চাবির গল্পে `__enter__` ও `__exit__`?
- `@contextmanager`-এ `yield`-এর আগে ও পরে কী থাকে?
- `suppress` আর `except: pass` এর পার্থক্য কী? (ইঙ্গিত: কতটুকু চাপা পড়ে)
