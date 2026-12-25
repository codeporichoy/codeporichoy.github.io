# ৩৭. Heap ও Priority Queue

> **এই অধ্যায় শেষে পারবেন:** heap-এর ভেতর বুঝে নিজে লিখতে, আর Python-এর `heapq` দিয়ে "সবচেয়ে জরুরিটি আগে" কাজ করতে।
>
> **আগে জানা দরকার:** [Tree](./tree-basics), [Queue](./queue-basics)

## গল্প দিয়ে শুরু

হাসপাতালের জরুরি বিভাগ। সর্দির রোগী আগে এসেছে, পরে এলো দুর্ঘটনার রোগী। আগে কে? এখানে লাইন চলে **জরুরি অনুযায়ী**। আবার কর্মীদের পুরো তালিকা সাজিয়ে রাখারও দরকার নেই, শুধু জানা চাই এই মুহূর্তে **সবচেয়ে** জরুরি কে।

## সহজ করে ভাবুন: আধা-সাজানো পিরামিড

**Min heap:** প্রতিটি বাবা তার সন্তানদের চেয়ে ছোট বা সমান। ব্যস, এটুকুই। ভাইবোনদের মধ্যে কোনো ক্রম নেই, তাই পুরো সাজানোর চেয়ে সস্তা। চূড়ায় সবসময় সবচেয়ে ছোটটি। (**Max heap** উল্টো।)

```mermaid
graph TD
    A["1"] --> B["3"]
    A --> C["2"]
    B --> D["7"]
    B --> E["4"]
    C --> F["5"]
```

আকৃতি complete tree, তাই array-তেই রাখা যায়: `[1, 3, 2, 7, 4, 5]`, সন্তান `2i+1`, `2i+2`।

## কোডে দেখি

### ১. নিজের হাতে

```python
class MinHeap:
    def __init__(self):
        self.items = []

    def push(self, value):
        items = self.items
        items.append(value)
        i = len(items) - 1
        while i > 0 and items[i] < items[(i - 1) // 2]:      # উপরে ভাসো
            parent = (i - 1) // 2
            items[i], items[parent] = items[parent], items[i]
            i = parent

    def pop(self):
        items = self.items
        items[0], items[-1] = items[-1], items[0]
        smallest = items.pop()
        self._sink(0)
        return smallest

    def _sink(self, i):                                       # নিচে ডোবো
        items = self.items
        while True:
            child = 2 * i + 1
            if child >= len(items):
                return
            if child + 1 < len(items) and items[child + 1] < items[child]:
                child += 1
            if items[i] <= items[child]:
                return
            items[i], items[child] = items[child], items[i]
            i = child

heap = MinHeap()
for value in (5, 3, 8, 1, 9, 2):
    heap.push(value)
print(heap.items)
print([heap.pop() for _ in range(6)])
```

```text [আউটপুট]
[1, 3, 2, 5, 9, 8]
[1, 2, 3, 5, 8, 9]
```

- **push:** শেষে রাখো, বাবার চেয়ে ছোট হলে উপরে ভাসাও।
- **pop:** চূড়া আর শেষেরটি অদলবদল, শেষেরটি নাও, নতুন চূড়াকে নিচে ডোবাও। ডোবার সময় **ছোট সন্তানের** সাথে বদল, নইলে নিয়ম ভাঙে।

দুটোই পিরামিডের উচ্চতা পর্যন্ত: O(log n)।

### ২. একবারে বানানো O(n)-এ

n বার push করলে O(n log n)। তার বদলে নিচ থেকে শুরু করে প্রত্যেককে ডোবান:

```python
def heapify(items):
    heap = MinHeap()
    heap.items = items[:]
    for i in range(len(items) // 2 - 1, -1, -1):
        heap._sink(i)
    return heap

print(heapify([9, 8, 7, 6, 5, 4]).items)
```

```text [আউটপুট]
[4, 5, 7, 6, 8, 9]
```

O(n) কেন? অর্ধেক node leaf, তাদের কাজ শূন্য। সিকি ভাগ এক ধাপ নামে, আট ভাগের এক ভাগ দুই ধাপ... যোগফল n-এর বেশি হয় না।

### ৩. কাজে: `heapq`

```python
import heapq

queue = []
heapq.heappush(queue, (3, "সর্দি"))
heapq.heappush(queue, (1, "দুর্ঘটনা"))
heapq.heappush(queue, (2, "হাড় ভাঙা"))
print(queue[0][1])
while queue:
    print(heapq.heappop(queue), end=" ")
print()

numbers = [5, 1, 9, 3]
heapq.heapify(numbers)
print(numbers[0], heapq.nlargest(2, numbers), heapq.nsmallest(2, numbers))
```

```text [আউটপুট]
দুর্ঘটনা
(1, 'দুর্ঘটনা') (2, 'হাড় ভাঙা') (3, 'সর্দি') 
1 [9, 5] [1, 3]
```

**Max heap** চাইলে ঋণাত্মক করে রাখুন: `heappush(h, -x)`, নিয়ে আবার `-`।

### ৪. সমান জরুরি হলে?

```python
from itertools import count

class Task:
    def __init__(self, name):
        self.name = name

order, tasks = count(), []
for level, name in ((1, "ক"), (1, "খ"), (0, "গ")):
    heapq.heappush(tasks, (level, next(order), Task(name)))
print([heapq.heappop(tasks)[2].name for _ in range(3)])
```

```text [আউটপুট]
['গ', 'ক', 'খ']
```

মাঝের গণনাটি দুই কাজ করে: আগে এলে আগে, আর `Task`-এ কখনো `<` তুলনা করতে হয় না (নইলে `TypeError`)।

### ৫. দামের তালিকা

| কাজ | Heap | সাজানো লিস্ট | সাধারণ লিস্ট |
| --- | --- | --- | --- |
| সবচেয়ে ছোটটি দেখা | O(1) | O(1) | O(n) |
| বসানো | O(log n) | O(n) | O(1) |
| সবচেয়ে ছোটটি নেওয়া | O(log n) | O(1), শেষ দিকে রাখলে | O(n) |
| যেকোনোটি খোঁজা | O(n) | O(log n) | O(n) |

**Priority queue** হলো চাহিদা ("জরুরিটি আগে"), **heap** হলো তা মেটানোর সবচেয়ে চেনা উপায়।

## বলুন তো, আউটপুট কী?

```python
h = [4, 1, 7]
heapq.heapify(h)
heapq.heappush(h, 0)
print(h[0], sorted(h) == h, len(h))
```

::: details উত্তর দেখুন
```text [আউটপুট]
0 False 4
```

চূড়ায় ০। কিন্তু ভেতরের লিস্ট সাধারণত পুরো সাজানো নয় (এখানেও নয়)। সাজানো চাইলে একে একে `heappop`।
:::

## সাধারণ ভুল

**১. Heap-কে সাজানো লিস্ট ভাবা।** শুধু `h[0]` নিশ্চিত। `h[1]` দ্বিতীয় ছোট নাও হতে পারে।

**২. `h.append()` বা `h.pop()`।** Heap-এর নিয়ম ভাঙে। শুধু `heappush` ও `heappop`।

**৩. খালি heap থেকে নেওয়া।** আগে `if h`।

## পাঁচ লাইনে সারাংশ

1. Heap-এ বাবা সন্তানের চেয়ে ছোট (min) বা বড় (max)।
2. Array-তে থাকে, তীর লাগে না।
3. Push উপরে ভাসে, pop নিচে ডোবে, দুটোই O(log n)।
4. একবারে বানালে O(n)।
5. Python-এ `heapq`, আর সেটি min heap।

## নিজেকে যাচাই করুন

**১. ১০ লাখ সংখ্যার সবচেয়ে ছোট ১০টি?**

::: details উত্তর
`heapq.nsmallest(10, numbers)`, পুরো সাজানো লাগে না।
:::

**২. Heap-এর দ্বিতীয় ছোটটি কোথায়?**

::: details উত্তর
Root-এর দুই সন্তানের একটি, মানে `h[1]` বা `h[2]`।
:::

## হাতে-কলমে

দড়ি জোড়া দিতে দৈর্ঘ্যের যোগফলের সমান খরচ। `[4, 3, 2, 6]` সবগুলো একটিতে জুড়তে সর্বনিম্ন খরচ?

::: details সমাধান
```python
def connect(ropes):
    heap, cost = ropes[:], 0
    heapq.heapify(heap)
    while len(heap) > 1:
        joined = heapq.heappop(heap) + heapq.heappop(heap)
        cost += joined
        heapq.heappush(heap, joined)
    return cost

print(connect([4, 3, 2, 6]))
```

```text [আউটপুট]
29
```
সবসময় সবচেয়ে ছোট দুটি জুড়ুন, কারণ আগে জোড়া দড়ি বারবার গোনা হয়। Huffman coding-ও এই বুদ্ধি।
:::

## একই কোড Java-তে

::: details max heap
```java
import java.util.ArrayList;

class MaxHeap {
    private ArrayList<Integer> heap;

    public MaxHeap() {
        heap = new ArrayList<>();
    }

    private int parent(int i) { return (i - 1) / 2; }
    private int leftChild(int i) { return 2 * i + 1; }
    private int rightChild(int i) { return 2 * i + 2; }

    // Insert a new key
    public void insert(int key) {
        heap.add(key);
        heapifyUp(heap.size() - 1);
    }

    // Fix heap property upwards
    private void heapifyUp(int i) {
        while (i > 0 && heap.get(parent(i)) < heap.get(i)) {
            swap(i, parent(i));
            i = parent(i);
        }
    }

    // Extract maximum element
    public int extractMax() {
        if (heap.size() == 0) throw new IllegalStateException("Heap is empty");
        if (heap.size() == 1) return heap.remove(0);

        int root = heap.get(0);
        heap.set(0, heap.remove(heap.size() - 1)); // Move last leaf to root
        heapifyDown(0);
        return root;
    }

    // Fix heap property downwards
    private void heapifyDown(int i) {
        int largest = i;
        int l = leftChild(i);
        int r = rightChild(i);
        int n = heap.size();

        if (l < n && heap.get(l) > heap.get(largest))
            largest = l;

        if (r < n && heap.get(r) > heap.get(largest))
            largest = r;

        if (largest != i) {
            swap(i, largest);
            heapifyDown(largest);
        }
    }

    private void swap(int i, int j) {
        int temp = heap.get(i);
        heap.set(i, heap.get(j));
        heap.set(j, temp);
    }

    public void printHeap() {
        System.out.println(heap);
    }

    public static void main(String[] args) {
        MaxHeap h = new MaxHeap();
        int[] keys = {3, 10, 12, 8, 2, 14};

        System.out.println("Inserting elements...");
        for (int key : keys) {
            h.insert(key);
        }

        System.out.print("Current Heap: ");
        h.printHeap(); // Output: [14, 8, 12, 3, 2, 10]

        System.out.println("Extracted Max: " + h.extractMax());
        System.out.print("Heap after extraction: ");
        h.printHeap();
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [1046. Last Stone Weight](https://leetcode.com/problems/last-stone-weight/) (সহজ)
- [703. Kth Largest Element in a Stream](https://leetcode.com/problems/kth-largest-element-in-a-stream/) (সহজ)
- [621. Task Scheduler](https://leetcode.com/problems/task-scheduler/) (মাঝারি)

## রিভিশন

- জরুরি বিভাগের লাইন সাধারণ queue থেকে আলাদা কীসে?
- Pop-এর তিন ধাপ বলুন।
- Heap বানানো O(n) কেন?
