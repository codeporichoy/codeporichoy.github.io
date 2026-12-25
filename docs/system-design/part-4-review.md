# 🛠 Part 4: Project ও Revision

পাঁচ অধ্যায়ের সব এক জায়গায়: আসল app-এ বসানোর মতো একটি ছোট cache, যেটি আকার জানে, মেয়াদ জানে, ভিড় সামলায়, আর নিজের হিসাব নিজে দেয়।

## Project: এক decorator-এ সব

### ধাপ ১: LRU + TTL + jitter + single flight

```python
import random, threading, time
from collections import Counter, OrderedDict
from functools import wraps

class SmartCache:
    def __init__(self, size=1000, clock=time.monotonic, seed=None):
        self.size, self.clock = size, clock
        self.items, self.stats = OrderedDict(), Counter()
        self.lock, self.loading = threading.Lock(), {}
        self.rng = random.Random(seed)

    def cached(self, ttl):
        def wrap(load):
            @wraps(load)
            def wrapper(*args):
                return self._get((load.__name__, *args), lambda: load(*args), ttl)
            wrapper.forget = lambda *args: self.forget((load.__name__, *args))
            return wrapper
        return wrap

    def forget(self, key):
        with self.lock:
            self.items.pop(key, None)

    def _get(self, key, load, ttl):
        with self.lock:
            value, expires = self.items.get(key, (None, 0))
            if self.clock() < expires:
                self.items.move_to_end(key)
                self.stats["hit"] += 1
                return value
            waiting = self.loading.get(key)
            mine = waiting is None
            if mine:
                waiting = self.loading[key] = {"done": threading.Event()}
        if not mine:
            self.stats["waited"] += 1
            waiting["done"].wait()
            if "error" in waiting:
                raise waiting["error"]
            return waiting["value"]
        try:
            waiting["value"] = load()
            with self.lock:
                life = ttl * self.rng.uniform(0.9, 1.1)
                self.items[key] = (waiting["value"], self.clock() + life)
                self.items.move_to_end(key)
                self.stats["miss"] += 1
                if len(self.items) > self.size:
                    self.items.popitem(last=False)
                    self.stats["evicted"] += 1
            return waiting["value"]
        except Exception as error:
            waiting["error"] = error
            raise
        finally:
            with self.lock:
                self.loading.pop(key, None)
            waiting["done"].set()

now = [0.0]
cache = SmartCache(size=2, clock=lambda: now[0], seed=1)
db_calls = Counter()

@cache.cached(ttl=60)
def price(item):
    db_calls[item] += 1
    return {"tea": 10, "cake": 40, "bun": 15}[item]

for item in ("tea", "tea", "cake", "tea", "bun", "cake"):
    price(item)
print(dict(cache.stats), dict(db_calls))
```

```text [আউটপুট]
{'miss': 4, 'hit': 2, 'evicted': 2} {'tea': 1, 'cake': 2, 'bun': 1}
```

আকার ২, তাই `bun` ঢুকতে `cake` গেল (`tea` এইমাত্র ছোঁয়া), আর `cake` আবার চাইতেই দ্বিতীয় database ডাক।

### ধাপ ২: মেয়াদ, আর হাতে মোছা

```python
now[0] = 100
price("cake")
print("after the TTL:", db_calls["cake"], "loads of cake")
price.forget("cake")
price("cake")
print("after forget :", db_calls["cake"])
```

```text [আউটপুট]
after the TTL: 3 loads of cake
after forget : 4
```

### ধাপ ৩: পঞ্চাশজন একসাথে

```python
slow_calls = Counter()

@cache.cached(ttl=60)
def homepage():
    slow_calls["db"] += 1
    time.sleep(0.05)
    return "<h1>Rina's tea</h1>"

threads = [threading.Thread(target=homepage) for _ in range(50)]
for t in threads: t.start()
for t in threads: t.join()
print("50 visitors,", slow_calls["db"], "database call")
```

```text [আউটপুট]
50 visitors, 1 database call
```

### ধাপ ৪: ভাঙা database

```python
state = {"broken": True}

@cache.cached(ttl=60)
def stock():
    if state["broken"]:
        raise ConnectionError("db is down")
    return 7

try:
    stock()
except ConnectionError as error:
    print("error passed through:", error)
state["broken"] = False
print("and it was not remembered:", stock())
```

```text [আউটপুট]
error passed through: db is down
and it was not remembered: 7
```

### নিজে বাড়ান

- `stale` যোগ করুন: `load` ব্যর্থ হলে, পুরোনো মান থাকলে সেটিই ফেরত।
- `None` (মানে "নেই") আলাদা ছোট TTL-এ রাখুন।
- `hit ÷ মোট` মিনিটে একবার log-এ লিখুন।

## মিশ্র প্রশ্ন

**১. Hit ratio ৯৫% থেকে ৮৫%-এ নামল। Database-এর ভার কতগুণ?**

::: details উত্তর
৫% থেকে ১৫%, তিনগুণ। "মাত্র ১০%" শুনে শান্ত থাকবেন না।
:::

**২. দাম বদলে database-এ লেখা হলো, cache মোছার আগেই app মরল। কতক্ষণ বাসি থাকবে?**

::: details উত্তর
TTL পর্যন্ত। TTL না থাকলে চিরকাল। তাই TTL শেষ জাল, আর পাকা সমাধান CDC-র worker।
:::

**৩. প্রতি রাতে রিপোর্ট চলার পরে সকালের site ধীর। LRU cache। কেন?**

::: details উত্তর
রিপোর্ট সব জিনিস একবার করে ছুঁয়ে গরম জিনিসগুলো ভাসিয়ে দিয়েছে (scan)। রিপোর্টকে cache এড়াতে বলুন, বা LFU ধরনের policy।
:::

**৪. Redis cluster-এ একটি node ১০০%, বাকিরা ফাঁকা। নতুন node দিলে সারবে?**

::: details উত্তর
না, hot key এক জায়গাতেই থাকবে। Key-র কয়েকটি copy, বা app-এর memory-তে দুই সেকেন্ড।
:::

**৫. (Part 3 থেকে) Cache server একটি বাড়াতেই hit ratio প্রায় শূন্য। কেন?**

::: details উত্তর
`hash % n`। প্রায় সব key-র ঘর বদলেছে। Consistent hashing বা স্থির বালতি।
:::

**৬. (Part 1 থেকে) ৫০টি app server, প্রতিটিতে ৫০০ MB নিজের cache, নাকি এক জায়গায় ২৫ GB Redis?**

::: details উত্তর
নিজের memory-তে একই জিনিস ৫০ বার রাখা, তাই আসলে মাত্র ৫০০ MB আলাদা জিনিস। Redis-এ ২৫ GB আলাদা জিনিস, একটু ধীর। সাধারণত Redis, সাথে অতি গরম কয়েকটি জিনিস memory-তে।
:::

## রিভিশন

- [ ] Cache-aside চোখ বন্ধ করে লিখতে পারি
- [ ] Delete কেন update-এর চেয়ে নিরাপদ, গল্পে বলতে পারি
- [ ] LRU হাতে লিখতে পারি
- [ ] Stampede, avalanche, penetration, hot key আলাদা করতে পারি
- [ ] `Cache-Control`-এর তিনটি লাইন কারণসহ লিখতে পারি

সবগুলো পারলে [Part 5: Distributed System](./cap-theorem)। এই বইয়ের সবচেয়ে মাথা-ঘোরানো আর সবচেয়ে মজার অংশ।
