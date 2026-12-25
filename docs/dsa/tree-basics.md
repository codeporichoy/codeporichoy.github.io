# ৩২. Tree: শাখায় শাখায় ডেটা

> **এই অধ্যায় শেষে পারবেন:** tree-র ভাষা (root, leaf, height) বুঝতে, binary tree বানাতে, আর কোন ধরনের tree কোনটি চিনতে।
>
> **আগে জানা দরকার:** [Recursion](./recursion-fundamentals), [Linked List](./linked-list-singly)

## গল্প দিয়ে শুরু

দাদার দুই ছেলে, তাঁদের আবার ছেলেমেয়ে। পারিবারিক এই ছবি সোজা লাইনে আঁকা যায় না, একজনের **একাধিক** সন্তান। কম্পিউটারের folder, অফিসের পদবি, ওয়েবপেজের HTML, সবই এই উল্টো গাছ: শেকড় উপরে, পাতা নিচে।

## সহজ করে ভাবুন: পরিবারের ভাষা

```mermaid
graph TD
    A["১০ (root)"] --> B["৫"]
    A --> C["১৫"]
    B --> D["২ (leaf)"]
    B --> E["৭ (leaf)"]
    C --> F["২০ (leaf)"]
```

| শব্দ | মানে |
| --- | --- |
| Root | সবার উপরের node, যার বাবা-মা নেই |
| Parent, child, sibling | পরিবারের মতোই |
| Leaf | সন্তানহীন node |
| Depth | root থেকে কত তীর নিচে |
| Height | নিচে সবচেয়ে দূরের leaf পর্যন্ত কত তীর |
| Subtree | কোনো node আর তার নিচের সবাই, নিজেই আরেকটি tree |

শেষ সারিটিই সবচেয়ে জরুরি: **tree-র প্রতিটি অংশও tree**, তাই recursion এখানে এত মানায়।

## কোডে দেখি

### ১. Binary tree: সর্বোচ্চ দুই সন্তান

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value, self.left, self.right = value, left, right

root = Node(10, Node(5, Node(2), Node(7)), Node(15, None, Node(20)))

def show(node, depth=0):
    if node:
        show(node.right, depth + 1)
        print("    " * depth + str(node.value))
        show(node.left, depth + 1)

show(root)
```

```text [আউটপুট]
        20
    15
10
        7
    5
        2
```

মাথা বাঁয়ে কাত করে দেখুন: এটিই tree-টি।

### ২. প্রথম দুটি প্রশ্ন

```python
def count(node):
    return 0 if node is None else 1 + count(node.left) + count(node.right)

def height(node):
    return -1 if node is None else 1 + max(height(node.left), height(node.right))

print(count(root), height(root), height(Node(1)))
```

```text [আউটপুট]
6 2 0
```

দুটোর ছাঁচ এক: খালি হলে কী? না হলে বাঁ আর ডানের উত্তর জুড়ে নিজের উত্তর। (কেউ কেউ তীরের বদলে node গুনে height বলেন, তখন সব ১ বেশি। প্রশ্নে দেখে নিন।)

### ৩. যত খুশি সন্তান

Folder-এ সন্তান অনেক, তাই লিস্ট:

```python
class Folder:
    def __init__(self, name, *children):
        self.name, self.children = name, children

    def paths(self, prefix=""):
        path = f"{prefix}/{self.name}"
        yield path
        for child in self.children:
            yield from child.paths(path)

home = Folder("home", Folder("docs", Folder("cv")), Folder("music"))
print(list(home.paths()))
```

```text [আউটপুট]
['/home', '/home/docs', '/home/docs/cv', '/home/music']
```

### ৪. নানা আকৃতি

| ধরন | শর্ত |
| --- | --- |
| Full | প্রত্যেকের ০ বা ২ সন্তান |
| Complete | উপর থেকে সব স্তর ভরা, শেষ স্তর বাঁ থেকে ভরা ([heap](./heap-data-structure)) |
| Perfect | সব স্তর পুরো ভরা, মোট ২^(h+1) − ১ node |
| Balanced | বাঁ ও ডানের height প্রায় সমান, height O(log n) |
| Skewed | সবাই এক পাশে, আসলে linked list, height O(n) |

```python
print([2 ** (h + 1) - 1 for h in range(5)], 2 ** 20 - 1)
```

```text [আউটপুট]
[1, 3, 7, 15, 31] 1048575
```

২০ স্তরের perfect tree-তে ১০ লাখের বেশি node, অথচ root থেকে যেকোনোটিতে সর্বোচ্চ ১৯ ধাপ! **Tree-র সব জাদু এই "কম উচ্চতায়"**।

### ৫. Array-তেও রাখা যায়

Complete tree হলে তীর লাগে না। i-এর সন্তান `2i + 1` ও `2i + 2`, বাবা-মা `(i − 1) // 2`:

```python
level = [10, 5, 15, 2, 7, 12, 20]
i = 1
print(level[i], "সন্তান:", level[2 * i + 1], level[2 * i + 2], "| বাবা:", level[(i - 1) // 2])
```

```text [আউটপুট]
5 সন্তান: 2 7 | বাবা: 10
```

## বলুন তো, n টি node-এর tree-তে কয়টি তীর?

১, ৫ আর ১০০ node ধরে ভাবুন।

::: details উত্তর দেখুন
সবসময় **n − ১**। Root বাদে প্রত্যেকের দিকে ঠিক একটি তীর আসে। একটি বেশি হলেই চক্র, একটি কম হলেই দুই টুকরো।
:::

## সাধারণ ভুল

**১. `None` পরীক্ষা না করা।** `node.left.value`-তে `AttributeError`। প্রতিটি tree ফাংশনের প্রথম লাইন: খালি হলে কী?

**২. Depth আর height গুলিয়ে ফেলা।** Depth মাপি উপর থেকে, height নিচ থেকে।

**৩. সব tree-ই binary ভাবা।** Folder, HTML-এর সন্তান যত খুশি।

## পাঁচ লাইনে সারাংশ

1. Tree মানে এক root, আর চক্রহীন শাখা।
2. প্রতিটি subtree নিজেই একটি tree।
3. প্রায় সব ফাংশন: খালি হলে কী, নইলে বাঁ ও ডান জুড়ে।
4. n node-এ n − ১ তীর।
5. Balanced হলে height log n, এটিই গতির রহস্য।

## নিজেকে যাচাই করুন

**১. Linked list কি একটি tree?**

::: details উত্তর
হ্যাঁ, প্রত্যেকের সর্বোচ্চ এক সন্তান।
:::

**২. `count`-এর সময় ও জায়গা?**

::: details উত্তর
সময় O(n), প্রতিটি node একবার। জায়গা O(height), কারণ recursion।
:::

## হাতে-কলমে

Tree-টি "full" কি না (প্রত্যেকের ০ বা ২ সন্তান) দেখুন।

::: details সমাধান
```python
def is_full(node):
    if node is None:
        return True
    if (node.left is None) != (node.right is None):
        return False
    return is_full(node.left) and is_full(node.right)

print(is_full(root), is_full(Node(1, Node(2), Node(3))))
```

```text [আউটপুট]
False True
```
১৫-এর শুধু ডান সন্তান, তাই প্রথমটি নয়।
:::

## একই কোড Java-তে

::: details Node
```java
class Node {
    int data;
    Node left, right;

    public Node(int item) {
        data = item;
        left = right = null;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [104. Maximum Depth of Binary Tree](https://leetcode.com/problems/maximum-depth-of-binary-tree/) (সহজ)
- [222. Count Complete Tree Nodes](https://leetcode.com/problems/count-complete-tree-nodes/) (মাঝারি)

## রিভিশন

- Leaf, depth আর height নিজের ভাষায় বলুন।
- ২০ স্তরে কত node?
- Array-তে i-এর সন্তান কোথায়?
