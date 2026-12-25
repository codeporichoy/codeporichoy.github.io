# ৩৪. Binary Tree-র বিখ্যাত প্রশ্ন

> **এই অধ্যায় শেষে পারবেন:** যেকোনো tree প্রশ্নকে "সন্তানেরা আমাকে কী বলবে?" প্রশ্নে বদলে সমাধান করতে।
>
> **আগে জানা দরকার:** [Tree-তে হাঁটা](./binary-tree-traversals)

## গল্প দিয়ে শুরু

কোম্পানির মালিক জানতে চান সবচেয়ে লম্বা কমান্ডের শিকল কত ধাপ। তিনি সবাইকে জিজ্ঞেস করেন না। দুই পরিচালককে বলেন, "তোমার নিচে কত ধাপ?" তাঁরাও একইভাবে নিচে জিজ্ঞেস করেন। প্রত্যেকে শুধু **নিচের দুটি উত্তর** নিয়ে নিজের উত্তর বানান।

## সহজ করে ভাবুন: তিনটি প্রশ্ন

1. খালি node কী উত্তর দেবে?
2. বাঁ আর ডান আমাকে **কী** বলবে?
3. তা দিয়ে আমি উপরে কী বলব, আর **নিজে কী মনে রাখব**?

তৃতীয়টিতেই বেশিরভাগ কঠিন প্রশ্ন সহজ হয়।

## কোডে দেখি

### ১. গরম হওয়া

```python
class Node:
    def __init__(self, value, left=None, right=None):
        self.value, self.left, self.right = value, left, right

root = Node(1, Node(2, Node(4, Node(8)), Node(5)), Node(3))

def leaves(n):
    if n is None:
        return 0
    if n.left is n.right is None:
        return 1
    return leaves(n.left) + leaves(n.right)

def same(a, b):
    if a is None or b is None:
        return a is b
    return a.value == b.value and same(a.left, b.left) and same(a.right, b.right)

def mirror(n):
    return Node(n.value, mirror(n.right), mirror(n.left)) if n else None

print(leaves(root), same(root, mirror(mirror(root))), same(root, mirror(root)))
```

```text [আউটপুট]
3 True False
```

### ২. Balanced কি না, একবার হেঁটেই

প্রতি node-এ আলাদা করে height মাপলে সবচেয়ে খারাপে O(n²)। বদলে সন্তান **height**-ই বলুক, ভারসাম্য ভাঙলে বলুক `None`:

```python
def balanced_height(n):
    if n is None:
        return 0
    left, right = balanced_height(n.left), balanced_height(n.right)
    if left is None or right is None or abs(left - right) > 1:
        return None
    return 1 + max(left, right)

print(balanced_height(root), balanced_height(Node(1, Node(2, Node(3), None), Node(4))))
```

```text [আউটপুট]
None 3
```

### ৩. Diameter: উপরে এক কথা, নিজে আরেক কথা

যেকোনো দুই node-এর মধ্যে সবচেয়ে লম্বা পথ, root দিয়ে যেতেই হবে এমন নয়।

- **উপরে বলি:** আমার নিচে সবচেয়ে লম্বা **এক** শাখা
- **নিজে মাপি:** আমাকে মোড় ধরে বাঁ + ডান

```python
def diameter(root):
    best = 0

    def depth(n):
        nonlocal best
        if n is None:
            return 0
        left, right = depth(n.left), depth(n.right)
        best = max(best, left + right)
        return 1 + max(left, right)

    depth(root)
    return best

print(diameter(root))
```

```text [আউটপুট]
4
```

৮ → ৪ → ২ → ১ → ৩, চার তীর। এই ছাঁচ (**ফেরত এক জিনিস, হিসাব আরেক জিনিস**) দিয়ে LeetCode-এর অনেক কঠিন tree প্রশ্ন হয়, যেমন সবচেয়ে বেশি যোগফলের পথ:

```python
def max_path_sum(root):
    best = float("-inf")

    def gain(n):
        nonlocal best
        if n is None:
            return 0
        left, right = max(gain(n.left), 0), max(gain(n.right), 0)
        best = max(best, n.value + left + right)
        return n.value + max(left, right)

    gain(root)
    return best

print(max_path_sum(Node(-10, Node(9), Node(20, Node(15), Node(7)))))
```

```text [আউটপুট]
42
```

`max(..., 0)` হলো [Kadane](./kadanes-algorithm): ক্ষতির শাখা ফেলে দাও।

### ৪. সবচেয়ে কাছের মিলিত পূর্বপুরুষ (LCA)

```python
def lca(n, a, b):
    if n is None or n.value in (a, b):
        return n
    left, right = lca(n.left, a, b), lca(n.right, a, b)
    return n if left and right else left or right

print(lca(root, 8, 5).value, lca(root, 8, 3).value, lca(root, 4, 8).value)
```

```text [আউটপুট]
2 1 4
```

দুই দিক থেকেই খবর এলে **আমিই** সেই মিলনস্থল। একদিক থেকে এলে সেটিই উপরে পাঠাই। (দুজনেই tree-তে আছে ধরে নেওয়া।)

### ৫. Root থেকে পাতা, সব পথ

```python
def paths(n, so_far=()):
    if n is None:
        return []
    so_far += (n.value,)
    if n.left is n.right is None:
        return [so_far]
    return paths(n.left, so_far) + paths(n.right, so_far)

print(paths(root))
print([p for p in paths(root) if sum(p) == 8])
```

```text [আউটপুট]
[(1, 2, 4, 8), (1, 2, 5), (1, 3)]
[(1, 2, 5)]
```

এবার তথ্য যাচ্ছে **উপর থেকে নিচে** (`so_far`), আগেরগুলোতে আসছিল নিচ থেকে উপরে।

## বলুন তো, এখানে কী ভুল?

```python [চালাবেন না]
def min_depth(n):
    if n is None:
        return 0
    return 1 + min(min_depth(n.left), min_depth(n.right))
```

::: details উত্তর দেখুন
এক সন্তানওয়ালা node-এ খালি পাশ ০ বলে, তাই উত্তর ১ আসে, অথচ সেটি leaf নয়। এক পাশ খালি হলে **অন্য পাশের** উত্তর নিতে হয়।
:::

## সাধারণ ভুল

**১. প্রতি node-এ আবার পুরো subtree হাঁটা।** O(n²)। সন্তানের ফেরত মানেই দরকারি তথ্য পাঠান।

**২. `nonlocal` ভুলে যাওয়া।** ভেতরের `best = ...` নতুন ভ্যারিয়েবল হয়ে যায়।

**৩. পথে একই লিস্ট ভাগ করা।** `list` নিলে ফেরার সময় `pop()`, নইলে উপরের মতো tuple।

## পাঁচ লাইনে সারাংশ

1. জিজ্ঞেস করুন: সন্তানেরা আমাকে কী বলবে?
2. খালি node-এর উত্তর আগে ঠিক করুন।
3. উপরে এক জিনিস বলি, নিজে আরেকটি মাপি।
4. LCA: দুই দিক থেকে খবর এলে আমিই।
5. তথ্য নিচে পাঠাতে parameter, উপরে পাঠাতে `return`।

## নিজেকে যাচাই করুন

**১. `balanced_height` `None` ফেরায় কেন, −১ কেন নয়?**

::: details উত্তর
−১-ও চলে (Java-তে তা-ই করে)। `None` পড়লেই বোঝা যায় এটি height নয়।
:::

**২. Diameter ০ কখন?**

::: details উত্তর
একটিই node, বা খালি tree।
:::

## হাতে-কলমে

Tree-টি কি নিজের আয়না (symmetric)? `1 (2 (3, 4), 2 (4, 3))` হ্যাঁ।

::: details সমাধান
```python
def symmetric(root):
    def twins(a, b):
        if a is None or b is None:
            return a is b
        return a.value == b.value and twins(a.left, b.right) and twins(a.right, b.left)
    return root is None or twins(root.left, root.right)

print(symmetric(Node(1, Node(2, Node(3), Node(4)), Node(2, Node(4), Node(3)))), symmetric(root))
```

```text [আউটপুট]
True False
```
:::

## একই কোড Java-তে

::: details উচ্চতা (node গুনে)
```java
int height(Node node) {
    if (node == null) return 0;
    return Math.max(height(node.left), height(node.right)) + 1;
}
```
:::

::: details node গোনা
```java
int countNodes(Node root) {
    if (root == null) return 0;
    return 1 + countNodes(root.left) + countNodes(root.right);
}
```
:::

::: details leaf গোনা
```java
int countLeaves(Node root) {
    if (root == null) return 0;
    if (root.left == null && root.right == null) return 1;
    return countLeaves(root.left) + countLeaves(root.right);
}
```
:::

::: details balanced
```java
int check(Node root) {
    if (root == null) return 0;
    int lh = check(root.left);
    int rh = check(root.right);
    if (lh == -1 || rh == -1 || Math.abs(lh - rh) > 1) return -1;
    return Math.max(lh, rh) + 1;
}

boolean isBalanced(Node root) {
    return check(root) != -1;
}
```
:::

::: details diameter (node গুনে, তাই তীরের চেয়ে ১ বেশি)
```java
class Height { int h; }

int diameter(Node root, Height height) {
    if (root == null) {
        height.h = 0;
        return 0;
    }
    Height lh = new Height(), rh = new Height();
    int ldiam = diameter(root.left, lh);
    int rdiam = diameter(root.right, rh);
    height.h = Math.max(lh.h, rh.h) + 1;
    return Math.max(lh.h + rh.h + 1, Math.max(ldiam, rdiam));
}
```
:::

::: details আয়না
```java
void mirror(Node node) {
    if (node == null) return;
    mirror(node.left);
    mirror(node.right);
    Node temp = node.left;
    node.left = node.right;
    node.right = temp;
}
```
:::

::: details একই tree
```java
boolean isIdentical(Node r1, Node r2) {
    if (r1 == null && r2 == null) return true;
    if (r1 != null && r2 != null) {
        return (r1.data == r2.data &&
                isIdentical(r1.left, r2.left) &&
                isIdentical(r1.right, r2.right));
    }
    return false;
}
```
:::

::: details LCA
```java
public Node lowestCommonAncestor(Node root, Node p, Node q) {
    if (root == null || root == p || root == q) return root;
    Node left = lowestCommonAncestor(root.left, p, q);
    Node right = lowestCommonAncestor(root.right, p, q);
    if (left != null && right != null) return root;
    return (left != null) ? left : right;
}
```
:::

::: details সব পথ
```java
void printPaths(Node root, List<Integer> path) {
    if (root == null) return;
    path.add(root.data);
    if (root.left == null && root.right == null) {
        System.out.println(path);
    } else {
        printPaths(root.left, path);
        printPaths(root.right, path);
    }
    path.remove(path.size() - 1);
}
```
:::

## LeetCode-এ অনুশীলন

- [110. Balanced Binary Tree](https://leetcode.com/problems/balanced-binary-tree/) (সহজ)
- [543. Diameter of Binary Tree](https://leetcode.com/problems/diameter-of-binary-tree/) (সহজ)
- [226. Invert Binary Tree](https://leetcode.com/problems/invert-binary-tree/) (সহজ)
- [100. Same Tree](https://leetcode.com/problems/same-tree/) (সহজ)
- [101. Symmetric Tree](https://leetcode.com/problems/symmetric-tree/) (সহজ)
- [236. Lowest Common Ancestor of a Binary Tree](https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/) (মাঝারি)
- [113. Path Sum II](https://leetcode.com/problems/path-sum-ii/) (মাঝারি)
- [124. Binary Tree Maximum Path Sum](https://leetcode.com/problems/binary-tree-maximum-path-sum/) (কঠিন)

## রিভিশন

- মালিক দুই পরিচালককে কী জিজ্ঞেস করেন?
- Diameter-এ উপরে কী বলি, নিজে কী মাপি?
- LCA-তে দুই দিক থেকেই খবর এলে মানে কী?
