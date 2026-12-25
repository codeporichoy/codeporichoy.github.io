# ৩৯. Monolith না Microservices

> **এই অধ্যায় শেষে পারবেন:** একটি app কখন ভাঙা উচিত, কখন নয়, তা কারণসহ বলতে, আর ভাঙলে কোন দাগে ভাঙবেন ঠিক করতে।
>
> **আগে জানা দরকার:** [Proxy ও gateway](./proxy-gateway), [Event-driven](./event-driven)

## গল্প দিয়ে শুরু

রিনার এক রান্নাঘরে চা, নাস্তা, মিষ্টি সব। করিম চুলা সারাতে গেলে মিষ্টিও বন্ধ। বন্ধু বললেন, "তিনটি আলাদা রান্নাঘর করো, বড় কোম্পানিরা তা-ই করে।"

করলেন। এখন সিঙ্গারার আলু এক রান্নাঘরে, তেল আরেকটিতে। প্রতি অর্ডারে তিনটি ফোন। ফোন ব্যস্ত থাকলে সিঙ্গারা নেই। তিনজন রাঁধুনির জায়গায় লাগছে নয়জন। আর তাঁরা মোট তিনজনই ছিলেন।

Microservices বড় দলের **মানুষের** সমস্যা সারায়। দল ছোট হলে সেটি শুধু নতুন সমস্যা আনে।

## সহজ করে ভাবুন: এক বাড়ি, না পাড়া

| | Monolith | Microservices |
| --- | --- | --- |
| কেমন | এক বাড়ি, অনেক ঘর | অনেক বাড়ি, মাঝে রাস্তা |
| ডাক | Function call, কখনো হারায় না | Network, হারায়, দেরি করে |
| Deploy | একসাথে | আলাদা আলাদা |
| Transaction | এক `COMMIT` | [Saga](./distributed-transactions) |
| একটি অংশ মরলে | প্রায়ই সব | বাকিরা চলতে পারে, যদি যত্নে বানানো হয় |
| Debug | এক stack trace | [দশ service-এর log](./observability) |
| দল | ১ থেকে কয়েক ডজন | অনেক স্বাধীন দল |

## কোডে দেখি

### ১. রাস্তার দাম

```python
def success(services, each=0.999):
    return each ** services

def latency(services, hop_ms=2, work_ms=5):
    return services * (hop_ms + work_ms)

for n in (1, 5, 20):
    print(f"{n:2} services in a row: {success(n):.1%} succeed, {latency(n)} ms, one process: {n * 5} ms")
```

```text [আউটপুট]
 1 services in a row: 99.9% succeed, 7 ms, one process: 5 ms
 5 services in a row: 99.5% succeed, 35 ms, one process: 25 ms
20 services in a row: 98.0% succeed, 140 ms, one process: 100 ms
```

প্রতিটি ভাগে সামান্য দেরি আর সামান্য ব্যর্থতা যোগ হয়। বিশটিতে সেটি আর সামান্য নয়।

### ২. মাঝের পথ: modular monolith

এক program, কিন্তু ভেতরে দেয়াল। এক module অন্যটির টেবিলে হাত দেয় না, শুধু দরজা দিয়ে কথা বলে:

```python
class Menu:
    def __init__(self):
        self._prices = {"tea": 10, "samosa": 12}
    def price(self, item):
        return self._prices[item]

class Orders:
    def __init__(self, menu):
        self._menu, self._orders = menu, []
    def create(self, item, qty):
        self._orders.append((item, qty, self._menu.price(item) * qty))
        return self._orders[-1]

print(Orders(Menu()).create("tea", 3))
```

```text [আউটপুট]
('tea', 3, 30)
```

`Orders` শুধু `price()` জানে, `_prices` নয়। একদিন সত্যিই ভাঙতে হলে `Menu`-র জায়গায় একই method-ওয়ালা একটি HTTP client বসবে, `Orders` টেরও পাবে না। নতুন app-এর জন্য **এটিই ডিফল্ট পরামর্শ**।

### ৩. ভাঙলে কোন দাগে

দাগ টানুন **ব্যবসার ভাষায়**, প্রযুক্তির নয়। অর্ডার, Payment, Delivery: ভালো। "Database service", "Validation service": খারাপ, কারণ প্রতিটি কাজে সবগুলো লাগবে।

একটি সহজ পরীক্ষা, কারা একসাথে বদলায়:

```python
from collections import Counter
from itertools import combinations

commits = [
    {"orders", "cart"}, {"orders", "cart"}, {"payment"}, {"cart", "orders", "payment"},
    {"menu"}, {"payment"}, {"orders", "cart"}, {"menu"}, {"delivery"},
]
together = Counter(pair for c in commits for pair in combinations(sorted(c), 2))
for pair, count in together.most_common(3):
    print(pair, count)
```

```text [আউটপুট]
('cart', 'orders') 4
('cart', 'payment') 1
('orders', 'payment') 1
```

`cart` আর `orders` প্রায় সব সময় একসাথে বদলায়, ওদের আলাদা করলে প্রতিটি কাজে দুটি deploy। `menu` একা বদলায়, সেটি আলাদা হতে পারে। নিজের repo-র ইতিহাস দিয়ে এই গোনাটি করে দেখুন।

### ৪. প্রতিটির নিজের database

দুই service এক টেবিল ভাগ করলে তারা আসলে একটিই service, শুধু দুই জায়গায় লেখা। একজন কলাম বদলালে অন্যজন ভাঙে। তাই নিয়ম: **ডেটার মালিক একজন, বাকিরা জিজ্ঞেস করে বা খবর শোনে।**

```python
class PaymentService:
    def __init__(self):
        self.names = {}
    def on_user_changed(self, event):
        self.names[event["id"]] = event["name"]
    def receipt(self, user_id):
        return f"paid by {self.names[user_id]}"

payments = PaymentService()
payments.on_user_changed({"id": 7, "name": "Mitu"})
print(payments.receipt(7), "(the user service can be down now)")
```

```text [আউটপুট]
paid by Mitu (the user service can be down now)
```

নিজের কাছে একটু copy রাখায় অন্যজন ঘুমালেও কাজ চলে। দাম: copy একটু বাসি।

### ৫. সরাসরি ডাক, না খবর

```mermaid
flowchart LR
  subgraph S[সরাসরি: সবাইকে জেগে থাকতে হয়]
    O1[Orders] --> P1[Payment] --> N1[SMS]
  end
  subgraph E[খবর: যে যার সময়ে]
    O2[Orders] --> Q[[Events]]
    Q --> P2[Payment]
    Q --> N2[SMS]
  end
```

উত্তর এখনই লাগলে সরাসরি (gRPC, REST), সাথে timeout। না লাগলে event। এক request-এ পাঁচটির বেশি পরপর সরাসরি ডাক দেখলে দাগ ভুল জায়গায় টানা হয়েছে।

## কখন সত্যিই ভাঙবেন

অন্তত একটি থাকলে ভাবুন:

- দশটি দল এক repo-তে একে অন্যের deploy আটকাচ্ছে
- একটি অংশের চাহিদা একদম আলাদা (ভিডিও বদলাতে GPU, বাকি সব সাধারণ)
- একটি অংশের ভুল বাকিদের মারছে, অথচ সেটি কম জরুরি
- আইন বা নিরাপত্তায় আলাদা রাখতে হবে (card-এর তথ্য)

"Netflix করে" তালিকায় নেই। আর প্রস্তুতি: স্বয়ংক্রিয় deploy, এক জায়গায় log, tracing। এগুলো ছাড়া ভাঙলে অন্ধকারে ভাঙা।

## বলুন তো, কী পরামর্শ দেবেন?

চারজনের startup, নতুন খাবার delivery app, এখনো একজন গ্রাহকও নেই। তাঁরা ৯টি service এঁকেছেন।

::: details উত্তর দেখুন
Modular monolith, একটি PostgreSQL। কারণ: এখনো জানাই নেই কোন feature টিকবে, তাই দাগ কোথায় হবে তা-ও অজানা, আর ভুল দাগ সরানো service-এ খুব দামি, module-এ সস্তা। চারজনে ৯টি deploy, ৯টি alert সামলানোর সময়ও নেই। কয়েক হাজার অর্ডারের পরে, মাপ দেখে, হয়তো একটি আলাদা হবে।
:::

## সাধারণ ভুল

**১. **Distributed monolith।**** আলাদা service, কিন্তু সবাইকে একসাথে deploy করতে হয়। দুই জগতের খারাপটুকু একসাথে।

**২. প্রতিটি টেবিলে একটি service।** একটি পর্দা আঁকতে ১৫টি ডাক। দাগ হোক কাজ ধরে।

**৩. ভাগ করা "common" library-তে ব্যবসার নিয়ম।** একটি বদলে সবাইকে নতুন করে deploy। সেখানে শুধু log, tracing-এর মতো নিরীহ জিনিস।

## পাঁচ লাইনে সারাংশ

1. Microservices মানুষের দলের সমস্যা সারায়।
2. প্রতিটি রাস্তায় দেরি আর ব্যর্থতা যোগ হয়।
3. শুরু modular monolith দিয়ে।
4. দাগ ব্যবসার ভাষায়, যারা একসাথে বদলায় তারা একসাথে।
5. ডেটার মালিক একজন।

## নিজেকে যাচাই করুন

**১. Monolith কি scale করে না?**

::: details উত্তর
করে। দশটি copy load balancer-এর পেছনে চালানো যায়। Shopify, Stack Overflow দীর্ঘদিন এভাবেই বিশাল।
:::

**২. কত ছোট হলে "micro"?**

::: details উত্তর
লাইন গুনে নয়। একটি দল পুরোটা মাথায় রাখতে পারে আর একা deploy করতে পারে, এমন।
:::

**৩. Service-রা একে অন্যকে খুঁজে পায় কীভাবে?**

::: details উত্তর
Service discovery: Kubernetes-এ নাম ধরে DNS, অন্যত্র Consul। নতুন copy উঠলে নিজে নাম লেখায়।
:::

## হাতে-কলমে

নিজের একটি project-এ (বা কোনো open source-এ) `git log` থেকে গত ২০০ commit-এ কোন দুই folder সবচেয়ে বেশি একসাথে বদলেছে বের করুন।

::: details সমাধান
```bash
git log -200 --name-only --pretty=format:"--" | awk -F/ '/^--/{for(a in s)for(b in s)if(a<b)c[a" + "b]++;delete s;next} NF>1{s[$1"/"$2]=1} END{for(k in c)print c[k],k}' | sort -rn | head
```

ওপরের জোড়াগুলো আলাদা service করলে সবচেয়ে বেশি কষ্ট। যারা তালিকায় নেই, তারাই আলাদা হওয়ার প্রার্থী।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন রান্নাঘরের গল্পে কী কী দাম দিতে হলো?
- Modular monolith কী দেয়?
- Distributed monolith চিনবেন কীভাবে?
