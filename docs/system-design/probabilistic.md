# ৩৩. Bloom Filter আর বন্ধুরা: প্রায় ঠিক, অনেক সস্তা

> **এই অধ্যায় শেষে পারবেন:** Bloom filter, HyperLogLog আর count-min sketch-এর কোনটি কোন প্রশ্নের উত্তর দেয় বলতে, আর প্রথমটি নিজে লিখতে।
>
> **আগে জানা দরকার:** [Cache-এর বিপদ](./cache-problems)

## গল্প দিয়ে শুরু

রিনা জানতে চান, আজ কতজন **আলাদা** মানুষ এসেছেন। ঠিক উত্তর পেতে প্রত্যেকের নাম লিখে মেলাতে হবে, এক কোটি নাম। মামা দরজায় দাঁড়িয়ে একটি চালাক উপায় বের করলেন, এক চিরকুটেই, আর বললেন "প্রায় ৯৯ লাখ"।

রিনার কি ঠিক সংখ্যাটাই লাগবে? না। **"প্রায় ঠিক" মেনে নিলে হাজার গুণ কম জায়গায় কাজ হয়।** বড় system-এ এই বিনিময়টি সব জায়গায়।

## সহজ করে ভাবুন: তিন প্রশ্ন, তিন হাতিয়ার

| প্রশ্ন | হাতিয়ার | ভুলটা কোন দিকে |
| --- | --- | --- |
| "এটি কি আগে দেখেছি?" | **Bloom filter** | কখনো "আছে" বলে যদিও নেই। "নেই" বললে সত্যিই নেই |
| "আলাদা কয়টি?" | **HyperLogLog** | এক-দুই শতাংশ এদিক-ওদিক |
| "এটি কতবার এসেছে?" | **Count-min sketch** | কখনো একটু বেশি বলে, কম কখনো নয় |

## কোডে দেখি

### ১. Bloom filter

একসারি বাতি, সব নেভানো। একটি শব্দ এলে কয়েকটি hash বলে দেয় কোন কোন বাতি জ্বলবে। খোঁজার সময়: সবগুলো জ্বলছে? **হয়তো** আছে। একটিও নেভানো? **নিশ্চিত** নেই।

```python
import hashlib

def hashes(text, count, size):
    digest = hashlib.sha256(text.encode()).digest()
    a, b = int.from_bytes(digest[:8]), int.from_bytes(digest[8:16])
    return [(a + i * b) % size for i in range(count)]

class Bloom:
    def __init__(self, bits, count):
        self.bits, self.count, self.data = bits, count, bytearray(bits // 8 + 1)
    def add(self, text):
        for h in hashes(text, self.count, self.bits):
            self.data[h // 8] |= 1 << h % 8
    def maybe(self, text):
        return all(self.data[h // 8] >> h % 8 & 1 for h in hashes(text, self.count, self.bits))

bloom = Bloom(bits=100_000, count=7)
for n in range(10_000):
    bloom.add(f"user{n}")

missed = sum(not bloom.maybe(f"user{n}") for n in range(10_000))
wrong = sum(bloom.maybe(f"ghost{n}") for n in range(10_000))
print(f"{len(bloom.data):,} bytes for 10,000 names")
print("forgot", missed, "real ones, wrongly said maybe to", wrong, "of 10,000 ghosts")
```

```text [আউটপুট]
12,501 bytes for 10,000 names
forgot 0 real ones, wrongly said maybe to 65 of 10,000 ghosts
```

নামপ্রতি মাত্র ১০ bit-এ ভুল এক শতাংশের কাছাকাছি, আর আসল কাউকে কখনো ভোলেনি।

কোথায় লাগে: LSM database-এ "এই ফাইলে নেই, খুলো না" ([অধ্যায় ১৬](./indexing)), ভুয়া id ঠেকানো ([অধ্যায় ২৫](./cache-problems)), crawler-এর "এই URL দেখেছি" ([অধ্যায় ৭১](./web-crawler)), username নেওয়া কি না তার প্রথম পরীক্ষা।

### ২. কত bit লাগবে

```python
import math

def plan(items, error):
    bits = math.ceil(-items * math.log(error) / math.log(2) ** 2)
    return bits, round(bits / items * math.log(2))

for error in (0.1, 0.01, 0.001):
    bits, count = plan(100_000_000, error)
    print(f"100 million items, {error:.1%} error: {bits / 8 / 1e6:.0f} MB, {count} hashes")
```

```text [আউটপুট]
100 million items, 10.0% error: 60 MB, 3 hashes
100 million items, 1.0% error: 120 MB, 7 hashes
100 million items, 0.1% error: 180 MB, 10 hashes
```

ভুল দশগুণ কমাতে প্রতি জিনিসে মাত্র ৫ bit বেশি। মুছতে পারে না, কারণ একটি বাতি নেভালে অন্যেরটিও নিভতে পারে।

### ৩. HyperLogLog: কয়েন দিয়ে গোনা

কেউ বললেন, "আমি কয়েন ছুড়ে পরপর ১০টি হেড পেয়েছি।" আন্দাজ করা যায় তিনি অনেকবার ছুড়েছেন, হাজারখানেক। Hash-এর শুরুতে পরপর কয়টি শূন্য, সেই সর্বোচ্চ সংখ্যাটি ঠিক একই কথা বলে:

```python
class HyperLogLog:
    def __init__(self, p=12):
        self.p, self.m = p, 1 << p
        self.registers = bytearray(self.m)
    def add(self, text):
        h = int.from_bytes(hashlib.sha256(text.encode()).digest()[:8])
        bucket, rest = h >> (64 - self.p), h & ((1 << (64 - self.p)) - 1)
        zeros = (64 - self.p) - rest.bit_length() + 1
        self.registers[bucket] = max(self.registers[bucket], zeros)
    def count(self):
        alpha = 0.7213 / (1 + 1.079 / self.m)
        estimate = alpha * self.m ** 2 / sum(2.0 ** -r for r in self.registers)
        empty = self.registers.count(0)
        if estimate <= 2.5 * self.m and empty:
            estimate = self.m * math.log(self.m / empty)
        return round(estimate)

visitors = HyperLogLog()
for n in range(300_000):
    visitors.add(f"user{n % 100_000}")
guess = visitors.count()
print(f"{len(visitors.registers):,} bytes, guess {guess:,}, off by {abs(guess - 100_000) / 100_000:.1%}")
```

```text [আউটপুট]
4,096 bytes, guess 100,252, off by 0.3%
```

তিন লাখ বার এসেছে, আলাদা এক লাখ, আর বলে দিল মাত্র ৪ KB জায়গায়। একশো কোটি হলেও **একই ৪ KB**। Redis-এ `PFADD` আর `PFCOUNT`।

আরেকটি চমৎকার গুণ: দুই দিনের দুটি HLL মেলানো যায় (ঘরে ঘরে সর্বোচ্চ), তাই "এই সপ্তাহে আলাদা কতজন" আবার গুনতে হয় না।

### ৪. Count-min: কে সবচেয়ে বেশি

```python
import random
from collections import Counter

class CountMin:
    def __init__(self, width=2000, depth=5):
        self.width, self.depth = width, depth
        self.rows = [[0] * width for _ in range(depth)]
    def add(self, text):
        for row, h in zip(self.rows, hashes(text, self.depth, self.width)):
            row[h] += 1
    def estimate(self, text):
        return min(row[h] for row, h in zip(self.rows, hashes(text, self.depth, self.width)))

rng = random.Random(8)
words = rng.choices([f"tag{n}" for n in range(20_000)], [1 / (n + 1) for n in range(20_000)], k=60_000)
sketch, exact = CountMin(), Counter(words)
for w in words:
    sketch.add(w)
for tag in ("tag0", "tag1", "tag500"):
    print(f"{tag:6} real {exact[tag]:5}  sketch {sketch.estimate(tag):5}")
```

```text [আউটপুট]
tag0   real  5775  sketch  5778
tag1   real  2940  sketch  2942
tag500 real    10  sketch    20
```

বড়দের প্রায় নিখুঁত, ছোটদের বেশ বাড়িয়ে। "এখন কী trending", "কোন key গরম", "কে আক্রমণ করছে" প্রশ্নে বড়দেরই তো চাই।

## কখন নয়

টাকা, stock, ভোট, বিল: **কখনো নয়**। Bloom filter-এর "হয়তো আছে"-র পরে সব সময় আসল জায়গায় একবার দেখে নিতে হয়। এরা দরজার পাহারাদার, বিচারক নয়।

## বলুন তো, কোন হাতিয়ার?

(ক) Password-টি ফাঁস হওয়া ১০০ কোটি password-এর মধ্যে আছে কি না, ফোনের ভেতরেই। (খ) ভিডিওটি আলাদা কতজন দেখেছেন। (গ) গত মিনিটে সবচেয়ে বেশি কোন IP। (ঘ) ব্যাংকে মোট কয়টি অ্যাকাউন্ট।

::: details উত্তর দেখুন
ক: **Bloom filter**, "হয়তো" হলে server-এ জিজ্ঞেস। খ: **HyperLogLog**। গ: **count-min**। ঘ: কোনোটিই নয়, সাধারণ `COUNT`।
:::

## সাধারণ ভুল

**১. Bloom filter ভরে গেলেও ব্যবহার চালিয়ে যাওয়া।** যত জিনিসের জন্য বানানো তার বেশি ঢোকালে ভুল দ্রুত বাড়ে, শেষে সবকিছুতে "হয়তো"। বড় করে নতুন বানান।

**২. "হয়তো"-কে "হ্যাঁ" ধরে কাজ করা।** ১% মানুষকে বলবেন username নেওয়া, যদিও নেয়নি। ছোট ক্ষতি হলে চলে, নাহলে যাচাই।

**৩. HLL থেকে "রিনা এসেছিল?" জানতে চাওয়া।** সে শুধু সংখ্যা জানে, কে জানে না।

## পাঁচ লাইনে সারাংশ

1. একটু ভুল মানলে হাজার গুণ কম জায়গা।
2. Bloom: "নেই" নিশ্চিত, "আছে" হয়তো।
3. HyperLogLog: আলাদা কয়টি, কয়েক KB-তে।
4. Count-min: কতবার, একটু বেশি বলে।
5. টাকা আর বিচারে কখনো নয়।

## নিজেকে যাচাই করুন

**১. Python-এর `set` নয় কেন?**

::: details উত্তর
১০ কোটি নামে কয়েক GB। Bloom-এ ১২০ MB, কম্পিউটারের কাছে পাঠানোও যায়।
:::

**২. মোছা যায় এমন Bloom আছে?**

::: details উত্তর
Counting Bloom (বাতির বদলে গোনা) বা cuckoo filter।
:::

**৩. দুটি Bloom মেলানো যায়?**

::: details উত্তর
যায়, OR করে, যদি আকার আর hash একই হয়।
:::

## হাতে-কলমে

সোমবার আর মঙ্গলবারের দুটি HLL মিলিয়ে "দুদিনে আলাদা কতজন" বের করুন। সোমবার user 0–59,999, মঙ্গলবার 40,000–99,999।

::: details সমাধান
```python
monday, tuesday, both = HyperLogLog(), HyperLogLog(), HyperLogLog()
for n in range(60_000):
    monday.add(f"user{n}")
    tuesday.add(f"user{n + 40_000}")
both.registers = bytearray(map(max, monday.registers, tuesday.registers))
print("monday", round(monday.count(), -3), "tuesday", round(tuesday.count(), -3), "both", round(both.count(), -3))
```

```text [আউটপুট]
monday 60000 tuesday 59000 both 100000
```

দুদিনের যোগফল নয়, কারণ ২০ হাজার জন দুদিনই এসেছেন, আর HLL তা ঠিকই ধরেছে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Bloom filter কোন উত্তরে নিশ্চিত, কোনটিতে নয়?
- কয়েনের গল্পে HyperLogLog বোঝান।
- তিনটির একটিও কোথায় ব্যবহার করবেন না?
