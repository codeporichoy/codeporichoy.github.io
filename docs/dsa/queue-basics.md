# ৩০. Queue ও Deque: লাইনে দাঁড়ানো

> **এই অধ্যায় শেষে পারবেন:** FIFO queue আর দুই মুখ খোলা deque ব্যবহার করতে, আর circular queue-র ভেতরটা লিখতে।
>
> **আগে জানা দরকার:** [Stack](./stack-basics)

## গল্প দিয়ে শুরু

টিকিট কাউন্টারের লাইন। যে আগে এসেছে সে আগে পাবে, নতুনজন দাঁড়ায় শেষে। প্রিন্টারে পাঁচজন একসাথে ফাইল পাঠালেও তা-ই হয়। এবার ভাবুন লাইনের সামনেরজন চলে গেলে সবাইকে এক ধাপ করে এগোতে হয়। এক লাখ মানুষের লাইনে? সেটিই `list.pop(0)`-র সমস্যা।

## সহজ করে ভাবুন: দুই মুখের পাইপ

| | ঢোকে | বেরোয় |
| --- | --- | --- |
| Stack | উপরে | উপরে |
| Queue | পেছনে | সামনে |
| Deque | দুই দিকেই | দুই দিকেই |

**FIFO:** First In, First Out। ঢোকানোর নাম enqueue, বের করার নাম dequeue।

## কোডে দেখি

### ১. Python-এ: `deque`

```python
from collections import deque

line = deque(["রিনা", "করিম"])
line.append("মিতা")
print(line.popleft(), list(line), line[0])
line.appendleft("ভিআইপি")
print(line.pop(), list(line))
```

```text [আউটপুট]
রিনা ['করিম', 'মিতা'] করিম
মিতা ['ভিআইপি', 'করিম']
```

`deque` ("ডেক") দুই মাথায় সব কাজ O(1)। `list.pop(0)` O(n), queue-তে কখনো নেবেন না।

### ২. শুধু শেষ কয়েকটি মনে রাখা

```python
recent = deque(maxlen=3)
for page in ("home", "news", "mail", "shop"):
    recent.append(page)
print(list(recent))

row = deque([1, 2, 3, 4, 5])
row.rotate(2)
print(list(row))
```

```text [আউটপুট]
['news', 'mail', 'shop']
[4, 5, 1, 2, 3]
```

`maxlen` ভরে গেলে অন্য মাথা থেকে নিজেই ফেলে দেয়।

### ৩. ভেতরে: circular queue

নির্দিষ্ট মাপের array-তে কাউকে না সরিয়ে queue। সামনের জায়গা খালি হলে `%` দিয়ে ঘুরে আবার ব্যবহার, ঘড়ির মতো:

```python
class CircularQueue:
    def __init__(self, capacity):
        self.items = [None] * capacity
        self.front = self.size = 0

    def enqueue(self, item):
        if self.size == len(self.items):
            raise OverflowError("queue ভরা")
        self.items[(self.front + self.size) % len(self.items)] = item
        self.size += 1

    def dequeue(self):
        if self.size == 0:
            raise IndexError("queue খালি")
        item = self.items[self.front]
        self.front = (self.front + 1) % len(self.items)
        self.size -= 1
        return item

q = CircularQueue(3)
for x in "ABC":
    q.enqueue(x)
print(q.dequeue(), q.dequeue())
q.enqueue("D")
print(q.items, "সামনে:", q.items[q.front])
```

```text [আউটপুট]
A B
['D', 'B', 'C'] সামনে: C
```

D বসল A-র পুরোনো ঘরে। `size` আলাদা রাখি, নইলে "ভরা" আর "খালি" দুই অবস্থাতেই সামনে-পেছনে একই দেখায়।

### ৪. কোথায় কোনটি

| কাজ | কোনটি |
| --- | --- |
| প্রিন্টার, মেসেজের লাইন | Queue |
| কাছ থেকে দূরে ছড়ানো ([BFS](./graph-traversal)) | Queue |
| শেষ n টি ঘটনা | `deque(maxlen=n)` |
| জানালার সর্বোচ্চ | [Deque](./queue-problems) |
| জরুরিটি আগে | [Priority queue](./heap-data-structure) |
| একাধিক thread | `queue.Queue` |

ব্যাকরণের কথা: এক মুখে ঢোকানো বন্ধ হলে **input-restricted**, এক মুখে বের করা বন্ধ হলে **output-restricted** deque।

## বলুন তো, আউটপুট কী?

```python
d = deque([1, 2, 3])
d.append(4)
d.appendleft(0)
d.pop()
d.popleft()
d.rotate(-1)
print(list(d))
```

::: details উত্তর দেখুন
```text [আউটপুট]
[2, 3, 1]
```

৪ ও ০ দুটোই বেরিয়ে গেল, রইল `[1, 2, 3]`। `rotate(-1)` বাঁয়ে এক ঘর ঘোরায়।
:::

## সাধারণ ভুল

**১. `list` দিয়ে queue।** ছোটতে ঠিক, এক লাখে টের পাবেন। `deque`।

**২. `deque`-এর মাঝখানে index।** `d[50000]` O(n), মাঝে লাফ দিতে `list` ভালো।

**৩. খালি queue থেকে নেওয়া।** `while queue:` দিয়ে ঘুরুন।

## পাঁচ লাইনে সারাংশ

1. Queue মানে আগে এলে আগে যাবে।
2. `deque`: `append` ও `popleft`, দুটোই O(1)।
3. `maxlen` শুধু শেষ কয়েকটি রাখে।
4. Circular queue-তে `%` দিয়ে ঘর ঘুরে আসে।
5. জরুরি আগে চাইলে priority queue।

## নিজেকে যাচাই করুন

**১. Stack আর queue একসাথে দিতে পারে কোনটি?**

::: details উত্তর
Deque: এক মাথায় দুই কাজ করলে stack, দুই মাথায় ভাগ করলে queue।
:::

**২. Circular queue-র সুবিধা কোথায়?**

::: details উত্তর
মেমরি নির্দিষ্ট, কেউ সরে না। Audio, network-এর buffer এভাবেই চলে।
:::

## হাতে-কলমে

শেষ ৫ মিনিটে (৩০০ সেকেন্ড) কয়টি request এসেছে গোনার class লিখুন। সময় সবসময় বাড়তে থাকে।

::: details সমাধান
```python
class RecentCounter:
    def __init__(self, seconds=300):
        self.seconds, self.times = seconds, deque()

    def hit(self, now):
        self.times.append(now)
        while self.times[0] <= now - self.seconds:
            self.times.popleft()
        return len(self.times)

counter = RecentCounter()
print([counter.hit(t) for t in (1, 100, 299, 301, 302, 700)])
```

```text [আউটপুট]
[1, 2, 3, 3, 4, 1]
```
Rate limiter-এর ভিত এটিই।
:::

## একই কোড Java-তে

::: details circular queue
```java
class Queue {
    int front = -1, rear = -1, size = 5;
    int arr[] = new int[size];
    void enqueue(int x) {
        if ((rear + 1) % size == front) return;
        if (front == -1) front = 0;
        rear = (rear + 1) % size;
        arr[rear] = x;
    }
    int dequeue() {
        if (front == -1) return -1;
        int res = arr[front];
        if (front == rear) front = rear = -1;
        else front = (front + 1) % size;
        return res;
    }
}
```
:::

::: details linked list দিয়ে
```java
class QueueLL {
    Node front, rear;
    class Node {
        int data; Node next;
        Node(int d) { data = d; }
    }
    void enqueue(int x) {
        Node newNode = new Node(x);
        if (rear == null) { front = rear = newNode; return; }
        rear.next = newNode;
        rear = newNode;
    }
    int dequeue() {
        if (front == null) return -1;
        int res = front.data;
        front = front.next;
        if (front == null) rear = null;
        return res;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [933. Number of Recent Calls](https://leetcode.com/problems/number-of-recent-calls/) (সহজ)
- [622. Design Circular Queue](https://leetcode.com/problems/design-circular-queue/) (মাঝারি)
- [641. Design Circular Deque](https://leetcode.com/problems/design-circular-deque/) (মাঝারি)

## রিভিশন

- `list.pop(0)` ধীর কেন?
- Circular queue-তে `%` কী করে?
- Stack, queue ও deque-এর দরজা কয়টি?
