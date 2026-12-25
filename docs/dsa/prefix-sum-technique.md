# ১০. Prefix Sum: জমার খাতা

> **এই অধ্যায় শেষে পারবেন:** একবার জমা করে রেখে যেকোনো অংশের যোগফল O(1)-এ বলতে, আর "যোগফল k এমন কয়টি অংশ" গুনতে।
>
> **আগে জানা দরকার:** [Array](./arrays-intro), [ডিকশনারি](/python/dictionaries)

## গল্প দিয়ে শুরু

দোকানের মালিক প্রতিদিনের বিক্রি লেখেন। হিসাবরক্ষক জিজ্ঞেস করেন, "১২ থেকে ২৫ তারিখ মোট কত?" প্রতিবার ১৪টি সংখ্যা যোগ। একদিন মালিক পাশে আরেকটি ঘর রাখলেন: **মাসের শুরু থেকে আজ পর্যন্ত মোট**। এখন উত্তর এক বিয়োগেই: ২৫ তারিখের মোট − ১১ তারিখের মোট।

## সহজ করে ভাবুন: রাস্তার মাইলফলক

ঢাকা থেকে কুমিল্লা ৯৭ কিমি, ফেনী ১৫১ কিমি লেখা থাকলে কুমিল্লা থেকে ফেনী মাপতে গাড়ি চালাতে হয় না: ১৫১ − ৯৭ = ৫৪। Prefix sum হলো সংখ্যার লিস্টে বসানো মাইলফলক।

## কোডে দেখি

### ১. বানানো ও ব্যবহার

```python
def build(numbers):
    prefix = [0]
    for n in numbers:
        prefix.append(prefix[-1] + n)
    return prefix

sales = [3, 1, 4, 1, 5, 9]
prefix = build(sales)
print(prefix)

def range_sum(left, right):          # দুই প্রান্তসহ
    return prefix[right + 1] - prefix[left]

print(range_sum(1, 3), range_sum(0, 5))
```

```text [আউটপুট]
[0, 3, 4, 8, 9, 14, 23]
6 23
```

শুরুর বাড়তি **০** ইচ্ছাকৃত: "কিছুই না নিয়ে মোট শূন্য"। এটি থাকলে `left = 0`-র জন্য আলাদা `if` লাগে না। তৈরি জিনিস: `itertools.accumulate`।

বানাতে O(n), তারপর প্রতি প্রশ্নে O(1)।

### ২. ভারসাম্যের জায়গা

কোন index-এর বাঁ আর ডানের যোগফল সমান?

```python
def balance_point(numbers):
    total, left = sum(numbers), 0
    for i, n in enumerate(numbers):
        if left == total - left - n:
            return i
        left += n
    return -1

print(balance_point([1, 7, 3, 6, 5, 6]))
```

```text [আউটপুট]
3
```

### ৩. যোগফল k, এমন কয়টি অংশ?

ঋণাত্মক সংখ্যাও আছে, তাই [জানালা](./sliding-window) চলবে না। যুক্তি: কোনো অংশের যোগফল = `এখনকার জমা − আগের কোনো জমা`। সেটি k হতে হলে **আগের জমা হতে হবে `এখন − k`**। তাহলে আগে কতবার সেই জমা দেখেছি, সেটুকু মনে রাখলেই হয়:

```python
def count_sum(numbers, k):
    seen, running, count = {0: 1}, 0, 0
    for n in numbers:
        running += n
        count += seen.get(running - k, 0)
        seen[running] = seen.get(running, 0) + 1
    return count

print(count_sum([1, 2, 3, -3, 3], 3))
```

```text [আউটপুট]
5
```

`{0: 1}` না থাকলে একেবারে শুরু থেকে শুরু হওয়া অংশগুলো বাদ পড়ত। হাতে গুনে দেখুন: `[1,2]`, `[3]`, `[1,2,3,-3]`, `[3,-3,3]`, শেষের `[3]`।

### ৪. উল্টোটি: difference array

"২ থেকে ৪ নম্বর ঘরে ১০ করে যোগ করো", এমন হাজার আদেশ। প্রতিটি ঘরে না গিয়ে শুধু **শুরু ও শেষের পরের ঘরে** দাগ দিন, শেষে একবার জমা:

```python
def apply(n, orders):
    marks = [0] * (n + 1)
    for left, right, amount in orders:
        marks[left] += amount
        marks[right + 1] -= amount
    result, running = [], 0
    for m in marks[:n]:
        running += m
        result.append(running)
    return result

print(apply(6, [(2, 4, 10), (0, 2, 5)]))
```

```text [আউটপুট]
[5, 5, 15, 10, 10, 0]
```

### ৫. দুই মাত্রায়

ছবির কোনো আয়তাকার অংশের যোগফল:

```python
def build_2d(grid):
    rows, cols = len(grid), len(grid[0])
    p = [[0] * (cols + 1) for _ in range(rows + 1)]
    for r in range(rows):
        for c in range(cols):
            p[r + 1][c + 1] = grid[r][c] + p[r][c + 1] + p[r + 1][c] - p[r][c]
    return p

def area(p, r1, c1, r2, c2):
    return p[r2 + 1][c2 + 1] - p[r1][c2 + 1] - p[r2 + 1][c1] + p[r1][c1]

p = build_2d([[1, 2, 3], [4, 5, 6], [7, 8, 9]])
print(area(p, 1, 1, 2, 2))
```

```text [আউটপুট]
28
```

উপরেরটুকু আর বাঁয়েরটুকু বাদ দিলে কোণাটি **দুবার** বাদ যায়, তাই একবার ফেরত যোগ।

## বলুন তো, আউটপুট কী?

```python
p = build([2, -2, 5])
print(p, p[3] - p[1])
```

::: details উত্তর দেখুন
```text [আউটপুট]
[0, 2, 0, 5] 3
```

`p[3] - p[1]` মানে index ১ থেকে ২: −২ + ৫ = ৩।
:::

## সাধারণ ভুল

**১. এক ঘরের ভুল।** বাড়তি ০ দিয়ে শুরু করুন, আর সূত্রটি মনে রাখুন: `prefix[right + 1] - prefix[left]`।

**২. ডেটা বদলায়, prefix বদলায় না।** মাঝের একটি মান বদলালে পরের সব জমা ভুল। ঘন ঘন বদলালে [Fenwick Tree](./segment-tree)।

**৩. `seen`-এ আগে লেখা, পরে খোঁজা।** k = 0 হলে নিজেকেই গুনে ফেলবে। আগে খুঁজুন, পরে লিখুন।

## পাঁচ লাইনে সারাংশ

1. Prefix sum মানে শুরু থেকে এ পর্যন্ত মোট।
2. অংশের যোগফল দুই জমার বিয়োগ, O(1)।
3. সামনে একটি ০ রাখলে `if` লাগে না।
4. "যোগফল k" মানে আগে `এখন − k` জমা দেখেছি কি না।
5. অনেক range-এ যোগ করতে difference array।

## নিজেকে যাচাই করুন

**১. গুণফলেও কি এটি চলে?**

::: details উত্তর
শূন্য না থাকলে ভাগ করে চলে। XOR-এও চলে, কারণ XOR নিজেই নিজের উল্টো।
:::

**২. একবারই প্রশ্ন আসলে prefix বানাব?**

::: details উত্তর
না, সরাসরি যোগই করুন। লাভ অনেক প্রশ্নে।
:::

## হাতে-কলমে

০ আর ১-এর লিস্টে সমান সংখ্যক ০ ও ১ আছে, এমন সবচেয়ে লম্বা অংশের মাপ বের করুন।

::: details সমাধান
```python
def longest_equal(bits):
    first, running, best = {0: -1}, 0, 0
    for i, bit in enumerate(bits):
        running += 1 if bit else -1
        if running in first:
            best = max(best, i - first[running])
        else:
            first[running] = i
    return best

print(longest_equal([0, 1, 0, 1, 1, 1, 0]))
```

```text [আউটপুট]
4
```
০-কে −১ ধরলে প্রশ্নটি হয়ে যায় "যোগফল ০, সবচেয়ে লম্বা"। একই জমা দুবার মানে মাঝখানের যোগফল ০।
:::

## একই কোড Java-তে

::: details prefix array বানানো (সামনের বাড়তি ০ ছাড়া)
```java
public int[] buildPrefixSum(int[] arr) {
    int n = arr.length;
    int[] prefixSum = new int[n];
    prefixSum[0] = arr[0];
    for (int i = 1; i < n; i++) {
        prefixSum[i] = prefixSum[i - 1] + arr[i];
    }
    return prefixSum;
}
```
:::

## LeetCode-এ অনুশীলন

- [303. Range Sum Query - Immutable](https://leetcode.com/problems/range-sum-query-immutable/) (সহজ)
- [560. Subarray Sum Equals K](https://leetcode.com/problems/subarray-sum-equals-k/) (মাঝারি)
- [724. Find Pivot Index](https://leetcode.com/problems/find-pivot-index/) (সহজ)
- [525. Contiguous Array](https://leetcode.com/problems/contiguous-array/) (মাঝারি)
- [304. Range Sum Query 2D - Immutable](https://leetcode.com/problems/range-sum-query-2d-immutable/) (মাঝারি)

## রিভিশন

- মাইলফলক দিয়ে দূরত্ব বের করার সূত্র কী?
- `{0: 1}` কেন দরকার?
- 2D-তে শেষে একবার যোগ করি কেন?
