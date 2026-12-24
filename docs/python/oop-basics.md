# ২২. ক্লাস ও অবজেক্ট (OOP)

> **এই অধ্যায় শেষে পারবেন:** তথ্য আর সেই তথ্যের কাজকে এক জায়গায় বেঁধে নিজের টাইপ বানাতে।
>
> **আগে জানা দরকার:** [ফাংশন](./functions), [ডিকশনারি](./dictionaries)

## গল্প দিয়ে শুরু

ব্যাংকের প্রোগ্রামে অ্যাকাউন্ট রাখা ডিকশনারিতে: `{"owner": "রিনা", "balance": 500}`। জমা, তোলা, সুদের ফাংশন ছড়িয়ে আছে নানা ফাইলে। একদিন কেউ সরাসরি লিখল `account["balance"] = -200`। কেউ থামাল না, কারণ **নিয়মগুলো তথ্যের সাথে থাকে না**।

## সহজ করে ভাবুন: নকশা আর বাড়ি

**Class** হলো বাড়ির নকশা, **object** হলো সেই নকশায় বানানো বাড়ি। এক নকশায় অনেক বাড়ি হয়। প্রতিটির রং আলাদা (**attribute**), কিন্তু সব বাড়ির দরজা একইভাবে খোলে (**method**)।

```mermaid
flowchart TD
    C["class Account<br/>নকশা"] --> A["রিনার অ্যাকাউন্ট<br/>balance = 500"]
    C --> B["করিমের অ্যাকাউন্ট<br/>balance = 80"]
```

## কোডে দেখি

### ১. প্রথম class

```python
class Account:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("জমা ধনাত্মক হতে হবে")
        self.balance += amount

rina = Account("রিনা", 500)
karim = Account("করিম")

rina.deposit(100)
print(rina.balance, karim.balance)
```

```text [আউটপুট]
600 0
```

- `Account("রিনা", 500)` নতুন object বানায়, আর `__init__` তাকে সাজিয়ে দেয়।
- `self` মানে **"এই object-টি"**। `rina.deposit(100)` আসলে `Account.deposit(rina, 100)`।
- নিয়ম (জমা ধনাত্মক) এখন তথ্যের পাশেই।

### ২. সবার জন্য এক, নাকি প্রত্যেকের আলাদা

```python
class Student:
    school = "সূর্যমুখী স্কুল"

    def __init__(self, name):
        self.name = name

a, b = Student("রিনা"), Student("করিম")
Student.school = "নতুন স্কুল"
print(a.name, a.school, "|", b.name, b.school)
```

```text [আউটপুট]
রিনা নতুন স্কুল | করিম নতুন স্কুল
```

`school` থাকে class-এ, সবাই ভাগ করে। `self.name` প্রতিটি object-এর নিজের।

### ৩. ছাপালে যেন বোঝা যায়

```python
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __repr__(self):
        return f"Point({self.x}, {self.y})"

print([Point(1, 2), Point(3, 4)])
```

```text [আউটপুট]
[Point(1, 2), Point(3, 4)]
```

`__repr__` না দিলে দেখা যেত `<Point object at 0x7f...>`, যা কোনো কাজে লাগে না।

### ৪. শুধু তথ্য রাখতে: dataclass

```python
from dataclasses import dataclass

@dataclass
class Product:
    name: str
    price: int
    stock: int = 0

    def is_available(self):
        return self.stock > 0

tea = Product("চা", 10)
print(tea)
print(tea == Product("চা", 10), tea.is_available())
```

```text [আউটপুট]
Product(name='চা', price=10, stock=0)
True False
```

`__init__`, `__repr__`, `==`, তিনটিই বিনা খাটুনিতে। তথ্যপ্রধান class-এ এটিই প্রথম পছন্দ।

## বলুন তো, আউটপুট কী?

```python
class Cart:
    items = []

    def add(self, item):
        self.items.append(item)

x, y = Cart(), Cart()
x.add("চা")
print(y.items)
```

::: details উত্তর দেখুন
```text [আউটপুট]
['চা']
```
`items` class-এ, তাই সব ঝুড়ি একই লিস্ট ভাগ করছে। প্রত্যেকের আলাদা চাইলে `__init__`-এ `self.items = []`।
:::

## সাধারণ ভুল

**১. Class-এ বদলানো যায় এমন মান রাখা।** উপরের ধাঁধা।

**২. `self` ভুলে যাওয়া।**

```python
class Dog:
    def bark():
        print("ঘেউ")

try:
    Dog().bark()
except TypeError as error:
    print(error)
```

```text [আউটপুট]
Dog.bark() takes 0 positional arguments but 1 was given
```

আপনি কিছু দেননি, তবু "1 was given", কারণ Python নিজে object-টি পাঠায়।

**৩. সবকিছুতে class।** একটি ফাংশনেই কাজ হলে class লাগে না। চিহ্ন: class-এ শুধু `__init__` আর একটি method থাকলে সেটি আসলে ফাংশন।

## পাঁচ লাইনে সারাংশ

1. Class নকশা, object সেই নকশার বাস্তব জিনিস।
2. `__init__` নতুন object সাজায়।
3. `self` মানে এই object।
4. `self.x` নিজের, class-এর ভেতরে সরাসরি লেখা `x` সবার।
5. তথ্য রাখার class-এ `@dataclass`।

## নিজেকে যাচাই করুন

**১. `rina.balance` attribute না method?**

::: details উত্তর
Attribute, তাই ব্র্যাকেট নেই। `rina.deposit(...)` method।
:::

**২. কখন ডিকশনারি ছেড়ে class নেবেন?**

::: details উত্তর
যখন চাবিগুলো নির্দিষ্ট, আর সেই তথ্যের সাথে নিয়ম বা কাজ জড়িয়ে থাকে।
:::

## হাতে-কলমে

`Account`-এ `withdraw` যোগ করুন: টাকা কম থাকলে `ValueError`। আর প্রতিটি লেনদেন `history`-তে রাখুন।

::: details সমাধান
```python
class Account:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance
        self.history = []

    def deposit(self, amount):
        self.balance += amount
        self.history.append(amount)

    def withdraw(self, amount):
        if amount > self.balance:
            raise ValueError("পর্যাপ্ত টাকা নেই")
        self.balance -= amount
        self.history.append(-amount)

account = Account("রিনা", 100)
account.deposit(50)
account.withdraw(120)
print(account.balance, account.history)
```

```text [আউটপুট]
30 [50, -120]
```
:::

## রিভিশন

- নকশা আর বাড়ির তুলনায় class, object, attribute, method বলুন।
- `self` কোথা থেকে আসে?
- সব ঝুড়িতে একই জিনিস চলে আসার কারণ?
