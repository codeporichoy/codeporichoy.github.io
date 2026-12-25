# ৩৬. Testing: pytest

> **এই অধ্যায় শেষে পারবেন:** এমন কোড লিখতে যা বদলানোর পর এক কমান্ডেই জানা যায় কিছু ভাঙল কি না।
>
> **আগে জানা দরকার:** [ফাংশন](./functions), [Exception](./exceptions), [venv ও pip](./venv)

## গল্প দিয়ে শুরু

শুক্রবার বিকেলে ছাড়ের হিসাবে ছোট একটি বদল। ছাড় ঠিক কাজ করছে। কিন্তু সেই একই ফাংশন ডেলিভারিও ব্যবহার করত, আর সেটি ভেঙে গেছে। জানা গেল রবিবার, ৪০০ ভুল বিলের পর। একটি test থাকলে জানা যেত ২ সেকেন্ডে।

## সহজ করে ভাবুন: ধোঁয়া সতর্কযন্ত্র

যন্ত্রটি আগুন নেভায় না, কিন্তু রাতে আপনি ঘুমালেও পাহারা দেয়। Test-ও তাই: একবার লাগান, তারপর প্রতিটি বদলে সে নিজেই পাহারা দেয়।

## কোডে দেখি

### ১. প্রথম test

```bash
python -m pip install pytest
```

`pricing.py`:

```python
def final_price(price, percent):
    if not 0 <= percent <= 100:
        raise ValueError("ছাড় ০ থেকে ১০০ এর মধ্যে হবে")
    return price * (100 - percent) / 100
```

`test_pricing.py`:

```python [চালাবেন না]
import pytest
from pricing import final_price

def test_applies_discount():
    assert final_price(200, 10) == 180

def test_rejects_discount_over_100():
    with pytest.raises(ValueError):
        final_price(200, 150)
```

```bash
pytest
```

```text
test_pricing.py ..                                     [100%]
===================== 2 passed in 0.01s =====================
```

নিয়ম দুটি: ফাইলের নাম `test_` দিয়ে শুরু, ফাংশনের নামও। আর নাম পড়েই যেন বোঝা যায় কোন আচরণ যাচাই হচ্ছে।

### ২. তিন ধাপের গঠন

```python
def test_total_ignores_items_out_of_stock():
    # সাজাও
    cart = [{"price": 100, "stock": 2}, {"price": 50, "stock": 0}]
    # করো
    total = sum(item["price"] for item in cart if item["stock"] > 0)
    # মেলাও
    assert total == 100

test_total_ignores_items_out_of_stock()
print("পাস")
```

```text [আউটপুট]
পাস
```

ইংরেজিতে **Arrange, Act, Assert**। এক test-এ একটি আচরণ।

### ৩. অনেক ইনপুট, এক test

```python [চালাবেন না]
@pytest.mark.parametrize("price, percent, expected", [
    (200, 10, 180),
    (200, 0, 200),      # কিনারা: ছাড় নেই
    (200, 100, 0),      # কিনারা: পুরো ছাড়
    (0, 50, 0),
])
def test_final_price(price, percent, expected):
    assert final_price(price, percent) == expected
```

চারটি আলাদা test হিসেবে গোনা হয়, একটি ভাঙলে কোনটি তা স্পষ্ট দেখায়।

**কোন ইনপুট বাছবেন?** সাধারণ একটি, কিনারাগুলো (০, খালি, সর্বোচ্চ), আর ভুল ইনপুট। বাগ থাকে কিনারায়।

### ৪. Fixture: প্রস্তুতি একবার লেখা

```python [চালাবেন না]
@pytest.fixture
def cart():
    return Cart(items=["চা", "কেক"])

def test_remove(cart):
    cart.remove("চা")
    assert cart.items == ["কেক"]

def test_saves_to_file(cart, tmp_path):
    cart.save(tmp_path / "cart.json")
    assert (tmp_path / "cart.json").exists()
```

Parameter-এ নাম লিখলেই pytest এনে দেয়। প্রতিটি test **নতুন** `cart` পায়, তাই একটি আরেকটিকে নষ্ট করে না। `tmp_path` pytest-এর নিজের: পরিষ্কার অস্থায়ী ফোল্ডার।

### ৫. বাইরের জগৎ নকল করা

Test-এ সত্যিকারের SMS পাঠাবেন না। নকল পাঠান:

```python
from unittest.mock import Mock

def notify(sms, phone):
    if not phone.startswith("01"):
        return False
    sms.send(phone, "অর্ডার হয়েছে")
    return True

sms = Mock()
assert notify(sms, "0171") is True
sms.send.assert_called_once_with("0171", "অর্ডার হয়েছে")
assert notify(sms, "999") is False
print(sms.send.call_count)
```

```text [আউটপুট]
1
```

`sms` বাইরে থেকে দেওয়া হয়েছে বলেই নকল বসানো এত সহজ। Test করা কঠিন হলে প্রায়ই নকশাটিই বদলানো দরকার।

**নকলকে শেখানো:** `return_value` বলে কী ফেরত দেবে, `side_effect` বলে পরপর কী ঘটবে, error-ও হতে পারে:

```python
api = Mock()
api.rate.side_effect = [ConnectionError("নেট নেই"), 122.5]

def get_rate(api, tries=3):
    for _ in range(tries):
        try:
            return api.rate()
        except ConnectionError:
            continue
    return None

print(get_rate(api), api.rate.call_count)
```

```text [আউটপুট]
122.5 2
```

**বাইরে থেকে দেওয়ার উপায় না থাকলে** `patch` কিছুক্ষণের জন্য আসলটি সরিয়ে নকল বসায়, শেষে ফিরিয়ে দেয়:

```python
import random
from unittest.mock import patch

def roll():
    return "জিতেছেন" if random.randint(1, 6) == 6 else "আবার চেষ্টা"

with patch("random.randint", return_value=6) as fake:
    print(roll())
fake.assert_called_once_with(1, 6)
```

```text [আউটপুট]
জিতেছেন
```

সবচেয়ে সাধারণ ভুল: যেখানে জিনিসটি **ব্যবহার** হয় সেখানে patch করুন, যেখানে তৈরি সেখানে নয়। `shop.py`-তে `from random import randint` লেখা থাকলে লিখতে হবে `patch("shop.randint")`।

আর `Mock()` যেকোনো নামেই সাড়া দেয়, `sms.sned(...)`-ও! `Mock(spec=SmsClient)` দিলে আসল class-এ যা নেই তা ডাকলে error আসে।

### ৬. সাথে আসা unittest

Python-এ `unittest` ইনস্টল ছাড়াই আছে, পুরনো প্রজেক্টে দেখবেন: `class TestX(unittest.TestCase)` ও `self.assertEqual(a, b)`। pytest এগুলোও চালাতে পারে।

### ৭. উদাহরণই যখন test: doctest

Docstring-এর উদাহরণ পুরোনো হয়ে গেলে পাঠক ঠকেন। `doctest` সেগুলো চালিয়ে মিলিয়ে দেখে:

```python
import doctest

def add_vat(price):
    """১৫% ভ্যাট যোগ করে।

    >>> add_vat(100)
    115.0
    >>> add_vat(0)
    1.0
    """
    return price * 115 / 100

finder = doctest.DocTestFinder()
runner = doctest.DocTestRunner(verbose=False)
for case in finder.find(add_vat, "add_vat", globs={"add_vat": add_vat}):
    result = runner.run(case, out=lambda text: None)
print(result.attempted, result.failed)
```

```text [আউটপুট]
2 1
```

দ্বিতীয় উদাহরণটি ভুল লেখা, ধরা পড়েছে। বাস্তবে এত কিছু লাগে না: `python -m doctest price.py`, অথবা `pytest --doctest-modules`। ডকুমেন্ট সত্যি রাখতে দারুণ, তবে আসল test-এর বিকল্প নয়।

### ৮. কোন লাইন কখনো চলেনি: coverage

```bash
python -m pip install pytest-cov hypothesis
pytest --cov=pricing --cov-report=term-missing
```

শুধু `test_applies_discount` থাকলে:

```text
Name         Stmts   Miss  Cover   Missing
------------------------------------------
pricing.py       4      1    75%   3
```

৩ নম্বর লাইন, অর্থাৎ `raise ValueError`, কোনো test-এ চলেনি। Coverage দিয়ে **ফাঁক খুঁজুন**, সংখ্যার পেছনে ছুটবেন না। ১০০% বানাতে গিয়ে অর্থহীন test লেখা হয়।

### ৯. ইনপুট বাছুক যন্ত্র: Hypothesis

আপনি যে ইনপুট ভাবেননি, বাগ সেখানেই। **Property-based testing**-এ আপনি বলেন কোন কথাটি **সবসময়** সত্য হবে, আর Hypothesis শত শত ইনপুট দিয়ে তা ভাঙার চেষ্টা করে।

বিল ভাগ করার ফাংশন, দেখতে ঠিকই লাগে:

```python [চালাবেন না]
def split_bill(total, people):
    return [total // people] * people
```

```python [চালাবেন না]
from hypothesis import given, strategies as st

@given(st.integers(min_value=0), st.integers(min_value=1, max_value=20))
def test_nothing_is_lost(total, people):
    assert sum(split_bill(total, people)) == total
```

```text
E       Failing test case: test_nothing_is_lost(
E           total=1,
E           people=2,
E       )
```

ভাগশেষের টাকা হারিয়ে যাচ্ছে! শুধু ভুলই ধরেনি, সবচেয়ে **ছোট** উদাহরণটি বের করে দিয়েছে। ঠিক করা সংস্করণ:

```python
def split_bill(total, people):
    share, extra = divmod(total, people)
    return [share + 1] * extra + [share] * (people - extra)

print(split_bill(100, 3), sum(split_bill(100, 3)))
```

```text [আউটপুট]
[34, 33, 33] 100
```

"সবসময় সত্য" কথা খোঁজার সহজ জায়গা: রেখে আবার পড়লে একই ফেরত আসে, সাজানোর পর সংখ্যা কমে না, ভাগের যোগফল মোটের সমান।

## বলুন তো, এই test-এর সমস্যা কী?

```python [চালাবেন না]
def test_final_price():
    result = final_price(200, 10)
    assert result == 200 * (100 - 10) / 100
```

::: details উত্তর দেখুন
Test-এ একই সূত্র কপি করা হয়েছে। সূত্রই ভুল হলে দুটোই একসাথে ভুল, আর test তবু পাস! প্রত্যাশিত মান হাতে হিসাব করে লিখুন: `== 180`।
:::

## সাধারণ ভুল

**১. বাগ ঠিক করে test না লেখা।** নিয়ম: আগে এমন test লিখুন যা **ফেল করে**, তারপর ঠিক করুন। বাগটি আর ফিরতে পারবে না।

**২. একটি test আরেকটির উপর নির্ভর।** একা চালালে ফেল, একসাথে চালালে পাস। প্রতিটি যেন নিজে দাঁড়াতে পারে।

**৩. ভেতরের কাজ test করা।** "`_helper` ডাকা হয়েছে কি না" নয়, "ফল ঠিক কি না" দেখুন। নাহলে কোড গোছালেই test ভাঙে।

**৪. `float` সরাসরি `==`।** `assert 0.1 + 0.2 == 0.3` ফেল করে। `pytest.approx(0.3)` নিন।

## পাঁচ লাইনে সারাংশ

1. `test_*.py`, `def test_...`, `assert`, তারপর `pytest`।
2. সাজাও, করো, মেলাও।
3. কিনারার ইনপুট `parametrize` দিয়ে।
4. প্রস্তুতি `fixture`-এ, বাইরের জগৎ নকল।
5. প্রতিটি বাগের জন্য একটি test।

## নিজেকে যাচাই করুন

**১. Unit test আর integration test?**

::: details উত্তর
Unit: একটি ছোট অংশ একা, দ্রুত। Integration: কয়েকটি অংশ একসাথে (যেমন সত্যিকারের ডেটাবেসসহ), ধীর কিন্তু জোড়ার ভুল ধরে। বেশি unit, কিছু integration।
:::

**২. ১০০% coverage মানে কি বাগ নেই?**

::: details উত্তর
না। মানে প্রতিটি লাইন অন্তত একবার চলেছে, ফল ঠিক ছিল কি না তা নয়।
:::

## হাতে-কলমে

`slugify("  Hello, World!  ")` → `"hello-world"`। আগে ৪টি test লিখুন, তারপর ফাংশন।

::: details সমাধান
```python
import re

def slugify(text):
    return "-".join(re.findall(r"[a-z0-9]+", text.lower()))

cases = {"  Hello, World!  ": "hello-world", "a--b": "a-b", "": "", "Python 3": "python-3"}
for text, expected in cases.items():
    assert slugify(text) == expected
print("৪টিই পাস")
```

```text [আউটপুট]
৪টিই পাস
```
আগে test লিখলে খালি ইনপুটের কথা মাথায় আসে কোড লেখার আগেই। একে বলে TDD।
:::

## রিভিশন

- ধোঁয়া যন্ত্রের তুলনা কোথায় খাটে?
- Arrange, Act, Assert কী?
- Mock কখন লাগে?
