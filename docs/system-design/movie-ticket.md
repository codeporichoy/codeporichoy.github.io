# ৫৬. LLD ৪: সিনেমার টিকিট

> **এই অধ্যায় শেষে পারবেন:** Seat ধরে রাখা, মেয়াদ শেষে ছাড়া আর টাকা দিয়ে পাকা করা, তিনটিই এমনভাবে লিখতে যাতে এক seat কখনো দুজন না পান।
>
> **আগে জানা দরকার:** [Concurrency](./lld-concurrency), [Transaction](./transactions)

## গল্প দিয়ে শুরু

ঈদের সিনেমা। মিতু H-7 আর H-8 বাছল, bKash খুলল, OTP আসতে দুই মিনিট। ফিরে এসে দেখল, "দুঃখিত, seat নেই।" টাকা অবশ্য কেটে গেছে।

উল্টোটাও খারাপ: কেউ seat বেছে চা খেতে চলে গেলেন, আর হল ফাঁকা থাকল। তাই দরকার **কিছুক্ষণের জন্য ধরে রাখা**।

## সহজ করে ভাবুন: তোয়ালে রেখে যাওয়া

বাসের seat-এ রুমাল রাখার মতো, তবে নিয়ম আছে: রুমাল থাকে **দশ মিনিট**। এর মধ্যে টাকা না দিলে রুমাল সরে যায়।

```mermaid
stateDiagram-v2
  [*] --> Free
  Free --> Held: hold (১০ মিনিট)
  Held --> Booked: টাকা এসেছে
  Held --> Free: মেয়াদ শেষ বা বাতিল
  Booked --> Free: refund
```

**আগে প্রশ্ন:** একবারে সর্বোচ্চ কয়টি seat? একসাথে সবগুলো না পেলে কি কয়েকটি নেব? (ধরে নিলাম: ৬টি, আর **সবগুলো, নয় একটিও নয়**।) দাম কি seat ভেদে আলাদা?

## কোডে দেখি

### ১. মূল অংশ

```python
import itertools, threading
from dataclasses import dataclass

HOLD_MINUTES = 10

class SeatTaken(Exception):
    pass

@dataclass
class Hold:
    id: int
    user: str
    seats: tuple
    expires: int

class Show:
    def __init__(self, seats, price):
        self.price = price
        self.state = {s: None for s in seats}
        self.holds, self.bookings = {}, {}
        self.ids, self.lock = itertools.count(1), threading.Lock()

    def _release_old(self, now):
        for hold in [h for h in self.holds.values() if h.expires <= now]:
            self._release(hold)

    def _release(self, hold):
        del self.holds[hold.id]
        for s in hold.seats:
            self.state[s] = None

    def free(self, now):
        with self.lock:
            self._release_old(now)
            return [s for s, owner in self.state.items() if owner is None]

    def hold(self, user, seats, now):
        with self.lock:
            self._release_old(now)
            busy = [s for s in seats if self.state[s] is not None]
            if busy:
                raise SeatTaken(", ".join(busy))
            hold = Hold(next(self.ids), user, tuple(seats), now + HOLD_MINUTES)
            self.holds[hold.id] = hold
            for s in seats:
                self.state[s] = hold.id
            return hold

    def confirm(self, hold_id, now):
        with self.lock:
            if hold_id in self.bookings:
                return self.bookings[hold_id]
            self._release_old(now)
            hold = self.holds.pop(hold_id, None)
            if hold is None:
                raise SeatTaken("the hold has expired")
            for s in hold.seats:
                self.state[s] = "booked"
            self.bookings[hold_id] = (hold.user, hold.seats, len(hold.seats) * self.price)
            return self.bookings[hold_id]

show = Show(["H7", "H8", "H9"], price=400)
mitu = show.hold("mitu", ["H7", "H8"], now=0)
try:
    show.hold("bhola", ["H8", "H9"], now=3)
except SeatTaken as error:
    print("bhola: taken", error, "| still free:", show.free(now=3))
print("mitu pays:", show.confirm(mitu.id, now=8))
print("the payment message comes twice:", show.confirm(mitu.id, now=9))
```

```text [আউটপুট]
bhola: taken H8 | still free: ['H9']
mitu pays: ('mitu', ('H7', 'H8'), 800)
the payment message comes twice: ('mitu', ('H7', 'H8'), 800)
```

চারটি জিনিস:

- ভোলার H8 ব্যস্ত, তাই H9-ও **নেওয়া হয়নি**। আগে সব দেখা, তারপর সব নেওয়া, এক lock-এ।
- `confirm` দুবার এলে একই উত্তর ([অধ্যায় ১১](./idempotency))।
- মেয়াদ শেষ হলো কি না দেখার আলাদা কোনো ঘড়ি নেই। কেউ এলে তখন ঝাড়া হয় (**lazy expiry**)।
- সময় বাইরে থেকে।

### ২. দেরিতে টাকা দিলে

```python
show = Show(["A1"], price=400)
late = show.hold("mitu", ["A1"], now=0)
quick = show.hold("bhola", ["A1"], now=11)
show.confirm(quick.id, now=12)
try:
    show.confirm(late.id, now=13)
except SeatTaken as error:
    print("mitu:", error, "-> refund")
```

```text [আউটপুট]
mitu: the hold has expired -> refund
```

টাকা এসেছে, seat নেই: **refund** দিতেই হবে, এটি bug নয়, একটি স্বাভাবিক পথ ([saga](./distributed-transactions))। ঘটনাটি কমাতে payment-কে hold-এর চেয়ে ছোট সময় দিন, যেমন ৮ মিনিট।

### ৩. হাজারজন, একটি seat

```python
show = Show([f"S{n}" for n in range(20)], price=400)
won, lost = [], []

def fan(n):
    seats = [f"S{n % 20}", f"S{(n + 1) % 20}"]
    try:
        won.append(show.hold(f"fan{n}", seats, now=0))
    except SeatTaken:
        lost.append(n)

threads = [threading.Thread(target=fan, args=(n,)) for n in range(300)]
for t in threads: t.start()
for t in threads: t.join()
taken = [s for h in won for s in h.seats]
print("no seat sold twice:", len(taken) == len(set(taken)), "| everyone answered:", len(won) + len(lost) == 300)
```

```text [আউটপুট]
no seat sold twice: True | everyone answered: True
```

### ৪. অনেক server হলে: database

Lock-এর জায়গায় একটি শর্তসহ `UPDATE`, আর গোনা:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE seats (show INT, seat TEXT, hold TEXT, expires INT DEFAULT 0, booked INT DEFAULT 0, PRIMARY KEY (show, seat))")
db.executemany("INSERT INTO seats (show, seat) VALUES (1, ?)", [("H7",), ("H8",), ("H9",)])

def hold(user, seats, now):
    marks = ",".join("?" * len(seats))
    try:
        with db:
            changed = db.execute(
                f"UPDATE seats SET hold = ?, expires = ? WHERE show = 1 AND seat IN ({marks}) AND booked = 0 AND expires <= ?",
                (user, now + 10, *seats, now)).rowcount
            if changed != len(seats):
                raise SeatTaken
        return "held"
    except SeatTaken:
        return "taken, nothing changed"

print(hold("mitu", ["H7", "H8"], now=0))
print(hold("bhola", ["H8", "H9"], now=5), db.execute("SELECT hold FROM seats WHERE seat = 'H9'").fetchone())
print(hold("bhola", ["H8", "H9"], now=10))
```

```text [আউটপুট]
held
taken, nothing changed (None,)
held
```

দুটির মধ্যে একটি বদলালে সংখ্যা মেলে না, transaction পুরোটা ফিরে যায়।

## Interviewer-এর পরের প্রশ্ন

- **"এক seat ফাঁকা রেখে কেউ কিনলে?"** একটি নিয়ম (strategy): পাশে একা একটি seat পড়ে থাকলে মানা।
- **"ঈদের টিকিট, ১০ লাখ একসাথে?"** এটি এখন HLD: সামনে **waiting room** (queue), মিনিটে যতজন সামলানো যায় ততজনকে ঢোকান, seat-এর ছবি cache থেকে, শুধু `hold` আসল database-এ।
- **"Script দিয়ে সব hold করে রাখে?"** প্রতি account-এ সীমা, [rate limit](./rate-limiting), hold-এর আগে login।

## বলুন তো, কী হবে?

```python
show = Show(["A1", "A2"], price=100)
h = show.hold("mitu", ["A1"], now=0)
print(show.free(now=9), show.free(now=10))
```

::: details উত্তর দেখুন
```text [আউটপুট]
['A2'] ['A1', 'A2']
```

৯ মিনিটে শুধু A2, ১০ মিনিটে দুটোই। সীমানায় `<=` মানে ঠিক ১০-এ মেয়াদ শেষ। `confirm`-এও একই নিয়ম, নাহলে এক মুহূর্তের জন্য দুজনেই মালিক হতেন।
:::

## সাধারণ ভুল

**১. Seat একটি একটি করে নেওয়া।** প্রথমটি পেয়ে দ্বিতীয়টি না পেলে পরিবার আলাদা বসে, বা অর্ধেক ধরে রেখে deadlock-এর মতো অবস্থা।

**২. Payment চলার পুরো সময় database lock।** দুই মিনিট ধরে `FOR UPDATE`। Hold একটি **লেখা অবস্থা**, খোলা transaction নয়।

**৩. মেয়াদ শেষের জন্য প্রতি hold-এ একটি timer।** Server restart হলে সব timer শেষ, seat চিরকাল আটকা। সময় লিখে রাখুন, পড়ার সময় মেলান।

## পাঁচ লাইনে সারাংশ

1. Free → Held → Booked, মাঝে মেয়াদ।
2. সব দেখা, তারপর সব নেওয়া, এক ধাপে।
3. মেয়াদ লিখে রাখা, পড়ার সময় ঝাড়া।
4. `confirm` দুবার এলে এক উত্তর।
5. দেরিতে টাকা এলে refund, এটি স্বাভাবিক পথ।

## নিজেকে যাচাই করুন

**১. পুরো show-তে একটি lock, ধীর নয়?**

::: details উত্তর
ভেতরের কাজ কয়েক microsecond, এক হলে কয়েকশো seat। যথেষ্ট। আলাদা show-এর আলাদা lock তো আছেই।
:::

**২. Seat-এর ছবি live কীভাবে দেখাব?**

::: details উত্তর
কয়েক সেকেন্ড পরপর polling বা SSE। একটু পুরোনো হলেও ক্ষতি নেই, আসল পরীক্ষা `hold`-এ।
:::

**৩. দাম কখন ঠিক হয়?**

::: details উত্তর
Hold-এর সময়, আর hold-এর সাথে লেখা থাকে। মাঝে দাম বাড়লে মিতু পুরোনো দামই দেবে।
:::

## হাতে-কলমে

`cancel(hold_id)` যোগ করুন, আর দেখান বাতিলের সাথে সাথে অন্যজন নিতে পারেন। দুবার বাতিল করলেও যেন সমস্যা না হয়।

::: details সমাধান
```python
class CancellableShow(Show):
    def cancel(self, hold_id):
        with self.lock:
            hold = self.holds.get(hold_id)
            if hold:
                self._release(hold)

show = CancellableShow(["A1"], price=100)
h = show.hold("mitu", ["A1"], now=0)
show.cancel(h.id); show.cancel(h.id)
print("bhola got", show.hold("bhola", ["A1"], now=1).seats)
```

```text [আউটপুট]
bhola got ('A1',)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রুমালের গল্পে তিন অবস্থা?
- ভোলা H9 পেলেন না কেন, ফাঁকা তো ছিল?
- Lock-এর বদলে database-এ কোন এক লাইন?
