# ২৪. Inheritance ও Composition

> **এই অধ্যায় শেষে পারবেন:** একই কোড বারবার না লিখে class-এর মধ্যে ভাগ করতে, আর কখন inheritance **না** নেওয়া ভালো তা বুঝতে।
>
> **আগে জানা দরকার:** [ক্লাস ও অবজেক্ট](./oop-basics)

## গল্প দিয়ে শুরু

অ্যাপ থেকে বার্তা যায় তিন পথে: SMS, ইমেইল, push। তিনটিতেই প্রাপক, লেখা, পাঠানোর সময় রাখা এবং log করা একই; শুধু পাঠানোর ধরন আলাদা। তিন class-এ একই ৩০ লাইন কপি করলে একটি বাগ তিন জায়গায় ঠিক করতে হবে।

## সহজ করে ভাবুন: পারিবারিক রেসিপি

মায়ের কাছ থেকে রান্নার সব নিয়ম পেলেন, শুধু ঝালটা নিজের মতো করলেন। বাকিটা না বলে দিলে মায়ের মতোই। **Inheritance** ঠিক এই: পাওয়া, আর দরকারমতো বদলানো (**override**)।

## কোডে দেখি

### ১. পাওয়া ও বদলানো

```python
class Message:
    def __init__(self, to, text):
        self.to = to
        self.text = text

    def send(self):
        return f"{self.channel()} → {self.to}: {self.text}"

    def channel(self):
        return "অজানা"

class Sms(Message):
    def channel(self):
        return "SMS"

class Email(Message):
    def __init__(self, to, text, subject):
        super().__init__(to, text)
        self.subject = subject

    def channel(self):
        return f"ইমেইল [{self.subject}]"

for m in [Sms("0171", "হ্যালো"), Email("r@x.com", "রসিদ", "অর্ডার")]:
    print(m.send())
```

```text [আউটপুট]
SMS → 0171: হ্যালো
ইমেইল [অর্ডার] → r@x.com: রসিদ
```

- `class Sms(Message)`: Sms একটি Message।
- `super().__init__(...)`: "মায়ের অংশটুকু আগে করো, তারপর আমারটা।"
- লুপটি জানে না কোনটি SMS, কোনটি ইমেইল। শুধু জানে `send()` আছে। একেই বলে **polymorphism**: এক ডাক, একেকজনের একেক সাড়া।

### ২. কে কার সন্তান

```python
sms = Sms("0171", "হ্যালো")
print(isinstance(sms, Message), issubclass(Email, Sms))
```

```text [আউটপুট]
True False
```

### ৩. একাধিক অভিভাবক ও MRO

```python
class Loud:
    def speak(self):
        return "জোরে"

class Polite:
    def speak(self):
        return "ভদ্রভাবে"

class Guide(Polite, Loud):
    pass

print(Guide().speak())
print([c.__name__ for c in Guide.__mro__])
```

```text [আউটপুট]
ভদ্রভাবে
['Guide', 'Polite', 'Loud', 'object']
```

Python বাঁ থেকে ডানে খোঁজে। এই ক্রমের নাম **MRO** (Method Resolution Order)। একাধিক অভিভাবক সাবধানে নিন, ছোট বাড়তি ক্ষমতা যোগ করতে (**mixin**) মানায়।

**`super()` আসলে কাকে ডাকে?** "অভিভাবককে" নয়, **MRO-তে পরের জনকে**। দুই অভিভাবকের একই দাদা থাকলে পার্থক্যটি দেখা যায়:

```python
class Base:
    def save(self):
        return ["Base"]

class Logged(Base):
    def save(self):
        return ["Logged"] + super().save()

class Timed(Base):
    def save(self):
        return ["Timed"] + super().save()

class Order(Logged, Timed):
    pass

print(Order().save())
print([c.__name__ for c in Order.__mro__])
```

```text [আউটপুট]
['Logged', 'Timed', 'Base']
['Order', 'Logged', 'Timed', 'Base', 'object']
```

`Logged` নিজে `Timed`-কে চেনে না, তবু তার `super()` `Timed`-কে ডাকল! তাই সবাই একবার করে চলল, `Base`-ও একবারই। এ কারণে mixin-এর প্রতিটি method-এ `super()` ডাকা জরুরি; একজন না ডাকলে শিকল সেখানেই ছিঁড়ে যায়।

ক্রম মেলানো অসম্ভব হলে Python class বানাতেই দেয় না:

```python
try:
    class Wrong(Base, Logged):
        pass
except TypeError as error:
    print(str(error).splitlines()[0])
```

```text [আউটপুট]
Cannot create a consistent method resolution order (MRO) for bases Base, Logged
```

`Base` আগে চাইলেন, অথচ সন্তান `Logged` সবসময় অভিভাবকের আগে থাকে।

### ৪. Composition: "হয়" না "আছে"?

গাড়ি কি ইঞ্জিন **হয়**? না, গাড়ির ইঞ্জিন **আছে**। তখন inheritance নয়, ভেতরে রাখুন:

```python
class Engine:
    def start(self):
        return "ইঞ্জিন চালু"

class Car:
    def __init__(self, engine):
        self.engine = engine

    def start(self):
        return self.engine.start() + ", গাড়ি তৈরি"

print(Car(Engine()).start())
```

```text [আউটপুট]
ইঞ্জিন চালু, গাড়ি তৈরি
```

ইঞ্জিন বদলানো এখন সহজ, আর পরীক্ষার সময় নকল ইঞ্জিনও দেওয়া যায়।

| প্রশ্ন | নিন |
| --- | --- |
| B কি সত্যিই এক ধরনের A? A-র জায়গায় সবখানে B চলবে? | Inheritance |
| B-এর ভেতরে A আছে, বা A-কে ব্যবহার করে? | Composition |
| নিশ্চিত নন? | Composition |

## বলুন তো, আউটপুট কী?

```python
class Parent:
    def __init__(self):
        self.money = 100

class Child(Parent):
    def __init__(self):
        self.toys = 3

try:
    print(Child().money)
except AttributeError as error:
    print(error)
```

::: details উত্তর দেখুন
```text [আউটপুট]
'Child' object has no attribute 'money'
```
`Child` নিজের `__init__` লিখেছে, তাই `Parent`-এরটি আর চলেনি। প্রথমেই `super().__init__()` দিন।
:::

## সাধারণ ভুল

**১. `super().__init__()` ভোলা।** উপরের ধাঁধা।

**২. শুধু কোড বাঁচাতে inheritance।** `class Stack(list)` করলে কেউ `insert(0, ...)` ডেকে নিয়ম ভাঙতে পারে। Stack-এর ভেতরে একটি list **রাখুন**।

**৩. গভীর বংশতালিকা।** ৪-৫ স্তর হলে একটি method কোথায় লেখা, খুঁজতে দিন যায়। ২ স্তরে থাকুন।

**৪. অভিভাবকের কথা ভাঙা।** `Bird.fly()` আছে, আর `Penguin(Bird)` সেখানে error দেয়। তাহলে Penguin আসলে সেই Bird নয়, নকশা বদলান।

## পাঁচ লাইনে সারাংশ

1. `class B(A)`: B সব পায়, দরকারমতো বদলায়।
2. নিজের `__init__` লিখলে `super().__init__()` ডাকুন।
3. Polymorphism: এক ডাক, ভিন্ন সাড়া।
4. একাধিক অভিভাবকে খোঁজা হয় MRO ধরে।
5. "হয়" হলে inheritance, "আছে" হলে composition।

## নিজেকে যাচাই করুন

**১. `Manager` ও `Employee`: কোনটি?**

::: details উত্তর
Manager এক ধরনের Employee, inheritance চলে। তবে একজন যদি পরে পদ বদলান, তাহলে `employee.role` রাখা (composition) বেশি নমনীয়।
:::

**২. `Order` ও `Customer`?**

::: details উত্তর
Order-এর একজন customer **আছে**। Composition।
:::

## হাতে-কলমে

`Push` নামে তৃতীয় পথ যোগ করুন, যেখানে লেখা ২০ অক্ষরের বেশি হলে কেটে `...` বসবে। `Message` class-এ হাত দেওয়া যাবে না।

::: details সমাধান
```python
class Push(Message):
    def __init__(self, to, text):
        if len(text) > 20:
            text = text[:20] + "..."
        super().__init__(to, text)

    def channel(self):
        return "Push"

print(Push("rina", "Your order has been shipped today").send())
```

```text [আউটপুট]
Push → rina: Your order has been ...
```
পুরনো কোড না ছুঁয়ে নতুন ক্ষমতা যোগ হলো।
:::

## রিভিশন

- `super()` কী করে, না ডাকলে কী হয়?
- "হয়" আর "আছে" পরীক্ষাটি তিনটি উদাহরণে চালান।
- Polymorphism নিজের ভাষায়?
