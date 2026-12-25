# ৪০. Graph: সম্পর্কের জাল

> **এই অধ্যায় শেষে পারবেন:** রাস্তা, বন্ধুত্ব বা নির্ভরতার মতো সমস্যাকে graph বানিয়ে কোডে রাখতে, আর ঠিক রূপটি বাছতে।
>
> **আগে জানা দরকার:** [Tree](./tree-basics), [ডিকশনারি](/python/dictionaries)

## গল্প দিয়ে শুরু

Facebook-এ "আপনি হয়তো চেনেন" দেখায়, Google Maps রাস্তা দেখায়, `pip install` আগে কোন library লাগবে বের করে। তিনটি আলাদা কোম্পানির আলাদা সমস্যা, অথচ ভেতরে একই জিনিস: কিছু **বিন্দু**, আর তাদের মধ্যে **সংযোগ**।

## সহজ করে ভাবুন: শহর আর রাস্তা

- **Vertex (node):** শহর
- **Edge:** রাস্তা
- **Weighted:** রাস্তার গায়ে দূরত্ব লেখা
- **Directed:** একমুখী রাস্তা (Instagram-এর follow)। দুমুখী হলে **undirected** (Facebook-এর বন্ধুত্ব)
- **Degree:** এক শহরে কয়টি রাস্তা
- **Cycle:** ঘুরে আবার শুরুতে ফেরার পথ

```mermaid
graph LR
    D["ঢাকা"] --- C["কুমিল্লা"]
    D --- M["ময়মনসিংহ"]
    C --- F["ফেনী"]
    F --- G["চট্টগ্রাম"]
    C --- G
```

Tree আসলে বিশেষ graph: চক্র নেই, আর সবাই যুক্ত। Graph-এ দুটোরই গ্যারান্টি নেই, তাই **"এখানে আগে এসেছি কি?"** মনে রাখতেই হয়।

## কোডে দেখি

### ১. Adjacency list: সবচেয়ে বেশি ব্যবহৃত

প্রতিটি node-এর প্রতিবেশীদের তালিকা:

```python
def build(edges, directed=False):
    graph = {node: [] for edge in edges for node in edge}
    for a, b in edges:
        graph[a].append(b)
        if not directed:
            graph[b].append(a)
    return graph

roads = [("ঢাকা", "কুমিল্লা"), ("ঢাকা", "ময়মনসিংহ"), ("কুমিল্লা", "ফেনী"),
         ("ফেনী", "চট্টগ্রাম"), ("কুমিল্লা", "চট্টগ্রাম")]
graph = build(roads)
for city, neighbours in graph.items():
    print(city, "→", ", ".join(neighbours))
```

```text [আউটপুট]
ঢাকা → কুমিল্লা, ময়মনসিংহ
কুমিল্লা → ঢাকা, ফেনী, চট্টগ্রাম
ময়মনসিংহ → ঢাকা
ফেনী → কুমিল্লা, চট্টগ্রাম
চট্টগ্রাম → ফেনী, কুমিল্লা
```

প্রথম লাইনে সব node আগেই বসিয়ে নিই, যাতে একমুখী graph-এ যার বেরোনোর রাস্তা নেই সেও তালিকায় থাকে।

### ২. Adjacency matrix

```python
names = list(graph)
index = {name: i for i, name in enumerate(names)}
matrix = [[0] * len(names) for _ in names]
for a, b in roads:
    matrix[index[a]][index[b]] = matrix[index[b]][index[a]] = 1
for row in matrix:
    print(row)
```

```text [আউটপুট]
[0, 1, 1, 0, 0]
[1, 0, 0, 1, 1]
[1, 0, 0, 0, 0]
[0, 1, 0, 0, 1]
[0, 1, 0, 1, 0]
```

| | List | Matrix |
| --- | --- | --- |
| জায়গা | O(V + E) | O(V²) |
| "a–b রাস্তা আছে?" | O(a-র degree) | **O(1)** |
| সব প্রতিবেশী দেখা | **O(degree)** | O(V) |
| কখন | রাস্তা কম (বেশিরভাগ বাস্তব graph) | ছোট বা খুব ঘন graph |

V মানে node-এর সংখ্যা, E মানে edge-এর। ১০ লাখ মানুষের matrix-এ লাগত ১ লাখ কোটি ঘর!

### ৩. ওজনসহ

```python
from collections import defaultdict

def build_weighted(edges):
    graph = defaultdict(list)
    for a, b, cost in edges:
        graph[a].append((b, cost))
        graph[b].append((a, cost))
    return dict(graph)

print(build_weighted([("ক", "খ", 5), ("খ", "গ", 2)]))
```

```text [আউটপুট]
{'ক': [('খ', 5)], 'খ': [('ক', 5), ('গ', 2)], 'গ': [('খ', 2)]}
```

### ৪. লুকানো graph

অনেক প্রশ্নে "graph" শব্দটিই থাকে না:

| সমস্যা | Node | Edge |
| --- | --- | --- |
| গোলকধাঁধা, মানচিত্র | প্রতিটি ঘর | পাশের খোলা ঘর |
| কোর্সের পূর্বশর্ত | কোর্স | "আগে এটি লাগবে" |
| এক অক্ষর বদলে শব্দ | শব্দ | এক অক্ষর আলাদা |
| মুদ্রা বিনিময় | মুদ্রা | হার |

```python
def grid_neighbours(grid, r, c):
    for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
        if 0 <= nr < len(grid) and 0 <= nc < len(grid[0]) and grid[nr][nc] != "#":
            yield nr, nc

print(list(grid_neighbours(["..#", ".#.", "..."], 0, 0)))
```

```text [আউটপুট]
[(1, 0), (0, 1)]
```

Graph আলাদা করে বানানোরই দরকার নেই, প্রতিবেশী চাইলে তখনই হিসাব।

## বলুন তো, ৫ জনের সবাই সবার বন্ধু হলে কয়টি edge?



::: details উত্তর দেখুন
৫ × ৪ ÷ ২ = ১০। n জনে সর্বোচ্চ n(n−1)/2, তাই E সর্বোচ্চ O(V²)। দুমুখী graph-এ সব degree যোগ করলে সবসময় ২E, কারণ প্রতি edge দুই মাথায় একবার করে গোনা হয়।
:::

## সাধারণ ভুল

**১. দুমুখী edge এক দিকে লেখা।** `graph[b].append(a)` ভুলে গেলে "রাস্তা নেই" দেখাবে, অথচ আছে।

**২. একা node হারানো।** শুধু edge থেকে graph বানালে বন্ধুহীন মানুষটি বাদ পড়ে। node-এর তালিকা থাকলে আগে সবাইকে বসান।

**৩. খুঁজতে গিয়ে `defaultdict`-এ নতুন key।** `graph["নেই"]` পড়লেই key তৈরি হয়। পড়ার সময় `.get(x, [])`।

## পাঁচ লাইনে সারাংশ

1. Graph মানে node আর edge।
2. Directed না undirected, weighted না unweighted, আগে ঠিক করুন।
3. সাধারণত adjacency list, O(V + E)।
4. চক্র থাকতে পারে, তাই visited লাগে।
5. অনেক প্রশ্নে graph লুকিয়ে থাকে, চিনে নিন।

## নিজেকে যাচাই করুন

**১. ওয়েবসাইটের link কোন ধরনের graph?**

::: details উত্তর
Directed: A থেকে B-তে link থাকলেই B থেকে A-তে থাকবে এমন নয়।
:::

**২. V টি node-এর tree-তে কয়টি edge?**

::: details উত্তর
V − ১।
:::

## হাতে-কলমে

Directed graph-এ প্রতিটি node-এ কয়টি তীর **ঢুকেছে** (in-degree) গুনুন।

::: details সমাধান
```python
from collections import Counter

def in_degrees(nodes, edges):
    counts = Counter(b for _, b in edges)
    return {node: counts[node] for node in nodes}

print(in_degrees("ABC", [("A", "B"), ("A", "C"), ("B", "C")]))
```

```text [আউটপুট]
{'A': 0, 'B': 1, 'C': 2}
```
A-তে শূন্য, মানে সে কারও উপর নির্ভর করে না। [Topological Sort](./topological-sort)-এ এটিই শুরু।
:::

## LeetCode-এ অনুশীলন

- [997. Find the Town Judge](https://leetcode.com/problems/find-the-town-judge/) (সহজ)
- [1791. Find Center of Star Graph](https://leetcode.com/problems/find-center-of-star-graph/) (সহজ)

## রিভিশন

- Follow আর বন্ধুত্ব কোন কোন ধরনের edge?
- List আর matrix-এর জায়গা কত?
- একটি লুকানো graph-এর উদাহরণ দিন।
