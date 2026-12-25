# ২৪. Merge Sort ও Quick Sort

> **এই অধ্যায় শেষে পারবেন:** ভাগ করে জয় করার দুটি sort লিখতে, আর O(n log n) কোথা থেকে আসে ছবি এঁকে বোঝাতে।
>
> **আগে জানা দরকার:** [Recursion](./recursion-fundamentals), [সহজ তিন Sort](./sorting-basic)

## গল্প দিয়ে শুরু

শিক্ষকের কাছে ৮০০ খাতা, নম্বর অনুযায়ী সাজাতে হবে। একা করলে সারাদিন। তিনি দুজনকে ৪০০ করে দিলেন। তারাও প্রত্যেকে দুজনকে ২০০ করে। শেষে প্রত্যেকের হাতে একটিই খাতা, যা **এমনিতেই সাজানো**। এবার ফেরার পথে শুধু দুটি সাজানো স্তূপ **মেলানো**: উপরের দুটির মধ্যে ছোটটি তুলে রাখা। সহজ কাজ, দ্রুত শেষ।

## সহজ করে ভাবুন: দুই দর্শন

- **Merge sort:** ভাগ করা সহজ, মেলানোয় কাজ।
- **Quick sort:** ভাগ করায় কাজ, মেলানোর কিছুই নেই। একজনকে মাপকাঠি (**pivot**) ধরে ছোটরা বাঁয়ে, বড়রা ডানে।

```mermaid
graph TD
    A["5 2 8 1"] --> B["5 2"]
    A --> C["8 1"]
    B --> D["5"]
    B --> E["2"]
    C --> F["8"]
    C --> G["1"]
    D --> H["2 5"]
    E --> H
    F --> I["1 8"]
    G --> I
    H --> J["1 2 5 8"]
    I --> J
```

স্তর log n টি, প্রতি স্তরে মোট n টি উপাদান মেলানো: **O(n log n)**।

## কোডে দেখি

### ১. Merge sort

```python
def merge(a, b):
    result, i, j = [], 0, 0
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            result.append(a[i]); i += 1
        else:
            result.append(b[j]); j += 1
    return result + a[i:] + b[j:]

def merge_sort(items):
    if len(items) <= 1:
        return items
    mid = len(items) // 2
    return merge(merge_sort(items[:mid]), merge_sort(items[mid:]))

print(merge([1, 5, 9], [2, 5, 6]), merge_sort([5, 2, 8, 1, 9, 3]))
```

```text [আউটপুট]
[1, 2, 5, 5, 6, 9] [1, 2, 3, 5, 8, 9]
```

`<=` রাখে stable। সবসময় O(n log n), তবে O(n) বাড়তি জায়গা।

### ২. Quick sort

```python
import random

def quick_sort(items, low=0, high=None):
    if high is None:
        high = len(items) - 1
    if low >= high:
        return items
    pivot = items[random.randint(low, high)]
    left, i, right = low, low, high
    while i <= right:
        if items[i] < pivot:
            items[left], items[i] = items[i], items[left]
            left, i = left + 1, i + 1
        elif items[i] > pivot:
            items[i], items[right] = items[right], items[i]
            right -= 1
        else:
            i += 1
    quick_sort(items, low, left - 1)
    quick_sort(items, right + 1, high)
    return items

print(quick_sort([5, 2, 8, 1, 9, 3, 5]))
```

```text [আউটপুট]
[1, 2, 3, 5, 5, 8, 9]
```

ভেতরের লুপটি চেনা? [তিন রং সাজানো](./two-pointer): ছোট, সমান, বড়।

**এলোমেলো pivot কেন?** সবসময় প্রথমটি নিলে আগে থেকে সাজানো লিস্টে প্রতিবার এক পাশ খালি, অন্য পাশে n − 1। তখন O(n²)।

### ৩. k-তম ছোট: পুরো সাজানো ছাড়াই

Quick sort-এর এক পাশেই নামলে চলে, নাম **quickselect**, গড়ে O(n):

```python
def kth_smallest(items, k):
    pivot = random.choice(items)
    small = [x for x in items if x < pivot]
    same = items.count(pivot)
    if k <= len(small):
        return kth_smallest(small, k)
    if k <= len(small) + same:
        return pivot
    return kth_smallest([x for x in items if x > pivot], k - len(small) - same)

print([kth_smallest([7, 2, 9, 4, 4], k) for k in range(1, 6)])
```

```text [আউটপুট]
[2, 4, 4, 7, 9]
```

### ৪. তুলনা ছাড়াই: counting ও radix

তুলনা করে সাজালে O(n log n)-এর নিচে নামা যায় না, এটি প্রমাণিত। কিন্তু মান ছোট সীমায় হলে তুলনাই লাগে না, শুধু **গোনা**:

```python
def counting_sort(items, limit):
    counts = [0] * (limit + 1)
    for item in items:
        counts[item] += 1
    return [value for value, count in enumerate(counts) for _ in range(count)]

def radix_sort(items):
    digit = 1
    while digit <= max(items):
        shelves = [[] for _ in range(10)]
        for item in items:
            shelves[item // digit % 10].append(item)
        items = [item for shelf in shelves for item in shelf]
        digit *= 10
    return items

print(counting_sort([3, 1, 0, 3, 2], 3), radix_sort([170, 45, 75, 90, 802, 24, 2, 66]))
```

```text [আউটপুট]
[0, 1, 2, 3, 3] [2, 24, 45, 66, 75, 90, 170, 802]
```

Counting: O(n + সীমা)। ১০ লাখ মানুষের **বয়স** সাজাতে অসাধারণ, ফোন নম্বরে অকেজো। Radix শেষ অঙ্ক থেকে শুরু করে, আর প্রতি ধাপ stable বলেই কাজ করে।

### ৫. কোনটি কখন

| | গড় | খারাপ | জায়গা | Stable |
| --- | --- | --- | --- | --- |
| Merge | O(n log n) | O(n log n) | O(n) | হ্যাঁ |
| Quick | O(n log n) | O(n²), বিরল | O(log n) | না |
| [Heap](./heap-operations-problems) | O(n log n) | O(n log n) | O(1) | না |
| Counting | O(n + k) | O(n + k) | O(n + k) | হয় |
| Python `sorted` (Timsort) | O(n log n) | O(n log n) | O(n) | হ্যাঁ |

## বলুন তো, আউটপুট কী?

```python
def depth(n):
    return 0 if n <= 1 else 1 + depth(n - n // 2)

print(depth(8), depth(800), depth(1_000_000))
```

::: details উত্তর দেখুন
```text [আউটপুট]
3 10 20
```

ভাগের স্তর কয়টি। ৮০০ খাতায় ১০ স্তর, ১০ লাখে মাত্র ২০। log n-এর জাদু।
:::

## সাধারণ ভুল

**১. মেলানোর পর বাকিটুকু ভুলে যাওয়া।** এক স্তূপ ফুরালে অন্যটির বাকি অংশ জুড়তে হয়: `+ a[i:] + b[j:]`।

**২. সাজানো ডেটায় প্রথমটিকে pivot।** O(n²) আর গভীর recursion। এলোমেলো নিন।

**৩. `limit` না ভেবে counting sort।** মান ১০০ কোটি পর্যন্ত হলে ১০০ কোটি ঘর!

## পাঁচ লাইনে সারাংশ

1. Merge: ভাগ করো, সাজানো দুটি মেলাও।
2. Quick: pivot-এর দুই পাশে ভাগ করো।
3. log n স্তর × n কাজ = O(n log n)।
4. k-তম খুঁজতে quickselect, গড়ে O(n)।
5. ছোট সীমার সংখ্যায় counting, তুলনা ছাড়াই।

## নিজেকে যাচাই করুন

**১. এক মেমরিতে ধরে না এমন ফাইল কোনটি দিয়ে সাজায়?**

::: details উত্তর
Merge sort-এর ধরনে: টুকরো সাজিয়ে ফাইলে রেখে শেষে মেলানো (external sort)।
:::

**২. Linked list সাজাতে?**

::: details উত্তর
Merge sort। Index দিয়ে লাফ দিতে হয় না।
:::

## হাতে-কলমে

কয়টি জোড়া উল্টো ক্রমে আছে (inversion)? `[3, 1, 2]`-এ ২টি: (3,1), (3,2)। Merge-এর ভেতরে গুনুন, O(n log n)।

::: details সমাধান
```python
def inversions(items):
    if len(items) <= 1:
        return items, 0
    mid = len(items) // 2
    a, x = inversions(items[:mid])
    b, y = inversions(items[mid:])
    merged, i, j, count = [], 0, 0, x + y
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            merged.append(a[i]); i += 1
        else:
            merged.append(b[j]); j += 1
            count += len(a) - i
    return merged + a[i:] + b[j:], count

print(inversions([3, 1, 2]), inversions([5, 4, 3, 2, 1])[1])
```

```text [আউটপুট]
([1, 2, 3], 2) 10
```
ডানেরটি আগে গেলে বাঁয়ে যতজন বাকি, সবাই তার চেয়ে বড় অথচ আগে।
:::

## একই কোড Java-তে

::: details merge sort ও quick sort
```java
class Sorting {
    static void mergeSort(int[] a) {
        if (a.length < 2) return;
        int[] left = Arrays.copyOfRange(a, 0, a.length / 2);
        int[] right = Arrays.copyOfRange(a, a.length / 2, a.length);
        mergeSort(left);
        mergeSort(right);
        int i = 0, j = 0, k = 0;
        while (i < left.length && j < right.length)
            a[k++] = left[i] <= right[j] ? left[i++] : right[j++];
        while (i < left.length) a[k++] = left[i++];
        while (j < right.length) a[k++] = right[j++];
    }

    static void quickSort(int[] a, int low, int high) {
        if (low >= high) return;
        int pivot = a[low + (int) (Math.random() * (high - low + 1))];
        int left = low, i = low, right = high;
        while (i <= right) {
            if (a[i] < pivot) swap(a, left++, i++);
            else if (a[i] > pivot) swap(a, i, right--);
            else i++;
        }
        quickSort(a, low, left - 1);
        quickSort(a, right + 1, high);
    }

    private static void swap(int[] a, int i, int j) {
        int t = a[i];
        a[i] = a[j];
        a[j] = t;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [912. Sort an Array](https://leetcode.com/problems/sort-an-array/) (মাঝারি)
- [88. Merge Sorted Array](https://leetcode.com/problems/merge-sorted-array/) (সহজ)
- [215. Kth Largest Element in an Array](https://leetcode.com/problems/kth-largest-element-in-an-array/) (মাঝারি)
- [148. Sort List](https://leetcode.com/problems/sort-list/) (মাঝারি)
- [56. Merge Intervals](https://leetcode.com/problems/merge-intervals/) (মাঝারি)

## রিভিশন

- ৮০০ খাতার গল্পে আসল কাজটি কোথায়?
- Pivot এলোমেলো নিই কেন?
- Counting sort কখন অকেজো?
