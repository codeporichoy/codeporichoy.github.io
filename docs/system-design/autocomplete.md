# ৭২. Autocomplete: প্রতি অক্ষরে উত্তর

> **এই অধ্যায় শেষে পারবেন:** লিখতে লিখতে পরামর্শ দেখানোর service নকশা করতে, ৫০ ms-এর মধ্যে, আর জনপ্রিয়তা তাজা রাখতে।
>
> **আগে জানা দরকার:** [Index](./indexing), [Caching](./caching), [Trie](/dsa/trie)

## গল্প দিয়ে শুরু

মিতু search-এ লিখলেন "চা"। নিচে ভেসে উঠল: চা পাতা, চা মেশিন, চার্জার। মিতু "র্জ" লেখার আগেই বেছে নিলেন।

ভোলা কাকা ঠিক এমন। গ্রাহক "এক কাপ..." বলতেই কাকা চায়ের কেটলিতে হাত দেন, কারণ দশজনের নয়জন তা-ই চান। কাকা প্রতিবার মেনুর ৫০০ লাইন পড়েন না। **উত্তরটি আগেই ভাবা থাকে।**

## সহজ করে ভাবুন: অভিধান, আর প্রতি পাতার ওপরে সেরা পাঁচ

কাগজের অভিধানে "চা" দিয়ে শুরু সব শব্দ পাশাপাশি, তাই পাতা খুঁজে পাওয়া সহজ। কিন্তু "চা" দিয়ে শব্দ হাজারটি, সেরা পাঁচ কোনটি? প্রতি পাতার ওপরে আগে থেকে লিখে রাখুন।

**মাপ:** দিনে ১ কোটি মানুষ, ৫টি করে খোঁজা, প্রতিটিতে ৪–৫টি অক্ষরের request: ~২,৫০০/s, ভিড়ে ১০ হাজার। উত্তর ৫০ ms-এ, নাহলে মানুষ ততক্ষণে পরের অক্ষর লিখে ফেলেছেন। তথ্য কয়েক ঘণ্টা পুরোনো হলে চলে। **তাই: সব কাজ আগে, পড়ার সময় শুধু তুলে দেওয়া।**

```mermaid
flowchart LR
  L[খোঁজার log] --> K[[Queue]] --> C[গোনা, প্রতি ঘণ্টা] --> B[prefix → সেরা ১০ বানানো]
  B --> R[(RAM / Redis)]
  U[ফোন] --> CDN --> A[API] --> R
```

## কোডে দেখি

### ১. সাজানো তালিকায় দুই ধার

```python
import random
from bisect import bisect_left

rng = random.Random(3)
starts = ["cha", "chair", "charger", "chaat", "chashma", "samosa", "saree", "tea", "tea pot", "teacher"]
ends = ["", " price", " online", " near me", " offer", " for kids", " dhaka", " new", " best", " 2026"]
searches = {a + b + c: int(1_000_000 / (n + 1)) for n, (a, b, c) in enumerate(sorted(
    [(a, b, c) for a in starts for b in ends for c in ("", " cheap", " review")], key=lambda _: rng.random()))}
names = sorted(searches)

def range_of(prefix):
    return bisect_left(names, prefix), bisect_left(names, prefix + "\U0010ffff")

def suggest_scan(prefix, count=3):
    low, high = range_of(prefix)
    best = sorted(names[low:high], key=lambda s: -searches[s])[:count]
    return best, high - low

for prefix in ("c", "cha", "charg"):
    print(prefix, suggest_scan(prefix))
```

```text [আউটপুট]
c (['chaat new review', 'cha online', 'chaat best review'], 150)
cha (['chaat new review', 'cha online', 'chaat best review'], 150)
charg (['charger 2026', 'charger for kids', 'charger for kids review'], 30)
```

প্রথম ধাপ (কোথা থেকে কোথায়) দ্রুত, `log n`। দ্বিতীয় ধাপ (সেরা তিন) ধীর, আর **ছোট prefix-এ সবচেয়ে ধীর**, অথচ ছোট prefix-ই সবচেয়ে বেশি আসে, কারণ সবাই প্রথম অক্ষর দিয়েই শুরু করেন।

### ২. আগে থেকে বানিয়ে রাখা

```python
import heapq
from collections import defaultdict

def build(searches, count=5, longest=12):
    table = defaultdict(list)
    for text, times in searches.items():
        for n in range(1, min(len(text), longest) + 1):
            heap = table[text[:n]]
            heapq.heappush(heap, (times, text))
            if len(heap) > count:
                heapq.heappop(heap)
    return {prefix: [text for _, text in sorted(heap, reverse=True)] for prefix, heap in table.items()}

table = build(searches)
print(len(searches), "searches ->", len(table), "prefixes")
print(table["cha"][:3])
print(all(table[p][:3] == suggest_scan(p)[0] for p in table))
```

```text [আউটপুট]
300 searches -> 652 prefixes
['chaat new review', 'cha online', 'chaat best review']
True
```

পড়া এখন একটি dict-এ হাত দেওয়া। জায়গা বেশি লাগে, কিন্তু ১২ অক্ষরের সীমা আর "মাসে অন্তত ১০ বার খোঁজা" শর্তে কয়েক GB। [Trie](/dsa/trie) একই কাজ কম জায়গায় করে, প্রতি node-এ সেরা পাঁচ রেখে। Interview-তে দুটোই বলুন।

### ৩. জনপ্রিয়তা তাজা রাখা

গত বছরের "eid 2025" এখনো লাখ বার খোঁজা শব্দ, অথচ আজ কেউ চায় না। পুরোনো গোনা ধীরে **ক্ষয়** হোক:

```python
class Popular:
    def __init__(self, half_life_days=7):
        self.half, self.score = half_life_days, {}
    def add(self, text, day, times=1):
        old, when = self.score.get(text, (0.0, day))
        self.score[text] = (old * 0.5 ** ((day - when) / self.half) + times, day)
    def now(self, text, day):
        value, when = self.score[text]
        return value * 0.5 ** ((day - when) / self.half)

p = Popular()
p.add("eid 2025", day=0, times=100_000)
for day in range(60, 67):
    p.add("eid 2026", day, times=300)
print({text: round(p.now(text, 66)) for text in p.score})
```

```text [আউটপুট]
{'eid 2025': 145, 'eid 2026': 1591}
```

প্রতি শব্দে মাত্র দুটি সংখ্যা, পুরো ইতিহাস রাখতে হয় না।

প্রতি খোঁজা `+1` লিখতে হবে? না। ১০০টির একটি গুনলেও ক্রম প্রায় একই থাকে। হঠাৎ বড় খবরের জন্য আলাদা একটি ছোট, দ্রুত [stream](./stream-processing), শেষ ১০ মিনিটের, দুটি মিলিয়ে দেখানো।

### ৪. বানান ভুল

"samsoa" লিখলে prefix মেলে না। তখন এক ভুল দূরের শব্দ:

```python
def one_mistake(word, letters="abcdefghijklmnopqrstuvwxyz"):
    cuts = [(word[:i], word[i:]) for i in range(len(word) + 1)]
    return ({a + b[1:] for a, b in cuts if b}
            | {a + b[1] + b[0] + b[2:] for a, b in cuts if len(b) > 1}
            | {a + c + b[1:] for a, b in cuts if b for c in letters}
            | {a + c + b for a, b in cuts for c in letters})

def suggest(prefix, count=3):
    if prefix in table:
        return table[prefix][:count]
    near = [t for guess in one_mistake(prefix) for t in table.get(guess, [])]
    return sorted(set(near), key=lambda s: (-searches[s], s))[:count]

print(suggest("samo"))
print(suggest("smao"), len(one_mistake("smao")), "guesses")
```

```text [আউটপুট]
['samosa cheap', 'samosa offer cheap', 'samosa best']
['samosa cheap', 'samosa offer cheap', 'samosa best'] 234 guesses
```

আগে ঠিক মিল, না পেলে তবেই এই পথ। বাংলায় আরও একটি দরজা: "cha" লিখলেও "চা" আসা চাই। প্রতিটি শব্দের কয়েকটি বানান (চা, cha, chaa) একই জিনিসে বেঁধে table বানান।

### ৫. ফোনের দিকে অর্ধেক জয়

```python
def requests(times_ms, wait):
    return sum(1 for now, later in zip(times_ms, times_ms[1:] + [10 ** 9]) if later - now >= wait)

typed = [0, 90, 170, 260, 700, 790, 880]
print("no waiting:", len(typed), "| wait 150 ms:", requests(typed, 150))
```

```text [আউটপুট]
no waiting: 7 | wait 150 ms: 2
```

**Debounce:** হাত থামলে তবে পাঠানো। সাথে দুটি নিয়ম: উত্তর দেরিতে এলে আর লেখা বদলে গিয়ে থাকলে সেটি **ফেলে দিন**, আর `cha`-র উত্তর ফোনে রাখুন, backspace চাপলে আবার চাইতে হবে না।

## Interviewer-এর পরের প্রশ্ন

- **"Cache?"** ছোট prefix সবার জন্য এক, CDN-এই এক ঘণ্টা। প্রথম দুই অক্ষরের উত্তর app-এর সঙ্গেই দেওয়া যায়।
- **"নিজের আগের খোঁজা?"** সেটি ফোনেই রাখা, আর ওপরে মিশিয়ে দেখানো। Server-এর table সবার জন্য একই থাকে, cache টেকে।
- **"Shard?"** প্রথম অক্ষর ধরে নয় (`s` বিশাল, `x` ফাঁকা), পুরো prefix-এর hash ধরে। কয়েক GB হলে ভাগ নয়, প্রতিটি server-এ পুরো copy।
- **"নতুন table কীভাবে ছাড়বেন?"** পাশে বানিয়ে, পরখ করে, এক লাফে নাম বদল। খারাপ হলে আগেরটিতে ফেরা।

## বলুন তো, কী দেখানো উচিত নয়?

Table সরাসরি খোঁজার log থেকে তৈরি। কোন তিন রকম জিনিস মানুষের সামনে চলে আসতে পারে?

::: details উত্তর দেখুন
**১. গোপন তথ্য:** কেউ ভুলে নিজের ফোন নম্বর বা password লিখে খুঁজেছেন। তাই অন্তত কয়েকশো **আলাদা মানুষ** খুঁজলে তবেই তালিকায়। **২. ক্ষতিকর বা অপমানজনক** কথা, একজন মানুষের নামের পাশে। কালো তালিকা, আর দ্রুত সরানোর বোতাম। **৩. সাজানো জিনিস:** এক দল bot মিলে নিজের দোকানের নাম ঠেলে তুলেছে। মানুষ ধরে গুনুন, বার ধরে নয়।
:::

## সাধারণ ভুল

**১. `LIKE '%cha%'` প্রতি অক্ষরে।** সামনে `%` থাকলে index অকেজো, পুরো টেবিল। `LIKE 'cha%'` ছোট app-এ চমৎকার চলে।

**২. উত্তর এলেই আঁকা।** "ch"-এর ধীর উত্তর "charger"-এর পরে এসে পর্দা উল্টে দেয়। Request-এর সঙ্গে লেখাটি মিলিয়ে নিন।

**৩. পড়ার পথেই গোনা লেখা।** দ্রুত পথে ধীর কাজ। Log, তারপর পেছনে।

## পাঁচ লাইনে সারাংশ

1. সব কাজ আগে, পড়ার সময় শুধু তোলা।
2. Prefix → সেরা ১০, table বা trie।
3. পুরোনো জনপ্রিয়তা ক্ষয় হোক।
4. Debounce, আর পুরোনো উত্তর ফেলে দিন।
5. গোপন ও খারাপ কথা ছাঁকুন।

## নিজেকে যাচাই করুন

**১. Autocomplete আর search কি একই system?**

::: details উত্তর
না। Autocomplete শব্দের **শুরু** ধরে, ছোট তালিকা, ৫০ ms। Search লেখার ভেতরে খোঁজে, [inverted index](./blob-search)।
:::

**২. Service মরে গেলে?**

::: details উত্তর
কিছু না, শুধু পরামর্শ আসবে না, search বাক্স চলবে। তাই ছোট timeout, আর error দেখানো নয়।
:::

**৩. সবচেয়ে বেশি খোঁজা মানেই সেরা পরামর্শ?**

::: details উত্তর
সব সময় না। কোনটি দেখিয়ে বেছেছেন, আর বেছে কিছু পেয়েছেন কি না, সেটিও গুনুন।
:::

## হাতে-কলমে

`suggest`-কে এমন করুন যাতে মানুষটির নিজের আগের খোঁজা (`mine`) মিললে ওপরে আসে, কোনো কিছু দুবার না দেখিয়ে।

::: details সমাধান
```python
def personal(prefix, mine, count=4):
    own = [s for s in reversed(mine) if s.startswith(prefix)]
    return list(dict.fromkeys(own + suggest(prefix, count)))[:count]

print(personal("cha", ["tea pot", "chaat recipe", "cha"]))
```

```text [আউটপুট]
['cha', 'chaat recipe', 'chaat new review', 'cha online']
```

`dict.fromkeys` ক্রম রেখে দুবারের জিনিস ফেলে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ছোট prefix কেন সবচেয়ে কঠিন?
- ক্ষয় (half-life) কোন সমস্যা সারায়?
- কোন তিন জিনিস ছাঁকতে হবে?
