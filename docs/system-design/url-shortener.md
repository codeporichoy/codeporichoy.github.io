# ৬১. Short URL বানাই

> **এই অধ্যায় শেষে পারবেন:** ছোট link বানানোর service নকশা করতে, code বানানোর তিন উপায় তুলনা করতে, আর বিপুল পড়া সামলাতে।
>
> **আগে জানা দরকার:** [৪৫ মিনিটে একটি Design](./interview-framework), [Caching](./caching)

## গল্প দিয়ে শুরু

রিনা পোস্টারে লিখবেন অনলাইন মেনুর link। Link-টি ১৪০ অক্ষরের। কেউ হাতে লিখবে না। মিতু বললেন, "ছোট করে দিই: `ri.na/x7Kp2`।"

এক সপ্তাহে রিনার link খুলেছেন ৪০ হাজারজন, আর নতুন link তৈরি হয়েছে মাত্র একটি। এই সংখ্যা দুটিতেই design-এর অর্ধেক উত্তর।

## সহজ করে ভাবুন: কোট রাখার টোকেন

অনুষ্ঠানে কোট জমা দিলে হাতে একটি ছোট টোকেন আসে: ৪৭। টোকেনে কোটের কোনো বর্ণনা নেই, শুধু **কোথায় আছে** জানা যায়। দুজনকে একই টোকেন দিলে সর্বনাশ, আর টোকেন যত ছোট তত সুবিধা।

**মাপ ধরি:** দিনে ১০ লাখ নতুন link, ১০ কোটি খোলা। মানে লেখা ~১২/s, পড়া ~১২০০/s, ভিড়ে কয়েক গুণ। পাঁচ বছরে ১৮০ কোটি সারি, প্রতিটি ~৫০০ byte, প্রায় ১ TB। **পড়া একশো গুণ বেশি।**

```mermaid
flowchart LR
  U[Browser] -->|GET /x7Kp2| LB --> A[App]
  A --> C[(Cache)]
  C -.miss.-> DB[(Database)]
  A -->|302| U
  A -->|click event| Q[[Queue]] --> S[পরিসংখ্যান]
```

## কোডে দেখি

### ১. কত ছোট হলে চলবে

`a–z`, `A–Z`, `0–9` মিলে ৬২ অক্ষর। প্রতি ঘরে ৬২ সম্ভাবনা:

```python
import string

ALPHABET = string.digits + string.ascii_letters

def encode(number):
    out = ""
    while True:
        number, rest = divmod(number, 62)
        out = ALPHABET[rest] + out
        if number == 0:
            return out

for length in (5, 6, 7):
    print(length, "characters:", f"{62 ** length:,}")
print(encode(125), encode(1_800_000_000))
```

```text [আউটপুট]
5 characters: 916,132,832
6 characters: 56,800,235,584
7 characters: 3,521,614,606,208
21 1XOCe4
```

১৮০ কোটির জন্য ৬ অক্ষরই যথেষ্ট, ৭ নিলে বহু বছর নিশ্চিন্ত।

### ২. Code আসবে কোথা থেকে: তিন উপায়

**উপায় ক: link-এর hash থেকে ৭ অক্ষর।** একই link-এ একই code, শুনতে সুন্দর। কিন্তু ধাক্কা লাগবে। কত তাড়াতাড়ি?

```python
import hashlib, math

def short_hash(url, length):
    return encode(int.from_bytes(hashlib.sha256(url.encode()).digest()[:8]) % 62 ** length)

def first_clash(length):
    seen = {}
    n = 0
    while True:
        code = short_hash(f"https://shop.example/{n}", length)
        if code in seen:
            return n
        seen[code] = n
        n += 1

print("4 characters clash after", f"{first_clash(4):,}", "links, out of", f"{62 ** 4:,}")
print("7 characters: expect a clash near", f"{math.sqrt(math.pi / 2 * 62 ** 7):,.0f}", "links")
```

```text [আউটপুট]
4 characters clash after 7,110 links, out of 14,776,336
7 characters: expect a clash near 2,351,965 links
```

দেড় কোটি জায়গা, অথচ কয়েক হাজারেই ধাক্কা (**birthday problem**: ২৩ জনের ঘরেই দুজনের একই জন্মদিন হওয়ার সম্ভাবনা অর্ধেকের বেশি)। তাই প্রতিবার database-এ দেখে নিতে হয়, ধাক্কা লাগলে আবার।

**উপায় খ: এলোমেলো ৭ অক্ষর।** একই ধাক্কার হিসাব, একই "দেখে নাও"। Database-এ `code` primary key হলে `INSERT` ব্যর্থ হলেই জানা যায়, আলাদা করে দেখতে হয় না। সরল আর যথেষ্ট ভালো।

**উপায় গ: গোনা।** ১, ২, ৩... কোনোদিন ধাক্কা নেই। দুটি আপত্তি: সবাই এক counter-এ লাইন দেবে, আর `/abc1`-এর পরে `/abc2` আন্দাজ করা যায়। দুটোরই ওষুধ আছে:

```python
SPACE = 62 ** 7
MIX = 2_654_435_769
assert math.gcd(MIX, SPACE) == 1

def scramble(number):
    return encode(number * MIX % SPACE).rjust(7, "0")

class Counter:
    def __init__(self):
        self.next = 1
    def take(self, size):
        start, self.next = self.next, self.next + size
        return iter(range(start, start + size))

class Server:
    def __init__(self, counter, size=1000):
        self.counter, self.size, self.mine = counter, size, iter(())
    def new_code(self):
        number = next(self.mine, None)
        if number is None:
            self.mine = self.counter.take(self.size)
            number = next(self.mine)
        return scramble(number)

counter = Counter()
a, b = Server(counter), Server(counter)
print(a.new_code(), a.new_code(), b.new_code())
codes = {s.new_code() for s in (a, b) for _ in range(50_000)}
print(f"{len(codes):,} different codes, counter asked {(counter.next - 1) // 1000} times")
```

```text [আউটপুট]
02TDK09 05Nhu0i KMkDIlj
100,000 different codes, counter asked 102 times
```

- প্রতিটি server একবারে **১০০০টির বান্ডিল** নেয়, তাই counter-এর কাছে যাওয়া হাজার ভাগের এক ভাগ। Server মরলে বান্ডিলের বাকিটা নষ্ট, ক্ষতি নেই, সংখ্যা অঢেল।
- `scramble` প্রতিটি সংখ্যাকে অন্য **একটিমাত্র** সংখ্যায় পাঠায় (`MIX` আর `SPACE`-এর কোনো সাধারণ গুণনীয়ক নেই বলে), তাই ধাক্কা অসম্ভব, অথচ পরপর code দেখতে পরপর নয়।

`scramble` কিন্তু **গোপন রাখার উপায় নয়**, কেউ চাইলে বের করে ফেলবে। Link গোপন হতে হলে লম্বা, সত্যিকারের এলোমেলো code (`secrets.token_urlsafe(16)`), আর সাথে login।

### ৩. খোলা: ৩০১ না ৩০২

| | 301 (চিরদিনের) | 302 (আপাতত) |
| --- | --- | --- |
| পরের বার | Browser নিজেই মনে রাখে, আপনার কাছে আসে না | প্রতিবার আপনার কাছে |
| Server-এর চাপ | কম | বেশি |
| কয়বার খোলা হলো | জানা যায় না | জানা যায় |
| পরে গন্তব্য বদলানো | পুরোনো দর্শক আটকে থাকেন | সঙ্গে সঙ্গে |

বেশিরভাগ service **302** দেয়, কারণ গোনা আর বদলানো দুটোই দরকার।

### ৪. বিপুল পড়া

কয়েকটি link খুব জনপ্রিয়, বাকিগুলো প্রায় কেউ খোলে না। Cache-এর স্বপ্নের জায়গা:

```python
import random
from collections import OrderedDict

def hit_rate(cache_size, links=100_000, opens=200_000):
    rng = random.Random(1)
    weights = [1 / (n + 1) for n in range(links)]
    cache, hits = OrderedDict(), 0
    for link in rng.choices(range(links), weights, k=opens):
        if link in cache:
            hits += 1
            cache.move_to_end(link)
        else:
            cache[link] = True
            if len(cache) > cache_size:
                cache.popitem(last=False)
    return hits / opens

for share in (0.001, 0.01, 0.1):
    print(f"cache {share:.1%} of links -> {hit_rate(int(100_000 * share)):.0%} hits")
```

```text [আউটপুট]
cache 0.1% of links -> 29% hits
cache 1.0% of links -> 51% hits
cache 10.0% of links -> 72% hits
```

১০% link মনে রাখলেই বেশিরভাগ পড়া database-এ যায় না। আর এই ডেটা **প্রায় বদলায় না**, তাই বাসি হওয়ার ভয়ও কম। CDN-ও এই কাজ করতে পারে।

### ৫. রাখা আর ভাগ করা

```sql
CREATE TABLE links (
  code       TEXT PRIMARY KEY,
  url        TEXT NOT NULL,
  owner_id   BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ
);
```

প্রতিটি পড়া ঠিক একটি `code` ধরে, কোনো join নেই। তাই key-value store-ও চলে, আর PostgreSQL-ও ১ TB সামলায়। ভাগ করতে হলে **shard key = `code`**: প্রতিটি পড়া এক shard-এ যায়। দাম: "আমার সব link" দেখতে সব shard, তাই সেটির জন্য আলাদা একটি ছোট তালিকা।

Click গোনা **পথের মাঝে নয়**। Redirect আগে, তারপর queue-তে একটি ঘটনা, worker মিনিটে একবার যোগ করে লেখে ([অধ্যায় ৩৮](./stream-processing))।

## Interviewer-এর পরের প্রশ্ন

- **"নিজের পছন্দের নাম (`ri.na/menu`)?"** একই টেবিলে, একই primary key। ব্যস্ত হলে "নেওয়া আছে"। শুধু তৈরি করা code-এর ধরন থেকে আলাদা রাখুন (যেমন ৭ অক্ষর নয়), নাহলে একদিন counter ওই নামে পৌঁছে ধাক্কা খাবে।
- **"খারাপ site-এর link?"** বানানোর সময় আর মাঝে মাঝে পরে কালো তালিকায় মেলানো, খোলার আগে সতর্কতার পাতা, আর account প্রতি [rate limit](./rate-limiting)।
- **"মেয়াদ?"** খোলার সময় `expires_at` দেখা (lazy), রাতে একটি job পুরোনোগুলো মোছে। Code আবার ব্যবহার করবেন না, পুরোনো পোস্টারে ওটি এখনো ছাপা আছে।
- **"ভুয়া code দিয়ে আক্রমণ?"** "নেই"-ও অল্প সময় cache করুন ([অধ্যায় ২৫](./cache-problems))।

## বলুন তো, কী হবে?

দুটি আলাদা সমস্যা। (ক) দল ঠিক করল 301 দেবে, চাপ কমাতে। এক মাস পরে রিনা মেনুর link-এর গন্তব্য বদলালেন। (খ) Redirect-এর আগে `UPDATE links SET clicks = clicks + 1` করা হচ্ছে, আর একটি link হঠাৎ viral।

::: details উত্তর দেখুন
**ক:** যাঁরা আগে খুলেছেন তাঁদের browser পুরোনো ঠিকানাতেই যাবে, আপনার server-কে জিজ্ঞেসই করবে না। ফেরানোর উপায় প্রায় নেই। **খ:** হাজারজন এক সারির lock-এর জন্য লাইনে, redirect ধীর, database-এর connection শেষ, তখন **অন্য** সব link-ও খোলে না। গোনা যাক queue-তে, একটু দেরিতে, যোগ করে করে।
:::

## সাধারণ ভুল

**১. Hash কেটে ছোট করে ধাক্কা না ভাবা।** একজনের link অন্যজনের কাছে চলে যাবে। Primary key আর আবার চেষ্টা লাগবেই।

**২. একই লম্বা link-এ সবাইকে একই code।** তখন রিনা আর মিতু একই পরিসংখ্যান দেখবেন, একজন মুছলে দুজনেরই যাবে। সাধারণত প্রতিবার নতুন code-ই ভালো।

**৩. প্রথমেই ২০টি shard।** ১ TB আর ১২ লেখা/s, এক primary আর দুটি replica সামলাবে। আগে cache।

## পাঁচ লাইনে সারাংশ

1. ৬২ অক্ষর, ৭ ঘর, ৩.৫ লাখ কোটি code।
2. Hash ও random-এ ধাক্কা দেখুন, counter-এ বান্ডিল।
3. 302 দিলে গোনা যায়, বদলানোও যায়।
4. পড়া ১০০ গুণ, তাই cache-ই আসল কাজ।
5. গোনা queue-তে, পথের মাঝে নয়।

## নিজেকে যাচাই করুন

**১. `l`, `1`, `O`, `0` নিয়ে কী করবেন?**

::: details উত্তর
হাতে লেখার link হলে বাদ দিন, ৫৮ অক্ষর থাকবে (base58)। একটি অতিরিক্ত ঘর লাগতে পারে।
:::

**২. Database এক মিনিট মরলে?**

::: details উত্তর
Cache-এ থাকা জনপ্রিয় link চলবে, নতুন বানানো বন্ধ। পড়া বাঁচানোই জরুরি, পোস্টার তো ছাপা হয়ে গেছে।
:::

**৩. Counter server মরলে?**

::: details উত্তর
প্রতিটি app server-এর হাতে বান্ডিল আছে, কিছুক্ষণ চলবে। এর মধ্যে replica দায়িত্ব নেয়।
:::

## হাতে-কলমে

`decode` আর উল্টো `unscramble` লিখুন, আর দেখান ১ থেকে ১০,০০০ পর্যন্ত প্রতিটি ফিরে আসে।

::: details সমাধান
```python
def decode(code):
    number = 0
    for letter in code:
        number = number * 62 + ALPHABET.index(letter)
    return number

BACK = pow(MIX, -1, SPACE)

def unscramble(code):
    return decode(code) * BACK % SPACE

print(all(unscramble(scramble(n)) == n for n in range(1, 10_001)))
```

```text [আউটপুট]
True
```

`pow(MIX, -1, SPACE)` উল্টো গুণকটি দেয়। দুই লাইনে খুলে গেল, তাই বলেছিলাম এটি গোপনীয়তা নয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন উপায়ে code, কার কী সমস্যা?
- ৩০১ আর ৩০২, কোনটি কেন?
- Shard key কী, আর কোন প্রশ্নটি তখন কঠিন?
