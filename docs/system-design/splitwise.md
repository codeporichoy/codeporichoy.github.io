# ৫৭. LLD ৫: Splitwise, খরচ ভাগ

> **এই অধ্যায় শেষে পারবেন:** চার রকম ভাগ strategy দিয়ে লিখতে, এক পয়সাও না হারিয়ে, আর "কে কাকে কত দেবে" সবচেয়ে কম লেনদেনে মেটাতে।
>
> **আগে জানা দরকার:** [Design pattern](./lld-patterns)

## গল্প দিয়ে শুরু

চার বন্ধু কক্সবাজার গেল। মিতু দিল হোটেল, ভোলা কাকা বাস, করিম খাওয়া। ফিরে এসে তিন ঘণ্টা তর্ক: "আমি তো ডাব খাইনি!" "ওটা তো সমান ভাগ!"

আর ১০০ টাকা তিনজনে সমান ভাগ করলে ৩৩.৩৩ করে ৯৯.৯৯। এক পয়সা কে দেবে? হাস্যকর শোনায়, কিন্তু কোটি লেনদেনে হিসাব না মিললে হিসাবরক্ষক হাসেন না।

## সহজ করে ভাবুন: খাতার দুই পাশ

প্রতিটি খরচে দুটি প্রশ্ন: **কে দিল**, আর **কার কার ভাগে কত**। সব মিলিয়ে প্রতিজনের একটি সংখ্যা: দিয়েছে বিয়োগ ভাগ। যোগফল **সব সময় শূন্য**, কারণ একজনের পাওনা মানেই অন্যজনের দেনা।

```mermaid
classDiagram
  class Group {
    +add(expense)
    +balances() dict
    +settle() list
  }
  class Expense {
    +str payer
    +int amount
    +dict shares
  }
  class Split {
    <<strategy>>
    +(amount, people) dict
  }
  Group "1" *-- "many" Expense
  Expense ..> Split
```

## কোডে দেখি

### ১. ভাগের চার উপায়

সব হিসাব **পয়সায়, পূর্ণ সংখ্যায়**। Float নয় (`0.1 + 0.2 != 0.3`)।

```python
def equal(amount, people):
    base, extra = divmod(amount, len(people))
    return {p: base + (i < extra) for i, p in enumerate(people)}

def exact(amount, shares):
    if sum(shares.values()) != amount:
        raise ValueError(f"shares add up to {sum(shares.values())}, not {amount}")
    return dict(shares)

def by_weight(amount, weights):
    total = sum(weights.values())
    shares = {p: amount * w // total for p, w in weights.items()}
    left = amount - sum(shares.values())
    by_remainder = sorted(weights, key=lambda p: -(amount * weights[p] % total))
    for p in by_remainder[:left]:
        shares[p] += 1
    return shares

def percent(amount, percents):
    if sum(percents.values()) != 100:
        raise ValueError("percentages must add up to 100")
    return by_weight(amount, percents)

print(equal(10_000, ["mitu", "bhola", "karim"]))
print(by_weight(10_000, {"mitu": 2, "bhola": 1, "karim": 4}))
print(percent(9_999, {"mitu": 50, "bhola": 50}))
```

```text [আউটপুট]
{'mitu': 3334, 'bhola': 3333, 'karim': 3333}
{'mitu': 2857, 'bhola': 1429, 'karim': 5714}
{'mitu': 5000, 'bhola': 4999}
```

বাড়তি পয়সাটি হারায় না, কারও না কারও ঘাড়ে যায়, আর **প্রতিবার একইভাবে** যায়, তাই আবার হিসাব করলে একই ফল।

### ২. দল

```python
from collections import defaultdict
from dataclasses import dataclass

@dataclass(frozen=True)
class Expense:
    what: str
    payer: str
    amount: int
    shares: dict

    def __post_init__(self):
        if self.amount <= 0 or sum(self.shares.values()) != self.amount:
            raise ValueError("shares must add up to a positive amount")

class Group:
    def __init__(self):
        self.expenses = []
    def add(self, what, payer, amount, shares):
        self.expenses.append(Expense(what, payer, amount, shares))
    def balances(self):
        net = defaultdict(int)
        for e in self.expenses:
            net[e.payer] += e.amount
            for person, share in e.shares.items():
                net[person] -= share
        return dict(net)

trip = Group()
everyone = ["mitu", "bhola", "karim", "rina"]
trip.add("hotel", "mitu", 800_000, equal(800_000, everyone))
trip.add("bus", "bhola", 240_000, equal(240_000, everyone))
trip.add("coconut", "karim", 30_000, equal(30_000, ["karim", "rina", "mitu"]))
print({p: b / 100 for p, b in trip.balances().items()}, "| sum:", sum(trip.balances().values()))
```

```text [আউটপুট]
{'mitu': 5300.0, 'bhola': -200.0, 'karim': -2400.0, 'rina': -2700.0} | sum: 0
```

`balances` প্রতিবার খরচ থেকে হিসাব করা, আলাদা জমানো নয়। কেউ একটি খরচ মুছলে বা বদলালে ভুল থেকে যাওয়ার উপায় নেই। খুব লম্বা হলে cache করা যাবে।

### ৩. সবচেয়ে কম লেনদেনে মেটানো

```python
import heapq

def settle(balances):
    get = [(-b, p) for p, b in balances.items() if b > 0]
    give = [(b, p) for p, b in balances.items() if b < 0]
    heapq.heapify(get); heapq.heapify(give)
    payments = []
    while get and give:
        owed, receiver = heapq.heappop(get)
        debt, giver = heapq.heappop(give)
        amount = min(-owed, -debt)
        payments.append((giver, receiver, amount))
        if -owed > amount: heapq.heappush(get, (owed + amount, receiver))
        if -debt > amount: heapq.heappush(give, (debt + amount, giver))
    return payments

for giver, receiver, amount in settle(trip.balances()):
    print(f"{giver} pays {receiver} {amount / 100:.2f}")
```

```text [আউটপুট]
rina pays mitu 2700.00
karim pays mitu 2400.00
bhola pays mitu 200.00
```

সবচেয়ে বড় দেনাদার দেন সবচেয়ে বড় পাওনাদারকে। প্রতি লেনদেনে অন্তত একজন শূন্য হন, তাই n জনে সর্বোচ্চ **n − 1**টি।

একদম সর্বনিম্ন সংখ্যা বের করা অনেক কঠিন (NP-hard) সমস্যা। এই লোভী উপায় বাস্তবে যথেষ্ট ভালো, আর সেটি **বলতে পারা**টাই interview-তে নম্বর আনে।

### ৪. শোধ করাও একটি খরচ

```python
trip.add("payment", "rina", 270_000, {"mitu": 270_000})
print({p: b / 100 for p, b in trip.balances().items()})
```

```text [আউটপুট]
{'mitu': 2600.0, 'bhola': -200.0, 'karim': -2400.0, 'rina': 0.0}
```

রিনা মিতুকে ২৭০০ দিলেন, মানে রিনা এমন একটি খরচ করলেন যার পুরো ভাগ মিতুর। আলাদা কোনো `Payment` class লাগল না। একটি সাধারণ ভাবনা দুটি কাজ সামলালে বুঝবেন model ঠিক পথে।

## Interviewer-এর পরের প্রশ্ন

- **"ডলার আর টাকা?"** প্রতিটি মুদ্রার আলাদা balance। মেলানোর দিনের দর লিখে রাখুন, পরে বদলাবেন না।
- **"খরচ সম্পাদনা?"** পুরোনোটি মোছা নয়, উল্টো একটি লিখে নতুনটি, ইতিহাস থাকে ([অধ্যায় ৩৬](./event-driven))।
- **"দুজন একসাথে যোগ করলে?"** শুধু যোগ হয়, তাই সংঘাত নেই। একই খরচ দুবার এলে client-এর দেওয়া id।

## বলুন তো, কে কত পাবে?

```python
g = Group()
g.add("tea", "mitu", 100, equal(100, ["mitu", "bhola", "karim"]))
print(g.balances(), settle(g.balances()))
```

::: details উত্তর দেখুন
```text [আউটপুট]
{'mitu': 66, 'bhola': -33, 'karim': -33} [('bhola', 'mitu', 33), ('karim', 'mitu', 33)]
```

বাড়তি এক পয়সা মিতুর ভাগে (তালিকার প্রথম জন), তাই তিনি পাবেন ৬৬। প্রতিবার প্রথমজনের ঘাড়ে পড়া অন্যায় মনে হলে শুরুটা খরচের id দিয়ে ঘোরান, তবে এলোমেলো নয়, নাহলে দুবার হিসাবে দুই ফল।
:::

## সাধারণ ভুল

**১. `amount / 3` আর round।** তিনবার ৩৩.৩৩, এক পয়সা উধাও। পূর্ণ সংখ্যা, আর বাকিটুকু ইচ্ছা করে বসান।

**২. কে কাকে কত, সব জোড়া ধরে রাখা।** n² ঘর, আর মেলানো কঠিন। প্রতিজনের একটি net-ই যথেষ্ট।

**৩. ভাগের যোগফল না মেলানো।** শতাংশ ৯৮ হলেও চুপচাপ চলল, মাস শেষে ২% হাওয়া। বানানোর সময়ই ফিরিয়ে দিন।

## পাঁচ লাইনে সারাংশ

1. টাকা পয়সায়, পূর্ণ সংখ্যায়।
2. ভাগের উপায় strategy, বাড়তি পয়সা নিয়ম মেনে।
3. সবার balance-এর যোগফল শূন্য, এটিই test।
4. বড় দেনাদার → বড় পাওনাদার, সর্বোচ্চ n − 1 লেনদেন।
5. শোধ মানেও একটি খরচ।

## নিজেকে যাচাই করুন

**১. `SplitStrategy` abstract class লাগল না?**

::: details উত্তর
Python-এ function-ই যথেষ্ট। Java-তে হলে interface লিখতেন, ভাবনা একই।
:::

**২. "যোগফল শূন্য" কেন এত দরকারি?**

::: details উত্তর
এটি একটি **invariant**: যেকোনো কাজের পরে সত্যি থাকতেই হবে। এলোমেলো হাজার খরচ দিয়ে এই একটি জিনিস মিলিয়ে দেখলে প্রায় সব bug ধরা পড়ে।
:::

**৩. কে কোন খরচ দেখতে পাবে?**

::: details উত্তর
দলের সদস্য হলে। এটি অনুমতির প্রশ্ন, `Group`-এর সদস্য তালিকা দেখে ([অধ্যায় ৪৫](./auth))।
:::

## হাতে-কলমে

১০০০ এলোমেলো খরচ বানিয়ে প্রমাণ করুন: (১) balance-এর যোগফল শূন্য, (২) `settle`-এর পরে সবাই শূন্য, (৩) লেনদেন n − 1-এর বেশি নয়।

::: details সমাধান
```python
import random

rng, people, big = random.Random(1), list("ABCDEFGH"), Group()
for n in range(1000):
    who = rng.sample(people, rng.randint(1, 8))
    amount = rng.randint(1, 99_999)
    big.add(f"e{n}", rng.choice(people), amount, equal(amount, who))

before = big.balances()
payments = settle(before)
for giver, receiver, amount in payments:
    big.add("payment", giver, amount, {receiver: amount})
print(sum(before.values()), set(big.balances().values()), len(payments) <= 7)
```

```text [আউটপুট]
0 {0} True
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- এক পয়সার সমস্যাটি কীভাবে মেটালেন?
- Net balance-এর যোগফল কত, কেন?
- n জনে সর্বোচ্চ কয়টি লেনদেন, কেন?
