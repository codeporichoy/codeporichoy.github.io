# ২৯. সময়: ঘড়ি বিশ্বাস করবেন না

> **এই অধ্যায় শেষে পারবেন:** দুই server-এর ঘড়ি দিয়ে ক্রম ঠিক করা কেন ভুল তা দেখাতে, আর Lamport ও vector clock দিয়ে ঠিক ক্রম বের করতে।
>
> **আগে জানা দরকার:** [Consistency](./consistency)

## গল্প দিয়ে শুরু

দুই দোকানের দুই ঘড়ি। এক নম্বরেরটি তিন মিনিট এগিয়ে। সেখানে দাম বদলানো হলো "১২:০৩"-এ, আর পাশের দোকানে তার **পরে** আবার বদলানো হলো "১২:০১"-এ। রাতে খাতা মেলানো হলো "শেষেরটি থাকুক" নিয়মে। জিতল পুরোনো দাম।

Computer-এর ঘড়িও এমনই। প্রতিটি একটু আগে-পিছে, আর মাঝে মাঝে **পেছনেও লাফ দেয়**।

## সহজ করে ভাবুন: চিঠির তারিখ, না চিঠির উত্তর

দুটি চিঠির কোনটি আগে? তারিখ দেখে বলা ঝুঁকির। কিন্তু একটি চিঠি যদি অন্যটির **উত্তর** হয়, তাহলে নিশ্চিত: প্রশ্ন আগে, উত্তর পরে, ঘড়ি যা-ই বলুক।

Distributed system-এ "আগে" মানে ঠিক এটিই: **A কি B-কে প্রভাবিত করতে পারত?** না পারলে দুটি **concurrent**, আর কোনটি আগে সেই প্রশ্নেরই মানে নেই।

## কোডে দেখি

### ১. ঘড়ি দিয়ে ক্রম, ভুল ফল

```python
def wall_clock(true_time, skew):
    return true_time + skew

writes = [
    ("price 12", wall_clock(true_time=100, skew=+180)),
    ("price 15", wall_clock(true_time=130, skew=0)),
]
winner = max(writes, key=lambda w: w[1])
print("last write wins:", winner[0], "(the real last one was price 15)")
```

```text [আউটপুট]
last write wins: price 12 (the real last one was price 15)
```

NTP ঘড়ি মেলায়, তবু কয়েক ms থেকে কখনো অনেক বেশি তফাত থেকে যায়। আর এক সেকেন্ডের ভুলে হাজারটি লেখা চাপা পড়ে।

আরেকটি নিয়ম মনে রাখুন: সময় **মাপতে** `time.monotonic()` (কখনো পেছায় না), তারিখ **লিখতে** `time.time()`।

### ২. Lamport clock: একটি মাত্র সংখ্যা

নিয়ম তিনটি: নিজের কাজে ১ বাড়াও; পাঠাতে নিজের সংখ্যা সাথে দাও; পেলে `max(আমার, তার) + 1`।

```python
class Lamport:
    def __init__(self, name):
        self.name, self.time = name, 0
    def event(self, what):
        self.time += 1
        print(f"{self.name} {self.time}: {what}")
        return self.time
    def receive(self, sent_at, what):
        self.time = max(self.time, sent_at)
        return self.event(what)

rina, karim = Lamport("rina "), Lamport("karim")
rina.event("opens the shop")
rina.event("counts money")
sent = rina.event("asks: how much milk?")
karim.event("washes cups")
karim.receive(sent, "reads the question")
karim.event("answers: 5 litres")
```

```text [আউটপুট]
rina  1: opens the shop
rina  2: counts money
rina  3: asks: how much milk?
karim 1: washes cups
karim 4: reads the question
karim 5: answers: 5 litres
```

করিমের ঘড়ি ১ থেকে লাফিয়ে ৪-এ গেল, তাই উত্তরের সময় সব সময় প্রশ্নের চেয়ে বড়। **কারণ সব সময় ফলের চেয়ে ছোট সংখ্যা পায়।**

উল্টোটা সত্যি নয়: সংখ্যা ছোট মানেই আগে, তা নয়। "washes cups" ১ আর "counts money" ২, কিন্তু এরা একে অন্যের কথা জানেই না।

### ৩. Vector clock: সবার খবর

প্রত্যেকে সবার শেষ জানা সংখ্যা রাখে। তাহলে **concurrent-ও** ধরা যায়:

```python
def compare(a, b):
    nodes = a.keys() | b.keys()
    less = all(a.get(n, 0) <= b.get(n, 0) for n in nodes)
    more = all(a.get(n, 0) >= b.get(n, 0) for n in nodes)
    return "same" if less and more else "before" if less else "after" if more else "CONCURRENT"

start = {"dhaka": 1}
from_dhaka = {"dhaka": 2}
from_london = {"dhaka": 1, "london": 1}
merged = {"dhaka": 2, "london": 1}

print("start vs dhaka  :", compare(start, from_dhaka))
print("dhaka vs london :", compare(from_dhaka, from_london))
print("london vs merged:", compare(from_london, merged))
```

```text [আউটপুট]
start vs dhaka  : before
dhaka vs london : CONCURRENT
london vs merged: before
```

"CONCURRENT" মানে সত্যিকারের সংঘাত: দুজন আলাদাভাবে একই জিনিস বদলেছেন। তখন হয় মিলিয়ে দিন ([CRDT](./consistency)), নয় মানুষকে দুটোই দেখান। Git-এর merge conflict ঠিক এই মুহূর্তটিই।

### ৪. আসল সময় আর কারণ, দুটোই

Vector clock node বাড়লে লম্বা হয়। অনেক আধুনিক database (CockroachDB, YugabyteDB) নেয় **hybrid logical clock**: ঘড়ির সময় + ছোট একটি গোনা।

```python
class HLC:
    def __init__(self):
        self.wall, self.count = 0, 0
    def tick(self, wall_now, seen=(0, 0)):
        newest = max((self.wall, self.count), seen)
        if wall_now > newest[0]:
            self.wall, self.count = wall_now, 0
        else:
            self.wall, self.count = newest[0], newest[1] + 1
        return self.wall, self.count

fast, slow = HLC(), HLC()
question = fast.tick(wall_now=1003)
answer = slow.tick(wall_now=1000, seen=question)
print("question", question, "answer", answer, "in order:", question < answer)
```

```text [আউটপুট]
question (1003, 0) answer (1003, 1) in order: True
```

ধীর ঘড়ির server-ও উত্তরটিকে প্রশ্নের পরে রাখল, আর সংখ্যাটি এখনো প্রায় আসল সময়।

Google-এর Spanner অন্য পথে: প্রতি data center-এ GPS আর atomic ঘড়ি, আর API বলে "এখন এই দুই সময়ের **মাঝে কোথাও**" (TrueTime)। তারপর ওই ফাঁকটুকু ইচ্ছা করে অপেক্ষা করে।

## বলুন তো, কোনটি কী?

তিন server। `x = {a:2, b:1}`, `y = {a:2, b:3}`, `z = {a:3, b:1}`। x-y, y-z, x-z?

```python
x, y, z = {"a": 2, "b": 1}, {"a": 2, "b": 3}, {"a": 3, "b": 1}
print("x-y", compare(x, y), "| y-z", compare(y, z), "| x-z", compare(x, z))
```

::: details উত্তর দেখুন
```text [আউটপুট]
x-y before | y-z CONCURRENT | x-z before
```

x দুটোরই আগে। y আর z কেউ কারও কথা জানে না: একজন b-তে এগিয়ে, একজন a-তে।
:::

## সাধারণ ভুল

**১. `created_at` দিয়ে দুই server-এর ঘটনা সাজানো আর তাতে টাকা বা অধিকার ঠিক করা।** দেখানোর জন্য চলে, সিদ্ধান্তের জন্য নয়। এক জায়গার নম্বর (database sequence, log offset) নিন।

**২. `time.time()` দিয়ে timeout মাপা।** ঘড়ি পেছালে অপেক্ষা শেষই হবে না। `time.monotonic()`।

**৩. Lamport সংখ্যা ছোট মানেই আগে ঘটেছে ধরা।** শুধু উল্টোটি নিশ্চিত। Concurrent চিনতে vector clock।

## পাঁচ লাইনে সারাংশ

1. প্রতিটি server-এর ঘড়ি আলাদা, আর পেছাতেও পারে।
2. "আগে" মানে প্রভাব ফেলতে পারত।
3. Lamport: একটি সংখ্যা, `max + 1`।
4. Vector clock সত্যিকারের সংঘাত চেনে।
5. পারলে ক্রম একজনের হাতে দিন: একটি log, একটি leader।

## নিজেকে যাচাই করুন

**১. তাহলে সবাই vector clock ব্যবহার করে?**

::: details উত্তর
না। বেশির ভাগ system এক shard-এ একজন leader রাখে, আর তার log-এর ক্রমই সত্য। সেটি অনেক সরল।
:::

**২. Leap second কী ঝামেলা?**

::: details উত্তর
মাঝে মাঝে ঘড়িতে এক সেকেন্ড ঢোকানো হয়। অতীতে এতে বড় বড় site পড়েছে, তাই এখন সেকেন্ডটি সারাদিনে ছড়িয়ে দেওয়া হয় (smear)।
:::

**৩. Client-এর পাঠানো সময়?**

::: details উত্তর
কখনো বিশ্বাস নয়, মানুষ ফোনের তারিখ বদলায় game জিততে। Server-এর সময় নিন।
:::

## হাতে-কলমে

Vector clock-এর `send` আর `receive` লিখুন, আর দেখান দুজন একসাথে বদলালে concurrent, কিন্তু একজন অন্যজনেরটা দেখে বদলালে নয়।

::: details সমাধান
```python
class VC:
    def __init__(self, me):
        self.me, self.v = me, {}
    def write(self):
        self.v[self.me] = self.v.get(self.me, 0) + 1
        return dict(self.v)
    def receive(self, other):
        for n, t in other.items():
            self.v[n] = max(self.v.get(n, 0), t)

mitu, bhola = VC("mitu"), VC("bhola")
w1, w2 = mitu.write(), bhola.write()
print("both at once   :", compare(w1, w2))
bhola.receive(w1)
print("after seeing it:", compare(w1, bhola.write()))
```

```text [আউটপুট]
both at once   : CONCURRENT
after seeing it: before
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- "শেষেরটি থাকুক" নিয়মে পুরোনো দাম জিতল কীভাবে?
- Lamport-এর তিন নিয়ম?
- Concurrent মানে কী?
