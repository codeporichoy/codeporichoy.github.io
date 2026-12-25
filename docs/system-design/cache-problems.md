# ২৫. Cache যখন বিপদ আনে

> **এই অধ্যায় শেষে পারবেন:** Stampede, penetration, avalanche আর hot key চিনতে, আর প্রতিটির ওষুধ code-এ দেখাতে।
>
> **আগে জানা দরকার:** [Cache](./caching), [ফেলার নিয়ম](./cache-eviction)

## গল্প দিয়ে শুরু

দুপুর একটা। হোমপেজের cache-এর মেয়াদ ঠিক তখনই শেষ। একই মুহূর্তে ৫,০০০ জন page খুললেন, সবাই দেখলেন "নেই", আর সবাই মিলে database-কে একই ভারী প্রশ্ন করলেন। Database শুয়ে পড়ল।

Cache যতক্ষণ আছে সব সুন্দর। বিপদ আসে সে **না থাকলে**, কারণ database ততদিনে ওই ভিড় সামলানো ভুলে গেছে।

## সহজ করে ভাবুন: চারটি নাম, চারটি গল্প

| নাম | দোকানে | ওষুধ |
| --- | --- | --- |
| **Stampede** | বয়াম খালি, পঞ্চাশজন একসাথে ভাঁড়ারে দৌড় | একজন যাক, বাকিরা দাঁড়াক |
| **Avalanche** | সব বয়াম একই দিনে খালি | মেয়াদ একটু এলোমেলো |
| **Penetration** | যে মসলা **নেই**, বারবার তা-ই খোঁজা | "নেই" কথাটিও লিখে রাখা |
| **Hot key** | সবাই একই বয়াম চায় | একই বয়াম কয়েক জায়গায় |

## কোডে দেখি

### ১. Stampede

```python
import asyncio

class Shop:
    def __init__(self):
        self.cache, self.db_reads, self.inflight = {}, 0, {}
    async def from_db(self, key):
        self.db_reads += 1
        await asyncio.sleep(0.01)
        return f"value of {key}"
    async def naive(self, key):
        if key not in self.cache:
            self.cache[key] = await self.from_db(key)
        return self.cache[key]
    async def single_flight(self, key):
        if key in self.cache:
            return self.cache[key]
        if key not in self.inflight:
            self.inflight[key] = asyncio.create_task(self.from_db(key))
        value = await self.inflight[key]
        self.cache[key] = value
        self.inflight.pop(key, None)
        return value

async def crowd(method):
    shop = Shop()
    await asyncio.gather(*(getattr(shop, method)("home") for _ in range(5000)))
    return shop.db_reads

print("naive        :", asyncio.run(crowd("naive")), "database reads")
print("single flight:", asyncio.run(crowd("single_flight")), "database read")
```

```text [আউটপুট]
naive        : 5000 database reads
single flight: 1 database read
```

প্রথমজন যান, বাকিরা **একই** অপেক্ষায় যোগ দেন। একাধিক server হলে প্রতি server-এ একজন করে যাবে, দশ server-এ দশটি, সেটি সহ্য হয়। আরও কমাতে Redis-এ ছোট lock।

### ২. মেয়াদের আগেই তাজা করা

আরও ভালো: মানুষকে দাঁড় করাবেনই না। মেয়াদ **ফুরিয়ে এলে** পুরোনোটি দেখান, আর পেছনে নতুনটি আনান (**stale-while-revalidate**):

```python
class Fresh:
    def __init__(self, soft=60, hard=600):
        self.soft, self.hard, self.saved, self.refreshes = soft, hard, {}, 0
    def get(self, key, now, load):
        value, at = self.saved.get(key, (None, -10**9))
        age = now - at
        if age > self.hard:
            self.saved[key] = (load(), now)
            return self.saved[key][0], "waited"
        if age > self.soft:
            self.refreshes += 1
            self.saved[key] = (load(), now)
            return value, "old copy at once, refreshed behind"
        return value, "fresh"

prices = iter(["v1", "v2", "v3"])
f = Fresh()
for now in (0, 30, 90, 95):
    print(now, f.get("home", now, lambda: next(prices)))
```

```text [আউটপুট]
0 ('v1', 'waited')
30 ('v1', 'fresh')
90 ('v1', 'old copy at once, refreshed behind')
95 ('v2', 'fresh')
```

বাড়তি লাভ: database পড়ে গেলেও `hard` পর্যন্ত পুরোনোটি দেখিয়ে চালানো যায়।

### ৩. Avalanche

```python
import random
from collections import Counter

rng = random.Random(6)
same = Counter(3600 for _ in range(10_000))
jitter = Counter(3600 + rng.randrange(-360, 361) for _ in range(10_000))
print("same TTL  :", max(same.values()), "keys die in one second")
print("with +-10%:", max(jitter.values()), "keys die in the worst second")
```

```text [আউটপুট]
same TTL  : 10000 keys die in one second
with +-10%: 27 keys die in the worst second
```

Deploy-এর পরে সব cache একসাথে ভরলে এক ঘণ্টা পরে একসাথেই মরে। এক লাইনের ওষুধ।

### ৪. Penetration: যা নেই তাই খোঁজা

```python
database = {f"p{n}" for n in range(1000)}
reads = Counter()

def lookup(key, cache, remember_missing):
    if key in cache:
        return cache[key]
    reads[remember_missing] += 1
    found = key in database
    if found or remember_missing:
        cache[key] = found
    return found

for remember in (False, True):
    cache = {}
    for n in range(10_000):
        lookup(f"fake{n % 50}", cache, remember)
print("not remembered:", reads[False], "| remembered:", reads[True])
```

```text [আউটপুট]
not remembered: 10000 | remembered: 50
```

"নেই" কথাটিও অল্প সময়ের (৩০–৬০ সেকেন্ড) জন্য রাখুন। কেউ যদি প্রতিবার **নতুন** ভুয়া id দেয়, তখন [Bloom filter](./probabilistic) (নিশ্চিত নেই হলে দরজা থেকেই ফেরত) আর [rate limit](./rate-limiting)।

### ৫. Hot key

এক তারকার profile সেকেন্ডে ৫ লাখ বার। এক key মানে এক Redis machine, বাকিগুলো বসে থাকে, consistent hashing-ও কিছু করতে পারে না।

```python
def busiest(requests, copies, servers=10):
    rng = random.Random(2)
    load = Counter()
    for _ in range(requests):
        copy = rng.randrange(copies)
        load[(7 + copy * 3) % servers] += 1
    return max(load.values())

print("1 copy   :", busiest(100_000, 1), "on the busiest server")
print("10 copies:", busiest(100_000, 10))
```

```text [আউটপুট]
1 copy   : 100000 on the busiest server
10 copies: 10280
```

দুটি ওষুধ: `star#0 … star#9` দশটি copy (বদলালে দশটিই মুছতে হয়), অথবা প্রতি app server-এর নিজের memory-তে ১–২ সেকেন্ডের copy। দ্বিতীয়টি আশ্চর্য রকম কাজের: ৫০টি server হলে Redis-এ ৫ লাখের বদলে সেকেন্ডে ৫০টি মাত্র।

## Cache-ই যদি পুরো মরে

নিজেকে এই প্রশ্নটি করুন: **এখন Redis বন্ধ করলে কী হবে?** তিন স্তরে প্রস্তুতি:

1. Cache-এর ভুলে app যেন না মরে: timeout ৫০ ms, ব্যর্থ হলে সোজা database।
2. তবে সবাই database-এ গেলে সেটিও মরবে, তাই database-এর সামনে একসাথে কতজন তার **সীমা**, বাকিদের ভদ্র 503।
3. নতুন ঠান্ডা cache-এ ধীরে ধীরে মানুষ ঢোকান, বা আগে থেকে গরম করুন (**warming**)।

## বলুন তো, কোন রোগ?

(ক) প্রতি ঘণ্টার শুরুতে database লাল। (খ) Crawler হাজার হাজার ভুল URL খুলছে, cache hit প্রায় শূন্য। (গ) দশটি Redis-এর একটি ১০০% CPU, বাকি নয়টি ৫%। (ঘ) শুধু একটি ভারী রিপোর্টের page, মাঝে মাঝে হঠাৎ ৩০০টি একই query।

::: details উত্তর দেখুন
ক: **avalanche**, TTL-এ jitter। খ: **penetration**। গ: **hot key**। ঘ: **stampede**, single flight বা আগেভাগে তাজা করা।
:::

## সাধারণ ভুল

**১. "নেই"-কে লম্বা সময় রাখা।** এইমাত্র বানানো অ্যাকাউন্ট এক ঘণ্টা "নেই" দেখাবে। অল্প সময়, আর বানানোর সময় চাবিটি মুছুন।

**২. Lock নিয়ে মরে যাওয়া।** যে আনতে গেল সে মরল, সবাই চিরকাল দাঁড়িয়ে। Lock-এ মেয়াদ দিন।

**৩. Error-কে cache করা।** Database এক সেকেন্ড কাঁপল, আর "error" এক ঘণ্টা ধরে সবাইকে দেখানো হলো।

## পাঁচ লাইনে সারাংশ

1. Stampede: একজন আনুক, বাকিরা অপেক্ষা করুক।
2. Avalanche: মেয়াদে এলোমেলো মেশান।
3. Penetration: "নেই"-ও মনে রাখুন।
4. Hot key: কয়েক copy, বা server-এর memory-তে দুই সেকেন্ড।
5. Cache মরলে app যেন ধীর হয়, মরে না।

## নিজেকে যাচাই করুন

**১. Single flight আর lock কি এক?**

::: details উত্তর
ভাবনা এক। Single flight এক process-এর ভেতরে, কোনো lock server লাগে না। আগে সেটি।
:::

**২. ২ সেকেন্ডের cache-এ লাভ আছে?**

::: details উত্তর
সেকেন্ডে ১০,০০০ পড়া হলে ২ সেকেন্ডে ২০,০০০-এর বদলে ১। ভিড়ে micro-cache অসাধারণ।
:::

**৩. Hot key আগে থেকে জানব কীভাবে?**

::: details উত্তর
জানা ঘটনা (ম্যাচ, ছাড়) আগে গরম করুন। অজানার জন্য key ধরে নমুনা গোনা, [অধ্যায় ৩৩](./probabilistic)-এর count-min দিয়ে।
:::

## হাতে-কলমে

`Shop.single_flight`-এ `from_db` ব্যর্থ হলে কী হয়? একবার ভাঙা database বানিয়ে দেখুন, পরের জন আবার চেষ্টা করতে পারে কি না।

::: details সমাধান
```python
class Flaky(Shop):
    broken = True
    async def from_db(self, key):
        if self.broken:
            raise ConnectionError("db is down")
        return "ok"
    async def single_flight(self, key):
        try:
            return await super().single_flight(key)
        finally:
            self.inflight.pop(key, None)

async def main():
    shop = Flaky()
    first = await asyncio.gather(*(shop.single_flight("home") for _ in range(3)), return_exceptions=True)
    shop.broken = False
    print(len(first), "failed together, then:", await shop.single_flight("home"))

asyncio.run(main())
```

```text [আউটপুট]
3 failed together, then: ok
```

`finally` না থাকলে ব্যর্থ task-টি `inflight`-এ চিরকাল থেকে যেত, আর database সেরে উঠলেও সবাই পুরোনো error পেতেন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চার রোগের নাম আর ওষুধ?
- Stale-while-revalidate কী দেয়?
- এখন Redis বন্ধ করলে আপনার app-এর কী হবে?
