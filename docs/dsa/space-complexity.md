# ৩. Space: মেমরির হিসাব

> **এই অধ্যায় শেষে পারবেন:** একটি কোড কতটা বাড়তি জায়গা নেয় বলতে, আর সময় ও জায়গার মধ্যে বুঝে বাছতে।
>
> **আগে জানা দরকার:** [Big O](./big-o-notation)

## গল্প দিয়ে শুরু

২ GB log ফাইলের লাইন উল্টো ক্রমে দেখাতে কেউ লিখল `lines = file.readlines()`। নিজের ল্যাপটপে চলল। ৫১২ MB-র সার্ভারে গিয়ে প্রোগ্রাম মাঝপথে মরে গেল, কোনো error-ও নেই। সময়ের হিসাব ঠিক ছিল, **জায়গার** হিসাব কেউ করেনি।

## সহজ করে ভাবুন: টেবিলে কাজ করা

ইনপুট হলো আলমারির বই, সেটি তো থাকবেই। প্রশ্ন হলো কাজের সময় **টেবিলে কতটা জায়গা** লাগছে।

- একটি বই নিয়ে পড়ে রেখে দেওয়া: O(1) জায়গা।
- সব বই টেবিলে নামানো: O(n) জায়গা।

টেবিলে নেওয়া এই বাড়তি জায়গার নাম **auxiliary space**। Space complexity বললে সাধারণত এটিই বোঝায়।

## কোডে দেখি

### ১. একই কাজ, দুই রকম জায়গা

```python
def reversed_copy(items):          # O(n) বাড়তি জায়গা
    return items[::-1]

def reverse_in_place(items):       # O(1) বাড়তি জায়গা
    left, right = 0, len(items) - 1
    while left < right:
        items[left], items[right] = items[right], items[left]
        left += 1
        right -= 1

data = [1, 2, 3, 4]
print(reversed_copy(data), data)
reverse_in_place(data)
print(data)
```

```text [আউটপুট]
[4, 3, 2, 1] [1, 2, 3, 4]
[4, 3, 2, 1]
```

দ্বিতীয়টি **in-place**: নতুন লিস্ট বানায় না, কিন্তু আসল লিস্টটিই বদলে দেয়। কারও দেওয়া লিস্ট বদলানোর আগে জেনে নিন তিনি তা চান কি না।

### ২. Recursion-ও জায়গা খায়

```python
def total(items, i=0):
    if i == len(items):
        return 0
    return items[i] + total(items, i + 1)

print(total([5, 6, 7]))
```

```text [আউটপুট]
18
```

নতুন লিস্ট নেই, তবু O(n) জায়গা। প্রতিটি অসমাপ্ত ডাক টেবিলে একটি করে কাগজ রেখে যায় (**call stack**)। ১০ লাখ উপাদানে `RecursionError`।

```text
total(0) → total(1) → total(2) → total(3) = 0
৪টি কাগজ একসাথে টেবিলে
```

### ৩. জায়গা দিয়ে সময় কেনা

```python
def common_slow(a, b):             # সময় O(n × m), জায়গা O(1)
    return [x for x in a if x in b]

def common_fast(a, b):             # সময় O(n + m), জায়গা O(m)
    lookup = set(b)
    return [x for x in a if x in lookup]

print(common_slow([1, 2, 3], [2, 3, 4]) == common_fast([1, 2, 3], [2, 3, 4]))
```

```text [আউটপুট]
True
```

DSA-র বেশিরভাগ চালাকি এটিই: **একটু মনে রাখো, অনেক সময় বাঁচাও**। আজকাল মেমরি সস্তা, তাই সাধারণত লেনদেনটি লাভের।

### ৪. একবারে একটি: generator

```python
import sys

numbers = [n * n for n in range(100_000)]
stream = (n * n for n in range(100_000))
print(sys.getsizeof(numbers) > 500_000, sys.getsizeof(stream) < 1000)
print(sum(numbers) == sum(stream))
```

```text [আউটপুট]
True True
True
```

যোগফল একই, টেবিলে জায়গা শত শত গুণ কম।

| কাজ | বাড়তি জায়গা |
| --- | --- |
| দু-একটি ভ্যারিয়েবল | O(1) |
| `sorted(items)`, slice, `set(items)` | O(n) |
| d গভীর recursion | O(d) |
| n × m টেবিল | O(n × m) |

## বলুন তো, বাড়তি জায়গা কত?

```python [চালাবেন না]
def unique_count(words):
    return len(set(words))
```

::: details উত্তর দেখুন
সবচেয়ে খারাপ অবস্থায় O(n): সব শব্দ আলাদা হলে set-এ সবই থাকবে। সবই যদি একই শব্দ হয়, তাহলে O(1)।
:::

## সাধারণ ভুল

**১. ইনপুট আর বাড়তি জায়গা গুলিয়ে ফেলা।** ইন্টারভিউতে জিজ্ঞেস করুন: "output-এর জায়গা ধরব?" সাধারণত ধরা হয় না।

**২. Recursion-কে বিনামূল্যে ভাবা।** গভীরতা যত, জায়গা তত।

**৩. লুপে slice।** `f(items[1:])` প্রতি ডাকে কপি বানায়, মোট O(n²) কাজ। index পাঠান।

## পাঁচ লাইনে সারাংশ

1. Space মানে সাধারণত ইনপুটের বাইরে বাড়তি জায়গা।
2. In-place মানে O(1) জায়গা, কিন্তু আসলটি বদলে যায়।
3. Recursion-এর গভীরতাও জায়গা।
4. বেশিরভাগ সময় জায়গা দিয়ে সময় কেনা লাভের।
5. বড় ফাইল বা ডেটায় একবারে একটি করে নিন।

## নিজেকে যাচাই করুন

**১. `items.sort()` আর `sorted(items)`-এর পার্থক্য?**

::: details উত্তর
প্রথমটি আসল লিস্ট বদলায়, দ্বিতীয়টি নতুন লিস্ট দেয়। (ভেতরে `sort()`-ও O(n) পর্যন্ত কাজের জায়গা নিতে পারে।)
:::

**২. ২ GB ফাইলের সবচেয়ে লম্বা লাইন বের করতে কত জায়গা লাগা উচিত?**

::: details উত্তর
শুধু একটি লাইনের সমান: `max(file, key=len)` লাইন ধরে পড়ে।
:::

## হাতে-কলমে

একটি লিস্টের সব ০ শেষে পাঠান, বাকিদের ক্রম ঠিক রেখে, O(1) বাড়তি জায়গায়।

::: details সমাধান
```python
def move_zeros(items):
    write = 0
    for read in range(len(items)):
        if items[read] != 0:
            items[write], items[read] = items[read], items[write]
            write += 1
    return items

print(move_zeros([0, 1, 0, 3, 12]))
```

```text [আউটপুট]
[1, 3, 12, 0, 0]
```
`write` বলে পরের অ-শূন্য কোথায় বসবে। এই দুই আঙুলের বুদ্ধি আবার আসবে [Two Pointer](./two-pointer) অধ্যায়ে।
:::

## LeetCode-এ অনুশীলন

- [283. Move Zeroes](https://leetcode.com/problems/move-zeroes/) (সহজ)
- [344. Reverse String](https://leetcode.com/problems/reverse-string/) (সহজ)

## রিভিশন

- টেবিলের তুলনায় auxiliary space কী?
- Recursion কেন জায়গা নেয়?
- "জায়গা দিয়ে সময় কেনা"-র একটি উদাহরণ দিন।
