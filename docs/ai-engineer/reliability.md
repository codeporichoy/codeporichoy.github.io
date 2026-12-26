# ৬. Timeout, retry ও বিকল্প

> **এই অধ্যায় শেষে পারবেন:** এমন app বানাতে যেটি provider ধীর, ব্যস্ত বা বন্ধ থাকলেও ভদ্রভাবে চলে।
>
> **আগে জানা দরকার:** [Exception](/python/), [Streaming](./streaming)

## গল্প দিয়ে শুরু

ঈদের আগের দিন। Provider-এর server ব্যস্ত, প্রতি দশ ডাকের তিনটি ফেরত আসছে। মিতুর code প্রতিটি ব্যর্থতায় **সঙ্গে সঙ্গে** আবার ডাকছিল, থামা ছাড়াই। হাজার গ্রাহক, প্রত্যেকের হয়ে সেকেন্ডে কুড়িবার। Provider মিতুর key-টিই আটকে দিল।

ব্যস্ত দোকানের দরজায় সবাই মিলে ধাক্কা দিলে দরজা তাড়াতাড়ি খোলে না।

## সহজ করে ভাবুন: ফোন ব্যস্ত পেলে

মামাকে ফোন দিলেন, ব্যস্ত। আপনি এক মিনিট পরে দেন, তারপর পাঁচ মিনিট, তারপর message লিখে রাখেন বা মামিকে ফোন দেন। আর নম্বরটিই **ভুল** হলে? হাজারবার দিলেও লাভ নেই।

তিনটি প্রশ্ন: আবার চেষ্টা করলে কি লাভ আছে? কতক্ষণ পরে? কখন অন্য পথ?

## কোন ভুলে কী করবেন

| কী হলো | আবার চেষ্টা? | কেন |
| --- | --- | --- |
| `429` অনেক বেশি ডাক | হ্যাঁ, অপেক্ষা করে | `retry-after` header থাকলে সেটিই মানুন |
| `500`, `503`, সংযোগ ছিঁড়ল | হ্যাঁ | সাময়িক |
| Timeout | এক-দুবার | দাম হয়তো দুবার লাগবে |
| `400` ভুল request, লেখা বেশি লম্বা | **না** | একই ভুল আবার |
| `401` ভুল key | **না**, আপনাকে জানাও | মানুষ ছাড়া সারবে না |
| উত্তর এলো, কিন্তু গড়ন ভুল | একবার, ভুলটি জানিয়ে | [অধ্যায় ১১](./structured-output) |

## কোডে দেখি

### ১. Library নিজেই অনেকটা করে

```python
from llm import client

print("tries again:", client.max_retries, "times")
print("waits up to:", client.timeout.read, "seconds")
patient = client.with_options(timeout=20, max_retries=3)
print("ours:       ", patient.timeout, "seconds,", patient.max_retries, "times")
```

```text [আউটপুট]
tries again: 2 times
waits up to: 600 seconds
ours:        20 seconds, 3 times
```

দশ মিনিট অপেক্ষা একজন chat-এর মানুষের জন্য অর্থহীন। **Timeout নিজে ঠিক করুন**, কাজ দেখে: chat-এ ২০-৩০ সেকেন্ড, রাতের কাজে কয়েক মিনিট।

### ২. ভেতরে কী হয়: পিছিয়ে যাওয়া

```python
import random

def waits(tries, base=1.0, most=20.0, rng=random.Random(4)):
    return [round(rng.uniform(0, min(most, base * 2 ** n)), 1) for n in range(tries)]

print("mitu: ", waits(6))
print("karim:", waits(6))
```

```text [আউটপুট]
mitu:  [0.2, 0.2, 1.6, 1.2, 1.1, 8.0]
karim: [0.9, 1.6, 3.1, 1.8, 8.6, 5.5]
```

প্রতিবার সীমা দ্বিগুণ (**exponential backoff**), আর তার মধ্যে এলোমেলো (**jitter**), যাতে সবাই একই মুহূর্তে আবার না ঝাঁপায়।

### ৩. ভুল চিনে সিদ্ধান্ত

```python
import httpx
import openai

def fake_error(kind, status=None):
    request = httpx.Request("POST", "http://shop.test")
    if status is None:
        return kind(request=request)
    return kind("problem", response=httpx.Response(status, request=request), body=None)

def what_to_do(error):
    if isinstance(error, (openai.RateLimitError, openai.APIConnectionError, openai.InternalServerError)):
        return "try again later"
    if isinstance(error, openai.AuthenticationError):
        return "stop and wake up the owner"
    return "our request is wrong, do not repeat"

for error in (fake_error(openai.RateLimitError, 429), fake_error(openai.APITimeoutError), fake_error(openai.AuthenticationError, 401), fake_error(openai.BadRequestError, 400)):
    print(f"{type(error).__name__:20} {what_to_do(error)}")
```

```text [আউটপুট]
RateLimitError       try again later
APITimeoutError      try again later
AuthenticationError  stop and wake up the owner
BadRequestError      our request is wrong, do not repeat
```

`APITimeoutError` ধরা পড়েছে `APIConnectionError`-এর সন্তান হিসেবে। নাম ধরে ধরুন, error-এর **লেখা** পড়ে নয়, লেখা যেকোনো দিন বদলায়।

### ৪. বিকল্পের সারি

```python
class AllDown(Exception):
    pass

def first_that_works(prompt, helpers):
    for name, helper in helpers:
        try:
            return name, helper(prompt)
        except (openai.APIConnectionError, openai.RateLimitError, openai.InternalServerError) as error:
            print(f"  {name} failed: {type(error).__name__}")
    raise AllDown

def big(prompt): raise fake_error(openai.RateLimitError, 429)
def small(prompt): return "We are open until 9."
def help_page(prompt): return "Please see our help page, or call the shop."

print(first_that_works("open?", [("big model", big), ("small model", small), ("help page", help_page)]))
```

```text [আউটপুট]
  big model failed: RateLimitError
('small model', 'We are open until 9.')
```

শেষ বিকল্পটি **model নয়**, তাই সেটি ব্যর্থ হয় না। বিকল্প model-এও eval চালিয়ে রাখুন, বিপদের দিনে প্রথমবার পরীক্ষা নয়।

### ৫. সত্যিকারের বন্ধ দরজা

```python
from openai import OpenAI

nobody = OpenAI(base_url="http://localhost:9/v1", api_key="x", max_retries=0, timeout=2)

def real_small(prompt):
    return nobody.chat.completions.create(model="any", messages=[{"role": "user", "content": prompt}])

print(first_that_works("open?", [("real server", real_small), ("help page", help_page)]))
```

```text [আউটপুট]
  real server failed: APIConnectionError
('help page', 'Please see our help page, or call the shop.')
```

## বলুন তো, কত ডাক গেল?

Library ২ বার আবার চেষ্টা করে (মোট ৩)। আপনি তার বাইরে নিজের loop বসালেন, ৩ বার। আর queue ব্যর্থ কাজ ৩ বার চালায়।

```python
print(3 * 3 * 3)
```

::: details উত্তর দেখুন
```text [আউটপুট]
27
```
এক প্রশ্নে ২৭ ডাক, ঠিক যখন provider সবচেয়ে ব্যস্ত। আবার চেষ্টার দায়িত্ব **এক জায়গায়** রাখুন।
:::

## সাধারণ ভুল

**১. `except Exception: pass`।** ভুল key তিন দিন ধরে কেউ টের পায়নি।

**২. কাজ করা tool-সহ আবার চেষ্টা।** Refund পাঠানো হয়ে গেছে, উত্তর আসেনি, আবার চালালে দুবার refund। এমন কাজে [idempotency key](/system-design/)।

**৩. মানুষকে error দেখানো।** `RateLimitError` নয়, "একটু ব্যস্ত, আমরা দেখছি"।

## পাঁচ লাইনে সারাংশ

1. Timeout নিজে ঠিক করুন, default অনেক লম্বা।
2. সাময়িক ভুলে আবার, নিজের ভুলে নয়।
3. অপেক্ষা দ্বিগুণ করে, সঙ্গে এলোমেলো।
4. আবার চেষ্টা এক স্তরে, তিন স্তরে নয়।
5. শেষ বিকল্প এমন কিছু, যাতে model লাগে না।

## নিজেকে যাচাই করুন

**১. Timeout হলো। Token-এর দাম কি দিতে হবে?**

::: details উত্তর
হতে পারে। আপনি শোনা বন্ধ করেছেন, provider হয়তো লিখেই গেছে। তাই timeout-এ অসীমবার নয়।
:::

**২. Provider ২০ মিনিট বন্ধ। প্রতি গ্রাহক কেন ২০ সেকেন্ড অপেক্ষা করবেন?**

::: details উত্তর
করবেন না। পরপর কয়েকবার ব্যর্থ হলে কিছুক্ষণের জন্য সোজা বিকল্পে যান। এর নাম **circuit breaker**।
:::

## হাতে-কলমে

ছোট একটি circuit breaker লিখুন: পরপর ৩ বার ব্যর্থ হলে ৩০ সেকেন্ড আর ডাকবে না। ঘড়ি বাইরে থেকে দিন।

::: details সমাধান
```python
class Breaker:
    def __init__(self, clock, limit=3, rest=30):
        self.clock, self.limit, self.rest = clock, limit, rest
        self.failures, self.open_until = 0, 0

    def call(self, work, instead):
        if self.clock() < self.open_until:
            return instead()
        try:
            result = work()
        except Exception:
            self.failures += 1
            if self.failures >= self.limit:
                self.open_until, self.failures = self.clock() + self.rest, 0
            return instead()
        self.failures = 0
        return result

now, called = [0], []
def broken():
    called.append(now[0])
    raise ConnectionError

breaker = Breaker(lambda: now[0])
for now[0] in range(0, 50, 5):
    breaker.call(broken, lambda: "help page")
print("really called at seconds:", called)
```

```text [আউটপুট]
really called at seconds: [0, 5, 10, 40, 45]
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- কোন ভুলে আবার চেষ্টা নয়?
- Jitter কেন?
- বিকল্পের সারির শেষে কী থাকবে?
