# ৩৩. Tree-তে হাঁটার চার পথ

> **এই অধ্যায় শেষে পারবেন:** চারভাবে পুরো tree ঘুরতে, recursion আর লুপ দুভাবেই, আর কোন কাজে কোনটি লাগে বলতে।
>
> **আগে জানা দরকার:** [Tree](./tree-basics), [Queue](./queue-basics)

## গল্প দিয়ে শুরু

জাদুঘরে একই ঘরগুলো চারজন চারভাবে দেখে। একজন ঘরে ঢুকেই ছবি তোলে, তারপর ভেতরের ঘরে যায়। একজন ভেতরের সব ঘর দেখে ফেরার পথে তোলে। একজন বাঁয়ের ঘর দেখে, ছবি তোলে, তারপর ডানে। আর একজন পুরো এক তলা শেষ না করে নিচে নামে না। ঘর একই, **ক্রম** আলাদা।

## সহজ করে ভাবুন: "আমি" কখন?

| নাম | ক্রম | কাজে লাগে |
| --- | --- | --- |
| Preorder | **আমি**, বাঁ, ডান | কপি করা, সূচিপত্র |
| Inorder | বাঁ, **আমি**, ডান | [BST](./binary-search-tree) থেকে সাজানো ডেটা |
| Postorder | বাঁ, ডান, **আমি** | folder-এর মাপ, মোছা |
| Level order | এক স্তর করে | সবচেয়ে কাছেরটি আগে |

প্রথম তিনটি **DFS** (গভীরে আগে), শেষেরটি **BFS** (চওড়ায় আগে)।

## কোডে দেখি

### ১. তিনটি DFS, এক লাইনের জায়গা বদল

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value, self.left, self.right = value, left, right

root = Node("A", Node("B", Node("D"), Node("E")), Node("C", None, Node("F")))

def preorder(n):
    return [n.value] + preorder(n.left) + preorder(n.right) if n else []

def inorder(n):
    return inorder(n.left) + [n.value] + inorder(n.right) if n else []

def postorder(n):
    return postorder(n.left) + postorder(n.right) + [n.value] if n else []

for walk in (preorder, inorder, postorder):
    print(walk.__name__, "".join(walk(root)))
```

```text [আউটপুট]
preorder ABDECF
inorder DBEACF
postorder DEBFCA
```

```mermaid
graph TD
    A --> B
    A --> C
    B --> D
    B --> E
    C --> F
```

(পড়তে সহজ বলে এভাবে লেখা; লিস্ট জোড়া দেওয়ায় বাড়তি কপি হয়। বড় tree-তে একটি লিস্টে `append` করুন, বা `yield from`।)

### ২. Level order

```python
from collections import deque

def levels(root):
    result, line = [], deque([root] if root else [])
    while line:
        level = []
        for _ in range(len(line)):
            node = line.popleft()
            level.append(node.value)
            line.extend(child for child in (node.left, node.right) if child)
        result.append(level)
    return result

print(levels(root))
print("ডান দিক থেকে দেখলে:", [level[-1] for level in levels(root)])
```

```text [আউটপুট]
[['A'], ['B', 'C'], ['D', 'E', 'F']]
ডান দিক থেকে দেখলে: ['A', 'C', 'F']
```

ভেতরের `for`-এর রহস্য: লুপ শুরুর সময় queue-তে **ঠিক এক স্তর** আছে, তাই `len(line)` বার।

### ৩. Recursion ছাড়া inorder

বাঁয়ে যতদূর যায় stack-এ রাখো, একটি বের করো, তার ডানে যাও:

```python
def inorder_loop(root):
    stack, node = [], root
    while stack or node:
        while node:
            stack.append(node)
            node = node.left
        node = stack.pop()
        yield node.value
        node = node.right

print("".join(inorder_loop(root)))
```

```text [আউটপুট]
DBEACF
```

`yield` থাকায় মাঝপথে থামা যায়, যেমন শুধু প্রথম ৩টি চাইলে।

### ৪. Morris: O(1) জায়গায়

Stack-ও না রেখে? বাঁ subtree-র একেবারে ডানের node-এর খালি তীরে ফেরার পথ **সাময়িকভাবে** বেঁধে রাখা:

```python
def morris(root):
    node = root
    while node:
        if node.left is None:
            yield node.value
            node = node.right
            continue
        back = node.left
        while back.right and back.right is not node:
            back = back.right
        if back.right is None:
            back.right = node          # ফেরার দড়ি
            node = node.left
        else:
            back.right = None          # দড়ি খোলো
            yield node.value
            node = node.right

print("".join(morris(root)), "".join(inorder(root)))
```

```text [আউটপুট]
DBEACF DBEACF
```

কম দরকার পড়ে, তবে "O(1) জায়গায় tree হাঁটো" প্রশ্নের উত্তর এটিই। হাঁটা মাঝপথে থামালে দড়ি বাঁধা থেকে যায়, তাই পুরোটা হাঁটুন।

### ৫. দুটি হাঁটা থেকে tree ফেরানো

Preorder-এর প্রথমটি root। Inorder-এ তার বাঁয়ে যা আছে সব বাঁ subtree:

```python
def rebuild(pre, ino):
    where = {value: i for i, value in enumerate(ino)}
    values = iter(pre)

    def make(low, high):
        if low > high:
            return None
        value = next(values)
        left = make(low, where[value] - 1)
        return Node(value, left, make(where[value] + 1, high))

    return make(0, len(ino) - 1)

print("".join(postorder(rebuild("ABDECF", "DBEACF"))))
```

```text [আউটপুট]
DEBFCA
```

## বলুন তো, শুধু preorder `AB` জানা থাকলে tree-টি নিশ্চিত বলা যায়?



::: details উত্তর দেখুন
না। B বাঁ সন্তানও হতে পারে, ডানও। Inorder (`BA` বা `AB`) জানলে নিশ্চিত হওয়া যায়।
:::

## সাধারণ ভুল

**১. Level order-এ `list.pop(0)`।** O(n)। `deque.popleft()`।

**২. ভেতরের `for` ছাড়া স্তর আলাদা করতে চাওয়া।** সব এক লাইনে মিশে যায়।

**৩. BFS-এর জায়গা ভুলে যাওয়া।** চওড়া tree-র শেষ স্তরে প্রায় অর্ধেক node, তাই O(n)। DFS-এ O(height)।

## পাঁচ লাইনে সারাংশ

1. Pre, in, post মানে "আমি" আগে, মাঝে, পরে।
2. BST-র inorder মানে সাজানো।
3. সন্তানের উত্তর আগে লাগলে postorder।
4. স্তর ধরে চাইলে queue, `len(line)` বার করে।
5. Preorder + inorder থেকে পুরো tree ফেরে।

## নিজেকে যাচাই করুন

**১. Folder মুছতে কোন ক্রম?**

::: details উত্তর
Postorder: ভেতরের সব মুছে তারপর নিজেকে।
:::

**২. "Root থেকে সবচেয়ে কাছের leaf" কোনটি দিয়ে?**

::: details উত্তর
Level order: প্রথম যে leaf পাবেন সেটিই।
:::

## হাতে-কলমে

স্তরগুলো আঁকাবাঁকা (zigzag) করে দিন: প্রথমটি বাঁ থেকে, পরেরটি ডান থেকে।

::: details সমাধান
```python
def zigzag(root):
    return [level[::-1] if i % 2 else level for i, level in enumerate(levels(root))]

print(zigzag(root))
```

```text [আউটপুট]
[['A'], ['C', 'B'], ['D', 'E', 'F']]
```
:::

## একই কোড Java-তে

::: details inorder
```java
// Recursive Java
void inorder(Node root) {
    if (root == null) return;
    inorder(root.left);
    System.out.print(root.data + " ");
    inorder(root.right);
}
```
:::

::: details preorder
```java
// Recursive Java
void preorder(Node root) {
    if (root == null) return;
    System.out.print(root.data + " ");
    preorder(root.left);
    preorder(root.right);
}
```
:::

::: details postorder
```java
// Recursive Java
void postorder(Node root) {
    if (root == null) return;
    postorder(root.left);
    postorder(root.right);
    System.out.print(root.data + " ");
}
```
:::

::: details level order
```java
void levelOrder(Node root) {
    if (root == null) return;
    Queue<Node> queue = new LinkedList<>();
    queue.add(root);
    while (!queue.isEmpty()) {
        Node current = queue.poll();
        System.out.print(current.data + " ");
        if (current.left != null) queue.add(current.left);
        if (current.right != null) queue.add(current.right);
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [94. Binary Tree Inorder Traversal](https://leetcode.com/problems/binary-tree-inorder-traversal/) (সহজ)
- [102. Binary Tree Level Order Traversal](https://leetcode.com/problems/binary-tree-level-order-traversal/) (মাঝারি)
- [199. Binary Tree Right Side View](https://leetcode.com/problems/binary-tree-right-side-view/) (মাঝারি)
- [103. Binary Tree Zigzag Level Order Traversal](https://leetcode.com/problems/binary-tree-zigzag-level-order-traversal/) (মাঝারি)
- [105. Construct Binary Tree from Preorder and Inorder Traversal](https://leetcode.com/problems/construct-binary-tree-from-preorder-and-inorder-traversal/) (মাঝারি)

## রিভিশন

- জাদুঘরের চারজনের নাম দিন।
- Level order-এ `for _ in range(len(line))` কেন?
- Postorder কোথায় লাগে?
