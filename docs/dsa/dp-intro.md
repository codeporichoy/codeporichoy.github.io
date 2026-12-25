# ৪৬. Dynamic Programming: একই কাজ দুবার নয়

> **এই অধ্যায় শেষে পারবেন:** DP চিনতে, আর চার ধাপে যেকোনো সহজ DP প্রশ্ন লিখতে: অবস্থা, সম্পর্ক, শুরু, ক্রম।
>
> **আগে জানা দরকার:** [Recursion-এ হাত পাকানো](./recursion-problems), [Kadane](./kadanes-algorithm)

## গল্প দিয়ে শুরু

বাচ্চাকে জিজ্ঞেস করুন, "১+১+১+১+১+১+১+১ কত?" সে গুনে বলল ৮। পাশে আরেকটি "+১" লিখুন। এবার সে সাথে সাথে বলল ৯। আবার গুনল না কেন? কারণ আগের উত্তর **মনে আছে**। Dynamic programming নামটি ভয়ংকর, জিনিসটি এটুকুই।

## সহজ করে ভাবুন: দুটি লক্ষণ

1. **একই ছোট প্রশ্ন বারবার আসে** (overlapping subproblems)
2. বড় উত্তর **ছোট উত্তর থেকে বানানো যায়** (optimal substructure)

"কত উপায়ে", "সর্বনিম্ন খরচ", "সর্বোচ্চ লাভ", "সম্ভব কি না", সাথে প্রতি ধাপে **পছন্দ** থাকলে DP ভাবুন।

## কোডে দেখি

### ১. অপচয় চোখে দেখা

```python
def fib(n, counter):
    counter[n] = counter.get(n, 0) + 1
    return n if n < 2 else fib(n - 1, counter) + fib(n - 2, counter)

counter = {}
fib(20, counter)
print("মোট ডাক:", sum(counter.values()), "| fib(5) কতবার:", counter[5])
```

```text [আউটপুট]
মোট ডাক: 21891 | fib(5) কতবার: 987
```

২১টি আলাদা প্রশ্ন, অথচ হাজার হাজার ডাক।

### ২. দুই পথ

**উপর থেকে নিচে** (memoization): recursion লিখুন, উত্তর মনে রাখুন।

```python
from functools import cache

@cache
def fib_memo(n):
    return n if n < 2 else fib_memo(n - 1) + fib_memo(n - 2)
```

**নিচ থেকে উপরে** (tabulation): ছোট থেকে শুরু করে টেবিল ভরুন। তারপর দেখুন, আসলে শেষ দুটিই লাগে:

```python
def fib_table(n):
    table = [0, 1] + [0] * n
    for i in range(2, n + 1):
        table[i] = table[i - 1] + table[i - 2]
    return table[n]

def fib_small(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a

print(fib_memo(90) == fib_table(90) == fib_small(90), fib_small(90))
```

```text [আউটপুট]
True 2880067194370816120
```

| | Memoization | Tabulation |
| --- | --- | --- |
| লেখা | সহজ, recursion-এর মতোই | ক্রম ভাবতে হয় |
| গভীরতা | `RecursionError` হতে পারে | ভয় নেই |
| হিসাব | শুধু যা লাগে | সব |
| জায়গা বাঁচানো | কঠিন | সহজ |

### ৩. চার ধাপের রেসিপি

**সমস্যা:** পাশাপাশি বাড়ি, প্রতিটিতে কিছু টাকা চাঁদা মেলে, কিন্তু **পাশাপাশি দুই বাড়ি** থেকে নেওয়া যাবে না। সর্বোচ্চ কত?

1. **অবস্থা:** `best[i]` = প্রথম i বাড়ি থেকে সর্বোচ্চ। (এক বাক্যে বলতে না পারলে এগোবেন না।)
2. **সম্পর্ক:** শেষ বাড়িটি হয় নিই না (`best[i-1]`), নয় নিই (`best[i-2] + টাকা`)। দুটির বড়টি।
3. **শুরু:** `best[0] = 0`, `best[1] = প্রথম বাড়ি`
4. **ক্রম:** ছোট i থেকে বড়

```python
def collect(money):
    best = [0] * (len(money) + 1)
    for i, amount in enumerate(money, 1):
        best[i] = max(best[i - 1], amount + (best[i - 2] if i >= 2 else 0))
    print(best)
    return best[-1]

print(collect([2, 7, 9, 3, 1]))
```

```text [আউটপুট]
[0, 2, 7, 11, 11, 12]
12
```

### ৪. কোন কোন বাড়ি?

টেবিল থেকে উল্টো হেঁটে পছন্দগুলো ফেরত আনা যায়:

```python
def chosen_houses(money):
    best = [0] * (len(money) + 1)
    for i, amount in enumerate(money, 1):
        best[i] = max(best[i - 1], amount + (best[i - 2] if i >= 2 else 0))
    i, houses = len(money), []
    while i > 0:
        if best[i] == best[i - 1]:
            i -= 1
        else:
            houses.append(i)
            i -= 2
    return houses[::-1]

print(chosen_houses([2, 7, 9, 3, 1]))
```

```text [আউটপুট]
[1, 3, 5]
```

### ৫. সিঁড়ি, এবার খরচসহ

প্রতি ধাপে পা রাখার খরচ আছে, ১ বা ২ ধাপ ওঠা যায়, শুরু প্রথম বা দ্বিতীয় ধাপ থেকে। চূড়ায় উঠতে সর্বনিম্ন?

```python
def cheapest_climb(cost):
    one_back = two_back = 0
    for i in range(2, len(cost) + 1):
        one_back, two_back = min(one_back + cost[i - 1], two_back + cost[i - 2]), one_back
    return one_back

print(cheapest_climb([10, 15, 20]), cheapest_climb([1, 100, 1, 1, 1, 100, 1, 1, 100, 1]))
```

```text [আউটপুট]
15 6
```

### ৬. সংকেত কত ভাবে পড়া যায়

A=1, B=2, ..., Z=26। `"226"` হতে পারে BZ, VF, BBF:

```python
@cache
def decode_ways(text):
    if not text:
        return 1
    ways = 0 if text[0] == "0" else decode_ways(text[1:])
    if len(text) >= 2 and "10" <= text[:2] <= "26":
        ways += decode_ways(text[2:])
    return ways

print(decode_ways("226"), decode_ways("06"), decode_ways("1" * 50))
```

```text [আউটপুট]
3 0 20365011074
```

## বলুন তো, `best` কেন ঠিক শুধু শেষ দুটি মানেই রাখা যায়?

`collect`-এর `best[i]` কোন কোন ঘর পড়ে?

::: details উত্তর দেখুন
শুধু `best[i-1]` ও `best[i-2]`। তাই পুরো টেবিলের বদলে দুটি ভ্যারিয়েবলই যথেষ্ট, জায়গা O(n) থেকে O(1)। তবে "কোন কোন বাড়ি" জানতে পুরো টেবিল লাগে।
:::

## সাধারণ ভুল

**১. অবস্থা না বলেই কোড।** `dp[i]` মানে ঠিক কী, এক বাক্যে আগে লিখুন। DP-র বেশিরভাগ ভুল এখানেই।

**২. শুরুর মান ভুল।** খালি ইনপুটে উত্তর কী, সেটিই `dp[0]`। "কত উপায়ে" হলে প্রায়ই **১** (কিছু না করার এক উপায়)।

**৩. বদলানো যায় এমন জিনিসে `@cache`।** argument hashable হতে হবে। লিস্টের বদলে index বা tuple পাঠান।

## পাঁচ লাইনে সারাংশ

1. DP মানে একই ছোট প্রশ্নের উত্তর মনে রাখা।
2. চার ধাপ: অবস্থা, সম্পর্ক, শুরু, ক্রম।
3. আগে recursion + `@cache`, পরে টেবিল।
4. সময় = অবস্থার সংখ্যা × প্রতিটির কাজ।
5. শেষ কয়টি ঘরই লাগলে জায়গা কমান।

## নিজেকে যাচাই করুন

**১. Memoization আর backtracking-এর সম্পর্ক?**

::: details উত্তর
Backtracking সব পথ হাঁটে। একই অবস্থায় বারবার পৌঁছালে উত্তর মনে রাখুন, সেটিই DP।
:::

**২. [Merge sort](./merge-quick-sort) DP নয় কেন?**

::: details উত্তর
তার ছোট প্রশ্নগুলো সব আলাদা, মনে রেখে লাভ নেই।
:::

## হাতে-কলমে

বাড়িগুলো **গোল হয়ে** সাজানো, প্রথম আর শেষ বাড়িও পাশাপাশি। সর্বোচ্চ কত?

::: details সমাধান
```python
def collect_circle(money):
    def best_line(houses):
        one_back = two_back = 0
        for amount in houses:
            one_back, two_back = max(one_back, two_back + amount), one_back
        return one_back

    if len(money) == 1:
        return money[0]
    return max(best_line(money[1:]), best_line(money[:-1]))

print(collect_circle([2, 3, 2]), collect_circle([1, 2, 3, 1]))
```

```text [আউটপুট]
3 4
```
প্রথম আর শেষ একসাথে নেওয়া যায় না, তাই একবার প্রথমটি বাদ, একবার শেষটি বাদ।
:::

## একই কোড Java-তে

::: details চাঁদা তোলা, দুই ভ্যারিয়েবলে
```java
class Collect {
    static int collect(int[] money) {
        int oneBack = 0, twoBack = 0;
        for (int amount : money) {
            int best = Math.max(oneBack, twoBack + amount);
            twoBack = oneBack;
            oneBack = best;
        }
        return oneBack;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [70. Climbing Stairs](https://leetcode.com/problems/climbing-stairs/) (সহজ)
- [746. Min Cost Climbing Stairs](https://leetcode.com/problems/min-cost-climbing-stairs/) (সহজ)
- [198. House Robber](https://leetcode.com/problems/house-robber/) (মাঝারি)
- [213. House Robber II](https://leetcode.com/problems/house-robber-ii/) (মাঝারি)
- [91. Decode Ways](https://leetcode.com/problems/decode-ways/) (মাঝারি)

## রিভিশন

- "+১" গল্পে মনে রাখা উত্তরটি কী?
- চার ধাপের রেসিপি বলুন।
- DP চেনার দুটি লক্ষণ কী?
