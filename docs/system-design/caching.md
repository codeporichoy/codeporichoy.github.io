# ২২. Cache: হাতের কাছে রাখা

> **এই অধ্যায় শেষে পারবেন:** Cache-aside লিখতে, hit ratio থেকে লাভ হিসাব করতে, আর কোন জিনিস cache করা উচিত নয় তা বলতে।
>
> **আগে জানা দরকার:** [Latency](./latency-throughput), [Database](./choosing-database)

## গল্প দিয়ে শুরু

প্রতি কাপে চিনি লাগে। ভাঁড়ার ঘর দোকানের পেছনে, যেতে-আসতে এক মিনিট। রিনা প্রতিবার যান না, হাতের কাছে একটি বয়াম রাখেন।

বয়ামের দুটি সমস্যা আছে, আর cache-এরও ঠিক সেই দুটিই: **ছোট** (কী রাখব, কী ফেলব?) আর **বাসি হতে পারে** (ভাঁড়ারে নতুন চিনি এসেছে, বয়ামে পুরোনো)। এই Part-এর পাঁচটি অধ্যায় এই দুই সমস্যারই গল্প।

## সহজ করে ভাবুন: কত স্তরের বয়াম

```mermaid
flowchart LR
  B[Browser cache] --> C[CDN] --> L[App-এর memory] --> R[(Redis)] --> D[(Database)]
```

| স্তর | সময় (মোটামুটি) | কার জন্য |
| --- | --- | --- |
| Browser | ০ ms | একজন |
| CDN | ১০–৩০ ms | এক এলাকার সবাই |
| App-এর memory | ০.০০১ ms | এক server |
| Redis | ০.৫–১ ms | সব server |
| Database | ৫–১০০ ms | আসল জিনিস |

যত বাঁয়ে, তত দ্রুত, আর তত কঠিন ভুল জিনিস ফেরত আনা।

## কোডে দেখি

### ১. Cache-aside: সবচেয়ে চেনা ধরন

```python
class Database:
    def __init__(self):
        self.rows = {"tea": 10, "cake": 40}
        self.reads = 0
    def get(self, key):
        self.reads += 1
        return self.rows.get(key)

class Cache:
    def __init__(self):
        self.items, self.now = {}, 0
    def get(self, key):
        value, expires = self.items.get(key, (None, 0))
        return value if self.now < expires else None
    def set(self, key, value, ttl):
        self.items[key] = (value, self.now + ttl)
    def delete(self, key):
        self.items.pop(key, None)

db, cache = Database(), Cache()

def price(item):
    value = cache.get(item)
    if value is None:
        value = db.get(item)
        cache.set(item, value, ttl=60)
    return value

for _ in range(1000):
    price("tea")
print("1000 reads, database asked", db.reads, "time")
```

```text [আউটপুট]
1000 reads, database asked 1 time
```

আগে বয়াম, না থাকলে ভাঁড়ার, তারপর বয়ামে রাখা। `ttl=60` মানে ৬০ সেকেন্ড পরে নিজে বাতিল।

### ২. Hit ratio: লাভের আসল মাপ

```python
def average_ms(hit_ratio, cache_ms=1, db_ms=50):
    return hit_ratio * cache_ms + (1 - hit_ratio) * (cache_ms + db_ms)

for hit in (0, 0.5, 0.9, 0.99):
    print(f"hit {hit:.0%}: {average_ms(hit):5.1f} ms, database gets {1 - hit:.0%} of the load")
```

```text [আউটপুট]
hit 0%:  51.0 ms, database gets 100% of the load
hit 50%:  26.0 ms, database gets 50% of the load
hit 90%:   6.0 ms, database gets 10% of the load
hit 99%:   1.5 ms, database gets 1% of the load
```

৯০ থেকে ৯৯ শতাংশে যাওয়া দেখতে ছোট, কিন্তু database-এর চাপ **দশ ভাগের এক ভাগ**। তাই hit ratio মাপুন, আন্দাজ নয়।

উল্টো দিকও আছে: ৯৯% থেকে ৯০%-এ নামলে database-এর চাপ হঠাৎ দশগুণ।

### ৩. কেন অল্প রাখলেই চলে

```python
import random
from collections import Counter

rng = random.Random(4)
products = 10_000
weights = [1 / (rank + 1) for rank in range(products)]
views = rng.choices(range(products), weights, k=200_000)
popular = [p for p, _ in Counter(views).most_common()]

for part in (0.01, 0.1, 0.2):
    kept = set(popular[:int(products * part)])
    print(f"keep the top {part:.0%}: {sum(v in kept for v in views) / len(views):.0%} of views hit")
```

```text [আউটপুট]
keep the top 1%: 53% of views hit
keep the top 10%: 77% of views hit
keep the top 20%: 84% of views hit
```

মানুষ সবকিছু সমান দেখে না। অল্প কিছু জিনিস প্রায় সব পড়া টানে, তাই ছোট একটি cache-ই বড় কাজ করে।

### ৪. দাম বদলালে

```python
def change_price(item, value):
    db.rows[item] = value

print("before:", price("tea"))
change_price("tea", 12)
print("cache still says:", price("tea"))
cache.delete("tea")
print("after delete:", price("tea"))
```

```text [আউটপুট]
before: 10
cache still says: 10
after delete: 12
```

"কখন বাতিল করব" প্রশ্নটি computer science-এর বিখ্যাত কঠিন প্রশ্নগুলোর একটি, আর [পরের অধ্যায়](./cache-writes) পুরোটা তা নিয়ে।

## কী cache করবেন, কী নয়

| ভালো | খারাপ |
| --- | --- |
| বারবার পড়া, কম বদলানো (মেনু) | প্রতি সেকেন্ডে বদলানো জিনিস |
| বানাতে ভারী (হোমপেজের তালিকা) | চাবি দিয়ে এমনিতেই ১ ms-এ আসে |
| একটু বাসি হলে ক্ষতি নেই | টাকা তোলার আগের balance, শেষ সিঙ্গারা |
| সবার জন্য এক | এক জনের জিনিস যা দ্বিতীয়বার কেউ চায় না |

আর তিনটি জিনিস সব সময় ঠিক করুন: **চাবি কী**, **কতক্ষণ**, আর **cache না থাকলে app চলে কি না**। তৃতীয়টির উত্তর "না" হলে সেটি আর cache নেই, একটি database হয়ে গেছে যার backup নেই।

## বলুন তো, কত ms?

Cache ১ ms, database ১০০ ms। Hit ratio ৮০% থেকে ৯৫% হলে গড় কত থেকে কত?

```python
print(round(average_ms(0.8, 1, 100)), "->", round(average_ms(0.95, 1, 100)), "ms")
```

::: details উত্তর দেখুন
```text [আউটপুট]
21 -> 6 ms
```

২১ থেকে ৬ ms, আর database-এর ভার ২০% থেকে ৫%, চার ভাগের এক ভাগ। খেয়াল করুন: miss-এ সময় ১০১ ms, কারণ আগে cache-এ খোঁজা হয়েছে। Hit ratio খুব কম হলে cache উল্টো **ধীর** করে।
:::

## সাধারণ ভুল

**১. চাবিতে সব কিছু না রাখা।** `menu` চাবি, অথচ ভাষা অনুযায়ী মেনু আলাদা: বাংলার মানুষ ইংরেজি পেলেন। চাবি হোক `menu:bn:v2`। আর চাবিতে user না থাকলে একজনের ঝুড়ি আরেকজন দেখবেন, সেটি দুর্ঘটনা নয়, খবরের শিরোনাম।

**২. TTL ছাড়া রাখা।** একটি delete বাদ পড়লেই চিরকাল বাসি। TTL হলো শেষ জাল।

**৩. ধীর query ঢাকতে cache।** Miss-এ মানুষ তবু ৫ সেকেন্ড দাঁড়াবে। আগে query সারান।

## পাঁচ লাইনে সারাংশ

1. Cache মানে হাতের কাছে copy: ছোট, আর বাসি হতে পারে।
2. Cache-aside: আগে cache, না থাকলে database, তারপর রেখে দাও।
3. Hit ratio-ই লাভ ঠিক করে।
4. অল্প জিনিসই বেশির ভাগ পড়া টানে।
5. চাবি, মেয়াদ, আর cache ছাড়া চলে কি না: তিনটিই ঠিক করুন।

## নিজেকে যাচাই করুন

**১. App-এর memory-তে রাখব, না Redis-এ?**

::: details উত্তর
Memory সবচেয়ে দ্রুত, কিন্তু প্রতি server-এ আলাদা, তাই একেকজন একেক দাম দেখাবে। খুব গরম আর ছোট জিনিস memory-তে কয়েক সেকেন্ড, বাকি Redis-এ।
:::

**২. Database-এরও তো নিজের cache আছে?**

::: details উত্তর
আছে, আর সেটি বেশ ভালো। তাই অনেক সময় Redis-এর আগে database-কে একটু বেশি memory দিলেই হয়।
:::

**৩. Redis না Memcached?**

::: details উত্তর
Redis-এ list, set, sorted set, মেয়াদ, pub/sub আছে। শুধু key-value হলে Memcached-ও দারুণ।
:::

## হাতে-কলমে

`price`-এ hit আর miss গোনা যোগ করুন, আর ১০ সেকেন্ড পরপর ১০০ বার পড়লে (TTL ৬০) hit ratio কত দেখান।

::: details সমাধান
```python
stats = Counter()

def price_counted(item):
    stats["hit" if cache.get(item) is not None else "miss"] += 1
    return price(item)

cache.delete("cake")
for _ in range(100):
    price_counted("cake")
    cache.now += 10
print(dict(stats))
```

```text [আউটপুট]
{'miss': 17, 'hit': 83}
```

৬০ সেকেন্ডে ৬ বার পড়া, তার ১টি miss। কম পড়া জিনিসে cache-এর লাভও কম।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- বয়ামের দুটি সমস্যা কী কী?
- Hit ratio ৯০ থেকে ৯৯ হলে database কী টের পায়?
- কোন তিনটি জিনিস cache করবেন না?
