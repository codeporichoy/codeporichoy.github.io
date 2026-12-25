# ৭. একবার ঘুরেই উত্তর

> **এই অধ্যায় শেষে পারবেন:** একটি লুপ আর এক-দুটি ভ্যারিয়েবলেই সবচেয়ে বড়, সাজানো কি না, duplicate সরানোর মতো কাজ সারতে।
>
> **আগে জানা দরকার:** [Array](./arrays-intro)

## গল্প দিয়ে শুরু

ক্রিকেট ম্যাচের স্কোরার প্রতিটি বলের পর পুরো ম্যাচ আবার দেখেন না। তাঁর খাতায় কয়েকটি ঘর: মোট রান, উইকেট, সর্বোচ্চ রান। নতুন বল এলো, ঘরগুলো বদলাল। ম্যাচ শেষ, উত্তরও তৈরি। বেশিরভাগ সহজ array প্রশ্ন এই স্কোরারের মতোই ভাবলে হয়।

## সহজ করে ভাবুন: খাতায় কী লিখে রাখব?

প্রতিটি প্রশ্নে আগে ঠিক করুন: **এ পর্যন্ত যা দেখেছি, তার কতটুকু মনে রাখলেই চলে?**

| প্রশ্ন | মনে রাখব |
| --- | --- |
| সবচেয়ে বড় | এ পর্যন্ত বড়টি |
| সাজানো কি না | আগেরটি |
| duplicate সরানো | পরেরটি কোথায় লিখব |
| বেশি ভোট কার | প্রার্থী আর তার ভোট |

## কোডে দেখি

### ১. সবচেয়ে বড়

```python
def largest(items):
    best = items[0]
    for item in items[1:]:
        if item > best:
            best = item
    return best

print(largest([-5, -2, -9]))
```

```text [আউটপুট]
-2
```

`best = 0` দিয়ে শুরু করলে এখানে উত্তর আসত ০, যা লিস্টে নেই-ই। শুরু করুন **প্রথম উপাদান** দিয়ে।

### ২. সাজানো কি না

```python
def is_sorted(items):
    return all(items[i] <= items[i + 1] for i in range(len(items) - 1))

print(is_sorted([1, 2, 2, 5]), is_sorted([3, 1]), is_sorted([]))
```

```text [আউটপুট]
True False True
```

### ৩. সাজানো লিস্ট থেকে duplicate সরানো

দুটি আঙুল: `read` সামনে হাঁটে, `write` বলে পরের নতুন মান কোথায় বসবে।

```python
def remove_duplicates(items):
    if not items:
        return 0
    write = 1
    for read in range(1, len(items)):
        if items[read] != items[write - 1]:
            items[write] = items[read]
            write += 1
    return write

data = [1, 1, 2, 2, 2, 3]
size = remove_duplicates(data)
print(size, data[:size])
```

```text [আউটপুট]
3 [1, 2, 3]
```

`write` কখনো `read`-কে পেরোয় না, তাই না-দেখা কিছু মুছে যায় না। "in-place, O(1) জায়গা" শুনলেই এই ছাঁচ ভাবুন।

### ৪. অর্ধেকের বেশি ভোট কার?

নিশ্চিত জানা আছে, একজন অর্ধেকের বেশি ভোট পেয়েছেন। গোনার dict ছাড়াই:

```python
def majority(votes):
    candidate, count = None, 0
    for vote in votes:
        if count == 0:
            candidate = vote
        count += 1 if vote == candidate else -1
        print(vote, "→", candidate, count)
    return candidate

print(majority(["ক", "ক", "খ", "গ", "ক", "ক"]))
```

```text [আউটপুট]
ক → ক 1
ক → ক 2
খ → ক 1
গ → ক 0
ক → ক 1
ক → ক 2
ক
```

ভাবুন ভিন্ন দলের দুজন মুখোমুখি হলে দুজনেই মাঠ ছাড়ে। যে দলে অর্ধেকের বেশি লোক, শেষে তার কেউ থাকবেই। নাম **Boyer–Moore voting**, O(n) সময়, O(1) জায়গা।

### ৫. নিজেকে বাদে বাকিদের গুণফল

ভাগ ব্যবহার করা যাবে না। বাঁ দিকের গুণফল আর ডান দিকের গুণফল আলাদা করে আনুন:

```python
def product_except_self(items):
    result, left = [], 1
    for item in items:
        result.append(left)
        left *= item
    right = 1
    for i in range(len(items) - 1, -1, -1):
        result[i] *= right
        right *= items[i]
    return result

print(product_except_self([1, 2, 3, 4]))
```

```text [আউটপুট]
[24, 12, 8, 6]
```

## বলুন তো, কী ভুল আছে?

```python [চালাবেন না]
def largest_two(items):
    first = second = items[0]
    for x in items:
        if x > first:
            first, second = x, first
        elif x > second:
            second = x
    return first, second
```

::: details উত্তর দেখুন
`[9, 5, 7]` দিলে `(9, 9)` আসে। শুরুতেই দুজনকে ৯ ধরা হয়েছে, তাই ৭ কখনো ৯-কে হারাতে পারে না। `second = None` ধরে [প্রথম অধ্যায়ের](./intro) সমাধানের মতো লিখুন।
:::

## সাধারণ ভুল

**১. শুরুর মান ০ ধরা।** সব ঋণাত্মক হলে ভুল। প্রথম উপাদান বা `float("-inf")` নিন।

**২. "second largest"-এর মানে না জিজ্ঞেস করা।** `[9, 9, 7]`-এ উত্তর ৯ না ৭? আগে জেনে নিন।

**৩. Boyer–Moore-কে শর্ত ছাড়া ব্যবহার।** অর্ধেকের বেশি কেউ না থাকলেও সে একজনের নাম বলবে। নিশ্চিত না হলে শেষে আবার গুনে মেলান।

## পাঁচ লাইনে সারাংশ

1. "এ পর্যন্ত কী মনে রাখলে চলে?" প্রশ্ন দিয়ে শুরু।
2. শুরুর মান প্রথম উপাদান, শূন্য নয়।
3. In-place ছাঁকতে `read` ও `write` দুটি আঙুল।
4. বাঁ থেকে একবার, ডান থেকে একবার, অনেক প্রশ্ন এতেই মেটে।
5. খালি আর এক উপাদানের লিস্ট সবসময় পরীক্ষা করুন।

## নিজেকে যাচাই করুন

**১. `max(items)` থাকতে নিজে লেখা কেন?**

::: details উত্তর
একই ছাঁচে এমন প্রশ্নও হয় যার তৈরি ফাংশন নেই, যেমন একই ঘোরায় সবচেয়ে বেশি লাভ।
:::

**২. না-সাজানো লিস্টে duplicate সরাতে `read`/`write` চলবে?**

::: details উত্তর
সরাসরি না, একই মান পাশাপাশি থাকে না। একটি `seen` set লাগবে, বা আগে সাজাতে হবে।
:::

## হাতে-কলমে

লিস্টে টানা সবচেয়ে বেশি কয়টি ১ আছে? `[1, 1, 0, 1, 1, 1]` → ৩।

::: details সমাধান
```python
def longest_ones(bits):
    best = current = 0
    for bit in bits:
        current = current + 1 if bit == 1 else 0
        best = max(best, current)
    return best

print(longest_ones([1, 1, 0, 1, 1, 1]), longest_ones([0]))
```

```text [আউটপুট]
3 0
```
:::

## একই কোড Java-তে

::: details সবচেয়ে বড়
```java
public int findLargest(int[] arr) {
    int max = arr[0];
    for (int i = 1; i < arr.length; i++) {
        if (arr[i] > max) max = arr[i];
    }
    return max;
}
```
:::

::: details দ্বিতীয় বড়
```java
public int secondLargest(int[] arr) {
    int largest = Integer.MIN_VALUE, second = Integer.MIN_VALUE;
    for (int num : arr) {
        if (num > largest) {
            second = largest;
            largest = num;
        } else if (num > second && num != largest) {
            second = num;
        }
    }
    return second == Integer.MIN_VALUE ? -1 : second;
}
```
:::

## LeetCode-এ অনুশীলন

- [26. Remove Duplicates from Sorted Array](https://leetcode.com/problems/remove-duplicates-from-sorted-array/) (সহজ)
- [169. Majority Element](https://leetcode.com/problems/majority-element/) (সহজ)
- [238. Product of Array Except Self](https://leetcode.com/problems/product-of-array-except-self/) (মাঝারি)
- [485. Max Consecutive Ones](https://leetcode.com/problems/max-consecutive-ones/) (সহজ)

## রিভিশন

- স্কোরারের খাতার সাথে এক লুপের মিল কী?
- `write` আঙুলের কাজ কী?
- ভোটের algorithm-এ দুই দল মুখোমুখি হলে কী হয়?
