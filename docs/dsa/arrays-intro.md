# ৬. Array: পাশাপাশি ঘরের সারি

> **এই অধ্যায় শেষে পারবেন:** বলতে, কেন index দিয়ে পড়া তাৎক্ষণিক অথচ মাঝখানে বসানো ধীর, আর insert, delete, reverse নিজে লিখতে।
>
> **আগে জানা দরকার:** [Big O](./big-o-notation), [লিস্ট](/python/lists)

## গল্প দিয়ে শুরু

সিনেমা হলের টিকিটে লেখা "সারি C, আসন ৭"। হলে ঢুকে আপনি একটি একটি আসন গোনেন না, সোজা চলে যান। কিন্তু পুরো ভর্তি সারির মাঝখানে নতুন কাউকে বসাতে হলে? ডানের সবাইকে এক ঘর করে সরতে হবে। Array ঠিক এই সারি: **খোঁজা (নম্বর জানা থাকলে) সহজ, ঢোকানো কঠিন**।

## সহজ করে ভাবুন: সমান মাপের ঘর

Array-র ঘরগুলো মেমরিতে গা ঘেঁষে, সবার মাপ সমান। তাই যন্ত্র ঠিকানা **হিসাব** করে ফেলে:

```text
ঠিকানা = শুরু + index × ঘরের মাপ

index :    0     1     2     3
মান   :   10    20    30    40
ঠিকানা: 1000  1004  1008  1012     → arr[3] = 1000 + 3×4
```

`arr[3]` আর `arr[3000000]`, দুটোতেই একটি গুণ ও একটি যোগ। তাই **O(1)**। index ০ থেকে শুরু হওয়ার কারণও এটিই: ০ মানে "শুরু থেকে শূন্য ঘর দূরে"।

## কোডে দেখি

### ১. পড়া, বদলানো, ঘোরা

```python
marks = [72, 85, 90, 66]
print(marks[0], marks[-1], len(marks))
marks[3] = 70
for i, m in enumerate(marks):
    print(i, m, end=" | ")
print()
```

```text [আউটপুট]
72 66 4
0 72 | 1 85 | 2 90 | 3 70 |
```

Python-এর `list` হলো **dynamic array**: ঘর ফুরালে নিজেই বড় জায়গায় সরে যায়। Java-র `int[]` static, মাপ শুরুতেই ঠিক; বাড়তে চাইলে `ArrayList`।

### ২. মাঝখানে বসানো

`insert()` ভেতরে কী করে, নিজে দেখি:

```python
def insert_at(items, position, value):
    items.append(None)
    moves = 0
    for i in range(len(items) - 1, position, -1):
        items[i] = items[i - 1]
        moves += 1
    items[position] = value
    return moves

row = [10, 20, 30, 40]
print(insert_at(row, 1, 15), row)
```

```text [আউটপুট]
3 [10, 15, 20, 30, 40]
```

**পেছন থেকে** সরানো শুরু করতে হয়। সামনে থেকে করলে ২০ বসে যেত ৩০-এর ঘরে, আর ৩০ হারিয়ে যেত।

### ৩. মুছে ফেলা

```python
def delete_at(items, position):
    for i in range(position, len(items) - 1):
        items[i] = items[i + 1]
    items.pop()

row = [10, 20, 30, 40]
delete_at(row, 1)
print(row)
```

```text [আউটপুট]
[10, 30, 40]
```

ক্রম দরকার না হলে একটি চালাকি: **শেষেরটি এনে ফাঁকা ঘরে বসান**, O(1):

```python
def delete_fast(items, position):
    items[position] = items[-1]
    items.pop()

row = [10, 20, 30, 40]
delete_fast(row, 0)
print(row)
```

```text [আউটপুট]
[40, 20, 30]
```

### ৪. উল্টানো আর ঘোরানো

```python
def reverse(items, left, right):
    while left < right:
        items[left], items[right] = items[right], items[left]
        left, right = left + 1, right - 1

def rotate_right(items, k):
    k %= len(items)
    reverse(items, 0, len(items) - 1)
    reverse(items, 0, k - 1)
    reverse(items, k, len(items) - 1)

row = [1, 2, 3, 4, 5]
rotate_right(row, 2)
print(row)
```

```text [আউটপুট]
[4, 5, 1, 2, 3]
```

তিনবার উল্টানোতেই ঘোরানো হয়ে গেল, বাড়তি জায়গা O(1):

```text
1 2 3 4 5  → পুরোটা উল্টাও →  5 4 3 2 1
           → প্রথম ২টি     →  4 5 3 2 1
           → বাকি ৩টি      →  4 5 1 2 3
```

### ৫. দামের তালিকা

| কাজ | দাম | কারণ |
| --- | --- | --- |
| `a[i]` পড়া বা বদলানো | O(1) | ঠিকানা হিসাব |
| শেষে যোগ বা বাদ | O(1), গড়ে | কেউ সরে না |
| শুরুতে বা মাঝে যোগ, বাদ | O(n) | বাকিরা সরে |
| মান দিয়ে খোঁজা | O(n) | একে একে দেখা |

## বলুন তো, আউটপুট কী?

```python
numbers = [1, 2, 2, 3]
for n in numbers:
    if n == 2:
        numbers.remove(n)
print(numbers)
```

::: details উত্তর দেখুন
```text [আউটপুট]
[1, 2, 3]
```

একটি ২ রয়ে গেল! প্রথম ২ মোছার পর বাকিরা বাঁয়ে সরল, অথচ লুপ এক ঘর এগিয়ে গেল, তাই দ্বিতীয় ২ দেখাই হলো না। ঘোরার সময় মুছবেন না; লিখুন `[n for n in numbers if n != 2]`।
:::

## সাধারণ ভুল

**১. লুপে `insert(0, x)`।** প্রতিবার সবাই সরে, মোট O(n²)। `append` করে শেষে একবার `reverse()`, অথবা [deque](./queue-basics)।

**২. শেষ index-কে `len` ভাবা।** শেষ ঘর `len(a) - 1`। এই এক ঘরের ভুলের নামই আছে: **off-by-one**।

**৩. খালি array ভুলে যাওয়া।** `a[0]` লেখার আগে ভাবুন, খালি হলে?

## পাঁচ লাইনে সারাংশ

1. Array মানে পাশাপাশি সমান মাপের ঘর।
2. index দিয়ে পড়া O(1), কারণ ঠিকানা হিসাব করা যায়।
3. মাঝে বসানো বা মোছা O(n), কারণ বাকিরা সরে।
4. ক্রম না লাগলে শেষেরটি এনে O(1)-এ মুছুন।
5. তিনবার উল্টালে ঘোরানো হয়।

## নিজেকে যাচাই করুন

**১. ১০ লাখ উপাদানের `a[999999]` কি `a[0]`-র চেয়ে ধীর?**

::: details উত্তর
না, দুটোই একটি ঠিকানা হিসাব।
:::

**২. Java-র `int[5]`-এ ষষ্ঠটি রাখতে চাইলে?**

::: details উত্তর
রাখা যায় না। নতুন বড় array বানিয়ে সব কপি করতে হয়; `ArrayList` ভেতরে সেটিই করে।
:::

## হাতে-কলমে

`rotate_left(items, k)` লিখুন: `[1, 2, 3, 4, 5]`, k = 2 হলে `[3, 4, 5, 1, 2]`।

::: details সমাধান
```python
def rotate_left(items, k):
    rotate_right(items, len(items) - k % len(items))

row = [1, 2, 3, 4, 5]
rotate_left(row, 2)
print(row)
```

```text [আউটপুট]
[3, 4, 5, 1, 2]
```
বাঁয়ে ২ ঘর মানে ডানে ৩ ঘর।
:::

## একই কোড Java-তে

::: details শুরুতে বসানো
```java
public void insertAtBeginning(int[] arr, int size, int element) {
    for (int i = size; i > 0; i--) {
        arr[i] = arr[i - 1];
    }
    arr[0] = element;
}
```
:::

::: details একটি ঘর মোছা
```java
public void deleteAtPos(int[] arr, int size, int pos) {
    for (int i = pos; i < size - 1; i++) {
        arr[i] = arr[i + 1];
    }
}
```
:::

::: details উল্টানো
```java
public void reverse(int[] arr) {
    int start = 0, end = arr.length - 1;
    while (start < end) {
        int temp = arr[start];
        arr[start] = arr[end];
        arr[end] = temp;
        start++;
        end--;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [189. Rotate Array](https://leetcode.com/problems/rotate-array/) (মাঝারি)
- [27. Remove Element](https://leetcode.com/problems/remove-element/) (সহজ)
- [66. Plus One](https://leetcode.com/problems/plus-one/) (সহজ)

## রিভিশন

- সিনেমা হলের কোন কাজটি O(1), কোনটি O(n)?
- মাঝখানে বসাতে পেছন থেকে সরাতে হয় কেন?
- তিনবার উল্টানোর চালাকিটি খাতায় দেখান।
