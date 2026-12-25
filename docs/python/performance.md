# ৫৪. Performance: মেপে দ্রুত করা

> **এই অধ্যায় শেষে পারবেন:** কোড কোথায় ধীর তা অনুমান না করে মাপতে, আর ঠিক সেই জায়গাটি দ্রুত করতে।
>
> **আগে জানা দরকার:** [ডিকশনারি](./dictionaries), [সেট](./sets), [Decorator](./adv-decorators)

## গল্প দিয়ে শুরু

রিপোর্ট বানাতে ৬০ সেকেন্ড লাগে। দুদিন ধরে হিসাবের ফাংশনটি ঘষামাজা করলেন, এখন সেটি দ্বিগুণ দ্রুত। রিপোর্ট লাগে ৫৯ সেকেন্ড। হিসাবে আসলে যেত ২ সেকেন্ড; বাকি ৫৮ যেত একই query ৩০০ বার চালাতে। **আগে মাপেননি।**

## সহজ করে ভাবুন: যানজট

অফিস যেতে ৯০ মিনিট, তার ৭০ মিনিট যায় একটি মোড়ে। দামি গাড়ি কিনে লাভ নেই, ওই মোড়টি এড়ান। প্রোগ্রামেও সময়ের বেশিরভাগ যায় অল্প কয়েক লাইনে।

**ক্রম:** (১) ঠিকঠাক কাজ করান (২) test লিখুন (৩) মাপুন (৪) সবচেয়ে ধীরটি ঠিক করুন (৫) আবার মাপুন।

## কোডে দেখি

### ১. পুরো ছবি: cProfile

```bash
python -m cProfile -s cumulative report.py
```

```text
   ncalls  tottime  cumtime  filename:lineno(function)
        1    0.010   60.120  report.py:40(main)
      300    0.020   58.000  report.py:12(load_city)
        1    1.900    2.000  report.py:25(calculate)
```

- `ncalls`: কতবার ডাকা হয়েছে। ৩০০ দেখেই সন্দেহ!
- `tottime`: শুধু নিজের ভেতরের সময়।
- `cumtime`: নিজে আর যাদের ডেকেছে, সবার সময়।

চলমান সার্ভার না থামিয়ে দেখতে `py-spy top --pid ...`।

### ২. ছোট জিনিস মাপা: timeit

```python
from timeit import timeit

items = list(range(20_000))
as_set = set(items)

slow = timeit(lambda: 19_999 in items, number=200)
fast = timeit(lambda: 19_999 in as_set, number=200)
print("সেট অন্তত ১০ গুণ দ্রুত:", slow > fast * 10)
```

```text [আউটপুট]
সেট অন্তত ১০ গুণ দ্রুত: True
```

Terminal থেকেও: `python -m timeit "'-'.join(['a'] * 100)"`।

### ৩. সবচেয়ে বড় লাভ: ঠিক পাত্র

| কাজ | লিস্ট | সেট / dict | deque |
| --- | --- | --- | --- |
| আছে কি না (`in`) | O(n) | **O(1)** | O(n) |
| শেষে যোগ | O(1) | O(1) | O(1) |
| সামনে থেকে তোলা | O(n) | | **O(1)** |

O(n) মানে জিনিস দশ গুণ হলে সময়ও দশ গুণ। O(1) মানে প্রায় একই। বিস্তারিত: [Big O](/dsa/big-o-notation)।

```python
def common_slow(a, b):
    return [x for x in a if x in b]

def common_fast(a, b):
    lookup = set(b)
    return [x for x in a if x in lookup]

a, b = list(range(3000)), list(range(1500, 4500))
assert common_slow(a, b) == common_fast(a, b)
print(timeit(lambda: common_slow(a, b), number=1) > 10 * timeit(lambda: common_fast(a, b), number=1))
```

```text [আউটপুট]
True
```

একটি লাইন, `set(b)`। ৩০০০-এ চোখে পড়ে না, ৩ লাখে মিনিট বনাম মিলিসেকেন্ড।

### ৪. একই কাজ দুবার নয়

```python
from functools import lru_cache

calls = 0

@lru_cache(maxsize=1000)
def load_city(name):
    global calls
    calls += 1
    return name.upper()

for name in ["dhaka", "khulna"] * 150:
    load_city(name)
print(calls, load_city.cache_info().hits)
```

```text [আউটপুট]
2 298
```

গল্পের ৩০০ query হয়ে গেল ২টি। তবে ডেটা বদলালে cache পুরনো হয়, কখন ফেলবেন তা ভাবুন।

### ৫. তারপরও ধীর?

1. **তৈরি জিনিস:** `sum`, `sorted`, `"".join`, এগুলো C-তে লেখা।
2. **সংখ্যার পাহাড়:** [NumPy](./data-processing)।
3. **অপেক্ষা:** [thread বা async](./concurrency)।
4. **খাটুনি:** [process](./concurrency)।
5. **শেষ উপায়:** ধীর অংশটুকু Numba, Cython বা Rust-এ; অথবা PyPy interpreter।

### ৬. ধীর লুপটিই চাই: Numba ও C

NumPy-তে লেখা যায় না, এমন হিসাবের লুপ থাকলে **Numba** সেটিকে machine code বানায়:

```python [চালাবেন না]
import time
from numba import njit

def count_primes(limit):
    total = 0
    for n in range(2, limit):
        d = 2
        while d * d <= n:
            if n % d == 0:
                break
            d += 1
        else:
            total += 1
    return total

fast = njit(count_primes)
fast(10)   # প্রথম ডাকে compile হয়, তাই মাপার আগে একবার

for func in (count_primes, fast):
    start = time.perf_counter()
    print(func(300_000), f"{time.perf_counter() - start:.2f}s")
```

```text
25997 0.50s
25997 0.02s
```

একটি লাইনে প্রায় ২৫ গুণ (আমার মেশিনে, আপনার সংখ্যা আলাদা হবে)। কাজ করে সংখ্যা ও NumPy array-তে; ডিকশনারি, নিজের class বা স্ট্রিং-ভরা কোডে নয়।

আগে থেকে C-তে লেখা কোড থাকলে `ctypes` দিয়ে সরাসরি ডাকা যায়। `fast.c`:

```c
long long sum_squares(long long n) {
    long long total = 0;
    for (long long i = 1; i <= n; i++) total += i * i;
    return total;
}
```

```bash
gcc -O2 -shared -fPIC fast.c -o libfast.so   # Linux
```

```python [চালাবেন না]
import ctypes

lib = ctypes.CDLL("./libfast.so")
lib.sum_squares.argtypes = [ctypes.c_longlong]
lib.sum_squares.restype = ctypes.c_longlong
print(lib.sum_squares(1000))   # 333833500
```

`argtypes` ও `restype` বাদ দিলে ভুল সংখ্যা আসতে পারে, এমনকি প্রোগ্রাম হঠাৎ বন্ধও হতে পারে; C কোনো `Exception` দেয় না। নতুন করে লিখলে **Cython** (Python-এর মতো লেখা, C-র গতি) বা **Rust** (`PyO3` ও `maturin`) বেশি আরামের।

## বলুন তো, কোনটি ধীর?

```python [চালাবেন না]
# ক
text = ""
for word in words:
    text += word + " "

# খ
text = " ".join(words)
```

::: details উত্তর দেখুন
সাধারণত **ক**। স্ট্রিং বদলানো যায় না, তাই প্রতিবার নতুন স্ট্রিংয়ে আগের সব কপি হতে পারে। (CPython মাঝে মাঝে চালাকি করে বাঁচায়, তার ভরসায় থাকবেন না।) `join` একবারেই জায়গা মেপে নেয়, আর পড়তেও সহজ।
:::

## সাধারণ ভুল

**১. না মেপে শুরু।** যেখানে ধীর মনে হয়, প্রায়ই সেখানে নয়।

**২. ছোট ডেটায় মাপা।** ১০০ সারিতে সবই দ্রুত। আসল আকারের কাছাকাছি নিন।

**৩. ০.০১% লাভের জন্য দুর্বোধ্য কোড।** রক্ষণাবেক্ষণের খরচ বেশি।

**৪. লুপের ভেতরে query বা API।** একসাথে আনুন ([N+1](./databases))।

## পাঁচ লাইনে সারাংশ

1. আগে মাপুন: পুরোটা `cProfile`, ছোটটা `timeit`।
2. সবচেয়ে ধীর জায়গাটিই ঠিক করুন, বাকি থাক।
3. ঠিক পাত্র (`set`, `dict`, `deque`) সবচেয়ে সস্তা জয়।
4. একই কাজ দুবার হলে cache।
5. শেষে আবার মাপুন, আর test পাস আছে কি না দেখুন।

## নিজেকে যাচাই করুন

**১. একটি অংশ মোট সময়ের ৫% নেয়। সেটি অসীম দ্রুত করলে?**

::: details উত্তর
পুরোটা বড়জোর ৫% কমবে। এর নাম Amdahl's law। আগে বড়টি ধরুন।
:::

**২. `x in my_list` কখন ঠিক আছে?**

::: details উত্তর
লিস্ট ছোট হলে, বা একবার দেখলে। বারবার বড় লিস্টে দেখলে আগে `set` বানান।
:::

## হাতে-কলমে

দুটি সংখ্যা খুঁজুন যাদের যোগফল `target`। প্রথমে দুই লুপে, তারপর এক লুপে (ইঙ্গিত: যা দেখেছেন তা মনে রাখুন)।

::: details সমাধান
```python
def two_sum(numbers, target):
    seen = {}
    for i, n in enumerate(numbers):
        if target - n in seen:
            return seen[target - n], i
        seen[n] = i
    return None

print(two_sum([2, 7, 11, 15], 18))
```

```text [আউটপুট]
(1, 2)
```
O(n²) থেকে O(n)। ইন্টারভিউয়ের সবচেয়ে চেনা প্রশ্নগুলোর একটি।
:::

## রিভিশন

- যানজটের গল্পে শিক্ষা কী?
- `tottime` আর `cumtime` এর পার্থক্য?
- `set` কেন `in`-এ দ্রুত?
