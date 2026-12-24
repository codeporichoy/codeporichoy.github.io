# ২৪. Property, Encapsulation ও Abstraction

> **এই অধ্যায় শেষে পারবেন:** এমন class বানাতে যাকে ভুলভাবে ব্যবহার করা কঠিন।
>
> **আগে জানা দরকার:** [ক্লাস ও অবজেক্ট](./oop-basics), [Inheritance](./oop-intermediate)

## গল্প দিয়ে শুরু

`Account`-এ `withdraw` নিয়ম মানে, কিন্তু সহকর্মী তাড়াহুড়োয় লিখলেন `account.balance = -200`। দরজায় তালা আছে, জানালা খোলা।

## সহজ করে ভাবুন: ATM

ATM-এ আপনি বোতাম দেখেন, ভেতরের টাকার বাক্স নয়। বোতামগুলো **public**, বাক্সটি **ভেতরের ব্যাপার** (encapsulation)। আর যে ব্যাংকেরই ATM হোক, কার্ড ঢোকানো ও টাকা তোলা থাকবেই: এই "থাকতেই হবে" তালিকাটি **abstraction**।

## কোডে দেখি

### ১. `_` মানে "ভেতরের জিনিস"

```python
class Account:
    def __init__(self, balance):
        self._balance = balance

    @property
    def balance(self):
        return self._balance

    def withdraw(self, amount):
        if amount > self._balance:
            raise ValueError("টাকা কম")
        self._balance -= amount

account = Account(500)
account.withdraw(100)
print(account.balance)

try:
    account.balance = -200
except AttributeError as error:
    print(error)
```

```text [আউটপুট]
400
property 'balance' of 'Account' object has no setter
```

`_balance` নামের `_` তালা নয়, **অনুরোধ**: "বাইরে থেকে ধরবেন না"। Python-এ সবাই এটি মানে। `@property` method-কে attribute-এর মতো পড়তে দেয়, কিন্তু বদলাতে দেয় না।

`__balance` (দুটি `_`) দিলে নাম বদলে `_Account__balance` হয়ে যায়। এটি গোপনীয়তার জন্য নয়, সন্তান class-এর সাথে নামের সংঘর্ষ এড়াতে। সাধারণত একটি `_` যথেষ্ট।

### ২. বসানোর সময় যাচাই: setter

```python
class Product:
    def __init__(self, price):
        self.price = price

    @property
    def price(self):
        return self._price

    @price.setter
    def price(self, value):
        if value < 0:
            raise ValueError("দাম ঋণাত্মক হতে পারে না")
        self._price = value

    @property
    def price_with_vat(self):
        return round(self.price * 1.15, 2)

item = Product(100)
item.price = 200
print(item.price_with_vat)

try:
    Product(-5)
except ValueError as error:
    print(error)
```

```text [আউটপুট]
230.0
দাম ঋণাত্মক হতে পারে না
```

সুবিধা: শুরুতে সাধারণ `self.price` রাখুন। পরে নিয়ম লাগলে property বানান, যারা ব্যবহার করছে তাদের কোড বদলাতে হবে না। তাই Java-র মতো আগেভাগে `get_price()` লেখার দরকার নেই।

### ৩. classmethod ও staticmethod

```python
class User:
    def __init__(self, name, city):
        self.name, self.city = name, city

    @classmethod
    def from_csv(cls, line):
        name, city = line.split(",")
        return cls(name, city)

    @staticmethod
    def is_valid_name(name):
        return len(name) >= 3

user = User.from_csv("Rina,Dhaka")
print(user.name, user.city, User.is_valid_name("Al"))
```

```text [আউটপুট]
Rina Dhaka False
```

| ধরন | প্রথম argument | কাজ |
| --- | --- | --- |
| সাধারণ method | `self` | একটি object নিয়ে |
| `@classmethod` | `cls` | object বানানোর বিকল্প পথ |
| `@staticmethod` | কিছু না | সম্পর্কিত ছোট ফাংশন |

### ৪. "এগুলো থাকতেই হবে": abstract class

```python
from abc import ABC, abstractmethod

class Payment(ABC):
    @abstractmethod
    def pay(self, amount): ...

    def receipt(self, amount):
        return f"রসিদ: {self.pay(amount)}"

class Bkash(Payment):
    def pay(self, amount):
        return f"বিকাশে {amount} টাকা"

class Broken(Payment):
    pass

print(Bkash().receipt(50))
try:
    Broken()
except TypeError as error:
    print(error)
```

```text [আউটপুট]
রসিদ: বিকাশে 50 টাকা
Can't instantiate abstract class Broken without an implementation for abstract method 'pay'
```

ভুলটি ধরা পড়ল object বানানোর সময়েই, গ্রাহক টাকা দেওয়ার সময় নয়।

### ৫. Duck typing

```python
class Cash:
    def pay(self, amount):
        return f"নগদ {amount} টাকা"

def checkout(method, amount):
    return method.pay(amount)

print(checkout(Cash(), 20), "|", checkout(Bkash(), 20))
```

```text [আউটপুট]
নগদ 20 টাকা | বিকাশে 20 টাকা
```

`Cash` কারও সন্তান নয়, তবু চলে। "হাঁসের মতো ডাকলে, হাঁসের মতো হাঁটলে, হাঁসই।" দরকারি method থাকাই যথেষ্ট।

## বলুন তো, আউটপুট কী?

```python
class Circle:
    def __init__(self, radius):
        self.radius = radius

    @property
    def area(self):
        return 3 * self.radius ** 2

c = Circle(2)
c.radius = 10
print(c.area)
```

::: details উত্তর দেখুন
```text [আউটপুট]
300
```
property প্রতিবার পড়ার সময় নতুন করে হিসাব হয়, তাই সবসময় তাজা। `__init__`-এ `self.area = ...` রাখলে পুরনো ১২ থেকে যেত।
:::

## সাধারণ ভুল

**১. Setter-এর ভেতরে নিজেকেই ডাকা।** `self.price = value` লিখলে setter আবার নিজেকে ডাকে, `RecursionError`। ভেতরে `self._price`।

**২. property-তে ভারী কাজ।** `user.orders` দেখে কেউ ভাবে না যে ভেতরে ডেটাবেসে যাচ্ছে। ভারী হলে method: `user.fetch_orders()`।

**৩. সবকিছু লুকানো।** প্রতিটি attribute-এ getter ও setter লেখা অকারণ। নিয়ম থাকলে তবেই।

## পাঁচ লাইনে সারাংশ

1. `_name` মানে বাইরে থেকে ধরবেন না।
2. `@property` পড়া দেয়, setter বসানোর সময় যাচাই করে।
3. বিকল্প উপায়ে object বানাতে `@classmethod`।
4. `ABC` বাধ্য করে দরকারি method লিখতে।
5. Duck typing: বংশ নয়, কাজ দেখা হয়।

## নিজেকে যাচাই করুন

**১. `age` রাখবেন, না `birth_date` রেখে `age` property?**

::: details উত্তর
`birth_date` রেখে property। বয়স প্রতি বছর বদলায়, রেখে দিলে ভুল হয়ে যাবে।
:::

**২. `from_csv`-তে `User(...)` না লিখে `cls(...)` কেন?**

::: details উত্তর
`Admin(User)` থেকে `Admin.from_csv(...)` ডাকলে যেন `Admin` তৈরি হয়, `User` নয়।
:::

## হাতে-কলমে

`Temperature` class: ভেতরে সেলসিয়াস, আর `fahrenheit` property যা পড়াও যায়, বসানোও যায়। -২৭৩.১৫-এর নিচে গেলে error।

::: details সমাধান
```python
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius

    @property
    def celsius(self):
        return self._celsius

    @celsius.setter
    def celsius(self, value):
        if value < -273.15:
            raise ValueError("পরম শূন্যের নিচে সম্ভব নয়")
        self._celsius = value

    @property
    def fahrenheit(self):
        return self.celsius * 9 / 5 + 32

    @fahrenheit.setter
    def fahrenheit(self, value):
        self.celsius = (value - 32) * 5 / 9

t = Temperature(100)
t.fahrenheit = 32
print(t.celsius, t.fahrenheit)
```

```text [আউটপুট]
0.0 32.0
```
`fahrenheit` নিজে কিছু জমা রাখে না, তাই দুটি কখনো অমিল হবে না।
:::

## রিভিশন

- ATM-এর তুলনায় encapsulation ও abstraction?
- `_x` আর `__x` এর পার্থক্য?
- Abstract class ভুল কখন ধরায়?
