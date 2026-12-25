# ৩৫. Binary Search Tree

> **এই অধ্যায় শেষে পারবেন:** BST-তে খুঁজতে, বসাতে ও মুছতে, আর বলতে কখন এটি O(log n) আর কখন O(n)।
>
> **আগে জানা দরকার:** [Binary Search](./searching-basic), [Tree-তে হাঁটা](./binary-tree-traversals)

## গল্প দিয়ে শুরু

সাজানো array-তে খোঁজা দ্রুত, বসানো ধীর। Linked list-এ বসানো দ্রুত, খোঁজা ধীর। দুটোই দ্রুত চাই! লাইব্রেরির সিঁড়িঘর ভাবুন: প্রতিটি তলায় একটি ফলক, "এর চেয়ে ছোট নম্বর বাঁয়ে, বড় নম্বর ডানে"। প্রতি তলায় অর্ধেক বই বাদ, আর নতুন বই রাখতে কাউকে সরাতে হয় না।

## সহজ করে ভাবুন: একটিই নিয়ম

প্রতিটি node-এর জন্য: **বাঁ দিকের সবাই ছোট, ডান দিকের সবাই বড়**। শুধু সন্তান নয়, **সবাই**।

```mermaid
graph TD
    A["50"] --> B["30"]
    A --> C["70"]
    B --> D["20"]
    B --> E["40"]
    C --> F["60"]
    C --> G["80"]
```

## কোডে দেখি

### ১. বসানো, খোঁজা

```python
class Node:
    def __init__(self, key):
        self.key, self.left, self.right = key, None, None

def insert(node, key):
    if node is None:
        return Node(key)
    if key < node.key:
        node.left = insert(node.left, key)
    elif key > node.key:
        node.right = insert(node.right, key)
    return node

def search(node, key):
    steps = 0
    while node and node.key != key:
        node = node.left if key < node.key else node.right
        steps += 1
    return node is not None, steps

root = None
for key in (50, 30, 70, 20, 40, 60, 80):
    root = insert(root, key)
print(search(root, 60), search(root, 65))
```

```text [আউটপুট]
(True, 2) (False, 3)
```

### ২. Inorder মানেই সাজানো

```python
def inorder(node):
    if node:
        yield from inorder(node.left)
        yield node.key
        yield from inorder(node.right)

print(list(inorder(root)))

from itertools import islice
print("৩য় ছোট:", next(islice(inorder(root), 2, None)))
```

```text [আউটপুট]
[20, 30, 40, 50, 60, 70, 80]
৩য় ছোট: 40
```

সবচেয়ে ছোট: বাঁয়ে যেতে যেতে শেষ। সবচেয়ে বড়: ডানে যেতে যেতে শেষ।

### ৩. মোছা: তিন অবস্থা

| অবস্থা | কী করব |
| --- | --- |
| সন্তান নেই | সোজা বাদ |
| এক সন্তান | সন্তানকে নিজের জায়গায় |
| দুই সন্তান | ডান দিকের **সবচেয়ে ছোট**জনকে (successor) এনে বসাও, তারপর তাকে সেখান থেকে মোছো |

```python
def delete(node, key):
    if node is None:
        return None
    if key < node.key:
        node.left = delete(node.left, key)
    elif key > node.key:
        node.right = delete(node.right, key)
    else:
        if node.left is None:
            return node.right
        if node.right is None:
            return node.left
        successor = node.right
        while successor.left:
            successor = successor.left
        node.key = successor.key
        node.right = delete(node.right, successor.key)
    return node

for key in (20, 30, 50):
    root = delete(root, key)
    print(list(inorder(root)), "root:", root.key)
```

```text [আউটপুট]
[30, 40, 50, 60, 70, 80] root: 50
[40, 50, 60, 70, 80] root: 50
[40, 60, 70, 80] root: 60
```

Successor কেন? সে বাঁ দিকের সবার চেয়ে বড়, ডান দিকের বাকি সবার চেয়ে ছোট, তাই নিয়ম অটুট।

### ৪. Floor আর ceil

৬৫ টাকার মধ্যে সবচেয়ে দামি জিনিস কোনটি (floor)? অন্তত ৬৫ টাকার সবচেয়ে সস্তা (ceil)? Hash table এ প্রশ্নের উত্তর দিতে পারে না, BST পারে:

```python
def floor(node, key):
    best = None
    while node:
        if node.key == key:
            return key
        if node.key < key:
            best, node = node.key, node.right
        else:
            node = node.left
    return best

def ceil(node, key):
    best = None
    while node:
        if node.key == key:
            return key
        if node.key > key:
            best, node = node.key, node.left
        else:
            node = node.right
    return best

print(floor(root, 65), ceil(root, 65), floor(root, 10))
```

```text [আউটপুট]
60 70 None
```

### ৫. BST কি না যাচাই

```python
def is_bst(node, low=float("-inf"), high=float("inf")):
    if node is None:
        return True
    return (low < node.key < high and is_bst(node.left, low, node.key)
            and is_bst(node.right, node.key, high))

wrong = Node(50)
wrong.left = Node(30)
wrong.left.right = Node(60)
print(is_bst(root), is_bst(wrong))
```

```text [আউটপুট]
True False
```

৬০ তার বাবা ৩০-এর ঠিক দিকে, কিন্তু দাদা ৫০-এর **বাঁয়ে** থেকেও বড়। তাই সীমা উপর থেকে পাঠাতে হয়।

### ৬. অন্ধকার দিক

```python
def height(node):
    return -1 if node is None else 1 + max(height(node.left), height(node.right))

line = None
for key in range(1, 101):
    line = insert(line, key)
print(height(line))
```

```text [আউটপুট]
99
```

সাজানো ক্রমে বসালে tree হয়ে যায় linked list, সব O(n)। সমাধান: নিজে নিজে ভারসাম্য রাখে এমন tree, [AVL](./avl-tree)।

| কাজ | Balanced | Skewed |
| --- | --- | --- |
| খোঁজা, বসানো, মোছা | O(log n) | O(n) |
| সাজানো ক্রমে সব | O(n) | O(n) |

## বলুন তো, একই সংখ্যাগুলো ভিন্ন ক্রমে বসালে কি একই tree হয়?

```python
a = b = None
for k in (2, 1, 3): a = insert(a, k)
for k in (1, 2, 3): b = insert(b, k)
print(height(a), height(b), list(inorder(a)) == list(inorder(b)))
```

::: details উত্তর দেখুন
```text [আউটপুট]
1 2 True
```

আকৃতি আলাদা, কিন্তু inorder একই।
:::

## সাধারণ ভুল

**১. শুধু সন্তানের সাথে মিলিয়ে BST যাচাই।** উপরের `wrong` ধরা পড়ে না।

**২. `insert`-এর ফল না রাখা।** `root = insert(root, key)`, নইলে প্রথম বসানোটিই হারায়।

**৩. সবসময় BST ভাবা।** শুধু "আছে কি না" হলে set দ্রুত। **ক্রম** লাগলে BST।

## পাঁচ লাইনে সারাংশ

1. বাঁয়ের সবাই ছোট, ডানের সবাই বড়।
2. Inorder হাঁটলে সাজানো তালিকা।
3. দুই সন্তানের node মুছতে successor।
4. Floor, ceil, range: যেখানে hash table হার মানে।
5. সাজানো ক্রমে বসালে O(n), তাই balanced tree।

## নিজেকে যাচাই করুন

**১. Python-এ তৈরি BST আছে?**

::: details উত্তর
Standard library-তে নেই। ছোট ডেটায় `bisect`, বড় হলে `sortedcontainers` লাইব্রেরি। Java-তে `TreeMap`, C++-এ `std::map`।
:::

**২. Successor-এর বদলে predecessor নেওয়া যায়?**

::: details উত্তর
হ্যাঁ, বাঁ দিকের সবচেয়ে বড়জনও চলে।
:::

## হাতে-কলমে

সাজানো লিস্ট থেকে ভারসাম্যপূর্ণ BST বানান, ১ থেকে ৭ দিয়ে height ২ হবে।

::: details সমাধান
```python
def from_sorted(items):
    if not items:
        return None
    mid = len(items) // 2
    node = Node(items[mid])
    node.left, node.right = from_sorted(items[:mid]), from_sorted(items[mid + 1:])
    return node

tree = from_sorted(list(range(1, 8)))
print(tree.key, height(tree), is_bst(tree))
```

```text [আউটপুট]
4 2 True
```
মাঝেরটি root, দুই পাশে একই কাজ।
:::

## একই কোড Java-তে

::: details খোঁজা
```java
Node search(Node root, int key) {
    if (root == null || root.data == key)
        return root;
    if (root.data < key)
        return search(root.right, key);
    return search(root.left, key);
}
```
:::

::: details বসানো
```java
Node insert(Node root, int key) {
    if (root == null) {
        root = new Node(key);
        return root;
    }
    if (key < root.data)
        root.left = insert(root.left, key);
    else if (key > root.data)
        root.right = insert(root.right, key);
    return root;
}
```
:::

::: details k-তম ছোট
```java
// Kth Smallest in Java
int count = 0;
int result = -1;

void kthSmallest(Node root, int k) {
    if (root == null) return;
    kthSmallest(root.left, k);
    count++;
    if (count == k) {
        result = root.data;
        return;
    }
    kthSmallest(root.right, k);
}
```
:::

## LeetCode-এ অনুশীলন

- [700. Search in a Binary Search Tree](https://leetcode.com/problems/search-in-a-binary-search-tree/) (সহজ)
- [701. Insert into a Binary Search Tree](https://leetcode.com/problems/insert-into-a-binary-search-tree/) (মাঝারি)
- [450. Delete Node in a BST](https://leetcode.com/problems/delete-node-in-a-bst/) (মাঝারি)
- [98. Validate Binary Search Tree](https://leetcode.com/problems/validate-binary-search-tree/) (মাঝারি)
- [230. Kth Smallest Element in a BST](https://leetcode.com/problems/kth-smallest-element-in-a-bst/) (মাঝারি)
- [108. Convert Sorted Array to Binary Search Tree](https://leetcode.com/problems/convert-sorted-array-to-binary-search-tree/) (সহজ)

## রিভিশন

- সিঁড়িঘরের ফলকে কী লেখা?
- দুই সন্তানের node মোছার ধাপ বলুন।
- কোন ক্রমে বসালে BST নষ্ট হয়?
