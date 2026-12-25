# ৫২. Async: asyncio

> **এই অধ্যায় শেষে পারবেন:** এক thread-এই শত শত অপেক্ষার কাজ একসাথে চালাতে, আর `async`/`await` কখন কী করে তা বুঝতে।
>
> **আগে জানা দরকার:** [Generator](./iter-gen), [Thread ও Process](./concurrency)

## গল্প দিয়ে শুরু

চ্যাট সার্ভারে ৫০০০ জন সংযুক্ত। বেশিরভাগ চুপ, মাঝে মাঝে কেউ লেখে। প্রত্যেকের জন্য একটি করে thread? ৫০০০ thread, প্রচুর মেমরি, আর সবাই বসে আছে। দরকার এমন একজন, যিনি **যার দরকার তার কাছে যান**।

## সহজ করে ভাবুন: একজন ওয়েটার

ভালো ওয়েটার এক টেবিলের অর্ডার রান্নাঘরে দিয়ে দাঁড়িয়ে থাকেন না, পরের টেবিলে যান। খাবার তৈরি হলে ফিরে আসেন। একজন ওয়েটার, ২০ টেবিল।

- ওয়েটার হলো **event loop**।
- `await` মানে "এটা হতে থাকুক, ততক্ষণ অন্য টেবিলে যাও"।
- `async def` মানে "এই কাজের মাঝে অপেক্ষা আছে"।

বিপদ: ওয়েটার যদি নিজেই পেঁয়াজ কাটতে বসেন, **সব টেবিল আটকে যায়**।

```mermaid
sequenceDiagram
    participant W as ওয়েটার (event loop)
    participant A as টেবিল ১
    participant B as টেবিল ২
    W->>A: অর্ডার নিলাম
    Note over A: await (রান্না হচ্ছে)
    W->>B: অর্ডার নিলাম
    Note over B: await (রান্না হচ্ছে)
    A-->>W: তৈরি
    B-->>W: তৈরি
```

## কোডে দেখি

### ১. প্রথম async

```python
import asyncio
import time

async def cook(dish, seconds):
    await asyncio.sleep(seconds)
    return f"{dish} তৈরি"

async def main():
    start = time.perf_counter()
    results = await asyncio.gather(cook("চা", 0.1), cook("পরোটা", 0.2), cook("ডিম", 0.2))
    print(results)
    print(f"{time.perf_counter() - start:.1f}s")

asyncio.run(main())
```

```text [আউটপুট]
['চা তৈরি', 'পরোটা তৈরি', 'ডিম তৈরি']
0.2s
```

- `asyncio.run(main())`: একবার, প্রোগ্রামের শুরুতে।
- `gather`: সবাইকে একসাথে চালাও, ফল ক্রমানুসারে।
- মোট সময় সবচেয়ে ধীরটির সমান, যোগফল নয়।

### ২. একে একে, না একসাথে?

```python
async def one_by_one():
    await cook("চা", 0.1)
    await cook("চা", 0.1)

async def together():
    async with asyncio.TaskGroup() as group:
        group.create_task(cook("চা", 0.1))
        group.create_task(cook("চা", 0.1))

for job in (one_by_one, together):
    start = time.perf_counter()
    asyncio.run(job())
    print(job.__name__, f"{time.perf_counter() - start:.1f}s")
```

```text [আউটপুট]
one_by_one 0.2s
together 0.1s
```

`async` লিখলেই একসাথে চলে না! পরপর দুটি `await` মানে একটির পর একটি। `TaskGroup` (Python 3.11+) একটি ব্যর্থ হলে বাকিগুলো বাতিল করে, তাই নতুন কোডে এটি নিরাপদ পছন্দ।

### ৩. সীমা ও সময়

```python
async def limited():
    gate = asyncio.Semaphore(2)
    running = most = 0

    async def job():
        nonlocal running, most
        async with gate:
            running += 1
            most = max(most, running)
            await asyncio.sleep(0.01)
            running -= 1

    await asyncio.gather(*(job() for _ in range(10)))
    print("একসাথে সর্বোচ্চ", most)

    try:
        async with asyncio.timeout(0.05):
            await cook("বিরিয়ানি", 10)
    except TimeoutError:
        print("আর অপেক্ষা নয়")

asyncio.run(limited())
```

```text [আউটপুট]
একসাথে সর্বোচ্চ 2
আর অপেক্ষা নয়
```

`Semaphore` হলো দরজায় দাঁড়ানো কর্মী: একসাথে ২ জনের বেশি নয়। API-কে হাজার অনুরোধে ভাসিয়ে না দিতে লাগবেই।

### ৪. আসল কাজ: ওয়েব

`requests` async নয়। নিন `httpx` বা `aiohttp`:

```python [চালাবেন না]
import asyncio
import httpx

async def fetch(client, url):
    response = await client.get(url, timeout=10)
    return url, response.status_code

async def main(urls):
    async with httpx.AsyncClient() as client:
        for url, status in await asyncio.gather(*(fetch(client, u) for u in urls)):
            print(status, url)

asyncio.run(main(["https://example.com", "https://www.python.org"]))
```

FastAPI, Discord bot, WebSocket: সবই এই ধারণার উপর দাঁড়িয়ে।

### ৫. একটি একটি করে আসা ডেটা: async for

[Generator](./iter-gen)-এর প্রতিটি মানের আগে যদি অপেক্ষা থাকে, `async def`-এর ভেতরে `yield` লিখুন। হয়ে গেল **async generator**:

```python
async def read_pages(total):
    for page in range(1, total + 1):
        await asyncio.sleep(0.01)   # নেট থেকে আসছে
        yield f"পাতা {page}"

async def show_pages():
    async for page in read_pages(2):
        print(page)
    print([p async for p in read_pages(3) if p != "পাতা 2"])

asyncio.run(show_pages())
```

```text [আউটপুট]
পাতা 1
পাতা 2
['পাতা 1', 'পাতা 3']
```

LLM-এর উত্তর শব্দে শব্দে আসা, ডেটাবেসের লাখো সারি, chat-এর বার্তা, সব `async for`-এর কাজ। সাবধান: `async for` পাতাগুলো **একসাথে** আনে না, একটির পর একটিই আনে। শুধু অপেক্ষার সময় অন্য কাজ চলতে দেয়।

### ৬. প্রতিটি কাজের নিজের পকেট: contextvars

একসাথে ১০০টি অনুরোধ চলছে। Log-এ লিখতে চান কোনটি কার, কিন্তু প্রতিটি ফাংশনে `user` পাঠাতে চান না। Global রাখলে একজনের নাম আরেকজনের log-এ যাবে।

```python
from contextvars import ContextVar

current_user = ContextVar("current_user", default="অতিথি")

async def log(message):
    await asyncio.sleep(0.01)
    return f"[{current_user.get()}] {message}"

async def handle(user):
    current_user.set(user)
    return await log("অর্ডার করলেন")

async def serve():
    print(await asyncio.gather(handle("রিনা"), handle("করিম")))
    print(current_user.get())

asyncio.run(serve())
```

```text [আউটপুট]
['[রিনা] অর্ডার করলেন', '[করিম] অর্ডার করলেন']
অতিথি
```

প্রতিটি task শুরুর সময় নিজের একটি কপি পায়, তাই একজনের `set` অন্যজন দেখে না। Request ID, ভাষা, লগইন করা ব্যবহারকারী, framework-গুলো এভাবেই রাখে। সাধারণ মান কিন্তু parameter দিয়েই পাঠান, সেটিই পরিষ্কার।

## বলুন তো, কত সময় লাগবে?

```python
async def bad():
    time.sleep(0.1)

async def main():
    start = time.perf_counter()
    await asyncio.gather(bad(), bad(), bad())
    print(f"{time.perf_counter() - start:.1f}s")

asyncio.run(main())
```

::: details উত্তর দেখুন
```text [আউটপুট]
0.3s
```
০.১ নয়! `time.sleep`-এ `await` নেই, তাই ওয়েটার দাঁড়িয়েই থাকলেন। সাধারণ `requests.get` বা ভারী হিসাবও একই কাজ করে। এমন ফাংশন লাগলে: `await asyncio.to_thread(bad_function)`।
:::

## সাধারণ ভুল

**১. Event loop আটকে দেওয়া।** উপরের ধাঁধা। Async কোডের এক নম্বর ভুল।

**২. `await` ভোলা।**

```python
async def hello():
    return "হ্যালো"

result = hello()
print(type(result).__name__)
result.close()
```

```text [আউটপুট]
coroutine
```

কাজ চলেইনি, শুধু একটি পরিকল্পনা তৈরি হয়েছে। সতর্কবার্তা আসে: `coroutine 'hello' was never awaited`।

**৩. `create_task`-এর ফল না রাখা।** মাঝপথে হারিয়ে যেতে পারে। `TaskGroup` নিন, বা ভ্যারিয়েবলে রাখুন।

**৪. সবখানে async।** `async` ছোঁয়াচে: এক জায়গায় দিলে যে ডাকে তাকেও দিতে হয়। ছোট স্ক্রিপ্টে সাধারণ কোড বা thread-ই সহজ।

## পাঁচ লাইনে সারাংশ

1. Event loop একজন ওয়েটার, `await` মানে "অন্য টেবিলে যাও"।
2. একসাথে চালাতে `gather` বা `TaskGroup`।
3. পরপর `await` মানে একে একে।
4. `time.sleep`, `requests` ভেতরে নয়; লাগলে `to_thread`।
5. `Semaphore` ও `timeout` দিয়ে সীমা রাখুন।

## নিজেকে যাচাই করুন

**১. Async কি হিসাবের কাজ দ্রুত করে?**

::: details উত্তর
না। একজনই ওয়েটার। হিসাবে process।
:::

**২. Thread না async?**

::: details উত্তর
কয়েক ডজন কাজ, আর লাইব্রেরি async নয়: thread। শত শত সংযোগ, বা framework-ই async: async।
:::

## হাতে-কলমে

১০টি নকল "ডাউনলোড" (০.১ সেকেন্ড) একসাথে সর্বোচ্চ ৫টি করে চালান, আর মোট সময় দেখান। আগে অনুমান করুন।

::: details সমাধান
```python
async def main():
    gate = asyncio.Semaphore(5)

    async def download(n):
        async with gate:
            await asyncio.sleep(0.1)
            return n

    start = time.perf_counter()
    results = await asyncio.gather(*(download(n) for n in range(10)))
    print(len(results), f"{time.perf_counter() - start:.1f}s")

asyncio.run(main())
```

```text [আউটপুট]
10 0.2s
```
৫টি করে দুই দফা।
:::

## রিভিশন

- ওয়েটারের গল্পে `await` কোনটি?
- কোন কোড event loop আটকে দেয়?
- `gather` আর পরপর `await`-এর পার্থক্য?
