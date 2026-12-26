# ৬২. অনন্য id, কারও সঙ্গে কথা না বলে

> **এই অধ্যায় শেষে পারবেন:** Auto-increment, UUID আর Snowflake-এর মধ্যে বাছতে, আর একটি Snowflake generator লিখতে, ঘড়ি পিছিয়ে গেলেও।
>
> **আগে জানা দরকার:** [ঘড়ি ও ক্রম](./clocks), [Sharding](./sharding)

## গল্প দিয়ে শুরু

রিনার এখন তিনটি শাখা। প্রতিটি নিজের খাতায় অর্ডার লেখে: ১, ২, ৩...। মাস শেষে তিন খাতা এক করতে গিয়ে দেখা গেল "অর্ডার ১৭" তিনটি।

ভোলা কাকা বললেন, "প্রতিটি অর্ডারের আগে আমাকে ফোন করো, আমি নম্বর বলব।" ঠিক কাজ করল, যতদিন ফোন চলল।

## সহজ করে ভাবুন: গাড়ির নম্বরপ্লেট

"ঢাকা মেট্রো গ ১১-২৩৪৫"। ঢাকা আর চট্টগ্রামের অফিস কেউ কাউকে ফোন করে না, তবু নম্বর মেলে না, কারণ **নম্বরের ভেতরেই অফিসের নাম**। Snowflake হুবহু এই বুদ্ধি: সময় + কোন যন্ত্র + ক্রম।

| | আকার | অন্যের সঙ্গে কথা | সময়ে সাজানো | আন্দাজ করা যায় |
| --- | --- | --- | --- | --- |
| Auto-increment | ৮ byte | এক database-এ | হ্যাঁ | সহজেই |
| UUID v4 | ১৬ byte | না | না | না |
| UUID v7 | ১৬ byte | না | হ্যাঁ (ms) | কার্যত না |
| Snowflake | ৮ byte | শুধু যন্ত্রের নম্বর নিতে | হ্যাঁ (ms) | কিছুটা |

## কোডে দেখি

### ১. UUID: শুধু ভাগ্যের ওপর ভরসা?

UUID v4-তে ১২২টি এলোমেলো bit। দুটি মিলে যাওয়ার সম্ভাবনা কত?

```python
import math

def clash_chance(count, bits):
    return -math.expm1(-count * (count - 1) / 2 / 2 ** bits)

for name, bits in (("32 random bits", 32), ("64 random bits", 64), ("UUID v4", 122)):
    print(f"{name:15} one billion ids -> {clash_chance(10 ** 9, bits):.2g}")
```

```text [আউটপুট]
32 random bits  one billion ids -> 1
64 random bits  one billion ids -> 0.027
UUID v4         one billion ids -> 9.4e-20
```

৩২ bit-এ নিশ্চিত ধাক্কা, ৬৪ bit-এ তিন শতাংশের কাছাকাছি, UUID-তে কার্যত শূন্য।

### ২. এলোমেলো id-র লুকানো দাম

Database-এর index সাজানো থাকে। নতুন id যদি এলোমেলো জায়গায় পড়ে, প্রতিবার আলাদা পাতা (page) ছুঁতে হয়:

```python
import random
from bisect import insort

def pages_touched(make_id, rows=20_000, per_page=100, recent=500):
    rng, ids, touched = random.Random(2), [], 0
    for n in range(rows):
        insort(ids, make_id(n, rng))
    order = {value: place // per_page for place, value in enumerate(ids)}
    rng = random.Random(2)
    last = [order[make_id(n, rng)] for n in range(rows)][-recent:]
    return len(set(last)), rows // per_page

print("random ids      : last 500 writes touch %d of %d pages" % pages_touched(lambda n, rng: rng.getrandbits(122)))
print("time-ordered ids: last 500 writes touch %d of %d pages" % pages_touched(lambda n, rng: (n << 62) | rng.getrandbits(62)))
```

```text [আউটপুট]
random ids      : last 500 writes touch 181 of 200 pages
time-ordered ids: last 500 writes touch 5 of 200 pages
```

সাজানো id-তে শেষের কয়েকটি পাতা RAM-এ থাকলেই চলে। এলোমেলোতে প্রায় **সব** পাতা, তাই index RAM-এর চেয়ে বড় হলে লেখা হঠাৎ অনেক ধীর। এই জন্যই UUID **v7**: সামনে সময়, পেছনে এলোমেলো।

```python
import uuid

many = [uuid.uuid7() for _ in range(1000)]
print("in order:", many == sorted(many), "| version", many[0].version, "| all different:", len(set(many)) == 1000)
```

```text [আউটপুট]
in order: True | version 7 | all different: True
```

`uuid.uuid7()` Python 3.14-এ এসেছে। PostgreSQL 18-এও `uuidv7()` আছে।

### ৩. Snowflake: ৬৪ bit-এ সব

```mermaid
flowchart LR
  S["০ (১ bit)"] --- T["সময়, ms<br/>৪১ bit"] --- M["যন্ত্র<br/>১০ bit"] --- N["ক্রম<br/>১২ bit"]
```

```python
EPOCH = 1_767_225_600_000

class ClockWentBack(Exception):
    pass

class Snowflake:
    def __init__(self, machine, clock):
        if not 0 <= machine < 1024:
            raise ValueError("machine must fit in 10 bits")
        self.machine, self.clock = machine, clock
        self.last, self.sequence = -1, 0

    def new(self):
        now = self.clock()
        if now < self.last:
            raise ClockWentBack(f"{self.last - now} ms behind")
        if now == self.last:
            self.sequence = (self.sequence + 1) & 4095
            if self.sequence == 0:
                while now <= self.last:
                    now = self.clock()
        else:
            self.sequence = 0
        self.last = now
        return (now - EPOCH) << 22 | self.machine << 12 | self.sequence

def explain(id):
    return {"ms": id >> 22, "machine": id >> 12 & 1023, "sequence": id & 4095}

time_now = EPOCH + 5_000
dhaka, sylhet = Snowflake(1, lambda: time_now), Snowflake(2, lambda: time_now)
a, b, c = dhaka.new(), dhaka.new(), sylhet.new()
print(a, b, c)
print(explain(b), explain(c))
print("years until 41 bits run out:", 2 ** 41 // (1000 * 60 * 60 * 24 * 365))
print("ids per ms, whole fleet    :", f"{1024 * 4096:,}")
```

```text [আউটপুট]
20971524096 20971524097 20971528192
{'ms': 5000, 'machine': 1, 'sequence': 1} {'ms': 5000, 'machine': 2, 'sequence': 0}
years until 41 bits run out: 69
ids per ms, whole fleet    : 4,194,304
```

একই millisecond-এ, দুই শহরে, কেউ কাউকে না জিজ্ঞেস করে তিনটি আলাদা id। `EPOCH` নিজের শুরুর দিন (এখানে ২০২৬-এর ১ জানুয়ারি), ১৯৭০ থেকে গুনলে অর্ধেকের বেশি বছর আগেই খরচ হয়ে যেত।

### ৪. ঘড়ি পিছিয়ে গেলে

[Server-এর ঘড়ি মাঝে মাঝে পেছায়](./clocks)। তখন পুরোনো millisecond আবার আসবে, আর id দুবার:

```python
ticks = iter([EPOCH + 100, EPOCH + 101, EPOCH + 99, EPOCH + 102])
g = Snowflake(7, lambda: next(ticks))
for _ in range(4):
    try:
        print(explain(g.new()))
    except ClockWentBack as error:
        print("refused:", error)
```

```text [আউটপুট]
{'ms': 100, 'machine': 7, 'sequence': 0}
{'ms': 101, 'machine': 7, 'sequence': 0}
refused: 2 ms behind
{'ms': 102, 'machine': 7, 'sequence': 0}
```

ভুল id দেওয়ার চেয়ে **না দেওয়া ভালো**। কয়েক ms হলে অপেক্ষা, বেশি হলে এই যন্ত্রকে সরিয়ে alarm।

### ৫. যন্ত্রের নম্বর কে দেয়?

পুরো বুদ্ধিটি দাঁড়িয়ে আছে "দুজনের এক নম্বর নয়" কথাটির ওপর। Container আসে যায়, তাই হাতে লেখা নম্বর টেকে না। চালুর সময় একবার [etcd বা ZooKeeper](./consensus) থেকে একটি নম্বর **ইজারা** নিন, আর ইজারা হারালে id দেওয়া বন্ধ। সারাদিনে একবার কথা, প্রতি id-তে নয়।

## কখন কোনটি

- **এক database, ছোট app:** `BIGINT GENERATED ALWAYS AS IDENTITY`। বেশি ভাববেন না।
- **বাইরে দেখানো id, অনেক server:** UUID v7। যন্ত্রের নম্বর সামলাতে হয় না।
- **বিপুল লেখা, ৮ byte দরকার:** Snowflake।
- **গোপন কিছু (password reset):** এগুলোর **কোনোটিই নয়**। `secrets.token_urlsafe(32)`।

UUID v7 আর Snowflake বানানোর সময়টি ফাঁস করে। "এই account কবে খোলা" গোপন হলে বাইরে v4 দেখান।

## বলুন তো, কোনটি আগে?

Snowflake id দুটি: ঢাকার server-এ A, সিলেটের server-এ B, আর A < B। A কি সত্যিই আগে ঘটেছে?

::: details উত্তর দেখুন
**নিশ্চিত নয়।** সময়ের অংশটি প্রতিটি server-এর নিজের ঘড়ি, তাদের মধ্যে কয়েক ms তফাত থাকে। এক server-এর ভেতরে ক্রম ঠিক, সব মিলিয়ে **মোটামুটি** ঠিক। Feed সাজাতে যথেষ্ট, টাকার ক্রম ঠিক করতে নয়।
:::

## সাধারণ ভুল

**১. Snowflake id JavaScript-এ সংখ্যা হিসেবে পাঠানো।** JavaScript ২⁵³-এর বড় পূর্ণ সংখ্যা ঠিক রাখতে পারে না, শেষের অঙ্ক বদলে যায়। JSON-এ **string** পাঠান।

**২. `/orders/1042` বাইরে দেখানো, আর অনুমতি না দেখা।** কেউ ১০৪৩ লিখবেন। আসল ওষুধ মালিক মেলানো ([অধ্যায় ৪৫](./auth)), আন্দাজ কঠিন id শুধু বাড়তি দেয়াল।

**৩. UUID `TEXT` হিসেবে রাখা।** ১৬ byte-এর জায়গায় ৩৬, প্রতিটি index-এ। `UUID` ধরন ব্যবহার করুন।

## পাঁচ লাইনে সারাংশ

1. নামের ভেতরে "কোথায় বানানো" থাকলে জিজ্ঞেস করতে হয় না।
2. UUID v7: সহজ, সাজানো, ১৬ byte।
3. Snowflake: ৪১ + ১০ + ১২ bit, ৮ byte।
4. ঘড়ি পেছালে id দেবেন না।
5. গোপন token আর id এক জিনিস নয়।

## নিজেকে যাচাই করুন

**১. দুই database-এ একটি জোড়, একটি বিজোড় id দিলে?**

::: details উত্তর
চলে, দুটির জন্য। তৃতীয়টি যোগ করতে গেলে পুরো নিয়ম বদলাতে হয়।
:::

**২. প্রতি যন্ত্রে ১ ms-এ ৪০৯৬-এর বেশি লাগলে?**

::: details উত্তর
Code পরের ms-এর জন্য অপেক্ষা করে। সেকেন্ডে ৪০ লাখ, এক যন্ত্রে সাধারণত লাগে না।
:::

**৩. ভোলা কাকার উপায়টি (কেন্দ্রীয় counter) একদম বাতিল?**

::: details উত্তর
না, বান্ডিল করে নিলে চমৎকার, [Short URL](./url-shortener)-এ তা-ই করেছি।
:::

## হাতে-কলমে

Snowflake id থেকে তৈরির তারিখ বের করুন, আর "আজ যা যা তৈরি" খুঁজতে id-র সীমা বানান (আলাদা `created_at` কলাম ছাড়া)।

::: details সমাধান
```python
from datetime import datetime, timedelta, timezone

def created(id):
    return datetime.fromtimestamp(((id >> 22) + EPOCH) / 1000, timezone.utc)

def lowest_id(moment):
    return (int(moment.timestamp() * 1000) - EPOCH) << 22

day = datetime(2026, 1, 1, tzinfo=timezone.utc)
print(created(a).isoformat())
print(lowest_id(day) <= a < lowest_id(day + timedelta(days=1)))
```

```text [আউটপুট]
2026-01-01T00:00:05+00:00
True
```

`WHERE id >= ? AND id < ?` দিয়ে primary key-র index-ই সময় ধরে খুঁজতে পারল।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Snowflake-এর তিন অংশ আর bit?
- UUID v4 কেন লেখা ধীর করে?
- ঘড়ি পেছালে কী করবেন?
