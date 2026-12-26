# ৪. খামের পেছনে হিসাব

> **এই অধ্যায় শেষে পারবেন:** মানুষের সংখ্যা থেকে সেকেন্ডে request, storage, bandwidth আর server সংখ্যা এক মিনিটে আন্দাজ করতে।
>
> **আগে জানা দরকার:** [Requirement](./requirements)

## গল্প দিয়ে শুরু

করিম শুনল app-এ দিনে দশ লাখ মানুষ আসবেন। ভয়ে সে ২০টি server, Kafka আর তিন রকম database এঁকে ফেলল। রিনার মামা, পুরোনো হিসাবরক্ষক, একটি খামের পেছনে তিন লাইন লিখলেন: "সেকেন্ডে হাজারখানেক। দুটো server-এই হয়।"

ঠিক সংখ্যা লাগে না। লাগে **কত ঘর**: দশ, হাজার, না কোটি।

## সহজ করে ভাবুন: বিয়েবাড়ির রান্না

পাঁচশো মেহমানের জন্য বাবুর্চি ক্যালকুলেটর খোলেন না: "জনপ্রতি এক পোয়া চাল, ১২৫ কেজি, একটু বেশি ধরো।" তিনি জানেন তিনটি জিনিস: জনপ্রতি কত, কতজন, আর বাড়তি কত। আপনারও এই তিনটিই লাগবে।

**মুখস্থ রাখার চারটি সংখ্যা:**

| জিনিস | মান |
| --- | --- |
| এক দিন | ৮৬,৪০০ সেকেন্ড, ধরুন ১ লাখ (10⁵) |
| ১০ লাখ request দিনে | গড়ে সেকেন্ডে প্রায় ১২ |
| ব্যস্ত সময় | গড়ের ২ থেকে ১০ গুণ |
| KB, MB, GB, TB | প্রতি ধাপে ১০০০ গুণ |

## কোডে দেখি

### ১. QPS: সেকেন্ডে কত

```python
DAY = 86_400

def qps(users, per_user, peak=5):
    average = users * per_user / DAY
    return round(average), round(average * peak)

print("1 million users, 20 requests each:", qps(1_000_000, 20))
print("100 million users, 10 each       :", qps(100_000_000, 10))
```

```text [আউটপুট]
1 million users, 20 requests each: (231, 1157)
100 million users, 10 each       : (11574, 57870)
```

প্রথম সংখ্যা গড়, দ্বিতীয়টি ব্যস্ত সময়। **Design করবেন ব্যস্ত সময়ের জন্য।** বিরিয়ানির দোকান দুপুর একটার ভিড়ে মাপা হয়, বিকেল চারটায় নয়।

### ২. পড়া আর লেখা আলাদা করুন

```python
users, reads, writes = 50_000_000, 40, 0.5
print("reads :", qps(users, reads))
print("writes:", qps(users, writes))
print("ratio :", int(reads / writes), "to 1")
```

```text [আউটপুট]
reads : (23148, 115741)
writes: (289, 1447)
ratio : 80 to 1
```

৮০:১ মানে cache আর replica দিয়ে প্রায় সব সামলানো যাবে, আর লেখার চাপ একটি ভালো database-এর নাগালের মধ্যে।

### ৩. Storage: পাঁচ বছরে কত

```python
def human(n):
    for unit in ("B", "KB", "MB", "GB", "TB", "PB"):
        if n < 1000:
            return f"{n:.1f} {unit}"
        n /= 1000
    return f"{n:.1f} EB"

posts_per_day = 50_000_000 * 0.5
text = posts_per_day * 300
photos = posts_per_day * 0.2 * 500_000
print("text  :", human(text), "a day,", human(text * 365 * 5), "in 5 years")
print("photos:", human(photos), "a day,", human(photos * 365 * 5), "in 5 years")
print("photos, 3 copies:", human(photos * 365 * 5 * 3))
```

```text [আউটপুট]
text  : 7.5 GB a day, 13.7 TB in 5 years
photos: 2.5 TB a day, 4.6 PB in 5 years
photos, 3 copies: 13.7 PB
```

লেখা দশ-পনেরো TB, ছবি কয়েক PB। **এই এক তফাতেই সিদ্ধান্ত হয়ে গেল:** ছবি কখনো database-এ নয়, object storage-এ ([অধ্যায় ২১](./blob-search))।

### ৪. Bandwidth আর memory

```python
photo_views = 50_000_000 * 30
per_second = photo_views * 200_000 / DAY
print("photo traffic:", human(per_second), "per second =", round(per_second * 8 / 1e9), "Gbit/s")

hot = 0.2 * 50_000_000 * 40 * 300
print("cache for the hot 20% of a day's reads:", human(hot))
```

```text [আউটপুট]
photo traffic: 3.5 GB per second = 28 Gbit/s
cache for the hot 20% of a day's reads: 120.0 GB
```

সেকেন্ডে কয়েক দশ Gbit নিজের server থেকে দেওয়া বোকামি, তাই CDN। আর cache-এর জন্য কয়েকটি বড় memory-র machine-ই যথেষ্ট।

"গরম ২০%" আসে **৮০/২০ নিয়ম** থেকে: সাধারণত ২০% জিনিসই ৮০% পড়া টানে।

### ৫. কয়টি server

```python
import math

def servers(peak_qps, per_server, headroom=0.6):
    return math.ceil(peak_qps / (per_server * headroom)) + 1

print(servers(1157, 500), "servers for 1 million users")
print(servers(115_741, 2000), "servers for 50 million users")
```

```text [আউটপুট]
5 servers for 1 million users
98 servers for 50 million users
```

`headroom=0.6` মানে server-কে ৬০%-এর বেশি ভরাচ্ছি না, আর শেষে একজন বাড়তি (N+1)। কেন পুরোটা ভরাতে নেই, তা [পরের অধ্যায়ে](./latency-throughput)।

`per_server` সংখ্যাটি আসে **মেপে**। সাধারণ API-তে কয়েকশো থেকে কয়েক হাজার, code আর database-এর ওপর নির্ভর করে।

## যে সংখ্যাগুলো আন্দাজ দেয়

| কাজ | সময় (মোটামুটি) |
| --- | --- |
| Memory থেকে পড়া | ১০০ ns |
| SSD থেকে এলোমেলো পড়া | ১০০ µs |
| একই data center-এ যাওয়া-আসা | ০.৫ ms |
| SSD থেকে ১ MB পরপর পড়া | ১ ms-এর কম |
| পুরোনো ঘোরানো disk-এ খোঁজা | ১০ ms |
| ঢাকা ↔ ইউরোপ | ১৫০ ms |

Memory আর SSD-র তফাত **হাজার গুণ**, তাই cache। কাছে আর দূরের তফাত **শত গুণ**, তাই CDN।

## বলুন তো, কত GB?

দিনে ২ কোটি মেসেজ, প্রতিটি ১০০ byte। এক বছরে, তিন copy-তে?

```python
print(human(20_000_000 * 100), "a day")
print(human(20_000_000 * 100 * 365 * 3), "a year with 3 copies")
```

::: details উত্তর দেখুন
```text [আউটপুট]
2.0 GB a day
2.2 TB a year with 3 copies
```

দিনে ২ GB, বছরে তিন copy-তে প্রায় ২.২ TB। ভয় পাওয়ার মতো শোনালেও একটি disk-এই ধরে। Index ধরলে দ্বিগুণ রাখুন।
:::

## সাধারণ ভুল

**১. গড় ধরে server কেনা।** গড়ে ২৩০, দুপুরে ১১৫৭। গড়ের হিসাবে দুপুরেই বন্ধ।

**২. দশমিকের পেছনে সময় নষ্ট।** ৮৬,৪০০ নয়, ১ লাখ ধরুন। উদ্দেশ্য **ঘর** ঠিক করা, পয়সা মেলানো নয়।

**৩. Bit আর byte গুলিয়ে ফেলা।** Network মাপা হয় bit-এ (Gbps), ফাইল byte-এ। মাঝে ৮ গুণ।

## পাঁচ লাইনে সারাংশ

1. QPS = মানুষ × জনপ্রতি ÷ ১ লাখ।
2. Design করুন ব্যস্ত সময়ের জন্য, গড়ের ২–১০ গুণ।
3. পড়া আর লেখা আলাদা গুনুন।
4. Storage = দিনে × আকার × দিন × copy।
5. হিসাবের কাজ সিদ্ধান্ত নেওয়া, সংখ্যা দেখানো নয়।

## নিজেকে যাচাই করুন

**১. হিসাব শেষে কী বলা উচিত?**

::: details উত্তর
একটি সিদ্ধান্ত। "লেখা সেকেন্ডে ৩০০, তাই এক primary-ই যথেষ্ট, এখন shard নয়।"
:::

**২. ৮০/২০ না জানলে cache কত বড় করতাম?**

::: details উত্তর
সবটুকুর সমান, পাঁচ গুণ খরচে। গরম অংশটুকু রাখলেই বেশির ভাগ লাভ।
:::

**৩. Interview-তে ভুল গুণ করলে?**

::: details উত্তর
ক্ষতি নেই, যদি ধাপগুলো মুখে বলেন। তাঁরা চিন্তার পথ দেখেন।
:::

## হাতে-কলমে

একটি ছবি-share app: দিনে ১ কোটি মানুষ, প্রতি ১০ জনে ১ জন দিনে একটি ছবি (২ MB) তোলেন, প্রত্যেকে ৫০টি ছবি দেখেন। Upload QPS, দেখার QPS আর এক বছরের storage কত?

::: details সমাধান
```python
people = 10_000_000
print("uploads:", qps(people, 0.1))
print("views  :", qps(people, 50))
print("storage:", human(people * 0.1 * 2_000_000 * 365), "a year")
```

```text [আউটপুট]
uploads: (12, 58)
views  : (5787, 28935)
storage: 730.0 TB a year
```

দেখা আর তোলার অনুপাত ৫০০:১, আর বছরে শত শত TB। সিদ্ধান্ত: object storage + CDN, আর ছোট আকারের ছবি আগে থেকেই বানিয়ে রাখা।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দিনে ১০ লাখ request মানে সেকেন্ডে গড়ে কত?
- Storage-এর চারটি গুণক কী?
- Memory আর SSD-র গতির তফাত কত গুণ, আর তা থেকে কী আসে?
