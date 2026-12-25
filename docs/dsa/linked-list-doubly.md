# ২৭. Doubly ও Circular, আর LRU Cache

> **এই অধ্যায় শেষে পারবেন:** দুই দিকের তীর দিয়ে O(1)-এ মাঝের node মুছতে, গোল লিস্ট ঘোরাতে, আর বিখ্যাত LRU cache বানাতে।
>
> **আগে জানা দরকার:** [Linked List-এর বিখ্যাত প্রশ্ন](./linked-list-problems), [Hash Table](./hashing-intro)

## গল্প দিয়ে শুরু

ব্রাউজারে "Back" আর "Forward" দুই বোতাম। এক দিকের তীর থাকলে শুধু সামনে যাওয়া যেত। আর গানের playlist-এ শেষ গানের পর আবার প্রথমটি বাজে, মানে শেষেরজন প্রথমজনের হাত ধরে আছে।

## সহজ করে ভাবুন: তিন রকম শিকল

| ধরন | তীর | উদাহরণ |
| --- | --- | --- |
| Singly | শুধু `next` | গুপ্তধনের চিরকুট |
| Doubly | `next` ও `prev` | ব্রাউজারের Back/Forward |
| Circular | শেষেরটি থেকে প্রথমে | playlist-এর repeat, পালাবদল |

Doubly-র আসল শক্তি: একটি node হাতে থাকলেই তাকে **O(1)-এ মোছা যায়**, কারণ আগেরজনকে সে নিজেই চেনে।

## কোডে দেখি

### ১. Doubly linked list

দুই মাথায় দুটি নকল node (**sentinel**) রাখলে কোথাও `None` পরীক্ষা লাগে না:

```python
class Node:
    def __init__(self, key=None, value=None):
        self.key, self.value = key, value
        self.prev = self.next = None

class DoublyList:
    def __init__(self):
        self.head, self.tail = Node(), Node()
        self.head.next, self.tail.prev = self.tail, self.head

    def add_first(self, node):
        after = self.head.next
        node.prev, node.next = self.head, after
        self.head.next = after.prev = node

    def remove(self, node):
        node.prev.next, node.next.prev = node.next, node.prev

    def forward(self):
        node = self.head.next
        while node is not self.tail:
            yield node.key
            node = node.next

    def backward(self):
        node = self.tail.prev
        while node is not self.head:
            yield node.key
            node = node.prev

pages = DoublyList()
nodes = {name: Node(name) for name in ("home", "news", "mail")}
for node in nodes.values():
    pages.add_first(node)
pages.remove(nodes["news"])
print(list(pages.forward()), list(pages.backward()))
```

```text [আউটপুট]
['mail', 'home'] ['home', 'mail']
```

### ২. LRU cache: ইন্টারভিউয়ের তারকা

টেবিলে মাত্র ২টি বইয়ের জায়গা। নতুন বই এলে সরাবেন সেটি, যেটি **সবচেয়ে বেশি দিন ছোঁয়া হয়নি** (Least Recently Used)। `get` আর `put` দুটোই O(1) চাই।

- দ্রুত **খোঁজা** চাই → dict
- দ্রুত **সামনে আনা ও শেষেরটি ফেলা** চাই → doubly linked list

দুটো একসাথে:

```python
class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.nodes = {}
        self.order = DoublyList()          # সামনে = সবচেয়ে নতুন

    def get(self, key):
        if key not in self.nodes:
            return None
        node = self.nodes[key]
        self.order.remove(node)
        self.order.add_first(node)
        return node.value

    def put(self, key, value):
        if key in self.nodes:
            self.order.remove(self.nodes[key])
        elif len(self.nodes) == self.capacity:
            oldest = self.order.tail.prev
            self.order.remove(oldest)
            del self.nodes[oldest.key]
        self.nodes[key] = Node(key, value)
        self.order.add_first(self.nodes[key])

cache = LRUCache(2)
cache.put("ক", 1); cache.put("খ", 2)
cache.get("ক")
cache.put("গ", 3)
print(cache.get("খ"), cache.get("ক"), list(cache.order.forward()))
```

```text [আউটপুট]
None 1 ['ক', 'গ']
```

"খ" বাদ গেল, কারণ "ক"-কে একটু আগেই ছোঁয়া হয়েছিল। Node-এ `key` রাখি কেন? ফেলে দেওয়ার সময় dict থেকেও মুছতে হয়।

কাজে লাগলে Python-এ তৈরি আছে: `collections.OrderedDict`, আর ফাংশনের জন্য `@functools.lru_cache`।

### ৩. গোল লিস্ট, আর Josephus

n জন গোল হয়ে বসে, প্রতি k-তম জন বাদ। শেষে কে থাকে?

```python
class Seat:
    def __init__(self, number):
        self.number = number
        self.next = self

def last_seat(n, k):
    last = Seat(1)
    first = last
    for number in range(2, n + 1):
        seat = Seat(number)
        seat.next, last.next = first, seat
        last = seat
    while last.next is not last:
        for _ in range(k - 1):
            last = last.next
        last.next = last.next.next        # k-তম জন বাদ
    return last.number

print(last_seat(7, 3), last_seat(1, 5))
```

```text [আউটপুট]
4 1
```

O(n × k)। শুধু উত্তর চাইলে একটি সুন্দর সূত্র আছে, O(n) সময়ে, O(1) জায়গায়:

```python
def josephus(n, k):
    winner = 0
    for people in range(2, n + 1):
        winner = (winner + k) % people
    return winner + 1

print(josephus(7, 3), all(josephus(n, 3) == last_seat(n, 3) for n in range(1, 40)))
```

```text [আউটপুট]
4 True
```

একজন বাদ গেলে বাকি n−1 জনের একই খেলা, শুধু k ঘর সরে শুরু।

### ৪. দাম

Doubly-তে প্রতি node-এ একটি বাড়তি তীর, আর প্রতি বদলে দুই দিকের তীর ঠিক রাখতে হয়। বিনিময়ে পেছনে হাঁটা ও O(1)-এ মোছা।

## বলুন তো, গোল লিস্টে এই লুপটি কেমন চলবে?

```python [চালাবেন না]
node = first
while node:
    print(node.number)
    node = node.next
```

::: details উত্তর দেখুন
চিরকাল। গোল লিস্টে `None` কখনো আসে না। শর্ত হবে "আবার শুরুতে ফিরেছি কি না"।
:::

## সাধারণ ভুল

**১. দুটির একটি তীর বদলানো।** সামনে হাঁটলে ঠিক, পেছনে হাঁটলে ভুল। পরীক্ষায় **দুই দিকেই** হাঁটুন।

**২. LRU-তে `get`-এ সামনে না আনা।** তাহলে এটি আর "সবচেয়ে কম ছোঁয়া" নয়, শুধু "সবচেয়ে পুরোনো"।

**৩. LRU-তে লিস্ট আর `list.remove`।** ঠিক চলে, কিন্তু O(n)।

## পাঁচ লাইনে সারাংশ

1. Doubly-তে node হাতে থাকলেই O(1)-এ মোছা।
2. Sentinel দুই মাথায় রাখলে `if` কমে।
3. Circular-এ `None` নেই, থামার শর্ত আলাদা।
4. LRU = dict + doubly linked list।
5. তৈরি জিনিস: `OrderedDict`, `lru_cache`, `deque`।

## নিজেকে যাচাই করুন

**১. Singly list-এ node হাতে থাকলেও O(1)-এ মোছা যায় না কেন?**

::: details উত্তর
আগেরজনের তীর বদলাতে হয়, আর তাকে পেতে শুরু থেকে হাঁটতে হয়।
:::

**২. Operating system কোথায় গোল লিস্ট নেয়?**

::: details উত্তর
Round-robin-এ: প্রতিটি প্রোগ্রাম একটু করে সময় পায়, শেষে আবার প্রথমটি।
:::

## হাতে-কলমে

`OrderedDict` দিয়ে LRU cache আবার লিখুন, ১০ লাইনে।

::: details সমাধান
```python
from collections import OrderedDict

class ShortLRU:
    def __init__(self, capacity):
        self.capacity, self.data = capacity, OrderedDict()

    def get(self, key):
        if key in self.data:
            self.data.move_to_end(key)
        return self.data.get(key)

    def put(self, key, value):
        self.data[key] = value
        self.data.move_to_end(key)
        if len(self.data) > self.capacity:
            self.data.popitem(last=False)

cache = ShortLRU(2)
cache.put("ক", 1); cache.put("খ", 2); cache.get("ক"); cache.put("গ", 3)
print(list(cache.data))
```

```text [আউটপুট]
['ক', 'গ']
```
এখানে শেষ দিকটি সবচেয়ে নতুন।
:::

## একই কোড Java-তে

::: details দুই তীরের Node
```java
class Node {
    int data;
    Node prev, next;
    Node(int data) {
        this.data = data;
        this.prev = this.next = null;
    }
}
```
:::

::: details দুই দিকে হাঁটা
```java
public void printForward(Node head) {
    Node curr = head;
    while (curr != null) {
        System.out.print(curr.data + " <-> ");
        curr = curr.next;
    }
    System.out.println("null");
}

public void printBackward(Node tail) {
    Node curr = tail;
    while (curr != null) {
        System.out.print(curr.data + " <-> ");
        curr = curr.prev;
    }
    System.out.println("null");
}
```
:::

::: details বসানো
```java
public Node insertAtHead(Node head, int data) {
    Node newNode = new Node(data);
    if (head != null) {
        newNode.next = head;
        head.prev = newNode;
    }
    return newNode;
}

public Node insertAtEnd(Node head, int data) {
    Node newNode = new Node(data);
    if (head == null) return newNode;
    Node curr = head;
    while (curr.next != null) curr = curr.next;
    curr.next = newNode;
    newNode.prev = curr;
    return head;
}
```
:::

::: details মোছা
```java
public Node deleteNode(Node head, Node del) {
    if (head == null || del == null) return head;
    if (head == del) head = del.next;
    if (del.next != null) del.next.prev = del.prev;
    if (del.prev != null) del.prev.next = del.next;
    return head;
}
```
:::

::: details গোল লিস্টে হাঁটা
```java
public void printList(Node head) {
    if (head == null) return;
    Node curr = head;
    do {
        System.out.print(curr.data + " ");
        curr = curr.next;
    } while (curr != head);
}
```
:::

::: details গোল লিস্টে বসানো
```java
public Node insertAtEnd(Node head, int data) {
    Node newNode = new Node(data);
    if (head == null) {
        newNode.next = newNode;
        return newNode;
    }
    Node curr = head;
    while (curr.next != head) curr = curr.next;
    curr.next = newNode;
    newNode.next = head;
    return head;
}
```
:::

## LeetCode-এ অনুশীলন

- [146. LRU Cache](https://leetcode.com/problems/lru-cache/) (মাঝারি)
- [1823. Find the Winner of the Circular Game](https://leetcode.com/problems/find-the-winner-of-the-circular-game/) (মাঝারি)
- [1472. Design Browser History](https://leetcode.com/problems/design-browser-history/) (মাঝারি)
- [138. Copy List with Random Pointer](https://leetcode.com/problems/copy-list-with-random-pointer/) (মাঝারি)

## রিভিশন

- Playlist কোন ধরনের লিস্ট?
- LRU-তে dict কী করে, list কী করে?
- Sentinel কেন আরাম দেয়?
