# ৬৪. Notification Service

> **এই অধ্যায় শেষে পারবেন:** Push, SMS ও email পাঠানোর একটি service নকশা করতে, যেখানে OTP কখনো বিজ্ঞাপনের পেছনে আটকায় না, আর কেউ একই খবর দুবার পান না।
>
> **আগে জানা দরকার:** [Message queue](./message-queues), [Fault tolerance](./fault-tolerance)

## গল্প দিয়ে শুরু

রিনার দোকান ঈদের ছাড়ের SMS পাঠাল ২ লাখ মানুষকে। ঠিক তখন মিতু login করতে চাইলেন। OTP এল ৫০ মিনিট পরে, যখন তার মেয়াদ ৪৫ মিনিট আগেই শেষ।

একই রাতে করিমের কাছে "ঈদ মোবারক" এল চারবার, রাত তিনটায়।

তিনটি ভুল এক গল্পে: জরুরি আর অজরুরি এক লাইনে, একই খবর বারবার, আর মানুষের ঘুমের কথা না ভাবা।

## সহজ করে ভাবুন: ডাকঘর

| বাক্স | কী যায় | দেরি চলে? | হারালে? |
| --- | --- | --- | --- |
| লাল | OTP, টাকা কাটার খবর | কয়েক সেকেন্ড | বড় ক্ষতি |
| নীল | অর্ডার রওনা হয়েছে | এক মিনিট | বিরক্তি |
| সাদা | ছাড়, বিজ্ঞাপন | কয়েক ঘণ্টা | কেউ টের পাবে না |

```mermaid
flowchart LR
  O[Order service] --> API[Notification API]
  M[Marketing] --> API
  API --> P{পছন্দ, দুবার?, ঘুমের সময়}
  P --> Q1[[জরুরি]] & Q2[[সাধারণ]] & Q3[[প্রচার]]
  Q1 & Q2 & Q3 --> W[Worker]
  W --> A[APNs / FCM] & S[SMS provider] & E[Email provider]
  A & S & E -.ফলাফল.-> L[(Log)]
```

**মাপ:** দিনে ১ কোটি push, ৫০ লাখ email, ১০ লাখ SMS। গড়ে সেকেন্ডে ~২০০, কিন্তু প্রচারের সময় **এক মিনিটে লাখ লাখ**। তাই মাঝে queue।

## কোডে দেখি

### ১. ফোনে push কীভাবে পৌঁছায়

আপনার server সরাসরি ফোনে পৌঁছাতে পারে না। ফোন সব সময় একটিমাত্র সংযোগ খোলা রাখে, নিজের কোম্পানির সঙ্গে: iPhone-এ Apple-এর **APNs**, Android-এ Google-এর **FCM**। App চালু হলে ফোন একটি **device token** পায়, আপনার server-কে দেয়, আপনি জমিয়ে রাখেন।

- একজন মানুষের অনেক device, তাই আলাদা টেবিল: `devices(user_id, token, platform, seen_at)`।
- App মুছে ফেললে token মরে, পাঠালে "নেই" উত্তর আসে, তখনই মুছুন।
- Push **নিশ্চিত নয়**। ফোন বন্ধ থাকলে পরে, কখনো আসেই না। টাকার খবর শুধু push-এ পাঠাবেন না।

### ২. জরুরি লাইন আলাদা

```python
from collections import deque

def simulate(shared, ads=200_000, per_second=100, otp_every=10):
    urgent, bulk = deque(), deque((0, "ad") for _ in range(ads))
    waits = []
    for now in range(0, 2_600):
        if now % otp_every == 0 and now < 600:
            (bulk if shared else urgent).append((now, "otp"))
        for _ in range(per_second):
            line = urgent or bulk
            if not line:
                break
            came, kind = line.popleft()
            if kind == "otp":
                waits.append(now - came)
    return max(waits)

print("one line      : slowest OTP", simulate(shared=True), "seconds")
print("separate lines: slowest OTP", simulate(shared=False), "seconds")
```

```text [আউটপুট]
one line      : slowest OTP 2000 seconds
separate lines: slowest OTP 0 seconds
```

একই worker, একই গতি। শুধু লাইন আলাদা। **আলাদা worker-ও** রাখুন, আর সম্ভব হলে আলাদা provider account, নাহলে provider-এর সীমায় গিয়ে আবার সবাই এক লাইনে।

### ৩. পাঠানোর আগে চারটি প্রশ্ন

```python
from dataclasses import dataclass

@dataclass
class User:
    id: int
    off: frozenset = frozenset()
    utc_offset: int = 6

class Gate:
    def __init__(self, daily_ads=2):
        self.seen, self.ads_today, self.daily_ads = set(), {}, daily_ads

    def check(self, user, kind, event_id, utc_hour):
        key = (user.id, kind, event_id)
        if key in self.seen:
            return "drop: already sent"
        if kind != "otp" and kind in user.off:
            return "drop: turned off"
        if kind == "ad":
            local = (utc_hour + user.utc_offset) % 24
            if local < 9 or local >= 21:
                return "later: 9 in the morning"
            if self.ads_today.get(user.id, 0) >= self.daily_ads:
                return "drop: enough for today"
            self.ads_today[user.id] = self.ads_today.get(user.id, 0) + 1
        self.seen.add(key)
        return "send"

gate, karim, mitu = Gate(), User(1), User(2, off=frozenset({"ad"}))
print(gate.check(karim, "ad", "eid", utc_hour=21))
print(gate.check(karim, "ad", "eid", utc_hour=5))
print(gate.check(karim, "ad", "eid", utc_hour=6))
print(gate.check(mitu, "ad", "eid", utc_hour=5))
print(gate.check(mitu, "otp", "login-77", utc_hour=21))
```

```text [আউটপুট]
later: 9 in the morning
send
drop: already sent
drop: turned off
send
```

- `(user, kind, event_id)` হলো [idempotency key](./idempotency)। আসলে এটি database-এর unique নিয়ম, বা Redis-এ মেয়াদসহ।
- রাত তিনটার ওষুধ **মানুষের** সময়, server-এর নয়।
- OTP কোনোদিন "বন্ধ" করা যায় না, আর রাতেও যায়।

### ৪. Provider ব্যর্থ হলে

দুই রকম ব্যর্থতা, দুই রকম উত্তর:

```python
class Temporary(Exception): pass
class Permanent(Exception): pass

def deliver(message, providers, tries=3):
    trail = []
    for name, send in providers:
        for attempt in range(1, tries + 1):
            try:
                send(message)
                return trail + [f"{name}: ok"]
            except Permanent as error:
                return trail + [f"{name}: {error}, stop"]
            except Temporary as error:
                trail.append(f"{name}: {error}")
    return trail + ["dead letter queue"]

def broken(message): raise Temporary("503")
def fine(message): pass
def bad_number(message): raise Permanent("no such number")

print(deliver("otp", [("fast-sms", broken), ("backup-sms", fine)], tries=2))
print(deliver("otp", [("fast-sms", bad_number), ("backup-sms", fine)]))
```

```text [আউটপুট]
['fast-sms: 503', 'fast-sms: 503', 'backup-sms: ok']
['fast-sms: no such number, stop']
```

ভুল নম্বরে তিনবার আর দ্বিতীয় provider-এ চেষ্টা মানে শুধু টাকা নষ্ট। সাময়িকে চেষ্টা, মাঝে বাড়তে থাকা বিরতি আর [circuit breaker](./fault-tolerance)।

**একটি সৎ কথা:** provider নিল, কিন্তু উত্তর আসার আগে সংযোগ কাটল। পাঠিয়েছে কি না **জানার উপায় নেই**। আবার পাঠালে দুটি হতে পারে, না পাঠালে শূন্যটি। OTP-তে দুটি ভালো, শূন্য খারাপ। Provider idempotency key নিলে তবেই ঠিক একটি।

### ৫. Template আর ভাষা

Service-গুলো পুরো লেখা পাঠায় না, পাঠায় `{"template": "order_sent", "lang": "bn", "data": {...}}`। লেখা এক জায়গায়, deploy ছাড়াই বদলায়, আর SMS-এ বাংলা লিখলে এক SMS-এ ধরে ৭০ অক্ষর (ইংরেজিতে ১৬০), সেই হিসাবও এক জায়গায়।

## Interviewer-এর পরের প্রশ্ন

- **"এক কোটি মানুষকে একটি খবর?"** API এক কোটি সারি বানাবে না। একটি job, worker-রা user-দের ১০০০ জনের ভাগে নিয়ে queue-তে দেয়। মাঝপথে মরলে শেষ ভাগ থেকে শুরু।
- **"দশজন like দিলেন, দশটি notification?"** একটু অপেক্ষা করে গুটিয়ে নেওয়া: "মিতু ও আরও ৯ জন"।
- **"পৌঁছেছে কি না জানব কীভাবে?"** Provider-এর [webhook](./realtime) থেকে delivered, app থেকে opened। প্রতি provider-এর সফলতার হার মাপুন, হঠাৎ কমলে alert।

## বলুন তো, কেন চারবার?

Worker করিমকে push পাঠায়, তারপর `sent = true` লেখে। Provider ধীর ছিল, worker ৩০ সেকেন্ডের timeout-এ চারবার retry করেছে। পরে দেখা গেল প্রতিবারই provider আসলে পাঠিয়েছিল। কোথায় সারাবেন?

::: details উত্তর দেখুন
Provider-কে প্রতিবার **একই idempotency key** (`user:kind:event`) দিন, যাতে সে নিজেই দ্বিতীয়টি ফেলে দেয়। Provider তা না মানলে অজরুরি খবরে timeout মানে "হয়তো গেছে", তাই আবার পাঠাবেন না। APNs-এ `apns-collapse-id` দিলে ফোনেই নতুনটি পুরোনোটির জায়গা নেয়, চারটি এলেও দেখা যায় একটি।
:::

## সাধারণ ভুল

**১. Request-এর ভেতরেই SMS পাঠানো।** Provider ১০ সেকেন্ড ধীর হলে checkout-ও ১০ সেকেন্ড। Queue-তে দিয়ে ফিরুন।

**২. সব ব্যর্থতায় retry।** মরা token আর ভুল নম্বরে লাখ লাখ অকাজের চেষ্টা, provider আপনাকেই আটকে দেবে।

**৩. Push-এর লেখায় গোপন কথা।** Lock screen-এ সবাই পড়বে। "আপনার রিপোর্ট এসেছে", রিপোর্টটি নয়।

## পাঁচ লাইনে সারাংশ

1. জরুরি, সাধারণ, প্রচার: আলাদা লাইন, আলাদা worker।
2. পাঠানোর আগে: দুবার কি না, চান কি না, ঘুমের সময় কি না।
3. সাময়িক ভুলে retry, স্থায়ীতে থামা।
4. Push যায় APNs আর FCM হয়ে, আর নিশ্চিত নয়।
5. "হয়তো গেছে" অবস্থাটি মেনে নকশা করুন।

## নিজেকে যাচাই করুন

**১. Preference কোথায় দেখবেন, API-তে না worker-এ?**

::: details উত্তর
Worker-এ, পাঠানোর ঠিক আগে। Queue-তে এক ঘণ্টা থাকার মধ্যে মানুষ বন্ধ করে দিতে পারেন।
:::

**২. OTP queue-তে ১০ মিনিট আটকে ছিল। পাঠাবেন?**

::: details উত্তর
না, মেয়াদ শেষ। প্রতিটি message-এ "এর পরে অর্থহীন" সময় দিন, worker দেখে ফেলে দেবে।
:::

**৩. একটি service ভুল করে লাখ SMS পাঠাতে শুরু করলে?**

::: details উত্তর
প্রতি service আর প্রতি ধরনে সীমা, আর হাতে বন্ধ করার সুইচ। SMS-এ টাকা লাগে।
:::

## হাতে-কলমে

Like-এর notification গুটিয়ে নিন: এক post-এ ৬০ সেকেন্ডের মধ্যে যতজন, একটি বার্তা।

::: details সমাধান
```python
def collapse(likes, window=60):
    open_groups, out = {}, []
    for time, post, who in sorted(likes):
        group = open_groups.get(post)
        if group is None or time - group["start"] >= window:
            group = open_groups[post] = {"start": time, "post": post, "who": []}
            out.append(group)
        group["who"].append(who)
    return [f'{g["who"][0]}' + (f' and {len(g["who"]) - 1} more' if len(g["who"]) > 1 else "") + f' liked post {g["post"]}' for g in out]

print(collapse([(0, 7, "mitu"), (5, 7, "karim"), (9, 8, "rina"), (50, 7, "bhola"), (70, 7, "jamal")]))
```

```text [আউটপুট]
['mitu and 2 more liked post 7', 'rina liked post 8', 'jamal liked post 7']
```

দাম: প্রথমজনের খবরও ৬০ সেকেন্ড দেরিতে যায়। আসল app প্রথমটি সঙ্গে সঙ্গে পাঠায়, বাকিগুলো গোটায়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন লাইনের কোনটিতে কী?
- পাঠানোর আগের চারটি প্রশ্ন?
- কোন ব্যর্থতায় retry নয়?
