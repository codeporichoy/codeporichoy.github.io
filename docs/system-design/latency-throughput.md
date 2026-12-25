# ৫. Latency, Throughput ও Percentile

> **এই অধ্যায় শেষে পারবেন:** Latency আর throughput আলাদা করতে, গড়ের বদলে p95/p99 দেখতে, আর server ভরে এলে কেন সব ধীর হয় তা দেখাতে।
>
> **আগে জানা দরকার:** [খামের পেছনে হিসাব](./estimation)

## গল্প দিয়ে শুরু

রিনার বোর্ডে লেখা: "গড়ে ৩ মিনিটে চা।" ভোলা কাকা পঁচিশ মিনিট দাঁড়িয়ে রেগে আগুন। রিনা অবাক, গড় তো সত্যি!

গড় সত্যি, আর ভোলা কাকাও সত্যি। গড় হলো সেই চাদর যার নিচে সব রাগী মানুষ লুকিয়ে থাকে।

## সহজ করে ভাবুন: রাস্তা আর গাড়ি

- **Latency:** একটি গাড়ির ঢাকা থেকে কুমিল্লা যেতে কত সময়।
- **Throughput:** ঘণ্টায় কতটি গাড়ি পার হয়।

রাস্তা চওড়া করলে (lane বাড়ালে) throughput বাড়ে, কিন্তু ফাঁকা রাস্তায় একটি গাড়ির সময় একই থাকে। আর রাস্তা প্রায় ভরে গেলে? সবাই একসাথে ধীর। এই তৃতীয় ঘটনাটিই server পড়ে যাওয়ার আসল কারণ।

## কোডে দেখি

### ১. গড় মিথ্যা বলে

```python
from statistics import mean

def percentile(values, p):
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, int(len(ordered) * p / 100))]

times = [40] * 90 + [120] * 8 + [3000] * 2
print("average:", mean(times), "ms")
for p in (50, 95, 99):
    print(f"p{p}:", percentile(times, p), "ms")
```

```text [আউটপুট]
average: 105.6 ms
p50: 40 ms
p95: 120 ms
p99: 3000 ms
```

গড় বলছে ১০০ ms-এর একটু বেশি, অথচ **কেউই** সেই সময় পাননি। বেশির ভাগ পেয়েছেন ৪০, আর ১০০ জনে ২ জন ৩ সেকেন্ড।

- **p50** (median): সাধারণ মানুষ কী পান
- **p95, p99**: সবচেয়ে দুর্ভাগা ৫% আর ১% কী পান

### ২. ১% কেন সবার সমস্যা

একটি page যদি ২০টি service-কে ডাকে, আর প্রতিটির ১% ধীর হয়:

```python
for calls in (1, 5, 20, 100):
    print(f"{calls:3} calls -> {1 - 0.99 ** calls:.0%} of pages hit at least one slow call")
```

```text [আউটপুট]
  1 calls -> 1% of pages hit at least one slow call
  5 calls -> 5% of pages hit at least one slow call
 20 calls -> 18% of pages hit at least one slow call
100 calls -> 63% of pages hit at least one slow call
```

একশোটি ডাক হলে বেশির ভাগ page-ই ধীর। একে বলে **tail latency**-র বাড়া। তাই বড় কোম্পানিরা গড় নয়, p99 নিয়ে মাথা ঘামায়।

### ৩. ভরে আসা server

একটি ছোট simulation: server প্রতিটি কাজে গড়ে ১০ ms নেয়, কাজ আসে এলোমেলো সময়ে।

```python
import random

def simulate(load, jobs=200_000, service=10.0):
    rng = random.Random(7)
    clock = free_at = total = 0.0
    for _ in range(jobs):
        clock += rng.expovariate(load / service)
        start = max(clock, free_at)
        free_at = start + rng.expovariate(1 / service)
        total += free_at - clock
    return total / jobs

for load in (0.5, 0.7, 0.8, 0.9, 0.95):
    print(f"{load:.0%} busy: about {round(simulate(load), -1):.0f} ms, theory {10 / (1 - load):.0f} ms")
```

```text [আউটপুট]
50% busy: about 20 ms, theory 20 ms
70% busy: about 30 ms, theory 33 ms
80% busy: about 50 ms, theory 50 ms
90% busy: about 100 ms, theory 100 ms
95% busy: about 210 ms, theory 200 ms
```

৫০% ব্যস্ততায় দ্বিগুণ, ৯০%-এ প্রায় দশগুণ, ৯৫%-এ বিশগুণ। সূত্রটি ছোট: **সময় = কাজ ÷ (১ − ব্যস্ততা)**। তাই server ৬০–৭০%-এর বেশি ভরানো হয় না। বাকিটুকু অপচয় নয়, হঠাৎ ভিড়ের জায়গা।

### ৪. Little's Law: ভেতরে কতজন

```python
def in_flight(per_second, latency_ms):
    return per_second * latency_ms / 1000

print("normal     :", in_flight(200, 50), "requests inside")
print("slow DB day:", in_flight(200, 2000), "requests inside")
```

```text [আউটপুট]
normal     : 10.0 requests inside
slow DB day: 400.0 requests inside
```

**ভেতরে আছে = সেকেন্ডে আসে × থাকে কতক্ষণ।** Database ধীর হওয়ামাত্র ভেতরের সংখ্যা ১০ থেকে ৪০০! Connection pool-এ ২০টি জায়গা থাকলে বাকি ৩৮০ দরজায়। একটি ধীর জিনিস এভাবেই পুরো system আটকায়।

### ৫. দুটি একসাথে বাড়ে না

Batch করলে throughput বাড়ে, latency-ও বাড়ে:

```python
def batch(size, setup=10, each=1, arrive_every=2):
    work = setup + each * size
    wait_to_fill = arrive_every * (size - 1)
    return round(size / work * 1000), wait_to_fill + work

for size in (1, 10, 100):
    per_second, worst = batch(size)
    print(f"batch of {size:3}: {per_second:3} per second, the first one waits {worst} ms")
```

```text [আউটপুট]
batch of   1:  91 per second, the first one waits 11 ms
batch of  10: 500 per second, the first one waits 38 ms
batch of 100: 909 per second, the first one waits 308 ms
```

রাতের হিসাবে বড় batch চমৎকার। মানুষ অপেক্ষা করলে ছোট।

## বলুন তো, p95 কত?

```python
times = list(range(10, 210, 10))
print(len(times), "values, p50 =", percentile(times, 50), "p95 =", percentile(times, 95))
```

::: details উত্তর দেখুন
```text [আউটপুট]
20 values, p50 = 110 p95 = 200
```

২০টি মান সাজানো আছে। ২০ × ০.৯৫ = ১৯, মানে index ১৯, শেষ মানটি। মান কম হলে p99 আর সর্বোচ্চ একই জিনিস, তাই percentile দেখতে যথেষ্ট ডেটা লাগে।
:::

## সাধারণ ভুল

**১. Dashboard-এ শুধু গড় রাখা।** p50, p95, p99 তিনটি রাখুন। গড় শান্ত থাকতে থাকতেই p99 আগুন ধরে।

**২. দশটি server-এর p99-এর গড় নেওয়া।** Percentile-এর গড় হয় না। সব মান (বা histogram) একসাথে করে তারপর হিসাব।

**৩. CPU ৯৫%-এ চালিয়ে "টাকা বাঁচানো"।** সূত্র দেখুন: ওখানে বিশগুণ ধীর।

## পাঁচ লাইনে সারাংশ

1. Latency একজনের সময়, throughput সেকেন্ডে কতজন।
2. গড় নয়, p95 আর p99।
3. অনেক ডাক মানে ১% ধীরও প্রায় সবাইকে ধরে।
4. ব্যস্ততা ৭০% ছাড়ালে সময় লাফিয়ে বাড়ে।
5. ভেতরে কতজন = সেকেন্ডে আসে × থাকার সময়।

## নিজেকে যাচাই করুন

**১. Throughput না বদলে latency কমাতে?**

::: details উত্তর
কাছের server, cache, কম যাতায়াত, দ্রুত query। শুধু server বাড়ালে ফাঁকা সময়ের latency কমে না।
:::

**২. p99 দেখে লাভ কার?**

::: details উত্তর
সবচেয়ে বেশি কেনেন যাঁরা, তাঁদের ডেটাও বেশি, তাই প্রায়ই তাঁরাই p99-এ।
:::

**৩. Load test কতক্ষণ চালাবেন?**

::: details উত্তর
অন্তত কয়েক মিনিট। প্রথম কয়েক সেকেন্ডে cache খালি, connection নতুন, তাই ছবি ভুল।
:::

## হাতে-কলমে

একটি API সেকেন্ডে ৫০০ request পায়, প্রতিটি ৮০ ms নেয়। (ক) যেকোনো মুহূর্তে কতগুলো ভেতরে? (খ) প্রতি server একসাথে ১৬টি সামলালে, ৭০%-এর বেশি না ভরিয়ে কয়টি server?

::: details সমাধান
```python
import math

inside = in_flight(500, 80)
print("inside:", inside, "| servers:", math.ceil(inside / (16 * 0.7)))
```

```text [আউটপুট]
inside: 40.0 | servers: 4
```

৪০টি ভেতরে, ৪টি server। আর N+1 ধরলে ৫।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Latency আর throughput: রাস্তা দিয়ে বলুন।
- গড় কেন বিশ্বাস করবেন না?
- ৯০% ব্যস্ত server কতগুণ ধীর, আর কেন?
