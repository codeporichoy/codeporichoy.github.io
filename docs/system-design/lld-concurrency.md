# ৫২. LLD-তে Concurrency: একসাথে দুজন

> **এই অধ্যায় শেষে পারবেন:** Race condition ইচ্ছা করে ঘটাতে ও সারাতে, deadlock এড়াতে, আর একটি bounded queue ও thread pool লিখতে।
>
> **আগে জানা দরকার:** [Transaction](./transactions), Python-এর [threading](/python/concurrency)

## গল্প দিয়ে শুরু

শেষ সিঙ্গারা নিয়ে আবার ঝামেলা, এবার database নেই, এক program-এর ভেতরেই। দুই thread একসাথে `if stock > 0` দেখল, দুজনেই "হ্যাঁ" পেল।

LLD interview-তে class ভালো হলে শেষ প্রশ্নটি প্রায় নিশ্চিত: **"দুজন একসাথে এলে?"**

## সহজ করে ভাবুন: ছোট ঘর, একটি চাবি

**Critical section** হলো ছোট একটি ঘর, যেখানে একবারে একজন। **Lock** তার চাবি। দুটি নিয়ম: ঘরে ঢোকার আগে চাবি নিন, আর ভেতরে **যত কম সম্ভব** কাজ করুন, বাইরে সবাই দাঁড়িয়ে।

## কোডে দেখি

### ১. Race ঘটানো

```python
import threading

class Shop:
    def __init__(self, stock):
        self.stock, self.sold = stock, 0
    def buy(self, pause=lambda: None):
        if self.stock > 0:
            pause()
            self.stock -= 1
            self.sold += 1
            return True
        return False

def two_buyers(shop):
    both_checked = threading.Barrier(2)
    threads = [threading.Thread(target=shop.buy, args=(both_checked.wait,)) for _ in range(2)]
    for t in threads: t.start()
    for t in threads: t.join()
    return f"sold {shop.sold}, stock {shop.stock}"

print(two_buyers(Shop(1)))
```

```text [আউটপুট]
sold 2, stock -1
```

`Barrier` দুজনকে ঠিক খারাপ মুহূর্তে মিলিয়ে দেয়। আসল জীবনে এটি লাখে একবার ঘটে, তাই test-এ ধরা পড়ে না, production-এ পড়ে।

"Python-এ GIL আছে, তাই সমস্যা নেই" ভুল ধারণা। GIL এক একটি ছোট ধাপ বাঁচায়, "দেখা + কমানো" জোড়াটি নয়। আর free-threaded Python-এ তো GIL-ই নেই।

### ২. Lock

```python
class SafeShop(Shop):
    def __init__(self, stock):
        super().__init__(stock)
        self.lock = threading.Lock()
    def buy(self):
        with self.lock:
            return super().buy()

shop = SafeShop(50)
threads = [threading.Thread(target=shop.buy) for _ in range(200)]
for t in threads: t.start()
for t in threads: t.join()
print(f"200 buyers: sold {shop.sold}, stock {shop.stock}")
```

```text [আউটপুট]
200 buyers: sold 50, stock 0
```

`with` নিলে error হলেও চাবি ফেরত আসে। হাতে `acquire()` লিখলে একদিন `release()` বাদ যাবে।

### ৩. Deadlock

মিতু ভোলাকে টাকা পাঠাচ্ছে, ভোলা মিতুকে, একই মুহূর্তে। প্রত্যেকে নিজের account-এর চাবি নিয়ে অন্যেরটির জন্য দাঁড়িয়ে, চিরকাল।

```python
class Account:
    def __init__(self, number, balance):
        self.number, self.balance, self.lock = number, balance, threading.Lock()

def transfer(a, b, amount):
    first, second = sorted((a, b), key=lambda x: x.number)
    with first.lock, second.lock:
        if a.balance >= amount:
            a.balance -= amount
            b.balance += amount

mitu, bhola = Account(1, 1000), Account(2, 1000)
threads = [threading.Thread(target=transfer, args=pair) for _ in range(300) for pair in ((mitu, bhola, 1), (bhola, mitu, 1))]
for t in threads: t.start()
for t in threads: t.join()
print("no deadlock, total still", mitu.balance + bhola.balance)
```

```text [আউটপুট]
no deadlock, total still 2000
```

ওষুধ এক লাইনে: **সবাই একই ক্রমে চাবি নেবে**, ছোট নম্বর আগে। আরেকটি উপায়: চাবি না পেলে কিছুক্ষণ পরে হাল ছেড়ে আবার শুরু (`acquire(timeout=1)`)।

### ৪. Producer-consumer, নিজের হাতে

```python
from collections import deque

class BoundedQueue:
    def __init__(self, size):
        self.items, self.size = deque(), size
        self.changed = threading.Condition()
        self.longest = 0
    def put(self, item):
        with self.changed:
            while len(self.items) >= self.size:
                self.changed.wait()
            self.items.append(item)
            self.longest = max(self.longest, len(self.items))
            self.changed.notify_all()
    def get(self):
        with self.changed:
            while not self.items:
                self.changed.wait()
            item = self.items.popleft()
            self.changed.notify_all()
            return item

q, got = BoundedQueue(5), []
def cook():
    for n in range(100): q.put(n)
def waiter():
    for _ in range(100): got.append(q.get())
threads = [threading.Thread(target=f) for f in (cook, waiter)]
for t in threads: t.start()
for t in threads: t.join()
print("in order:", got == list(range(100)), "| never more than", q.size, "waiting:", q.longest <= 5)
```

```text [আউটপুট]
in order: True | never more than 5 waiting: True
```

`if` নয়, **`while`**। জেগে উঠে আবার দেখতে হয়, কারণ আপনার আগে আরেকজন জেগে জিনিসটি নিয়ে নিতে পারে। আসল কাজে `queue.Queue(maxsize=5)` নিন, কিন্তু interview-তে এটি হাতে লিখতে বলে।

### ৫. ছোট thread pool

```python
class Pool:
    def __init__(self, workers):
        self.tasks = BoundedQueue(1000)
        self.threads = [threading.Thread(target=self._work) for _ in range(workers)]
        for t in self.threads: t.start()
    def _work(self):
        while (task := self.tasks.get()) is not None:
            try:
                task()
            except Exception:
                pass
    def submit(self, task): self.tasks.put(task)
    def close(self):
        for _ in self.threads: self.tasks.put(None)
        for t in self.threads: t.join()

shop, pool = SafeShop(30), Pool(4)
for _ in range(100):
    pool.submit(shop.buy)
pool.submit(lambda: 1 / 0)
pool.close()
print("4 workers sold", shop.sold)
```

```text [আউটপুট]
4 workers sold 30
```

`None` পাঠিয়ে "বাড়ি যাও" বলার কৌশলের নাম poison pill। `try` না থাকলে একটি খারাপ কাজ একজন worker-কে মেরে ফেলত, নীরবে।

## Lock ছাড়াই, পারলে

| উপায় | উদাহরণ |
| --- | --- |
| বদলাবেন না | `frozen` dataclass, নতুন copy ফেরত |
| ভাগ করবেন না | প্রত্যেকের নিজের ডেটা, শেষে মেলানো |
| একজনকেই দিন | সব বদল এক queue-তে, একজন worker |
| ছোট ছোট lock | পুরো দোকানে নয়, প্রতি জিনিসে একটি |

শেষেরটিতে: পুরো হলের বদলে প্রতি seat-এ lock দিলে হাজারজন একসাথে আলাদা seat নিতে পারেন ([অধ্যায় ৫৬](./movie-ticket))। দাম: বেশি lock, deadlock-এর বেশি সুযোগ।

## বলুন তো, কী ভুল?

```python [চালাবেন না]
def get(self, key):
    if key not in self.cache:
        with self.lock:
            self.cache[key] = load(key)
    return self.cache[key]
```

::: details উত্তর দেখুন
দশজন একসাথে "নেই" দেখলে, একজন একজন করে ঢুকে **দশবার** load করবে। Lock-এর ভেতরে আবার দেখতে হয় (**double-checked locking**):

```python [চালাবেন না]
    if key not in self.cache:
        with self.lock:
            if key not in self.cache:
                self.cache[key] = load(key)
```

আর `load` ধীর হলে lock-টি অন্য সব key-কেও আটকাচ্ছে, তাই [single flight](./cache-problems) আরও ভালো।
:::

## সাধারণ ভুল

**১. Lock ধরে network-এ ডাকা।** পুরো দোকান একজনের ফোন শেষ হওয়ার অপেক্ষায়। আগে আনুন, তারপর lock নিয়ে শুধু বসান।

**২. একই thread-এ একই `Lock` দুবার।** নিজের সাথে নিজে deadlock। হয় `RLock`, নয় (ভালো) ভেতরের method lock ছাড়া লিখুন।

**৩. অনেক server-এ `threading.Lock`-এ ভরসা।** সে শুধু এক process চেনে। সেখানে database বা [অধ্যায় ৩১](./distributed-locks)।

## পাঁচ লাইনে সারাংশ

1. দেখা আর করা, দুটির মাঝে কেউ ঢুকলেই race।
2. Lock ছোট রাখুন, `with` দিয়ে।
3. একাধিক lock সবাই একই ক্রমে।
4. অপেক্ষায় `while`, `if` নয়।
5. সবচেয়ে ভালো lock হলো যেটি লাগেইনি।

## নিজেকে যাচাই করুন

**১. Semaphore কী?**

::: details উত্তর
কয়েকটি চাবির lock। `Semaphore(3)` মানে একসাথে তিনজন, যেমন তিনটি database connection।
:::

**২. Read-write lock?**

::: details উত্তর
পাঠক অনেকজন একসাথে, লেখক একা। পড়া খুব বেশি হলে কাজের, নাহলে সাধারণ lock-ই দ্রুত।
:::

**৩. Async-এ race হয়?**

::: details উত্তর
হয়, প্রতিটি `await`-এ অন্যজন ঢুকতে পারে। "দেখা"-র পরে "করা"-র আগে `await` থাকলেই সাবধান।
:::

## হাতে-কলমে

`Semaphore` ব্যবহার করে দেখান, ২০টি কাজের মধ্যে কখনো ৩টির বেশি একসাথে চলে না।

::: details সমাধান
```python
import time

gate, guard = threading.Semaphore(3), threading.Lock()
inside = most = 0

def job():
    global inside, most
    with gate:
        with guard:
            inside += 1; most = max(most, inside)
        time.sleep(0.005)
        with guard:
            inside -= 1

threads = [threading.Thread(target=job) for _ in range(20)]
for t in threads: t.start()
for t in threads: t.join()
print("never more than 3 together:", most <= 3)
```

```text [আউটপুট]
never more than 3 together: True
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- GIL থাকলেও race হয় কেন?
- Deadlock এড়ানোর এক লাইনের নিয়ম?
- `wait()` কেন `while`-এর ভেতরে?
