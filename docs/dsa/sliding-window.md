# ৯. Sliding Window: চলন্ত জানালা

> **এই অধ্যায় শেষে পারবেন:** "পরপর কয়েকটি"-র প্রশ্ন, যেমন সর্বোচ্চ যোগফল বা ক্ষুদ্রতম অংশ, O(n)-এ সমাধান করতে।
>
> **আগে জানা দরকার:** [Two Pointer](./two-pointer)

## গল্প দিয়ে শুরু

ট্রেনের জানালায় বসে আপনি একসাথে তিনটি বাড়ি দেখেন। ট্রেন এগোলে বাঁয়ের বাড়িটি হারায়, ডানে নতুন একটি আসে, মাঝের দুটি **একই থাকে**। তিনটি বাড়ির মোট তলা গুনতে প্রতিবার তিনটিই গুনবেন? না: বাঁয়েরটি বিয়োগ, ডানেরটি যোগ।

## সহজ করে ভাবুন: দুই ধরনের জানালা

- **নির্দিষ্ট মাপ:** "টানা ৭ দিনের গড়"। জানালা শুধু সরে।
- **বদলানো মাপ:** "যোগফল অন্তত ১০০ এমন সবচেয়ে ছোট অংশ"। ডান হাত টেনে বড় করে, বাঁ হাত শর্ত দেখে ছোট করে।

"**পরপর**", "subarray", "substring" শব্দগুলো দেখলে জানালার কথা ভাবুন।

## কোডে দেখি

### ১. নির্দিষ্ট মাপ

```python
def best_run(sales, k):
    window = sum(sales[:k])
    best = window
    for right in range(k, len(sales)):
        window += sales[right] - sales[right - k]
        best = max(best, window)
    return best

print(best_run([2, 1, 5, 1, 3, 2], 3))
```

```text [আউটপুট]
9
```

প্রতিবার নতুন করে যোগ করলে O(n × k), এভাবে O(n)।

### ২. বদলানো মাপ: সবচেয়ে ছোট অংশ

যোগফল অন্তত `target`, এমন সবচেয়ে ছোট অংশের মাপ (সব সংখ্যা ধনাত্মক):

```python
def shortest(numbers, target):
    left = total = 0
    best = None
    for right, n in enumerate(numbers):
        total += n
        while total >= target:
            size = right - left + 1
            best = size if best is None else min(best, size)
            print(numbers[left:right + 1], total)
            total -= numbers[left]
            left += 1
    return best

print(shortest([2, 3, 1, 2, 4, 3], 7))
```

```text [আউটপুট]
[2, 3, 1, 2] 8
[3, 1, 2, 4] 10
[1, 2, 4] 7
[2, 4, 3] 9
[4, 3] 7
2
```

লুপের ভেতরে লুপ, তবু **O(n)**! কারণ `left` পুরো সময়ে মোট n বারের বেশি এগোতে পারে না। প্রতিটি উপাদান একবার ঢোকে, একবার বেরোয়।

### ৩. বদলানো মাপ: সবচেয়ে লম্বা অংশ

একই অক্ষর দুবার নেই, এমন সবচেয়ে লম্বা টুকরো:

```python
def longest_unique(text):
    last, left, best = {}, 0, 0
    for right, ch in enumerate(text):
        if ch in last and last[ch] >= left:
            left = last[ch] + 1
        last[ch] = right
        best = max(best, right - left + 1)
    return best

print(longest_unique("abcabcbb"), longest_unique("bbb"), longest_unique("abba"))
```

```text [আউটপুট]
3 1 2
```

`last[ch] >= left` কেন? `"abba"`-র শেষ `a`-র আগের দেখা জানালার **বাইরে**, তখন `left` পেছনে গেলে ভুল হতো।

### ৪. দুটি ছাঁচ মুখস্থ নয়, মাথায়

```text
সবচেয়ে ছোট চাই:  ডান বাড়াও; যতক্ষণ শর্ত ঠিক → উত্তর লেখো, বাঁ সরাও
সবচেয়ে লম্বা চাই: ডান বাড়াও; যতক্ষণ শর্ত ভাঙা → বাঁ সরাও; তারপর উত্তর লেখো
```

## বলুন তো, এতে কি `shortest` ঠিক চলবে?

```python [চালাবেন না]
shortest([5, -4, 6], 7)
```

::: details উত্তর দেখুন
৫ − ৪ + ৬ = ৭, তাই উত্তর ৩, আর এখানে কোডটি ৩-ই দেয়। কিন্তু ভরসা করা যায় না: `shortest([-5, 7], 7)` দেয় `None`, অথচ `[7]` একাই যথেষ্ট। ঋণাত্মক থাকলে বাঁ সরালে যোগফল **বাড়তেও** পারে, জানালার যুক্তি ভাঙে। তখন [Prefix Sum](./prefix-sum-technique)।
:::

## সাধারণ ভুল

**১. ঋণাত্মক সংখ্যায় যোগফলের জানালা।** ধনাত্মক হলেই কেবল "ডান বাড়ালে বাড়ে, বাঁ সরালে কমে" খাটে।

**২. `while`-এর জায়গায় `if`।** বাঁ একবার সরানোই যথেষ্ট নাও হতে পারে।

**৩. মাপ `right - left`।** দুই প্রান্তই ভেতরে, তাই `+ 1`।

## পাঁচ লাইনে সারাংশ

1. পরপর উপাদানের প্রশ্নে জানালা ভাবুন।
2. নির্দিষ্ট মাপে: নতুনটি যোগ, পুরোনোটি বিয়োগ।
3. বদলানো মাপে: ডান বাড়ায়, শর্ত দেখে বাঁ কমায়।
4. প্রত্যেকে একবার ঢোকে, একবার বেরোয়, তাই O(n)।
5. ঋণাত্মক সংখ্যার যোগফলে prefix sum নিন।

## নিজেকে যাচাই করুন

**১. Subarray আর subsequence-এর পার্থক্য?**

::: details উত্তর
Subarray পরপর হতেই হবে। Subsequence-এ মাঝে বাদ দেওয়া যায়, শুধু ক্রম ঠিক রেখে।
:::

**২. টানা k দিনের **সর্বোচ্চ দাম** কি একইভাবে হয়?**

::: details উত্তর
সর্বোচ্চটি জানালা ছেড়ে গেলে "বিয়োগ" করা যায় না। লাগে [deque](./queue-problems)।
:::

## হাতে-কলমে

সর্বোচ্চ ২ রকম ফল রাখা যায়, পরপর গাছ থেকে তুলতে হবে। `[1, 2, 1, 2, 3, 2]`-এ সবচেয়ে বেশি কয়টি?

::: details সমাধান
```python
def most_fruit(trees, kinds=2):
    basket, left, best = {}, 0, 0
    for right, fruit in enumerate(trees):
        basket[fruit] = basket.get(fruit, 0) + 1
        while len(basket) > kinds:
            old = trees[left]
            basket[old] -= 1
            if basket[old] == 0:
                del basket[old]
            left += 1
        best = max(best, right - left + 1)
    return best

print(most_fruit([1, 2, 1, 2, 3, 2]))
```

```text [আউটপুট]
4
```
:::

## একই কোড Java-তে

::: details নির্দিষ্ট মাপ
```java
public int maxSum(int[] arr, int k) {
    int maxVal = 0, currentSum = 0;
    for (int i = 0; i < k; i++) {
        currentSum += arr[i];
    }
    maxVal = currentSum;
    for (int i = k; i < arr.length; i++) {
        currentSum += arr[i] - arr[i - k];
        maxVal = Math.max(maxVal, currentSum);
    }
    return maxVal;
}
```
:::

::: details সবচেয়ে ছোট অংশ
```java
public int minSubArrayLen(int target, int[] nums) {
    int left = 0, currentSum = 0, minLen = Integer.MAX_VALUE;
    for (int right = 0; right < nums.length; right++) {
        currentSum += nums[right];
        while (currentSum >= target) {
            minLen = Math.min(minLen, right - left + 1);
            currentSum -= nums[left++];
        }
    }
    return minLen == Integer.MAX_VALUE ? 0 : minLen;
}
```
:::

## LeetCode-এ অনুশীলন

- [643. Maximum Average Subarray I](https://leetcode.com/problems/maximum-average-subarray-i/) (সহজ)
- [209. Minimum Size Subarray Sum](https://leetcode.com/problems/minimum-size-subarray-sum/) (মাঝারি)
- [3. Longest Substring Without Repeating Characters](https://leetcode.com/problems/longest-substring-without-repeating-characters/) (মাঝারি)
- [904. Fruit Into Baskets](https://leetcode.com/problems/fruit-into-baskets/) (মাঝারি)

## রিভিশন

- ট্রেনের জানালায় কোন দুটি কাজ প্রতি ধাপে হয়?
- লুপের ভেতরে লুপ, তবু O(n) কেন?
- কোন ধরনের সংখ্যায় এই কৌশল ভাঙে?
