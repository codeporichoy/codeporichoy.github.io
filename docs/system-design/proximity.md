# ৬৮. কাছের দোকান: Yelp, Google Maps

> **এই অধ্যায় শেষে পারবেন:** "আমার ২ km-এর মধ্যে কী আছে" প্রশ্নের index বানাতে: grid, geohash ও quadtree, আর সীমানার ফাঁদ এড়াতে।
>
> **আগে জানা দরকার:** [Index](./indexing), [Sharding](./sharding)

## গল্প দিয়ে শুরু

মিতু নতুন শহরে, খিদে পেয়েছে। App-এ লিখলেন "কাছের চা"। দেশে দোকান ৫০ লাখ। Server কি ৫০ লাখটির দূরত্ব মাপবে?

ভোলা কাকা হলে কী করতেন? মহল্লার নাম জিজ্ঞেস করতেন, তারপর শুধু **সেই মহল্লা আর পাশেরগুলো** ভাবতেন।

## সহজ করে ভাবুন: ম্যাপের ছক

```mermaid
flowchart LR
  A[মিতু কোন ঘরে?] --> B[সেই ঘর + পাশের ৮টি]
  B --> C[কয়েকশো দোকান]
  C --> D[আসল দূরত্ব মাপা] --> E[সেরা ২০টি]
```

সাধারণ index এক দিকে সাজায়। `latitude`-এ index দিলে পুরো দেশের একটি আড়াআড়ি ফালি পাওয়া যায়, মিতুর চারপাশ নয়। দরকার এমন কিছু যা **দুই দিক একসাথে** ধরে।

**মাপ:** ৫০ লাখ দোকান, খোঁজা ৫,০০০/s, দোকান বদলায় দিনে কয়েক হাজার। মানে পড়া অনেক, লেখা প্রায় নেই। পুরো index ~৫০ লাখ × ১০০ byte = ০.৫ GB, **এক যন্ত্রের RAM-এই** ধরে।

## কোডে দেখি

### ১. ছক (grid)

```python
import math, random
from collections import defaultdict

def km(a, b):
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))

class Grid:
    def __init__(self, size=0.02):
        self.size, self.cells = size, defaultdict(list)
    def _cell(self, place):
        return int(place[0] // self.size), int(place[1] // self.size)
    def add(self, name, place):
        self.cells[self._cell(place)].append((name, place))
    def near(self, me, radius_km):
        row, col = self._cell(me)
        high = math.ceil(radius_km / (self.size * 111))
        wide = math.ceil(radius_km / (self.size * 111 * math.cos(math.radians(me[0]))))
        looked, found = 0, []
        for r in range(row - high, row + high + 1):
            for c in range(col - wide, col + wide + 1):
                for name, place in self.cells.get((r, c), ()):
                    looked += 1
                    if (d := km(me, place)) <= radius_km:
                        found.append((round(d, 2), name))
        return sorted(found), looked

rng = random.Random(7)
shops = {f"shop{n}": (rng.uniform(22, 26), rng.uniform(88.5, 92)) for n in range(200_000)}
grid = Grid()
for name, place in shops.items():
    grid.add(name, place)

me = (23.81, 90.41)
found, looked = grid.near(me, 2)
everyone = sorted((round(km(me, p), 2), n) for n, p in shops.items() if km(me, p) <= 2)
print("found", len(found), "after looking at", looked, "of", f"{len(shops):,}")
print("same answer as checking everyone:", found == everyone)
print("nearest:", found[0])
```

```text [আউটপুট]
found 16 after looking at 56 of 200,000
same answer as checking everyone: True
nearest: (0.4, 'shop38099')
```

২ লাখের বদলে কয়েক ডজন দোকান দেখেই নিখুঁত উত্তর। `cos` কেন? উত্তরে গেলে longitude-এর দাগগুলো কাছাকাছি আসে, ঢাকায় ১° longitude ~১০২ km, latitude ~১১১ km।

ছক চলে। দুর্বলতা: **ঢাকার এক ঘরে ২০ হাজার দোকান, সুন্দরবনের ঘরে শূন্য।**

### ২. Geohash: ঘরের নাম একটি শব্দ

পৃথিবীকে বারবার অর্ধেক করুন: ডানে না বাঁয়ে, ওপরে না নিচে। উত্তরগুলো bit, ৫টি করে এক অক্ষর:

```python
BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz"

def geohash(lat, lon, length=6):
    box, bits = [[-90.0, 90.0], [-180.0, 180.0]], []
    for n in range(length * 5):
        axis = 1 if n % 2 == 0 else 0
        value = (lat, lon)[axis]
        middle = sum(box[axis]) / 2
        bits.append(value >= middle)
        box[axis][0 if value >= middle else 1] = middle
    return "".join(BASE32[int("".join("01"[b] for b in bits[i:i + 5]), 2)] for i in range(0, len(bits), 5))

print("me        ", geohash(23.81, 90.41))
print("next door ", geohash(23.811, 90.412))
print("Chattogram", geohash(22.35, 91.78))
```

```text [আউটপুট]
me         wh0r3q
next door  wh0r3q
Chattogram w5cr0s
```

**একই শুরু মানে কাছাকাছি।** তাই একটি সাধারণ সাজানো index দিয়েই চলে: `WHERE geohash LIKE 'wh0r%'`। ৫ অক্ষরে ঘর ~৪.৯ km চওড়া, ৬ অক্ষরে ~১.২ km। যেকোনো database-এ, Redis-এও (`GEOSEARCH` ভেতরে এমনই কিছু করে)।

### ৩. সীমানার ফাঁদ

উল্টোটি সত্য **নয়**। কাছাকাছি হলেও শুরু আলাদা হতে পারে:

```python
a, b = (23.8100, 89.9999), (23.8100, 90.0001)
print(geohash(*a), geohash(*b), f"{km(a, b) * 1000:.0f} meters apart")
```

```text [আউটপুট]
tupzry wh0p2n 20 meters apart
```

রাস্তার এপার আর ওপার, অথচ নামে মিল নেই, কারণ মাঝ দিয়ে একটি বড় দাগ গেছে। তাই সব সময় **নিজের ঘর + পাশের ৮টি**, তারপর আসল দূরত্ব মেপে ছাঁকা। শুধু নিজের ঘর দেখলে রাস্তার ওপারের দোকান কোনোদিন আসবে না।

### ৪. Quadtree: ভিড় যেখানে, ঘর সেখানে ছোট

```python
class Quad:
    def __init__(self, south, west, north, east, limit=100):
        self.box, self.limit, self.shops, self.kids = (south, west, north, east), limit, [], None

    def add(self, name, place):
        if self.kids:
            return self._kid(place).add(name, place)
        self.shops.append((name, place))
        if len(self.shops) > self.limit:
            s, w, n, e = self.box
            y, x = (s + n) / 2, (w + e) / 2
            self.kids = [Quad(s, w, y, x, self.limit), Quad(s, x, y, e, self.limit), Quad(y, w, n, x, self.limit), Quad(y, x, n, e, self.limit)]
            old, self.shops = self.shops, []
            for shop in old:
                self._kid(shop[1]).add(*shop)

    def _kid(self, place):
        s, w, n, e = self.box
        return self.kids[2 * (place[0] >= (s + n) / 2) + (place[1] >= (w + e) / 2)]

    def leaf(self, place):
        return self._kid(place).leaf(place) if self.kids else self

tree = Quad(20, 88, 27, 93)
for n in range(20_000):
    tree.add(f"city{n}", (rng.gauss(23.8, 0.05), rng.gauss(90.4, 0.05)))
for n in range(1_000):
    tree.add(f"village{n}", (rng.uniform(21, 26), rng.uniform(88.5, 92)))
for name, place in (("Dhaka", (23.8, 90.4)), ("a village", (25.5, 89.0))):
    leaf = tree.leaf(place)
    print(f"{name:10} cell is {(leaf.box[2] - leaf.box[0]) * 111:6.1f} km tall and holds {len(leaf.shops)} shops")
```

```text [আউটপুট]
Dhaka      cell is    0.8 km tall and holds 47 shops
a village  cell is  194.2 km tall and holds 31 shops
```

কোনো ঘরে ১০০-র বেশি হলে চার ভাগ। তাই শহরে ঘর ছোট, গ্রামে বড়, আর প্রতিটি খোঁজায় কাজ প্রায় সমান। দাম: এটি RAM-এর গাছ, আপনাকে বানাতে আর তাজা রাখতে হয়।

### ৫. আসল জীবনে

| উপায় | কখন |
| --- | --- |
| PostGIS (R-tree) | ইতিমধ্যে PostgreSQL, লাখ কয়েক জায়গা। **এখান থেকেই শুরু** |
| Redis `GEOADD` / `GEOSEARCH` | RAM-এ, দ্রুত, সাধারণ বৃত্তে খোঁজা |
| Elasticsearch / OpenSearch | "কাছের" + "চা" + "খোলা এখন" + "৪ তারা" একসাথে |
| S2 (Google), H3 (Uber) | নিজে বড় কিছু বানালে, ঘরগুলো প্রায় সমান |

## Interviewer-এর পরের প্রশ্ন

- **"৫০০ m-এ কিছু নেই?"** ব্যাসার্ধ দ্বিগুণ করে আবার, যতক্ষণ না ২০টি বা সীমা।
- **"Cache?"** মিতুর ঠিক জায়গা ধরে নয় (সবার আলাদা), **ঘরের নাম** ধরে: `wh0r3q → [দোকানের id]`। পাশের সবাই একই cache পান।
- **"Shard কী ধরে?"** ঘর ধরে ভাগ করলে ঢাকার shard পুড়বে। ০.৫ GB-তে ভাগেরই দরকার নেই, পুরো index-এর কয়েকটি **replica** রাখুন।
- **"নতুন দোকান কখন দেখা যাবে?"** রাতে বা কয়েক মিনিটে, বলে নিন। মালিক নিজেরটি সরাসরি database থেকে দেখেন।

## বলুন তো, কে বাদ পড়বে?

`near(me, 2)`-তে কেউ শুধু নিজের ঘর দেখলেন, পাশেরগুলো বাদ। ঘর ~২.২ km। মিতু দাঁড়িয়ে ঘরের একদম কোনায়। ২ km বৃত্তের কতটুকু দেখা হলো?

::: details উত্তর দেখুন
মোটামুটি **চার ভাগের এক ভাগ**। বৃত্তের বাকি তিন ভাগ পাশের তিন ঘরে। মাঝখানে দাঁড়ালেও চারপাশ একটু কাটা পড়ত। সবচেয়ে খারাপ হলো: ভুলটি test-এ ধরা পড়ে না, কারণ কিছু না কিছু ফল আসে।
:::

## সাধারণ ভুল

**১. `WHERE lat BETWEEN .. AND lon BETWEEN ..` আর দুটি আলাদা index।** Database একটি index নেয়, বাকিটা এক এক করে দেখে। Geohash বা PostGIS দিয়ে দুই দিক একসাথে।

**২. `sqrt(dx² + dy²)` ডিগ্রি ধরে।** ডিগ্রি km নয়, আর longitude-এর ডিগ্রি ছোট হতে থাকে। ঢাকায় ~৯% ভুল, লন্ডনে অনেক বেশি।

**৩. শেষে আসল দূরত্ব না মাপা।** ঘর চৌকো, বৃত্ত গোল। কোনার দোকান ৩ km দূরেও আসবে।

## পাঁচ লাইনে সারাংশ

1. ম্যাপকে ঘরে ভাগ, তারপর শুধু কাছের ঘর।
2. Geohash: একই শুরু মানে কাছে, উল্টোটি নয়।
3. নিজের ঘর + ৮ প্রতিবেশী + আসল দূরত্ব।
4. Quadtree ভিড়ে ছোট ঘর বানায়।
5. শুরু PostGIS দিয়ে।

## নিজেকে যাচাই করুন

**১. আকাশপথে ৫০০ m, কিন্তু মাঝে নদী?**

::: details উত্তর
প্রথমে এই index দিয়ে ছাঁকা, তারপর সেরা কয়েকটির জন্য রাস্তার দূরত্ব (routing service)। সেটি দামি, তাই শেষে, অল্প কয়টির।
:::

**২. ঘর কত বড় রাখবেন?**

::: details উত্তর
খোঁজার ব্যাসার্ধের কাছাকাছি। অনেক ছোট হলে শত শত ঘর দেখতে হয়, অনেক বড় হলে প্রতি ঘরে অনেক দোকান।
:::

**৩. মানুষ যদি নড়তে থাকে?**

::: details উত্তর
তখন লেখা হঠাৎ বিপুল, আর গল্প বদলে যায়: [অধ্যায় ৬৯](./ride-sharing)।
:::

## হাতে-কলমে

`nearest(grid, me, count)` লিখুন: ব্যাসার্ধ ১ km থেকে দ্বিগুণ করতে করতে অন্তত `count`টি পাওয়া পর্যন্ত।

::: details সমাধান
```python
def nearest(grid, me, count, limit_km=50):
    radius = 1
    while True:
        found, _ = grid.near(me, radius)
        if len(found) >= count or radius >= limit_km:
            return found[:count], radius
        radius *= 2

best, radius = nearest(grid, me, 5)
print("searched up to", radius, "km:", [d for d, _ in best])
```

```text [আউটপুট]
searched up to 1 km: [0.4, 0.57, 0.76, 0.77, 0.8]
```

বৃত্তের ভেতরে `count`টি পেলেই নিশ্চিন্ত: বাইরের কেউ তাদের চেয়ে কাছে হতে পারে না।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Geohash কীভাবে বানানো হয়, মুখে বলুন?
- সীমানার ফাঁদ কী?
- কখন grid, কখন quadtree?
