# ১১. Kadane: ধরে রাখব, না নতুন শুরু?

> **এই অধ্যায় শেষে পারবেন:** ঋণাত্মক-ধনাত্মক মেশানো লিস্টে সবচেয়ে বেশি যোগফলের টানা অংশ একবার ঘুরেই বের করতে।
>
> **আগে জানা দরকার:** [Prefix Sum](./prefix-sum-technique)

## গল্প দিয়ে শুরু

আপনি পাহাড়ি পথে হাঁটছেন, পিঠে ঝোলা। পথে কোথাও টাকা পান, কোথাও হারান। ঝোলায় যদি ধার জমে যায় (মোট শূন্যের নিচে), তাহলে নতুন কিছু পেলে পুরোনো ঝোলা টানার মানে কী? ফেলে দিন, **নতুন ঝোলা** নিয়ে শুরু করুন।

## সহজ করে ভাবুন: প্রতি ধাপে একটিই প্রশ্ন

"আগের অংশ আমাকে সাহায্য করছে, না ক্ষতি?"

```text
এখানে শেষ হওয়া সেরা = max(শুধু আমি, আগের সেরা + আমি)
```

## কোডে দেখি

### ১. মূল algorithm

```python
def max_subarray(numbers):
    current = best = numbers[0]
    for n in numbers[1:]:
        current = max(n, current + n)
        best = max(best, current)
    return best

print(max_subarray([-2, 1, -3, 4, -1, 2, 1, -5, 4]))
print(max_subarray([-3, -1, -7]))
```

```text [আউটপুট]
6
-1
```

| n | current | best |
| --- | --- | --- |
| −2 | −2 | −2 |
| 1 | 1 (নতুন শুরু) | 1 |
| −3 | −2 | 1 |
| 4 | 4 (নতুন শুরু) | 4 |
| −1 | 3 | 4 |
| 2 | 5 | 5 |
| 1 | 6 | **6** |
| −5 | 1 | 6 |
| 4 | 5 | 6 |

`current` হলো ঝোলা, `best` হলো এ পর্যন্ত দেখা সেরা ঝোলার ছবি। দুটি আলাদা রাখতেই হয়, কারণ ঝোলা পরে কমতে পারে।

### ২. কোন অংশ, সেটিও চাই

```python
def max_subarray_range(numbers):
    current = best = numbers[0]
    start = best_start = best_end = 0
    for i in range(1, len(numbers)):
        if current < 0:
            current, start = numbers[i], i
        else:
            current += numbers[i]
        if current > best:
            best, best_start, best_end = current, start, i
    return best, numbers[best_start:best_end + 1]

print(max_subarray_range([-2, 1, -3, 4, -1, 2, 1, -5, 4]))
```

```text [আউটপুট]
(6, [4, -1, 2, 1])
```

### ৩. লিস্ট গোল হলে

শেষের পর আবার শুরু। সেরা অংশটি যদি প্রান্ত পেরোয়, তবে **যা বাদ পড়ল** সেটি মাঝের একটি টানা অংশ, আর সেটি সবচেয়ে ছোট যোগফলের:

```python
def max_circular(numbers):
    normal = max_subarray(numbers)
    if normal < 0:
        return normal
    smallest = -max_subarray([-n for n in numbers])
    return max(normal, sum(numbers) - smallest)

print(max_circular([5, -3, 5]), max_circular([-3, -2]))
```

```text [আউটপুট]
10 -2
```

সব ঋণাত্মক হলে `sum − smallest` দাঁড়ায় ০, মানে খালি অংশ, তাই আগেই ফিরে যাই।

### ৪. যোগের বদলে গুণ

ঋণাত্মক দিয়ে গুণ করলে সবচেয়ে ছোটটিই হঠাৎ সবচেয়ে বড় হয়ে যায়। তাই **দুটিই** সাথে রাখুন:

```python
def max_product(numbers):
    high = low = best = numbers[0]
    for n in numbers[1:]:
        options = (n, high * n, low * n)
        high, low = max(options), min(options)
        best = max(best, high)
    return best

print(max_product([2, 3, -2, 4]), max_product([-2, 3, -4]))
```

```text [আউটপুট]
6 24
```

## বলুন তো, আউটপুট কী?

```python
def broken(numbers):
    current = best = 0
    for n in numbers:
        current = max(0, current + n)
        best = max(best, current)
    return best

print(broken([4, -1, 2]), broken([-3, -1, -7]))
```

```text [আউটপুট]
5 0
```

::: details উত্তর দেখুন
দ্বিতীয়টির ঠিক উত্তর −১। ০ দিয়ে শুরু করলে "কিছুই না নেওয়া"-ও ধরা হয়ে যায়। প্রশ্নে খালি অংশ চলবে কি না দেখে নিন।
:::

## সাধারণ ভুল

**১. শুধু `current` ফেরত দেওয়া।** সেরাটি মাঝপথে ঘটে থাকতে পারে, তাই `best`।

**২. সব ঋণাত্মক পরীক্ষা না করা।** সবচেয়ে সাধারণ ভুল এটিই।

**৩. গুণফলে শুধু বড়টি রাখা।** `[-2, 3, -4]`-এ ২৪ হারাবেন।

## পাঁচ লাইনে সারাংশ

1. প্রতি ধাপে: একা শুরু, না আগেরটির সাথে?
2. আগের যোগফল ঋণাত্মক হলে ফেলে দিন।
3. `current` এখানকার সেরা, `best` সবখানের সেরা।
4. গোল লিস্টে মোট − সবচেয়ে ছোট অংশ।
5. গুণফলে বড় ও ছোট দুটোই রাখুন।

## নিজেকে যাচাই করুন

**১. এটি কি dynamic programming?**

::: details উত্তর
হ্যাঁ, সবচেয়ে ছোট উদাহরণগুলোর একটি: এই ঘরের উত্তর আগের ঘরের উত্তর থেকে আসে। বিস্তারিত [DP](./dp-intro)-তে।
:::

**২. শেয়ারের দামে এক কেনা-এক বেচার সাথে সম্পর্ক?**

::: details উত্তর
পরপর দিনের **পার্থক্যের** লিস্টে Kadane চালালে সেই সর্বোচ্চ লাভই আসে (লাভ না থাকলে ০)।
:::

## হাতে-কলমে

উপরের উত্তরটি যাচাই করুন: `[7, 1, 5, 3, 6, 4]` দামের পার্থক্যে Kadane চালান।

::: details সমাধান
```python
prices = [7, 1, 5, 3, 6, 4]
changes = [b - a for a, b in zip(prices, prices[1:])]
print(changes, max(0, max_subarray(changes)))
```

```text [আউটপুট]
[-6, 4, -2, 3, -2] 5
```
১-এ কিনে ৬-এ বেচা, লাভ ৫।
:::

## একই কোড Java-তে

::: details সর্বোচ্চ যোগফল
```java
public int maxSubArray(int[] nums) {
    int maxSoFar = nums[0];
    int currentMax = nums[0];
    for (int i = 1; i < nums.length; i++) {
        currentMax = Math.max(nums[i], currentMax + nums[i]);
        maxSoFar = Math.max(maxSoFar, currentMax);
    }
    return maxSoFar;
}
```
:::

## LeetCode-এ অনুশীলন

- [53. Maximum Subarray](https://leetcode.com/problems/maximum-subarray/) (মাঝারি)
- [918. Maximum Sum Circular Subarray](https://leetcode.com/problems/maximum-sum-circular-subarray/) (মাঝারি)
- [152. Maximum Product Subarray](https://leetcode.com/problems/maximum-product-subarray/) (মাঝারি)

## রিভিশন

- ঝোলা কখন ফেলে দেবেন?
- `current` আর `best` আলাদা কেন?
- গুণফলে `low` লাগে কেন?
