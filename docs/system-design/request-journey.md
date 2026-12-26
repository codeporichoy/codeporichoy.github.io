# ২. একটি Request-এর যাত্রা

> **এই অধ্যায় শেষে পারবেন:** Browser-এ ঠিকানা লিখে Enter চাপার পর কী কী ঘটে তা ক্রমে বলতে, আর কোন ধাপে কত সময় যায় দেখাতে।
>
> **আগে জানা দরকার:** [System design কী](./intro)

## গল্প দিয়ে শুরু

মিতু `rinatea.com` লিখে Enter চাপল। আধা সেকেন্ড পরে মেনু দেখা গেল। এই আধা সেকেন্ডে তার request ঢাকা থেকে সিঙ্গাপুর ঘুরে এসেছে, তিনবার হাত মিলিয়েছে, একবার তালা লাগিয়েছে, আর অন্তত চারটি computer-এর সাথে কথা বলেছে।

Interview-এর সবচেয়ে পুরোনো প্রশ্নও এটিই: **"Enter চাপলে কী হয়?"**

## সহজ করে ভাবুন: চিঠি পাঠানো

| চিঠি | Request |
| --- | --- |
| নাম থেকে ঠিকানা খোঁজা | DNS: `rinatea.com` → `203.0.113.10` |
| "লাইনে আছেন?" "আছি" | TCP handshake |
| খাম সিল করা | TLS: কেউ মাঝপথে পড়তে পারবে না |
| চিঠি দেওয়া | HTTP request |
| উত্তর | HTTP response |

```mermaid
sequenceDiagram
  participant B as Browser
  participant D as DNS
  participant L as Load balancer
  participant A as App
  participant DB as Database
  B->>D: rinatea.com কোথায়?
  D-->>B: 203.0.113.10
  B->>L: TCP + TLS হাত মেলানো
  B->>L: GET /menu
  L->>A: GET /menu
  A->>DB: SELECT ...
  DB-->>A: ২০টি সারি
  A-->>B: JSON / HTML
```

## কোডে দেখি

### ১. DNS: নামের ফোনবই

নাম খোঁজা হয় ধাপে ধাপে, আর প্রতি ধাপে মনে রাখা হয়:

```python
class Resolver:
    def __init__(self):
        self.cache = {}
        self.now = 0

    def lookup(self, name):
        ip, expires = self.cache.get(name, (None, -1))
        if self.now < expires:
            return ip, ["cache"]
        steps = ["root: ask .com", "com: ask ns.rinatea.com", "ns.rinatea.com: 203.0.113.10"]
        self.cache[name] = ("203.0.113.10", self.now + 300)
        return "203.0.113.10", steps

dns = Resolver()
print(dns.lookup("rinatea.com"))
print(dns.lookup("rinatea.com"))
dns.now = 301
print(len(dns.lookup("rinatea.com")[1]), "steps again after the TTL")
```

```text [আউটপুট]
('203.0.113.10', ['root: ask .com', 'com: ask ns.rinatea.com', 'ns.rinatea.com: 203.0.113.10'])
('203.0.113.10', ['cache'])
3 steps again after the TTL
```

৩০০ সেকেন্ডের মেয়াদটির নাম **TTL**। এর ফল design-এ টের পাওয়া যায়: server বদলে DNS পাল্টালেও কিছু মানুষ মেয়াদ শেষ না হওয়া পর্যন্ত পুরোনো ঠিকানায় যাবেন। তাই বড় বদলের আগের দিন TTL কমিয়ে রাখা হয়।

### ২. সময় যায় কোথায়

ঢাকা থেকে সিঙ্গাপুরে গিয়ে ফিরতে ধরুন ৫০ ms। একে বলে **RTT** (round trip time)।

```python
RTT = 50

def first_visit(rtt, dns=20, server=30):
    return {"dns": dns, "tcp": rtt, "tls 1.3": rtt, "request": rtt + server}

def show(title, steps):
    print(f"{title}: {sum(steps.values())} ms", steps)

show("first visit ", first_visit(RTT))
show("same connection", {"request": RTT + 30})
show("server nearby", first_visit(5))
```

```text [আউটপুট]
first visit : 200 ms {'dns': 20, 'tcp': 50, 'tls 1.3': 50, 'request': 80}
same connection: 80 ms {'request': 80}
server nearby: 65 ms {'dns': 20, 'tcp': 5, 'tls 1.3': 5, 'request': 35}
```

দেখার মতো দুটি জিনিস:

- Server-এর নিজের কাজ মাত্র ৩০ ms। বাকিটা **রাস্তায়**। Code দ্বিগুণ দ্রুত করলে বাঁচে ১৫ ms, server কাছে আনলে ১৩৫।
- দ্বিতীয় request-এ আগের connection আবার ব্যবহার করলে (keep-alive) হাত মেলানো লাগে না।

এই দুটি পর্যবেক্ষণ থেকেই জন্ম [CDN](./cdn) আর connection pool-এর।

### ৩. App server-এর ভেতরে

Request পৌঁছানোর পরে সাধারণত এই ক্রম:

1. **Load balancer** একটি সুস্থ server বাছে
2. **App** দেখে কে এসেছেন (auth), অনুমতি আছে কি না
3. **Cache**-এ আছে? থাকলে সেখান থেকেই উত্তর
4. না থাকলে **database**, তারপর cache-এ রেখে দেয়
5. ধীর কাজ (email, ছবি ছোট করা) **queue**-তে ফেলে সাথে সাথে উত্তর দেয়

### ৪. Process, thread, আর একসাথে অনেকজন

এক server একসাথে হাজার মানুষ সামলায় কীভাবে? কারণ বেশির ভাগ সময় সে **অপেক্ষা** করে, database-এর জন্য। অপেক্ষার সময়ে অন্যজনের কাজ করা যায়।

```python
import asyncio, time

async def handle(user):
    await asyncio.sleep(0.05)
    return user

async def main():
    start = time.perf_counter()
    await asyncio.gather(*(handle(n) for n in range(100)))
    return time.perf_counter() - start

took = asyncio.run(main())
print("100 requests of 50 ms, one by one: 5000 ms")
print("together under 1000 ms:", took < 1)
```

```text [আউটপুট]
100 requests of 50 ms, one by one: 5000 ms
together under 1000 ms: True
```

- **Process:** আলাদা রান্নাঘর, নিজের memory। একটি পুড়লে অন্যটি বাঁচে, কিন্তু দামি।
- **Thread:** এক রান্নাঘরে কয়েকজন রাঁধুনি। দ্রুত, কিন্তু একই ছুরি নিয়ে টানাটানি ([অধ্যায় ৫২](./lld-concurrency))।
- **Async:** এক রাঁধুনি, ভাত বসিয়ে ডাল কাটেন। অপেক্ষার কাজে সেরা, ভারী হিসাবে নয়।

## বলুন তো, কয়টি RTT?

RTT ১০০ ms। প্রথমবার HTTPS page খুলতে (DNS জানা, TLS 1.3, server সময় ০) কত, আর একই connection-এ পরের তিনটি request একটির পর একটি করলে মোট কত?

```python
first = 3 * 100
print("first:", first, "ms, all four:", first + 3 * 100, "ms")
```

::: details উত্তর দেখুন
```text [আউটপুট]
first: 300 ms, all four: 600 ms
```

প্রথমটিতে TCP ১, TLS ১, request ১ = ৩ RTT। পরের প্রতিটি ১ RTT। তিনটি একসাথে পাঠালে মোট ৪০০-তেই হতো। **যাতায়াতের সংখ্যা কমানোই** দূরের মানুষের জন্য সবচেয়ে বড় উন্নতি।
:::

## সাধারণ ভুল

**১. সময়ের সবটুকু দোষ code-এর ঘাড়ে দেওয়া।** আগে মাপুন: কত রাস্তায়, কত database-এ, কত code-এ। Browser-এর Network tab সেটি দেখায়।

**২. এক page বানাতে ৩০টি ছোট API call।** প্রতিটিতে যাতায়াত। একসাথে আনুন, বা একটি endpoint-এ মেলান।

**৩. DNS বদলালেই সবাই সাথে সাথে নতুন server-এ যাবে ভাবা।** TTL শেষ না হওয়া পর্যন্ত পুরোনোটিও চালু রাখুন।

## পাঁচ লাইনে সারাংশ

1. DNS → TCP → TLS → HTTP → app → database → ফেরত।
2. DNS উত্তর মনে রাখে TTL পর্যন্ত।
3. দূরের মানুষের সময় যায় রাস্তায়, code-এ নয়।
4. Connection আবার ব্যবহার করুন, যাতায়াত কমান।
5. Server বেশির ভাগ সময় অপেক্ষা করে, তাই একসাথে হাজারজন পারে।

## নিজেকে যাচাই করুন

**১. TLS 1.2 আর 1.3-এর একটি তফাত?**

::: details উত্তর
1.2-এ হাত মেলাতে ২ RTT, 1.3-এ ১। আগে দেখা থাকলে 0-RTT-ও সম্ভব।
:::

**২. Load balancer কি DNS-এর কাজ করে?**

::: details উত্তর
না। DNS বলে কোন ঠিকানায় যাবেন, load balancer সেই ঠিকানায় দাঁড়িয়ে ভেতরের server বাছে।
:::

**৩. Thread বেশি দিলেই কি দ্রুত?**

::: details উত্তর
না। প্রতিটির memory লাগে আর বদলাবদলিতে সময় যায়। CPU-র কাজে core-এর বেশি thread-এ লাভ নেই।
:::

## হাতে-কলমে

নিজের computer-এ একটি আসল request-এর ভাগগুলো মাপুন।

::: details সমাধান
```bash
curl -s -o /dev/null -w "dns %{time_namelookup}\ntcp %{time_connect}\ntls %{time_appconnect}\nfirst byte %{time_starttransfer}\ntotal %{time_total}\n" https://codeporichoy.github.io/
```

সংখ্যাগুলো শুরু থেকে জমা হতে থাকে, তাই TLS-এর নিজের সময় = `tls` − `tcp`। `first byte` − `tls` হলো যাতায়াত আর server-এর কাজ।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Enter চাপার পরের ছয় ধাপ বলুন।
- TTL কী, আর server বদলের আগে তাকে কী করবেন?
- Process, thread আর async: রান্নাঘর দিয়ে বোঝান।
