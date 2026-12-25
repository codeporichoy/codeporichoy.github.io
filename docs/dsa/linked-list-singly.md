# ২৫. Linked List: হাতে হাত ধরা সারি

> **এই অধ্যায় শেষে পারবেন:** node দিয়ে লিস্ট বানাতে, শুরুতে-শেষে-মাঝে বসাতে ও মুছতে, আর বলতে কখন array-র বদলে এটি নেবেন।
>
> **আগে জানা দরকার:** [Array](./arrays-intro), [Class ও Object](/python/oop-basics)

## গল্প দিয়ে শুরু

গুপ্তধনের খেলা। প্রথম চিরকুটে লেখা "পরেরটি আমগাছের নিচে", সেখানের চিরকুটে "পরেরটি পুকুরপাড়ে"। চিরকুটগুলো ছড়ানো, পাশাপাশি থাকার দরকার নেই। মাঝে নতুন চিরকুট ঢোকাতে শুধু **একটির লেখা বদলালেই** হয়। কিন্তু সপ্তম চিরকুটটি চাইলে? আগের ছয়টি পেরোতেই হবে।

## সহজ করে ভাবুন: Node আর তীর

প্রতিটি **node**-এ দুটি জিনিস: নিজের মান, আর পরেরটি কোথায় (`next`)। শুরুর node-এর নাম **head**। শেষেরটির `next` হলো `None`।

```mermaid
graph LR
    H((head)) --> A["10"] --> B["20"] --> C["30"] --> N((None))
```

Array-তে সবাই এক বেঞ্চে বসা। Linked list-এ সবাই ছড়িয়ে, শুধু পরেরজনের হাত ধরা।

## কোডে দেখি

### ১. বানানো আর হাঁটা

```python
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next

def build(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    return head

def to_text(head):
    parts = []
    while head:
        parts.append(str(head.value))
        head = head.next
    return " → ".join(parts + ["None"])

head = build([10, 20, 30])
print(to_text(head))
```

```text [আউটপুট]
10 → 20 → 30 → None
```

`while head:` হলো linked list-এর `for` লুপ: কাজ করো, পরেরটিতে যাও, `None` এলে থামো।

### ২. বসানো

```python
def insert_first(head, value):
    return Node(value, head)

def insert_after(node, value):
    node.next = Node(value, node.next)

def insert_last(head, value):
    if head is None:
        return Node(value)
    current = head
    while current.next:
        current = current.next
    current.next = Node(value)
    return head

head = insert_first(head, 5)
insert_after(head.next, 15)
head = insert_last(head, 40)
print(to_text(head))
```

```text [আউটপুট]
5 → 10 → 15 → 20 → 30 → 40 → None
```

`insert_after`-এ ক্রম জরুরি: নতুনটি **আগে** পরেরজনের হাত ধরে, **তারপর** আগেরজন নতুনটির হাত ধরে। উল্টো করলে বাকি সারিটি হারিয়ে যায়, আর ফিরে পাওয়ার উপায় নেই।

### ৩. মোছা, আর dummy node

মুছতে হলে **আগেরজনকে** লাগে। প্রথমটির আগে কেউ নেই, তাই আলাদা `if`। সুন্দর উপায়: সামনে একটি নকল (dummy) node:

```python
def remove(head, value):
    dummy = Node(None, head)
    current = dummy
    while current.next:
        if current.next.value == value:
            current.next = current.next.next
            break
        current = current.next
    return dummy.next

head = remove(head, 5)
head = remove(head, 20)
print(to_text(head), "|", to_text(remove(build([7]), 7)))
```

```text [আউটপুট]
10 → 15 → 30 → 40 → None | None
```

প্রথম, মাঝের, শেষ, একমাত্র, সবই এক নিয়মে। **Linked list প্রশ্নে head বদলাতে পারলে dummy নিন।**

### ৪. খোঁজা ও মাপ

```python
def length(head):
    count = 0
    while head:
        count, head = count + 1, head.next
    return count

def find(head, value):
    index = 0
    while head:
        if head.value == value:
            return index
        index, head = index + 1, head.next
    return -1

print(length(head), find(head, 30), find(head, 99))
```

```text [আউটপুট]
4 2 -1
```

### ৫. Array, না linked list?

| কাজ | Array | Linked list |
| --- | --- | --- |
| i নম্বরটি পড়া | **O(1)** | O(n) |
| শুরুতে বসানো | O(n) | **O(1)** |
| জানা node-এর পরে বসানো | O(n) | **O(1)** |
| শেষে বসানো | O(1) গড়ে | O(n), `tail` রাখলে O(1) |
| মেমরি | কম, পাশাপাশি | প্রতি node-এ বাড়তি তীর |

বাস্তবে বেশিরভাগ সময় `list`-ই দ্রুত। Linked list শেখার লাভ: তীর বদলানোর হাত তৈরি হয়, আর [LRU cache](./linked-list-doubly), tree, graph সবই node আর তীর।

## বলুন তো, আউটপুট কী?

```python
a = build([1, 2, 3])
b = a
b = b.next
b.value = 99
print(to_text(a), "|", to_text(b))
```

```text [আউটপুট]
1 → 99 → 3 → None | 99 → 3 → None
```

::: details উত্তর দেখুন
`b = b.next` শুধু `b`-কে সরায়, লিস্ট বদলায় না। কিন্তু `b.value = 99` আসল node বদলায়, `a` থেকেও দেখা যায়।
:::

## সাধারণ ভুল

**১. `head` ধরে হাঁটা, তারপর head হারানো।** হাঁটুন `current` দিয়ে, `head` থাকুক।

**২. `current.next.value` লেখার আগে `current.next` আছে কি না না দেখা।** `AttributeError: 'NoneType'...`, linked list-এর সবচেয়ে চেনা error।

**৩. `insert_first`-এর ফল না রাখা।** নতুন head ফেরত আসে, `head = insert_first(head, 5)` লিখুন।

## পাঁচ লাইনে সারাংশ

1. Node মানে মান আর পরেরজনের তীর।
2. শুরুতে বসানো O(1), i নম্বরটি পাওয়া O(n)।
3. আগে নতুনটির তীর, পরে পুরোনোটির।
4. Head বদলাতে পারলে dummy node।
5. কাজে সাধারণত `list`, শেখায় linked list।

## নিজেকে যাচাই করুন

**১. Binary search কি linked list-এ চলে?**

::: details উত্তর
কাজের নয়, মাঝেরটিতে যেতেই O(n)।
:::

**২. Garbage collector মোছা node-এর কী করে?**

::: details উত্তর
কেউ আর তার দিকে তীর দেয় না, তাই মেমরি ফেরত যায়। C-তে নিজে `free` করতে হতো।
:::

## হাতে-কলমে

শেষের node মুছুন, এক node বা খালি লিস্টেও যেন ঠিক চলে।

::: details সমাধান
```python
def remove_last(head):
    if head is None or head.next is None:
        return None
    current = head
    while current.next.next:
        current = current.next
    current.next = None
    return head

print(to_text(remove_last(build([1, 2, 3]))), "|", to_text(remove_last(build([1]))))
```

```text [আউটপুট]
1 → 2 → None | None
```
:::

## একই কোড Java-তে

::: details Node
```java
class Node {
    int data;
    Node next;
    Node(int data) {
        this.data = data;
        this.next = null;
    }
}
```
:::

::: details হাঁটা
```java
public void printList(Node head) {
    Node curr = head;
    while (curr != null) {
        System.out.print(curr.data + " -> ");
        curr = curr.next;
    }
    System.out.println("null");
}
```
:::

::: details বসানো
```java
public Node insertAtHead(Node head, int data) {
    Node newNode = new Node(data);
    newNode.next = head;
    return newNode;
}

public Node insertAtEnd(Node head, int data) {
    Node newNode = new Node(data);
    if (head == null) return newNode;
    Node curr = head;
    while (curr.next != null) curr = curr.next;
    curr.next = newNode;
    return head;
}
```
:::

::: details মোছা
```java
public Node deleteFromBeginning(Node head) {
    if (head == null) return null;
    return head.next;
}

public Node deleteFromEnd(Node head) {
    if (head == null || head.next == null) return null;
    Node curr = head;
    while (curr.next.next != null) curr = curr.next;
    curr.next = null;
    return head;
}
```
:::

## LeetCode-এ অনুশীলন

- [707. Design Linked List](https://leetcode.com/problems/design-linked-list/) (মাঝারি)
- [203. Remove Linked List Elements](https://leetcode.com/problems/remove-linked-list-elements/) (সহজ)
- [237. Delete Node in a Linked List](https://leetcode.com/problems/delete-node-in-a-linked-list/) (মাঝারি)

## রিভিশন

- গুপ্তধনের চিরকুটে কোন কাজ সহজ, কোনটি কঠিন?
- `insert_after`-এ ক্রম উল্টালে কী হারায়?
- Dummy node কোন ঝামেলা কমায়?
