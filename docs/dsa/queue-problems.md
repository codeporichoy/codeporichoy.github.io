# ৩১. Queue-এর কৌশল

> **এই অধ্যায় শেষে পারবেন:** জানালার সর্বোচ্চ O(n)-এ বের করতে, আর "ঢেউয়ের মতো ছড়ানো" কাজ queue দিয়ে করতে।
>
> **আগে জানা দরকার:** [Queue ও Deque](./queue-basics), [Sliding Window](./sliding-window)

## গল্প দিয়ে শুরু

ক্রিকেট দলের নির্বাচক প্রতি সপ্তাহে শেষ তিন ম্যাচের সেরা খেলোয়াড় চান। নতুন একজন এসে দারুণ খেললে তার আগের **কম রানের** খেলোয়াড়দের আর কোনো আশা নেই: তারা আগে দল ছাড়বে, আর রানও কম। তাদের খাতা থেকে এখনই কেটে দেওয়া যায়।

## সহজ করে ভাবুন: আশাবাদীদের তালিকা

Deque-এ রাখুন শুধু তাদের, যাদের **এখনো সেরা হওয়ার সুযোগ আছে**। সামনে সবচেয়ে বড়, পেছনে ক্রমে ছোট।

## কোডে দেখি

### ১. জানালার সর্বোচ্চ

```python
from collections import deque

def window_max(items, k):
    hopeful, result = deque(), []
    for i, item in enumerate(items):
        while hopeful and items[hopeful[-1]] <= item:
            hopeful.pop()                      # আর আশা নেই
        hopeful.append(i)
        if hopeful[0] <= i - k:
            hopeful.popleft()                  # জানালা ছেড়ে গেছে
        if i >= k - 1:
            result.append(items[hopeful[0]])
    return result

print(window_max([1, 3, -1, -3, 5, 3, 6, 7], 3))
```

```text [আউটপুট]
[3, 3, 5, 5, 6, 7]
```

প্রতি জানালায় `max()` নিলে O(n × k), এভাবে O(n)।

### ২. চলন্ত লেখায় প্রথম একক অক্ষর

অক্ষর একটি একটি করে আসছে। প্রতিবার: এ পর্যন্ত একবারই এসেছে এমন প্রথম অক্ষর?

```python
def first_unique_stream(text):
    counts, line, result = {}, deque(), []
    for ch in text:
        counts[ch] = counts.get(ch, 0) + 1
        line.append(ch)
        while line and counts[line[0]] > 1:
            line.popleft()
        result.append(line[0] if line else "-")
    return "".join(result)

print(first_unique_stream("aabcb"))
```

```text [আউটপুট]
a-bbc
```

মাঝের বাতিল অক্ষর তখনই সরাই, যখন সে সামনে আসে। একে বলে **lazy deletion**, heap-এও লাগবে।

### ৩. ১ থেকে n, binary-তে

প্রতিটি সংখ্যা দুটি সন্তান দেয়: পেছনে ০, পেছনে ১।

```python
def binary_numbers(n):
    line, result = deque(["1"]), []
    for _ in range(n):
        number = line.popleft()
        result.append(number)
        line.append(number + "0")
        line.append(number + "1")
    return result

print(binary_numbers(6))
```

```text [আউটপুট]
['1', '10', '11', '100', '101', '110']
```

এই "সামনেরটি নাও, তার সন্তানদের পেছনে দাঁড় করাও" ছাঁচটির নাম **BFS**। [Tree](./binary-tree-traversals) আর [graph](./graph-traversal)-এ একই।

### ৪. পচা কমলা: ঢেউ

প্রতি মিনিটে পচা কমলা (২) পাশের তাজাগুলোকে (১) পচায়। কত মিনিটে সব পচবে?

```python
def rotting(grid):
    grid = [row[:] for row in grid]
    rows, cols = len(grid), len(grid[0])
    line = deque((r, c, 0) for r in range(rows) for c in range(cols) if grid[r][c] == 2)
    minute = 0
    while line:
        r, c, minute = line.popleft()
        for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
            if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1:
                grid[nr][nc] = 2
                line.append((nr, nc, minute + 1))
    return -1 if any(1 in row for row in grid) else minute

print(rotting([[2, 1, 1], [1, 1, 0], [0, 1, 1]]), rotting([[2, 0, 1]]))
```

```text [আউটপুট]
4 -1
```

শুরুতেই **সব** পচা কমলা queue-তে। একসাথে কয়েক জায়গা থেকে ঢেউ ছড়ালে এভাবেই, নাম multi-source BFS।

### ৫. পেট্রল পাম্পের গোল রাস্তা

প্রতি পাম্পে পাওয়া তেল আর পরের পাম্প পর্যন্ত লাগা তেল জানা। কোথা থেকে শুরু করলে পুরো ঘোরা যায়?

```python
def start_pump(gas, cost):
    if sum(gas) < sum(cost):
        return -1
    tank = start = 0
    for i in range(len(gas)):
        tank += gas[i] - cost[i]
        if tank < 0:
            start, tank = i + 1, 0
    return start

print(start_pump([1, 2, 3, 4, 5], [3, 4, 5, 1, 2]), start_pump([2, 3], [3, 4]))
```

```text [আউটপুট]
3 -1
```

`start` থেকে `i`-তে এসে তেল ফুরালে মাঝের কোনো পাম্প থেকেও শুরু করে লাভ নেই: সেখানে আমরা অন্তত ০ তেল নিয়ে পৌঁছেছিলাম, খালি শুরু করলে আরও খারাপ। তাই এক লাফে `i + 1`। (Queue দিয়েও হয়, এটি তার সরল রূপ।)

### ৬. একটি queue-তে stack

```python
class StackFromQueue:
    def __init__(self):
        self.line = deque()

    def push(self, item):
        self.line.append(item)
        for _ in range(len(self.line) - 1):
            self.line.append(self.line.popleft())

    def pop(self):
        return self.line.popleft()

s = StackFromQueue()
for x in (1, 2, 3):
    s.push(x)
print(s.pop(), s.pop(), s.pop())
```

```text [আউটপুট]
3 2 1
```

## বলুন তো, আউটপুট কী?

```python
print(window_max([9, 8, 7, 6], 2), window_max([1, 2, 3], 1))
```

::: details উত্তর দেখুন
```text [আউটপুট]
[9, 8, 7] [1, 2, 3]
```

কমতে থাকলে সবাই আশাবাদী, সামনেরজন জানালা ছেড়ে গেলে পরেরজন রাজা।
:::

## সাধারণ ভুল

**১. Deque-এ মান রাখা।** জানালা ছেড়েছে কি না বুঝতে index লাগে।

**২. ঢোকানোর **পরে** "দেখা হয়েছে" না লেখা।** কমলার মতো ঢোকানোর সময়ই চিহ্ন দিন, নইলে একই ঘর বহুবার ঢুকবে।

**৩. মিনিট গুনতে ভুল।** মিনিট queue-র সাথে রাখুন, বা এক স্তর এক স্তর করে ঘুরুন।

## পাঁচ লাইনে সারাংশ

1. জানালার সর্বোচ্চে আশাহীনদের পেছন থেকে বাদ।
2. সামনেরজন সবসময় সেরা।
3. সামনেরটি নাও, সন্তানদের পেছনে দাও: BFS।
4. কয়েক উৎস থেকে ঢেউ: সবাইকে শুরুতেই queue-তে।
5. বাতিল জিনিস সামনে এলে তবেই সরানো: lazy deletion।

## নিজেকে যাচাই করুন

**১. জানালার **সর্বনিম্ন** চাইলে?**

::: details উত্তর
`<=` হবে `>=`।
:::

**২. BFS-এ queue-র বদলে stack নিলে?**

::: details উত্তর
হয়ে যায় DFS: ঢেউ নয়, এক পথে গভীরে।
:::

## হাতে-কলমে

সর্বোচ্চ ও সর্বনিম্নের পার্থক্য `limit`-এর বেশি নয়, এমন সবচেয়ে লম্বা টানা অংশের মাপ বের করুন (দুটি deque)।

::: details সমাধান
```python
def longest_calm(items, limit):
    highs, lows, left, best = deque(), deque(), 0, 0
    for right, item in enumerate(items):
        while highs and items[highs[-1]] <= item:
            highs.pop()
        while lows and items[lows[-1]] >= item:
            lows.pop()
        highs.append(right)
        lows.append(right)
        while items[highs[0]] - items[lows[0]] > limit:
            left += 1
            if highs[0] < left:
                highs.popleft()
            if lows[0] < left:
                lows.popleft()
        best = max(best, right - left + 1)
    return best

print(longest_calm([10, 1, 2, 4, 7, 2], 5))
```

```text [আউটপুট]
4
```
`[2, 4, 7, 2]`: পার্থক্য ৫, মাপ ৪।
:::

## একই কোড Java-তে

::: details queue দিয়ে stack
```java
class MyStack {
    Queue<Integer> q1 = new LinkedList<>(), q2 = new LinkedList<>();
    void push(int x) {
        q2.add(x);
        while (!q1.isEmpty()) q2.add(q1.remove());
        Queue<Integer> temp = q1; q1 = q2; q2 = temp;
    }
    int pop() { return q1.remove(); }
}
```
:::

::: details binary সংখ্যা
```java
public void generateBinary(int n) {
    Queue<String> q = new LinkedList<>();
    q.add("1");
    while (n-- > 0) {
        String s1 = q.remove();
        System.out.println(s1);
        q.add(s1 + "0");
        q.add(s1 + "1");
    }
}
```
:::

::: details level order
```java
public void levelOrder(Node root) {
    if (root == null) return;
    Queue<Node> q = new LinkedList<>();
    q.add(root);
    while (!q.isEmpty()) {
        Node curr = q.remove();
        System.out.print(curr.data + " ");
        if (curr.left != null) q.add(curr.left);
        if (curr.right != null) q.add(curr.right);
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [239. Sliding Window Maximum](https://leetcode.com/problems/sliding-window-maximum/) (কঠিন)
- [994. Rotting Oranges](https://leetcode.com/problems/rotting-oranges/) (মাঝারি)
- [134. Gas Station](https://leetcode.com/problems/gas-station/) (মাঝারি)
- [225. Implement Stack using Queues](https://leetcode.com/problems/implement-stack-using-queues/) (সহজ)

## রিভিশন

- নির্বাচকের খাতা থেকে কাদের কাটা যায়, কেন?
- Multi-source BFS-এ শুরুটা কেমন?
- পেট্রল পাম্পে এক লাফে `i + 1` কেন?
