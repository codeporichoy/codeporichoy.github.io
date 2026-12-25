# ১৮. Recursion: নিজেকে ডাকা

> **এই অধ্যায় শেষে পারবেন:** একটি recursive ফাংশন ভয় ছাড়া পড়তে ও লিখতে, আর call stack এঁকে বোঝাতে।
>
> **আগে জানা দরকার:** [ফাংশন](/python/functions), [Space](./space-complexity)

## গল্প দিয়ে শুরু

সিনেমার অন্ধকার হলে জানতে চান আপনি কোন সারিতে। সামনের জনকে জিজ্ঞেস করলেন, "আপনি কোন সারিতে?" তিনিও জানেন না, তাঁর সামনের জনকে জিজ্ঞেস করলেন। প্রশ্ন গড়াতে গড়াতে প্রথম সারিতে পৌঁছাল। তিনি বললেন "১"। উত্তর ফিরতে লাগল, প্রত্যেকে **এক যোগ করে** পেছনে জানাল। কেউ পুরো হল গোনেনি, তবু আপনি উত্তর পেলেন।

## সহজ করে ভাবুন: দুটি জিনিস চাই

- **Base case:** প্রথম সারির জন, যিনি কাউকে না জিজ্ঞেস করেই জানেন।
- **Recursive case:** "সামনের জনের উত্তর + ১"। প্রশ্নটি একই, শুধু **একটু ছোট**।

লেখার সময় পুরো শিকল ভাববেন না। শুধু বিশ্বাস করুন: *ছোটটির উত্তর যদি ঠিক আসে, তা দিয়ে আমি বড়টির উত্তর কীভাবে বানাব?*

## কোডে দেখি

### ১. সারির গল্প, কোডে

```python
def row(n):
    if n == 1:                 # base case
        return 1
    return row(n - 1) + 1      # ছোট প্রশ্ন + নিজের কাজ

print(row(5))
```

```text [আউটপুট]
5
```

### ২. Call stack চোখে দেখা

```python
def factorial(n, depth=0):
    print("  " * depth + f"factorial({n}) ডাকা হলো")
    result = 1 if n <= 1 else n * factorial(n - 1, depth + 1)
    print("  " * depth + f"factorial({n}) = {result}")
    return result

factorial(3)
```

```text [আউটপুট]
factorial(3) ডাকা হলো
  factorial(2) ডাকা হলো
    factorial(1) ডাকা হলো
    factorial(1) = 1
  factorial(2) = 2
factorial(3) = 6
```

নামার পথে কেউ কাজ শেষ করেনি, সবাই অপেক্ষায়। ওঠার পথে একে একে শেষ। এই অপেক্ষমাণ তালিকাই **call stack**, আর তার জায়গা গভীরতার সমান।

### ৩. ডাকের আগে, না পরে?

```python
def before(n):
    if n:
        print(n, end=" ")
        before(n - 1)

def after(n):
    if n:
        after(n - 1)
        print(n, end=" ")

before(4); print("|", end=" "); after(4); print()
```

```text [আউটপুট]
4 3 2 1 | 1 2 3 4
```

একই ফাংশন, শুধু এক লাইনের জায়গা বদল। ডাকের **আগের** কাজ নামার পথে, **পরের** কাজ ওঠার পথে। Linked list উল্টানো, tree-র হাঁটা, সবই এই পার্থক্যের খেলা।

### ৪. গাছের মতো ছড়ানো

```python
calls = 0

def fib(n):
    global calls
    calls += 1
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print(fib(5), calls)
calls = 0
print(fib(20), calls)
```

```text [আউটপুট]
5 15
6765 21891
```

```mermaid
graph TD
    A["fib(5)"] --> B["fib(4)"]
    A --> C["fib(3)"]
    B --> D["fib(3)"]
    B --> E["fib(2)"]
    C --> F["fib(2)"]
    C --> G["fib(1)"]
```

`fib(3)` দুবার হিসাব হচ্ছে! একই কাজ বারবার, তাই প্রায় O(2ⁿ)। [DP](./dp-intro) এই অপচয়ই থামায়।

### ৫. সীমা

```python
import sys

def endless(n):
    return endless(n + 1)

try:
    endless(0)
except RecursionError as error:
    print(type(error).__name__, "| সীমা:", sys.getrecursionlimit())
```

```text [আউটপুট]
RecursionError | সীমা: 1000
```

Base case না থাকলে, বা কখনো সেখানে না পৌঁছালে, stack ভরে যায়। Python-এ সাধারণ সীমা ১০০০।

**Tail recursion** মানে ডাকের পরে আর কোনো কাজ বাকি নেই। কিছু ভাষা একে লুপ বানিয়ে জায়গা বাঁচায়, **Python ও Java তা করে না**। গভীর হলে লুপ লিখুন।

### ৬. কখন recursion

| নিন | এড়ান |
| --- | --- |
| গাছ, folder, JSON-এর মতো ভেতরে-ভেতরে জিনিস | সোজা এক সারির কাজ |
| ভাগ করে জয় ([Merge Sort](./merge-quick-sort)) | লাখো ধাপ গভীর |
| সব সম্ভাবনা দেখা ([Backtracking](./backtracking-intro)) | একই প্রশ্ন বারবার, মনে না রেখে |

## বলুন তো, আউটপুট কী?

```python
def mystery(n):
    if n == 0:
        return 0
    return n % 10 + mystery(n // 10)

print(mystery(507))
```

::: details উত্তর দেখুন
```text [আউটপুট]
12
```

৭ + (০ + (৫ + ০)): অঙ্কগুলোর যোগফল।
:::

## সাধারণ ভুল

**১. `return` ভুলে যাওয়া।** `row(n - 1) + 1` লিখে `return` না দিলে `None` ফেরে, এক ধাপ উপরে `TypeError`।

**২. প্রশ্ন ছোট না করা।** `f(n)` থেকে আবার `f(n)`, base case কখনো আসে না।

**৩. Base case-এ ঋণাত্মক ভুলে যাওয়া।** `if n == 0` থাকলে `row(-1)` চিরকাল নামে। প্রয়োজনে `<=`।

## পাঁচ লাইনে সারাংশ

1. Recursion মানে একই প্রশ্ন, একটু ছোট।
2. Base case থামায়, recursive case এগোয়।
3. ডাকের আগের কাজ নামার পথে, পরের কাজ ওঠার পথে।
4. গভীরতা যত, call stack-এর জায়গা তত।
5. শাখা হলে একই কাজ বারবার হচ্ছে কি না দেখুন।

## নিজেকে যাচাই করুন

**১. সব recursion কি লুপে লেখা যায়?**

::: details উত্তর
হ্যাঁ, দরকারে নিজের [stack](./stack-basics) রেখে। যন্ত্রও ভেতরে তা-ই করে।
:::

**২. Direct আর indirect recursion?**

::: details উত্তর
Direct: নিজেকে সরাসরি ডাকে। Indirect: A ডাকে B-কে, B আবার A-কে।
:::

## হাতে-কলমে

ভেতরে-ভেতরে লিস্ট, যেমন `[1, [2, [3, 4]], 5]`, সব সংখ্যার যোগফল বের করুন।

::: details সমাধান
```python
def deep_sum(items):
    total = 0
    for item in items:
        total += deep_sum(item) if isinstance(item, list) else item
    return total

print(deep_sum([1, [2, [3, 4]], 5]))
```

```text [আউটপুট]
15
```
কত গভীর তা জানা নেই, তাই লুপে লেখা কষ্টের, recursion-এ স্বাভাবিক।
:::

## একই কোড Java-তে

::: details factorial
```java
public int factorial(int n) {
    if (n == 0) return 1; // Base case
    return n * factorial(n - 1); // Recursive case
}
```
:::

## LeetCode-এ অনুশীলন

- [509. Fibonacci Number](https://leetcode.com/problems/fibonacci-number/) (সহজ)
- [231. Power of Two](https://leetcode.com/problems/power-of-two/) (সহজ)

## রিভিশন

- সিনেমা হলের গল্পে base case কে?
- `before` আর `after`-এর ফল আলাদা কেন?
- `fib(5)`-এ কোন হিসাব দুবার হয়?
