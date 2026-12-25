# ৩৮. Heap-এর কৌশল: সেরা k, চলন্ত মাঝখান

> **এই অধ্যায় শেষে পারবেন:** "সেরা k", "k টি সাজানো লিস্ট মেলাও" আর "চলতে চলতে মাঝেরটি বলো" প্রশ্ন heap দিয়ে করতে।
>
> **আগে জানা দরকার:** [Heap](./heap-data-structure)

## গল্প দিয়ে শুরু

গানের অ্যাপ ১০ কোটি গানের মধ্যে সবচেয়ে বেশি শোনা ১০টি দেখায়। সব সাজানো অপচয়। বদলে ১০টি চেয়ারের একটি মঞ্চ রাখুন, আর দরজায় দাঁড়াক মঞ্চের **সবচেয়ে দুর্বলজন**। নতুন কেউ এলে শুধু তার সাথে তুলনা। হারলে বিদায়, জিতলে সে বসে, দুর্বলজন নামে।

## সহজ করে ভাবুন: উল্টো heap-এর ধাঁধা

সবচেয়ে **বড়** k টি চাই → নিন **min** heap (দরজায় সবচেয়ে ছোট)। সবচেয়ে **ছোট** k টি চাই → **max** heap। শুনতে উল্টো, কিন্তু দরজার পাহারাদারের কথা ভাবলে সোজা।

## কোডে দেখি

### ১. সেরা k

```python
import heapq

def top_k(items, k):
    stage = []
    for item in items:
        if len(stage) < k:
            heapq.heappush(stage, item)
        elif item > stage[0]:
            heapq.heapreplace(stage, item)
    return sorted(stage, reverse=True)

print(top_k([3, 2, 1, 5, 6, 4], 2), top_k([3, 2, 1, 5, 6, 4], 2)[-1])
```

```text [আউটপুট]
[6, 5] 5
```

সময় O(n log k), জায়গা O(k)। ডেটা মেমরিতে না ধরলেও চলে। (`heapq.nlargest` একই বুদ্ধি।)

### ২. সবচেয়ে বেশি বার

```python
from collections import Counter

def top_words(words, k):
    counts = Counter(words)
    return heapq.nsmallest(k, counts, key=lambda word: (-counts[word], word))

print(top_words("চা কফি চা জুস কফি চা পানি".split(), 2))
```

```text [আউটপুট]
['চা', 'কফি']
```

### ৩. k টি সাজানো লিস্ট মেলানো

প্রতি লিস্টের সামনেরজন heap-এ। সবচেয়ে ছোটটি নাও, তার লিস্ট থেকে পরেরজন আনো:

```python
def merge_all(lists):
    heap = [(items[0], which, 0) for which, items in enumerate(lists) if items]
    heapq.heapify(heap)
    result = []
    while heap:
        value, which, i = heapq.heappop(heap)
        result.append(value)
        if i + 1 < len(lists[which]):
            heapq.heappush(heap, (lists[which][i + 1], which, i + 1))
    return result

print(merge_all([[1, 4, 7], [2, 5], [], [0, 9]]), list(heapq.merge([1, 4], [2, 3])))
```

```text [আউটপুট]
[0, 1, 2, 4, 5, 7, 9] [1, 2, 3, 4]
```

মোট n টি উপাদানে O(n log k)। বড় বড় সাজানো log ফাইল মেলানো হয় এভাবেই।

### ৪. চলতে চলতে মাঝেরটি (median)

দুই দল রাখুন: **ছোট অর্ধেক** max heap-এ, **বড় অর্ধেক** min heap-এ। মাঝেরটি থাকে দুই চূড়ার কাছে।

```python
class MedianFinder:
    def __init__(self):
        self.small, self.large = [], []        # small-এ ঋণাত্মক, মানে max heap

    def add(self, value):
        heapq.heappush(self.small, -value)
        heapq.heappush(self.large, -heapq.heappop(self.small))
        if len(self.large) > len(self.small):
            heapq.heappush(self.small, -heapq.heappop(self.large))

    def median(self):
        if len(self.small) > len(self.large):
            return -self.small[0]
        return (self.large[0] - self.small[0]) / 2

finder = MedianFinder()
for value in (5, 2, 9, 1):
    finder.add(value)
    print(value, "→", finder.median())
```

```text [আউটপুট]
5 → 5
2 → 3.5
9 → 5
1 → 3.5
```

প্রতিটি নতুন মান `small` ঘুরে `large`-এ যায়, তাই `small`-এর সবাই `large`-এর সবার চেয়ে ছোট বা সমান থাকে। বসানো O(log n), উত্তর O(1)।

### ৫. Heap sort

```python
def heap_sort(items):
    n = len(items)

    def sink(i, size):
        while (child := 2 * i + 1) < size:
            if child + 1 < size and items[child + 1] > items[child]:
                child += 1
            if items[i] >= items[child]:
                return
            items[i], items[child] = items[child], items[i]
            i = child

    for i in range(n // 2 - 1, -1, -1):
        sink(i, n)
    for end in range(n - 1, 0, -1):
        items[0], items[end] = items[end], items[0]
        sink(0, end)
    return items

print(heap_sort([4, 10, 3, 5, 1]))
```

```text [আউটপুট]
[1, 3, 4, 5, 10]
```

Max heap বানিয়ে চূড়াকে বারবার শেষে পাঠানো। O(n log n) নিশ্চিত, জায়গা O(1), তবে stable নয়।

### ৬. কোনটি কখন

| প্রশ্ন | হাতিয়ার |
| --- | --- |
| একবার, k-তম | [Quickselect](./merge-quick-sort), গড়ে O(n) |
| চলন্ত ডেটায় সেরা k | k মাপের heap |
| সব সাজানো চাই | `sorted` |
| চলন্ত median | দুই heap |

## বলুন তো, `top_k`-তে max heap নিলে?



::: details উত্তর দেখুন
চূড়ায় থাকত সবচেয়ে **শক্তিশালী**জন, কিন্তু বের করতে হয় দুর্বলজনকে, যাকে খুঁজতে O(k) লাগত। তখন সব n টি রেখে k বার pop করতে হতো, O(n) জায়গায়।
:::

## সাধারণ ভুল

**১. `heappush` করে তারপর `heappop`, অপ্রয়োজনে।** `heapreplace` ও `heappushpop` এক ধাপে করে, দ্রুত।

**২. Heap-এ মাঝখান থেকে মোছা।** সহজ উপায় নেই। **Lazy deletion**: বাতিল বলে লিখে রাখুন, চূড়ায় এলে ফেলে দিন।

**৩. `/ 2`-এর চিহ্ন ভুল।** `small`-এ ঋণাত্মক রাখা, তাই `large[0] - small[0]`-ই আসল যোগফল।

## পাঁচ লাইনে সারাংশ

1. বড় k টির জন্য min heap, দরজায় দুর্বলজন।
2. O(n log k) সময়, O(k) জায়গা।
3. k টি লিস্ট মেলাতে প্রতি লিস্টের একজন heap-এ।
4. চলন্ত median-এ দুই heap, মাপ প্রায় সমান।
5. মাঝখান থেকে মুছতে lazy deletion।

## নিজেকে যাচাই করুন

**১. ১০ কোটি গান, k = ১০। Heap-এ কয়টি?**

::: details উত্তর
মাত্র ১০টি।
:::

**২. Heap sort কম শোনা যায় কেন?**

::: details উত্তর
একই O(n log n) হলেও মেমরিতে লাফায় বেশি, তাই quick sort বা Timsort সাধারণত দ্রুত।
:::

## হাতে-কলমে

শূন্য বিন্দুর সবচেয়ে কাছের k টি বিন্দু বের করুন: `[(1, 3), (-2, 2), (5, 8), (0, 1)]`, k = ২।

::: details সমাধান
```python
def closest(points, k):
    return heapq.nsmallest(k, points, key=lambda p: p[0] ** 2 + p[1] ** 2)

print(closest([(1, 3), (-2, 2), (5, 8), (0, 1)], 2))
```

```text [আউটপুট]
[(0, 1), (-2, 2)]
```
বর্গমূল নেওয়ার দরকার নেই, ক্রম একই থাকে।
:::

## একই কোড Java-তে

::: details চলন্ত median
```java
import java.util.*;

class MedianFinder {
    private PriorityQueue<Integer> small = new PriorityQueue<>(Collections.reverseOrder()); // Max-heap
    private PriorityQueue<Integer> large = new PriorityQueue<>(); // Min-heap

    public void addNum(int num) {
        small.add(num);
        large.add(small.poll());
        if (small.size() < large.size()) {
            small.add(large.poll());
        }
    }

    public double findMedian() {
        if (small.size() > large.size()) return small.peek();
        return (small.peek() + large.peek()) / 2.0;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [215. Kth Largest Element in an Array](https://leetcode.com/problems/kth-largest-element-in-an-array/) (মাঝারি)
- [347. Top K Frequent Elements](https://leetcode.com/problems/top-k-frequent-elements/) (মাঝারি)
- [23. Merge k Sorted Lists](https://leetcode.com/problems/merge-k-sorted-lists/) (কঠিন)
- [295. Find Median from Data Stream](https://leetcode.com/problems/find-median-from-data-stream/) (কঠিন)
- [973. K Closest Points to Origin](https://leetcode.com/problems/k-closest-points-to-origin/) (মাঝারি)

## রিভিশন

- মঞ্চের দরজায় কে দাঁড়ায়, কেন?
- Median-এ দুই heap-এর কোনটি কোন ধরনের?
- Lazy deletion কী?
