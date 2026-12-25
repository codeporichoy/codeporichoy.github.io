# ২১. Binary Search: অর্ধেক করে খোঁজা

> **এই অধ্যায় শেষে পারবেন:** ভুল ছাড়া binary search লিখতে, প্রথম ও শেষ জায়গা বের করতে, আর ঘোরানো লিস্টেও খুঁজতে।
>
> **আগে জানা দরকার:** [Big O](./big-o-notation)

## গল্প দিয়ে শুরু

বন্ধু ১ থেকে ১০০-র মধ্যে একটি সংখ্যা ভেবেছে। আপনি বললেন "৫০?" সে বলল "বড়"। এক প্রশ্নেই ৫০টি সংখ্যা বাদ! "৭৫?" "ছোট"। আরও ২৫টি গেল। ৭টি প্রশ্নের মধ্যেই আপনি ধরে ফেলবেন। আর ১ থেকে ১০০ **কোটি** হলে? মাত্র ৩০টি প্রশ্ন।

## সহজ করে ভাবুন: অভিধান খোলা

"ম" খুঁজতে মাঝখানে খুললেন, এলো "ন"। মানে "ম" ডানে, বাঁয়ের অর্ধেক আর দেখতে হবে না। শর্ত একটিই: অভিধান **সাজানো**। এলোমেলো হলে প্রতিটি পাতা দেখতে হয়, সেটি **linear search**।

## কোডে দেখি

### ১. দুই উপায়

```python
def linear_search(items, target):
    for i, item in enumerate(items):
        if item == target:
            return i
    return -1

def binary_search(items, target):
    left, right = 0, len(items) - 1
    while left <= right:
        mid = (left + right) // 2
        print(f"[{left}..{right}] মাঝে {items[mid]}")
        if items[mid] == target:
            return mid
        if items[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1

data = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]
print(linear_search(data, 23), binary_search(data, 23))
print(binary_search(data, 7))
```

```text [আউটপুট]
[0..9] মাঝে 16
[5..9] মাঝে 56
[5..6] মাঝে 23
5 5
[0..9] মাঝে 16
[0..3] মাঝে 5
[2..3] মাঝে 8
-1
```

`left > right` মানে খোঁজার জায়গাই ফুরিয়ে গেছে, তাই নেই।

### ২. তিনটি লাইন, যেখানে সবাই ভুল করে

| লাইন | কেন |
| --- | --- |
| `while left <= right` | একটি ঘর বাকি থাকলেও দেখতে হবে |
| `left = mid + 1` | `mid` দেখা হয়ে গেছে। `left = mid` লিখলে **চিরকাল ঘুরতে পারে** |
| `(left + right) // 2` | Java, C++-এ যোগফল সীমা পেরোতে পারে, তাই সেখানে `left + (right - left) / 2` |

### ৩. প্রথমটি, না শেষটি?

একই মান কয়েকবার থাকলে কোনটি পাব নিশ্চিত নয়। বেশি কাজের প্রশ্ন: **target বসাতে হলে প্রথম কোথায় বসবে?**

```python
def lower_bound(items, target):
    left, right = 0, len(items)
    while left < right:
        mid = (left + right) // 2
        if items[mid] < target:
            left = mid + 1
        else:
            right = mid
    return left

scores = [10, 20, 20, 20, 30]
first = lower_bound(scores, 20)
last = lower_bound(scores, 21) - 1
print(first, last, last - first + 1)
```

```text [আউটপুট]
1 3 3
```

Python-এ তৈরি আছে: `bisect_left` (উপরেরটি) ও `bisect_right`।

```python
from bisect import bisect_left, bisect_right, insort

print(bisect_left(scores, 20), bisect_right(scores, 20))
insort(scores, 25)
print(scores)
```

```text [আউটপুট]
1 4
[10, 20, 20, 20, 25, 30]
```

### ৪. ঘোরানো সাজানো লিস্ট

`[4, 5, 6, 7, 0, 1, 2]`: সাজানো লিস্ট মাঝখান থেকে কেটে ঘুরিয়ে দেওয়া। তবু মাঝে কাটলে **অন্তত এক পাশ ঠিক সাজানো** থাকে। সেটি চিনে দেখুন target তার ভেতরে কি না:

```python
def search_rotated(items, target):
    left, right = 0, len(items) - 1
    while left <= right:
        mid = (left + right) // 2
        if items[mid] == target:
            return mid
        if items[left] <= items[mid]:              # বাঁ পাশ সাজানো
            if items[left] <= target < items[mid]:
                right = mid - 1
            else:
                left = mid + 1
        else:                                      # ডান পাশ সাজানো
            if items[mid] < target <= items[right]:
                left = mid + 1
            else:
                right = mid - 1
    return -1

print(search_rotated([4, 5, 6, 7, 0, 1, 2], 0), search_rotated([4, 5, 6, 7, 0, 1, 2], 3))
```

```text [আউটপুট]
4 -1
```

### ৫. কখন কোনটি

| | Linear | Binary |
| --- | --- | --- |
| সময় | O(n) | O(log n) |
| সাজানো চাই? | না | হ্যাঁ |
| ১০ লাখে সর্বোচ্চ | ১০ লাখ ধাপ | ২০ ধাপ |

**একবারই** খুঁজলে সাজাতে যাবেন না, সাজাতেই O(n log n)। বারবার খুঁজলে সাজিয়ে রাখুন, অথবা শুধু "আছে কি না" চাইলে set।

## বলুন তো, এটি কেন থামে না?

```python [চালাবেন না]
while left < right:
    mid = (left + right) // 2
    if items[mid] <= target:
        left = mid
    else:
        right = mid - 1
```

::: details উত্তর দেখুন
দুটি ঘর বাকি (left = 3, right = 4) হলে `mid` = ৩, `left = mid` আবার ৩। কিছুই বদলায় না। `left = mid` লিখতেই হলে মাঝখানটি উপরের দিকে নিন: `(left + right + 1) // 2`।
:::

## সাধারণ ভুল

**১. না-সাজানো লিস্টে চালানো।** কোনো error নেই, শুধু ভুল উত্তর।

**২. দুই ছাঁচ মেশানো।** `right = len(items)` নিলে `while left < right` ও `right = mid`। `len(items) - 1` নিলে `<=` ও `mid - 1`। মাঝামাঝি নয়।

**৩. খালি ও এক উপাদান পরীক্ষা না করা।** binary search-এর বেশিরভাগ ভুল ০, ১ আর ২ উপাদানেই ধরা পড়ে।

## পাঁচ লাইনে সারাংশ

1. সাজানো হলে প্রতি ধাপে অর্ধেক বাদ, O(log n)।
2. `mid` দেখা হলে তাকে বাদ দিয়ে এগোন।
3. প্রথম জায়গা চাইলে lower bound, তৈরি জিনিস `bisect`।
4. ঘোরানো লিস্টে এক পাশ সবসময় সাজানো।
5. একবারের খোঁজায় সাজানো লাভের নয়।

## নিজেকে যাচাই করুন

**১. ১ থেকে ১০০-তে ৭ প্রশ্নই কেন যথেষ্ট?**

::: details উত্তর
২⁷ = ১২৮ ≥ ১০০।
:::

**২. `insort` কি O(log n)?**

::: details উত্তর
জায়গা **খোঁজা** O(log n), কিন্তু বসাতে বাকিদের সরাতে হয়, তাই O(n)।
:::

## হাতে-কলমে

একটি সংখ্যার পূর্ণ বর্গমূল (নিচের দিকে) বের করুন, `**` বা `sqrt` ছাড়া: ৮ → ২।

::: details সমাধান
```python
def square_root(n):
    left, right = 0, n
    while left <= right:
        mid = (left + right) // 2
        if mid * mid <= n:
            left = mid + 1
        else:
            right = mid - 1
    return right

print(square_root(8), square_root(49), square_root(0), square_root(10**20))
```

```text [আউটপুট]
2 7 0 10000000000
```
এখানে কোনো লিস্টই নেই! খুঁজছি **উত্তরের** মধ্যে। পরের অধ্যায় পুরোটাই এই বুদ্ধি নিয়ে।
:::

## একই কোড Java-তে

::: details linear search
```java
public int linearSearch(int[] arr, int target) {
    for (int i = 0; i < arr.length; i++) {
        if (arr[i] == target) return i;
    }
    return -1; // Not found
}
```
:::

::: details binary search
```java
public int binarySearch(int[] arr, int target) {
    int low = 0, high = arr.length - 1;
    while (low <= high) {
        int mid = low + (high - low) / 2;
        if (arr[mid] == target) return mid;
        if (arr[mid] < target) low = mid + 1;
        else high = mid - 1;
    }
    return -1;
}
```
:::

::: details ঘোরানো লিস্ট
```java
public int searchRotated(int[] nums, int target) {
    int low = 0, high = nums.length - 1;
    while (low <= high) {
        int mid = low + (high - low) / 2;
        if (nums[mid] == target) return mid;

        if (nums[low] <= nums[mid]) { // Left part is sorted
            if (target >= nums[low] && target < nums[mid]) high = mid - 1;
            else low = mid + 1;
        } else { // Right part is sorted
            if (target > nums[mid] && target <= nums[high]) low = mid + 1;
            else high = mid - 1;
        }
    }
    return -1;
}
```
:::

## LeetCode-এ অনুশীলন

- [704. Binary Search](https://leetcode.com/problems/binary-search/) (সহজ)
- [34. Find First and Last Position of Element in Sorted Array](https://leetcode.com/problems/find-first-and-last-position-of-element-in-sorted-array/) (মাঝারি)
- [33. Search in Rotated Sorted Array](https://leetcode.com/problems/search-in-rotated-sorted-array/) (মাঝারি)
- [69. Sqrt(x)](https://leetcode.com/problems/sqrtx/) (সহজ)
- [35. Search Insert Position](https://leetcode.com/problems/search-insert-position/) (সহজ)

## রিভিশন

- সংখ্যা ভাবার খেলায় ১০০ কোটিতে কয়টি প্রশ্ন?
- `left = mid` কখন বিপদ?
- ঘোরানো লিস্টে কোন কথাটি সবসময় সত্যি?
