# ৪১. BFS ও DFS: ঢেউ আর সুড়ঙ্গ

> **এই অধ্যায় শেষে পারবেন:** পুরো graph ঘুরতে, সবচেয়ে কম ধাপের পথ বের করতে, আর দ্বীপ গোনা ও চক্র ধরার মতো প্রশ্ন করতে।
>
> **আগে জানা দরকার:** [Graph](./graph-basics), [Queue](./queue-basics), [Recursion](./recursion-fundamentals)

## গল্প দিয়ে শুরু

পুকুরে ঢিল ছুড়লে ঢেউ গোল হয়ে ছড়ায়: আগে ১ হাত দূরে, তারপর ২ হাত, তারপর ৩। এটি **BFS**। আর গুহায় নামা অভিযাত্রী একটি সুড়ঙ্গ ধরে শেষ মাথা পর্যন্ত যায়, আটকালে শেষ মোড়ে ফিরে অন্যটি ধরে। এটি **DFS**। দুজনেই পুরো জায়গা দেখে, শুধু ক্রম আলাদা।

## সহজ করে ভাবুন: একটি মাত্র পার্থক্য

| | BFS | DFS |
| --- | --- | --- |
| মনে রাখে | [Queue](./queue-basics) | [Stack](./stack-basics) বা recursion |
| চলে | কাছ থেকে দূরে | গভীরে, তারপর ফেরা |
| সেরা কাজ | **সবচেয়ে কম ধাপ** | সব পথ, চক্র, সংযোগ |

দুটোতেই একটি **visited** set, নইলে চক্রে চিরকাল ঘোরা।

## কোডে দেখি

### ১. দুটি হাঁটা

```python
from collections import deque

graph = {"A": ["B", "C"], "B": ["A", "D", "E"], "C": ["A", "F"],
         "D": ["B"], "E": ["B", "F"], "F": ["C", "E"]}

def bfs(graph, start):
    seen, line, order = {start}, deque([start]), []
    while line:
        node = line.popleft()
        order.append(node)
        for neighbour in graph[node]:
            if neighbour not in seen:
                seen.add(neighbour)
                line.append(neighbour)
    return order

def dfs(graph, node, seen=None):
    seen = set() if seen is None else seen
    seen.add(node)
    order = [node]
    for neighbour in graph[node]:
        if neighbour not in seen:
            order += dfs(graph, neighbour, seen)
    return order

print("BFS", bfs(graph, "A"))
print("DFS", dfs(graph, "A"))
```

```text [আউটপুট]
BFS ['A', 'B', 'C', 'D', 'E', 'F']
DFS ['A', 'B', 'D', 'E', 'F', 'C']
```

```mermaid
graph LR
    A --- B
    A --- C
    B --- D
    B --- E
    C --- F
    E --- F
```

দুটোরই সময় **O(V + E)**: প্রতিটি node একবার, প্রতিটি edge সর্বোচ্চ দুবার।

### ২. সবচেয়ে কম ধাপের পথ

প্রত্যেকে মনে রাখুক "কার কাছ থেকে এসেছি":

```python
def shortest_path(graph, start, goal):
    came_from, line = {start: None}, deque([start])
    while line:
        node = line.popleft()
        if node == goal:
            path = []
            while node is not None:
                path.append(node)
                node = came_from[node]
            return path[::-1]
        for neighbour in graph[node]:
            if neighbour not in came_from:
                came_from[neighbour] = node
                line.append(neighbour)
    return None

print(shortest_path(graph, "D", "C"))
```

```text [আউটপুট]
['D', 'B', 'A', 'C']
```

BFS প্রথম যেভাবে পৌঁছায় সেটিই সবচেয়ে কম ধাপ, কারণ কাছেররা আগে শেষ হয়। তবে রাস্তার **দূরত্ব** আলাদা হলে চলবে না, তখন [Dijkstra](./shortest-path)।

### ৩. দ্বীপ গোনা

১ মানে মাটি, ০ মানে পানি। নতুন মাটি পেলে দ্বীপ + ১, আর পুরো দ্বীপটি "দেখা" করে দিন:

```python
def count_islands(grid):
    rows, cols, seen, islands = len(grid), len(grid[0]), set(), 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == "0" or (r, c) in seen:
                continue
            islands += 1
            stack = [(r, c)]
            seen.add((r, c))
            while stack:
                x, y = stack.pop()
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if (0 <= nx < rows and 0 <= ny < cols
                            and grid[nx][ny] == "1" and (nx, ny) not in seen):
                        seen.add((nx, ny))
                        stack.append((nx, ny))
    return islands

print(count_islands(["11000", "11000", "00100", "00011"]))
```

```text [আউটপুট]
3
```

এটি stack দিয়ে DFS। বড় grid-এ recursion করলে `RecursionError` হতে পারে, তাই এভাবে।

### ৪. চক্র আছে?

**দুমুখী:** দেখা কারও কাছে আবার পৌঁছালে, আর সে আমার **বাবা না হলে**, চক্র।

**একমুখী:** শুধু "দেখা" যথেষ্ট নয়। তিন রং: সাদা (দেখিনি), ধূসর (**এই পথেই আছি**), কালো (শেষ)। ধূসরে ফিরলেই চক্র:

```python
def has_cycle(graph):
    state = {}

    def visit(node):
        if state.get(node) == "ধূসর":
            return True
        if state.get(node) == "কালো":
            return False
        state[node] = "ধূসর"
        if any(visit(next_node) for next_node in graph[node]):
            return True
        state[node] = "কালো"
        return False

    return any(visit(node) for node in graph)

print(has_cycle({"A": ["B", "C"], "B": ["C"], "C": []}), has_cycle({"A": ["B"], "B": ["C"], "C": ["A"]}))
```

```text [আউটপুট]
False True
```

প্রথমটিতে C-তে দুই পথে পৌঁছানো যায়, কিন্তু চক্র নেই। কালো রং এই ভুল আটকায়।

### ৫. দুই দলে ভাগ (bipartite)

পাশের জনের উল্টো রং দিতে দিতে চলুন। একই রঙের দুই প্রতিবেশী পেলেই অসম্ভব:

```python
def two_teams(graph):
    team = {}
    for start in graph:
        if start in team:
            continue
        team[start], line = 0, deque([start])
        while line:
            node = line.popleft()
            for rival in graph[node]:
                if rival not in team:
                    team[rival] = 1 - team[node]
                    line.append(rival)
                elif team[rival] == team[node]:
                    return None
    return team

print(two_teams({1: [2, 4], 2: [1, 3], 3: [2, 4], 4: [1, 3]}), two_teams({1: [2, 3], 2: [1, 3], 3: [1, 2]}))
```

```text [আউটপুট]
{1: 0, 2: 1, 4: 1, 3: 0} None
```

বাইরের `for` জরুরি: graph কয়েক টুকরো হলেও সবাইকে ধরে।

## বলুন তো, `seen.add` যদি বের করার সময় করি?

```python
def late_bfs(graph, start):
    seen, line, pushes = set(), deque([start]), 1
    while line:
        node = line.popleft()
        if node in seen:
            continue
        seen.add(node)
        for neighbour in graph[node]:
            if neighbour not in seen:
                line.append(neighbour)
                pushes += 1
    return pushes

full = {i: [j for j in range(50) if j != i] for i in range(50)}
print(late_bfs(full, 0), len(bfs(full, 0)))
```

::: details উত্তর দেখুন
```text [আউটপুট]
1226 50
```

উত্তর ঠিকই আসে, কিন্তু একই node বহুবার queue-তে ঢোকে: ৫০-এর জায়গায় ১২২৬ বার। **ঢোকানোর সময়ই** চিহ্ন দিন।
:::

## সাধারণ ভুল

**১. `visited` না রাখা।** চক্রে চিরকাল।

**২. ওজনওয়ালা রাস্তায় BFS।** কম ধাপ মানেই কম দূরত্ব নয়।

**৩. শুধু এক node থেকে শুরু।** বিচ্ছিন্ন অংশ বাদ পড়ে। সব node ধরে বাইরের লুপ দিন।

## পাঁচ লাইনে সারাংশ

1. BFS queue দিয়ে ঢেউ, DFS stack দিয়ে সুড়ঙ্গ।
2. দুটোই O(V + E), visited লাগবেই।
3. ওজন ছাড়া সবচেয়ে কম ধাপ: BFS।
4. টুকরো গোনা, চক্র, সব পথ: DFS।
5. ঢোকানোর সময় visited চিহ্ন।

## নিজেকে যাচাই করুন

**১. LinkedIn-এর "3rd connection" কোনটি দিয়ে?**

::: details উত্তর
BFS: তৃতীয় ঢেউয়ে যাদের পাওয়া যায়।
:::

**২. Maze-এ কোনো একটি পথ চাই, সবচেয়ে ছোট না হলেও চলে?**

::: details উত্তর
যেকোনোটি। DFS সাধারণত কম মেমরি নেয় যখন পথ চওড়ায় বেশি ছড়ায়।
:::

## হাতে-কলমে

এক অক্ষর করে বদলে `"cat"` থেকে `"dog"`, প্রতিটি মাঝের শব্দ তালিকায় থাকতে হবে। কম ধাপে পথটি বের করুন।

::: details সমাধান
```python
def word_ladder(start, goal, words):
    words, came_from, line = set(words), {start: None}, deque([start])
    while line:
        word = line.popleft()
        if word == goal:
            path = []
            while word:
                path.append(word)
                word = came_from[word]
            return path[::-1]
        for i in range(len(word)):
            for ch in "abcdefghijklmnopqrstuvwxyz":
                candidate = word[:i] + ch + word[i + 1:]
                if candidate in words and candidate not in came_from:
                    came_from[candidate] = word
                    line.append(candidate)
    return None

print(word_ladder("cat", "dog", ["cot", "cog", "dog", "car", "dot"]))
```

```text [আউটপুট]
['cat', 'cot', 'dot', 'dog']
```
একই দৈর্ঘ্যের পথ একাধিক থাকলে (`cot → cog → dog`-ও হয়) যেটি আগে পায় সেটিই দেয়।
:::

## একই কোড Java-তে

::: details BFS ও DFS
```java
class GraphWalk {
    static List<Integer> bfs(List<List<Integer>> graph, int start) {
        boolean[] seen = new boolean[graph.size()];
        List<Integer> order = new ArrayList<>();
        Deque<Integer> line = new ArrayDeque<>();
        seen[start] = true;
        line.add(start);
        while (!line.isEmpty()) {
            int node = line.poll();
            order.add(node);
            for (int next : graph.get(node))
                if (!seen[next]) {
                    seen[next] = true;
                    line.add(next);
                }
        }
        return order;
    }

    static void dfs(List<List<Integer>> graph, int node, boolean[] seen, List<Integer> order) {
        seen[node] = true;
        order.add(node);
        for (int next : graph.get(node))
            if (!seen[next]) dfs(graph, next, seen, order);
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [200. Number of Islands](https://leetcode.com/problems/number-of-islands/) (মাঝারি)
- [733. Flood Fill](https://leetcode.com/problems/flood-fill/) (সহজ)
- [133. Clone Graph](https://leetcode.com/problems/clone-graph/) (মাঝারি)
- [785. Is Graph Bipartite?](https://leetcode.com/problems/is-graph-bipartite/) (মাঝারি)
- [417. Pacific Atlantic Water Flow](https://leetcode.com/problems/pacific-atlantic-water-flow/) (মাঝারি)
- [127. Word Ladder](https://leetcode.com/problems/word-ladder/) (কঠিন)
- [1091. Shortest Path in Binary Matrix](https://leetcode.com/problems/shortest-path-in-binary-matrix/) (মাঝারি)

## রিভিশন

- ঢেউ আর সুড়ঙ্গ, কোনটি কী?
- একমুখী graph-এ তিনটি রং লাগে কেন?
- Visited চিহ্ন কখন দেবেন?
