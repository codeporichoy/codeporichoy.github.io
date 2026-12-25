# 🛠 Part 7: Project ও Revision

রাস্তা, নির্ভরতা, দল, নেটওয়ার্ক, সব এখন graph।

## প্রজেক্ট: Metro-র যাত্রী সহায়ক

স্টেশন ও মাঝের মিনিট দেওয়া আছে। বানান:

1. সবচেয়ে কম **সময়ের** পথ
2. সবচেয়ে কম **স্টেশনের** পথ
3. কোনো স্টেশন বন্ধ হলে পথ আছে কি না

::: details একটি সমাধান
```python
import heapq

class Metro:
    def __init__(self, lines):
        self.graph = {}
        for a, b, minutes in lines:
            self.graph.setdefault(a, {})[b] = minutes
            self.graph.setdefault(b, {})[a] = minutes

    def route(self, start, goal, cost=lambda minutes: minutes, closed=()):
        heap, done = [(0, start, (start,))], set(closed)
        while heap:
            total, station, path = heapq.heappop(heap)
            if station == goal:
                return total, " → ".join(path)
            if station in done:
                continue
            done.add(station)
            for neighbour, minutes in self.graph[station].items():
                if neighbour not in done:
                    heapq.heappush(heap, (total + cost(minutes), neighbour, path + (neighbour,)))
        return None

metro = Metro([("Uttara", "Pallabi", 9), ("Pallabi", "Mirpur", 4), ("Mirpur", "Farmgate", 8),
               ("Farmgate", "Motijheel", 10), ("Uttara", "Badda", 12), ("Badda", "Motijheel", 25)])
print("সময়:", metro.route("Uttara", "Motijheel"))
print("স্টেশন:", metro.route("Uttara", "Motijheel", cost=lambda minutes: 1))
print("Mirpur বন্ধ:", metro.route("Uttara", "Motijheel", closed=["Mirpur"]))
print("দুটোই বন্ধ:", metro.route("Uttara", "Motijheel", closed=["Mirpur", "Badda"]))
```

```text [আউটপুট]
সময়: (31, 'Uttara → Pallabi → Mirpur → Farmgate → Motijheel')
স্টেশন: (2, 'Uttara → Badda → Motijheel')
Mirpur বন্ধ: (37, 'Uttara → Badda → Motijheel')
দুটোই বন্ধ: None
```

একই Dijkstra, শুধু `cost` বদলে দুই রকম প্রশ্ন। (স্টেশন ও সময় শেখার জন্য বানানো, আসল মেট্রোর নয়।)
:::

**আরও এগোতে:** লাইন বদলালে বাড়তি ৫ মিনিট ধরুন। ইঙ্গিত: node হবে `(স্টেশন, লাইন)`।

## মিশ্র প্রশ্ন

**১. প্যাকেজ install-এর ক্রম?**

::: details উত্তর
[Topological sort](./topological-sort)।
:::

**২. দাবার ঘোড়া সবচেয়ে কম কয় চালে ওই ঘরে?**

::: details উত্তর
BFS: প্রতিটি ঘর node, প্রতিটি চাল edge, ওজন নেই। ([BFS ও DFS](./graph-traversal))
:::

**৩. বন্ধুত্ব একে একে যোগ হচ্ছে, যেকোনো সময় প্রশ্ন "কয়টি দল?"**

::: details উত্তর
[Union-Find](./union-find-mst), `groups`।
:::

**৪. মুদ্রা বিনিময়ে ঘুরে এসে লাভ সম্ভব কি না?**

::: details উত্তর
ঋণাত্মক চক্র খোঁজা, হারের −log নিয়ে Bellman–Ford। ([সবচেয়ে ছোট পথ](./shortest-path))
:::

**৫. BFS ঘুরছে তো ঘুরছেই। কী ভুলে গেছেন?**

::: details উত্তর
`visited`।
:::
