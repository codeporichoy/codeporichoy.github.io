# ৪২. Topological Sort: আগে কোনটি?

> **এই অধ্যায় শেষে পারবেন:** একে অন্যের উপর নির্ভরশীল কাজের ঠিক ক্রম বের করতে, আর অসম্ভব হলে (চক্র) ধরে ফেলতে।
>
> **আগে জানা দরকার:** [BFS ও DFS](./graph-traversal)

## গল্প দিয়ে শুরু

সকালে তৈরি হচ্ছেন। মোজা না পরে জুতা নয়, শার্ট না পরে টাই নয়। কিন্তু আগে মোজা না শার্ট? যেকোনোটি। আর যদি কেউ বলে "টাই-এর আগে কোট, কোটের আগে টাই"? তাহলে সারাজীবন ঘরেই থাকবেন। `npm install`, Makefile, বিশ্ববিদ্যালয়ের কোর্স, সবই এই সকালের গল্প।

## সহজ করে ভাবুন: যার কোনো বাধা নেই, সে আগে

```mermaid
graph LR
    A["মোজা"] --> B["জুতা"]
    C["প্যান্ট"] --> B
    C --> D["বেল্ট"]
    E["শার্ট"] --> F["টাই"]
    F --> G["কোট"]
    D --> G
```

তীর মানে "আগে লাগবে"। যার দিকে কোনো তীর আসেনি (in-degree শূন্য) সে এখনই করা যায়। করা হলে তার তীরগুলো মুছুন, নতুন কেউ মুক্ত হবে।

## কোডে দেখি

### ১. Kahn-এর পদ্ধতি (BFS)

```python
from collections import deque

def order(tasks, rules):
    after = {task: [] for task in tasks}
    waiting = {task: 0 for task in tasks}
    for first, then in rules:
        after[first].append(then)
        waiting[then] += 1

    ready = deque(task for task in tasks if waiting[task] == 0)
    result = []
    while ready:
        task = ready.popleft()
        result.append(task)
        for follower in after[task]:
            waiting[follower] -= 1
            if waiting[follower] == 0:
                ready.append(follower)
    return result if len(result) == len(tasks) else None

tasks = ["মোজা", "প্যান্ট", "শার্ট", "জুতা", "বেল্ট", "টাই", "কোট"]
rules = [("মোজা", "জুতা"), ("প্যান্ট", "জুতা"), ("প্যান্ট", "বেল্ট"),
         ("শার্ট", "টাই"), ("টাই", "কোট"), ("বেল্ট", "কোট")]
print(order(tasks, rules))
print(order(["টাই", "কোট"], [("টাই", "কোট"), ("কোট", "টাই")]))
```

```text [আউটপুট]
['মোজা', 'প্যান্ট', 'শার্ট', 'জুতা', 'বেল্ট', 'টাই', 'কোট']
None
```

শেষে সবাই তালিকায় না এলে বাকিরা চক্রে আটকে আছে। **চক্র ধরা বিনামূল্যে।** সময় O(V + E)।

### ২. DFS দিয়ে

যার পরে আর কিছু নেই সে আগে শেষ হয়। তাই শেষ হওয়ার ক্রম উল্টালেই উত্তর:

```python
def order_dfs(tasks, rules):
    after = {task: [] for task in tasks}
    for first, then in rules:
        after[first].append(then)
    state, result = {}, []

    def visit(task):
        if state.get(task) == "চলছে":
            raise ValueError("চক্র আছে")
        if task in state:
            return
        state[task] = "চলছে"
        for follower in after[task]:
            visit(follower)
        state[task] = "শেষ"
        result.append(task)

    for task in tasks:
        visit(task)
    return result[::-1]

print(order_dfs(tasks, rules))
```

```text [আউটপুট]
['শার্ট', 'টাই', 'প্যান্ট', 'বেল্ট', 'কোট', 'মোজা', 'জুতা']
```

ক্রমটি আলাদা, কিন্তু এটিও ঠিক। Topological ক্রম **একাধিক** হতে পারে।

### ৩. একসাথে করলে কয় ধাপ?

অনেকজন মিলে করলে প্রতি "ঢেউয়ে" মুক্ত সব কাজ একসাথে:

```python
def rounds(tasks, rules):
    level = {}
    for task in order(tasks, rules):
        level[task] = 1 + max((level[a] for a, b in rules if b == task), default=0)
    result = {}
    for task, n in level.items():
        result.setdefault(n, []).append(task)
    return result

print(rounds(tasks, rules))
```

```text [আউটপুট]
{1: ['মোজা', 'প্যান্ট', 'শার্ট'], 2: ['জুতা', 'বেল্ট', 'টাই'], 3: ['কোট']}
```

শেষ সংখ্যাটিই সবচেয়ে কম সময়। CI pipeline এভাবেই ধাপ সাজায়।

### ৪. তৈরি জিনিস

```python
from graphlib import TopologicalSorter, CycleError

needs = {"app": {"api", "ui"}, "api": {"db"}, "ui": set(), "db": set()}
print(list(TopologicalSorter(needs).static_order())[-1])
try:
    list(TopologicalSorter({"ক": {"খ"}, "খ": {"ক"}}).static_order())
except CycleError:
    print("চক্র!")
```

```text [আউটপুট]
app
চক্র!
```

এখানে dict-এর মানে উল্টো: **কার কী কী আগে লাগবে**।

## বলুন তো, এই নিয়মে `জুতা` কি `বেল্ট`-এর আগে হতে পারে?



::: details উত্তর দেখুন
পারে। দুজনের মধ্যে কোনো পথ নেই, তাই কে আগে তাতে কিছু যায় আসে না। শুধু পথ থাকলেই ক্রম বাঁধা।
:::

## সাধারণ ভুল

**১. তীরের দিক উল্টানো।** "B করতে A লাগে" মানে `A → B`। প্রশ্নে `[কোর্স, পূর্বশর্ত]` দেওয়া থাকলে সাবধান।

**২. চক্র পরীক্ষা না করা।** অর্ধেক তালিকা ফেরত যাবে, কেউ বুঝবে না।

**৩. দুমুখী graph-এ চালানো।** অর্থহীন, প্রতিটি edge-ই একটি চক্র।

## পাঁচ লাইনে সারাংশ

1. নির্ভরতার ক্রম মানে topological sort।
2. In-degree শূন্য যার, সে আগে।
3. সবাই না বেরোলে চক্র আছে।
4. DFS-এ শেষ হওয়ার ক্রম উল্টালেও হয়।
5. Python-এ `graphlib.TopologicalSorter`।

## নিজেকে যাচাই করুন

**১. কোন graph-এ topological ক্রম আছে?**

::: details উত্তর
একমুখী ও চক্রহীন হলে, যাকে বলে **DAG** (directed acyclic graph)।
:::

**২. ক্রমটি ঠিক একটিই কখন?**

::: details উত্তর
প্রতি ধাপে `ready`-তে ঠিক একজন থাকলে।
:::

## হাতে-কলমে

কোর্সের সংখ্যা n (০ থেকে n−১) ও `[কোর্স, পূর্বশর্ত]` তালিকা থেকে বলুন সব কোর্স শেষ করা যাবে কি না।

::: details সমাধান
```python
def can_finish(n, prerequisites):
    return order(range(n), [(before, course) for course, before in prerequisites]) is not None

print(can_finish(3, [[1, 0], [2, 1]]), can_finish(2, [[1, 0], [0, 1]]))
```

```text [আউটপুট]
True False
```
:::

## একই কোড Java-তে

::: details Kahn-এর পদ্ধতি
```java
class CourseOrder {
    static int[] order(int n, int[][] prerequisites) {
        List<List<Integer>> after = new ArrayList<>();
        for (int i = 0; i < n; i++) after.add(new ArrayList<>());
        int[] waiting = new int[n];
        for (int[] rule : prerequisites) {      // rule = {কোর্স, পূর্বশর্ত}
            after.get(rule[1]).add(rule[0]);
            waiting[rule[0]]++;
        }
        Deque<Integer> ready = new ArrayDeque<>();
        for (int i = 0; i < n; i++) if (waiting[i] == 0) ready.add(i);
        int[] result = new int[n];
        int done = 0;
        while (!ready.isEmpty()) {
            int course = ready.poll();
            result[done++] = course;
            for (int next : after.get(course))
                if (--waiting[next] == 0) ready.add(next);
        }
        return done == n ? result : new int[0];
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [207. Course Schedule](https://leetcode.com/problems/course-schedule/) (মাঝারি)
- [210. Course Schedule II](https://leetcode.com/problems/course-schedule-ii/) (মাঝারি)
- [802. Find Eventual Safe States](https://leetcode.com/problems/find-eventual-safe-states/) (মাঝারি)

## রিভিশন

- সকালের গল্পে in-degree শূন্য কারা?
- চক্র কীভাবে ধরা পড়ে?
- একাধিক ঠিক ক্রম কেন সম্ভব?
