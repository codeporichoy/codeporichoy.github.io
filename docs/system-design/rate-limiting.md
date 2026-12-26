# ৪২. Rate Limiting: কতটুকু পর্যন্ত

> **এই অধ্যায় শেষে পারবেন:** চারটি rate limit algorithm লিখে তাদের ফাঁক দেখাতে, আর অনেক server-এ একই হিসাব রাখতে।
>
> **আগে জানা দরকার:** [Fault tolerance](./fault-tolerance), [Cache](./caching)

## গল্প দিয়ে শুরু

কেউ একজন মজা করে মিনিটে হাজারবার "অর্ডার" চাপছে। আরেকজন অন্যের password আন্দাজ করছে, সেকেন্ডে ৫০টি। তৃতীয়জন নির্দোষ: তাঁর লেখা script-এ একটি `while True`।

তিনজনের জন্যই এক নোটিস: **"প্রতি জনে মিনিটে ৬০টি পর্যন্ত।"** বাকিরা যেন নির্বিঘ্নে চা পান।

## সহজ করে ভাবুন: চার রকম গোনা

| Algorithm | দোকানে | দোষ |
| --- | --- | --- |
| Fixed window | প্রতি ঘড়ির মিনিটে ৬০ | সীমানায় দ্বিগুণ ঢোকে |
| Sliding log | প্রতিটি সময় লিখে রাখা | অনেক memory |
| Sliding counter | দুই মিনিটের মেশানো আন্দাজ | সামান্য ভুল |
| **Token bucket** | ঝুড়িতে টিকিট জমে, প্রতি কাজে একটি | সবচেয়ে চেনা, প্রায় দোষ নেই |

## কোডে দেখি

### ১. Fixed window আর তার ফাঁক

```python
from collections import Counter, deque

class FixedWindow:
    def __init__(self, limit, window=60):
        self.limit, self.window, self.counts = limit, window, Counter()
    def allow(self, user, now):
        key = (user, now // self.window)
        self.counts[key] += 1
        return self.counts[key] <= self.limit

fw = FixedWindow(limit=60)
passed = sum(fw.allow("x", 59) for _ in range(100)) + sum(fw.allow("x", 60) for _ in range(100))
print("in two seconds:", passed, "requests went through, the limit was 60 per minute")
```

```text [আউটপুট]
in two seconds: 120 requests went through, the limit was 60 per minute
```

৫৯ সেকেন্ডে ৬০টি, ৬০ সেকেন্ডে আরও ৬০টি। নিয়ম ভাঙেনি, অথচ দুই সেকেন্ডে দ্বিগুণ।

### ২. Sliding log আর sliding counter

```python
class SlidingLog:
    def __init__(self, limit, window=60):
        self.limit, self.window, self.log = limit, window, {}
    def allow(self, user, now):
        times = self.log.setdefault(user, deque())
        while times and times[0] <= now - self.window:
            times.popleft()
        if len(times) >= self.limit:
            return False
        times.append(now)
        return True

class SlidingCounter(FixedWindow):
    def allow(self, user, now):
        this = now // self.window
        part = 1 - (now % self.window) / self.window
        estimate = self.counts[user, this - 1] * part + self.counts[user, this]
        if estimate >= self.limit:
            return False
        self.counts[user, this] += 1
        return True

for limiter in (SlidingLog(60), SlidingCounter(60)):
    passed = sum(limiter.allow("x", 59) for _ in range(100)) + sum(limiter.allow("x", 60) for _ in range(100))
    print(type(limiter).__name__, "->", passed)
```

```text [আউটপুট]
SlidingLog -> 60
SlidingCounter -> 60
```

Counter-টি আগের মিনিটের গোনার একটি ভাগ ধরে নেয় (যত সময় গড়ায়, তত কম)। মাত্র দুটি সংখ্যা, প্রায় নিখুঁত, তাই বড় system-এ জনপ্রিয়।

### ৩. Token bucket

ঝুড়িতে সর্বোচ্চ `burst` টিকিট। প্রতি সেকেন্ডে `rate`টি নতুন পড়ে। কাজ করতে একটি লাগে।

```python
class TokenBucket:
    def __init__(self, rate, burst):
        self.rate, self.burst, self.users = rate, burst, {}
    def allow(self, user, now, cost=1):
        tokens, last = self.users.get(user, (self.burst, now))
        tokens = min(self.burst, tokens + (now - last) * self.rate)
        ok = tokens >= cost
        self.users[user] = (tokens - cost if ok else tokens, now)
        return ok

bucket = TokenBucket(rate=1, burst=10)
for now in (0, 5, 60):
    print(f"at {now:2} s, 20 tries: {sum(bucket.allow('mitu', now) for _ in range(20))} pass")
```

```text [আউটপুট]
at  0 s, 20 tries: 10 pass
at  5 s, 20 tries: 5 pass
at 60 s, 20 tries: 10 pass
```

মানুষ স্বভাবতই থেমে থেমে কাজ করে: page খুললে একসাথে দশটি ডাক, তারপর চুপ। Token bucket সেই ঝাঁকটুকু মানে, কিন্তু টানা অত্যাচার নয়। `cost` দিয়ে ভারী কাজে বেশি টিকিটও নেওয়া যায়। AWS, Stripe এই ধরনটি ব্যবহার করে।

কাছের আত্মীয় **leaky bucket**: যত দ্রুতই ঢালুন, নিচের ফুটো দিয়ে সমান গতিতে পড়ে। পেছনের দুর্বল system-কে বাঁচাতে ভালো।

### ৪. অনেক server: গোনা কোথায় থাকবে

```python
servers = [TokenBucket(rate=1, burst=10) for _ in range(4)]
passed = sum(servers[n % 4].allow("mitu", 0) for n in range(100))
print("4 servers counting alone:", passed, "pass instead of 10")

shared = TokenBucket(rate=1, burst=10)
print("one shared counter      :", sum(shared.allow("mitu", 0) for _ in range(100)))
```

```text [আউটপুট]
4 servers counting alone: 40 pass instead of 10
one shared counter      : 10
```

গোনা রাখুন Redis-এ, চাবি user ধরে। একটি সাবধানতা: পড়া, হিসাব, লেখা **এক ধাপে** হতে হবে, নাহলে দুই server একসাথে শেষ টিকিটটি নেবে। Redis-এ এর জন্য ছোট Lua script:

```lua
local data = redis.call('HMGET', KEYS[1], 'tokens', 'last')
local rate, burst, now = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
local tokens = tonumber(data[1]) or burst
local last = tonumber(data[2]) or now
tokens = math.min(burst, tokens + (now - last) * rate)
local ok = tokens >= 1
if ok then tokens = tokens - 1 end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'last', now)
redis.call('EXPIRE', KEYS[1], math.ceil(burst / rate) * 2)
return ok and 1 or 0
```

খুব বড় ভিড়ে প্রতি request-এ Redis-ও দামি। তখন প্রতিটি server একসাথে কয়েকটি টিকিট তুলে নিজের কাছে রাখে। একটু এদিক-ওদিক হয়, গতি অনেক বাড়ে।

### ৫. ভদ্রভাবে না বলা

```python
def respond(allowed, limit, left, reset):
    headers = {"RateLimit-Limit": limit, "RateLimit-Remaining": left, "RateLimit-Reset": reset}
    if allowed:
        return 200, headers
    return 429, {**headers, "Retry-After": reset}

print(respond(True, 60, 12, 30))
print(respond(False, 60, 0, 30))
```

```text [আউটপুট]
(200, {'RateLimit-Limit': 60, 'RateLimit-Remaining': 12, 'RateLimit-Reset': 30})
(429, {'RateLimit-Limit': 60, 'RateLimit-Remaining': 0, 'RateLimit-Reset': 30, 'Retry-After': 30})
```

(`RateLimit-*` নামগুলো সেবা ভেদে একটু আলাদা।) `Retry-After` না দিলে client সাথে সাথে আবার আসে, আপনি নিজেই ভিড় বানালেন।

## কাকে ধরে গুনবেন

| ধরে | ভালো | সমস্যা |
| --- | --- | --- |
| IP | Login ছাড়াও চলে | এক অফিসের ৫০০ জন এক IP, আর আক্রমণকারীর হাজার IP |
| User বা API key | ন্যায্য | আগে চিনতে হয় |
| **IP + account** | Login-এ সবচেয়ে ভালো | দুটি গোনা রাখতে হয় |

Login-এ আলাদা কড়া নিয়ম (১৫ মিনিটে ৫ বার), সাধারণ পড়ায় ঢিলা। আর Redis বন্ধ থাকলে? সাধারণ API-তে ঢুকতে দিন (**fail open**), login আর payment-এ আটকান (**fail closed**)।

## বলুন তো, কোন algorithm?

(ক) API-র দাম: মাসে ১০ লাখ ডাক। (খ) সাধারণ mobile app-এর API। (গ) পেছনের পুরোনো ব্যাংক system সেকেন্ডে ঠিক ৫০-ই পারে। (ঘ) Login-এ ভুল password।

::: details উত্তর দেখুন
ক: fixed window, মাসের শুরুতে শূন্য; সীমানার ফাঁক এখানে তুচ্ছ। খ: **token bucket**, ঝাঁক মানে। গ: **leaky bucket** বা queue, সমান গতি। ঘ: sliding log, সংখ্যা ছোট তাই memory-ও ছোট, আর হিসাব নিখুঁত।
:::

## সাধারণ ভুল

**১. `X-Forwarded-For`-এর প্রথম মানকে বিশ্বাস।** যে কেউ যা খুশি পাঠাতে পারে, প্রতিবার নতুন "IP"। শুধু নিজের proxy-র বসানো অংশটুকু নিন।

**২. শুধু app-এর ভেতরে সীমা।** বড় আক্রমণ app পর্যন্ত পৌঁছালেই ক্ষতি। CDN বা gateway-তেও একটি মোটা সীমা রাখুন।

**৩. ভেতরের service-দের সীমা না দেওয়া।** সবচেয়ে বড় "আক্রমণ" প্রায়ই নিজেদের একটি ভুল loop।

## পাঁচ লাইনে সারাংশ

1. Fixed window সরল, কিন্তু সীমানায় দ্বিগুণ।
2. Token bucket ঝাঁক মানে, টানা চাপ মানে না।
3. অনেক server-এ গোনা এক জায়গায়, এক ধাপে।
4. 429 + Retry-After।
5. Login-এ IP আর account, দুটো ধরেই।

## নিজেকে যাচাই করুন

**১. DDoS কি এতে আটকায়?**

::: details উত্তর
ছোটগুলো। হাজার হাজার IP-র বড় আক্রমণ CDN বা network-এর স্তরে সামলাতে হয়।
:::

**২. Throttling আর rate limit?**

::: details উত্তর
প্রায় এক। Throttling-এ কখনো ফেরত না দিয়ে ধীর করা হয়।
:::

**৩. Interview-তে "design a rate limiter" বললে?**

::: details উত্তর
এই অধ্যায়টিই উত্তর: কাকে ধরে, কোন algorithm, গোনা কোথায়, এক ধাপে, Redis পড়লে কী, কী ফেরত। শেষে প্রতিটি নিয়মের config আলাদা রাখার কথা বলুন।
:::

## হাতে-কলমে

দুই স্তরের সীমা লিখুন: প্রতি user-এর সেকেন্ডে ২টি (ঝাঁক ৫), আর পুরো system-এর ঝাঁক ৮। দুই user ৬ বার করে চাইলে কে কত পায়?

::: details সমাধান
```python
per_user, whole = TokenBucket(2, 5), TokenBucket(100, 8)

def allow(user, now):
    if not per_user.allow(user, now):
        return "user limit"
    return "ok" if whole.allow("all", now) else "system limit"

for user in ("mitu", "bhola"):
    print(user, Counter(allow(user, 0) for _ in range(6)))
```

```text [আউটপুট]
mitu Counter({'ok': 5, 'user limit': 1})
bhola Counter({'ok': 3, 'system limit': 2, 'user limit': 1})
```

ভোলা নিজের সীমার মধ্যে থেকেও আটকেছেন, কারণ মিতু মোট ঝুড়ি প্রায় খালি করেছে। ন্যায্যতা চাইলে মোট সীমা অনেক বড় রাখুন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Fixed window-র ফাঁক কোথায়?
- Token bucket-এর দুটি সংখ্যা কী বোঝায়?
- Redis বন্ধ থাকলে login-এ কী করবেন?
