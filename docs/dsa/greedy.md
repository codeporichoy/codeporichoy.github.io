# ৪৫. Greedy: এখন যা সেরা, তা-ই নাও

> **এই অধ্যায় শেষে পারবেন:** greedy কখন ঠিক উত্তর দেয় আর কখন ঠকায় চিনতে, আর meeting, লাফ ও interval-এর প্রশ্ন করতে।
>
> **আগে জানা দরকার:** [Sort](./merge-quick-sort), [Heap](./heap-data-structure)

## গল্প দিয়ে শুরু

দোকানে ৬৭ টাকা ফেরত দিতে হবে। দোকানি ভাবেন না, হাত চলে: ৫০, ১০, ৫, ২। প্রতিবার **সবচেয়ে বড় যেটি চলে**। কাজ শেষ, চারটি নোট। কিন্তু এমন এক দেশে যান যেখানে নোট ১, ৩ আর ৪-এর। ৬ ফেরত দিতে একই অভ্যাস দেয় ৪ + ১ + ১, তিনটি। অথচ ৩ + ৩ দিলেই দুটি। একই বুদ্ধি, এক জায়গায় ঠিক, আরেক জায়গায় ভুল।

## সহজ করে ভাবুন: পেছনে না তাকানো

Greedy প্রতি ধাপে এই মুহূর্তের সেরাটি নেয়, আর **কখনো ফেরত আসে না**। তাই খুব দ্রুত ও ছোট কোড। দাম একটাই: ঠিক কেন, তা **প্রমাণ বা যুক্তি** লাগবে।

## কোডে দেখি

### ১. ঠিক আর ভুল, পাশাপাশি

```python
def change(amount, notes):
    used = []
    for note in sorted(notes, reverse=True):
        while amount >= note:
            amount -= note
            used.append(note)
    return used

print(change(67, [1, 2, 5, 10, 20, 50]), change(6, [1, 3, 4]))
```

```text [আউটপুট]
[50, 10, 5, 2] [4, 1, 1]
```

দ্বিতীয়টির ঠিক সমাধান [DP](./dp-problems)।

### ২. সবচেয়ে বেশি কয়টি meeting

এক ঘরে যেন ধাক্কা না লাগে। কোনটি আগে নেব: আগে শুরু? ছোট? **আগে শেষ!** যেটি আগে শেষ হয়, সে বাকিদের জন্য সবচেয়ে বেশি সময় রেখে যায়।

```python
def most_meetings(meetings):
    chosen, free_at = [], 0
    for start, end in sorted(meetings, key=lambda m: m[1]):
        if start >= free_at:
            chosen.append((start, end))
            free_at = end
    return chosen

print(most_meetings([(1, 10), (2, 3), (4, 5), (3, 6), (6, 8)]))
```

```text [আউটপুট]
[(2, 3), (4, 5), (6, 8)]
```

**কেন ঠিক (exchange argument):** ধরুন কোনো সেরা সমাধান অন্য meeting দিয়ে শুরু। তার প্রথমটি বদলে আমাদের "আগে শেষ" হওয়াটি বসান। এটি আরও আগে শেষ, তাই পরের কারও সাথে ধাক্কা লাগে না, সংখ্যাও কমে না। মানে আমাদের পছন্দ কখনো খারাপ নয়।

### ৩. Interval মেলানো

```python
def merge(intervals):
    result = []
    for start, end in sorted(intervals):
        if result and start <= result[-1][1]:
            result[-1][1] = max(result[-1][1], end)
        else:
            result.append([start, end])
    return result

print(merge([[1, 3], [8, 10], [2, 6], [15, 18], [9, 9]]))
```

```text [আউটপুট]
[[1, 6], [8, 10], [15, 18]]
```

`max` কেন? `[9, 9]` পুরোটাই `[8, 10]`-এর ভেতরে, `max` না দিলে ১০ কমে ৯ হতো।

### ৪. কয়টি ঘর লাগবে

```python
import heapq

def rooms_needed(meetings):
    ends, most = [], 0
    for start, end in sorted(meetings):
        while ends and ends[0] <= start:
            heapq.heappop(ends)
        heapq.heappush(ends, end)
        most = max(most, len(ends))
    return most

print(rooms_needed([(0, 30), (5, 10), (15, 20), (6, 9)]))
```

```text [আউটপুট]
3
```

Heap-এর চূড়ায় সবচেয়ে আগে খালি হওয়া ঘর।

### ৫. লাফ দিয়ে শেষে

প্রতি ঘরে লেখা সর্বোচ্চ কত ঘর লাফানো যায়। পৌঁছানো যাবে? সবচেয়ে কম কয় লাফে?

```python
def jumps(numbers):
    count = edge = farthest = 0
    for i in range(len(numbers) - 1):
        farthest = max(farthest, i + numbers[i])
        if farthest <= i:
            return None
        if i == edge:
            count, edge = count + 1, farthest
    return count

print(jumps([2, 3, 1, 1, 4]), jumps([3, 2, 1, 0, 4]))
```

```text [আউটপুট]
2 None
```

`edge` হলো এই লাফে যতদূর যাওয়া যায়। সেখানে পৌঁছালে তবেই আরেকটি লাফ, আর ততক্ষণে `farthest` সেরা জায়গাটি জেনে গেছে।

### ৬. Greedy কি চলবে? যাচাই

1. ছোট উদাহরণে **ভাঙার চেষ্টা** করুন (৬ টাকার মতো)
2. না ভাঙলে exchange argument ভাবুন
3. সন্দেহ থাকলে ছোট ইনপুটে সব সম্ভাবনার সাথে মেলান:

```python
from itertools import combinations
import random

def brute(meetings):
    for size in range(len(meetings), 0, -1):
        for group in combinations(sorted(meetings), size):
            if all(a[1] <= b[0] for a, b in zip(group, group[1:])):
                return size
    return 0

random.seed(1)
for _ in range(300):
    sample = [(s, s + random.randint(1, 5)) for s in (random.randint(0, 10) for _ in range(6))]
    assert len(most_meetings(sample)) == brute(sample)
print("৩০০ বার মিলেছে")
```

```text [আউটপুট]
৩০০ বার মিলেছে
```

মেলা প্রমাণ নয়, কিন্তু ভুল হলে প্রায় সবসময় এখানেই ধরা পড়ে।

## বলুন তো, ব্যাগে ৫০ কেজি ধরে। ভাগ করা যায় **না** এমন জিনিস (ওজন, দাম): (১০, ৬০), (২০, ১০০), (৩০, ১২০)। কেজিপ্রতি দাম দেখে greedy নিলে?



::: details উত্তর দেখুন
Greedy নেয় ১০ ও ২০ কেজি (৬ আর ৫ টাকা কেজি): ১৬০ টাকা, ২০ কেজি জায়গা খালি। সেরা ২০ + ৩০ কেজি = ২২০। ভাঙা গেলে (চাল, ডাল) greedy ঠিক, না গেলে [knapsack DP](./dp-problems)।
:::

## সাধারণ ভুল

**১. ভুল জিনিস ধরে সাজানো।** Meeting-এ শুরু বা দৈর্ঘ্য ধরে সাজালে ভুল। `(1, 10), (2, 3), (4, 5)` দিয়ে দেখুন।

**২. যুক্তি ছাড়া ভরসা।** দু-একটি উদাহরণে মিলেছে মানেই ঠিক নয়।

**৩. শেষ আর শুরু সমান হলে?** ৫-এ শেষ, ৫-এ শুরু, ধাক্কা কি? প্রশ্ন পড়ে `<` না `<=` ঠিক করুন।

## পাঁচ লাইনে সারাংশ

1. Greedy এখনকার সেরাটি নেয়, ফিরে তাকায় না।
2. দ্রুত, কিন্তু সবসময় ঠিক নয়।
3. সবচেয়ে বেশি meeting: আগে যেটি শেষ।
4. Interval প্রশ্নে প্রায় সবসময় আগে sort।
5. আগে ভাঙার চেষ্টা, তারপর যুক্তি।

## নিজেকে যাচাই করুন

**১. চেনা কোন algorithm-গুলো greedy?**

::: details উত্তর
Dijkstra, Kruskal, Prim, Huffman coding।
:::

**২. Greedy আর DP-র পার্থক্য এক লাইনে?**

::: details উত্তর
Greedy একটি পথ বেছে এগোয়, DP সব পছন্দ বিচার করে উত্তর মনে রাখে।
:::

## হাতে-কলমে

বাচ্চাদের লোভ `[1, 2, 3]`, বিস্কুটের মাপ `[1, 1, 3]`। বিস্কুট লোভের সমান বা বড় হলে খুশি। সর্বোচ্চ কয়জন খুশি?

::: details সমাধান
```python
def happy_children(greed, cookies):
    greed, happy = sorted(greed), 0
    for cookie in sorted(cookies):
        if happy < len(greed) and cookie >= greed[happy]:
            happy += 1
    return happy

print(happy_children([1, 2, 3], [1, 1, 3]))
```

```text [আউটপুট]
2
```
সবচেয়ে কম লোভীকে সবচেয়ে ছোট চলার মতো বিস্কুটটি দিন, বড়টি বাঁচুক।
:::

## একই কোড Java-তে

::: details interval মেলানো
```java
class Intervals {
    static int[][] merge(int[][] intervals) {
        Arrays.sort(intervals, (a, b) -> Integer.compare(a[0], b[0]));
        List<int[]> result = new ArrayList<>();
        for (int[] current : intervals) {
            int[] last = result.isEmpty() ? null : result.get(result.size() - 1);
            if (last != null && current[0] <= last[1]) last[1] = Math.max(last[1], current[1]);
            else result.add(current.clone());
        }
        return result.toArray(new int[0][]);
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [455. Assign Cookies](https://leetcode.com/problems/assign-cookies/) (সহজ)
- [56. Merge Intervals](https://leetcode.com/problems/merge-intervals/) (মাঝারি)
- [435. Non-overlapping Intervals](https://leetcode.com/problems/non-overlapping-intervals/) (মাঝারি)
- [55. Jump Game](https://leetcode.com/problems/jump-game/) (মাঝারি)
- [45. Jump Game II](https://leetcode.com/problems/jump-game-ii/) (মাঝারি)
- [763. Partition Labels](https://leetcode.com/problems/partition-labels/) (মাঝারি)

## রিভিশন

- ৬ টাকার গল্পে greedy কোথায় ঠকল?
- Meeting কী ধরে সাজাতে হয়, কেন?
- Exchange argument নিজের ভাষায় বলুন।
