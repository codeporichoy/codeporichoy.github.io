# ৪৯. LLD কী: বাক্সের ভেতরে ঢোকা

> **এই অধ্যায় শেষে পারবেন:** একটি সমস্যার লেখা থেকে class, সম্পর্ক আর method বের করতে, আর তা class ও sequence diagram-এ আঁকতে।
>
> **আগে জানা দরকার:** Python-এর [class](/python/oop-basics)। আগের Part-গুলো না পড়লেও এই Part আলাদা পড়া যায়।

## গল্প দিয়ে শুরু

এতদিন রিনার দোকানের বড় ছবি এঁকেছি: কয়টি রান্নাঘর, কোথায় queue। এবার একটি রান্নাঘরের **ভেতরে** ঢুকি। কোন তাকে কী, কে কার হাতে কী দেয়, নতুন একটি চা যোগ করতে কয় জায়গায় হাত দিতে হয়।

Interview-তে এটি আলাদা একটি রাউন্ড: "Parking lot-এর code design করুন, ৪৫ মিনিট।" সেখানে database বা load balancer কেউ চান না। চান **পরিষ্কার class**, আর নতুন একটি চাওয়া এলে কত কম বদলে তা মেটে।

## সহজ করে ভাবুন: বিশেষ্য আর ক্রিয়া

সমস্যার লেখাটি পড়ুন, আর দাগান:

> "**গ্রাহক** **অর্ডার** দেন। অর্ডারে কয়েকটি **জিনিস** থাকে, প্রতিটির দাম আর পরিমাণ। অর্ডার **বাতিল করা যায়**, রান্না শুরু না হলে। **মোট দাম হিসাব হয়**, সদস্য হলে ছাড়।"

- **বিশেষ্য** → class: গ্রাহক, অর্ডার, জিনিস
- **ক্রিয়া** → method: বাতিল করা, মোট হিসাব
- **"যদি", "তবে"** → নিয়ম: রান্না শুরু না হলে, সদস্য হলে

সব বিশেষ্য class হয় না। "দাম" একটি সংখ্যা, "পরিমাণ"-ও।

## কোডে দেখি

### ১. লেখা থেকে code

```python
from dataclasses import dataclass, field
from enum import Enum

class Status(Enum):
    PLACED = "placed"
    COOKING = "cooking"
    CANCELLED = "cancelled"

@dataclass(frozen=True)
class Customer:
    name: str
    member: bool = False

@dataclass(frozen=True)
class Line:
    item: str
    price: int
    qty: int = 1
    @property
    def total(self):
        return self.price * self.qty

@dataclass
class Order:
    customer: Customer
    lines: list[Line] = field(default_factory=list)
    status: Status = Status.PLACED

    @property
    def total(self):
        total = sum(line.total for line in self.lines)
        return total * 9 // 10 if self.customer.member else total

    def start_cooking(self):
        self._must_be(Status.PLACED)
        self.status = Status.COOKING

    def cancel(self):
        self._must_be(Status.PLACED)
        self.status = Status.CANCELLED

    def _must_be(self, status):
        if self.status is not status:
            raise ValueError(f"order is {self.status.value}")

order = Order(Customer("Mitu", member=True), [Line("tea", 10, 3), Line("samosa", 12, 2)])
print("total:", order.total)
order.start_cooking()
try:
    order.cancel()
except ValueError as error:
    print("cannot cancel:", error)
```

```text [আউটপুট]
total: 48
cannot cancel: order is cooking
```

তিনটি জিনিস খেয়াল করুন:

- নিয়মটি (`_must_be`) অর্ডারের **ভেতরে**, বাইরের কোনো `if`-এ নয়। ভুল অবস্থায় নেওয়ার উপায়ই নেই।
- যা বদলায় না তা `frozen`।
- অবস্থা `Enum`, লেখা নয়, তাই `"cancled"` বানানভুল অসম্ভব।

### ২. Class diagram (UML)

```mermaid
classDiagram
  class Order {
    +Status status
    +total() int
    +start_cooking()
    +cancel()
  }
  class Line {
    +str item
    +int price
    +int qty
  }
  class Customer {
    +str name
    +bool member
  }
  Order "1" *-- "many" Line : থাকে
  Order "many" --> "1" Customer : কার
```

| চিহ্ন | নাম | মানে | উদাহরণ |
| --- | --- | --- | --- |
| `*--` | Composition | মালিক গেলে সে-ও যায় | অর্ডার আর তার লাইন |
| `o--` | Aggregation | রাখে, কিন্তু আলাদাও বাঁচে | দোকান আর কর্মচারী |
| `-->` | Association | চেনে | অর্ডার আর গ্রাহক |
| `<\|--` | Inheritance | এক ধরনের | Card payment এক ধরনের payment |
| `..>` | Dependency | একবার ব্যবহার করে | অর্ডার আর printer |

### ৩. Sequence diagram: কে কখন কাকে ডাকে

```mermaid
sequenceDiagram
  actor M as মিতু
  participant O as Order
  participant K as Kitchen
  M->>O: place()
  O->>K: new_order(order)
  K->>O: start_cooking()
  M->>O: cancel()
  O-->>M: ValueError: cooking
```

Class diagram বলে **কী আছে**, sequence diagram বলে **কী ঘটে**। Interview-তে দুটোই ছোট করে আঁকুন, সব নিখুঁত চিহ্ন নিয়ে ভাববেন না।

### ৪. Inheritance নয়, ভেতরে রাখা

"সদস্যের অর্ডার" কি এক ধরনের অর্ডার? `MemberOrder(Order)` বানানো যায়। তারপর উৎসবের অর্ডার, সদস্যের উৎসবের অর্ডার... Class বাড়ে গুণ হয়ে। তার বদলে যেটুকু **বদলায়** সেটুকু বাইরে আনুন:

```python
def no_discount(total): return total
def member(total): return total * 9 // 10
def festival(total): return max(0, total - 5)

def price(lines, rules):
    total = sum(line.total for line in lines)
    for rule in rules:
        total = rule(total)
    return total

print(price(order.lines, [member, festival]))
print(price(order.lines, []))
```

```text [আউটপুট]
43
54
```

নতুন ছাড় মানে নতুন একটি ছোট function, পুরোনো কিছু না ছুঁয়ে। কথাটির নাম **composition over inheritance**।

## ৪৫ মিনিটের ছয় ধাপ

| মিনিট | কী |
| --- | --- |
| ০–৫ | প্রশ্ন: কী কী লাগবে, কী লাগবে না। দুই-তিনটি কাজ বাছুন |
| ৫–১০ | বিশেষ্য, ক্রিয়া, নিয়ম দাগান। মূল class ৪–৬টি |
| ১০–১৫ | ছোট একটি diagram |
| ১৫–৩৫ | Code: আগে সবচেয়ে দরকারি পথটি, চালু অবস্থায় |
| ৩৫–৪০ | "যদি নতুন ধরন আসে?" "দুজন একসাথে এলে?" |
| ৪০–৪৫ | একটি উদাহরণ হাতে চালিয়ে দেখানো |

চলা ছোট code সব সময় না-চলা বড় design-এর চেয়ে ভালো।

## বলুন তো, Class, না attribute?

Library-র সমস্যায়: "বইয়ের নাম, লেখক আর একাধিক **কপি** আছে। সদস্য একটি কপি ১৪ দিনের জন্য নেন। দেরি হলে জরিমানা।" কোনগুলো class?

::: details উত্তর দেখুন
**Book** (নাম, লেখক), **Copy** (আলাদা, কারণ হারায়, ধার যায় কপি, বই নয়), **Member**, **Loan** (কে, কোন কপি, কবে)। জরিমানা `Loan`-এর একটি **হিসাব**, class নয়। লেখক একটি লেখা হতে পারে, যদি না লেখক ধরে খোঁজা লাগে।

`Loan` ধরতে পারাটাই এখানে আসল পরীক্ষা: **ঘটনাও** class হয়।
:::

## সাধারণ ভুল

**১. একটি `Manager` class যে সব জানে, সব করে।** প্রতিটি বদলে সেটিতেই হাত। কাজটি যার তথ্য, তাকে দিন।

**২. শুধু ডেটার থলে, আর সব নিয়ম বাইরে।** একই নিয়ম পাঁচ জায়গায়, একটি ভুলে যাওয়া। নিয়ম ডেটার পাশে রাখুন।

**৩. শুরুতেই pattern খোঁজা।** আগে সরল code। ব্যথা টের পেলে pattern ([অধ্যায় ৫১](./lld-patterns))।

## পাঁচ লাইনে সারাংশ

1. বিশেষ্য class, ক্রিয়া method, "যদি" নিয়ম।
2. নিয়ম রাখুন ভেতরে, ভুল অবস্থা অসম্ভব করুন।
3. অবস্থা Enum, না-বদলানো জিনিস frozen।
4. যা বদলায় তা আলাদা করুন, inheritance-এর আগে composition।
5. আগে চলা ছোট code, তারপর বাড়ানো।

## নিজেকে যাচাই করুন

**১. HLD আর LLD রাউন্ডে আলাদা কী চায়?**

::: details উত্তর
HLD-তে সংখ্যা, database, ভেঙে পড়া। LLD-তে class, নিয়ম, বাড়ানোর সুবিধা, আর চলা code।
:::

**২. সব property-তে getter-setter লাগে?**

::: details উত্তর
Python-এ না। সরাসরি attribute, আর নিয়ম লাগলে পরে `@property`।
:::

**৩. Class না function?**

::: details উত্তর
অবস্থা আর নিয়ম একসাথে থাকলে class। শুধু হিসাব হলে function-ই যথেষ্ট।
:::

## হাতে-কলমে

ওপরের library থেকে `Loan` লিখুন: ১৪ দিন, তারপর দিনে ৫ টাকা জরিমানা। তারিখ বাইরে থেকে দিন, যেন test করা যায়।

::: details সমাধান
```python
from datetime import date, timedelta

@dataclass
class Loan:
    copy_id: int
    member: str
    taken: date
    returned: date | None = None
    DAYS, FINE = 14, 5

    @property
    def due(self):
        return self.taken + timedelta(days=self.DAYS)

    def fine(self, today):
        late = ((self.returned or today) - self.due).days
        return max(0, late) * self.FINE

loan = Loan(7, "mitu", date(2026, 1, 1))
print(loan.due, loan.fine(date(2026, 1, 10)), loan.fine(date(2026, 1, 20)))
```

```text [আউটপুট]
2026-01-15 0 25
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- লেখা থেকে class বের করার তিন দাগ?
- `*--` আর `-->`-এর তফাত?
- `MemberOrder(Order)` কেন খারাপ ভাবনা?
