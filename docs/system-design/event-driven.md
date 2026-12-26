# ৩৬. Event-Driven: CQRS ও Event Sourcing

> **এই অধ্যায় শেষে পারবেন:** Command আর event আলাদা করতে, event sourcing দিয়ে অতীত ফিরিয়ে আনতে, আর এই জটিলতা কখন না নেওয়া ভালো তা বলতে।
>
> **আগে জানা দরকার:** [Event log](./event-log)

## গল্প দিয়ে শুরু

অর্ডার হলে রিনার code একে একে সবাইকে ডাকে: রান্নাঘর, SMS, হিসাব, point। নতুন "জন্মদিনের ছাড়" যোগ করতে করিমকে অর্ডারের code-এ হাত দিতে হলো, আর SMS কোম্পানি বন্ধ থাকায় সেদিন **অর্ডার নেওয়াই** বন্ধ রইল।

উল্টো করে ভাবুন। অর্ডার service শুধু ঘোষণা দিক: **"অর্ডার ৪২ হয়েছে।"** যার যা করার, সে শুনে করুক।

## সহজ করে ভাবুন: হুকুম আর খবর

| | Command | Event |
| --- | --- | --- |
| বাক্য | "চা **বানাও**" | "অর্ডার **হয়েছে**" |
| কাল | ভবিষ্যৎ, না-ও হতে পারে | অতীত, আর বদলায় না |
| কার জন্য | একজন নির্দিষ্ট | যে শুনতে চায় |
| ব্যর্থ হলে | যে হুকুম দিয়েছে সে সামলায় | যে শুনছে সে সামলায় |

## কোডে দেখি

### ১. Event bus

```python
from collections import defaultdict

class Bus:
    def __init__(self):
        self.listeners = defaultdict(list)
        self.failed = []
    def on(self, event, handler):
        self.listeners[event].append(handler)
    def publish(self, event, data):
        for handler in self.listeners[event]:
            try:
                handler(data)
            except Exception as error:
                self.failed.append((handler.__name__, str(error)))

bus = Bus()
done = []
def kitchen(order): done.append(f"cook {order['item']}")
def sms(order): raise ConnectionError("sms company is down")
def points(order): done.append(f"{order['user']} +{order['total'] // 10} points")

for handler in (kitchen, sms, points):
    bus.on("order.created", handler)
bus.publish("order.created", {"item": "tea", "user": "mitu", "total": 50})
print(done)
print("to retry:", bus.failed)
```

```text [আউটপুট]
['cook tea', 'mitu +5 points']
to retry: [('sms', 'sms company is down')]
```

SMS বন্ধ, অর্ডার বন্ধ হয়নি। নতুন শ্রোতা যোগ করতে অর্ডারের code ছুঁতে হবে না। বাস্তবে মাঝে থাকে একটি log বা queue।

**দাম:** "অর্ডার হলে কী কী হয়?" প্রশ্নের উত্তর আর এক জায়গায় লেখা নেই। তাই ঘটনার একটি তালিকা রাখুন, আর প্রতিটিতে id ([অধ্যায় ৪৩](./observability))।

### ২. CQRS: লেখার খাতা আর পড়ার খাতা আলাদা

লেখার সময় চাই নিয়ম, পড়ার সময় চাই গতি। একই টেবিল দুটোতে সেরা হয় না:

```python
orders = {}
dashboard = {"cups": 0, "money": 0, "by_item": defaultdict(int)}

def handle_create_order(order_id, item, qty, price):
    if qty <= 0:
        raise ValueError("quantity must be positive")
    orders[order_id] = {"item": item, "qty": qty, "total": qty * price}
    project({"type": "created", "item": item, "qty": qty, "total": qty * price})

def project(event):
    dashboard["cups"] += event["qty"]
    dashboard["money"] += event["total"]
    dashboard["by_item"][event["item"]] += event["qty"]

handle_create_order(1, "tea", 3, 10)
handle_create_order(2, "samosa", 2, 12)
handle_create_order(3, "tea", 1, 10)
print(dashboard["cups"], "items,", dashboard["money"], "taka,", dict(dashboard["by_item"]))
```

```text [আউটপুট]
6 items, 64 taka, {'tea': 4, 'samosa': 2}
```

Dashboard খুলতে এখন যোগ করতে হয় না, তৈরিই আছে। বাস্তবে `project` চলে আলাদা জায়গায়, একটু দেরিতে, তাই পড়ার খাতা **একটু বাসি** ([অধ্যায় ২৮](./consistency)-এর read-your-writes মনে রাখুন)।

### ৩. Event sourcing: অবস্থা নয়, ঘটনা জমানো

সাধারণ database রাখে "এখন জমা ৩৫০"। কেন ৩৫০, তা হারিয়ে গেছে। Event sourcing রাখে সব ঘটনা, আর "এখন" হিসাব করে নেয়। ব্যাংকের খাতা শত বছর ধরে এভাবেই।

```python
events = [
    (1, "opened", 0),
    (2, "deposited", 500),
    (5, "withdrew", 200),
    (8, "deposited", 50),
]

def balance(events, until=10**9):
    total = 0
    for day, kind, amount in events:
        if day <= until:
            total += {"opened": 0, "deposited": 1, "withdrew": -1}[kind] * amount
    return total

print("today   :", balance(events))
print("on day 4:", balance(events, until=4))

largest = max((amount, day) for day, kind, amount in events if kind == "withdrew")
print("a question nobody planned for, largest withdrawal:", largest)
```

```text [আউটপুট]
today   : 350
on day 4: 500
a question nobody planned for, largest withdrawal: (200, 5)
```

অতীতের যেকোনো দিন, আগে না-ভাবা যেকোনো প্রশ্ন, আর পুরো audit, বিনামূল্যে।

### ৪. Snapshot আর ভুল সারানো

```python
snapshot = (5, balance(events, until=5))

def fast_balance(snapshot, events):
    day, total = snapshot
    return total + balance([e for e in events if e[0] > day])

print("from the snapshot:", fast_balance(snapshot, events))
events.append((9, "deposited", 30))
events.append((10, "withdrew", 30))
print("a mistake and its correction:", balance(events), "- both stay in the book")
```

```text [আউটপুট]
from the snapshot: 350
a mistake and its correction: 350 - both stay in the book
```

লাখ ঘটনা প্রতিবার যোগ করা ধীর, তাই মাঝে মাঝে **snapshot**। আর ভুল কখনো মোছা হয় না, উল্টো একটি ঘটনা যোগ হয়।

## কখন নেবেন না

| | নিন | নেবেন না |
| --- | --- | --- |
| Event bus | কয়েকটি স্বাধীন জিনিস একই ঘটনায় নড়ে | দুটি function, একটি অন্যটিকে ডাকে |
| CQRS | পড়া আর লেখার চেহারা একদম আলাদা, পড়া অনেক বেশি | সাধারণ CRUD |
| Event sourcing | টাকা, audit, আইনি ইতিহাস | Blog, profile |

তিনটিই **একটি অংশে** নেওয়া যায়, পুরো app-এ নয়। Event sourcing-এর সবচেয়ে কষ্টের জায়গা পাঁচ বছর পরে: পুরোনো ঘটনার গড়ন বদলানো যায় না, তাই সব পুরোনো গড়ন চিরকাল পড়তে জানতে হয়। আর "আমার তথ্য মুছে দিন" আইনি অনুরোধ? ব্যক্তিগত তথ্য ঘটনার বাইরে রাখুন, বা আলাদা key দিয়ে encrypt করে key ফেলে দিন।

## বলুন তো, Command না event?

(ক) `SendInvoice` (খ) `InvoiceSent` (গ) `PaymentFailed` (ঘ) `ReserveSeat` (ঙ) `UserMovedToDhaka`

::: details উত্তর দেখুন
Command: ক, ঘ। Event: খ, গ, ঙ। **নামেই ধরা যায়: অতীত কাল হলে event।** `PaymentFailed`-ও একটি ঘটনা, ব্যর্থতাও ঘটে যাওয়া সত্য।
:::

## সাধারণ ভুল

**১. Event-এর নামে হুকুম দেওয়া (`PleaseSendSms`)।** বক্তা তখনো শ্রোতাকে চেনে, লাভ শূন্য। ঘটনাটি বলুন, কাজটি নয়।

**২. Event-এ শুধু id পাঠানো, আর দশ শ্রোতার দশবার ফিরতি প্রশ্ন।** অর্ডার service-ই ডুবে যায়। শ্রোতাদের যা লাগে তা সাথে দিন (event-carried state)।

**৩. Handler-এর ভেতরে আবার event, তার ভেতরে আবার।** চক্র হয়ে অনন্তকাল ঘুরতে পারে। শৃঙ্খলটি একবার এঁকে দেখুন।

## পাঁচ লাইনে সারাংশ

1. Command হুকুম, event ঘটে যাওয়া খবর।
2. Event-এ সবাই আলাদা হয়, কিন্তু পুরো গল্প ছড়িয়ে পড়ে।
3. CQRS: লেখার আর পড়ার আলাদা চেহারা।
4. Event sourcing: ঘটনাই আসল, এখনকার অবস্থা হিসাব করা।
5. তিনটিই দরকারের জায়গায়, সবখানে নয়।

## নিজেকে যাচাই করুন

**১. Event দুবার এলে dashboard ভুল হবে?**

::: details উত্তর
হ্যাঁ, যোগ হয়ে যাবে। প্রতিটি event-এর id রেখে দেখা হলে বাদ দিন।
:::

**২. Read model নষ্ট হলে?**

::: details উত্তর
মুছে ফেলে ঘটনাগুলো শুরু থেকে চালান। এটিই এর বড় আরাম।
:::

**৩. Event-এর গড়ন বদলাব কীভাবে?**

::: details উত্তর
নতুন ঘর যোগ করুন, পুরোনো ঘর রাখুন। বড় বদলে `order.created.v2`। API-র মতোই ([অধ্যায় ১০](./api-design))।
:::

## হাতে-কলমে

অর্ডারের ঘটনা থেকে (`created`, `paid`, `cancelled`) এখনকার status বের করুন, আর অসম্ভব ক্রম (`paid`-এর আগে `created` নেই) ধরে ফেলুন।

::: details সমাধান
```python
ALLOWED = {None: {"created"}, "created": {"paid", "cancelled"}, "paid": {"cancelled"}, "cancelled": set()}

def status(events):
    state = None
    for event in events:
        if event not in ALLOWED[state]:
            raise ValueError(f"{event} cannot follow {state}")
        state = event
    return state

print(status(["created", "paid"]))
for bad in (["paid"], ["created", "cancelled", "paid"]):
    try:
        status(bad)
    except ValueError as error:
        print("refused:", error)
```

```text [আউটপুট]
paid
refused: paid cannot follow None
refused: paid cannot follow cancelled
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Command আর event: কাল দিয়ে আলাদা করুন।
- Event sourcing-এ গত মঙ্গলবারের জমা কীভাবে বের করবেন?
- কোথায় CQRS বাড়াবাড়ি?
