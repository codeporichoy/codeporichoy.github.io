# ৫৪. LLD ২: Parking Lot

> **এই অধ্যায় শেষে পারবেন:** সবচেয়ে বিখ্যাত LLD প্রশ্নটির পরিষ্কার উত্তর লিখতে, যেখানে নতুন গাড়ি, নতুন ভাড়া আর একসাথে দুজন, তিনটিই সামলানো।
>
> **আগে জানা দরকার:** [Design pattern](./lld-patterns), [Concurrency](./lld-concurrency)

## গল্প দিয়ে শুরু

রিনার দোকানের পাশে গাড়ি রাখার জায়গা হলো: bike, গাড়ি, truck। প্রথম দিন করিম খাতায় লিখল। দ্বিতীয় দিন এক truck গাড়ির জায়গায়, আর দুজনকে একই জায়গার টিকিট।

প্রশ্নটি সহজ শোনায়, তাই এত প্রিয়। ভেতরে লুকিয়ে আছে তিনটি বাছাই: **জায়গা খোঁজা**, **ভাড়া**, আর **একসাথে দুজন**।

## সহজ করে ভাবুন: আগে প্রশ্ন, তারপর ছবি

ধরে নিলাম: কয়েক তলা, তিন মাপের জায়গা (S, M, L), ছোট গাড়ি বড় জায়গায় বসতে পারে, ভাড়া ঘণ্টা ধরে, টিকিট হারালে আলাদা কথা।

```mermaid
classDiagram
  class ParkingLot {
    +enter(plate, size, now) Ticket
    +leave(ticket_id, now) int
  }
  class Spot {
    +int floor
    +int number
    +Size size
  }
  class Ticket {
    +int id
    +Spot spot
    +entered
  }
  class Pricing {
    <<function>>
  }
  ParkingLot "1" *-- "many" Spot
  ParkingLot --> Ticket
  ParkingLot --> Pricing
```

`Car`, `Bike`, `Truck` আলাদা class লাগছে? তাদের আচরণে কোনো তফাত নেই, শুধু **মাপে**। তাই একটি `Size`-ই যথেষ্ট। এই সংযমটিই পরীক্ষক খোঁজেন।

## কোডে দেখি

### ১. ছোট জিনিসগুলো

```python
import heapq, itertools, threading
from dataclasses import dataclass
from enum import IntEnum

class Size(IntEnum):
    S = 1
    M = 2
    L = 3

@dataclass(frozen=True, order=True)
class Spot:
    floor: int
    number: int
    size: Size

@dataclass(frozen=True)
class Ticket:
    id: int
    plate: str
    spot: Spot
    size: Size
    entered: int

class LotFull(Exception):
    pass
```

### ২. ভাড়া: strategy

```python
RATES = {Size.S: 10, Size.M: 40, Size.L: 100}

def hourly(ticket, now):
    hours = max(1, -(-(now - ticket.entered) // 60))
    return hours * RATES[ticket.size]

def capped(pricing, most):
    return lambda ticket, now: min(most, pricing(ticket, now))
```

ভাড়া **গাড়ির** মাপে, জায়গার নয়। Bike-কে জায়গা নেই বলে truck-এর জায়গায় বসালে বাড়তি নেওয়া অন্যায়। এমন ছোট সিদ্ধান্ত মুখে বলুন।

### ৩. মূল class

ফাঁকা জায়গা খুঁজতে সব ঘাঁটা O(n)। প্রতি মাপের ফাঁকা জায়গা একটি **heap**-এ রাখলে সবচেয়ে কাছেরটি সব সময় ওপরে, O(log n):

```python
class ParkingLot:
    def __init__(self, spots, pricing=hourly):
        self.free = {size: [] for size in Size}
        for spot in spots:
            heapq.heappush(self.free[spot.size], spot)
        self.pricing, self.active, self.plates = pricing, {}, set()
        self.ids, self.lock = itertools.count(1), threading.Lock()

    def enter(self, plate, size, now):
        with self.lock:
            if plate in self.plates:
                raise ValueError(f"{plate} is already inside")
            for fits in Size:
                if fits >= size and self.free[fits]:
                    spot = heapq.heappop(self.free[fits])
                    ticket = Ticket(next(self.ids), plate, spot, size, now)
                    self.active[ticket.id] = ticket
                    self.plates.add(plate)
                    return ticket
            raise LotFull(size.name)

    def leave(self, ticket_id, now):
        with self.lock:
            ticket = self.active.pop(ticket_id, None)
            if ticket is None:
                raise ValueError("unknown or used ticket")
            self.plates.remove(ticket.plate)
            heapq.heappush(self.free[ticket.spot.size], ticket.spot)
        return self.pricing(ticket, now)

    def board(self):
        return {size.name: len(spots) for size, spots in self.free.items()}

lot = ParkingLot([Spot(1, 1, Size.S), Spot(1, 2, Size.M), Spot(2, 1, Size.M), Spot(2, 2, Size.L)])
bike = lot.enter("DHA-11", Size.S, now=0)
bike2 = lot.enter("DHA-12", Size.S, now=0)
print("second bike got a", bike2.spot.size.name, "spot |", lot.board())
print("bike pays", lot.leave(bike.id, now=61), "| second bike pays", lot.leave(bike2.id, now=30))
```

```text [আউটপুট]
second bike got a M spot | {'S': 0, 'M': 1, 'L': 1}
bike pays 20 | second bike pays 10
```

`for fits in Size` ছোট থেকে বড় যায়, তাই bike আগে S খোঁজে, না পেলে M। মাপ `IntEnum` বলে `>=` চলে।

### ৪. যা যা ভুল হতে পারে

```python
truck = lot.enter("CTG-9", Size.L, now=0)
for attempt in (
    lambda: lot.enter("CTG-10", Size.L, now=5),
    lambda: lot.enter("CTG-9", Size.L, now=5),
    lambda: lot.leave(bike.id, now=70),
):
    try:
        attempt()
    except (LotFull, ValueError) as error:
        print(type(error).__name__, "-", error)
```

```text [আউটপুট]
LotFull - L
ValueError - CTG-9 is already inside
ValueError - unknown or used ticket
```

ব্যবহৃত টিকিট আবার দিলে ফেরত, কারণ `pop` সেটি আগেই তুলে নিয়েছে।

### ৫. একসাথে দুইশো গাড়ি

```python
lot = ParkingLot([Spot(1, n, Size.M) for n in range(50)])
tickets, turned_away = [], []

def arrive(n):
    try:
        tickets.append(lot.enter(f"car{n}", Size.M, now=0))
    except LotFull:
        turned_away.append(n)

threads = [threading.Thread(target=arrive, args=(n,)) for n in range(200)]
for t in threads: t.start()
for t in threads: t.join()
print(len(tickets), "parked,", len({t.spot for t in tickets}), "different spots,", len(turned_away), "turned away")
```

```text [আউটপুট]
50 parked, 50 different spots, 150 turned away
```

## নতুন চাওয়া এলে

| চাওয়া | কোথায় হাত |
| --- | --- |
| রাতে অর্ধেক ভাড়া | নতুন একটি pricing function |
| Electric গাড়ির charger | `Spot`-এ `charger: bool`, আর খোঁজার নিয়ম আলাদা strategy |
| দশটি ফটক | কিছুই না, lock আছে; আলাদা computer হলে database, `UPDATE spots SET taken = true WHERE id = ? AND taken = false` |
| আগে থেকে booking | নতুন class `Reservation`, মেয়াদসহ ([অধ্যায় ৫৬](./movie-ticket)-এর মতো) |
| হারানো টিকিট | `plates`-কে set থেকে `plate → ticket` বানান |

```python
lot = ParkingLot([Spot(1, 1, Size.M)], pricing=capped(hourly, most=200))
t = lot.enter("DHA-77", Size.M, now=0)
print("a whole day costs", lot.leave(t.id, now=24 * 60))
```

```text [আউটপুট]
a whole day costs 200
```

## বলুন তো, ভাড়া কত?

গাড়ি (M, ঘণ্টায় ৪০) ঢুকল ০ মিনিটে। বেরোল ৬০ মিনিটে, আরেকটি ৬১ মিনিটে।

```python
t = Ticket(1, "x", Spot(1, 1, Size.M), Size.M, 0)
print(hourly(t, 60), hourly(t, 61), hourly(t, 0))
```

::: details উত্তর দেখুন
```text [আউটপুট]
40 80 40
```

৪০, ৮০, আর সাথে সাথে বেরোলেও ৪০, কারণ `max(1, ...)`। `-(-a // b)` হলো Python-এ ওপরের দিকে পূর্ণ করার কৌশল। সীমানার এই তিনটি মান দিয়েই test লিখুন।
:::

## সাধারণ ভুল

**১. `Vehicle` থেকে `Car`, `Bike`, `Truck`, `ElectricCar`।** আচরণ এক হলে class বাড়িয়ে লাভ নেই। একটি মান (`size`) দিন।

**২. `ParkingLot` নিজেই `datetime.now()` ডাকে।** "২৫ ঘণ্টা পরের ভাড়া" test করতে ২৫ ঘণ্টা দাঁড়াতে হবে! সময় বাইরে থেকে দিন।

**৩. টাকা float-এ।** পয়সায় হিসাব, পূর্ণ সংখ্যায়।

## পাঁচ লাইনে সারাংশ

1. তফাত শুধু মানে হলে আলাদা class নয়।
2. ফাঁকা জায়গা মাপ ধরে heap-এ।
3. ভাড়া strategy, গাড়ির মাপে।
4. দেখা আর নেওয়া এক lock-এর ভেতরে।
5. সময় বাইরে থেকে আসুক।

## নিজেকে যাচাই করুন

**১. Singleton করব `ParkingLot`?**

::: details উত্তর
অনেক উত্তরে থাকে। দরকার নেই, আর test-এ (ওপরে চারটি আলাদা lot বানালাম!) সেটি বাধা।
:::

**২. `leave`-এ ভাড়া হিসাব lock-এর বাইরে কেন?**

::: details উত্তর
ভাড়া কারও সাথে ভাগ করা কিছু ছোঁয় না। Lock যত ছোট তত ভালো।
:::

**৩. টাকা না দিলে?**

::: details উত্তর
বাস্তবে দুই ধাপ: ভাড়া দেখা, টাকা দেওয়া, তারপর ফটক। `Ticket`-এর তখন অবস্থা লাগে: ACTIVE, PAID, CLOSED।
:::

## হাতে-কলমে

রাত ১০টা থেকে সকাল ৬টা ঢুকলে অর্ধেক ভাড়া। `now` মিনিটে, দিন শুরু ০-তে। একটি নতুন strategy লিখুন, পুরোনো কিছু না ছুঁয়ে।

::: details সমাধান
```python
def night_discount(pricing):
    def price(ticket, now):
        hour = ticket.entered // 60 % 24
        full = pricing(ticket, now)
        return full // 2 if hour >= 22 or hour < 6 else full
    return price

night = Ticket(1, "x", Spot(1, 1, Size.M), Size.M, entered=23 * 60)
day = Ticket(2, "y", Spot(1, 1, Size.M), Size.M, entered=12 * 60)
print(night_discount(hourly)(night, 25 * 60), night_discount(hourly)(day, 14 * 60))
```

```text [আউটপুট]
40 80
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `Car` class বানালাম না কেন?
- Heap কী দিল?
- দশ ফটক, দশ computer: lock-এর জায়গায় কী?
