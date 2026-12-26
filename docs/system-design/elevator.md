# ৫৫. LLD ৩: Lift

> **এই অধ্যায় শেষে পারবেন:** একটি lift-এর চলার নিয়ম (LOOK) লিখতে, কয়েকটি lift-এ ডাক ভাগ করতে, আর দুটি নিয়ম মেপে তুলনা করতে।
>
> **আগে জানা দরকার:** [Design pattern](./lld-patterns)

## গল্প দিয়ে শুরু

রিনার দোকান এখন দশতলা ভবনের নিচে। Lift একটি। ৯ তলার ডাক এল, lift উঠছে, মাঝে ৫ তলার মানুষ চাপলেন ওপরে যাবেন বলে। Lift তাঁকে রেখে ৯-এ গিয়ে আবার ৫-এ নামবে? না, পথেই তুলে নেবে।

আমরা সবাই এই নিয়মটি জানি, অথচ লিখতে গেলে আটকাই। এই অধ্যায় সেই "সবাই জানে"-কে code বানানো।

## সহজ করে ভাবুন: ঝাড়ু দেওয়ার মতো

Lift ওপরে উঠতে থাকে, যতক্ষণ **ওপরে কেউ আছে**। তারপর মুখ ঘুরিয়ে নামে, যতক্ষণ নিচে কেউ আছে। পথে যাঁরা **একই দিকে** যাবেন তাঁদের তোলে। নাম **LOOK** (পুরোনো hard disk-ও এভাবেই পড়ত, সেখানে নাম SCAN)।

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Up: ওপরে ডাক
  Idle --> Down: নিচে ডাক
  Up --> Down: ওপরে আর কেউ নেই
  Down --> Up: নিচে আর কেউ নেই
  Up --> Idle: কোনো ডাক নেই
  Down --> Idle: কোনো ডাক নেই
```

**আগে প্রশ্ন:** কয় তলা, কয়টি lift, বাইরের বোতাম দুটি (ওপর/নিচ) না একটি, ওজনের সীমা, আগুন লাগলে কী। ধরে নিলাম: ১০ তলা, দুটি lift, বাইরে দুটি বোতাম।

## কোডে দেখি

### ১. একটি lift

বাইরের ডাকে দিক থাকে ("৫ তলা থেকে ওপরে"), ভেতরের বোতামে থাকে না। প্রতি ধাপে lift হয় এক তলা নড়ে, নয় দরজা খোলে:

```python
from dataclasses import dataclass, field

UP, DOWN, IDLE = 1, -1, 0

@dataclass
class Lift:
    name: str
    floor: int = 0
    going: int = IDLE
    inside: set = field(default_factory=set)
    waiting: dict = field(default_factory=lambda: {UP: set(), DOWN: set()})
    opened: list = field(default_factory=list)

    def press(self, floor):
        self.inside.add(floor)

    def call(self, floor, direction):
        self.waiting[direction].add(floor)

    @property
    def targets(self):
        return self.inside | self.waiting[UP] | self.waiting[DOWN]

    def _more(self, direction):
        return any((t - self.floor) * direction > 0 for t in self.targets)

    def _choose_direction(self):
        for direction in (self.going, -self.going, UP, DOWN):
            if direction != IDLE and self._more(direction):
                return direction
        return IDLE

    def step(self):
        turning = self.going == IDLE or not self._more(self.going)
        serving = (UP, DOWN) if turning else (self.going,)
        if self.floor in self.inside or any(self.floor in self.waiting[d] for d in serving):
            self.inside.discard(self.floor)
            for d in serving:
                self.waiting[d].discard(self.floor)
            self.opened.append(self.floor)
            if not self.targets:
                self.going = IDLE
        else:
            self.going = self._choose_direction()
            self.floor += self.going

lift = Lift("A", floor=3)
lift.press(9)
lift.call(5, UP)
lift.call(6, DOWN)
lift.call(1, UP)
while lift.targets:
    lift.step()
print("doors opened at:", lift.opened)
```

```text [আউটপুট]
doors opened at: [5, 9, 6, 1]
```

৩ থেকে উঠতে ৫-এ থামল (তিনিও ওপরে), ৬-এ **থামেনি** (তিনি নিচে যাবেন), ৯-এ নামিয়ে ফেরার পথে ৬, শেষে ১।

`turning` অংশটি সহজে চোখ এড়ায়। যে তলায় lift মুখ ঘোরাবে, সেখানে **দুই দিকের** ডাকই নিতে হয়। নাহলে ৭ তলায় "ওপরে" আর ২ তলায় "নিচে", শুধু এই দুটি ডাক থাকলে lift দুই তলার মাঝে অনন্তকাল ওঠানামা করত, কাউকে না তুলে! এই অধ্যায় লেখার সময় প্রথম চেষ্টায় ঠিক এই bug-টিই হয়েছিল।

### ২. কে আগে, FIFO না LOOK

```python
def travel(order, start):
    total, here = 0, start
    for floor in order:
        total += abs(floor - here)
        here = floor
    return total

calls = [9, 1, 8, 2, 7]
going_up = sorted(c for c in calls if c >= 3)
coming_down = sorted((c for c in calls if c < 3), reverse=True)
print("first come first served:", travel(calls, 3), "floors")
print("LOOK                   :", travel(going_up + coming_down, 3), "floors")
```

```text [আউটপুট]
first come first served: 32 floors
LOOK                   : 14 floors
```

"আগে এলে আগে" সবচেয়ে ন্যায্য শোনায়, অথচ সবাইকেই বেশি দাঁড় করায়।

### ৩. দুটি lift: কাকে পাঠাব

এটি **strategy**, কারণ ভবন ভেদে আলাদা হবে:

```python
def nearest(lifts, floor, direction):
    return min(lifts, key=lambda l: abs(l.floor - floor))

def smart(lifts, floor, direction):
    def cost(l):
        distance = abs(l.floor - floor)
        if l.going == IDLE:
            return distance
        coming = (floor - l.floor) * l.going >= 0
        if coming and direction == l.going:
            return distance
        far = max(l.targets, default=l.floor) if l.going == UP else min(l.targets, default=l.floor)
        return abs(far - l.floor) + abs(far - floor)
    return min(lifts, key=cost)

class Controller:
    def __init__(self, lifts, choose):
        self.lifts, self.choose = lifts, choose
    def call(self, floor, direction):
        lift = self.choose(self.lifts, floor, direction)
        lift.call(floor, direction)
        return lift.name
    def step(self):
        for lift in self.lifts:
            if lift.targets:
                lift.step()

for choose in (nearest, smart):
    a, b = Lift("A", floor=5, going=UP, inside={9}), Lift("B", floor=0)
    print(f"{choose.__name__:7} sends", Controller([a, b], choose).call(4, UP))
```

```text [আউটপুট]
nearest sends A
smart   sends B
```

A মাত্র এক তলা দূরে, কিন্তু **চলে যাচ্ছে**, ৯-এ গিয়ে তবে ফিরবে। B চার তলা দূরে, কিন্তু সোজা আসবে।

### ৪. মেপে দেখি

```python
import random

def average_wait(choose, seed=3, people=400):
    rng = random.Random(seed)
    control = Controller([Lift("A"), Lift("B", floor=9)], choose)
    pending, waits, now = [], [], 0
    arrivals = sorted((rng.randrange(people * 6), rng.randrange(10), rng.randrange(10)) for _ in range(people))
    while arrivals or pending or any(l.targets for l in control.lifts):
        while arrivals and arrivals[0][0] <= now:
            _, start, goal = arrivals.pop(0)
            if start != goal:
                direction = UP if goal > start else DOWN
                name = control.call(start, direction)
                pending.append((now, start, goal, name))
        before = {l.name: len(l.opened) for l in control.lifts}
        control.step()
        now += 1
        for l in control.lifts:
            if len(l.opened) > before[l.name]:
                for p in [p for p in pending if p[3] == l.name and p[1] == l.floor and p[1] not in l.waiting[UP if p[2] > p[1] else DOWN]]:
                    pending.remove(p)
                    waits.append(now - p[0])
                    l.press(p[2])
    return round(sum(waits) / len(waits), 1)

for choose in (nearest, smart):
    print(f"{choose.__name__:7} average wait {average_wait(choose)} steps")
```

```text [আউটপুট]
nearest average wait 5.3 steps
smart   average wait 4.4 steps
```

**মাপার উপায় থাকলে তর্ক থামে।** আসল lift কোম্পানিও ঠিক এভাবেই নতুন নিয়ম পরখ করে।

## Interviewer-এর পরের প্রশ্ন

- **"আগুন লাগলে?"** সব লক্ষ্য মুছে সবাই নিচতলায়, দরজা খোলা। একটি `emergency()` method, আর তখন `press` কাজ করে না। আলাদা **state**।
- **"ওজন বেশি?"** দরজা বন্ধ হবে না, আর ভরা থাকলে বাইরের ডাকে থামবে না, শুধু `inside`-এ।
- **"৪০ তলা, ৮ lift?"** ভাগ করুন: কিছু ১–২০, কিছু ২১–৪০। বা **destination control**: মানুষ বাইরেই তলা লেখেন, একই তলার সবাইকে এক lift।
- **"একসাথে বোতাম?"** প্রতিটি চাপ একটি queue-তে, lift-এর নিজের একটি loop সেটি পড়ে। Lock ছাড়াই ([অধ্যায় ৫২](./lld-concurrency))।

## বলুন তো, কোথায় কোথায় থামবে?

```python
lift = Lift("A", floor=5, going=DOWN)
lift.press(2)
lift.call(3, DOWN)
lift.call(4, UP)
lift.press(8)
while lift.targets:
    lift.step()
print(lift.opened)
```

::: details উত্তর দেখুন
```text [আউটপুট]
[3, 2, 4, 8]
```

নামতে থাকা lift ৪-এ থামেনি, কারণ সেই মানুষ ওপরে যাবেন। ৩ আর ২ শেষে মুখ ঘুরিয়ে ৪, তারপর ৮।
:::

## সাধারণ ভুল

**১. এক তালিকায় সব ডাক, দিক ছাড়া।** নিচে যাওয়ার মানুষকে ওপরে তুলে নিয়ে যাবে।

**২. `time.sleep(2)` `Lift`-এর ভেতরে।** Test-এ দশ তলা মানে ২০ সেকেন্ড। `step()` রাখুন, ঘড়ি বাইরে।

**৩. `Controller`-এর ভেতরে lift-এর সব যুক্তি।** কে কোথায় থামবে সেটি lift-এর কাজ, কে যাবে সেটি controller-এর।

## পাঁচ লাইনে সারাংশ

1. LOOK: এক দিকে শেষ করে তবে ঘোরা।
2. বাইরের ডাকে দিক আছে, ভেতরেরটিতে নেই।
3. কাকে পাঠাব: strategy, চলে যাওয়া lift কাছের নয়।
4. ঘড়ি বাইরে, `step()` ভেতরে।
5. নিয়ম তুলনা করুন মেপে।

## নিজেকে যাচাই করুন

**১. State pattern লাগল না কেন?**

::: details উত্তর
তিনটি অবস্থার আচরণ প্রায় এক, শুধু দিক আলাদা, তাই একটি সংখ্যাই যথেষ্ট। Emergency, maintenance এলে state class ভাবুন।
:::

**২. LOOK-এ কেউ অনন্তকাল দাঁড়াতে পারেন?**

::: details উত্তর
না, দিক শেষ হলে ঘুরবেই। "সবচেয়ে কাছেরটি আগে" নিয়মে পারেন (starvation)।
:::

**৩. সকালে সবাই নিচ থেকে ওঠেন, তখন?**

::: details উত্তর
ফাঁকা lift-কে নিচতলায় ফিরিয়ে রাখুন। সন্ধ্যায় উল্টো। এটিও একটি strategy।
:::

## হাতে-কলমে

`emergency()` যোগ করুন: সব ডাক বাতিল, সোজা নিচতলা, আর তারপর কোনো নতুন ডাক নেয় না।

::: details সমাধান
```python
class SafeLift(Lift):
    locked = False
    def emergency(self):
        self.inside, self.waiting, self.locked = {0}, {UP: set(), DOWN: set()}, True
    def press(self, floor):
        if not self.locked:
            super().press(floor)
    def call(self, floor, direction):
        if not self.locked:
            super().call(floor, direction)

lift = SafeLift("A", floor=6)
lift.press(9)
lift.step()
lift.emergency()
lift.press(9)
while lift.targets:
    lift.step()
print("at floor", lift.floor, "doors opened at", lift.opened)
```

```text [আউটপুট]
at floor 0 doors opened at [0]
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- LOOK এক বাক্যে?
- ৬ তলার মানুষকে উঠতে উঠতে কেন তোলা হলো না?
- `nearest` কেন ভুল করল?
