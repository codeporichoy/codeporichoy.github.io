# ৪০. Connection pool

> **এই অধ্যায় শেষে পারবেন:** একটি connection-এর দাম মাপতে, app-এ pool বসাতে, pool কত বড় হবে তা হিসাব করতে, আর PgBouncer কখন লাগে বলতে।
>
> **আগে জানা দরকার:** [Python থেকে](./from-app)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

দোকানে প্রতিটি অতিথির জন্য রিনা **নতুন কর্মচারী** নিয়োগ দেন: পরিচয়পত্র দেখা, চাবি দেওয়া, পোশাক দেওয়া। কর্মচারী এক কাপ চা দেন। তারপর তাঁকে বিদায়। পরের অতিথি? আবার নিয়োগ।

মামা বললেন, "পাঁচজন স্থায়ী রাখো। কাজ শেষে কোণায় দাঁড়াবে, ডাকলেই আসবে।"

## সহজ করে ভাবুন

PostgreSQL-এ প্রতিটি connection একটি **আলাদা process**। খুলতে সময়, রাখতে memory। **Pool** কয়েকটি খুলে রাখে। কেউ এলে ধার দেয়, শেষে ফেরত নেয়। সব ব্যস্ত হলে নতুনজন লাইনে।

## কোডে দেখি

```bash
pip install "psycopg[binary,pool]"
```

### ১. নিয়োগের দাম

```python
import threading
import time
import psycopg
from psycopg_pool import ConnectionPool, PoolTimeout

URL = "postgresql://postgres:secret@localhost/play"

def timed(label, work, times=100):
    began = time.perf_counter()
    for _ in range(times):
        work()
    print(f"{label:22} {(time.perf_counter() - began) * 1000 / times:5.2f} ms each")

def hire_every_time():
    with psycopg.connect(URL) as db:
        db.execute("SELECT 1").fetchone()

pool = ConnectionPool(URL, min_size=5, max_size=5, open=True)
pool.wait()

def borrow():
    with pool.connection() as db:
        db.execute("SELECT 1").fetchone()

timed("new connection", hire_every_time)
timed("from the pool", borrow)
```

```text [নমুনা আউটপুট]
new connection          6.64 ms each
from the pool           0.28 ms each
```

এটি একই যন্ত্রে। দূরের server-এ TLS-সহ নতুন connection আরও কয়েকবার যাওয়া-আসা নেয়, তফাত আরও বড়।

### ২. বড় pool মানেই দ্রুত?

২০০টি কাজ, প্রতিটিতে CPU-র একটু খাটুনি। Pool-এর আকার বদলে দেখি:

```python
def crowd(size, jobs=200):
    with ConnectionPool(URL, min_size=size, max_size=size, open=True) as pool:
        pool.wait()
        todo = list(range(jobs))
        def worker():
            while todo:
                try:
                    todo.pop()
                except IndexError:
                    return
                with pool.connection() as db:
                    db.execute("SELECT sum(sqrt(n)) FROM generate_series(1, 60000) n").fetchone()
        workers = [threading.Thread(target=worker) for _ in range(size)]
        began = time.perf_counter()
        for one in workers:
            one.start()
        for one in workers:
            one.join()
        return time.perf_counter() - began

for size in (1, 4, 8, 16, 64):
    print(f"{size:3} connections: {crowd(size):.2f} s")
```

```text [নমুনা আউটপুট]
  1 connections: 1.33 s
  4 connections: 0.37 s
  8 connections: 0.29 s
 16 connections: 0.25 s
 64 connections: 0.24 s
```

১ থেকে ৪-এ বড় লাভ, ৮-এর পরে প্রায় কিছুই না, এই যন্ত্রের CPU-ই তখন সীমা। ৬৪ জন কর্মচারী, কিন্তু চুলা ১২টি। বাকিরা শুধু ভিড় করে, আর প্রতিটি process-এর memory আলাদা।

একটি পুরোনো ভালো শুরু: **core × ২ + কয়েকটি**। ৮ core-এ ২০-এর মতো। তারপর মাপুন।

### ৩. Pool শেষ হলে

```python
small = ConnectionPool(URL, min_size=2, max_size=2, timeout=0.5, open=True)
small.wait()
kept = [small.getconn(), small.getconn()]          # somebody took them and forgot
try:
    with small.connection() as db:
        db.execute("SELECT 1")
except PoolTimeout as problem:
    print("PoolTimeout:", problem)
for one in kept:
    small.putconn(one)
with small.connection() as db:
    print("after giving back:", db.execute("SELECT 1").fetchone())
small.close()
pool.close()
```

```text [আউটপুট]
PoolTimeout: couldn't get a connection after 0.50 sec
after giving back: (1,)
```

`timeout` থাকা জরুরি। অসীম অপেক্ষার চেয়ে দ্রুত "এখন ব্যস্ত" ভালো।

## মোট হিসাব, একা নয়

```text
৮টি server × ৪টি process × pool ১০ = ৩২০ connection
max_connections = ১০০ (ডিফল্ট)          → "too many clients already"
```

প্রতিটি app নিজের pool ছোট ভাবে, যোগ করলে বিশাল। দুই পথ: প্রতিটি ছোট করুন (৩২০-র বদলে ৩২ × ২ = ৬৪), বা মাঝে একজন বসান।

**PgBouncer:** হাজার app connection নেয়, ভেতরে মাত্র কয়েকটি আসল। সাধারণত **transaction mode**: শুধু `BEGIN` থেকে `COMMIT` পর্যন্ত ধার। তাই দুই transaction-এর মাঝে কিছু মনে রাখা যায় না: `SET`, session-এর advisory lock, `LISTEN` ভেঙে যায়। (Protocol-এর prepared statement নতুন PgBouncer-এ চলে।) `SET LOCAL` ঠিক আছে, কারণ transaction-এর ভেতরেই শেষ।

Serverless-এ (প্রতি অনুরোধে নতুন process) এমন একজন প্রায় বাধ্যতামূলক।

## বলুন তো, কোথায় আটকাল?

একটি API দিনে ঠিক চলে। একদিন payment company ধীর হলো, আর **মেনু দেখানোও** বন্ধ। Code:

```python
with pool.connection() as db:
    order = load(db, order_id)
    answer = ask_payment_company(order)      # today: 20 seconds
    save(db, answer)
```

::: details উত্তর দেখুন
প্রতিটি অনুরোধ connection **হাতে নিয়ে** ২০ সেকেন্ড দাঁড়িয়ে। দশজন এলেই pool শেষ, মেনুর জন্যও connection নেই। দুটি আলাদা `with` করুন, মাঝে database ছাড়া company-কে ডাকুন।
:::

## সাধারণ ভুল

**১. প্রতি অনুরোধে নতুন `ConnectionPool(...)`।** Pool app শুরু হলে **একবার**।

**২. `max_connections = 5000`।** প্রতিটি process memory খায়, আর CPU ভাগাভাগিতে ব্যস্ত হয়। সংখ্যা নয়, লাইন ঠিক করুন।

**৩. Fork-এর আগে pool খোলা।** Gunicorn-এর মতো server process কাটলে দুই সন্তান একই socket-এ লেখে, উত্তর এলোমেলো। প্রতিটি process-এ আলাদা pool।

## পাঁচ লাইনে সারাংশ

1. Connection দামি, তাই ধার দিন, ফেলবেন না।
2. ছোট pool প্রায়ই বড়টির সমান বা দ্রুত।
3. সব server × process যোগ করে হিসাব।
4. Connection হাতে নিয়ে বাইরের কাজ নয়।
5. অনেক app হলে মাঝে PgBouncer।

## নিজেকে যাচাই করুন

**১. ১০টি connection দিয়ে সেকেন্ডে কত অনুরোধ, প্রতিটি ৫ ms ধরে রাখলে?**

::: details উত্তর
একটি connection সেকেন্ডে ২০০, দশটি **২০০০**। তাই "হাজার user মানে হাজার connection" নয়। ধরে রাখার সময় কমানোই আসল লাভ।
:::

**২. Pool-এর connection মরে গেলে (server restart)?**

::: details উত্তর
পরের ধার নেওয়া জন error পান। Pool-এ যাচাই চালু করুন (`check=ConnectionPool.check_connection`), আর `max_lifetime` দিন যেন পুরোনোগুলো নিজে বদলায়। App-এ একবার আবার চেষ্টা তো থাকবেই।
:::

## হাতে-কলমে

নিজের ছোট pool লিখুন: `queue.Queue` দিয়ে, `with pool.connection()` চলে, ভুল হলেও ফেরত যায়, আর transaction খোলা থাকলে ফেরানোর আগে `ROLLBACK`।

::: details সমাধান
```python
import contextlib
import queue

class TinyPool:
    def __init__(self, url, size):
        self.free = queue.Queue()
        for _ in range(size):
            self.free.put(psycopg.connect(url))

    @contextlib.contextmanager
    def connection(self, timeout=1):
        db = self.free.get(timeout=timeout)
        try:
            yield db
            db.commit()
        finally:
            db.rollback()                      # does nothing after a commit, cleans up after an error
            self.free.put(db)

tiny = TinyPool(URL, 1)
with contextlib.suppress(psycopg.Error), tiny.connection() as db:
    db.execute("SELECT 1 / 0")
with tiny.connection() as db:
    print("still works:", db.execute("SELECT 1").fetchone(), "free now:", tiny.free.qsize())
print("free after:", tiny.free.qsize())
tiny.free.get().close()
```

```text [আউটপুট]
still works: (1,) free now: 0
free after: 1
```

`rollback()` না থাকলে দ্বিতীয়জন আগেরজনের ভাঙা transaction পেতেন: `current transaction is aborted`।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একটি connection PostgreSQL-এ কী?
- ৬টি server, ৩ process, pool ৮: মোট কত?
- Transaction mode-এ কী কী চলে না?
