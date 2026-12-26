# ৫৮. LLD ৬: Food Delivery, অর্ডারের জীবন

> **এই অধ্যায় শেষে পারবেন:** অর্ডারের অবস্থা একটি টেবিলে বেঁধে ভুল বদল অসম্ভব করতে, আর rider বাছা ও খবর দেওয়া আলাদা রাখতে।
>
> **আগে জানা দরকার:** [Design pattern](./lld-patterns), [Lift](./elevator)

## গল্প দিয়ে শুরু

অর্ডার "পৌঁছে গেছে" দেখাচ্ছে, অথচ rider এখনো দোকানে দাঁড়িয়ে। আরেকটি "বাতিল", কিন্তু খাবার এসে হাজির। কেউ কোথাও `order.status = "delivered"` লিখেছে, ঠিক সময়ের আগে।

Status শুধু একটি লেখা হলে যে কেউ যেকোনো কিছু বসাতে পারে। অর্ডারের **জীবন** আছে, আর জীবনের ধাপ উল্টানো যায় না।

## সহজ করে ভাবুন: জীবনের ছক

```mermaid
stateDiagram-v2
  [*] --> PLACED
  PLACED --> ACCEPTED: দোকান রাজি
  PLACED --> CANCELLED: গ্রাহক বা দোকান
  ACCEPTED --> READY: রান্না শেষ
  ACCEPTED --> CANCELLED: শুধু দোকান
  READY --> PICKED_UP: rider
  PICKED_UP --> DELIVERED: rider
```

এই ছবিটিই code। প্রতিটি তীরে তিনটি তথ্য: **কোথা থেকে, কোথায়, আর কে পারে**।

## কোডে দেখি

### ১. টেবিলে বাঁধা state machine

```python
from collections import defaultdict

TRANSITIONS = {
    ("PLACED", "accept"): ("ACCEPTED", {"shop"}),
    ("PLACED", "cancel"): ("CANCELLED", {"shop", "customer"}),
    ("ACCEPTED", "finish"): ("READY", {"shop"}),
    ("ACCEPTED", "cancel"): ("CANCELLED", {"shop"}),
    ("READY", "pick_up"): ("PICKED_UP", {"rider"}),
    ("PICKED_UP", "deliver"): ("DELIVERED", {"rider"}),
}

class NotAllowed(Exception):
    pass

class Order:
    def __init__(self, id, items, listeners=()):
        self.id, self.items, self.state = id, items, "PLACED"
        self.history, self.listeners = [("PLACED", 0)], listeners

    def do(self, action, actor, now):
        try:
            target, who = TRANSITIONS[self.state, action]
        except KeyError:
            raise NotAllowed(f"cannot {action} when {self.state}") from None
        if actor not in who:
            raise NotAllowed(f"{actor} cannot {action} when {self.state}")
        self.state = target
        self.history.append((target, now))
        for listener in self.listeners:
            listener(self, target)

order = Order(1, ["tea", "samosa"])
order.do("accept", "shop", now=2)
for action, actor in [("cancel", "customer"), ("deliver", "rider")]:
    try:
        order.do(action, actor, now=3)
    except NotAllowed as error:
        print("refused:", error)
order.do("finish", "shop", 12); order.do("pick_up", "rider", 15); order.do("deliver", "rider", 31)
print(order.state, order.history)
```

```text [আউটপুট]
refused: customer cannot cancel when ACCEPTED
refused: cannot deliver when ACCEPTED
DELIVERED [('PLACED', 0), ('ACCEPTED', 2), ('READY', 12), ('PICKED_UP', 15), ('DELIVERED', 31)]
```

`order.state = ...` পুরো app-এ মাত্র **এক** জায়গায়। নতুন নিয়ম মানে টেবিলে এক লাইন। ছবি আর code হুবহু এক, তাই মেলানোও সহজ।

`history` ফ্রি পাওয়া উপহার: কোন ধাপে কত সময়, ঝগড়া হলে প্রমাণ।

### ২. Observer: খবর দেওয়া আলাদা

```python
outbox = []
MESSAGES = {"ACCEPTED": "cooking now", "PICKED_UP": "on the way", "DELIVERED": "enjoy!", "CANCELLED": "cancelled, money back"}

def notify_customer(order, state):
    if state in MESSAGES:
        outbox.append(f"order {order.id}: {MESSAGES[state]}")

minutes = defaultdict(list)
def measure_kitchen(order, state):
    if state == "READY":
        times = dict(order.history)
        minutes["kitchen"].append(times["READY"] - times["ACCEPTED"])

order = Order(2, ["cake"], listeners=[notify_customer, measure_kitchen])
for action, actor, now in [("accept", "shop", 1), ("finish", "shop", 9), ("pick_up", "rider", 12), ("deliver", "rider", 20)]:
    order.do(action, actor, now)
print(outbox)
print(dict(minutes))
```

```text [আউটপুট]
['order 2: cooking now', 'order 2: on the way', 'order 2: enjoy!']
{'kitchen': [8]}
```

`Order` জানে না SMS বলে কিছু আছে।

### ৩. Rider বাছা: আরেকটি strategy

```python
from dataclasses import dataclass

@dataclass
class Rider:
    name: str
    x: int
    y: int
    carrying: int = 0
    rating: float = 5.0

def distance(rider, shop):
    return abs(rider.x - shop[0]) + abs(rider.y - shop[1])

def nearest_free(riders, shop):
    return min((r for r in riders if r.carrying == 0), key=lambda r: distance(r, shop), default=None)

def balanced(riders, shop):
    can = [r for r in riders if r.carrying < 2]
    return min(can, key=lambda r: distance(r, shop) + 4 * r.carrying - r.rating, default=None)

riders = [Rider("jamal", 1, 1, carrying=1), Rider("tania", 9, 9), Rider("salam", 5, 5, carrying=2)]
for choose in (nearest_free, balanced):
    print(f"{choose.__name__:12}", choose(riders, shop=(0, 0)).name)
```

```text [আউটপুট]
nearest_free tania
balanced     jamal
```

জামাল পাশেই আছেন, হাতে একটি অর্ডার, আরেকটি নিতেই পারেন। তানিয়া ফাঁকা, কিন্তু অনেক দূরে।

### ৪. Rider না বললে

```python
def dispatch(order_id, riders, shop, choose, says_yes):
    asked = []
    while (rider := choose([r for r in riders if r not in asked], shop)) is not None:
        asked.append(rider)
        if says_yes(rider):
            rider.carrying += 1
            return f"order {order_id} -> {rider.name} after asking {len(asked)}"
    return f"order {order_id}: nobody, tell the shop"

print(dispatch(3, riders, (0, 0), balanced, says_yes=lambda r: r.name == "tania"))
print(dispatch(4, riders, (0, 0), balanced, says_yes=lambda r: False))
```

```text [আউটপুট]
order 3 -> tania after asking 2
order 4: nobody, tell the shop
```

"কেউ নেই" একটি **স্বাভাবিক ফল**, exception নয়। তখন কী হবে (দশ মিনিট পরে আবার, নাকি বাতিল আর refund) তা ব্যবসার সিদ্ধান্ত।

## Interviewer-এর পরের প্রশ্ন

- **"দুজন rider একসাথে হ্যাঁ বললে?"** `pick_up`-এর আগে "assign" একটি ধাপ করুন, আর database-এ `UPDATE orders SET rider = ? WHERE id = ? AND rider IS NULL`।
- **"দোকান ১০ মিনিটেও সাড়া না দিলে?"** সময় ধরে একটি actor: `("PLACED", "expire") → CANCELLED, {"system"}`। টেবিলে এক লাইন।
- **"লাখ rider-এর মধ্যে কাছেরজন?"** সবার দূরত্ব মাপা নয়, আগে ম্যাপের ঘর ধরে ছাঁকা ([অধ্যায় ৬৮](./proximity), [অধ্যায় ৬৯](./ride-sharing))।

## বলুন তো, কোনটি চলবে?

`READY` অবস্থায়: (ক) গ্রাহক cancel। (খ) rider pick_up। (গ) shop pick_up। (ঘ) shop finish আবার।

::: details উত্তর দেখুন
শুধু **খ**। ক: `("READY", "cancel")` টেবিলে নেই, খাবার তৈরি। গ: তীর আছে, কিন্তু অনুমতি শুধু rider-এর। ঘ: তীরই নেই। "যা লেখা নেই তা মানা", নিরাপদ design-এর একটি বড় নিয়ম।
:::

## সাধারণ ভুল

**১. `if status == "placed" or status == "accepted" and ...` নানা জায়গায়।** একটি নতুন অবস্থা মানে ১৪টি `if` খোঁজা। টেবিল এক জায়গায়।

**২. অনেকগুলো boolean (`is_paid`, `is_cancelled`, `is_delivered`)।** তিনটিতে আট রকম জোড়া, যার পাঁচটি অসম্ভব, তবু লেখা যায়। একটি অবস্থা রাখুন।

**৩. Listener-এর ভুলে অর্ডার আটকে যাওয়া।** SMS ব্যর্থ হলে `do` থেমে যাবে। আলাদা `try`, আরও ভালো হয় queue বা [outbox](./distributed-transactions)।

## পাঁচ লাইনে সারাংশ

1. অবস্থার ছবিই code: একটি টেবিল।
2. প্রতি তীরে: কোথা থেকে, কোথায়, কে।
3. যা লেখা নেই তা মানা।
4. Rider বাছা strategy, খবর observer।
5. "কেউ নেই" একটি স্বাভাবিক উত্তর।

## নিজেকে যাচাই করুন

**১. State class না টেবিল?**

::: details উত্তর
অবস্থা ধরে শুধু "কোথায় যাওয়া যায়" বদলালে টেবিল। প্রতি অবস্থায় অনেক আলাদা আচরণ হলে class।
:::

**২. Payment কোথায় বসে?**

::: details উত্তর
আলাদা নিজের state machine (PENDING, PAID, REFUNDED)। দুটিকে এক করলে অবস্থার সংখ্যা গুণ হয়ে বাড়ে।
:::

**৩. সময়ের আন্দাজ (ETA)?**

::: details উত্তর
`history`-র পুরোনো ডেটা থেকে: এই দোকানের রান্নার median + দূরত্ব। Listener-টিই সেই তথ্য জমাচ্ছে।
:::

## হাতে-কলমে

"system" actor দিয়ে `expire` যোগ করুন, আর একটি function যেটি ১০ মিনিটের বেশি `PLACED` থাকা অর্ডার বাতিল করে।

::: details সমাধান
```python
TRANSITIONS["PLACED", "expire"] = ("CANCELLED", {"system"})

def expire_old(orders, now, limit=10):
    for o in orders:
        if o.state == "PLACED" and now - o.history[0][1] > limit:
            o.do("expire", "system", now)

orders = [Order(n, ["tea"]) for n in (10, 11)]
orders[1].do("accept", "shop", 4)
expire_old(orders, now=15)
print({o.id: o.state for o in orders})
```

```text [আউটপুট]
{10: 'CANCELLED', 11: 'ACCEPTED'}
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ছবির একটি তীরে কোন তিন তথ্য?
- তিনটি boolean কেন খারাপ?
- রান্নার সময় মাপতে `Order`-এ হাত দিতে হলো না কেন?
