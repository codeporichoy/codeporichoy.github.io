# ৫১. Design Pattern: চেনা ব্যথার চেনা ওষুধ

> **এই অধ্যায় শেষে পারবেন:** LLD-তে সবচেয়ে বেশি লাগে এমন আটটি pattern-এর ব্যথা চিনতে, আর Python-এ ছোট করে লিখতে।
>
> **আগে জানা দরকার:** [SOLID](./solid)

## গল্প দিয়ে শুরু

নতুন রাঁধুনি এসে বলল, "আমি একটা দারুণ উপায় বের করেছি: আগে মসলা ভেজে তারপর..."। রিনা হাসলেন, "ওটাকে বাগাড় বলে।"

Pattern মানে নতুন আবিষ্কার নয়, বহুবার করা কাজের **নাম**। নামের লাভ দুটি: ব্যথা চিনলে ওষুধ মনে পড়ে, আর "এখানে strategy" বললে পুরো দল বোঝে।

## সহজ করে ভাবুন: ব্যথা থেকে নাম

| ব্যথা | Pattern | কোথায় লাগবে |
| --- | --- | --- |
| একই কাজ, নানা উপায়, চলতে চলতে বদলায় | **Strategy** | ভাড়া, ছাড়, ভাগ |
| অবস্থা ধরে আচরণ বদলায় | **State** | অর্ডার, lift, ticket machine |
| একজন নড়লে অনেকে জানবে | **Observer** | Notification, stock |
| কোনটি বানাব তা তথ্য দেখে | **Factory** | গাড়ির ধরন, ফাইলের ধরন |
| মূল জিনিসে একের ওপর এক স্তর | **Decorator** | Topping, log, cache |
| কাজকে জিনিস বানানো, যাতে ফেরানো যায় | **Command** | Undo, queue |
| অমিল দুটি plug জোড়া | **Adapter** | বাইরের library |
| একজন না পারলে পরেরজন | **Chain of responsibility** | অনুমোদন, middleware |

Python বইয়ের [Design Pattern](/python/design-patterns) অধ্যায়ে এগুলোর ভাষার দিকটি আছে। এখানে দেখব **কখন হাত বাড়াবেন**।

## কোডে দেখি

### ১. Strategy

```python
def by_hour(minutes): return -(-minutes // 60) * 40
def flat_day(minutes): return 200
def free_first_half_hour(minutes): return 0 if minutes <= 30 else by_hour(minutes)

class Parking:
    def __init__(self, pricing):
        self.pricing = pricing
    def bill(self, minutes):
        return self.pricing(minutes)

lot = Parking(by_hour)
print(lot.bill(90))
lot.pricing = free_first_half_hour
print(lot.bill(20), lot.bill(90))
```

```text [আউটপুট]
80
0 80
```

Java-তে তিনটি class লাগত, Python-এ function-ই strategy। LLD-র সবচেয়ে বেশি ব্যবহৃত pattern এটিই।

### ২. State

`if self.status == ...` প্রতিটি method-এ ছড়িয়ে পড়লে:

```python
class Idle:
    def insert_coin(self, m): m.state = HasCoin(); return "choose a drink"
    def press(self, m): return "coin first"

class HasCoin:
    def insert_coin(self, m): return "you already paid"
    def press(self, m):
        m.cups -= 1
        m.state = Idle() if m.cups else SoldOut()
        return "here is your tea"

class SoldOut:
    def insert_coin(self, m): return "sold out, coin returned"
    def press(self, m): return "sold out"

class Machine:
    def __init__(self, cups): self.cups, self.state = cups, Idle()
    def insert_coin(self): return self.state.insert_coin(self)
    def press(self): return self.state.press(self)

m = Machine(cups=1)
print([m.press(), m.insert_coin(), m.insert_coin(), m.press(), m.insert_coin()])
```

```text [আউটপুট]
['coin first', 'choose a drink', 'you already paid', 'here is your tea', 'sold out, coin returned']
```

প্রতিটি অবস্থা নিজের নিয়ম জানে। অবস্থা তিনটি আর কাজ দুটি হলে একটি ছোট টেবিলও চলে ([অধ্যায় ৫৮](./food-delivery)-তে দেখবেন)। আচরণ অনেক আলাদা হলে তবেই class।

### ৩. Observer

```python
class Stock:
    def __init__(self): self.count, self.watchers = 0, []
    def watch(self, fn):
        self.watchers.append(fn)
        return lambda: self.watchers.remove(fn)
    def set(self, count):
        self.count = count
        for fn in list(self.watchers):
            fn(count)

stock, seen = Stock(), []
stop = stock.watch(lambda n: seen.append(f"board: {n}"))
stock.watch(lambda n: n < 3 and seen.append("buy more!"))
stock.set(10); stock.set(2); stop(); stock.set(1)
print(seen)
```

```text [আউটপুট]
['board: 10', 'board: 2', 'buy more!', 'buy more!']
```

`stop` ফেরত দেওয়াটি জরুরি। নাম কাটাতে না পারলে মরা শ্রোতারা জমতেই থাকে (memory leak)।

এটি এক process-এর ভেতরে। অনেক server-এ একই ভাবনার নাম [pub/sub](./event-log)।

### ৪. Factory

```python
class Bike: spots = 1
class Car: spots = 2
class Truck: spots = 6

VEHICLES = {"bike": Bike, "car": Car, "truck": Truck}

def make_vehicle(kind):
    try:
        return VEHICLES[kind]()
    except KeyError:
        raise ValueError(f"unknown vehicle {kind!r}, expected one of {sorted(VEHICLES)}") from None

print(make_vehicle("truck").spots)
try:
    make_vehicle("plane")
except ValueError as error:
    print(error)
```

```text [আউটপুট]
6
unknown vehicle 'plane', expected one of ['bike', 'car', 'truck']
```

"কোনটি বানাব" সিদ্ধান্তটি এক জায়গায়। বাকি code শুধু `spots` জানে।

### ৫. Decorator

```python
class Tea:
    price, name = 10, "tea"

class Extra:
    def __init__(self, inner, name, price):
        self.name, self.price = f"{inner.name} + {name}", inner.price + price

cup = Extra(Extra(Tea(), "ginger", 5), "milk", 8)
print(cup.name, cup.price)
```

```text [আউটপুট]
tea + ginger + milk 23
```

`GingerMilkTea`, `GingerTea`, `MilkTea`... class-এর বিস্ফোরণ এড়ানো গেল। Function-এ এর রূপ Python-এর `@decorator`, আর [gateway](./proxy-gateway)-এর middleware।

### ৬. Command: undo

```python
class AddItem:
    def __init__(self, order, item): self.order, self.item = order, item
    def do(self): self.order.append(self.item)
    def undo(self): self.order.remove(self.item)

class Editor:
    def __init__(self): self.done, self.undone = [], []
    def run(self, command):
        command.do(); self.done.append(command); self.undone.clear()
    def undo(self):
        if self.done:
            command = self.done.pop(); command.undo(); self.undone.append(command)
    def redo(self):
        if self.undone:
            command = self.undone.pop(); command.do(); self.done.append(command)

order, editor = [], Editor()
editor.run(AddItem(order, "tea")); editor.run(AddItem(order, "cake"))
editor.undo(); print(order)
editor.redo(); print(order)
```

```text [আউটপুট]
['tea']
['tea', 'cake']
```

কাজটি এখন একটি জিনিস: জমানো, ফেরানো, queue-তে পাঠানো সবই যায়।

### ৭. Adapter আর chain

```python
class OldPrinter:
    def print_bangla_line(self, text, size): return f"[{size}] {text}"

def as_logger(printer):
    return lambda text: printer.print_bangla_line(text, 12)

print(as_logger(OldPrinter())("bill 42"))

def approve(amount, chain):
    for name, limit in chain:
        if amount <= limit:
            return name
    return "nobody"

chain = [("karim", 100), ("rina", 5_000)]
print([approve(a, chain) for a in (50, 900, 90_000)])
```

```text [আউটপুট]
[12] bill 42
['karim', 'rina', 'nobody']
```

## কোনটির থেকে সাবধান

**Singleton** ("একটিই থাকবে") সবচেয়ে চেনা, আর সবচেয়ে বেশি ভুল ব্যবহার হয়। এটি আসলে সাজপোশাক পরা global variable: test-এ এক জায়গার দাগ অন্য জায়গায় লাগে। একটি জিনিস লাগলে একবার বানিয়ে যাদের দরকার তাদের **হাতে দিন** ([SOLID](./solid)-এর D)। Python-এ module নিজেই একবার তৈরি হয়।

আর strategy ও state-এর তফাত নিয়ে interview-তে প্রায়ই জিজ্ঞেস করে: ছবি একই, উদ্দেশ্য আলাদা। **Strategy বাইরের কেউ বেছে দেয়, state নিজে নিজে বদলায়।**

## বলুন তো, কোন pattern?

(ক) Lift চলছে, থেমে আছে, দরজা খোলা: বোতামে আলাদা আচরণ। (খ) লেখার app-এ Ctrl+Z। (গ) Splitwise-এ সমান ভাগ, শতাংশে ভাগ, ঠিক অঙ্কে ভাগ। (ঘ) পুরোনো bank-এর XML API-কে নিজের `pay()`-এর মতো দেখানো। (ঙ) দাম কমলে জানতে চাওয়া মানুষদের খবর।

::: details উত্তর দেখুন
ক: State। খ: Command। গ: Strategy। ঘ: Adapter। ঙ: Observer।
:::

## সাধারণ ভুল

**১. Pattern-এর নাম মুখস্থ, ব্যথা অজানা।** "এখানে factory দিলাম" কেন? "নতুন গাড়ি এলে এক লাইন বদলাবে" বলতে না পারলে দেবেন না।

**২. Java-র ছবি হুবহু Python-এ।** অর্ধেক pattern Python-এ একটি function বা dict।

**৩. দুটি `if`-এর জন্য strategy।** `if` খারাপ নয়। একই `if` তিন জায়গায় ছড়ালে খারাপ।

## পাঁচ লাইনে সারাংশ

1. Pattern = চেনা ব্যথার নাম দেওয়া ওষুধ।
2. Strategy: উপায় বদলায়। State: অবস্থা বদলায়।
3. Observer: একজন নড়লে অনেকে জানে।
4. Factory বানায়, decorator মোড়ায়, command ফেরায়।
5. Singleton নয়, হাতে দিন।

## নিজেকে যাচাই করুন

**১. Interview-তে pattern-এর নাম বলা জরুরি?**

::: details উত্তর
বললে ভালো, কিন্তু আগে ব্যথাটি। "ভাড়ার নিয়ম বদলাবে, তাই আলাদা রাখছি, মানে strategy।"
:::

**২. Observer-এ একজন শ্রোতা error দিলে?**

::: details উত্তর
বাকিরা খবর পাবে না। প্রতিটিকে আলাদা `try`-এ রাখুন, আর ভুলটি জমান।
:::

**৩. MVC কি pattern?**

::: details উত্তর
হ্যাঁ, বড় মাপের। ডেটা, পর্দা আর নিয়ন্ত্রণ আলাদা রাখা, অর্থাৎ S নিয়মটি পুরো app-এ।
:::

## হাতে-কলমে

`Editor`-এ "সব জিনিসের দাম ১০% কমাও" command যোগ করুন, undo-সহ। সাবধান: উল্টো হিসাব (১১% বাড়ানো) করলে পুরোনো দাম হুবহু ফেরে না।

::: details সমাধান
```python
class Discount:
    def __init__(self, prices, percent): self.prices, self.percent = prices, percent
    def do(self):
        self.before = dict(self.prices)
        for k in self.prices:
            self.prices[k] = self.prices[k] * (100 - self.percent) // 100
    def undo(self):
        self.prices.update(self.before)

prices, editor = {"tea": 15, "cake": 45}, Editor()
editor.run(Discount(prices, 10)); print(prices)
editor.undo(); print(prices)
```

```text [আউটপুট]
{'tea': 13, 'cake': 40}
{'tea': 15, 'cake': 45}
```

উল্টো হিসাব করা না গেলে **আগের অবস্থা রেখে দিন**। এর নাম memento, আরেকটি pattern।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- আট ব্যথা, আট নাম: কয়টি পারলেন?
- Strategy আর state-এর তফাত?
- Singleton-এর বদলে কী?
