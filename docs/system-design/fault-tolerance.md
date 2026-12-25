# ৪১. Timeout, Retry, Circuit Breaker

> **এই অধ্যায় শেষে পারবেন:** একটি অসুস্থ service যেন পুরো system-কে না টানে, তার জন্য পাঁচটি কৌশল লিখতে আর ঠিক ক্রমে বসাতে।
>
> **আগে জানা দরকার:** [Latency](./latency-throughput), [Idempotency](./idempotency)

## গল্প দিয়ে শুরু

SMS কোম্পানি বন্ধ হয়নি, শুধু **ধীর** হয়েছে: প্রতিটি ডাকে ৩০ সেকেন্ড। রিনার app প্রতি অর্ডারে SMS পাঠায়, আর উত্তরের জন্য দাঁড়ায়। দুই মিনিটে সব thread দাঁড়িয়ে। মেনুও আর খোলে না, যদিও মেনুর সাথে SMS-এর কোনো সম্পর্কই নেই।

বন্ধ জিনিস সামলানো সহজ, সে সাথে সাথে "না" বলে। **ধীর** জিনিসই খুনি।

## সহজ করে ভাবুন: জাহাজ আর fuse

- **Timeout:** "দশ সেকেন্ডের বেশি দাঁড়াব না।"
- **Retry:** "একবার আবার দেখি, একটু থেমে।"
- **Circuit breaker:** বাড়ির fuse। বারবার গোলমাল হলে নিজে কেটে যায়, বাড়ি বাঁচে।
- **Bulkhead:** জাহাজের আলাদা আলাদা খোপ। একটি ফুটো হলে সেটিই ভরে, জাহাজ ভাসে।
- **Fallback:** মূল জিনিস না পেলে মোটামুটি কিছু।

## কোডে দেখি

### ১. Timeout ছাড়া কী হয়

```python
def threads_busy(calls_per_second, slow_seconds, timeout=None, pool=200):
    held = min(slow_seconds, timeout) if timeout else slow_seconds
    return min(pool, calls_per_second * held)

print("normal day      :", threads_busy(20, 0.1), "of 200 threads busy")
print("sms takes 30 s  :", threads_busy(20, 30), "of 200, the shop is frozen")
print("with 2 s timeout:", threads_busy(20, 30, timeout=2), "of 200")
```

```text [আউটপুট]
normal day      : 2.0 of 200 threads busy
sms takes 30 s  : 200 of 200, the shop is frozen
with 2 s timeout: 40 of 200
```

[Little's Law](./latency-throughput) আবার। **Network-এর প্রতিটি ডাকে timeout দিন।** অনেক library-র ডিফল্ট হলো "অনন্তকাল"। মান? স্বাভাবিক p99-এর একটু ওপরে।

### ২. Retry: ওষুধ, আর বিষও

```python
import random

def call_with_retry(fn, tries=3, base=0.1, rng=random.Random(1)):
    waited = 0
    for attempt in range(tries):
        try:
            return fn(), round(waited, 2)
        except ConnectionError:
            if attempt == tries - 1:
                raise
            waited += rng.uniform(0, base * 2 ** attempt)

answers = iter([False, False, True])
def flaky():
    if not next(answers):
        raise ConnectionError
    return "sent"
print(call_with_retry(flaky))

def load(layers, tries):
    return tries ** layers

print("one click, 3 tries in each of 4 layers:", load(4, 3), "calls at the bottom")
```

```text [আউটপুট]
('sent', 0.18)
one click, 3 tries in each of 4 layers: 81 calls at the bottom
```

এক click-এ ৮১টি ডাক, এমন একজনের ওপর যে এমনিতেই কাতরাচ্ছে! এর নাম **retry storm**। নিয়ম: retry **এক স্তরে** (সাধারণত সবচেয়ে বাইরে বা সবচেয়ে ভেতরে), jitter-সহ, শুধু [idempotent](./idempotency) কাজে, শুধু যে ভুল আবার করলে সারতে পারে তাতে।

আর একটি **budget**: মোট ডাকের ১০%-এর বেশি যেন retry না হয়।

### ৩. Circuit breaker

```mermaid
stateDiagram-v2
  [*] --> Closed
  Closed --> Open: পরপর অনেক ব্যর্থ
  Open --> HalfOpen: কিছুক্ষণ পরে
  HalfOpen --> Closed: পরীক্ষামূলক ডাক সফল
  HalfOpen --> Open: এখনো ব্যর্থ
```

```python
class Breaker:
    def __init__(self, limit=3, rest=30):
        self.limit, self.rest, self.failures, self.opened_at, self.now = limit, rest, 0, None, 0
    @property
    def state(self):
        if self.opened_at is None:
            return "closed"
        return "half-open" if self.now - self.opened_at >= self.rest else "open"
    def call(self, fn, fallback):
        if self.state == "open":
            return fallback
        try:
            result = fn()
        except ConnectionError:
            self.failures += 1
            if self.failures >= self.limit or self.state == "half-open":
                self.opened_at = self.now
            return fallback
        self.failures, self.opened_at = 0, None
        return result

sms = {"up": False, "calls": 0}
def send():
    sms["calls"] += 1
    if not sms["up"]:
        raise ConnectionError
    return "sent"

breaker = Breaker()
for second in range(0, 100, 5):
    breaker.now = second
    if second == 50:
        sms["up"] = True
    breaker.call(send, "saved for later")
    if second in (5, 10, 30, 40, 50, 70, 95):
        print(f"{second:2} s: {breaker.state:9} real calls so far {sms['calls']}")
```

```text [আউটপুট]
 5 s: closed    real calls so far 2
10 s: open      real calls so far 3
30 s: open      real calls so far 3
40 s: open      real calls so far 4
50 s: open      real calls so far 4
70 s: closed    real calls so far 5
95 s: closed    real calls so far 10
```

বন্ধের ৫০ সেকেন্ডে মাত্র ৪টি আসল ডাক গেছে, ১০টি নয়। দুই দিকেই লাভ: আপনি দাঁড়ান না, আর অসুস্থ জন **সেরে ওঠার সময় পায়**।

### ৪. Bulkhead: খোপ

```python
class Bulkhead:
    def __init__(self, places):
        self.free = places
    def enter(self):
        if self.free == 0:
            return False
        self.free -= 1
        return True

pools = {"sms": Bulkhead(10), "menu": Bulkhead(100)}
refused = sum(not pools["sms"].enter() for _ in range(500))
print("sms refused:", refused, "| menu places still free:", pools["menu"].free)
```

```text [আউটপুট]
sms refused: 490 | menu places still free: 100
```

SMS-এর জন্য ১০টির বেশি জায়গা কখনো নয়। ওরা ডুবলে মেনু ভাসে। Code-এ এটি একটি semaphore, আলাদা connection pool, বা আলাদা service।

### ৫. Fallback: কম, কিন্তু কিছু

```python
def recommendations(service_up, cached=("tea", "samosa")):
    if service_up:
        return "picked for you", ["ginger tea", "bun"]
    if cached:
        return "popular today", list(cached)
    return "hidden", []

print(recommendations(True))
print(recommendations(False))
```

```text [আউটপুট]
('picked for you', ['ginger tea', 'bun'])
('popular today', ['tea', 'samosa'])
```

এর নাম **graceful degradation**। আগে থেকে তালিকা করুন: কী ছাড়া চলে (recommendation, তারকা), কী ছাড়া চলে না (অর্ডার)।

### ৬. ভিড়ে না বলতে শেখা

পারবেন ১০০, এল ৩০০। সবাইকে নিলে সবাই timeout পাবেন, অর্থাৎ **কেউই** সেবা পাবেন না:

```python
def goodput(arrive, capacity, shed, timeout=2):
    if shed:
        return min(arrive, capacity)
    waiting, served = 0, 0
    for _ in range(60):
        waiting += arrive
        delay = waiting / capacity
        served += capacity if delay <= timeout else 0
        waiting -= min(waiting, capacity)
    return round(served / 60)

print("take everyone :", goodput(300, 100, shed=False), "useful answers per second")
print("refuse early  :", goodput(300, 100, shed=True))
```

```text [আউটপুট]
take everyone : 0 useful answers per second
refuse early  : 100
```

প্রথমটিতে server পুরোদমে খাটছে, কিন্তু এমন মানুষের জন্য যাঁরা চলে গেছেন। দ্রুত 503 দেওয়ার নাম **load shedding**। কম জরুরিদের আগে ফেরান।

## একসাথে কোন ক্রমে

বাইরে থেকে ভেতরে: **Fallback → Circuit breaker → Bulkhead → Retry → Timeout → আসল ডাক।** Timeout প্রতিটি চেষ্টার, আর পুরো ব্যাপারটির একটি মোট সময়সীমা (**deadline**) যা পরের service-এও পাঠানো হয়: "আমার হাতে আর ৮০০ ms আছে।"

ঠিকমতো বসল কি না জানার একটিই উপায়: **ইচ্ছা করে ভাঙা**। Test-এ SMS-কে ৩০ সেকেন্ড ধীর করে দিন। বড় দলে production-এও করা হয়, নাম **chaos engineering**, ছোট পরিসরে, দিনের বেলা, সবাই জেগে থাকতে।

## বলুন তো, কোথায় কী?

(ক) Payment API-তে ৫০০ ms-এর মধ্যে "connection reset"। (খ) Recommendation service ১০ মিনিট ধরে বন্ধ। (গ) `400 Bad Request`। (ঘ) ভারী রিপোর্ট সব database connection খেয়ে ফেলছে।

::: details উত্তর দেখুন
ক: idempotency key-সহ retry। খ: circuit breaker + fallback। গ: **কিছুই না**, আবার পাঠালেও ৪০০, bug সারান। ঘ: bulkhead, রিপোর্টের আলাদা ছোট pool।
:::

## সাধারণ ভুল

**১. Retry-সহ timeout, কিন্তু idempotency ছাড়া।** Timeout মানে "হয়নি" নয়, "জানি না"।

**২. Breaker-এর সীমা এত টানটান যে একটি ভুলেই খোলে।** মোট ডাকের শতাংশ ধরে দেখুন, অন্তত কয়েক ডজন ডাকের পরে।

**৩. Fallback নিজেই আরেকটি network ডাক।** দুর্দিনে সেটিও মরবে। Fallback হোক memory-র জিনিস বা স্থির উত্তর।

## পাঁচ লাইনে সারাংশ

1. ধীর জিনিস বন্ধ জিনিসের চেয়ে ভয়ংকর।
2. প্রতিটি ডাকে timeout।
3. Retry এক স্তরে, থেমে, এলোমেলো, budget-সহ।
4. Breaker কেটে দেয়, bulkhead আটকে রাখে, fallback চালিয়ে নেয়।
5. পারব না হলে দ্রুত না বলুন।

## নিজেকে যাচাই করুন

**১. এসব হাতে লিখতে হয়?**

::: details উত্তর
Library আছে (Python-এ tenacity, Java-তে Resilience4j), আর service mesh অনেকটা network-এই করে। তবে সংখ্যাগুলো আপনাকেই ঠিক করতে হয়।
:::

**২. Hedged request কী?**

::: details উত্তর
p95 পেরোলে একই প্রশ্ন আরেক copy-কেও করা, যে আগে দেয় তারটি নেওয়া। Tail latency কমে, বাড়তি ভার ৫%।
:::

**৩. Half-open-এ কয়টি ডাক যায়?**

::: details উত্তর
অল্প, একটি বা কয়েকটি। সব একসাথে ঢুকলে সদ্য সেরে ওঠা service আবার শুয়ে পড়বে।
:::

## হাতে-কলমে

Deadline লিখুন: মোট ১০০০ ms। প্রতিটি ধাপ জানে কত বাকি, আর যথেষ্ট না থাকলে শুরুই করে না।

::: details সমাধান
```python
class Deadline:
    def __init__(self, total):
        self.left = total
    def run(self, name, takes, needs):
        if self.left < needs:
            return f"{name}: skipped, only {self.left} ms left"
        self.left -= takes
        return f"{name}: ok, {self.left} ms left"

d = Deadline(1000)
print(d.run("menu", takes=200, needs=50))
print(d.run("payment", takes=650, needs=300))
print(d.run("recommendation", takes=400, needs=200))
```

```text [আউটপুট]
menu: ok, 800 ms left
payment: ok, 150 ms left
recommendation: skipped, only 150 ms left
```

শেষেরটি শুরু করলে মানুষ চলে যাওয়ার পরে শেষ হতো, খাটুনি বৃথা।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ধীর SMS কীভাবে মেনু বন্ধ করল?
- Circuit breaker-এর তিন অবস্থা?
- ৪ স্তরে ৩ বার করে retry: নিচে কয়টি ডাক?
