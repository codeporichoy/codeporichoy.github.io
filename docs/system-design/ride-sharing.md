# ৬৯. Ride Sharing: Uber, Pathao

> **এই অধ্যায় শেষে পারবেন:** লাখো নড়তে থাকা গাড়ির জায়গা সামলাতে, যাত্রীকে গাড়ি মেলাতে, আর এক গাড়ি দুজনকে না দিতে।
>
> **আগে জানা দরকার:** [Proximity](./proximity), [Food delivery-র state machine](./food-delivery)

## গল্প দিয়ে শুরু

বৃষ্টি, অফিস ছুটি। মিতু একটি bike চাইলেন। পর্দায় ছোট ছোট bike নড়ছে। একজন ৪ মিনিট দূরে, "আসছে"। একই সময়ে পাশের ভবনে করিমও চাইলেন, পর্দায় দেখলেন **একই bike**।

দুজনকেই "আসছে" বললে একজন বৃষ্টিতে ভিজবেন। না বললে, একজন অন্তত পরেরজনকে পাবেন।

## সহজ করে ভাবুন: দোকান দাঁড়িয়ে থাকে, গাড়ি নয়

| | [কাছের দোকান](./proximity) | গাড়ি |
| --- | --- | --- |
| জায়গা বদলায় | প্রায় কখনো না | প্রতি ৪ সেকেন্ডে |
| পুরোনো জায়গা হারালে | সমস্যা | কিছু না, ৪ সেকেন্ডে নতুন আসবে |
| কোথায় রাখি | Database | RAM, মেয়াদসহ |
| কঠিন অংশ | খোঁজা | লেখা, আর **একজনকেই** দেওয়া |

**মাপ:** ৩ লাখ চালক online, প্রতি ৪ সেকেন্ডে জায়গা পাঠান: **৭৫,০০০ লেখা/s**। Ride চাওয়া মাত্র ~২০০/s। Database-এ ৭৫ হাজার লেখা মানে টাকা পোড়ানো, আর সেই লেখা ৪ সেকেন্ড পরেই আবর্জনা।

```mermaid
flowchart LR
  D[চালক] -->|প্রতি ৪ সেকেন্ড| G[Gateway] --> L[(জায়গা: RAM<br/>শহর ধরে ভাগ)]
  G --> K[[Kafka]] --> H[(ইতিহাস)]
  R[যাত্রী] --> T[Trip service] --> M[Matching]
  M --> L
  M -->|প্রস্তাব| D
  T --> P[(PostgreSQL: trips)]
```

## কোডে দেখি

### ১. নড়তে থাকা মানুষের ঘর

```python
import math
from collections import defaultdict

class Drivers:
    def __init__(self, size=0.01, ttl=15):
        self.size, self.ttl = size, ttl
        self.cells, self.at = defaultdict(set), {}
        self.moved = self.stayed = 0

    def _cell(self, place):
        return math.floor(place[0] / self.size), math.floor(place[1] / self.size)

    def update(self, driver, place, now):
        cell, old = self._cell(place), self.at.get(driver)
        if old and old[2] == cell:
            self.stayed += 1
        else:
            if old:
                self.cells[old[2]].discard(driver)
            self.cells[cell].add(driver)
            self.moved += 1
        self.at[driver] = (place, now, cell)

    def near(self, place, now, rings=2):
        row, col = self._cell(place)
        found = []
        for r in range(row - rings, row + rings + 1):
            for c in range(col - rings, col + rings + 1):
                for driver in self.cells.get((r, c), ()):
                    where, seen, _ = self.at[driver]
                    if now - seen <= self.ttl:
                        rough_km = math.dist(place, where) * 111
                        found.append((round(rough_km, 2), driver))
        return sorted(found)

d = Drivers()
d.update("jamal", (23.810, 90.410), now=0)
d.update("tania", (23.815, 90.412), now=0)
d.update("salam", (23.811, 90.411), now=0)
for now in (4, 8, 12, 16):
    d.update("jamal", (23.810 + now / 10_000, 90.410), now)
    d.update("tania", (23.815, 90.412), now)
print(d.near((23.812, 90.410), now=16))
print("changed cell:", d.moved, "| same cell:", d.stayed)
```

```text [আউটপুট]
[(0.04, 'jamal'), (0.4, 'tania')]
changed cell: 3 | same cell: 8
```

সালামের ফোন বন্ধ হয়ে গেছে, ১৬ সেকেন্ড খবর নেই, তাই তিনি তালিকায় নেই। আর বেশিরভাগ খবরে ঘর **বদলায় না**, শুধু একটি সংখ্যা বদলায়, খুব সস্তা।

(`rough_km` মোটামুটি মাপ, ঠিকটি [আগের অধ্যায়ের](./proximity) `km()`। ক্রম তো একটু পরে ETA-ই ঠিক করবে।)

এই RAM হারালে? কিছু না। চার সেকেন্ডে সবাই আবার জায়গা পাঠাবেন। ভুলে যাওয়াই এখানে design।

### ২. সবচেয়ে কাছেরজন, না সবচেয়ে আগে পৌঁছাবেন যিনি

আকাশপথে ৩০০ m, কিন্তু মাঝে নদী। তাই কাছের ২০ জন ছেঁকে, তাঁদের জন্য রাস্তা ধরে সময় (**ETA**)। রাস্তা একটি graph, মোড় হলো node ([Dijkstra](/dsa/shortest-path)):

```python
import heapq

roads = {
    "bank_west": {"bridge": 6}, "bridge": {"bank_west": 6, "bank_east": 2},
    "bank_east": {"bridge": 2, "market": 3}, "market": {"bank_east": 3},
}

def minutes(start, goal):
    best, line = {start: 0}, [(0, start)]
    while line:
        time, here = heapq.heappop(line)
        if here == goal:
            return time
        for there, cost in roads[here].items():
            if time + cost < best.get(there, 10 ** 9):
                best[there] = time + cost
                heapq.heappush(line, (time + cost, there))

print("jamal, 300 m away across the river:", minutes("bank_west", "bank_east"), "min")
print("tania, 900 m away on this side    :", minutes("market", "bank_east"), "min")
```

```text [আউটপুট]
jamal, 300 m away across the river: 8 min
tania, 900 m away on this side    : 3 min
```

### ৩. এক এক করে, না একসাথে

যে আগে চাইলেন তাঁকে কাছেরজন (**greedy**) দিলে মোট অপেক্ষা বাড়তে পারে:

```python
from itertools import permutations

eta = {"mitu": {"jamal": 2, "tania": 3}, "karim": {"jamal": 3, "tania": 12}}

def greedy(eta):
    free, plan = set(next(iter(eta.values()))), {}
    for rider, times in eta.items():
        plan[rider] = min(sorted(free), key=times.get)
        free.discard(plan[rider])
    return plan

def together(eta):
    riders, drivers = list(eta), sorted(next(iter(eta.values())))
    best = min(permutations(drivers, len(riders)), key=lambda p: sum(eta[r][d] for r, d in zip(riders, p)))
    return dict(zip(riders, best))

for plan in (greedy(eta), together(eta)):
    print(plan, "total wait", sum(eta[r][d] for r, d in plan.items()))
```

```text [আউটপুট]
{'mitu': 'jamal', 'karim': 'tania'} total wait 14
{'mitu': 'tania', 'karim': 'jamal'} total wait 6
```

২–৩ সেকেন্ড জমিয়ে একসাথে মেলালে মিতু এক মিনিট বেশি, করিম নয় মিনিট কম। বাস্তবে সব সাজানো চেষ্টা করা যায় না, তাই ভালো algorithm (Hungarian) বা কাছাকাছি উত্তর।

### ৪. এক গাড়ি, একজন যাত্রী

এখানে RAM নয়, **database-এর শর্ত**:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE trips (id INTEGER PRIMARY KEY, rider TEXT, driver TEXT, state TEXT);
CREATE UNIQUE INDEX one_trip_per_driver ON trips (driver) WHERE state IN ('OFFERED', 'ACCEPTED', 'RIDING');
INSERT INTO trips VALUES (1, 'mitu', NULL, 'SEARCHING'), (2, 'karim', NULL, 'SEARCHING');
""")

def offer(trip, driver):
    try:
        with db:
            changed = db.execute("UPDATE trips SET driver = ?, state = 'OFFERED' WHERE id = ? AND state = 'SEARCHING'", (driver, trip)).rowcount
        return "offered" if changed else "trip already has a driver"
    except sqlite3.IntegrityError:
        return "driver is busy, try the next one"

print(offer(1, "jamal"))
print(offer(2, "jamal"))
print(offer(2, "tania"))
print(offer(2, "salam"))
```

```text [আউটপুট]
offered
driver is busy, try the next one
offered
trip already has a driver
```

অর্ধেক-index (`WHERE state IN ...`) বলে: একজন চালকের চলমান trip সর্বোচ্চ একটি। Code-এ যত ভুলই থাকুক, database দ্বিতীয়টি নেবে না। শেষ হওয়া trip এই নিয়মের বাইরে, তাই চালক আবার পাবেন।

চালক ১৫ সেকেন্ডে সাড়া না দিলে `OFFERED → SEARCHING`, পরেরজন। এটিই [food delivery-র](./food-delivery) state machine।

### ৫. Surge

```python
def surge(waiting, free, cap=2.5):
    ratio = waiting / max(free, 1)
    return round(min(max(1.0, 0.5 + ratio / 2), cap) * 10) / 10

for waiting, free in ((5, 20), (30, 20), (60, 20), (200, 20)):
    print(f"waiting {waiting:3}, free {free}: x{surge(waiting, free)}")
```

```text [আউটপুট]
waiting   5, free 20: x1.0
waiting  30, free 20: x1.2
waiting  60, free 20: x2.0
waiting 200, free 20: x2.5
```

প্রতি ঘরে, প্রতি মিনিটে, [stream](./stream-processing) থেকে। দামটি **যাত্রীকে দেখানোর মুহূর্তে জমা রাখুন** (quote, ৫ মিনিট মেয়াদ), পথে দাম বদলানো চলবে না।

## Interviewer-এর পরের প্রশ্ন

- **"৭৫ হাজার লেখা এক যন্ত্রে?"** RAM-এ সম্ভব, কিন্তু মরলে সব শহর অন্ধ। শহর বা এলাকা ধরে ভাগ। ঢাকার যাত্রী সিলেটের চালক চান না, তাই ভাগটি স্বাভাবিক।
- **"সীমানার যাত্রী?"** বড় এলাকা, আর পাশের shard-কেও জিজ্ঞেস।
- **"যাত্রীর পর্দায় গাড়ি নড়ে কীভাবে?"** [WebSocket](./realtime), দুই খবরের মাঝখানটা ফোন নিজে মসৃণ করে আঁকে।
- **"টাকা?"** Trip শেষ → event → [payment](./payment), idempotency key হলো trip-এর id।

## বলুন তো, কোথায় ভুল?

চালকের app প্রতি ৪ সেকেন্ডে `UPDATE drivers SET lat=?, lon=? WHERE id=?` পাঠায় PostgreSQL-এ, আর `(lat, lon)`-এ index আছে। ৫০০ চালকে চমৎকার ছিল। ৫০ হাজারে কী হবে?

::: details উত্তর দেখুন
সেকেন্ডে ১২,৫০০টি `UPDATE`। PostgreSQL-এ প্রতিটি `UPDATE` একটি নতুন সারি আর index-এ নতুন ঘর, পুরোনোগুলো ঝাড়তে `VACUUM` হিমশিম, WAL disk ভরায়, আর replica পিছিয়ে পড়ে। একই database-এ trip আর টাকার কাজও আটকায়। জায়গা RAM-এ, ইতিহাস queue হয়ে batch-এ, আর PostgreSQL-এ শুধু **trip**।
:::

## সাধারণ ভুল

**১. জায়গার খবর হারাবে না বলে queue-তে লাইন ধরানো।** পুরোনো জায়গা অকেজো। জমে গেলে পুরোনো ফেলে শুধু শেষেরটি রাখুন।

**২. "সবচেয়ে কাছেরজন" আকাশপথে।** নদী, একমুখী রাস্তা, ফ্লাইওভার। শেষ ধাপে ETA।

**৩. Redis-এর lock-এই ভরসা।** Lock [মেয়াদে হারাতে পারে](./distributed-locks)। শেষ দরজায় database-এর unique নিয়ম।

## পাঁচ লাইনে সারাংশ

1. জায়গা RAM-এ, মেয়াদসহ, হারালে ক্ষতি নেই।
2. আগে ঘর ধরে ছাঁকা, তারপর ETA।
3. একটু জমিয়ে একসাথে মেলানো মোট অপেক্ষা কমায়।
4. এক চালক এক trip: database-এর unique নিয়ম।
5. Shard শহর ধরে।

## নিজেকে যাচাই করুন

**১. চালকের ফোন ৩০ সেকেন্ড সুড়ঙ্গে, trip চলছে?**

::: details উত্তর
নতুন প্রস্তাবের তালিকা থেকে বাদ, কিন্তু trip চলতেই থাকে, কারণ সেটি PostgreSQL-এ। দুটি আলাদা সত্য।
:::

**২. চালক খবরের হার কমালে battery বাঁচে, কীভাবে বাছবেন?**

::: details উত্তর
দাঁড়িয়ে থাকলে কম, চললে বেশি, যাত্রী নিয়ে গেলে সবচেয়ে বেশি।
:::

**৩. ভাড়া কে হিসাব করে?**

::: details উত্তর
Server, ইতিহাসের পথ ধরে। ফোনের পাঠানো "মোট ভাড়া" কখনো বিশ্বাস নয়।
:::

## হাতে-কলমে

`expire(trip)` লিখুন: চালক সাড়া দেননি, trip আবার খোঁজায় যাবে। দেখান যে এরপর জামাল অন্য trip নিতে পারেন, আর গ্রহণ করা trip-এ `expire` কিছু করে না।

::: details সমাধান
```python
def move(trip, before, after, clear=False):
    driver = "NULL" if clear else "driver"
    with db:
        return db.execute(f"UPDATE trips SET state = ?, driver = {driver} WHERE id = ? AND state = ?", (after, trip, before)).rowcount == 1

def expire(trip): return move(trip, "OFFERED", "SEARCHING", clear=True)
def accept(trip): return move(trip, "OFFERED", "ACCEPTED")

print("karim's driver accepts:", accept(2))
print("late timer on trip 2  :", expire(2))
print("jamal did not answer  :", expire(1))
print("jamal, other trip     :", offer(1, "jamal"))
print(db.execute("SELECT * FROM trips").fetchall())
```

```text [আউটপুট]
karim's driver accepts: True
late timer on trip 2  : False
jamal did not answer  : True
jamal, other trip     : offered
[(1, 'mitu', 'jamal', 'OFFERED'), (2, 'karim', 'tania', 'ACCEPTED')]
```

Timer দেরিতে এলেও ক্ষতি নেই, কারণ প্রতিটি বদলের আগে `AND state = ...`।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- জায়গা কেন database-এ নয়?
- Greedy কোথায় হারে?
- এক চালক দুই যাত্রী কে ঠেকায়?
