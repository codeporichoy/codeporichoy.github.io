# ৫১. Metaclass

> **এই অধ্যায় শেষে পারবেন:** class নিজেই কীভাবে তৈরি হয় তা বুঝতে, আর metaclass-এর বদলে সহজ বিকল্পটি চিনতে।
>
> **আগে জানা দরকার:** [ক্লাস](./oop-basics), [Inheritance](./oop-intermediate), [Decorator](./adv-decorators)

## গল্প দিয়ে শুরু

Django-তে লেখেন:

```python [চালাবেন না]
class Book(models.Model):
    title = models.CharField(max_length=200)
```

কোনো `__init__` নেই, তবু `Book(title="লালসালু")` চলে, ডেটাবেসে টেবিল হয়। কেউ একজন **class তৈরির মুহূর্তে** ভেতরে ঢুকে কাজ করেছে।

একটি সৎ কথা: Tim Peters-এর ভাষায়, metaclass লাগবে কি না ভাবতে হলে, আপনার লাগবে না। এই অধ্যায় লেখার জন্য নয়, **বোঝার জন্য**।

## সহজ করে ভাবুন: ছাঁচ বানানোর কারখানা

বিস্কুট (object) হয় ছাঁচ (class) থেকে। ছাঁচ হয় কোথা থেকে? ছাঁচ বানানোর কারখানা থেকে। সেই কারখানাই **metaclass**, আর Python-এর ডিফল্ট কারখানার নাম `type`।

```mermaid
flowchart LR
    M["type<br/>(কারখানা)"] -->|বানায়| C["class Dog<br/>(ছাঁচ)"] -->|বানায়| O["dog<br/>(বিস্কুট)"]
```

## কোডে দেখি

### ১. Class-ও একটি object

```python
class Dog:
    sound = "ঘেউ"

print(type(Dog()).__name__, type(Dog).__name__)

Cat = type("Cat", (), {"sound": "মিউ", "speak": lambda self: self.sound})
print(Cat().speak())
```

```text [আউটপুট]
Dog type
মিউ
```

`class Cat: ...` লিখলে Python ভেতরে ঠিক এই কাজটিই করে: `type(নাম, অভিভাবক, ভেতরের জিনিস)`।

### ২. একটি metaclass

```python
class Registered(type):
    registry = {}

    def __new__(mcls, name, bases, namespace):
        cls = super().__new__(mcls, name, bases, namespace)
        if bases:
            mcls.registry[name.lower()] = cls
        return cls

class Plugin(metaclass=Registered):
    pass

class Pdf(Plugin):
    pass

class Excel(Plugin):
    pass

print(sorted(Registered.registry))
```

```text [আউটপুট]
['excel', 'pdf']
```

`Pdf`-এর কোনো object বানাইনি। **`class Pdf` লেখাটি চলতেই** সে তালিকায় ঢুকে গেছে।

### ৩. একই কাজ, metaclass ছাড়া

```python
class Exporter:
    registry = {}

    def __init_subclass__(cls, *, kind, **kwargs):
        super().__init_subclass__(**kwargs)
        cls.registry[kind] = cls

class JsonExporter(Exporter, kind="json"):
    pass

class CsvExporter(Exporter, kind="csv"):
    pass

print(sorted(Exporter.registry), Exporter.registry["csv"].__name__)
```

```text [আউটপুট]
['csv', 'json'] CsvExporter
```

`__init_subclass__` হলো "আমার সন্তান জন্মালে জানিও"। অনেক সহজ, আর বেশিরভাগ ক্ষেত্রে যথেষ্ট। **এটিই আগে ভাবুন।**

### ৪. কোনটি কখন

| দরকার | নিন |
| --- | --- |
| একটি class-এ কিছু যোগ | [Class decorator](./adv-decorators) |
| সব সন্তান class নথিভুক্ত বা যাচাই | `__init_subclass__` |
| Attribute পড়া-লেখায় নিয়ম | [Descriptor](./descriptors) |
| দরকারি method লেখা বাধ্যতামূলক | [`ABC`](./oop-advanced) |
| `class` লেখার আচরণই বদলানো (ORM, `Enum`) | Metaclass |

`ABC` নিজেও ভেতরে metaclass (`ABCMeta`) ব্যবহার করে। আপনি না জেনেই ব্যবহার করছিলেন!

## বলুন তো, আউটপুট কী?

```python
class Loud(type):
    def __new__(mcls, name, bases, namespace):
        print("তৈরি:", name)
        return super().__new__(mcls, name, bases, namespace)

class A(metaclass=Loud):
    pass

class B(A):
    pass

A()
A()
```

::: details উত্তর দেখুন
```text [আউটপুট]
তৈরি: A
তৈরি: B
```
Metaclass চলে class তৈরির সময়, object তৈরির সময় নয়। আর `B` কিছু না বলেও `A`-র metaclass পেয়েছে।
:::

## সাধারণ ভুল

**১. দেখানোর জন্য ব্যবহার।** সহকর্মী বুঝতে না পারলে সেটি ভালো সমাধান নয়।

**২. দুই metaclass-এর ঝগড়া।** দুই অভিভাবকের আলাদা metaclass হলে: `TypeError: metaclass conflict`। লাইব্রেরিতে metaclass দিলে ব্যবহারকারীরা এই সমস্যায় পড়েন।

**৩. `super().__new__` ফেরত না দেওয়া।** class-টি হয়ে যায় `None`!

## পাঁচ লাইনে সারাংশ

1. Class নিজেও object, বানায় `type`।
2. Metaclass হলো `type`-এর সন্তান, class তৈরির কারখানা।
3. চলে `class` লেখার সময়, object বানানোর সময় নয়।
4. আগে ভাবুন decorator, `__init_subclass__`, descriptor।
5. Framework বুঝতে জানুন, নিজে কদাচিৎ লিখুন।

## নিজেকে যাচাই করুন

**১. `type(5)` আর `type("A", (), {})`, একই `type`?**

::: details উত্তর
হ্যাঁ। একটি argument দিলে টাইপ বলে, তিনটি দিলে class বানায়।
:::

**২. `type(type)` কী?**

::: details উত্তর
`type`। কারখানা নিজেই নিজের কারখানা, এখানেই সিঁড়ি শেষ।
:::

## হাতে-কলমে

`__init_subclass__` দিয়ে নিয়ম করুন: `Task`-এর প্রতিটি সন্তানের `name` থাকতেই হবে, না থাকলে class লেখার সময়েই `TypeError`।

::: details সমাধান
```python
class Task:
    def __init_subclass__(cls, **kwargs):
        super().__init_subclass__(**kwargs)
        if "name" not in cls.__dict__:
            raise TypeError(f"{cls.__name__}-এ name নেই")

class Backup(Task):
    name = "backup"

try:
    class Broken(Task):
        pass
except TypeError as error:
    print(error)
```

```text [আউটপুট]
Broken-এ name নেই
```
:::

## রিভিশন

- বিস্কুট, ছাঁচ, কারখানা: কোনটি কী?
- `__init_subclass__` কখন চলে?
- চারটি সহজ বিকল্প বলুন।
