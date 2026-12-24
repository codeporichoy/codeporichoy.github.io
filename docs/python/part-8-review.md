# 🛠 Part 8: Project ও Revision

এটি বইয়ের শেষ Part। এখানে শিখেছেন Python ভেতরে কীভাবে চলে, আর কীভাবে তাকে দ্রুত চালাতে হয়।

## প্রজেক্ট: ওয়েবসাইট পাহারাদার

অনেকগুলো সাইট একসাথে দেখে, কোনটি বন্ধ বা ধীর তা জানায়।

**শর্ত:** একসাথে সর্বোচ্চ ১০টি অনুরোধ। প্রতিটির আলাদা timeout। একটি ব্যর্থ হলে বাকিগুলো চলবে। নেট ছাড়াই test করা যাবে।

::: details মূল অংশের সমাধান
```python
import asyncio
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

@dataclass(frozen=True, slots=True)
class Result:
    url: str
    ok: bool
    detail: str

Fetch = Callable[[str], Awaitable[int]]

async def check(url: str, fetch: Fetch, gate: asyncio.Semaphore, limit: float) -> Result:
    async with gate:
        try:
            async with asyncio.timeout(limit):
                status = await fetch(url)
        except TimeoutError:
            return Result(url, False, "সময় শেষ")
        except OSError as error:
            return Result(url, False, str(error))
    return Result(url, status < 400, str(status))

async def check_all(urls, fetch: Fetch, workers=10, limit=5.0) -> list[Result]:
    gate = asyncio.Semaphore(workers)
    return await asyncio.gather(*(check(url, fetch, gate, limit) for url in urls))

async def fake_fetch(url: str) -> int:
    if url == "slow":
        await asyncio.sleep(10)
    if url == "dead":
        raise ConnectionError("সংযোগ নেই")
    await asyncio.sleep(0.05)
    return 500 if url == "broken" else 200

start = time.perf_counter()
for result in asyncio.run(check_all(["ok", "slow", "dead", "broken"], fake_fetch, limit=0.1)):
    print("✓" if result.ok else "✗", result.url, result.detail)
print(f"{time.perf_counter() - start:.1f}s")
```

```text [আউটপুট]
✓ ok 200
✗ slow সময় শেষ
✗ dead সংযোগ নেই
✗ broken 500
0.1s
```

`fetch` বাইরে থেকে দেওয়া, তাই নকল দিয়ে পরীক্ষা হলো। আসলটির জন্য `httpx.AsyncClient` মোড়ানো একটি ফাংশন দিন (সে নিজের ধরনের error দেয়, `httpx.HTTPError`, সেটিও ধরুন)।
:::

**আরও এগোতে:** ফল SQLite-এ রাখুন, পরপর তিনবার ব্যর্থ হলে জানান, FastAPI দিয়ে একটি পাতা বানান।

### শেষ প্রজেক্ট: নিজের একটি

একটি সমস্যা বাছুন যা **আপনার নিজের** বা পরিচিত কারও। তারপর এই বইয়ের পুরো পথ:

- [ ] সমস্যাটি এক বাক্যে লেখা
- [ ] সবচেয়ে ছোট কাজের সংস্করণ, এক সপ্তাহে
- [ ] test, type hint, `ruff`, log
- [ ] README ও `pyproject.toml`
- [ ] GitHub-এ প্রকাশ, একজনকে ব্যবহার করতে দেওয়া

## মিশ্র প্রশ্ন

**১. ১০০০ API অনুরোধ, আর ১০০০ ছবির ফিল্টার (নিজের Python কোডে)। কোনটিতে কী?**

::: details উত্তর
অনুরোধে async (Semaphore সহ), ফিল্টারে process। ([Thread ও Process](./concurrency))
:::

**২. FastAPI-র `async def`-এর ভেতরে `requests.get`, পুরো সার্ভার ধীর।**

::: details উত্তর
Event loop আটকে যাচ্ছে। `httpx.AsyncClient` নিন, বা সাধারণ `def` লিখুন (FastAPI তখন আলাদা thread-এ চালায়)। ([Async](./async))
:::

**৩. সার্ভারের মেমরি রোজ বাড়ে। প্রথম সন্দেহ?**

::: details উত্তর
বাড়তে থাকা global list, dict, বা সীমা ছাড়া cache। ([মেমরি](./memory))
:::

**৪. ধীর কোড ঠিক করার প্রথম ধাপ?**

::: details উত্তর
মাপা। ([Performance](./performance))
:::

**৫. সব সন্তান class-কে নথিভুক্ত করতে metaclass লিখছেন। সহজ উপায়?**

::: details উত্তর
`__init_subclass__`। ([Metaclass](./metaclasses))
:::

**৬. মডিউলের কোড বদলে আবার `import` করলাম, পুরনোটিই চলছে।**

::: details উত্তর
`sys.modules` থেকে আগেরটি এসেছে। প্রোগ্রাম নতুন করে চালান, বা `importlib.reload`। ([Python ভেতরে](./python-internals))
:::

## শেষ কথা

বইটি পড়ে শেষ করা মানে Python জানা নয়, **কোথায় কী আছে জানা**। [প্রথম পাতায়](./) ফিরে দেখুন আজ কোন অধ্যায়ের রিভিশন। সেটি দিয়েই শুরু করুন।
