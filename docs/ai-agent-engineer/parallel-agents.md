# ৩২. একসাথে কয়েকজন

> **এই অধ্যায় শেষে পারবেন:** কয়েকটি agent একসাথে চালাতে, ভিড়ের সীমা ও সময়সীমা রেখে, আর তাদের ফল এমনভাবে জুড়তে যাতে অমিলগুলো চাপা না পড়ে।
>
> **আগে জানা দরকার:** [Subagent](./subagents), Python-এর `asyncio` ([Python বই](/python/))

## গল্প দিয়ে শুরু

পাঁচ সরবরাহকারীর দাম জানতে করিম পাঁচটি helper একসাথে পাঠালেন। চারজন ২০ সেকেন্ডে ফিরলেন। পঞ্চমজন আটকে রইলেন, আর পুরো report তাঁর জন্য **১০ মিনিট** বসে থাকল। পরের সপ্তাহে ৫০টি helper একসাথে পাঠাতেই provider বলল, "429, খুব বেশি অনুরোধ", আর অর্ধেক ব্যর্থ।

একসাথে চালানো সহজ। **একসাথে অপেক্ষা করা** আর **একসাথে জোড়া** কঠিন।

## সহজ করে ভাবুন: বাজারের দিন

রিনা পাঁচজনকে বাজারে পাঠান। তিনটি নিয়ম বলে দেন:

- দুটি রিকশা আছে, তাই একবারে দুজন (**ভিড়ের সীমা**)।
- দুপুর ১২টায় যে ফেরেনি তাকে ছাড়াই রান্না (**সময়সীমা**)।
- দুজন দুই দাম বললে খাতায় **দুটোই** লেখো (**অমিল দেখাও**)।

## কোডে দেখি

### ১. `crowd.py`

```python [crowd.py]
import asyncio
from dataclasses import dataclass

@dataclass
class Result:
    name: str
    state: str                 # ok, failed, late
    value: object = None

async def crowd(jobs, at_once=3, seconds=30):
    """jobs: name -> async function. Always returns one Result for every job, in the same order."""
    gate = asyncio.Semaphore(at_once)

    async def one(name, work):
        try:
            async with gate:
                return Result(name, "ok", await work())
        except asyncio.CancelledError:
            raise
        except Exception as problem:
            return Result(name, "failed", f"{type(problem).__name__}: {problem}")

    tasks = {name: asyncio.create_task(one(name, work)) for name, work in jobs.items()}
    if tasks:
        await asyncio.wait(tasks.values(), timeout=seconds)
    results = []
    for name, task in tasks.items():
        if task.done():
            results.append(task.result())
        else:
            task.cancel()
            results.append(Result(name, "late"))
    await asyncio.gather(*tasks.values(), return_exceptions=True)
    return results
```

### ২. ধীর, ভাঙা আর ভালো, একসাথে

```python
import asyncio
import time
from crowd import crowd

busy = most_busy = 0

def helper(seconds, answer):
    async def work():
        global busy, most_busy
        busy += 1
        most_busy = max(most_busy, busy)
        try:
            await asyncio.sleep(seconds)
            if isinstance(answer, Exception):
                raise answer
            return answer
        finally:
            busy -= 1
    return work

jobs = {"Milk House": helper(0.1, 90), "Green Farm": helper(0.1, 84), "City Dairy": helper(5, 95), "River Milk": helper(0.1, ConnectionError("no network")), "Sun Farm": helper(0.1, 81)}
start = time.perf_counter()
results = asyncio.run(crowd(jobs, at_once=2, seconds=0.6))
for result in results:
    print(f"{result.name:11} {result.state:6} {result.value}")
print("at most", most_busy, "at once, took", round(time.perf_counter() - start, 1), "s, still running:", busy)
```

```text [আউটপুট]
Milk House  ok     90
Green Farm  ok     84
City Dairy  late   None
River Milk  failed ConnectionError: no network
Sun Farm    ok     81
at most 2 at once, took 0.6 s, still running: 0
```

একজনও হারাননি: প্রত্যেকের জন্য একটি করে লাইন, "আসেননি"-সহ। আর দেরি করা কাজটি **বাতিল** হয়েছে, পেছনে চুপচাপ টাকা খরচ করছে না।

### ৩. আমাদের agent, async ছাড়াই

`run` সাধারণ function। Thread-এ পাঠিয়ে দিলেই চলে:

```python
from agent import run
from script import script
from toolkit import tool

PRICES = {"Milk House": 90, "Green Farm": 84, "Sun Farm": 81}

@tool
def read_page(supplier: str) -> str:
    """Read the page of a supplier."""
    time.sleep(0.2)
    return f"{supplier}: {PRICES[supplier]} taka"

def agent_job(supplier):
    model = script(("read_page", {"supplier": supplier}), lambda messages: messages[-1]["content"])
    return lambda: asyncio.to_thread(lambda: run(f"Price at {supplier}?", [read_page], model=model).answer)

start = time.perf_counter()
for result in asyncio.run(crowd({name: agent_job(name) for name in PRICES})):
    print(result.name, "|", result.value)
print("took", round(time.perf_counter() - start, 1), "s instead of 0.6")
```

```text [আউটপুট]
Milk House | Milk House: 90 taka
Green Farm | Green Farm: 84 taka
Sun Farm | Sun Farm: 81 taka
took 0.2 s instead of 0.6
```

::: warning Thread বাতিল হয় না
`task.cancel()` একটি চলন্ত thread-কে থামাতে পারে না, শুধু তার অপেক্ষা ছাড়ে। তাই `run`-এর নিজের সীমা (`max_steps`, network timeout) থাকতেই হবে।
:::

### ৪. জোড়া: অমিল লুকাবেন না

একজন লিখলেন ৮৪, আরেকজন ৮৮। Model-কে "সব মিলিয়ে লেখো" বললে সে প্রায়ই একটি বেছে নেয়, আর বলে না। আগে code দিয়ে মেলান:

```python
def join(claims):
    """claims: (what, value, who). Returns agreed facts and open questions."""
    by_topic = {}
    for what, value, who in claims:
        by_topic.setdefault(what, {}).setdefault(value, []).append(who)
    agreed = {what: next(iter(values)) for what, values in by_topic.items() if len(values) == 1}
    fights = {what: values for what, values in by_topic.items() if len(values) > 1}
    return agreed, fights

agreed, fights = join([("Green Farm price", 84, "asha"), ("Green Farm price", 88, "bela"), ("Sun Farm price", 81, "asha"), ("Sun Farm price", 81, "chitra")])
print("agreed:", agreed)
print("ask again:", fights)
```

```text [আউটপুট]
agreed: {'Sun Farm price': 81}
ask again: {'Green Farm price': {84: ['asha'], 88: ['bela']}}
```

তারপর model-এর কাজ শুধু লেখা, আর তাকে বলা থাকে অমিলগুলো **উল্লেখ করতে**।

### ৫. কতজন যথেষ্ট

সবাই ফেরার আগেই সিদ্ধান্ত নেওয়া যায়? দাম তুলনায় পাঁচজনের চারজন হলেই হয়তো চলে। কিন্তু "সবাই রাজি কি না" প্রশ্নে সবাইকেই লাগবে। আগে ঠিক করুন:

```python
def enough(results, needed):
    ok = [result for result in results if result.state == "ok"]
    missing = [f"{result.name} ({result.state})" for result in results if result.state != "ok"]
    note = f"Based on {len(ok)} of {len(results)}." + (f" Missing: {', '.join(missing)}." if missing else "")
    return len(ok) >= needed, note

print(enough(results, needed=3))
print(enough(results, needed=4))
```

```text [আউটপুট]
(True, 'Based on 3 of 5. Missing: City Dairy (late), River Milk (failed).')
(False, 'Based on 3 of 5. Missing: City Dairy (late), River Milk (failed).')
```

`note`-টি শেষ report-এও যাবে। "সবচেয়ে সস্তা ৮১" আর "**পাঁচজনের তিনজনের মধ্যে** সবচেয়ে সস্তা ৮১" এক কথা নয়।

## বলুন তো, কী ঘটবে?

তিনটি agent একসাথে একই ফাইল `menu.md` বদলাচ্ছে, প্রত্যেকে পুরো ফাইল লিখছে।

::: details উত্তর দেখুন
শেষে যে লেখে, তারটিই থাকে, বাকি দুজনের কাজ নীরবে হারায়। উপায়: প্রত্যেকে আলাদা ফাইলে (বা আলাদা git worktree-তে) লিখুক, শেষে একজন জুড়ুক। অথবা লেখা একজনের হাতেই থাকুক: "অনেকে পড়ুক, একজন লিখুক"।
:::

## সাধারণ ভুল

**১. `asyncio.gather` আর একজনের ভুলে সব শেষ।** ডিফল্টে প্রথম exception-ই ওপরে উঠে আসে, বাকিদের ফল হারায়।

**২. `at_once` না রাখা।** Provider-এর সীমা, আপনার RAM, ওপাশের server, তিনটিরই সহ্যসীমা আছে।

**৩. একই মিনিটে সবার retry।** ৫০ জন একসাথে 429 পেয়ে একসাথে আবার চেষ্টা করলে আবার 429। [এলোমেলো অপেক্ষা](./errors) লাগে।

## পাঁচ লাইনে সারাংশ

1. ভিড়ের সীমা, সময়সীমা, আর প্রত্যেকের জন্য একটি ফল।
2. দেরি হলে বাতিল করুন, ফেলে রাখবেন না।
3. অমিল আগে code-এ ধরুন, তারপর লিখতে দিন।
4. কতজন যথেষ্ট, আগেই ঠিক করুন, আর report-এ লিখুন।
5. একই জিনিসে একসাথে লেখা নয়।

## নিজেকে যাচাই করুন

**১. `at_once=2`, পাঁচটি কাজ, সময়সীমা ৩০ সেকেন্ড। সময়টি কি প্রতিটি কাজের?**

::: details উত্তর
আমাদের code-এ না, পুরো দলের। একটি কাজ লাইনে দাঁড়িয়েই সময় শেষ করতে পারে। প্রতিটির আলাদা সীমা চাইলে `one`-এর ভেতরে, দরজা পেরোনোর পর `asyncio.timeout` দিন।
:::

**২. একসাথে চালালে টাকা বাঁচে?**

::: details উত্তর
না, সময় বাঁচে। টাকা একই, কখনো বেশি: প্রত্যেকের নিজের নির্দেশ ও tool-এর পরিচয়পত্র আছে।
:::

## হাতে-কলমে

প্রথম দুজন ঠিক উত্তর দিলেই থামুন, বাকিদের বাতিল করুন: `first_ok(jobs, needed)`।

::: details সমাধান
```python
async def first_ok(jobs, needed):
    tasks = {asyncio.create_task(work()): name for name, work in jobs.items()}
    good = {}
    try:
        async for task in asyncio.as_completed(tasks):
            if not task.exception():
                good[tasks[task]] = task.result()
            if len(good) == needed:
                break
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
    return good

print(asyncio.run(first_ok({"slow": helper(5, 1), "a": helper(0.1, 2), "broken": helper(0.05, ValueError()), "b": helper(0.2, 3)}, needed=2)), "still running:", busy)
```

```text [আউটপুট]
{'a': 2, 'b': 3} still running: 0
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- বাজারের তিন নিয়ম?
- অমিল কে ধরবে, model না code?
- "পাঁচজনের তিনজন" কোথায় লিখবেন?
