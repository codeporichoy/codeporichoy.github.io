# ২৫. Magic Method: নিজের টাইপে +, len(), ==

> **এই অধ্যায় শেষে পারবেন:** নিজের বানানো object-কে Python-এর নিজের টাইপের মতো স্বাভাবিকভাবে ব্যবহার করতে।
>
> **আগে জানা দরকার:** [ক্লাস ও অবজেক্ট](./oop-basics)

## গল্প দিয়ে শুরু

`Money` নামে একটি class বানালেন। দুটি যোগ করতে লিখতে হয় `a.add(b)`, তুলনা `a.equals(b)`। অথচ সংখ্যা তো `a + b` দিয়েই হয়! আসলে `5 + 3` লিখলে Python ভেতরে ডাকে `(5).__add__(3)`। আপনার class-ও সেই একই দরজা খুলে দিতে পারে।

## সহজ করে ভাবুন: প্লাগ আর সকেট

`+`, `len()`, `in`, `for`, এগুলো Python-এর প্লাগ। সকেট হলো নির্দিষ্ট নামের method (`__add__`, `__len__`)। ঠিক মাপের সকেট বসালেই যেকোনো প্লাগ লাগে। দুই পাশে দুটি করে `_`, তাই ডাকনাম **dunder** (double underscore)।

| আপনি লেখেন | Python ডাকে |
| --- | --- |
| `print(x)`, `str(x)` | `x.__str__()` |
| `x + y` | `x.__add__(y)` |
| `x == y`, `x < y` | `x.__eq__(y)`, `x.__lt__(y)` |
| `len(x)` | `x.__len__()` |
| `x[0]` | `x.__getitem__(0)` |
| `v in x` | `x.__contains__(v)` |
| `x()` | `x.__call__()` |

## কোডে দেখি

### ১. যোগ, তুলনা, ছাপা

```python
from functools import total_ordering

@total_ordering
class Money:
    def __init__(self, taka):
        self.taka = taka

    def __repr__(self):
        return f"Money({self.taka})"

    def __str__(self):
        return f"৳{self.taka:,}"

    def __add__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        return Money(self.taka + other.taka)

    def __eq__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        return self.taka == other.taka

    def __lt__(self, other):
        return self.taka < other.taka

    def __hash__(self):
        return hash(self.taka)

a, b = Money(1500), Money(500)
print(a + b)
print([a, b])
print(a > b, a == Money(1500), max(a, b))
```

```text [আউটপুট]
৳2,000
[Money(1500), Money(500)]
True True ৳1,500
```

- `__str__` ব্যবহারকারীর জন্য, `__repr__` developer-এর জন্য। একটিই লিখলে `__repr__` লিখুন।
- `NotImplemented` ফেরত মানে "আমি পারি না, অন্যজনকে জিজ্ঞেস করো"। শেষে কেউ না পারলে Python নিজেই পরিষ্কার `TypeError` দেয়।
- `total_ordering` শুধু `==` আর `<` থেকে `>`, `<=`, `>=` বানিয়ে দেয়।

### ২. নিজের সংগ্রহ

```python
class Playlist:
    def __init__(self, songs):
        self._songs = list(songs)

    def __len__(self):
        return len(self._songs)

    def __getitem__(self, index):
        return self._songs[index]

    def __contains__(self, song):
        return song.lower() in (s.lower() for s in self._songs)

mix = Playlist(["Amar Sonar", "Ekla Cholo", "Ki Pakhi"])
print(len(mix), mix[-1], mix[:2])
print("ekla cholo" in mix)
for song in mix:
    print("▶", song)
```

```text [আউটপুট]
3 Ki Pakhi ['Amar Sonar', 'Ekla Cholo']
True
▶ Amar Sonar
▶ Ekla Cholo
▶ Ki Pakhi
```

`__iter__` লিখিনি, তবু `for` চলছে: `__getitem__` থাকলে Python ০, ১, ২ করে চেয়ে নেয়। নতুন কোডে অবশ্য `__iter__` লেখাই পরিষ্কার।

### ৩. Object-কে ফাংশনের মতো ডাকা

```python
class Multiplier:
    def __init__(self, factor):
        self.factor = factor

    def __call__(self, value):
        return value * self.factor

double = Multiplier(2)
print(double(21), list(map(double, [1, 2])))
```

```text [আউটপুট]
42 [2, 4]
```

## বলুন তো, আউটপুট কী?

```python
class Box:
    def __init__(self, items):
        self.items = items

    def __len__(self):
        return len(self.items)

box = Box([])
print("আছে" if box else "নেই")
```

::: details উত্তর দেখুন
```text [আউটপুট]
নেই
```
`if box` প্রথমে `__bool__` খোঁজে, না পেলে `__len__`। দৈর্ঘ্য শূন্য মানে মিথ্যা। তাই "object আছে কি না" দেখতে `if box is not None` লিখুন।
:::

## সাধারণ ভুল

**১. `__eq__` লিখে `__hash__` ভোলা।** তখন object আর সেটে বা ডিকশনারির চাবিতে রাখা যায় না: `TypeError: unhashable type`। দুটি সমান হলে hash-ও সমান হতে হবে। বদলানো যায় এমন object-কে hashable করবেন না।

**২. `__add__`-এ নিজেকে বদলে ফেলা।** `a + b` এর পর `a` যেন আগের মতোই থাকে। সবসময় নতুন object দিন।

**৩. চমকে দেওয়া অর্থ।** `user1 + user2` মানে কী? স্পষ্ট না হলে সাধারণ নামের method নিন।

**৪. নিজের বানানো dunder নাম।** `__my_thing__` নয়, এই নামগুলো Python-এর জন্য সংরক্ষিত।

## পাঁচ লাইনে সারাংশ

1. `+`, `len`, `in` আসলে dunder method ডাকে।
2. অন্তত `__repr__` লিখুন।
3. অচেনা টাইপে `NotImplemented` ফেরত দিন।
4. `__eq__` লিখলে `__hash__` নিয়ে ভাবুন।
5. শুধু তথ্য রাখতে `@dataclass` এগুলো বিনা খাটুনিতে দেয়।

## নিজেকে যাচাই করুন

**১. `sum([Money(1), Money(2)])` কেন ভাঙে?**

::: details উত্তর
`sum` শুরু করে `0` থেকে, অর্থাৎ `0 + Money(1)`। int পারে না, তখন Python `Money.__radd__` খোঁজে, সেটি নেই। সমাধান: `sum(items, Money(0))`।
:::

**২. `@dataclass(frozen=True)` কী সুবিধা দেয়?**

::: details উত্তর
বানানোর পর বদলানো যায় না, আর `__hash__`-ও নিজে থেকে আসে। টাকা, স্থানাঙ্কের মতো মানের জন্য আদর্শ।
:::

## হাতে-কলমে

`Vector(x, y)` বানান: `+` যোগ, `v * 3` গুণ, `abs(v)` দৈর্ঘ্য (`__abs__`)। `dataclass` ব্যবহার করুন।

::: details সমাধান
```python
from dataclasses import dataclass
from math import hypot

@dataclass(frozen=True)
class Vector:
    x: float
    y: float

    def __add__(self, other):
        return Vector(self.x + other.x, self.y + other.y)

    def __mul__(self, n):
        return Vector(self.x * n, self.y * n)

    def __abs__(self):
        return hypot(self.x, self.y)

print(Vector(1, 2) + Vector(2, 2), abs(Vector(1, 1) * 3 + Vector(0, 1)))
```

```text [আউটপুট]
Vector(x=3, y=4) 5.0
```
:::

## রিভিশন

- `len(x)` লিখলে ভেতরে কী ঘটে?
- `__str__` আর `__repr__` কার জন্য?
- খালি `Playlist` কেন `if`-এ মিথ্যা?
