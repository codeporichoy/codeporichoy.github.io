# ১৩. Function: কোড ভাগ করা

> **এই অধ্যায় শেষে পারবেন:** একটি কাজকে নাম দিয়ে আলাদা করতে, যাতে একবার লিখে বারবার ব্যবহার করা যায়।
>
> **আগে জানা দরকার:** [শর্ত](./control-flow), [লুপ](./loops)

## গল্প দিয়ে শুরু

ডেলিভারি চার্জের হিসাব লেখা আছে তিন জায়গায়: ওয়েবসাইট, অ্যাপ, রসিদ। চার্জ ৬০ থেকে ৭০ হলো। দুই জায়গায় বদলানো হলো, রসিদে ভুলে গেল। ক্রেতা অভিযোগ করলেন।

নিয়ম: **একই যুক্তি এক জায়গায় থাকবে।** সেই জায়গার নাম ফাংশন।

## সহজ করে ভাবুন: জুস মেশিন

ফল দিন (**argument**), মেশিন কাজ করে, জুস বের হয় (**return**)। ভেতরে কীভাবে হলো জানার দরকার নেই। মেশিন কেনা (`def`) আর চালানো (`()` দিয়ে ডাকা) আলাদা ব্যাপার।

## কোডে দেখি

### ১. বানানো ও ডাকা

```python
def delivery_charge(bill, inside_dhaka):
    """বিল ও এলাকা দেখে ডেলিভারি চার্জ দেয়।"""
    if bill > 1000:
        return 0
    return 60 if inside_dhaka else 120

print(delivery_charge(500, True))
print(delivery_charge(1500, False))
```

```text [আউটপুট]
60
0
```

`return` ফল দেয় এবং ফাংশন সেখানেই শেষ করে। প্রথম লাইনের `"""..."""` হলো **docstring**: ব্যবহারের নির্দেশিকা, `help(delivery_charge)` দিলে দেখা যায়।

### ২. print আর return এক নয়

```python
def add_print(a, b):
    print(a + b)

def add_return(a, b):
    return a + b

x = add_print(2, 3)
y = add_return(2, 3)
print(x, y)
```

```text [আউটপুট]
5
None 5
```

`print` মানুষকে দেখায়, `return` বাকি প্রোগ্রামকে দেয়। হিসাব করে এমন ফাংশনে `return` দিন।

### ৩. ডিফল্ট ও নাম ধরে দেওয়া

```python
def make_tea(sugar=1, milk=True):
    return f"চিনি {sugar}, দুধ {'আছে' if milk else 'নেই'}"

print(make_tea())
print(make_tea(2))
print(make_tea(milk=False))
```

```text [আউটপুট]
চিনি 1, দুধ আছে
চিনি 2, দুধ আছে
চিনি 1, দুধ নেই
```

`make_tea(2, False)` এর চেয়ে `make_tea(sugar=2, milk=False)` পড়তে অনেক পরিষ্কার।

### ৪. যত খুশি: \*args, \*\*kwargs

```python
def total(*prices, **extra):
    print(prices, extra)
    return sum(prices) + sum(extra.values())

print(total(100, 50, tip=10))

numbers = [1, 2, 3]
print(total(*numbers))
```

```text [আউটপুট]
(100, 50) {'tip': 10}
160
(1, 2, 3) {}
6
```

`*` বাড়তি মানগুলো টাপলে জমায়, `**` নামসহ মানগুলো ডিকশনারিতে। ডাকার সময় `*numbers` উল্টো কাজ করে: লিস্ট খুলে আলাদা আলাদা করে দেয়।

### ৫. কোনটি কীভাবে দিতে হবে: / আর \*

কখনো চাইবেন কেউ যেন `transfer(500, True)` লিখতে না পারে, কারণ `True` মানে কী বোঝা যায় না। দুটি চিহ্ন দিয়ে নিয়ম বেঁধে দেওয়া যায়:

```python
def transfer(amount, /, to, *, urgent=False):
    return f"{to}: {amount}{' (জরুরি)' if urgent else ''}"

print(transfer(500, "রিনা"))
print(transfer(500, to="রিনা", urgent=True))

try:
    transfer(500, "রিনা", True)
except TypeError as error:
    print(error)
try:
    transfer(amount=500, to="রিনা")
except TypeError as error:
    print(error)
```

```text [আউটপুট]
রিনা: 500
রিনা: 500 (জরুরি)
transfer() takes 2 positional arguments but 3 were given
transfer() got some positional-only arguments passed as keyword arguments: 'amount'
```

| কোথায় | নিয়ম | নাম |
| --- | --- | --- |
| `/`-এর আগে | শুধু জায়গা ধরে | positional-only |
| মাঝখানে | দুভাবেই | সাধারণ |
| `*`-এর পরে | শুধু নাম ধরে | keyword-only |

`True`/`False` নেয় এমন অপশন `*`-এর পরে রাখুন। `/` নিজে কম লিখবেন, তবে `help(len)` দিলে `len(obj, /)` দেখে এখন চিনবেন। (`try` কী, তা [Exception](./exceptions) অধ্যায়ে।)

### ৬. ভেতরের নাম ভেতরেই থাকে (scope)

```python
message = "বাইরে"

def change():
    message = "ভেতরে"
    return message

print(change(), message)
```

```text [আউটপুট]
ভেতরে বাইরে
```

ফাংশনের ভেতরে বানানো নাম কাজ শেষে মুছে যায়। `global` দিয়ে বাইরেরটি বদলানো যায়, কিন্তু এড়িয়ে চলুন: মান **নিন** parameter দিয়ে, **দিন** `return` দিয়ে।

## বলুন তো, আউটপুট কী?

```python
def add_item(item, cart=[]):
    cart.append(item)
    return cart

print(add_item("চা"))
print(add_item("কেক"))
```

::: details উত্তর দেখুন
```text [আউটপুট]
['চা']
['চা', 'কেক']
```
দ্বিতীয় ক্রেতা প্রথমজনের চা পেয়ে গেলেন! ডিফল্ট মান তৈরি হয় **একবারই**, `def` চলার সময়। সব ডাকে একই লিস্ট ভাগ হয়।

ঠিক করার নিয়ম:

```python
def add_item(item, cart=None):
    if cart is None:
        cart = []
    cart.append(item)
    return cart

print(add_item("চা"), add_item("কেক"))
```

```text [আউটপুট]
['চা'] ['কেক']
```
:::

## সাধারণ ভুল

**১. ডিফল্ট হিসেবে `[]` বা `{}`।** উপরের ধাঁধা। Python-এর সবচেয়ে বিখ্যাত ফাঁদ।

**২. `return` ভুলে যাওয়া।** ফাংশন তখন `None` দেয়, আর error আসে অনেক পরে অন্য কোথাও।

**৩. ব্র্যাকেট ছাড়া ডাকা।** `make_tea` মানে মেশিনটি নিজে, `make_tea()` মানে মেশিন চালানো।

**৪. এক ফাংশনে সব কাজ।** নামে "ও" বা "and" লাগলে (`load_and_check_and_save`) ভাগ করার সময় হয়েছে।

## পাঁচ লাইনে সারাংশ

1. একই যুক্তি একবার লিখুন, নাম দিন, বারবার ডাকুন।
2. `print` দেখায়, `return` দেয়।
3. ডিফল্ট মান দিলে argument ঐচ্ছিক হয়।
4. ডিফল্টে কখনো `[]` নয়, `None` দিন।
5. ভেতরের ভ্যারিয়েবল বাইরে থেকে দেখা যায় না।

## নিজেকে যাচাই করুন

**১. `return` ছাড়া ফাংশন কী দেয়?**

::: details উত্তর
`None`
:::

**২. `def f(a, *, b):` এ `*` এর পরের `b` কীভাবে দিতে হবে?**

::: details উত্তর
শুধু নাম ধরে: `f(1, b=2)`। `f(1, 2)` দিলে `TypeError`। গুরুত্বপূর্ণ অপশন ভুল জায়গায় বসা ঠেকাতে কাজে লাগে।
:::

## হাতে-কলমে

`grade(mark)` লিখুন: ৮০+ হলে `"A+"`, ৬০+ হলে `"A"`, ৪০+ হলে `"পাস"`, নাহলে `"ফেল"`। তারপর একটি লিস্টের সবার গ্রেড বের করুন।

::: details সমাধান
```python
def grade(mark):
    if mark >= 80:
        return "A+"
    if mark >= 60:
        return "A"
    if mark >= 40:
        return "পাস"
    return "ফেল"

print([grade(m) for m in [85, 62, 40, 12]])
```

```text [আউটপুট]
['A+', 'A', 'পাস', 'ফেল']
```
:::

## রিভিশন

- জুস মেশিনে argument আর return কোনটি?
- `cart=[]` ফাঁদটি ব্যাখ্যা করুন ও ঠিক করুন।
- `global` এড়িয়ে কীভাবে মান আদান-প্রদান করবেন?
