# ৪৩. সবচেয়ে ছোট পথ: Dijkstra ও বন্ধুরা

> **এই অধ্যায় শেষে পারবেন:** ওজনওয়ালা রাস্তায় সবচেয়ে কম খরচের পথ বের করতে, আর চার algorithm-এর মধ্যে ঠিকটি বাছতে।
>
> **আগে জানা দরকার:** [BFS](./graph-traversal), [Heap](./heap-data-structure)

## গল্প দিয়ে শুরু

অফিস থেকে বাড়ি: সোজা রাস্তায় এক মোড়, কিন্তু জ্যামে ৬০ মিনিট। ঘুরপথে তিন মোড়, তবু ২৫ মিনিট। BFS বলবে সোজা রাস্তা, কারণ সে শুধু **মোড়** গোনে। Google Maps-এর লাগে এমন কেউ, যে **মিনিট** গোনে।

## সহজ করে ভাবুন: পানি ঢালা

শুরুর শহরে পানি ঢালুন, প্রতিটি রাস্তা ওজনের সমান লম্বা পাইপ। পানি যে শহরে **আগে** পৌঁছায়, সেই সময়টিই তার সবচেয়ে ছোট দূরত্ব। Dijkstra ঠিক এই পানির গতিতে চলে: প্রতিবার সবচেয়ে কাছের না-ছোঁয়া শহরটি ধরে।

## কোডে দেখি

### ১. Dijkstra

```python
import heapq

roads = {
    "অফিস": [("বাড়ি", 60), ("মোড়", 5)],
    "মোড়": [("ব্রিজ", 10), ("বাজার", 25)],
    "ব্রিজ": [("বাজার", 5), ("বাড়ি", 10)],
    "বাজার": [("বাড়ি", 5)],
    "বাড়ি": [],
}

def dijkstra(graph, start):
    distance, came_from = {start: 0}, {start: None}
    heap = [(0, start)]
    while heap:
        far, node = heapq.heappop(heap)
        if far > distance[node]:
            continue                            # পুরোনো, বাতিল খবর
        for neighbour, cost in graph[node]:
            new = far + cost
            if new < distance.get(neighbour, float("inf")):
                distance[neighbour], came_from[neighbour] = new, node
                heapq.heappush(heap, (new, neighbour))
    return distance, came_from

distance, came_from = dijkstra(roads, "অফিস")
print(distance)

def path_to(came_from, goal):
    path = []
    while goal is not None:
        path.append(goal)
        goal = came_from[goal]
    return " → ".join(reversed(path))

print(path_to(came_from, "বাড়ি"))
```

```text [আউটপুট]
{'অফিস': 0, 'বাড়ি': 25, 'মোড়': 5, 'ব্রিজ': 15, 'বাজার': 20}
অফিস → মোড় → ব্রিজ → বাড়ি
```

`far > distance[node]` লাইনটি সেই [lazy deletion](./heap-operations-problems): heap-এ একই শহরের পুরোনো, বড় দূরত্ব রয়ে যায়; সামনে এলে ফেলে দিই। সময় **O((V + E) log V)**।

### ২. কেন ঋণাত্মক ওজনে চলে না

Dijkstra ধরে নেয়, "সবচেয়ে কাছেরটিতে আর সস্তায় পৌঁছানো যাবে না"। ঋণাত্মক রাস্তা (যেমন ছাড়, বা লাভ) সেই কথা ভেঙে দেয়। তখন **Bellman–Ford**: সব edge ধরে V − ১ বার চেষ্টা।

```python
def bellman_ford(nodes, edges, start):
    distance = {node: float("inf") for node in nodes}
    distance[start] = 0
    for _ in range(len(nodes) - 1):
        for a, b, cost in edges:
            distance[b] = min(distance[b], distance[a] + cost)
    if any(distance[a] + cost < distance[b] for a, b, cost in edges):
        return None                              # ঋণাত্মক চক্র
    return distance

print(bellman_ford("ABC", [("A", "B", 4), ("A", "C", 5), ("C", "B", -3)], "A"))
print(bellman_ford("AB", [("A", "B", 1), ("B", "A", -2)], "A"))
```

```text [আউটপুট]
{'A': 0, 'B': 2, 'C': 5}
None
```

V − ১ বারই কেন? সবচেয়ে ছোট পথে সর্বোচ্চ V − ১ টি রাস্তা। তারপরও কমলে মানে এমন চক্র আছে যাতে ঘুরলেই খরচ কমে, "সবচেয়ে ছোট" বলে কিছু নেই। সময় O(V × E)।

### ৩. সবার থেকে সবার: Floyd–Warshall

"k-কে মাঝখানে নিলে কি কমে?" প্রতিটি k-র জন্য:

```python
INF = float("inf")

def floyd_warshall(matrix):
    n = len(matrix)
    d = [row[:] for row in matrix]
    for k in range(n):
        for i in range(n):
            for j in range(n):
                d[i][j] = min(d[i][j], d[i][k] + d[k][j])
    return d

print(floyd_warshall([[0, 3, INF], [INF, 0, 1], [2, INF, 0]]))
```

```text [আউটপুট]
[[0, 3, 4], [3, 0, 1], [2, 5, 0]]
```

`k` **সবার বাইরে** থাকতে হবে। O(V³), তাই কয়েকশো node পর্যন্ত।

### ৪. ওজন শুধু ০ আর ১ হলে

Heap-ও লাগে না: ০-র রাস্তায় deque-এর **সামনে**, ১-এর রাস্তায় **পেছনে**। দেয়াল ভাঙার খরচ ১:

```python
from collections import deque

def fewest_walls(grid):
    rows, cols = len(grid), len(grid[0])
    cost, line = {(0, 0): 0}, deque([(0, 0)])
    while line:
        r, c = line.popleft()
        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= nr < rows and 0 <= nc < cols:
                wall = 1 if grid[nr][nc] == "#" else 0
                if cost[r, c] + wall < cost.get((nr, nc), INF):
                    cost[nr, nc] = cost[r, c] + wall
                    line.append((nr, nc)) if wall else line.appendleft((nr, nc))
    return cost[rows - 1, cols - 1]

print(fewest_walls([".#.", "##.", "..."]), fewest_walls(["...", ".#.", "..."]))
```

```text [আউটপুট]
1 0
```

### ৫. কোনটি বাছবেন

| অবস্থা | নিন | সময় |
| --- | --- | --- |
| ওজন নেই | BFS | O(V + E) |
| ওজন ০/১ | 0-1 BFS | O(V + E) |
| ওজন ধনাত্মক | **Dijkstra** | O((V + E) log V) |
| ঋণাত্মক আছে | Bellman–Ford | O(V × E) |
| সবার থেকে সবার, ছোট graph | Floyd–Warshall | O(V³) |
| লক্ষ্য কোন দিকে জানা আছে | A\* | Dijkstra + আন্দাজ |

**A\*** গেম আর মানচিত্রে চলে: heap-এ "এ পর্যন্ত খরচ + লক্ষ্য পর্যন্ত আন্দাজ" রাখে, তাই ভুল দিকে কম হাঁটে। আন্দাজ কখনো আসলের চেয়ে বেশি না হলে উত্তর ঠিক থাকে।

## বলুন তো, Dijkstra কি এখানে ভুল করবে?

```python
print(dijkstra({"A": [("B", 2), ("C", 5)], "B": [("D", 1)], "C": [("B", -4)], "D": []}, "A")[0])
```

::: details উত্তর দেখুন
```text [আউটপুট]
{'A': 0, 'B': 1, 'C': 5, 'D': 2}
```

এই কোডে নয়: B আবার কমলে সে আবার heap-এ ঢোকে, তাই ঠিক উত্তর আসে (B = ১, D = ২)। কিন্তু "একবার বের হলে চূড়ান্ত" ধরে লেখা সাধারণ রূপে D থাকত ৩। আর ঋণাত্মক চক্র থাকলে আমাদের কোডও **কখনো থামত না**। ঋণাত্মক দেখলে Bellman–Ford।
:::

## সাধারণ ভুল

**১. ওজন আছে তবু BFS।** কম মোড় মানে কম সময় নয়।

**২. পুরোনো খবর ফেলে না দেওয়া।** `continue` না থাকলে উত্তর ঠিক, কিন্তু অনেক ধীর।

**৩. Floyd-এ `k` ভেতরে।** উত্তর ভুল আসে, error ছাড়াই।

## পাঁচ লাইনে সারাংশ

1. ওজন নেই: BFS। ধনাত্মক ওজন: Dijkstra।
2. Dijkstra প্রতিবার সবচেয়ে কাছেরটি ধরে, heap দিয়ে।
3. ঋণাত্মক থাকলে Bellman–Ford, চক্রও ধরে।
4. সবার থেকে সবার: Floyd–Warshall, k বাইরে।
5. `came_from` রাখলে পথটিও পাওয়া যায়।

## নিজেকে যাচাই করুন

**১. শুধু একটি গন্তব্য দরকার হলে Dijkstra আগে থামাতে পারি?**

::: details উত্তর
হ্যাঁ, গন্তব্যটি heap থেকে **বেরোলেই**। ঢোকার সময় নয়, তখনো কমতে পারে।
:::

**২. সবচেয়ে **লম্বা** পথ কি একইভাবে?**

::: details উত্তর
না। সাধারণ graph-এ এটি খুব কঠিন সমস্যা। চক্রহীন (DAG) হলে topological ক্রমে সহজ।
:::

## হাতে-কলমে

সংকেত শুরুর node থেকে ছড়ায়। **সবার** কাছে পৌঁছাতে কত সময় লাগে? কেউ না পেলে −১। edge: `(থেকে, কোথায়, সময়)`।

::: details সমাধান
```python
def network_delay(edges, n, start):
    graph = {node: [] for node in range(1, n + 1)}
    for a, b, time in edges:
        graph[a].append((b, time))
    distance, _ = dijkstra(graph, start)
    return max(distance.values()) if len(distance) == n else -1

print(network_delay([(2, 1, 1), (2, 3, 1), (3, 4, 1)], 4, 2), network_delay([(1, 2, 1)], 2, 2))
```

```text [আউটপুট]
2 -1
```
:::

## একই কোড Java-তে

::: details Dijkstra
```java
class ShortestPath {
    // graph.get(a) এর প্রতিটি {b, cost}
    static int[] dijkstra(List<List<int[]>> graph, int start) {
        int[] distance = new int[graph.size()];
        Arrays.fill(distance, Integer.MAX_VALUE);
        distance[start] = 0;
        PriorityQueue<int[]> heap = new PriorityQueue<>((x, y) -> Integer.compare(x[1], y[1]));
        heap.add(new int[]{start, 0});
        while (!heap.isEmpty()) {
            int[] top = heap.poll();
            int node = top[0];
            if (top[1] > distance[node]) continue;
            for (int[] road : graph.get(node)) {
                int far = top[1] + road[1];
                if (far < distance[road[0]]) {
                    distance[road[0]] = far;
                    heap.add(new int[]{road[0], far});
                }
            }
        }
        return distance;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [743. Network Delay Time](https://leetcode.com/problems/network-delay-time/) (মাঝারি)
- [1631. Path With Minimum Effort](https://leetcode.com/problems/path-with-minimum-effort/) (মাঝারি)
- [787. Cheapest Flights Within K Stops](https://leetcode.com/problems/cheapest-flights-within-k-stops/) (মাঝারি)
- [1334. Find the City With the Smallest Number of Neighbors at a Threshold Distance](https://leetcode.com/problems/find-the-city-with-the-smallest-number-of-neighbors-at-a-threshold-distance/) (মাঝারি)

## রিভিশন

- পানি ঢালার তুলনায় heap কী করে?
- ঋণাত্মক রাস্তা Dijkstra-র কোন বিশ্বাস ভাঙে?
- পাঁচটি অবস্থায় কোনটি নেবেন, না দেখে বলুন।
