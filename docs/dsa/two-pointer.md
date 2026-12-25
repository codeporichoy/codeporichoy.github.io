# ৮. Two Pointer: দুই দিক থেকে দুই আঙুল

> **এই অধ্যায় শেষে পারবেন:** সাজানো লিস্টের জোড়া খোঁজার প্রশ্ন O(n²) থেকে O(n)-এ নামাতে, আর বলতে কেন তাতে কিছু বাদ পড়ে না।
>
> **আগে জানা দরকার:** [একবার ঘুরেই উত্তর](./array-problems-basic)

## গল্প দিয়ে শুরু

আপনার কাছে ঠিক ৫০০ টাকার উপহার কার্ড, কিনতে হবে দুটি বই, একটুও বাকি না রেখে। বইগুলো দাম অনুযায়ী সাজানো। এক হাত রাখলেন সবচেয়ে সস্তায়, অন্য হাত সবচেয়ে দামিতে। যোগফল বেশি? দামি হাত এক ঘর নামান। কম? সস্তা হাত এক ঘর তুলুন। প্রতিটি জোড়া না দেখেই উত্তর পেয়ে গেলেন।

## সহজ করে ভাবুন: বাতিলের যুক্তি

যোগফল **বেশি** হলে দামি বইটি তার সবচেয়ে সস্তা সঙ্গীকে নিয়েও বেশি। অর্থাৎ সেটি আর কারও সাথেই চলবে না, **পুরো বইটিই বাতিল**। প্রতি ধাপে একটি করে বই বাতিল হয়, তাই সর্বোচ্চ n ধাপ।

## কোডে দেখি

### ১. দুই প্রান্ত থেকে

```python
def pair_sum(prices, target):
    left, right = 0, len(prices) - 1
    while left < right:
        total = prices[left] + prices[right]
        print(prices[left], "+", prices[right], "=", total)
        if total == target:
            return left, right
        if total < target:
            left += 1
        else:
            right -= 1
    return None

print(pair_sum([120, 180, 200, 300, 350, 420], 500))
```

```text [আউটপুট]
120 + 420 = 540
120 + 350 = 470
180 + 350 = 530
180 + 300 = 480
200 + 300 = 500
(2, 3)
```

শর্ত একটিই: **লিস্ট সাজানো থাকতে হবে**। না থাকলে সাজাতে O(n log n), অথবা [dict দিয়ে](./hashing-problems) O(n)।

### ২. সবচেয়ে বেশি পানি

খাড়া কাঠির সারি। কোন দুটির মাঝে সবচেয়ে বেশি পানি ধরে? পানি = খাটোটির উচ্চতা × দূরত্ব।

```python
def most_water(heights):
    left, right, best = 0, len(heights) - 1, 0
    while left < right:
        best = max(best, min(heights[left], heights[right]) * (right - left))
        if heights[left] < heights[right]:
            left += 1
        else:
            right -= 1
    return best

print(most_water([1, 8, 6, 2, 5, 4, 8, 3, 7]))
```

```text [আউটপুট]
49
```

**খাটোটিকেই** সরাই, কারণ দূরত্ব এবার কমবেই; খাটোটি রেখে দিলে পানি আর বাড়ার উপায় নেই।

### ৩. তিন রং সাজানো

০, ১, ২ মেশানো, একবার ঘুরেই সাজাতে হবে। তিনটি আঙুল: ০-এর সীমানা, এখন যেটি দেখছি, ২-এর সীমানা।

```python
def sort_colors(items):
    low, mid, high = 0, 0, len(items) - 1
    while mid <= high:
        if items[mid] == 0:
            items[low], items[mid] = items[mid], items[low]
            low, mid = low + 1, mid + 1
        elif items[mid] == 1:
            mid += 1
        else:
            items[mid], items[high] = items[high], items[mid]
            high -= 1
    return items

print(sort_colors([2, 0, 2, 1, 1, 0]))
```

```text [আউটপুট]
[0, 0, 1, 1, 2, 2]
```

২ সরানোর পর `mid` এগোয় না, কারণ ডান থেকে যা এলো তা **এখনো দেখা হয়নি**। নাম Dutch National Flag, [Quick Sort](./merge-quick-sort)-এ আবার লাগবে।

### ৪. তিনটি মিলে শূন্য

একটি ধরে রাখুন, বাকি দুটির জন্য two pointer। O(n³) নামল O(n²)-তে:

```python
def three_sum(numbers):
    numbers = sorted(numbers)
    result = []
    for i, first in enumerate(numbers):
        if i > 0 and first == numbers[i - 1]:
            continue
        left, right = i + 1, len(numbers) - 1
        while left < right:
            total = first + numbers[left] + numbers[right]
            if total < 0:
                left += 1
            elif total > 0:
                right -= 1
            else:
                result.append((first, numbers[left], numbers[right]))
                left += 1
                while left < right and numbers[left] == numbers[left - 1]:
                    left += 1
    return result

print(three_sum([-1, 0, 1, 2, -1, -4]))
```

```text [আউটপুট]
[(-1, -1, 2), (-1, 0, 1)]
```

`continue` আর ভেতরের `while` একই তিনজনকে দুবার লেখা আটকায়।

### ৫. কোন চেহারা কখন

| চেহারা | উদাহরণ |
| --- | --- |
| দুই প্রান্ত থেকে মাঝে | জোড়ার যোগফল, palindrome |
| একই দিকে, ধীর ও দ্রুত | duplicate সরানো, [linked list-এর চক্র](./linked-list-problems) |
| দুই লিস্টে একটি করে | দুটি সাজানো লিস্ট মেলানো |

## বলুন তো, আউটপুট কী?

```python
print(pair_sum([5, 1, 4], 5))
```

```text [আউটপুট]
5 + 4 = 9
5 + 1 = 6
None
```

::: details উত্তর দেখুন
৫ = ১ + ৪ আছে, তবু `None`। লিস্ট সাজানো নয়, তাই বাতিলের যুক্তিটিই ভেঙে গেছে।
:::

## সাধারণ ভুল

**১. না সাজিয়ে দুই প্রান্তের কৌশল।** উত্তর ভুল আসে, কোনো error ছাড়াই।

**২. সাজালে index হারায়।** প্রশ্ন আসল index চাইলে `(মান, index)` জোড়া সাজান, বা dict নিন।

**৩. `left <= right` লেখা।** জোড়া খুঁজলে `<`, নইলে একই উপাদান দুবার ধরবেন।

## পাঁচ লাইনে সারাংশ

1. সাজানো লিস্টে জোড়া মানে দুই প্রান্তে দুই আঙুল।
2. প্রতি ধাপে একটি উপাদান চিরতরে বাতিল, তাই O(n)।
3. পানির প্রশ্নে খাটোটিকে সরান।
4. তিনটির যোগফলে একটি ধরে বাকি দুটিতে two pointer।
5. duplicate উত্তর এড়াতে একই মান টপকান।

## নিজেকে যাচাই করুন

**১. কীভাবে বুঝব আঙুল সরালে সঠিক উত্তর হারাবে না?**

::: details উত্তর
দেখান, সরানো উপাদানটি **বাকি কারও** সাথেই উত্তর হতে পারত না। এই যুক্তি না দিতে পারলে কৌশলটি চলবে না।
:::

**২. three_sum-এর জায়গা কত?**

::: details উত্তর
output বাদে `sorted`-এর কপির জন্য O(n)।
:::

## হাতে-কলমে

শুধু অক্ষর-সংখ্যা ধরে, ছোট-বড় হাত ভুলে দেখুন লেখাটি palindrome কি না: `"A man, a plan, a canal: Panama"`।

::: details সমাধান
```python
def is_palindrome(text):
    left, right = 0, len(text) - 1
    while left < right:
        if not text[left].isalnum():
            left += 1
        elif not text[right].isalnum():
            right -= 1
        elif text[left].lower() != text[right].lower():
            return False
        else:
            left, right = left + 1, right - 1
    return True

print(is_palindrome("A man, a plan, a canal: Panama"), is_palindrome("ab"))
```

```text [আউটপুট]
True False
```
:::

## একই কোড Java-তে

::: details জোড়ার যোগফল
```java
public int[] twoSum(int[] arr, int target) {
    int left = 0, right = arr.length - 1;
    while (left < right) {
        int sum = arr[left] + arr[right];
        if (sum == target) return new int[]{left, right};
        if (sum < target) left++;
        else right--;
    }
    return new int[]{-1, -1};
}
```
:::

::: details সবচেয়ে বেশি পানি
```java
public int maxArea(int[] height) {
    int left = 0, right = height.length - 1, maxArea = 0;
    while (left < right) {
        int h = Math.min(height[left], height[right]);
        maxArea = Math.max(maxArea, h * (right - left));
        if (height[left] < height[right]) left++;
        else right--;
    }
    return maxArea;
}
```
:::

::: details তিন রং
```java
public void sortColors(int[] nums) {
    int low = 0, mid = 0, high = nums.length - 1;
    while (mid <= high) {
        if (nums[mid] == 0) {
            int temp = nums[low];
            nums[low++] = nums[mid];
            nums[mid++] = temp;
        } else if (nums[mid] == 1) mid++;
        else {
            int temp = nums[high];
            nums[high--] = nums[mid];
            nums[mid] = temp;
        }
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [167. Two Sum II - Input Array Is Sorted](https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/) (মাঝারি)
- [11. Container With Most Water](https://leetcode.com/problems/container-with-most-water/) (মাঝারি)
- [15. 3Sum](https://leetcode.com/problems/3sum/) (মাঝারি)
- [75. Sort Colors](https://leetcode.com/problems/sort-colors/) (মাঝারি)
- [125. Valid Palindrome](https://leetcode.com/problems/valid-palindrome/) (সহজ)

## রিভিশন

- ৫০০ টাকার গল্পে দামি হাত কখন নামে, কেন?
- পানির প্রশ্নে খাটোটিই সরে কেন?
- তিন রঙে ২ সরানোর পর `mid` থামে কেন?
