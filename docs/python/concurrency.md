# ৫১. Thread ও Process

> **এই অধ্যায় শেষে পারবেন:** অপেক্ষার কাজ আর হিসাবের কাজ আলাদা করে চিনতে, আর প্রতিটির জন্য ঠিক টুল বেছে প্রোগ্রাম দ্রুত করতে।
>
> **আগে জানা দরকার:** [ফাংশন](./functions), [Context Manager](./context-managers), [API](./apis)

## গল্প দিয়ে শুরু

১০০টি ছবি নামাতে হবে, প্রতিটিতে ১ সেকেন্ড। একে একে ১০০ সেকেন্ড। অথচ ওই সময়ে কম্পিউটার প্রায় কিছুই করছে না, শুধু নেটের **অপেক্ষা**। আবার ১০০টি ছবির ফিল্টার বসাতে কম্পিউটার সত্যিই **খাটে**। দুটি আলাদা সমস্যা, আলাদা সমাধান।

## সহজ করে ভাবুন: রান্নাঘর

- **অপেক্ষার কাজ (I/O):** ভাত চড়িয়ে বসে থাকা। একজন রাঁধুনিই চারটি চুলায় চারটি হাঁড়ি চড়াতে পারেন। এটি **thread**।
- **খাটুনির কাজ (CPU):** পেঁয়াজ কাটা। একজনের হাত দুটোই। দ্রুত করতে হলে **আরেকজন রাঁধুনি**, তাঁর নিজের বোর্ড ও ছুরি সহ। এটি **process**।

**GIL** হলো রান্নাঘরের একমাত্র ছুরি: এক process-এর ভেতরে একসময়ে একটি thread-ই Python কোড চালায়। তাই thread দিয়ে পেঁয়াজ কাটা দ্রুত হয় না। কিন্তু অপেক্ষার সময় ছুরি নামিয়ে রাখা হয়, তাই অপেক্ষার কাজে thread দারুণ।

```mermaid
flowchart TD
    A{"সময় যাচ্ছে কোথায়?"} -->|"নেট, ফাইল, ডেটাবেসের অপেক্ষা"| B{"কতগুলো একসাথে?"}
    A -->|"হিসাব, ছবি, সংকোচন"| P["ProcessPoolExecutor"]
    B -->|"কয়েক ডজন"| T["ThreadPoolExecutor"]
    B -->|"শত শত বা হাজার"| S["asyncio"]
```

## কোডে দেখি

### ১. Thread দিয়ে অপেক্ষা ভাগ

```python
import time
from concurrent.futures import ThreadPoolExecutor

def download(name):
    time.sleep(0.2)
    return f"{name} ✓"

start = time.perf_counter()
with ThreadPoolExecutor(max_workers=5) as pool:
    results = list(pool.map(download, ["a", "b", "c", "d", "e"]))

print(results)
print("একে একে হলে 1.0s, লাগল", f"{time.perf_counter() - start:.1f}s")
```

```text [আউটপুট]
['a ✓', 'b ✓', 'c ✓', 'd ✓', 'e ✓']
একে একে হলে 1.0s, লাগল 0.2s
```

`pool.map` ফল দেয় **ইনপুটের ক্রমেই**, যেটি আগে শেষ হোক। `with` শেষে সবার জন্য অপেক্ষা করে।

### ২. যেটি আগে শেষ, আর ভুল সামলানো

```python
from concurrent.futures import as_completed

def fetch(seconds):
    if seconds == 0.1:
        raise ConnectionError("নেট নেই")
    time.sleep(seconds)
    return seconds

with ThreadPoolExecutor() as pool:
    jobs = {pool.submit(fetch, s): s for s in [0.3, 0.1, 0.2]}
    for job in as_completed(jobs):
        try:
            print("পেলাম", job.result())
        except ConnectionError as error:
            print("ব্যর্থ", jobs[job], error)
```

```text [আউটপুট]
ব্যর্থ 0.1 নেট নেই
পেলাম 0.2
পেলাম 0.3
```

Thread-এর ভেতরের error লুকিয়ে থাকে, যতক্ষণ না আপনি `.result()` ডাকেন। **তাই সবসময় ডাকুন।**

### ৩. Process দিয়ে খাটুনি ভাগ

```python [চালাবেন না]
from concurrent.futures import ProcessPoolExecutor

def count_primes(limit):
    return sum(all(n % d for d in range(2, int(n**0.5) + 1)) for n in range(2, limit))

if __name__ == "__main__":
    with ProcessPoolExecutor() as pool:
        print(list(pool.map(count_primes, [10_000, 20_000, 30_000])))
```

```text
[1229, 2262, 3245]
```

`if __name__ == "__main__":` এখানে **বাধ্যতামূলক**: নতুন process আপনার ফাইলটি আবার import করে। এটি না থাকলে সে আবার নতুন process বানাতে যেত।

খরচ আছে: process চালু হতে সময় লাগে, আর ডেটা কপি হয়ে যায়। ছোট কাজে উল্টো ধীর।

**নিচের স্তর: multiprocessing।** `ProcessPoolExecutor` এর উপরেই দাঁড়িয়ে। সারাক্ষণ চলা একজন সহকারী চাইলে সরাসরি ব্যবহার করুন:

```python [চালাবেন না]
from multiprocessing import Process, Queue, Value

def worker(jobs, results, finished):
    while (n := jobs.get()) is not None:
        results.put((n, n * n))
        with finished.get_lock():
            finished.value += 1

if __name__ == "__main__":
    jobs, results, finished = Queue(), Queue(), Value("i", 0)
    workers = [Process(target=worker, args=(jobs, results, finished)) for _ in range(2)]
    for w in workers:
        w.start()
    for n in [3, 4, 5]:
        jobs.put(n)
    for _ in workers:
        jobs.put(None)
    print(sorted(results.get() for _ in range(3)))
    for w in workers:
        w.join()
    print(finished.value)
```

```text
[(3, 9), (4, 16), (5, 25)]
3
```

- প্রতিটি process-এর **নিজের মেমরি**। সাধারণ ভ্যারিয়েবল বদলালে অন্যজন টের পায় না, তাই `Queue`, অথবা একটি ছোট সংখ্যার জন্য `Value`।
- যা পাঠাবেন তা `pickle` হতে পারতে হবে। `lambda`, খোলা ফাইল বা ডেটাবেস সংযোগ যায় না।
- `join()`-এর **আগে** `results` খালি করুন, নাহলে বড় ডেটায় দুজন দুজনের জন্য বসে থাকতে পারে।
- বড় NumPy array কপি না করে ভাগ করতে `multiprocessing.shared_memory`।
- Linux-এ 3.14 থেকে নতুন process শুরু হয় `forkserver` পদ্ধতিতে, আগে ছিল `fork`। তাই পুরোনো কোডে global ভ্যারিয়েবলের উপর ভরসা থাকলে ভাঙতে পারে; যা দরকার argument হিসেবে দিন।

### ৪. ভাগাভাগির বিপদ: race condition

```python
import threading

balance = 0
lock = threading.Lock()

def deposit_many():
    global balance
    for _ in range(100):
        with lock:
            current = balance
            time.sleep(0)
            balance = current + 1

threads = [threading.Thread(target=deposit_many) for _ in range(5)]
for t in threads:
    t.start()
for t in threads:
    t.join()
print(balance)
```

```text [আউটপুট]
500
```

`with lock:` সরিয়ে দিলে ফল প্রায়ই ৫০০-এর কম: দুজন একসাথে পড়ে ১০, দুজনেই লেখে ১১। একটি জমা হারিয়ে গেল। Lock বলে "একবারে একজন"।

আরও ভালো উপায়: **ভাগই করবেন না**। প্রতিটি কাজ নিজের ফল ফেরত দিক, শেষে একজন যোগ করুক।

### ৫. Lock ছাড়াই নিরাপদ: Queue

ভাগ করা ভ্যারিয়েবলের বদলে মাঝখানে একটি **কনভেয়র বেল্ট** রাখুন। একজন রাখে, অন্যরা তোলে:

```python
from queue import Queue

orders = Queue(maxsize=3)
done = Queue()

def cook_worker():
    while (order := orders.get()) is not None:
        done.put(f"{order} ✓")

workers = [threading.Thread(target=cook_worker) for _ in range(2)]
for w in workers:
    w.start()
for order in ["চা", "কেক", "ডিম", "রুটি"]:
    orders.put(order)      # বেল্ট ভরা থাকলে এখানে অপেক্ষা করে
for _ in workers:
    orders.put(None)       # প্রতি কর্মীকে "ছুটি"
for w in workers:
    w.join()

print(sorted(done.get() for _ in range(4)))
```

```text [আউটপুট]
['কেক ✓', 'চা ✓', 'ডিম ✓', 'রুটি ✓']
```

`Queue` নিজেই lock সামলায়। `maxsize` থাকায় যে রাখে সে খুব এগিয়ে গিয়ে মেমরি ভরাতে পারে না। এই নকশার নাম **producer-consumer**। Process-এর মধ্যে চাইলে `multiprocessing.Queue`।

| টুল | কাজ |
| --- | --- |
| `Lock` | একবারে একজন |
| `RLock` | একই thread একই lock আবার নিতে পারে |
| `Semaphore(n)` | একবারে n জন |
| `Event` | "শুরু করো" বা "থামো" বলে সবাইকে জানানো |
| `Queue` | কাজ হাতবদল, বেশিরভাগ সময় এটিই যথেষ্ট |

### ৬. মাঝামাঝি পথ: একাধিক interpreter (3.14)

Python 3.14 থেকে এক process-এর ভেতরেই কয়েকটি আলাদা interpreter চালানো যায়। প্রত্যেকের **নিজের GIL**, অর্থাৎ নিজের ছুরি, কিন্তু রান্নাঘর একটিই:

```python [চালাবেন না]
from concurrent.futures import InterpreterPoolExecutor

def count_primes(limit):
    return sum(all(n % d for d in range(2, int(n**0.5) + 1)) for n in range(2, limit))

if __name__ == "__main__":
    with InterpreterPoolExecutor() as pool:
        print(list(pool.map(count_primes, [10_000, 20_000, 30_000])))
```

ফল `ProcessPoolExecutor`-এর মতোই। আলাদা process লাগে না, তবে ভ্যারিয়েবল ভাগ হয় না, আর C-তে লেখা অনেক লাইব্রেরি এখনও এতে চলে না। আজকের প্রজেক্টে `ProcessPoolExecutor` নিরাপদ, এটি জেনে রাখুন আগামীর জন্য।

## বলুন তো, thread না process?

১. ২০০টি ওয়েবসাইট চালু আছে কি না দেখা।
২. ৫০টি ভিডিওর সাইজ কমানো, নিজের Python কোডে।
৩. ১০টি বড় ফাইল কপি।

::: details উত্তর দেখুন
১. Thread (বা async): শুধু অপেক্ষা।
২. Process: খাটুনি।
৩. Thread হতে পারে, তবে ডিস্ক একটিই; অনেকগুলো একসাথে দিলে লাভ কম, কখনো ধীরও। মেপে দেখুন।
:::

## সাধারণ ভুল

**১. হিসাবের কাজে thread।** GIL-এর জন্য গতি বাড়ে না। (NumPy-র মতো C-তে লেখা কাজ অনেক সময় GIL ছেড়ে দেয়, সেখানে বাড়তে পারে।)

**২. `max_workers=500`।** অপর পক্ষের সার্ভার আপনাকে আটকে দেবে। ৫-২০ দিয়ে শুরু করুন।

**৩. দুটি lock উল্টো ক্রমে নেওয়া।** দুজন দুজনের জন্য চিরকাল অপেক্ষা করে, **deadlock**। সবসময় একই ক্রমে নিন।

**৪. আগেই জটিল করা।** একে একে চালিয়ে ৩ সেকেন্ড লাগলে থাক না!

**নতুন খবর:** Python 3.13 থেকে GIL ছাড়া (free-threaded) একটি আলাদা build আছে, 3.14-এ সেটি আনুষ্ঠানিকভাবে সমর্থিত, তবে এখনো ডিফল্ট নয়। সব লাইব্রেরিও তৈরি নয়।

## পাঁচ লাইনে সারাংশ

1. আগে জানুন সময় যায় অপেক্ষায়, না হিসাবে।
2. অপেক্ষা: `ThreadPoolExecutor`। হিসাব: `ProcessPoolExecutor`।
3. `.result()` না ডাকলে error চাপা পড়ে।
4. ভাগ করা তথ্যে lock, আরও ভালো ভাগ না করা।
5. Process-এ `if __name__ == "__main__":` লাগবেই।

## নিজেকে যাচাই করুন

**১. ৮ core, হিসাবের কাজ। ৮ process দিলে কি ৮ গুণ দ্রুত?**

::: details উত্তর
সাধারণত কম। চালু করা, ডেটা কপি, আর যে অংশ ভাগ করা যায় না, সবই সময় নেয়।
:::

**২. `count += 1` কি thread-এ নিরাপদ?**

::: details উত্তর
না। এটি আসলে তিন ধাপ: পড়ো, বাড়াও, লেখো। মাঝখানে অন্য thread ঢুকতে পারে।
:::

## হাতে-কলমে

৫টি ওয়েবসাইটের status একসাথে দেখুন, প্রতিটিতে `timeout=5`, ব্যর্থ হলে কারণসহ। তারপর একে একে চালিয়ে সময় মেলান।

## রিভিশন

- ভাত আর পেঁয়াজ, কোনটি কী?
- GIL কী আটকায়, কী আটকায় না?
- Race condition ব্যাংকের উদাহরণে বলুন।
