# ৪৪. Union-Find ও Minimum Spanning Tree

> **এই অধ্যায় শেষে পারবেন:** "এরা কি একই দলে?" প্রায় O(1)-এ বলতে, আর সবাইকে সবচেয়ে কম খরচে জুড়তে।
>
> **আগে জানা দরকার:** [Graph](./graph-basics), [Heap](./heap-data-structure)

## গল্প দিয়ে শুরু

নতুন স্কুলের প্রথম দিন, কেউ কাউকে চেনে না। দুজনের বন্ধুত্ব হলে তাদের **পুরো দুই দল** এক হয়ে যায়। মাস শেষে প্রশ্ন: "রিনা আর সুমন কি এক দলে?" প্রতি দলের একজন **ক্যাপ্টেন** থাকলে সহজ: দুজনের ক্যাপ্টেন এক হলেই এক দল।

## সহজ করে ভাবুন: ক্যাপ্টেনের ক্যাপ্টেন

প্রত্যেকে মনে রাখে তার উপরে কে। উপরে উঠতে উঠতে যে নিজেই নিজের উপরে, সে ক্যাপ্টেন। দুই দল মিললে এক ক্যাপ্টেন অন্যজনের অধীনে যায়।

## কোডে দেখি

### ১. দুটি ছোট চালাকি

```python
class UnionFind:
    def __init__(self, items):
        self.parent = {item: item for item in items}
        self.size = {item: 1 for item in self.parent}
        self.groups = len(self.parent)

    def find(self, item):
        while self.parent[item] != item:
            self.parent[item] = self.parent[self.parent[item]]     # পথ ছোট করো
            item = self.parent[item]
        return item

    def union(self, a, b):
        a, b = self.find(a), self.find(b)
        if a == b:
            return False
        if self.size[a] < self.size[b]:
            a, b = b, a
        self.parent[b] = a                                         # ছোট দল বড়র অধীনে
        self.size[a] += self.size[b]
        self.groups -= 1
        return True

school = UnionFind(["রিনা", "করিম", "মিতা", "সুমন", "জয়"])
print(school.union("রিনা", "করিম"), school.union("মিতা", "সুমন"), school.union("করিম", "সুমন"))
print(school.find("রিনা") == school.find("মিতা"), school.find("রিনা") == school.find("জয়"), school.groups)
print(school.union("রিনা", "সুমন"))
```

```text [আউটপুট]
True True True
True False 2
False
```

- **Path compression:** উপরে ওঠার পথে সবাইকে ক্যাপ্টেনের কাছে টেনে আনা
- **Union by size:** ছোট দল বড়র নিচে, তাই গাছ লম্বা হয় না

দুটো মিলে প্রতি কাজ গড়ে **প্রায় O(1)** (আসলে O(α(n)), আর বাস্তবের যেকোনো n-এ α ≤ ৪)।

শেষের `False`-টি সোনার খনি: একই দলের দুজনকে আবার জুড়তে গেলে মানে **চক্র**।

### ২. BFS থাকতে কেন?

| | BFS/DFS | Union-Find |
| --- | --- | --- |
| একবারের graph, সব টুকরো | O(V + E), সহজ | চলে |
| edge **একটি একটি করে আসছে**, মাঝে মাঝে প্রশ্ন | প্রতিবার নতুন করে | প্রতিবার প্রায় O(1) |
| পথটি কী | বলে | বলে না |
| edge মোছা | চলে | পারে না |

### ৩. Minimum Spanning Tree

ছয় গ্রামে বিদ্যুৎ, সবাই যুক্ত হবে, তারের খরচ সবচেয়ে কম, কোনো চক্র নয়। **Kruskal:** সবচেয়ে সস্তা তার আগে, চক্র হলে বাদ।

```python
def kruskal(nodes, edges):
    groups, chosen, total = UnionFind(nodes), [], 0
    for cost, a, b in sorted(edges):
        if groups.union(a, b):
            chosen.append((a, b, cost))
            total += cost
    return (total, chosen) if groups.groups == 1 else None

wires = [(4, "A", "B"), (2, "A", "C"), (1, "B", "C"), (5, "B", "D"), (8, "C", "D"), (3, "D", "E"), (7, "C", "E")]
print(kruskal("ABCDE", wires))
```

```text [আউটপুট]
(11, [('B', 'C', 1), ('A', 'C', 2), ('D', 'E', 3), ('B', 'D', 5)])
```

```mermaid
graph LR
    A -- "2 ✓" --- C
    B -- "1 ✓" --- C
    A -. "4" .- B
    B -- "5 ✓" --- D
    D -- "3 ✓" --- E
    C -. "7" .- E
    C -. "8" .- D
```

A–B (৪) বাদ, কারণ A আর B ততক্ষণে C হয়ে যুক্ত। n node-এ ঠিক n − ১ তার। সময় O(E log E), সাজানোতেই বেশি।

### ৪. Prim: এক জায়গা থেকে বেড়ে ওঠা

```python
import heapq

def prim(graph, start):
    joined, heap, total = set(), [(0, start)], 0
    while heap:
        cost, node = heapq.heappop(heap)
        if node in joined:
            continue
        joined.add(node)
        total += cost
        for neighbour, price in graph[node]:
            if neighbour not in joined:
                heapq.heappush(heap, (price, neighbour))
    return total if len(joined) == len(graph) else None

graph = {node: [] for node in "ABCDE"}
for cost, a, b in wires:
    graph[a].append((b, cost))
    graph[b].append((a, cost))
print(prim(graph, "A"))
```

```text [আউটপুট]
11
```

দেখতে [Dijkstra](./shortest-path)-র মতো, পার্থক্য একটিই: heap-এ **শুরু থেকে মোট দূরত্ব** নয়, শুধু **শেষ তারের দাম**।

## বলুন তো, MST-তে A থেকে E-র পথই কি সবচেয়ে ছোট পথ?



::: details উত্তর দেখুন
না। MST-তে A→C→B→D→E = ২ + ১ + ৫ + ৩ = ১১, অথচ A→C→E = ২ + ৭ = ৯। MST **মোট** তার কমায়, দুজনের মধ্যের পথ নয়।
:::

## সাধারণ ভুল

**১. `parent[a] == parent[b]` মেলানো।** ক্যাপ্টেন মেলাতে হয়: `find(a) == find(b)`।

**২. `union`-এ সরাসরি `parent[a] = b`।** শুধু a সরে, তার দল রয়ে যায়। দুই **ক্যাপ্টেনকে** জুড়ুন।

**৩. MST আর shortest path গুলিয়ে ফেলা।** একটি পুরো নেটওয়ার্ক সস্তা করে, অন্যটি একটি যাত্রা।

## পাঁচ লাইনে সারাংশ

1. Union-Find: প্রতি দলের এক ক্যাপ্টেন।
2. পথ ছোট করা + ছোটকে বড়র নিচে = প্রায় O(1)।
3. একই দলে `union` মানে চক্র।
4. Kruskal: সস্তা edge আগে, চক্র বাদ।
5. MST মোট খরচ কমায়, দুজনের পথ নয়।

## নিজেকে যাচাই করুন

**১. Kruskal না Prim?**

::: details উত্তর
Edge কম হলে বা তালিকা হাতে থাকলে Kruskal, ঘন graph-এ Prim।
:::

**২. MST কি একটিই?**

::: details উত্তর
সব দাম আলাদা হলে একটিই। সমান দাম থাকলে একাধিক হতে পারে, মোট খরচ একই।
:::

## হাতে-কলমে

একটি tree-তে কেউ ভুল করে একটি বাড়তি edge দিয়েছে। কোনটি বাদ দিলে আবার tree হয় (একাধিক হলে তালিকার শেষেরটি)?

::: details সমাধান
```python
def redundant(edges):
    groups = UnionFind({node for edge in edges for node in edge})
    for a, b in edges:
        if not groups.union(a, b):
            return a, b
    return None

print(redundant([(1, 2), (1, 3), (2, 3)]), redundant([(1, 2), (2, 3), (3, 4), (1, 4), (1, 5)]))
```

```text [আউটপুট]
(2, 3) (1, 4)
```
যে edge প্রথম চক্র বানায়, সেটিই চক্রের মধ্যে তালিকার শেষ edge।
:::

## একই কোড Java-তে

::: details Union-Find
```java
class UnionFind {
    private final int[] parent, size;
    int groups;

    UnionFind(int n) {
        parent = new int[n];
        size = new int[n];
        groups = n;
        for (int i = 0; i < n; i++) {
            parent[i] = i;
            size[i] = 1;
        }
    }

    int find(int x) {
        while (parent[x] != x) {
            parent[x] = parent[parent[x]];
            x = parent[x];
        }
        return x;
    }

    boolean union(int a, int b) {
        a = find(a);
        b = find(b);
        if (a == b) return false;
        if (size[a] < size[b]) { int t = a; a = b; b = t; }
        parent[b] = a;
        size[a] += size[b];
        groups--;
        return true;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [547. Number of Provinces](https://leetcode.com/problems/number-of-provinces/) (মাঝারি)
- [684. Redundant Connection](https://leetcode.com/problems/redundant-connection/) (মাঝারি)
- [721. Accounts Merge](https://leetcode.com/problems/accounts-merge/) (মাঝারি)
- [1584. Min Cost to Connect All Points](https://leetcode.com/problems/min-cost-to-connect-all-points/) (মাঝারি)

## রিভিশন

- স্কুলের গল্পে "একই দল" কীভাবে জানা যায়?
- Kruskal কোন তারটি বাদ দেয়?
- Prim আর Dijkstra-র একমাত্র পার্থক্য?
