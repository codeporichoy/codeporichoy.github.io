# ২৪. কাকে ফেলব: LRU, LFU আর বন্ধুরা

> **এই অধ্যায় শেষে পারবেন:** LRU cache O(1)-এ লিখতে, আর LRU, LFU, FIFO-র কোনটি কোন কাজে জেতে মেপে দেখাতে।
>
> **আগে জানা দরকার:** [Cache](./caching)

## গল্প দিয়ে শুরু

বয়াম রাখার তাকে পাঁচটি জায়গা, মসলা বিশ রকম। নতুন একটি আনলে পুরোনো একটি সরাতে হবে। কোনটি?

নিখুঁত উত্তর: "যেটি সবচেয়ে দেরিতে আবার লাগবে।" সমস্যা, ভবিষ্যৎ কেউ জানে না। তাই সবাই **অতীত** দেখে আন্দাজ করে, আর একেকজন একেকভাবে।

## সহজ করে ভাবুন: তাক গোছানোর অভ্যাস

| নিয়ম | কাকে ফেলে | কখন ভালো |
| --- | --- | --- |
| FIFO | যে আগে এসেছে | প্রায় কখনো না, তবে সবচেয়ে সরল |
| **LRU** | যাকে অনেকক্ষণ ছোঁয়া হয়নি | বেশির ভাগ সময়, ডিফল্ট |
| **LFU** | যাকে কম বার ছোঁয়া হয়েছে | স্থায়ী জনপ্রিয় জিনিস |
| Random | যেকোনো একটি | সস্তা, আর অবাক করার মতো চলনসই |
| TTL | যার মেয়াদ শেষ | তাজা রাখতে, অন্যগুলোর সাথে |

## কোডে দেখি

### ১. LRU, দুই লাইনের মতো

```python
from collections import OrderedDict

class LRU:
    def __init__(self, size):
        self.size, self.items = size, OrderedDict()
    def get(self, key):
        if key not in self.items:
            return None
        self.items.move_to_end(key)
        return self.items[key]
    def set(self, key, value):
        self.items[key] = value
        self.items.move_to_end(key)
        if len(self.items) > self.size:
            self.items.popitem(last=False)

cache = LRU(3)
for key in ("tea", "milk", "sugar"):
    cache.set(key, True)
cache.get("tea")
cache.set("ginger", True)
print(list(cache.items))
```

```text [আউটপুট]
['sugar', 'tea', 'ginger']
```

`milk` গেল, `tea` নয়, কারণ `tea` এইমাত্র ছোঁয়া হয়েছে। `OrderedDict`-এর ভেতরে hash map + doubly linked list, তাই সবকিছু O(1)। Interview-তে এটি হাতে লিখতে বলে, DSA বইয়ের [doubly linked list](/dsa/linked-list-doubly) দেখে নিন।

### ২. LFU

```python
from collections import Counter

class LFU:
    def __init__(self, size):
        self.size, self.items, self.uses = size, {}, Counter()
    def get(self, key):
        if key in self.items:
            self.uses[key] += 1
        return self.items.get(key)
    def set(self, key, value):
        if key not in self.items and len(self.items) >= self.size:
            victim = min(self.items, key=self.uses.__getitem__)
            del self.items[victim], self.uses[victim]
        self.items[key] = value
        self.uses[key] += 1

class FIFO(LRU):
    def get(self, key):
        return self.items.get(key)
```

### ৩. দৌড় প্রতিযোগিতা

তিন রকম ভিড় বানাই:

```python
import random

def hit_ratio(policy, requests, size=100):
    cache, hits = policy(size), 0
    for key in requests:
        if cache.get(key) is not None:
            hits += 1
        else:
            cache.set(key, True)
    return hits / len(requests)

rng = random.Random(3)
weights = [1 / (n + 1) for n in range(2000)]
steady = rng.choices(range(2000), weights, k=30_000)
trending = [int(n / 40 + abs(rng.gauss(0, 40))) for n in range(30_000)]
scan = []
for n in range(0, 30_000, 300):
    scan += steady[n:n + 300] + list(range(10_000 + n, 10_000 + n + 150))

for name, requests in [("steady favourites", steady), ("changing trends", trending), ("with a big scan", scan)]:
    print(f"{name:18}", "  ".join(f"{p.__name__} {hit_ratio(p, requests):.0%}" for p in (FIFO, LRU, LFU)))
```

```text [আউটপুট]
steady favourites  FIFO 45%  LRU 51%  LFU 59%
changing trends    FIFO 90%  LRU 95%  LFU 11%
with a big scan    FIFO 28%  LRU 29%  LFU 39%
```

- **স্থায়ী জনপ্রিয়** জিনিসে LFU এগিয়ে।
- **বদলাতে থাকা** জিনিসে LFU মুখ থুবড়ে পড়ে: গত মাসের তারকা জায়গা দখল করে বসে, নতুনরা গোনা জমানোর আগেই বিদায়।
- কেউ একবার সব জিনিস উল্টে দেখলে (**scan**, যেমন রাতের রিপোর্ট বা crawler) LRU-র ভালো জিনিসগুলো ভেসে যায়।

আধুনিক cache-রা তাই মিশিয়ে নেয়: গোনা **সময়ের সাথে কমে** (Redis-এর LFU), বা নতুনকে আগে ছোট পরীক্ষার জায়গায় রাখে (W-TinyLFU, ARC)।

### ৪. Redis আসলে কী করে

সব key-র নিখুঁত হিসাব রাখা দামি, তাই Redis কয়েকটি **এলোমেলো তুলে** তাদের মধ্যে সবচেয়ে পুরোনোটি ফেলে:

```python
class SampledLRU:
    def __init__(self, size, sample=5):
        self.size, self.sample, self.used, self.clock = size, sample, {}, 0
        self.rng = random.Random(1)
    def get(self, key):
        if key in self.used:
            self.clock += 1
            self.used[key] = self.clock
            return True
    def set(self, key, value):
        if len(self.used) >= self.size:
            victims = self.rng.sample(list(self.used), min(self.sample, len(self.used)))
            del self.used[min(victims, key=self.used.get)]
        self.clock += 1
        self.used[key] = self.clock

print(f"exact LRU {hit_ratio(LRU, steady):.1%}, 5 random samples {hit_ratio(SampledLRU, steady):.1%}")
```

```text [আউটপুট]
exact LRU 50.6%, 5 random samples 50.0%
```

প্রায় একই ফল, অনেক কম হিসাব। "মোটামুটি ঠিক, কিন্তু সস্তা" বড় system-এর একটি প্রিয় কৌশল ([অধ্যায় ৩৩](./probabilistic))।

Redis-এ সেটিংটি `maxmemory-policy`। Cache হলে `allkeys-lru` বা `allkeys-lfu`। ডিফল্ট `noeviction`: জায়গা ভরলে নতুন লেখা **error** দেয়, পুরোনো ফেলে না।

## বলুন তো, শেষে কী থাকে?

```python
cache = LRU(2)
cache.set("a", 1)
cache.set("b", 2)
cache.get("a")
cache.set("c", 3)
cache.set("a", 9)
cache.set("d", 4)
print(list(cache.items.items()))
```

::: details উত্তর দেখুন
```text [আউটপুট]
[('a', 9), ('d', 4)]
```

`c` ঢুকতে `b` গেল (`a` ছোঁয়া হয়েছিল)। `a`-তে লেখাও ছোঁয়া, তাই `d` ঢুকতে `c` গেল।
:::

## সাধারণ ভুল

**১. শুধু TTL-এ ভরসা, memory-র সীমা না দেওয়া।** এক ঘণ্টার TTL, কিন্তু দশ মিনিটেই memory ভরল। `maxmemory` আর policy দুটোই দিন।

**২. App-এর ভেতরে সাধারণ dict-কে cache বানানো।** কখনো কিছু ফেলে না, memory leak। Python-এ `functools.lru_cache(maxsize=...)`।

**৩. Queue বা session আর cache এক Redis-এ, `allkeys-lru`-সহ।** জায়গা ভরলে মানুষের session ফেলে দেবে। আলাদা রাখুন।

## পাঁচ লাইনে সারাংশ

1. নিখুঁত উত্তর ভবিষ্যৎ জানা, বাকি সব আন্দাজ।
2. LRU: অনেকক্ষণ না ছোঁয়া, ভালো ডিফল্ট।
3. LFU: স্থায়ী জনপ্রিয়তায় ভালো, বদলে খারাপ।
4. বড় scan LRU-কে ধুয়ে দেয়।
5. Redis নমুনা তুলে আন্দাজ করে, আর সীমা না দিলে কিছুই ফেলে না।

## নিজেকে যাচাই করুন

**১. LRU-তে শুধু hash map যথেষ্ট নয় কেন?**

::: details উত্তর
"সবচেয়ে পুরোনো কে" বের করতে সব দেখতে হতো, O(n)। Linked list-এ সেটি সব সময় এক মাথায়।
:::

**২. Cache ভরা থাকা কি খারাপ?**

::: details উত্তর
না, ভরা থাকাই স্বাভাবিক। খারাপ হলো বেশি eviction আর কম hit একসাথে, তখন আকার বাড়ান।
:::

**৩. কত বড় হবে?**

::: details উত্তর
বাড়িয়ে বাড়িয়ে hit ratio দেখুন। যেখানে বাড়ালেও আর তেমন বাড়ে না, সেখানেই থামুন।
:::

## হাতে-কলমে

`steady`-তে LRU-র আকার ৫০, ১০০, ২০০, ৪০০, ৮০০ করে hit ratio দেখুন। দ্বিগুণ করলে লাভ কি দ্বিগুণ?

::: details সমাধান
```python
for size in (50, 100, 200, 400, 800):
    print(f"size {size:3}: {hit_ratio(LRU, steady, size):.0%}")
```

```text [আউটপুট]
size  50: 40%
size 100: 51%
size 200: 61%
size 400: 72%
size 800: 83%
```

না, আকার দ্বিগুণ হলে hit ratio বাড়ে মাত্র ১০ শতাংশের মতো। এক সময় বাড়তি memory-র দাম আর ওঠে না।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- LRU-র ভেতরে কোন দুটি data structure?
- LFU কখন হারে?
- Redis-এর ডিফল্ট policy-তে জায়গা ভরলে কী হয়?
