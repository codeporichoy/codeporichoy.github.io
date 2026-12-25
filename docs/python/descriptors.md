# ৫৫. Descriptor

> **এই অধ্যায় শেষে পারবেন:** `@property`-র ভেতরের যন্ত্রটি বুঝতে, আর একই যাচাইয়ের নিয়ম অনেক attribute-এ একবার লিখে বসাতে।
>
> **আগে জানা দরকার:** [Property](./oop-advanced), [Magic Method](./magic-methods)

## গল্প দিয়ে শুরু

`Product`-এ তিনটি সংখ্যা: price, stock, weight। কোনোটিই ঋণাত্মক হতে পারবে না। Property দিয়ে করলে প্রায় একই ১০ লাইন তিনবার। `Order` class-এ আরও দুটি। কপি বাড়ছেই।

এটি **রোজকার টুল নয়**। তবে Django-র `models.CharField` বা SQLAlchemy-র কলাম কীভাবে কাজ করে, এই অধ্যায়ের পর আর জাদু মনে হবে না।

## সহজ করে ভাবুন: দারোয়ান

সাধারণ attribute হলো খোলা দরজা। `@property` হলো একটি দরজার দারোয়ান। **Descriptor** হলো দারোয়ানের **চাকরির বিবরণ**: একবার লিখুন, যত দরজায় খুশি নিয়োগ দিন।

## কোডে দেখি

### ১. একবার লেখা, অনেকবার বসানো

```python
class Positive:
    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, instance, owner):
        if instance is None:
            return self
        return instance.__dict__[self.name]

    def __set__(self, instance, value):
        if value < 0:
            raise ValueError(f"{self.name} ঋণাত্মক হতে পারে না")
        instance.__dict__[self.name] = value

class Product:
    price = Positive()
    stock = Positive()

    def __init__(self, price, stock):
        self.price = price
        self.stock = stock

tea = Product(10, 5)
tea.price = 12
print(tea.price, tea.stock)
try:
    tea.stock = -1
except ValueError as error:
    print(error)
```

```text [আউটপুট]
12 5
stock ঋণাত্মক হতে পারে না
```

| Method | কখন ডাকা হয় |
| --- | --- |
| `__set_name__` | class তৈরির সময়, নিজের নাম জানতে |
| `__get__` | `tea.price` পড়লে |
| `__set__` | `tea.price = 12` লিখলে |

মান রাখা হচ্ছে `instance.__dict__`-এ, অর্থাৎ **প্রতিটি পণ্যের নিজের কাছে**।

### ২. Data ও non-data

```python
class NonData:
    def __get__(self, instance, owner):
        return "descriptor থেকে"

class Demo:
    a = Positive()
    b = NonData()

d = Demo()
d.__dict__["a"], d.__dict__["b"] = 1, "object থেকে"
print(d.a, "|", d.b)
print(hasattr(Positive, "__set__"), hasattr(NonData, "__set__"))
```

```text [আউটপুট]
1 | object থেকে
True False
```

`__set__` থাকলে (**data descriptor**) descriptor-ই আগে। না থাকলে object-এর নিজের মান আগে। Python-এর খোঁজার ক্রম:

```mermaid
flowchart LR
    A["obj.x"] --> B["data descriptor?"] --> C["obj.__dict__?"] --> D["non-data descriptor<br/>বা class-এর মান?"] --> E["__getattr__<br/>বা AttributeError"]
```

### ৩. একবার হিসাব: cached_property

উপরের ক্রমটিই এই চমৎকার কৌশলের ভিত্তি:

```python
from functools import cached_property

class Report:
    def __init__(self, numbers):
        self.numbers = numbers

    @cached_property
    def total(self):
        print("হিসাব করছি")
        return sum(self.numbers)

report = Report([1, 2, 3])
print(report.total, report.total)
print("total" in report.__dict__)
```

```text [আউটপুট]
হিসাব করছি
6 6
True
```

`cached_property`-তে `__set__` নেই। প্রথমবার হিসাব করে ফল object-এর `__dict__`-এ রাখে, পরেরবার সেটিই আগে মেলে, descriptor আর ডাকাই হয় না।

### ৪. Method-ও descriptor!

```python
class Dog:
    def bark(self):
        return "ঘেউ"

dog = Dog()
print(type(Dog.__dict__["bark"]).__name__, type(dog.bark).__name__)
print(Dog.__dict__["bark"].__get__(dog, Dog)())
```

```text [আউটপুট]
function method
ঘেউ
```

`self` কোথা থেকে আসে তার উত্তর এটাই: ফাংশনের `__get__` object-টিকে ভেতরে গেঁথে দেয়।

## বলুন তো, আউটপুট কী?

```python
class Bad:
    def __get__(self, instance, owner):
        return self.value

    def __set__(self, instance, value):
        self.value = value

class User:
    age = Bad()

a, b = User(), User()
a.age = 20
b.age = 50
print(a.age)
```

::: details উত্তর দেখুন
```text [আউটপুট]
50
```
মান রাখা হয়েছে `self`-এ, অর্থাৎ দারোয়ানের পকেটে, আর দারোয়ান সবার জন্য **একজনই**। রাখুন `instance.__dict__[self.name]`-এ।
:::

## সাধারণ ভুল

**১. মান descriptor-এর ভেতরে রাখা।** উপরের ধাঁধা।

**২. `__init__`-এ descriptor বসানো।** `self.price = Positive()` কাজ করে না। Descriptor থাকতে হবে **class-এর গায়ে**।

**৩. একটি property-তেই যা হতো।** এক-দুই জায়গায় `@property` সহজ। যাচাই অনেক হলে `pydantic` বা `attrs` দেখুন।

## পাঁচ লাইনে সারাংশ

1. Descriptor: `__get__`, `__set__` থাকা object, class-এর গায়ে বসানো।
2. একই নিয়ম অনেক attribute-এ দিতে কাজে লাগে।
3. মান রাখুন instance-এ, descriptor-এ নয়।
4. `__set__` থাকলে সে object-এর নিজের মানের আগে।
5. `property`, method, `cached_property`, ORM-এর field: সবই descriptor।

## নিজেকে যাচাই করুন

**১. `__get__`-এ `instance is None` কখন?**

::: details উত্তর
Class থেকে সরাসরি চাইলে: `Product.price`। তখন সাধারণত descriptor নিজেকেই ফেরত দেয়।
:::

**২. `numbers` বদলালে `cached_property`-র `total` কি বদলাবে?**

::: details উত্তর
না, পুরনোটিই থাকবে। নতুন করে চাইলে `del report.total`।
:::

## হাতে-কলমে

`Typed(type)` descriptor লিখুন: ভুল টাইপ দিলে `TypeError`।

::: details সমাধান
```python
class Typed:
    def __init__(self, expected):
        self.expected = expected

    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, instance, owner):
        return self if instance is None else instance.__dict__[self.name]

    def __set__(self, instance, value):
        if not isinstance(value, self.expected):
            raise TypeError(f"{self.name}: {self.expected.__name__} চাই, পেলাম {type(value).__name__}")
        instance.__dict__[self.name] = value

class Person:
    name = Typed(str)
    age = Typed(int)

p = Person()
p.name = "রিনা"
try:
    p.age = "পঁচিশ"
except TypeError as error:
    print(error)
```

```text [আউটপুট]
age: int চাই, পেলাম str
```
:::

## রিভিশন

- দারোয়ান আর চাকরির বিবরণের তুলনা?
- Attribute খোঁজার চার ধাপ বলুন।
- `self` কীভাবে method-এ পৌঁছায়?
