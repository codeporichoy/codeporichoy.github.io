# 🛠 Part 7: Project ও Revision

সবচেয়ে বাস্তব Part-এর project: একটি **নির্ভরযোগ্য client**, যেটি একটি খেয়ালি service-কে ডাকে, আর যা-ই ঘটুক নিজে দাঁড়িয়ে থাকে। তারপর তাকে ইচ্ছা করে ভাঙব।

## Project: যে ভেঙে পড়ে না

### ধাপ ১: একটি খেয়ালি service

```python
import random
from collections import Counter

class Clock:
    now = 0.0

class SmsProvider:
    def __init__(self, clock, seed=4):
        self.clock, self.rng = clock, random.Random(seed)
        self.mode, self.calls, self.sent = "healthy", 0, set()
    def send(self, key, timeout):
        self.calls += 1
        takes = 30.0 if self.mode == "slow" else 0.05
        if takes > timeout:
            self.clock.now += timeout
            raise TimeoutError
        self.clock.now += takes
        if self.mode == "down" or (self.mode == "flaky" and self.rng.random() < 0.3):
            raise ConnectionError
        self.sent.add(key)
        return "sent"
```

`sent` একটি set, তাই একই key দুবার এলেও SMS একটিই ([অধ্যায় ১১](./idempotency))।

### ধাপ ২: আমাদের client

```python
class Resilient:
    def __init__(self, service, clock, metrics):
        self.service, self.clock, self.metrics = service, clock, metrics
        self.rng, self.failures, self.open_until = random.Random(9), 0, 0.0
        self.later = []

    def send(self, key, tries=3, timeout=1.0):
        if self.clock.now < self.open_until:
            self.metrics["short-circuit"] += 1
            return self.fallback(key)
        for attempt in range(tries):
            try:
                result = self.service.send(key, timeout)
                self.failures = 0
                self.metrics["ok"] += 1
                return result
            except (TimeoutError, ConnectionError) as error:
                self.metrics[type(error).__name__] += 1
                self.failures += 1
                if self.failures >= 5:
                    self.open_until = self.clock.now + 30
                    self.metrics["opened"] += 1
                    break
                self.clock.now += self.rng.uniform(0, 0.1 * 2 ** attempt)
        return self.fallback(key)

    def fallback(self, key):
        self.later.append(key)
        return "saved for later"

    def drain(self):
        waiting, self.later = self.later, []
        for key in waiting:
            self.send(key)
```

### ধাপ ৩: একে একে ভাঙি

```python
def day(mode, orders=100):
    clock, metrics = Clock(), Counter()
    provider = SmsProvider(clock)
    client = Resilient(provider, clock, metrics)
    provider.mode = mode
    for n in range(orders):
        client.send(f"order{n}")
        clock.now += 0.1
    trouble = clock.now
    provider.mode = "healthy"
    clock.now += 60
    client.drain()
    return f"{mode:8} took {trouble:5.0f} s, provider got {provider.calls:3} calls, delivered {len(provider.sent)}", dict(metrics)

for mode in ("healthy", "flaky", "down", "slow"):
    line, metrics = day(mode)
    print(line)
    print("        ", metrics)
```

```text [আউটপুট]
healthy  took    15 s, provider got 100 calls, delivered 100
         {'ok': 100}
flaky    took    20 s, provider got 152 calls, delivered 100
         {'ConnectionError': 52, 'ok': 100, 'opened': 1, 'short-circuit': 13}
down     took    11 s, provider got 105 calls, delivered 100
         {'ConnectionError': 5, 'opened': 1, 'short-circuit': 98, 'ok': 100}
slow     took    15 s, provider got 105 calls, delivered 100
         {'TimeoutError': 5, 'opened': 1, 'short-circuit': 98, 'ok': 100}
```

প্রতিটি সারিতে শেষ সংখ্যাটি ১০০: **একটি SMS-ও হারায়নি**, দুবারও যায়নি। আর `slow` দিনে, timeout আর breaker না থাকলে লাগত ১০০ × ৩০ = ৩০০০ সেকেন্ড।

### ধাপ ৪: Alert কখন বাজবে?

```python
def burn(metrics, slo=0.99):
    good = metrics.get("ok", 0)
    bad = sum(v for k, v in metrics.items() if k in ("TimeoutError", "ConnectionError", "short-circuit"))
    return (bad / (good + bad)) / (1 - slo)

for mode in ("healthy", "flaky", "down"):
    clock, metrics = Clock(), Counter()
    provider = SmsProvider(clock)
    provider.mode = mode
    client = Resilient(provider, clock, metrics)
    for n in range(200):
        client.send(f"o{n}")
    rate = burn(metrics)
    print(f"{mode:8} burn rate {rate:5.1f} ->", "WAKE" if rate > 40 else "ticket" if rate > 1 else "sleep")
```

```text [আউটপুট]
healthy  burn rate   0.0 -> sleep
flaky    burn rate  67.1 -> WAKE
down     burn rate 100.0 -> WAKE
```

### নিজে বাড়ান

- `metrics`-এ histogram যোগ করুন, p99 দেখান।
- `drain`-এর সময়ও breaker খুলে গেলে কী হয়? একটি test লিখুন।
- দুটি provider রাখুন: প্রথমটির breaker খোলা থাকলে দ্বিতীয়টি।

## মিশ্র প্রশ্ন

**১. আটজনের দল, একটি app, deploy সপ্তাহে একবার। Microservices?**

::: details উত্তর
না। আগে deploy দিনে কয়েকবার করার মতো test আর pipeline, আর ভেতরে পরিষ্কার module।
:::

**২. Provider-এর SLA ৯৯.৫%, আপনার SLO ৯৯.৯%। কীভাবে সম্ভব?**

::: details উত্তর
তাদের ওপর সরাসরি ভর না করে: queue-তে রেখে পরে পাঠানো, দ্বিতীয় provider, বা তাদের ছাড়াই মূল কাজ শেষ করা।
:::

**৩. Rate limit আছে, তবু password আন্দাজ চলছে, প্রতিবার নতুন IP থেকে।**

::: details উত্তর
শুধু IP ধরে গুনছেন। Account ধরেও গুনুন, আর কয়েকবার ভুলের পরে দেরি বা দ্বিতীয় ধাপ (OTP, passkey)।
:::

**৪. কর্মচারী বরখাস্ত, তাঁর JWT আরও ৭ দিন চলবে। এখন আর ভবিষ্যতে কী?**

::: details উত্তর
এখন: বাতিল তালিকায় token id, বা সবার সই-চাবি বদল (সবাই logout)। ভবিষ্যতে: ১৫ মিনিটের access token, আর server-এ রাখা refresh token।
:::

**৫. Deploy-এর পরে p99 তিনগুণ, error নেই। প্রথম কাজ?**

::: details উত্তর
Rollback। তারপর trace মিলিয়ে কারণ খোঁজা। রক্ত বন্ধ আগে।
:::

**৬. (Part 5 থেকে) দুই region-এ একসাথে একই profile বদলানো হলো। তিনটি উপায় বলুন।**

::: details উত্তর
বাড়ি region (সংঘাতই হবে না), CRDT বা প্রতি ঘরে আলাদা merge, শেষেরটি থাকুক (একটি লেখা হারায়, ছোট জিনিসে চলে)।
:::

**৭. (Part 6 থেকে) SMS queue-তে গেল, worker পাঠিয়ে ack-এর আগে মরল। গ্রাহক কয়টি SMS পান?**

::: details উত্তর
দুটি হতে পারে, যদি provider-কে অর্ডারের id দিয়ে idempotency key না দেন। দিলে একটি।
:::

## রিভিশন

- [ ] কখন microservices নয়, তিন কারণে বলতে পারি
- [ ] Expand-contract-এর ধাপ জানি
- [ ] Circuit breaker-এর ছবি আঁকতে পারি
- [ ] Token bucket চোখ বন্ধ করে লিখতে পারি
- [ ] Error budget হিসাব করতে পারি
- [ ] যেকোনো সিদ্ধান্ত তিন লাইনে লিখতে পারি

এবার বড় ছবি থেকে ভেতরে ঢুকি: [Part 8: Low Level Design](./lld-intro)।
