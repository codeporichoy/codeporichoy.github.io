# ৬. Scaling: একটি থেকে হাজার

> **এই অধ্যায় শেষে পারবেন:** Vertical আর horizontal scaling-এর কোনটি কখন তা বলতে, app-কে stateless করতে, আর serverless কোথায় মানায় বুঝতে।
>
> **আগে জানা দরকার:** [Latency ও Throughput](./latency-throughput)

## গল্প দিয়ে শুরু

লাইন লম্বা। রিনার সামনে দুটি পথ: **বড় চুলা** কিনবেন, নাকি **দ্বিতীয় দোকান** খুলবেন?

বড় চুলায় ঝামেলা নেই, আজই বসানো যায়। কিন্তু বাজারের সবচেয়ে বড় চুলারও মাপ আছে, আর গ্যাস গেলে সব বন্ধ। দ্বিতীয় দোকানে সীমা নেই, একটি বন্ধ হলে অন্যটি চলে। কিন্তু বাকির খাতাটি এখন কোন দোকানে?

## সহজ করে ভাবুন: বড় চুলা, না বেশি চুলা

| | Vertical (scale up) | Horizontal (scale out) |
| --- | --- | --- |
| মানে | বড় machine | বেশি machine |
| Code বদলাতে হয়? | না | হ্যাঁ, stateless হতে হয় |
| সীমা | সবচেয়ে বড় machine | প্রায় নেই |
| একটি নষ্ট হলে | সব বন্ধ | বাকিরা চালায় |
| ভালো | Database, শুরুর দিন | App server |

নিয়ম: **আগে up, তারপর out।** একটি আধুনিক machine অবাক করার মতো অনেক পারে।

## কোডে দেখি

### ১. State: দ্বিতীয় দোকানের সমস্যা

```python
import itertools

class StatefulServer:
    def __init__(self):
        self.carts = {}
    def add(self, user, item):
        self.carts.setdefault(user, []).append(item)
        return self.carts[user]

pool = itertools.cycle([StatefulServer(), StatefulServer()])
for item in ("tea", "biscuit", "cake"):
    print("add", item, "->", next(pool).add("mitu", item))
```

```text [আউটপুট]
add tea -> ['tea']
add biscuit -> ['biscuit']
add cake -> ['tea', 'cake']
```

মিতুর ঝুড়ি দুই server-এ ভাগ হয়ে গেছে! প্রতিটি request অন্য server-এ যাচ্ছে, আর প্রতিটি server শুধু নিজেরটুকু জানে।

### ২. সমাধান: stateless server

Server-এর নিজের পেটে কিছু রাখা যাবে না। মনে রাখার জিনিস সবার নাগালের এক জায়গায়:

```python
class StatelessServer:
    def __init__(self, store):
        self.store = store
    def add(self, user, item):
        self.store.setdefault(user, []).append(item)
        return self.store[user]

shared = {}
pool = itertools.cycle([StatelessServer(shared), StatelessServer(shared)])
for item in ("tea", "biscuit", "cake"):
    print("add", item, "->", next(pool).add("mitu", item))
```

```text [আউটপুট]
add tea -> ['tea']
add biscuit -> ['tea', 'biscuit']
add cake -> ['tea', 'biscuit', 'cake']
```

এখন server যোগ করুন, সরান, মারুন, মিতুর কিছু আসে যায় না। `shared`-এর জায়গায় বাস্তবে Redis বা database।

**Stateless মানে state নেই, তা নয়। মানে state অন্য জায়গায়।** তাই চাপটিও সরে গেল database-এ, সেখানকার scaling [Part 3](./choosing-database)-এ।

কী কী server-এ রাখা যাবে না: session, upload করা ফাইল, memory-তে রাখা গোনা, ঘড়ি ধরা কাজ (cron দুই server-এ দুবার চলবে!)।

### ৩. কেন দ্বিগুণ server দ্বিগুণ কাজ দেয় না

```python
def speedup(machines, shared_part):
    return 1 / (shared_part + (1 - shared_part) / machines)

for machines in (2, 10, 100, 1000):
    print(f"{machines:4} machines: {speedup(machines, 0.05):5.1f}x with 5% shared, {speedup(machines, 0.01):5.1f}x with 1%")
```

```text [আউটপুট]
   2 machines:   1.9x with 5% shared,   2.0x with 1%
  10 machines:   6.9x with 5% shared,   9.2x with 1%
 100 machines:  16.8x with 5% shared,  50.3x with 1%
1000 machines:  19.6x with 5% shared,  91.0x with 1%
```

কাজের মাত্র ৫% যদি একজনের হাতে আটকে থাকে (যেমন একটি lock, একটি primary database), হাজার machine-এও ২০ গুণের বেশি নয়। এর নাম **Amdahl's Law**। তাই বাড়ানোর আগে খুঁজুন: **সবাই কার জন্য অপেক্ষা করে?**

### ৪. Autoscaling

```python
import math

def desired(current, cpu, target=60, low=2, high=20):
    return max(low, min(high, math.ceil(current * cpu / target)))

servers = 2
for hour, cpu in [("10:00", 45), ("12:00", 95), ("13:00", 80), ("16:00", 20), ("23:00", 5)]:
    servers = desired(servers, cpu)
    print(hour, f"cpu {cpu}% -> {servers} servers")
```

```text [আউটপুট]
10:00 cpu 45% -> 2 servers
12:00 cpu 95% -> 4 servers
13:00 cpu 80% -> 6 servers
16:00 cpu 20% -> 2 servers
23:00 cpu 5% -> 2 servers
```

Kubernetes-এর HPA ঠিক এই সূত্রেই চলে। দুটি সাবধানতা:

- নতুন server চালু হতে মিনিটখানেক লাগে। হঠাৎ ভিড়ে সেটি দেরি, তাই `low` কখনো ১ নয়, আর জানা ভিড়ের (ঈদের ছাড়) আগেই বাড়িয়ে রাখুন।
- Server বাড়ালে database-এর connection-ও বাড়ে। App ২০টি হলো, আর database পড়ে গেল, খুব চেনা দুর্ঘটনা।

### ৫. Serverless

কোনো server ভাড়া নিলেন না, একটি function দিলেন। কেউ ডাকলে চলে, না ডাকলে খরচ শূন্য।

```python
def monthly_cost(requests, ms=100, gb=0.5, server=40):
    gb_seconds = requests * ms / 1000 * gb
    serverless = requests / 1e6 * 0.20 + gb_seconds * 0.0000166667
    return round(serverless, 2), server

for requests in (100_000, 10_000_000, 200_000_000):
    print(f"{requests:>11,} a month: serverless ${monthly_cost(requests)[0]}, a server ${monthly_cost(requests)[1]}")
```

```text [আউটপুট]
    100,000 a month: serverless $0.1, a server $40
 10,000,000 a month: serverless $10.33, a server $40
200,000,000 a month: serverless $206.67, a server $40
```

(দামগুলো উদাহরণ, নিজের provider-এর পাতা দেখুন।) কম বা অনিয়মিত কাজে serverless প্রায় বিনা খরচে। টানা ভিড়ে সাধারণ server সস্তা। আর অনেকক্ষণ না ডাকলে প্রথম ডাকে জাগতে সময় লাগে, তার নাম **cold start**।

## বলুন তো, কোনটি ভাঙবে?

একটি server থেকে তিনটিতে গেলেন। কোনগুলো সমস্যা করবে? (ক) Login session memory-তে। (খ) JWT দিয়ে login। (গ) Upload করা ছবি `./uploads`-এ। (ঘ) রাত ১২টার email পাঠানোর কাজ app-এর ভেতরে।

::: details উত্তর দেখুন
ক, গ, ঘ। **ক:** পরের request অন্য server-এ, "আবার login করুন"। **গ:** তিনবারের দুইবার ছবি নেই। **ঘ:** সবাই তিনটি করে email পাবেন।

খ ঠিক আছে, কারণ JWT-তে তথ্য request-এর সাথেই আসে ([অধ্যায় ৪৫](./auth))।
:::

## সাধারণ ভুল

**১. "Sticky session দিলেই তো হয়।"** একজনকে সব সময় একই server-এ পাঠানো সাময়িক জোড়াতালি। Server-টি মরলে তার session-ও মরে, আর ভার সমান থাকে না।

**২. ধীর query রেখে server বাড়ানো।** আরও বেশি server আরও বেশি ধীর query পাঠাবে। আগে index ([অধ্যায় ১৬](./indexing))।

**৩. প্রথম দিনেই horizontal।** একটি বড় machine আর একটি ভালো database বহু সফল কোম্পানিকে বছরের পর বছর টেনেছে।

## পাঁচ লাইনে সারাংশ

1. Vertical সহজ কিন্তু সীমিত, horizontal সীমাহীন কিন্তু দাম আছে।
2. আগে up, তারপর out।
3. Server stateless করুন, state এক জায়গায়।
4. যে অংশ একজনের হাতে আটকে, সেটিই ছাদ।
5. Autoscale মিনিটে চলে, সেকেন্ডে নয়।

## নিজেকে যাচাই করুন

**১. Database কেন vertical-এই বেশি দিন থাকে?**

::: details উত্তর
তার state সরানো যায় না। ভাগ করলে join, transaction কঠিন হয়। তাই বড় machine আর replica আগে।
:::

**২. Load balancer ছাড়া horizontal হয়?**

::: details উত্তর
কোনো একজনকে ঠিক করতেই হবে কে কোথায় যাবে: load balancer, DNS, বা client নিজে।
:::

**৩. Scale down কেন সাবধানে?**

::: details উত্তর
বন্ধ করার আগে হাতের কাজ শেষ করতে দিতে হয় (graceful shutdown), নাহলে মাঝপথের অর্ডার হারায়।
:::

## হাতে-কলমে

`StatefulServer`-এর বদলে এমন router লিখুন যেটি একই user-কে সব সময় একই server-এ পাঠায়, তারপর একটি server কমালে কতজনের server বদলায় গুনুন।

::: details সমাধান
```python
import zlib

def route(user, servers):
    return zlib.crc32(user.encode()) % servers

users = [f"user{n}" for n in range(10_000)]
moved = sum(route(u, 4) != route(u, 3) for u in users)
print(f"{moved / len(users):.0%} of users moved when 4 servers became 3")
```

```text [আউটপুট]
74% of users moved when 4 servers became 3
```

একটি server কমাতেই চারজনে তিনজনের ঘর বদল! এই সমস্যার সুন্দর সমাধান [অধ্যায় ২০](./consistent-hashing)-এ।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Vertical আর horizontal: কোনটি কখন?
- Stateless মানে কী, আর state কোথায় গেল?
- ৫% কাজ আটকে থাকলে হাজার machine-এ কতগুণ?
