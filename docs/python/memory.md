# ৪৮. Memory কীভাবে চলে

> **এই অধ্যায় শেষে পারবেন:** Python কখন মেমরি ফেরত দেয় তা বুঝতে, আর মেমরি বেড়ে যাওয়ার কারণ খুঁজে বের করতে।
>
> **আগে জানা দরকার:** [ভ্যারিয়েবল (ট্যাগের ধারণা)](./variables), [ক্লাস](./oop-basics), [Generator](./iter-gen)

## গল্প দিয়ে শুরু

সার্ভার চালু হয় ২০০ MB নিয়ে। তিন দিন পরে ৪ GB, তারপর বন্ধ। Python তো নিজেই মেমরি পরিষ্কার করে, তাহলে? কেউ একজন পুরনো জিনিসে **ট্যাগ লাগিয়ে রেখেছে**, তাই ফেলা যাচ্ছে না।

## সহজ করে ভাবুন: লাগেজ আর ট্যাগ

দ্বিতীয় অধ্যায়ের ট্যাগ মনে আছে? বিমানবন্দরে প্রতিটি লাগেজে কতগুলো ট্যাগ ঝুলছে তা গোনা হয়। শেষ ট্যাগটি খুললেই লাগেজ সরিয়ে ফেলা হয়। এই গোনার নাম **reference counting**।

সমস্যা: দুটি লাগেজ একে অপরের গায়ে ট্যাগ লাগালে গোনা কখনো শূন্য হয় না। তাই মাঝে মাঝে একজন পরিদর্শক আসেন, **garbage collector**, আর এমন বিচ্ছিন্ন জোড়া খুঁজে সরান।

## কোডে দেখি

### ১. ট্যাগ গোনা

```python
import weakref

class Photo:
    pass

photo = Photo()
gone = weakref.finalize(photo, print, "ছবি মেমরি থেকে গেল")

album = [photo]
del photo
print("একটি ট্যাগ গেল, আছে:", gone.alive)
album.clear()
print("আছে:", gone.alive)
```

```text [আউটপুট]
একটি ট্যাগ গেল, আছে: True
ছবি মেমরি থেকে গেল
আছে: False
```

`del` জিনিসটি মোছে না, শুধু **একটি ট্যাগ খোলে**। শেষ ট্যাগ (album-এর) যেতেই মুছল।

### ২. একে অপরকে ধরে রাখা

```python
import gc

class Node:
    def __init__(self):
        self.friend = None

gc.disable()
a, b = Node(), Node()
a.friend, b.friend = b, a
watch = weakref.ref(a)
del a, b
print("গোনায় মোছেনি:", watch() is not None)
gc.collect()
gc.enable()
print("পরিদর্শকের পর:", watch() is not None)
```

```text [আউটপুট]
গোনায় মোছেনি: True
পরিদর্শকের পর: False
```

(`gc.disable()` শুধু দেখানোর জন্য। আসল কোডে gc-কে নিজের মতো থাকতে দিন।)

### ৩. কে কত নিচ্ছে

```python
import sys
import tracemalloc

print(sys.getsizeof([1, 2, 3]) < sys.getsizeof([1, 2, 3] * 100))

tracemalloc.start()
big = [str(n) * 10 for n in range(50_000)]
top = tracemalloc.take_snapshot().statistics("lineno")[0]
tracemalloc.stop()
print(top.size > 1_000_000, top.count > 10_000)
```

```text [আউটপুট]
True
True True
```

`getsizeof` শুধু **বাক্সটি** মাপে, ভেতরের জিনিস নয়। আসল গোয়েন্দা `tracemalloc`: `print(top)` দিলে ঠিক কোন ফাইলের কোন লাইন সবচেয়ে বেশি মেমরি নিয়েছে তা দেখায়। দুই সময়ের snapshot `compare_to` দিয়ে মেলালে "কী বাড়ছে" ধরা পড়ে।

### ৪. লাখ লাখ object: \_\_slots\_\_

```python
class Loose:
    def __init__(self, x, y):
        self.x, self.y = x, y

class Tight:
    __slots__ = ("x", "y")

    def __init__(self, x, y):
        self.x, self.y = x, y

print(hasattr(Loose(1, 2), "__dict__"), hasattr(Tight(1, 2), "__dict__"))
try:
    Tight(1, 2).z = 3
except AttributeError:
    print("নতুন attribute নয়")
```

```text [আউটপুট]
True False
নতুন attribute নয়
```

সাধারণ object-এর সাথে একটি ডিকশনারির জায়গা থাকে। `__slots__` সেটি বাদ দেয়, লাখ লাখ object-এ ভালো সাশ্রয়। সহজে: `@dataclass(slots=True)`। অল্প object-এ দরকার নেই।

### ৫. Cache যেন চিরকাল না ধরে রাখে

```python
cache = weakref.WeakValueDictionary()

class Image:
    def __init__(self, name):
        self.name = name

logo = Image("logo")
cache["logo"] = logo
print("logo" in cache)
del logo
print("logo" in cache)
```

```text [আউটপুট]
True
False
```

**Weak reference** হলো এমন ট্যাগ যা গোনায় ধরা হয় না: "থাকলে দাও, না থাকলে নেই"।

## বলুন তো, লিক কোথায়?

```python [চালাবেন না]
history = []

def handle(request):
    history.append(request)
    return process(request)
```

::: details উত্তর দেখুন
`history` global, কখনো খালি হয় না। প্রতিটি request চিরকাল থেকে যায়। Python-এ "মেমরি লিক" প্রায় সবসময় এটাই: বাড়তেই থাকা একটি list, dict বা `@cache`। সমাধান: `deque(maxlen=1000)`, বা `@lru_cache(maxsize=1000)`।
:::

## সাধারণ ভুল

**১. সবখানে `del` আর `gc.collect()`।** ফাংশন শেষ হলে ভেতরের নাম এমনিই যায়। খুব কমই লাগে।

**২. Method-এ `@cache`।** `self`-ও cache-এ আটকে থাকে, object আর মোছে না। এক object-এর হিসাবে `@cached_property` নিন।

**৩. পরিষ্কারের কাজ `__del__`-এ।** কখন চলবে নিশ্চিত নয়। `with` নিন ([Context Manager](./context-managers))।

**৪. Python মেমরি ছাড়ল, OS-এ তবু কমল না।** সব সময় লিক নয়: Python কিছু মেমরি পরে কাজে লাগাতে হাতে রাখে। **বাড়তেই থাকলে** চিন্তা করুন।

## পাঁচ লাইনে সারাংশ

1. শেষ ট্যাগ খুললেই object মোছে।
2. একে অপরকে ধরে রাখা জোড়া সরায় garbage collector।
3. লিক মানে সাধারণত বাড়তে থাকা global list, dict বা cache।
4. খোঁজার টুল `tracemalloc`।
5. বড় ডেটায় generator, লাখ object-এ `slots`।

## নিজেকে যাচাই করুন

**১. `a = [1]; b = a; del a`, লিস্ট কি মুছল?**

::: details উত্তর
না, `b`-র ট্যাগ আছে।
:::

**২. ১০ GB ফাইলের লাইন গুনবেন, মেমরি বাঁচিয়ে।**

::: details উত্তর
`sum(1 for _ in file)`। একবারে একটি লাইন।
:::

## হাতে-কলমে

একটি `RecentCache(maxsize)` বানান যা সর্বোচ্চ `maxsize`টি রাখে, ভরলে সবচেয়ে অনেকদিন অব্যবহৃতটি বাদ দেয় (LRU)। ইঙ্গিত: `OrderedDict` ও `move_to_end`।

::: details সমাধান
```python
from collections import OrderedDict

class RecentCache:
    def __init__(self, maxsize):
        self.maxsize = maxsize
        self._data = OrderedDict()

    def get(self, key, default=None):
        if key not in self._data:
            return default
        self._data.move_to_end(key)
        return self._data[key]

    def set(self, key, value):
        self._data[key] = value
        self._data.move_to_end(key)
        if len(self._data) > self.maxsize:
            self._data.popitem(last=False)

c = RecentCache(2)
c.set("a", 1)
c.set("b", 2)
c.get("a")
c.set("c", 3)
print(c.get("a"), c.get("b"), c.get("c"))
```

```text [আউটপুট]
1 None 3
```
`a` একটু আগে ব্যবহার হয়েছে, তাই বাদ পড়েছে `b`।
:::

## রিভিশন

- `del` আসলে কী করে?
- Reference counting কোন পরিস্থিতিতে ব্যর্থ?
- সার্ভারের মেমরি বাড়ছে, কোথায় আগে খুঁজবেন?
