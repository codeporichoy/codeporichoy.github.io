# ৭. Availability: বন্ধ না হওয়ার হিসাব

> **এই অধ্যায় শেষে পারবেন:** "৯৯.৯%" মানে বছরে কতক্ষণ বন্ধ তা বলতে, পরপর আর পাশাপাশি অংশের availability হিসাব করতে, আর single point of failure খুঁজে সারাতে।
>
> **আগে জানা দরকার:** [Scaling](./scaling)

## গল্প দিয়ে শুরু

ঈদের আগের দিন দুপুর একটায় রিনার app বন্ধ হয়ে গেল, এক ঘণ্টার জন্য। বছরে মাত্র এক ঘণ্টা! রিনা হিসাব দেখালেন: ওই এক ঘণ্টাতেই মাসের অর্ধেক বিক্রি হওয়ার কথা ছিল।

Computer নষ্ট **হবেই**। Disk মরে, net কাটে, কেউ ভুল তারে পা দেয়। প্রশ্ন "নষ্ট হবে কি না" নয়, প্রশ্ন "নষ্ট হলে মানুষ টের পাবে কি না"।

## সহজ করে ভাবুন: বিদ্যুৎ আর জেনারেটর

আপনার বাসায় একটি লাইন, গেলে অন্ধকার। হাসপাতালে লাইন + জেনারেটর + ব্যাটারি। কোনোটিই নিখুঁত নয়, কিন্তু **তিনটি একসাথে** নষ্ট হওয়া খুব বিরল। Availability কেনা হয় এভাবেই: নিখুঁত জিনিস কিনে নয়, সাধারণ জিনিস একাধিক কিনে।

## কোডে দেখি

### ১. নয়ের হিসাব

```python
def downtime(availability):
    minutes = (1 - availability) * 365 * 24 * 60
    return f"{minutes / 60 / 24:.1f} days" if minutes > 1440 else f"{minutes / 60:.1f} hours" if minutes > 60 else f"{minutes:.1f} minutes"

for a in (0.99, 0.999, 0.9999, 0.99999):
    print(f"{a:.3%} -> {downtime(a)} a year")
```

```text [আউটপুট]
99.000% -> 3.7 days a year
99.900% -> 8.8 hours a year
99.990% -> 52.6 minutes a year
99.999% -> 5.3 minutes a year
```

প্রতিটি বাড়তি ৯-এ খরচ আর জটিলতা কয়েক গুণ। চায়ের দোকানে তিন নয় (৯৯.৯%) যথেষ্ট, হাসপাতাল আর ব্যাংকে নয়।

### ২. পরপর থাকলে কমে

```python
from math import prod

chain = {"load balancer": 0.9999, "app": 0.999, "database": 0.999, "payment": 0.995}
total = prod(chain.values())
print(f"whole chain: {total:.3%}, down {downtime(total)} a year")
```

```text [আউটপুট]
whole chain: 99.291%, down 2.6 days a year
```

প্রতিটি আলাদাভাবে ভালো, একসাথে সবচেয়ে দুর্বলটির চেয়েও খারাপ। **প্রতিটি নতুন বাধ্যতামূলক নির্ভরতা আপনার availability কমায়।** Payment-এ ভর করলে আপনি তাদের চেয়ে ভালো হতে পারবেন না, যদি না তারা বন্ধ থাকলেও অর্ডার নেওয়ার ব্যবস্থা রাখেন।

### ৩. পাশাপাশি থাকলে বাড়ে

```python
def parallel(availability, copies):
    return 1 - (1 - availability) ** copies

for copies in (1, 2, 3):
    print(f"{copies} copies of a 99% server: {parallel(0.99, copies):.4%}")
```

```text [আউটপুট]
1 copies of a 99% server: 99.0000%
2 copies of a 99% server: 99.9900%
3 copies of a 99% server: 99.9999%
```

দুটি সাধারণ server একটি দামি server-কে হারায়। তবে একটি **বড় শর্ত**: নষ্ট হওয়াগুলো স্বাধীন হতে হবে। দুটি server এক তারে, এক ঘরে, বা একই ভুল code-এ চললে একসাথেই পড়বে। তাই copy রাখা হয় আলাদা ভবনে (availability zone)।

### ৪. Single point of failure খোঁজা

যেটি একা পড়লে সব পড়ে, তার নাম **SPOF**। খুঁজতে একটি একটি করে সরিয়ে দেখুন:

```python
paths = [
    ["dns", "lb", "app1", "db"],
    ["dns", "lb", "app2", "db"],
]
nodes = {n for path in paths for n in path}
spof = sorted(n for n in nodes if not any(n not in path for path in paths))
print("single points of failure:", spof)
```

```text [আউটপুট]
single points of failure: ['db', 'dns', 'lb']
```

App দুটি, তাই নিরাপদ। বাকিগুলো নয়:

| SPOF | সারাই |
| --- | --- |
| Load balancer | দুটি, একটি ঠিকানা ভাগ করে; cloud-এ তৈরিই থাকে |
| Database | Replica + failover ([অধ্যায় ১৮](./replication)) |
| DNS | একাধিক name server, দুই provider |
| এক data center | একাধিক zone, দরকারে region ([অধ্যায় ৪৭](./multi-region)) |
| একজন মানুষ যিনি একা password জানেন | লিখে রাখা, দুজনকে শেখানো |

শেষেরটি হাসির নয়, বাস্তবে সবচেয়ে বেশি এটিই।

### ৫. Active-active আর active-passive

```mermaid
flowchart LR
  subgraph AA[Active-active]
    L1[LB] --> S1[Server ১: কাজ করছে]
    L1 --> S2[Server ২: কাজ করছে]
  end
  subgraph AP[Active-passive]
    L2[LB] --> P1[Primary: কাজ করছে]
    P1 -. copy .-> P2[Standby: তৈরি বসে আছে]
  end
```

- **Active-active:** দুটোই খাটে। একটি পড়লে অন্যটির ওপর **পুরো** ভার, তাই প্রতিটি ৫০%-এর নিচে ভরা রাখতে হয়।
- **Active-passive:** দ্বিতীয়টি বসে থাকে। সহজ, কিন্তু বদলাতে (failover) কিছু সময় যায়, আর নিয়মিত পরীক্ষা না করলে দরকারের দিনে দেখবেন সেটিও নষ্ট।

### ৬. কত দ্রুত সারে, সেটিও গুনুন

```python
def availability(days_between_failures, minutes_to_repair):
    up = days_between_failures * 24 * 60
    return up / (up + minutes_to_repair)

print(f"fails monthly, fixed in 2 hours  : {availability(30, 120):.3%}")
print(f"fails monthly, fixed in 2 minutes: {availability(30, 2):.3%}")
```

```text [আউটপুট]
fails monthly, fixed in 2 hours  : 99.723%
fails monthly, fixed in 2 minutes: 99.995%
```

কম নষ্ট হওয়া (MTBF) যতটা দামি, **দ্রুত সারানো (MTTR)** ততটাই। আর দ্বিতীয়টি সাধারণত সস্তা: ভালো alert, এক কমান্ডে rollback, স্বয়ংক্রিয় failover।

## SLI, SLO, SLA

- **SLI:** মাপা সংখ্যা। "গত মাসে ৯৯.৯৪% request সফল।"
- **SLO:** নিজের লক্ষ্য। "৯৯.৯%।"
- **SLA:** গ্রাহককে দেওয়া চুক্তি, না মানলে টাকা ফেরত। সব সময় SLO-র চেয়ে ঢিলা, যেমন ৯৯.৫%।

## বলুন তো, কোনটি ভালো?

(ক) একটি ৯৯.৯% server, না (খ) দুটি ৯৯% server পাশাপাশি?

```python
print(f"one good : {0.999:.2%}")
print(f"two plain: {parallel(0.99, 2):.2%}")
```

::: details উত্তর দেখুন
```text [আউটপুট]
one good : 99.90%
two plain: 99.99%
```

দুটি সাধারণ server এগিয়ে, যদি তাদের সামনে ৯৯.৯৯%-এর একটি load balancer থাকে। পুরো হিসাব: ০.৯৯৯৯ × ০.৯৯৯৯, এখনো এগিয়ে।
:::

## সাধারণ ভুল

**১. Backup আছে, কিন্তু কখনো ফিরিয়ে দেখা হয়নি।** না পরখ করা backup মানে backup নেই। মাসে একবার ফিরিয়ে দেখুন।

**২. দুটি server, দুটিই ৮০% ভরা।** একটি পড়লে অন্যটির ওপর ১৬০%। সেটিও পড়বে। এর নাম cascading failure।

**৩. ১০০% চাওয়া।** অসম্ভব, আর ব্যবহারকারীর নিজের net-ই ৯৯%-এর আশেপাশে। কত নয় দরকার, তা ব্যবসা ঠিক করুক।

## পাঁচ লাইনে সারাংশ

1. ৯৯.৯% মানে বছরে প্রায় ৯ ঘণ্টা বন্ধ।
2. পরপর অংশ গুণ হয়ে কমে, পাশাপাশি অংশে বাড়ে।
3. Copy আলাদা জায়গায় না থাকলে copy নয়।
4. একটি একটি করে সরিয়ে SPOF খুঁজুন।
5. দ্রুত সারানো কম নষ্ট হওয়ার মতোই দামি।

## নিজেকে যাচাই করুন

**১. Reliability আর availability এক?**

::: details উত্তর
না। চালু আছে কিন্তু ভুল উত্তর দিচ্ছে, সেটি available, reliable নয়।
:::

**২. Deploy-এর সময় বন্ধ কি downtime?**

::: details উত্তর
ব্যবহারকারীর চোখে হ্যাঁ। একটি একটি করে server বদলালে (rolling deploy) সেটি শূন্য।
:::

**৩. পাঁচ নয় (৯৯.৯৯৯%) কেন এত কঠিন?**

::: details উত্তর
বছরে ৫ মিনিট। মানুষ ঘুম থেকে উঠে laptop খুলতেই তার বেশি লাগে, তাই সবকিছু স্বয়ংক্রিয় হতে হয়।
:::

## হাতে-কলমে

একটি system: LB (৯৯.৯৯%), তিনটি app (প্রতিটি ৯৯%), database (৯৯.৯%)। মোট কত? Database-এ একটি replica দিলে?

::: details সমাধান
```python
apps = parallel(0.99, 3)
print(f"one database : {0.9999 * apps * 0.999:.4%}")
print(f"with replica : {0.9999 * apps * parallel(0.999, 2):.4%}")
```

```text [আউটপুট]
one database : 99.8899%
with replica : 99.9898%
```

একটি replica-তেই বছরে আট ঘণ্টার বেশি বাঁচল। App-এর চতুর্থ copy-তে প্রায় কিছুই বাঁচত না। **সবচেয়ে দুর্বল জায়গায় টাকা ঢালুন।**
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন নয় আর চার নয়: বছরে কতক্ষণ?
- পরপর আর পাশাপাশি: কোনটিতে availability বাড়ে?
- SLI, SLO, SLA আলাদা করুন।
