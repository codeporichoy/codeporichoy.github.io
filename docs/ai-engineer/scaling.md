# ৪২. ভিড় সামলানো: queue, সীমা, batch

> **এই অধ্যায় শেষে পারবেন:** একসাথে অনেক মানুষ এলে app-কে দাঁড় করিয়ে রাখতে, একজন যেন সবার ভাগ না খান, আর লম্বা কাজ পেছনে পাঠাতে।
>
> **আগে জানা দরকার:** [AI API](./api), [Timeout, retry ও বিকল্প](./reliability)

## গল্প দিয়ে শুরু

ঈদের আগের রাত। রিনার page viral। একসাথে ৮০০ জন লিখছেন। Provider মিনিটে ৫০০-র বেশি ডাক নেয় না। বাকিরা পেলেন error, app সঙ্গে সঙ্গে আবার চেষ্টা করল, ভিড় দ্বিগুণ হলো, আবার error...

দোকানের ভেতর ১০ জনের জায়গা। বাইরে লাইন নেই, তাই সবাই একসাথে দরজায় ধাক্কা দিচ্ছেন।

## সহজ করে ভাবুন: ভালো দোকানের ভিড়

**১. দরজায় টিকেট** (কতজন ভেতরে) → **২. প্রতি পরিবারে ২টির বেশি নয়** (মানুষ প্রতি সীমা) → **৩. বড় অর্ডার আলাদা টেবিলে** (queue) → **৪. লাইন বেশি লম্বা হলে সত্যি কথা** ("১৫ মিনিট পরে আসুন")

## কোডে দেখি

### ১. একসাথে কতজন

```python
import asyncio

class Provider:
    """Stands for a model API that breaks when more than `most` calls run at once."""
    def __init__(self, most):
        self.most, self.now, self.busiest, self.refused = most, 0, 0, 0

    async def call(self, n):
        self.now += 1
        self.busiest = max(self.busiest, self.now)
        try:
            await asyncio.sleep(0.05)
            if self.now > self.most:
                self.refused += 1
                raise ConnectionRefusedError
            return n
        finally:
            self.now -= 1

async def rush(limit):
    provider = Provider(most=10)
    door = asyncio.Semaphore(limit)
    async def one(n):
        async with door:
            return await provider.call(n)
    results = await asyncio.gather(*(one(n) for n in range(60)), return_exceptions=True)
    good = sum(isinstance(r, int) for r in results)
    print(f"door {limit:3}: {good}/60 answered, {provider.refused} refused, busiest {provider.busiest}")

asyncio.run(rush(1000))
asyncio.run(rush(10))
```

```text [আউটপুট]
door 1000: 10/60 answered, 50 refused, busiest 60
door  10: 60/60 answered, 0 refused, busiest 10
```

একটি `Semaphore`, এক লাইন। তবে এটি **এক process-এর** দরজা। কয়েকটি server হলে গোনা রাখতে হয় একসাথে, Redis-এর মতো জায়গায়।

### ২. মানুষ প্রতি সীমা, token-এ

"মিনিটে ১০টি প্রশ্ন" যথেষ্ট নয়, একজন ১০টিতেই ১০ লাখ token পাঠাতে পারেন। **Token bucket**: বালতিতে ফোঁটা ফোঁটা জমে, খরচ করলে কমে:

```python
class Bucket:
    def __init__(self, size, per_second, clock):
        self.size, self.per_second, self.clock = size, per_second, clock
        self.rows = {}

    def take(self, user, tokens):
        left, last = self.rows.get(user, (self.size, self.clock()))
        left = min(self.size, left + (self.clock() - last) * self.per_second)
        ok = tokens <= left
        self.rows[user] = (left - tokens if ok else left, self.clock())
        return ok, 0 if ok else round((tokens - left) / self.per_second)

now = [0]
bucket = Bucket(size=10_000, per_second=100, clock=lambda: now[0])
print("mitu  8000:", bucket.take("mitu", 8_000))
print("mitu  8000:", bucket.take("mitu", 8_000), "<- wait that many seconds")
print("karim 8000:", bucket.take("karim", 8_000))
now[0] = 60
print("mitu  8000:", bucket.take("mitu", 8_000))
```

```text [আউটপুট]
mitu  8000: (True, 0)
mitu  8000: (False, 60) <- wait that many seconds
karim 8000: (True, 0)
mitu  8000: (True, 0)
```

মিতুর ভিড়ে করিম আটকাননি। আর শুধু "না" নয়, **কখন আসবেন** সেটিও বলা হলো (HTTP 429, `Retry-After`)।

### ৩. লম্বা কাজ queue-তে

৫০ পাতার report-এ ৩ মিনিট। গ্রাহককে সংযোগ ধরে বসিয়ে রাখবেন না। কাজ নিন, নম্বর দিন, পেছনে চালান:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE jobs (id INTEGER PRIMARY KEY, ask TEXT UNIQUE, state TEXT DEFAULT 'waiting', tries INT DEFAULT 0, result TEXT)")

def submit(ask):
    with db:
        db.execute("INSERT INTO jobs (ask) VALUES (?) ON CONFLICT DO NOTHING", (ask,))
    return db.execute("SELECT id, state FROM jobs WHERE ask = ?", (ask,)).fetchone()

def work_one(do, most_tries=3):
    row = db.execute("UPDATE jobs SET state = 'running', tries = tries + 1 WHERE id = (SELECT id FROM jobs WHERE state = 'waiting' ORDER BY tries, id LIMIT 1) RETURNING id, ask, tries").fetchone()
    if not row:
        return False
    id, ask, tries = row
    try:
        state, result = "done", do(ask)
    except Exception as problem:
        state, result = ("failed" if tries >= most_tries else "waiting"), str(problem)
    with db:
        db.execute("UPDATE jobs SET state = ?, result = ? WHERE id = ?", (state, result, id))
    return True

def do(ask):
    if "broken" in ask:
        raise ValueError("cannot read the file")
    return f"report of {ask}"

for ask in ("sales march", "broken file", "sales march"):
    print(submit(ask))
while work_one(do):
    pass
print(*db.execute("SELECT id, ask, state, tries, result FROM jobs"), sep="\n")
```

```text [আউটপুট]
(1, 'waiting')
(2, 'waiting')
(1, 'waiting')
(1, 'sales march', 'done', 1, 'report of sales march')
(2, 'broken file', 'failed', 3, 'cannot read the file')
```

তিনটি ভালো অভ্যাস: একই অনুরোধ দুবার এলে **একই কাজ**, বিষাক্ত কাজ ৩ বারের পরে সরে যায় (বাকিদের আটকায় না), আর কেন ফেল করেছে লেখা থাকে। PostgreSQL-এ একাধিক worker হলে `FOR UPDATE SKIP LOCKED` লাগে, যাতে দুজন একই কাজ না ধরেন। ভিড় বেশি হলে Celery, SQS বা অন্য তৈরি queue।

### ৪. Batch: তাড়া নেই এমন কাজ

রাতে ৫ হাজার review ভাগ করা? বেশিরভাগ provider-এর **batch API** আছে: একসাথে ফাইল দিন, ২৪ ঘণ্টার মধ্যে ফল, দাম প্রায় অর্ধেক, আর দিনের rate limit-ও খরচ হয় না।

```python
import json

reviews = {"r1": "Lovely tea", "r2": "Cold tea", "r3": "ভালো কেক"}
lines = [json.dumps({"custom_id": id, "method": "POST", "url": "/v1/chat/completions",
                     "body": {"model": "your-model", "messages": [{"role": "user", "content": f"Good or bad? {text}"}]}}, ensure_ascii=False)
         for id, text in reviews.items()]
print(lines[2])

answers = [{"custom_id": "r3", "text": "good"}, {"custom_id": "r1", "text": "good"}]      # any order, and one is missing
got = {a["custom_id"]: a["text"] for a in answers}
print("try again:", [id for id in reviews if id not in got])
```

```text [আউটপুট]
{"custom_id": "r3", "method": "POST", "url": "/v1/chat/completions", "body": {"model": "your-model", "messages": [{"role": "user", "content": "Good or bad? ভালো কেক"}]}}
try again: ['r2']
```

ফল আসে **যেকোনো ক্রমে**, আর কয়েকটি নাও আসতে পারে। তাই `custom_id` দিয়ে মেলান, ক্রম ধরে নয়।

### ৫. ভিড়ে কী ছাড়বেন

আগে থেকে ঠিক করুন, চাপে কোনটি আগে যাবে: **১. rerank আর reasoning বন্ধ** → **২. ছোট model** → **৩. শুধু cache-এর উত্তর আর খোঁজার ফল** → **৪. "এখন অনেক ভিড়, ফোন নম্বর দিন"**

কম ভালো একটি উত্তর, error-এর চেয়ে ভালো।

## বলুন তো, কত লাগবে?

মিনিটে ৩০০ প্রশ্ন, প্রতিটি গড়ে ৬ সেকেন্ড। একসাথে গড়ে কতটি চলছে?

::: details উত্তর দেখুন
৩০০ ÷ ৬০ = সেকেন্ডে ৫টি, গুণ ৬ সেকেন্ড = **৩০টি**। একে বলে Little's law। দরজাটি রাখুন একটু বেশি, ধরুন ৪৫, ঢেউ সামলাতে।
:::

## সাধারণ ভুল

**১. সবাই একসাথে retry।** অপেক্ষা বাড়ান আর এলোমেলো করুন ([অধ্যায় ৬](./reliability)), মোট চেষ্টার সীমাসহ।

**২. অসীম লাইন।** ১০ মিনিট পুরোনো chat-প্রশ্নের উত্তর কেউ চান না। লাইনের দৈর্ঘ্য আর বয়সের সীমা দিন।

**৩. রাতের কাজ আর গ্রাহক একই সীমায়।** রাতের কাজের আলাদা চাবি বা আলাদা দরজা, গ্রাহক সব সময় আগে।

## পাঁচ লাইনে সারাংশ

1. একসাথে কতজন, তার একটি দরজা।
2. মানুষ প্রতি সীমা, প্রশ্নে নয়, token-এ।
3. লম্বা কাজ queue-তে, নম্বর দিয়ে।
4. তাড়া না থাকলে batch, অর্ধেক দাম।
5. চাপে কী ছাড়বেন, আগেই ঠিক।

## নিজেকে যাচাই করুন

**১. Queue-র কাজ মাঝপথে server বন্ধ হলো। `running` হয়েই রইল। কী করবেন?**

::: details উত্তর
কবে শুরু হয়েছিল তা রাখুন, আর নির্দিষ্ট সময় পেরোলে আবার `waiting` করুন। কাজটি যেন দুবার চললেও ক্ষতি না হয়, সেটিও দেখুন।
:::

**২. Provider-এর সীমা বাড়ানোর আগে কী দেখবেন?**

::: details উত্তর
অদরকারি ডাক, cache, ছোট context, রাতের কাজ batch-এ। তারপর সীমা বাড়ানোর আবেদন, আর আরেকটি provider বিকল্প হিসেবে।
:::

## হাতে-কলমে

ন্যায্য লাইন বানান: একজনের ৫টি কাজ থাকলেও অন্যরা মাঝে মাঝে সুযোগ পান।

::: details সমাধান
```python
from collections import OrderedDict, deque

def fair_order(jobs):
    lines = OrderedDict()
    for user, job in jobs:
        lines.setdefault(user, deque()).append(job)
    order = []
    while lines:
        user, line = lines.popitem(last=False)
        order.append(line.popleft())
        if line:
            lines[user] = line
    return order

print(fair_order([("a", "a1"), ("a", "a2"), ("a", "a3"), ("b", "b1"), ("c", "c1"), ("c", "c2")]))
```

```text [আউটপুট]
['a1', 'b1', 'c1', 'a2', 'c2', 'a3']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দোকানের চারটি নিয়ম, app-এ কোনটি কী?
- Little's law দিয়ে হিসাব করুন: মিনিটে ৬০, প্রতিটি ১০ সেকেন্ড।
- Batch-এর ফল ক্রম ধরে মেলাবেন না কেন?
