# ৭১. Web Crawler

> **এই অধ্যায় শেষে পারবেন:** ইন্টারনেটের পাতা সংগ্রহ করার program নকশা করতে, যেটি ভদ্র, একই পাতা দুবার আনে না, আর ফাঁদে আটকায় না।
>
> **আগে জানা দরকার:** [Bloom filter](./probabilistic), [Message queue](./message-queues)

## গল্প দিয়ে শুরু

মিতু একটি দামের তুলনা করার site বানাবেন। এক রাতে লিখলেন: পাতা আনো, link বের করো, সেগুলোও আনো। সকালে দেখলেন তিনটি ঘটনা।

একটি ছোট দোকানের site বন্ধ, মিতুর program সেকেন্ডে ৩০০ বার ধাক্কা দিয়েছে। একটি calendar-এর "পরের মাস" link ধরে program পৌঁছে গেছে ৯৭৪১ সালে। আর একই পাতা এসেছে ৪০ বার, `?ref=1`, `?ref=2`...

## সহজ করে ভাবুন: মহল্লা ঘুরে জরিপ

ভালো জরিপকারী এক বাড়িতে দশবার কড়া নাড়েন না, "প্রবেশ নিষেধ" দেখলে ঢোকেন না, খাতায় টিক দেন, আর গোলকধাঁধায় ঢুকলে কিছুক্ষণ পরে বেরিয়ে আসেন।

**মাপ:** মাসে ১০০ কোটি পাতা = ~৪০০/s। প্রতিটি ১০০ KB: মাসে ১০০ TB (চাপলে ~২০)। একটি পাতা আনতে ~১ সেকেন্ড, বেশিরভাগই **অপেক্ষা**, তাই একসাথে শত শত সংযোগ, async।

```mermaid
flowchart LR
  S[শুরুর link] --> F[[Frontier:<br/>কোনটি, কখন]]
  F --> D[DNS + আনা] --> B[(Blob: HTML)]
  D --> P[Link বের করা] --> N[নাম সমান করা] --> X{আগে দেখেছি?}
  X -->|না| F
  D --> C{লেখা আগে দেখেছি?} -->|না| I[Index]
```

## কোডে দেখি

### ১. একই ঠিকানার হাজার নাম

```python
from urllib.parse import parse_qsl, urlencode, urljoin, urlsplit, urlunsplit

JUNK = {"ref", "fbclid", "gclid", "sessionid"}

def normal(link, base=""):
    parts = urlsplit(urljoin(base, link.strip()))
    if parts.scheme not in ("http", "https") or not parts.hostname:
        return None
    host = parts.hostname.lower()
    if parts.port and parts.port != {"http": 80, "https": 443}[parts.scheme]:
        host += f":{parts.port}"
    query = sorted((k, v) for k, v in parse_qsl(parts.query) if k not in JUNK and not k.startswith("utm_"))
    return urlunsplit((parts.scheme, host, parts.path or "/", urlencode(query), ""))

base = "https://Shop.example/tea/list"
for link in ("https://shop.example:443/tea?b=2&a=1#top", "HTTPS://SHOP.example/tea?a=1&b=2&utm_source=x", "../tea?a=1&b=2&ref=9", "mailto:rina@shop.example"):
    print(normal(link, base))
```

```text [আউটপুট]
https://shop.example/tea?a=1&b=2
https://shop.example/tea?a=1&b=2
https://shop.example/tea?a=1&b=2
None
```

তিনটি আলাদা দেখতে link, একটিই পাতা। আর `mailto:` বাদ।

### ২. Frontier: ভদ্র লাইন

একটি সাধারণ queue-তে এক site-এর হাজার link পরপর থাকে, মানে তার ওপর হামলা। তাই **প্রতি host-এর আলাদা লাইন**, আর একটি heap বলে কোন host-এর পালা কখন:

```python
import heapq
from collections import defaultdict, deque

class Frontier:
    def __init__(self, delay=1.0):
        self.delay, self.lines, self.ready, self.seen = delay, defaultdict(deque), [], set()

    def add(self, url, depth=0):
        if url in self.seen:
            return
        self.seen.add(url)
        host = urlsplit(url).netloc
        if host not in self.lines:
            heapq.heappush(self.ready, (0.0, host))
        self.lines[host].append((url, depth))

    def next(self, now):
        if not self.ready:
            return None
        when, host = heapq.heappop(self.ready)
        now = max(now, when)
        url, depth = self.lines[host].popleft()
        if self.lines[host]:
            heapq.heappush(self.ready, (now + self.delay, host))
        else:
            del self.lines[host]
        return now, url, depth

f = Frontier()
for n in range(3):
    f.add(f"https://small.example/{n}")
f.add("https://big.example/"); f.add("https://news.example/")
now = 0
while (item := f.next(now)):
    now, url, _ = item
    print(f"{now:.0f}s {url}")
    now += 0.1
```

```text [আউটপুট]
0s https://big.example/
0s https://news.example/
0s https://small.example/0
1s https://small.example/1
2s https://small.example/2
```

ছোট site-এর তিনটি পাতা এক সেকেন্ড পরপর, মাঝের ফাঁকে অন্যরা। (ছোট একটি ফাঁক আছে: একটি host-এর লাইন ফুরিয়ে আবার link এলে সে সঙ্গে সঙ্গে সুযোগ পায়। আসল crawler শেষ আনার সময়টিও মনে রাখে।)

অনেক যন্ত্রে ভাগ করতে **host ধরে** ভাগ করুন ([অধ্যায় ২০](./consistent-hashing))। তাহলে এক host-এর ভদ্রতা এক যন্ত্রই দেখে।

### ৩. "প্রবেশ নিষেধ": robots.txt

```python
from urllib.robotparser import RobotFileParser

rules = RobotFileParser()
rules.parse("""User-agent: *
Disallow: /cart
Crawl-delay: 5""".splitlines())
for path in ("/tea", "/cart/42"):
    print(path, rules.can_fetch("MyCrawler", "https://shop.example" + path))
print("wait", rules.crawl_delay("MyCrawler"), "seconds between visits")
```

```text [আউটপুট]
/tea True
/cart/42 False
wait 5 seconds between visits
```

এটি তালা নয়, **অনুরোধ**। মানা আপনার দায়িত্ব। আর `User-Agent`-এ সৎ পরিচয় আর যোগাযোগের একটি পাতা দিন, যাতে সমস্যা হলে কেউ আপনাকে জানাতে পারেন। তথ্য নেওয়ার আগে site-এর শর্ত আর আইনও দেখুন, বিশেষ করে মানুষের ব্যক্তিগত তথ্য হলে।

### ৪. আলাদা ঠিকানা, একই লেখা

হুবহু copy ধরে সাধারণ hash। কিন্তু শুধু তারিখটুকু আলাদা হলে hash পুরো বদলে যায়। **Simhash**: মিলে যাওয়া লেখার hash-ও কাছাকাছি:

```python
import hashlib

def simhash(text, bits=64):
    votes = [0] * bits
    words = text.split()
    for shingle in zip(words, words[1:], words[2:]):
        h = int.from_bytes(hashlib.md5(" ".join(shingle).encode()).digest()[:8])
        for i in range(bits):
            votes[i] += 1 if h >> i & 1 else -1
    return sum(1 << i for i in range(bits) if votes[i] > 0)

def apart(a, b):
    return (simhash(a) ^ simhash(b)).bit_count()

page = " ".join(f"word{n * 7 % 101} tea shop price list number {n}" for n in range(60))
print("same page, new date :", apart(page + " updated on monday", page + " updated on friday"))
print("another page        :", apart(page, " ".join(f"cricket score {n} over {n * 3}" for n in range(60))))
```

```text [আউটপুট]
same page, new date : 0
another page        : 29
```

৬৪ bit-এর শূন্য থেকে তিনটি আলাদা মানে প্রায় একই পাতা। এলোমেলো দুটি পাতায় গড়ে অর্ধেক, ৩২-এর আশপাশে।

### ৫. সব মিলিয়ে, আর ফাঁদ

```python
def crawl(web, start, max_depth=5, per_host=20):
    frontier, now, pages, hosts = Frontier(), 0.0, [], defaultdict(int)
    frontier.add(start)
    while (item := frontier.next(now)):
        now, url, depth = item
        host = urlsplit(url).netloc
        if hosts[host] >= per_host:
            continue
        hosts[host] += 1
        links = web(url)
        if links is None:
            continue
        pages.append(url)
        if depth < max_depth:
            for link in links:
                if (clean := normal(link, url)):
                    frontier.add(clean, depth + 1)
    return pages, now

def web(url):
    parts = urlsplit(url)
    if parts.netloc == "calendar.example":
        year = int(parts.query.partition("=")[2] or 2026)
        return [f"/?year={year + 1}", f"/?year={year + 2}"]
    return {"/": ["/tea", "/tea?ref=3", "/gone", "https://calendar.example/"], "/tea": ["/"]}.get(parts.path)

pages, seconds = crawl(web, "https://shop.example/")
print(len(pages), "pages; from the shop:", [p for p in pages if "shop" in p])
print("furthest year reached:", max(int(p[-4:]) for p in pages if "year" in p))
```

```text [আউটপুট]
11 pages; from the shop: ['https://shop.example/', 'https://shop.example/tea']
furthest year reached: 2034
```

Calendar অসীম, কিন্তু **গভীরতা** আর **প্রতি host-এ সীমা** থাকায় program বেরিয়ে এল। ফাঁদ চিনতে চেষ্টা করার চেয়ে সীমা টানা সহজ।

## Interviewer-এর পরের প্রশ্ন

- **"১০০ কোটি URL-এর `seen` RAM-এ?"** Set-এ ~১০০ GB। [Bloom filter](./probabilistic)-এ ১% ভুলে ~১.২ GB। ভুল মানে শতকরা একটি নতুন পাতা বাদ, চলে।
- **"কোনটি আগে?"** জনপ্রিয় আর ঘন ঘন বদলানো পাতা। কয়েকটি queue, গুরুত্ব ধরে।
- **"আবার কখন আসব?"** আগেরবার বদলেছিল? তাহলে তাড়াতাড়ি। না বদলালে ব্যবধান দ্বিগুণ। `If-None-Match` পাঠালে না-বদলানো পাতা শুধু `304`।
- **"JavaScript দিয়ে আঁকা পাতা?"** Headless browser, ১০–৫০ গুণ দামি। শুধু যেখানে HTML ফাঁকা আসে।
- **"DNS?"** প্রতিটি আনায় একবার করে খোঁজা মানে লুকানো দেরি। নিজের cache।

## বলুন তো, নিরাপত্তার ফুটো কোথায়?

আপনার crawler মানুষের দেওয়া link আনে ("preview দেখান")। কেউ দিল `http://169.254.169.254/latest/meta-data/`, আরেকজন `http://localhost:6379`।

::: details উত্তর দেখুন
**SSRF।** আপনার server নিজের ঘরের ভেতরের ঠিকানায় যাচ্ছে: প্রথমটি cloud-এর গোপন চাবি দেয়, দ্বিতীয়টি আপনার Redis। DNS খুঁজে পাওয়া IP private হলে মানা, আর redirect-এর **প্রতি** ধাপে আবার দেখা, কারণ ভালো ঠিকানা থেকেও ওখানে পাঠানো যায়। সবচেয়ে ভালো: crawler চলুক আলাদা network-এ, যেখান থেকে ভেতরের কিছু ছোঁয়াই যায় না।
:::

## সাধারণ ভুল

**১. ধীর site-এর জন্য timeout নেই।** একটি site এক byte এক byte করে পাঠিয়ে সব worker আটকে রাখবে। মোট সময় আর মোট আকার, দুটিরই সীমা।

**২. `429` বা `503` পেয়ে সঙ্গে সঙ্গে আবার।** সেই host-এর পুরো লাইন পিছিয়ে দিন, `Retry-After` মেনে।

**৩. Fragment (`#top`) রেখে দেওয়া।** এক পাতা শত নামে। তবে query ঝাড়তে সাবধান, `?id=7` ফেললে আলাদা পাতা এক হয়ে যায়।

## পাঁচ লাইনে সারাংশ

1. Frontier: প্রতি host-এ এক লাইন, আর বিরতি।
2. নাম সমান করুন, তারপর "দেখেছি?"
3. লেখাও মেলান: hash আর simhash।
4. ফাঁদের ওষুধ সীমা: গভীরতা, পাতা, সময়।
5. robots.txt মানুন, পরিচয় দিন।

## নিজেকে যাচাই করুন

**১. DFS না BFS?**

::: details উত্তর
BFS-এর কাছাকাছি: শুরুর কাছের পাতা সাধারণত বেশি দরকারি, আর DFS সোজা calendar-এর ফাঁদে ঢোকে।
:::

**২. Worker মাঝপথে মরলে?**

::: details উত্তর
Frontier টেকসই জায়গায় (queue বা database), ack পাতা জমার **পরে**। একই পাতা দুবার এলে ক্ষতি নেই।
:::

**৩. শুধু ১০টি নির্দিষ্ট site হলে?**

::: details উত্তর
এত কিছু লাগবে না। একটি রাতের job, আর আগে দেখুন তাঁদের API বা sitemap আছে কি না।
:::

## হাতে-কলমে

`Frontier`-এ host-এর সীমা যোগ করুন যাতে লাইন ফুরিয়ে আবার শুরু হলেও বিরতি বজায় থাকে।

::: details সমাধান
```python
class Polite(Frontier):
    def __init__(self, delay=1.0):
        super().__init__(delay)
        self.free_at = {}
    def add(self, url, depth=0):
        host, known = urlsplit(url).netloc, len(self.ready)
        super().add(url, depth)
        if len(self.ready) > known:
            self.ready.remove((0.0, host))
            heapq.heapify(self.ready)
            heapq.heappush(self.ready, (self.free_at.get(host, 0.0), host))
    def next(self, now):
        item = super().next(now)
        if item:
            self.free_at[urlsplit(item[1]).netloc] = item[0] + self.delay
        return item

p = Polite(delay=5)
p.add("https://a.example/1")
print(p.next(0))
p.add("https://a.example/2")
print(p.next(0.5))
```

```text [আউটপুট]
(0, 'https://a.example/1', 0)
(5, 'https://a.example/2', 0)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- সাধারণ queue কেন অভদ্র?
- তিন রকম "একই পাতা" কী কী?
- Calendar-এর ফাঁদ কীভাবে এড়াবেন?
