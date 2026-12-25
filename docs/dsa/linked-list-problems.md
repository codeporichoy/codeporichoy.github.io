# ২৬. Linked List-এর বিখ্যাত প্রশ্ন

> **এই অধ্যায় শেষে পারবেন:** উল্টানো, চক্র ধরা, মাঝেরটি বের করা ও মেলানো, মাত্র দু-তিনটি তীর দিয়ে করতে।
>
> **আগে জানা দরকার:** [Linked List](./linked-list-singly), [Two Pointer](./two-pointer)

## গল্প দিয়ে শুরু

গোল মাঠে খরগোশ আর কচ্ছপ দৌড়াচ্ছে। খরগোশ প্রতি ধাপে দুই ঘর, কচ্ছপ এক ঘর। মাঠ গোল হলে খরগোশ একসময় কচ্ছপকে **পেছন থেকে ধরে ফেলবেই**। সোজা রাস্তা হলে খরগোশ শেষ মাথায় পৌঁছে যাবে। কোনো দাগ না কেটেই জানা গেল রাস্তাটি গোল কি না।

## সহজ করে ভাবুন: তিনটি হাতিয়ার

- **ধীর ও দ্রুত:** চক্র, মাঝখান, শেষ থেকে n-তম
- **Dummy:** মেলানো, মোছা
- **তিন তীর** (`previous`, `current`, `next`): উল্টানো

## কোডে দেখি

### ১. উল্টানো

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

def values(head):
    result = []
    while head:
        result.append(head.value)
        head = head.next
    return result

def reverse(head):
    previous = None
    while head:
        following = head.next      # পরেরজনকে মনে রাখো
        head.next = previous       # তীর উল্টাও
        previous, head = head, following
    return previous

print(values(reverse(build([1, 2, 3, 4]))))
```

```text [আউটপুট]
[4, 3, 2, 1]
```

```text
None ← 1    2 → 3 → 4
       ↑    ↑
previous    head
```

`following` আগে না রাখলে তীর উল্টানোর পর বাকিটা হারিয়ে যায়।

### ২. চক্র আছে? কোথায় শুরু?

```python
def cycle_start(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
        if slow is fast:
            slow = head
            while slow is not fast:
                slow, fast = slow.next, fast.next
            return slow
    return None

loop = build([1, 2, 3, 4, 5])
last = loop.next.next.next.next
last.next = loop.next.next            # ৫ → ৩
print(cycle_start(loop).value, cycle_start(build([1, 2])))
```

```text [আউটপুট]
3 None
```

দ্বিতীয় অংশ জাদুর মতো: দেখা হওয়ার পর একজনকে শুরুতে এনে দুজনকেই এক ঘর করে হাঁটালে তারা **চক্রের মুখেই** মেলে। কারণ দেখা হওয়ার সময় খরগোশ কচ্ছপের দ্বিগুণ হেঁটেছে, আর সেই বাড়তিটুকু পুরো কয়েক পাক। ফলে মুখ থেকে শুরু পর্যন্ত আর মুখ থেকে দেখার জায়গা পর্যন্ত বাকি পথ মিলে যায় (কয়েক পাকের হিসাবে)। নাম **Floyd's algorithm**, O(1) জায়গা।

### ৩. মাঝখান, আর শেষ থেকে n-তম

```python
def middle(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
    return slow

def remove_from_end(head, n):
    dummy = Node(None, head)
    ahead = behind = dummy
    for _ in range(n):
        ahead = ahead.next
    while ahead.next:
        ahead, behind = ahead.next, behind.next
    behind.next = behind.next.next
    return dummy.next

print(middle(build([1, 2, 3, 4, 5])).value, middle(build([1, 2, 3, 4])).value)
print(values(remove_from_end(build([1, 2, 3, 4, 5]), 2)), values(remove_from_end(build([1]), 1)))
```

```text [আউটপুট]
3 3
[1, 2, 3, 5] []
```

দুজনের মাঝে n ঘর ফাঁক রেখে হাঁটলে সামনেরজন শেষে পৌঁছালে পেছনেরজন ঠিক জায়গায়।

### ৪. দুটি সাজানো লিস্ট মেলানো

```python
def merge(a, b):
    dummy = tail = Node(None)
    while a and b:
        if a.value <= b.value:
            tail.next, a = a, a.next
        else:
            tail.next, b = b, b.next
        tail = tail.next
    tail.next = a or b
    return dummy.next

print(values(merge(build([1, 4, 6]), build([2, 4, 9, 10]))))
```

```text [আউটপুট]
[1, 2, 4, 4, 6, 9, 10]
```

[Merge sort](./merge-quick-sort)-এর মেলানোই, তবে নতুন কোনো node না বানিয়ে শুধু তীর বদলে।

### ৫. Palindrome, আর duplicate

```python
def is_palindrome(head):
    second = reverse(middle(head))
    while second:
        if head.value != second.value:
            return False
        head, second = head.next, second.next
    return True

def unique_sorted(head):
    current = head
    while current and current.next:
        if current.value == current.next.value:
            current.next = current.next.next
        else:
            current = current.next
    return head

print(is_palindrome(build([1, 2, 3, 2, 1])), is_palindrome(build([1, 2])))
print(values(unique_sorted(build([1, 1, 1, 2, 3, 3]))))
```

```text [আউটপুট]
True False
[1, 2, 3]
```

ছোট ছোট হাতিয়ার জুড়ে বড় কাজ: মাঝখান + উল্টানো + তুলনা। (এতে আসল লিস্টের দ্বিতীয় অর্ধেক উল্টে যায়; ফেরাতে চাইলে আবার উল্টান।)

### ৬. দুই লিস্ট কোথায় মিশেছে

```python
def intersection(a, b):
    x, y = a, b
    while x is not y:
        x = x.next if x else b
        y = y.next if y else a
    return x

shared = build([8, 9])
one, two = Node(1, Node(2, shared)), Node(5, shared)
print(intersection(one, two).value, intersection(build([1]), build([2])))
```

```text [আউটপুট]
8 None
```

দুজনেই নিজের পথ শেষে অন্যের পথ ধরে, তাই দুজনের মোট হাঁটা সমান (a + b)।

## বলুন তো, `values(head)` কী দেবে?

```python
head = build([1, 2, 3])
new_head = reverse(head)
print(values(head), values(new_head))
```

::: details উত্তর দেখুন
```text [আউটপুট]
[1] [3, 2, 1]
```

`head` এখনো ১-এর node, কিন্তু ১ এখন **শেষ** node। উল্টানোর পর সবসময় ফেরত আসা head ব্যবহার করুন।
:::

## সাধারণ ভুল

**১. `while fast.next` লেখা।** `fast` নিজেই `None` হতে পারে। শর্ত `fast and fast.next`।

**২. `==` দিয়ে node মেলানো।** একই **node** কি না দেখতে `is`। মান এক হলেও node আলাদা হতে পারে।

**৩. চক্রওয়ালা লিস্ট ছাপানো।** কখনো শেষ হবে না। আগে চক্র আছে কি না দেখুন।

## পাঁচ লাইনে সারাংশ

1. উল্টাতে তিন তীর: আগের, এখনকার, পরের।
2. চক্র ধরতে কচ্ছপ ও খরগোশ।
3. খরগোশ শেষে পৌঁছালে কচ্ছপ মাঝে।
4. শেষ থেকে n-তম: n ঘর ফাঁক রেখে হাঁটা।
5. মেলাতে dummy আর `tail.next = a or b`।

## নিজেকে যাচাই করুন

**১. চক্র ধরতে set রাখলেও হয়, Floyd কেন?**

::: details উত্তর
Set-এ O(n) জায়গা, Floyd-এ O(1)।
:::

**২. জোড় সংখ্যক node-এ `middle` কোনটি দেয়?**

::: details উত্তর
দুটি মাঝের **দ্বিতীয়টি**। ভাগ করার কাজে প্রথমটি চাইলে `fast = head.next` দিয়ে শুরু।
:::

## হাতে-কলমে

লিস্টটি জোড়ায় জোড়ায় অদলবদল করুন: `1 2 3 4 5` → `2 1 4 3 5`, মান নয়, তীর বদলে।

::: details সমাধান
```python
def swap_pairs(head):
    dummy = previous = Node(None, head)
    while previous.next and previous.next.next:
        first, second = previous.next, previous.next.next
        first.next, second.next, previous.next = second.next, first, second
        previous = first
    return dummy.next

print(values(swap_pairs(build([1, 2, 3, 4, 5]))))
```

```text [আউটপুট]
[2, 1, 4, 3, 5]
```
:::

## একই কোড Java-তে

::: details উল্টানো
```java
public Node reverse(Node head) {
    Node prev = null, curr = head, next = null;
    while (curr != null) {
        next = curr.next;
        curr.next = prev;
        prev = curr;
        curr = next;
    }
    return prev;
}
```
:::

::: details চক্র
```java
public boolean hasCycle(Node head) {
    Node slow = head, fast = head;
    while (fast != null && fast.next != null) {
        slow = slow.next;
        fast = fast.next.next;
        if (slow == fast) return true;
    }
    return false;
}
```
:::

::: details মাঝখান
```java
public Node findMiddle(Node head) {
    Node slow = head, fast = head;
    while (fast != null && fast.next != null) {
        slow = slow.next;
        fast = fast.next.next;
    }
    return slow;
}
```
:::

::: details duplicate মোছা
```java
public Node removeDuplicates(Node head) {
    Node curr = head;
    while (curr != null && curr.next != null) {
        if (curr.data == curr.next.data) curr.next = curr.next.next;
        else curr = curr.next;
    }
    return head;
}
```
:::

::: details মেলানো
```java
public Node mergeTwoLists(Node l1, Node l2) {
    Node dummy = new Node(0);
    Node curr = dummy;
    while (l1 != null && l2 != null) {
        if (l1.data < l2.data) {
            curr.next = l1;
            l1 = l1.next;
        } else {
            curr.next = l2;
            l2 = l2.next;
        }
        curr = curr.next;
    }
    if (l1 != null) curr.next = l1;
    if (l2 != null) curr.next = l2;
    return dummy.next;
}
```
:::

::: details শেষ থেকে n-তম
```java
public Node removeNthFromEnd(Node head, int n) {
    Node dummy = new Node(0);
    dummy.next = head;
    Node first = dummy, second = dummy;
    for (int i = 0; i <= n; i++) first = first.next;
    while (first != null) {
        first = first.next;
        second = second.next;
    }
    second.next = second.next.next;
    return dummy.next;
}
```
:::

## LeetCode-এ অনুশীলন

- [206. Reverse Linked List](https://leetcode.com/problems/reverse-linked-list/) (সহজ)
- [142. Linked List Cycle II](https://leetcode.com/problems/linked-list-cycle-ii/) (মাঝারি)
- [876. Middle of the Linked List](https://leetcode.com/problems/middle-of-the-linked-list/) (সহজ)
- [19. Remove Nth Node From End of List](https://leetcode.com/problems/remove-nth-node-from-end-of-list/) (মাঝারি)
- [21. Merge Two Sorted Lists](https://leetcode.com/problems/merge-two-sorted-lists/) (সহজ)
- [234. Palindrome Linked List](https://leetcode.com/problems/palindrome-linked-list/) (সহজ)
- [160. Intersection of Two Linked Lists](https://leetcode.com/problems/intersection-of-two-linked-lists/) (সহজ)

## রিভিশন

- গোল মাঠের গল্পে কে কাকে ধরে, কেন?
- উল্টানোর সময় প্রথমে কোনটি মনে রাখেন?
- `is` আর `==`-এর পার্থক্য এখানে কেন জরুরি?
