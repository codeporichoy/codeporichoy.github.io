# ৩৬. AVL Tree: নিজে সোজা হওয়া গাছ

> **এই অধ্যায় শেষে পারবেন:** balance factor মেপে চার রকম কাত চিনতে, আর rotation দিয়ে সোজা করতে।
>
> **আগে জানা দরকার:** [Binary Search Tree](./binary-search-tree)

## গল্প দিয়ে শুরু

সাইকেলে বাঁ হাতে দুই ব্যাগ, ডানে কিছুই না। কাত হতে শুরু করলেই আপনি একটি ব্যাগ ডানে সরান। পড়ে যাওয়ার অপেক্ষা করেন না, **প্রতিবার ব্যাগ নেওয়ার পরই** দেখে নেন। AVL tree-ও প্রতিটি বসানোর পর ভারসাম্য দেখে, আর দরকার হলে একটু ঘুরিয়ে নেয়।

## সহজ করে ভাবুন: Balance factor

প্রতিটি node-এ: `বাঁয়ের height − ডানের height`। −১, ০, ১ হলে ঠিক। ২ বা −২ হলেই কাজ আছে। (১৯৬২ সালে Adelson-Velsky ও Landis বানান, তাই AVL।)

## কোডে দেখি

### ১. Rotation: মূল চাল

```mermaid
graph LR
    subgraph S1 ["আগে"]
        direction TB
        C1["30"] --> B1["20"]
        B1 --> A1["10"]
    end
    subgraph S2 ["পরে"]
        direction TB
        B2["20"] --> A2["10"]
        B2 --> C2["30"]
    end
    S1 --> S2
```

মাঝেরজন উপরে ওঠে, উপরেরজন তার সন্তান হয়। Inorder ক্রম (১০, ২০, ৩০) **একটুও বদলায় না**, তাই BST-র নিয়ম অটুট।

### ২. চার অবস্থা

| কাত | কেমন | সমাধান |
| --- | --- | --- |
| LL | বাঁয়ের বাঁয়ে ভারী | ডানে একবার ঘোরাও |
| RR | ডানের ডানে ভারী | বাঁয়ে একবার |
| LR | বাঁয়ের **ডানে** ভারী | আগে সন্তানকে বাঁয়ে, তারপর নিজেকে ডানে |
| RL | ডানের **বাঁয়ে** ভারী | আগে সন্তানকে ডানে, তারপর নিজেকে বাঁয়ে |

LR আর RL হাঁটু-ভাঙা আকৃতি: আগে সোজা লাইন বানাও, তারপর ঘোরাও।

### ৩. কোড

```python
class Node:
    def __init__(self, key):
        self.key, self.left, self.right, self.height = key, None, None, 1

def height(n):
    return n.height if n else 0

def update(n):
    n.height = 1 + max(height(n.left), height(n.right))

def balance(n):
    return height(n.left) - height(n.right)

def rotate_right(y):
    x = y.left
    y.left, x.right = x.right, y
    update(y); update(x)
    return x

def rotate_left(x):
    y = x.right
    x.right, y.left = y.left, x
    update(x); update(y)
    return y

def fix(n):
    update(n)
    if balance(n) > 1:
        if balance(n.left) < 0:              # LR
            n.left = rotate_left(n.left)
        return rotate_right(n)
    if balance(n) < -1:
        if balance(n.right) > 0:             # RL
            n.right = rotate_right(n.right)
        return rotate_left(n)
    return n

def insert(n, key):
    if n is None:
        return Node(key)
    if key < n.key:
        n.left = insert(n.left, key)
    elif key > n.key:
        n.right = insert(n.right, key)
    return fix(n)

def shape(n):
    return f"{n.key}({shape(n.left)},{shape(n.right)})" if n and (n.left or n.right) else str(n.key) if n else "-"

for keys in ((30, 20, 10), (10, 20, 30), (30, 10, 20), (10, 30, 20)):
    root = None
    for key in keys:
        root = insert(root, key)
    print(keys, "→", shape(root))
```

```text [আউটপুট]
(30, 20, 10) → 20(10,30)
(10, 20, 30) → 20(10,30)
(30, 10, 20) → 20(10,30)
(10, 30, 20) → 20(10,30)
```

চার রকম কাত, ফল একই সুন্দর tree।

### ৪. আসল পরীক্ষা

```python
root = None
for key in range(1, 1001):
    root = insert(root, key)
print("উচ্চতা:", height(root))
```

```text [আউটপুট]
উচ্চতা: 10
```

সাজানো ১০০০ সংখ্যায় সাধারণ BST-র উচ্চতা হতো ১০০০, এখানে ১০। প্রতি বসানোয় O(log n), আর বসানোর সময় সর্বোচ্চ এক জায়গায় (এক বা দুই) rotation।

### ৫. মোছা

মোছা BST-র মতোই, শুধু ফেরার পথে একই `fix`:

```python
def delete(n, key):
    if n is None:
        return None
    if key < n.key:
        n.left = delete(n.left, key)
    elif key > n.key:
        n.right = delete(n.right, key)
    elif n.left is None or n.right is None:
        return n.left or n.right
    else:
        successor = n.right
        while successor.left:
            successor = successor.left
        n.key = successor.key
        n.right = delete(n.right, successor.key)
    return fix(n)

for key in range(1, 901):
    root = delete(root, key)

def check(n):
    return n is None or (abs(balance(n)) <= 1 and check(n.left) and check(n.right))

print(height(root), check(root))
```

```text [আউটপুট]
7 True
```

### ৬. ভাইয়েরা

| Tree | কোথায় | কেন |
| --- | --- | --- |
| AVL | পড়া বেশি, বদল কম | কড়া ভারসাম্য, সবচেয়ে খাটো |
| Red-Black | Java `TreeMap`, C++ `std::map` | বদলে কম কাজ |
| B-Tree | Database-এর index, ফাইল সিস্টেম | এক node-এ শত শত key, disk কম পড়তে হয় |

বাস্তবে নিজে AVL লিখতে হয় না। কিন্তু "database-এর index এত দ্রুত কেন?" প্রশ্নের উত্তর এখানেই: **ভারসাম্য রাখা tree**।

## বলুন তো, ৩০, ২০, ৪০, ১০, ২৫ আছে (root ৩০)। এবার ৫ বসালে?



::: details উত্তর দেখুন
২০-এর বাঁয়ে ১০, ১০-এর বাঁয়ে ৫। ৩০-এর বাঁ দিক উচ্চতা ৩, ডান দিক ১, পার্থক্য ২ → LL। ডানে ঘোরালে root হয় ২০, আর ২৫ গিয়ে বসে ৩০-এর বাঁয়ে: `20(10(5,-),30(25,40))`।
:::

## সাধারণ ভুল

**১. LR-কে LL ভাবা।** একবার ঘোরালে আবার উল্টো দিকে কাত। আগে সন্তানের balance দেখুন।

**২. height update-এর ক্রম।** আগে নিচে নামা node, তারপর উপরে ওঠাটি।

**৩. Rotation-এ মাঝের subtree হারানো।** `x.right` যায় `y.left`-এ।

## পাঁচ লাইনে সারাংশ

1. Balance factor = বাঁ − ডান, থাকবে −১ থেকে ১।
2. সোজা কাত: এক rotation। ভাঙা কাত: দুই।
3. Rotation inorder ক্রম বদলায় না।
4. উচ্চতা সবসময় O(log n), সব কাজও তা-ই।
5. Database-এ একই ভাবনার B-Tree।

## নিজেকে যাচাই করুন

**১. বসানোর পর কোথা থেকে balance দেখা শুরু?**

::: details উত্তর
নতুন node-এর বাবা থেকে উপরে root পর্যন্ত, recursion ফেরার পথে নিজেই হয়।
:::

**২. AVL থাকতে hash table কেন?**

::: details উত্তর
Hash table গড়ে O(1), কিন্তু ক্রম জানে না। ক্রম না লাগলে সেটিই।
:::

## হাতে-কলমে

উপরের কোড দিয়ে "বলুন তো"-র উত্তর যাচাই করুন।

::: details সমাধান
```python
root = None
for key in (30, 20, 40, 10, 25, 5):
    root = insert(root, key)
print(shape(root))
```

```text [আউটপুট]
20(10(5,-),30(25,40))
```
:::

## একই কোড Java-তে

::: details পুরো AVL tree
```java
class Node {
    int key, height;
    Node left, right;

    Node(int d) {
        key = d;
        height = 1;
    }
}

class AVLTree {
    Node root;

    // Get height of the node
    int height(Node N) {
        if (N == null)
            return 0;
        return N.height;
    }

    // Get larger of two integers
    int max(int a, int b) {
        return (a > b) ? a : b;
    }

    // Right Rotate
    Node rightRotate(Node y) {
        Node x = y.left;
        Node T2 = x.right;

        // Rotation
        x.right = y;
        y.left = T2;

        // Update heights
        y.height = max(height(y.left), height(y.right)) + 1;
        x.height = max(height(x.left), height(x.right)) + 1;

        return x;
    }

    // Left Rotate
    Node leftRotate(Node x) {
        Node y = x.right;
        Node T2 = y.left;

        // Rotation
        y.left = x;
        x.right = T2;

        // Update heights
        x.height = max(height(x.left), height(x.right)) + 1;
        y.height = max(height(y.left), height(y.right)) + 1;

        return y;
    }

    // Get Balance factor
    int getBalance(Node N) {
        if (N == null)
            return 0;
        return height(N.left) - height(N.right);
    }

    Node insert(Node node, int key) {
        // 1. Normal BST insertion
        if (node == null)
            return (new Node(key));

        if (key < node.key)
            node.left = insert(node.left, key);
        else if (key > node.key)
            node.right = insert(node.right, key);
        else // Duplicate keys not allowed
            return node;

        // 2. Update height
        node.height = 1 + max(height(node.left), height(node.right));

        // 3. Get balance factor
        int balance = getBalance(node);

        // 4. If unbalanced, handle 4 cases

        // Left Left Case
        if (balance > 1 && key < node.left.key)
            return rightRotate(node);

        // Right Right Case
        if (balance < -1 && key > node.right.key)
            return leftRotate(node);

        // Left Right Case
        if (balance > 1 && key > node.left.key) {
            node.left = leftRotate(node.left);
            return rightRotate(node);
        }

        // Right Left Case
        if (balance < -1 && key < node.right.key) {
            node.right = rightRotate(node.right);
            return leftRotate(node);
        }

        return node;
    }

    // Print tree (Preorder)
    void preOrder(Node node) {
        if (node != null) {
            System.out.print(node.key + " ");
            preOrder(node.left);
            preOrder(node.right);
        }
    }

    public static void main(String[] args) {
        AVLTree tree = new AVLTree();

        /* Constructing tree given in the above figure */
        tree.root = tree.insert(tree.root, 10);
        tree.root = tree.insert(tree.root, 20);
        tree.root = tree.insert(tree.root, 30);
        tree.root = tree.insert(tree.root, 40);
        tree.root = tree.insert(tree.root, 50);
        tree.root = tree.insert(tree.root, 25);

        /* The constructed AVL Tree would be
             30
            /  \
          20   40
         /  \     \
        10  25    50
        */
        System.out.println("Preorder traversal of constructed tree is : ");
        tree.preOrder(tree.root);
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [1382. Balance a Binary Search Tree](https://leetcode.com/problems/balance-a-binary-search-tree/) (মাঝারি)
- [110. Balanced Binary Tree](https://leetcode.com/problems/balanced-binary-tree/) (সহজ)

## রিভিশন

- সাইকেলের ব্যাগ সরানো কোন কাজের তুলনা?
- LR কাতে কয়টি rotation, কোন ক্রমে?
- ১০০০ সাজানো সংখ্যায় BST আর AVL-এর উচ্চতা?
