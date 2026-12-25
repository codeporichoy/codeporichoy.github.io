# ১৯. Exception: ভুল সামলানো

> **এই অধ্যায় শেষে পারবেন:** প্রত্যাশিত সমস্যায় প্রোগ্রামকে থামতে না দিতে, আর অপ্রত্যাশিত সমস্যা লুকিয়ে না ফেলতে।
>
> **আগে জানা দরকার:** [ফাংশন](./functions), [ফাইল](./file-handling)

## গল্প দিয়ে শুরু

১০,০০০ লাইনের একটি ফাইল প্রসেস হচ্ছে। ৯,৯৯৯ নম্বর লাইনে দামের জায়গায় লেখা "ফ্রি"। `int("ফ্রি")` আর প্রোগ্রাম বন্ধ। দুই ঘণ্টার কাজ শেষ মুহূর্তে শেষ। একটি খারাপ লাইনের জন্য সব থামা উচিত নয়, আবার চুপচাপ বাদ দেওয়াও ঠিক নয়।

## সহজ করে ভাবুন: সার্কাসের জাল

`try` হলো দড়ির উপর হাঁটা, `except` নিচের জাল। তবে জাল ঠিক সেখানেই পাতুন যেখানে পড়ার সম্ভাবনা, আর জানুন কী ধরতে পেতেছেন। পুরো শহরে জাল পাতলে কেউ পড়েছে কি না বোঝাই যায় না।

## কোডে দেখি

### ১. নির্দিষ্ট ভুল ধরা

```python
def parse_price(text):
    try:
        return int(text)
    except ValueError:
        print(f"বাদ দিলাম: {text!r}")
        return None

print([parse_price(t) for t in ["100", "ফ্রি", "50"]])
```

```text [আউটপুট]
বাদ দিলাম: 'ফ্রি'
[100, None, 50]
```

### ২. পুরো গঠন

```python
def divide(a, b):
    try:
        result = a / b
    except ZeroDivisionError:
        print("শূন্য দিয়ে ভাগ")
    else:
        print("ফল", result)
    finally:
        print("শেষ")

divide(6, 3)
divide(6, 0)
```

```text [আউটপুট]
ফল 2.0
শেষ
শূন্য দিয়ে ভাগ
শেষ
```

| অংশ | কখন চলে |
| --- | --- |
| `try` | সবসময় শুরু হয় |
| `except` | মিলে যাওয়া ভুল হলে |
| `else` | কোনো ভুল না হলে |
| `finally` | সবসময়, ভুল হোক বা না হোক |

### ৩. চেনা কিছু exception

| নাম | সাধারণ কারণ |
| --- | --- |
| `ValueError` | টাইপ ঠিক, মান ঠিক নয়: `int("abc")` |
| `TypeError` | ভুল টাইপ: `"a" + 1` |
| `KeyError`, `IndexError` | নেই এমন চাবি বা নম্বর |
| `FileNotFoundError` | ফাইল নেই |
| `AttributeError` | নেই এমন method, প্রায়ই `None`-এর উপর |

### ৪. নিজে ভুল জানানো: raise

```python
class InsufficientBalance(Exception):
    pass

def withdraw(balance, amount):
    if amount <= 0:
        raise ValueError("টাকার পরিমাণ ধনাত্মক হতে হবে")
    if amount > balance:
        raise InsufficientBalance(f"আছে {balance}, চাইলেন {amount}")
    return balance - amount

try:
    withdraw(500, 1000)
except InsufficientBalance as error:
    print("হলো না:", error)
```

```text [আউটপুট]
হলো না: আছে 500, চাইলেন 1000
```

`None` বা `-1` ফেরত দিলে কেউ না দেখেই এগিয়ে যেতে পারে। Exception উপেক্ষা করা যায় না। নিজের class বানালে যে ডাকছে সে ঠিক এই সমস্যাটিই আলাদা করে ধরতে পারে।

### ৫. আসল কারণ ধরে রাখা

```python
class ConfigError(Exception):
    pass

def load_port(config):
    try:
        return int(config["port"])
    except (KeyError, ValueError) as error:
        raise ConfigError("port ঠিক নেই") from error

try:
    load_port({"port": "abc"})
except ConfigError as error:
    print(error, "| কারণ:", type(error.__cause__).__name__)
```

```text [আউটপুট]
port ঠিক নেই | কারণ: ValueError
```

`from error` দিলে traceback-এ দুটোই থাকে: সহজ ব্যাখ্যা আর আসল কারণ।

### ৬. পথে পথে তথ্য জোড়া: add_note

ভুলটি যেখানে ঘটে সেখানে জানা থাকে না সেটি কোন ফাইলের কোন সারি। উপরে যাওয়ার পথে চিরকুট লাগিয়ে দিন (3.11 থেকে):

```python
def load(rows):
    for number, row in enumerate(rows, start=1):
        try:
            int(row)
        except ValueError as error:
            error.add_note(f"menu.csv, সারি {number}")
            raise

try:
    load(["10", "ফ্রি"])
except ValueError as error:
    print(error.__notes__)
```

```text [আউটপুট]
['menu.csv, সারি 2']
```

Traceback ছাপার সময় চিরকুটগুলো নিজে থেকেই নিচে আসে। Exception-এর ধরন বদলায় না, তাই যে `ValueError` ধরছে তার কিছু ভাঙে না। ধরন বদলাতে চাইলে `raise ... from`।

### ৭. থামানো নয়, সাবধান করা: warnings

কিছু ব্যাপার ভুল নয়, তবে জানানো দরকার, যেমন "এই ফাংশনটি আগামী বছর থাকবে না":

```python
import warnings

def old_price(amount):
    warnings.warn("old_price বাদ যাবে, price নিন", DeprecationWarning, stacklevel=2)
    return amount

with warnings.catch_warnings(record=True) as seen:
    warnings.simplefilter("always")
    print(old_price(50))
print(seen[0].category.__name__, "|", seen[0].message)
```

```text [আউটপুট]
50
DeprecationWarning | old_price বাদ যাবে, price নিন
```

কাজ থামেনি, খবরও পৌঁছেছে। `stacklevel=2` বলে দোষ দেখাও **যে ডেকেছে** তার লাইনে। 3.13 থেকে একই কাজ এক লাইনে: `@warnings.deprecated("price নিন")`।

`DeprecationWarning` সাধারণত লুকানো থাকে, pytest দেখায়। আপগ্রেডের আগে `python -W error app.py` চালান: প্রতিটি warning তখন error, কোথায় বদলাতে হবে সব বেরিয়ে আসে।

## বলুন তো, আউটপুট কী?

```python
def test():
    try:
        return "try"
    finally:
        print("finally")

print(test())
```

::: details উত্তর দেখুন
```text [আউটপুট]
finally
try
```
`return` ফল ঠিক করে ফেলেছে, কিন্তু বেরোনোর আগে `finally` চলবেই। এ কারণেই পরিষ্কারের কাজ সেখানে রাখা নিরাপদ।
:::

## সাধারণ ভুল

**১. সব গিলে ফেলা।**

```python [চালাবেন না]
try:
    save_order(order)
except:
    pass
```

অর্ডার হারাল, কেউ জানল না। এর ভেতরে বানান ভুলের `NameError`-ও লুকিয়ে যায়। এমনকি `Ctrl+C`-ও আটকায়। নির্দিষ্ট exception ধরুন, আর অন্তত log করুন।

**২. বিশাল `try`।** ৩০ লাইন ভেতরে থাকলে কোন লাইনের ভুল ধরলেন বোঝা যায় না। শুধু ঝুঁকির লাইনটি রাখুন, বাকি `else`-এ।

**৩. চওড়া জাল আগে।** `except Exception` আগে লিখলে নিচের `except ValueError` কখনো চলে না। নির্দিষ্টটি আগে।

**৪. ধরে কিছু না করা।** সমাধান জানা না থাকলে ধরবেন না। উপরে যেতে দিন, সেখানে হয়তো কেউ জানে।

## পাঁচ লাইনে সারাংশ

1. শুধু সেই ভুল ধরুন যা সামলাতে জানেন।
2. `try` ছোট রাখুন।
3. `else` ভুল না হলে, `finally` সবসময়।
4. সমস্যা জানাতে `raise`, অর্থবহ বার্তাসহ।
5. খালি `except: pass` কখনো নয়; বাড়তি তথ্য দিতে `add_note`।

## নিজেকে যাচাই করুন

**১. ফাইল আছে কি না `if` দিয়ে দেখে খোলা, না `try` দিয়ে খোলা?**

::: details উত্তর
`try` বেশি নির্ভরযোগ্য। দেখা আর খোলার মাঝখানেও ফাইলটি মুছে যেতে পারে।
:::

**২. `raise` একা লিখলে কী হয়?**

::: details উত্তর
`except`-এর ভেতরে লিখলে ধরা exception-টিই আবার উপরে পাঠায়। log করে ছেড়ে দিতে কাজে লাগে।
:::

## হাতে-কলমে

গল্পের সমাধান লিখুন: `["চা,10", "কেক,ফ্রি", "বিস্কুট"]` থেকে ঠিক লাইনগুলোর মোট, আর ভুল লাইনগুলো নম্বর ও কারণসহ দেখান।

::: details সমাধান
```python
lines = ["চা,10", "কেক,ফ্রি", "বিস্কুট"]
total, errors = 0, []

for number, line in enumerate(lines, start=1):
    try:
        name, price = line.split(",")
        total += int(price)
    except ValueError as error:
        errors.append((number, line, type(error).__name__))

print(total)
print(errors)
```

```text [আউটপুট]
10
[(2, 'কেক,ফ্রি', 'ValueError'), (3, 'বিস্কুট', 'ValueError')]
```
কাজ থামেনি, আবার কিছু লুকানোও হয়নি।
:::

## রিভিশন

- সার্কাসের জাল কোথায় পাতবেন, কোথায় নয়?
- `else` আর `finally` এর পার্থক্য?
- `except: pass` কেন বিপজ্জনক?
