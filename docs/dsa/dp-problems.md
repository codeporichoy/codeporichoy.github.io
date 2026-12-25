# ৪৭. DP: Knapsack, Coin, LIS

> **এই অধ্যায় শেষে পারবেন:** ব্যাগ ভরা, খুচরা দেওয়া আর বাড়তে থাকা সারি, এই তিন পরিবারের প্রশ্ন চিনে সমাধান করতে।
>
> **আগে জানা দরকার:** [Dynamic Programming](./dp-intro)

## গল্প দিয়ে শুরু

ভ্রমণে যাচ্ছেন, ব্যাগে ৭ কেজি ধরে। ক্যামেরা, জুতা, বই, ড্রোন, প্রত্যেকের ওজন আর "কাজের মূল্য" আছে। কোনগুলো নেবেন? ৩০টি জিনিসে ১০০ কোটির বেশি দল। অথচ টেবিলে লিখলে ৩০ × ৭ ঘরের কাজ। ব্যাগের এই প্রশ্নটি শত রূপে ফিরে আসে।

## সহজ করে ভাবুন: তিন পরিবার

| পরিবার | প্রশ্ন | উদাহরণ |
| --- | --- | --- |
| 0/1 Knapsack | প্রতিটি জিনিস **একবার** নেব কি না | ব্যাগ, দুই ভাগে ভাগ |
| Unbounded | প্রতিটি **যতবার খুশি** | খুচরা, রড কাটা |
| LIS | আগেরগুলোর কার পরে বসব | বাড়তে থাকা সারি |

## কোডে দেখি

### ১. 0/1 Knapsack

`best[i][w]` = প্রথম i টি জিনিস, ব্যাগে w ধরে, সর্বোচ্চ মূল্য। প্রতিটি জিনিসে দুই পছন্দ: বাদ, বা নিলাম।

```python
def knapsack_table(items, capacity):
    best = [[0] * (capacity + 1) for _ in range(len(items) + 1)]
    for i, (weight, value) in enumerate(items, 1):
        for w in range(capacity + 1):
            best[i][w] = best[i - 1][w]
            if weight <= w:
                best[i][w] = max(best[i][w], best[i - 1][w - weight] + value)
    return best

items = [(1, 1), (3, 4), (4, 5), (5, 7)]        # (ওজন, মূল্য)
for row in knapsack_table(items, 7):
    print(row)
```

```text [আউটপুট]
[0, 0, 0, 0, 0, 0, 0, 0]
[0, 1, 1, 1, 1, 1, 1, 1]
[0, 1, 1, 4, 5, 5, 5, 5]
[0, 1, 1, 4, 5, 6, 6, 9]
[0, 1, 1, 4, 5, 7, 8, 9]
```

শেষ ঘরে ৯: ৩ + ৪ কেজি, মূল্য ৪ + ৫। সময় O(n × ধারণক্ষমতা)।

### ২. এক সারিতেই

প্রতি সারি শুধু আগের সারি পড়ে। এক সারিতেই রাখতে হলে w ঘুরতে হবে **উল্টো দিকে**:

```python
def knapsack(items, capacity):
    best = [0] * (capacity + 1)
    for weight, value in items:
        for w in range(capacity, weight - 1, -1):
            best[w] = max(best[w], best[w - weight] + value)
    return best[capacity]

print(knapsack(items, 7), knapsack([(10, 60), (20, 100), (30, 120)], 50))
```

```text [আউটপুট]
9 220
```

উল্টো কেন? সোজা ঘুরলে `best[w - weight]`-এ এই জিনিসটি **আগেই নেওয়া** হয়ে থাকতে পারে, তখন একই জিনিস দুবার। আর "যতবার খুশি" চাইলে ঠিক সেটিই দরকার, তখন সোজা দিকে!

### ৩. দুই ভাগে সমান?

`[1, 5, 11, 5]` দুই দলে সমান যোগফল? মানে অর্ধেক যোগফলের একটি দল আছে কি না। মূল্য নেই, শুধু সম্ভব কি না:

```python
def can_split(numbers):
    total = sum(numbers)
    if total % 2:
        return False
    possible = {0}
    for n in numbers:
        possible |= {p + n for p in possible}
    return total // 2 in possible

print(can_split([1, 5, 11, 5]), can_split([1, 2, 3, 5]))
```

```text [আউটপুট]
True False
```

### ৪. Coin change: দুটি প্রশ্ন

[Greedy](./greedy)-র হার এবার শোধ:

```python
def fewest_coins(coins, amount):
    best = [0] + [float("inf")] * amount
    for a in range(1, amount + 1):
        best[a] = 1 + min((best[a - c] for c in coins if c <= a), default=float("inf"))
    return best[amount] if best[amount] < float("inf") else -1

def coin_ways(coins, amount):
    ways = [1] + [0] * amount
    for c in coins:
        for a in range(c, amount + 1):
            ways[a] += ways[a - c]
    return ways[amount]

print(fewest_coins([1, 3, 4], 6), fewest_coins([2], 3))
print(coin_ways([1, 2, 5], 5))
```

```text [আউটপুট]
2 -1
4
```

`coin_ways`-এ **coin বাইরে** থাকায় ১+২ আর ২+১ একই ধরা হয়। amount বাইরে নিলে দুটি আলাদা গোনা হতো (সিঁড়ির প্রশ্নের মতো)।

### ৫. LIS: সবচেয়ে লম্বা বাড়তে থাকা সারি

মাঝে বাদ দেওয়া যায়, ক্রম ঠিক রেখে:

```python
def lis_slow(numbers):
    best = [1] * len(numbers)
    for i in range(len(numbers)):
        for j in range(i):
            if numbers[j] < numbers[i]:
                best[i] = max(best[i], best[j] + 1)
    return max(best, default=0)

from bisect import bisect_left

def lis_fast(numbers):
    tails = []                 # tails[k] = k+1 মাপের সারির সবচেয়ে ছোট শেষ মান
    for n in numbers:
        place = bisect_left(tails, n)
        tails[place:place + 1] = [n]
        print(n, tails)
    return len(tails)

print(lis_slow([10, 9, 2, 5, 3, 7, 18]))
print(lis_fast([10, 9, 2, 5, 3, 7, 18]))
```

```text [আউটপুট]
4
10 [10]
9 [9]
2 [2]
5 [2, 5]
3 [2, 3]
7 [2, 3, 7]
18 [2, 3, 7, 18]
4
```

O(n²) থেকে O(n log n)। বুদ্ধি: একই মাপের সারির শেষ মান **যত ছোট, তত ভালো**, পরে বেশি জন বসতে পারবে। সাবধান, `tails` নিজে সবসময় আসল সারিটি নয়, শুধু তার **মাপ** ঠিক।

## বলুন তো, আউটপুট কী?

```python
def forward(items, capacity):
    best = [0] * (capacity + 1)
    for weight, value in items:
        for w in range(weight, capacity + 1):
            best[w] = max(best[w], best[w - weight] + value)
    return best[capacity]

print(forward([(3, 4)], 9), knapsack([(3, 4)], 9))
```

::: details উত্তর দেখুন
```text [আউটপুট]
12 4
```

সোজা দিকে ঘোরায় একই জিনিস তিনবার নেওয়া হলো: ১২। এটি ভুল কোড নয়, **অন্য প্রশ্নের** ঠিক কোড।
:::

## সাধারণ ভুল

**১. দিক গুলিয়ে ফেলা।** একবার নেওয়া: উল্টো দিক। যতবার খুশি: সোজা।

**২. "O(n × capacity) মানে দ্রুত" ভাবা।** ধারণক্ষমতা ১০০ কোটি হলে টেবিলই ধরবে না। একে বলে pseudo-polynomial।

**৩. `inf`-এ না দেখে ফেরত।** সম্ভব না হলে −১ চাওয়া হয়, `inf` নয়।

## পাঁচ লাইনে সারাংশ

1. প্রতিটি জিনিসে দুই পছন্দ: বাদ বা নেওয়া।
2. একবার হলে উল্টো ঘোরা, যতবার খুশি হলে সোজা।
3. সর্বনিম্ন coin-এ min, উপায়ে যোগ।
4. Coin বাইরে মানে ক্রম গোনা হয় না।
5. LIS: O(n²) সহজ, `bisect` দিয়ে O(n log n)।

## নিজেকে যাচাই করুন

**১. `can_split`-এর set সর্বোচ্চ কত বড়?**

::: details উত্তর
মোট যোগফলের সমান, তাই O(n × মোট)।
:::

**২. LIS কখন greedy মনে হয়?**

::: details উত্তর
`tails`-এ আমরা সত্যিই "সবচেয়ে ছোট শেষ" ধরে রাখি। greedy আর binary search মিলে DP-কে দ্রুত করেছে।
:::

## হাতে-কলমে

n দৈর্ঘ্যের রড কাটা যায়, দৈর্ঘ্য অনুযায়ী দাম `[1, 5, 8, 9]` (১ মিটার ১, ২ মিটার ৫...)। ৪ মিটারে সর্বোচ্চ আয়?

::: details সমাধান
```python
def cut_rod(prices, length):
    best = [0] * (length + 1)
    for size in range(1, length + 1):
        best[size] = max(prices[cut - 1] + best[size - cut]
                         for cut in range(1, min(size, len(prices)) + 1))
    return best[length]

print(cut_rod([1, 5, 8, 9], 4))
```

```text [আউটপুট]
10
```
২ + ২ মিটার, ১০। "যতবার খুশি" পরিবারের।
:::

## একই কোড Java-তে

::: details knapsack ও coin change
```java
class KnapsackFamily {
    static int knapsack(int[] weights, int[] values, int capacity) {
        int[] best = new int[capacity + 1];
        for (int i = 0; i < weights.length; i++)
            for (int w = capacity; w >= weights[i]; w--)
                best[w] = Math.max(best[w], best[w - weights[i]] + values[i]);
        return best[capacity];
    }

    static int fewestCoins(int[] coins, int amount) {
        int[] best = new int[amount + 1];
        Arrays.fill(best, amount + 1);
        best[0] = 0;
        for (int a = 1; a <= amount; a++)
            for (int c : coins)
                if (c <= a) best[a] = Math.min(best[a], best[a - c] + 1);
        return best[amount] > amount ? -1 : best[amount];
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [322. Coin Change](https://leetcode.com/problems/coin-change/) (মাঝারি)
- [518. Coin Change II](https://leetcode.com/problems/coin-change-ii/) (মাঝারি)
- [416. Partition Equal Subset Sum](https://leetcode.com/problems/partition-equal-subset-sum/) (মাঝারি)
- [300. Longest Increasing Subsequence](https://leetcode.com/problems/longest-increasing-subsequence/) (মাঝারি)
- [494. Target Sum](https://leetcode.com/problems/target-sum/) (মাঝারি)
- [279. Perfect Squares](https://leetcode.com/problems/perfect-squares/) (মাঝারি)

## রিভিশন

- ব্যাগের টেবিলে একটি ঘরের মানে কী?
- উল্টো দিকে ঘুরি কেন?
- `tails` কী রাখে?
