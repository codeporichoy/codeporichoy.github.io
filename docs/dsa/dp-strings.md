# ৪৮. DP: দুই লেখা ও Grid

> **এই অধ্যায় শেষে পারবেন:** দুই মাত্রার DP টেবিল হাতে এঁকে তারপর কোডে লিখতে: grid-এর পথ, LCS, edit distance।
>
> **আগে জানা দরকার:** [DP: Knapsack, Coin, LIS](./dp-problems), [Matrix](./matrix-2d-arrays)

## গল্প দিয়ে শুরু

ফোনে "ভলো" লিখলেন, সাজেশন এলো "ভালো"। ফোন কীভাবে জানল কোন শব্দটি **সবচেয়ে কাছের**? সে গুনেছে: কয়টি অক্ষর বসালে, মুছলে বা বদলালে একটি আরেকটি হয়। `git diff`, নকল ধরা, DNA মেলানো, সবই এই একই গণনার আত্মীয়।

## সহজ করে ভাবুন: ছক কাগজ

এক লেখা উপরে, আরেকটি পাশে। প্রতিটি ঘর একটি ছোট প্রশ্ন: "**এটুকু আর এটুকুর** উত্তর কী?" প্রতিটি ঘর শুধু তিন প্রতিবেশীকে দেখে: উপরে, বাঁয়ে, কোনাকুনি। বাঁ-উপর কোণ থেকে ভরতে ভরতে ডান-নিচ কোণে উত্তর।

## কোডে দেখি

### ১. Grid-এ সর্বনিম্ন খরচের পথ

শুধু ডানে বা নিচে:

```python
def min_path(grid):
    rows, cols = len(grid), len(grid[0])
    cost = [[0] * cols for _ in range(rows)]
    for r in range(rows):
        for c in range(cols):
            if r == c == 0:
                before = 0
            else:
                before = min(cost[r - 1][c] if r else float("inf"),
                             cost[r][c - 1] if c else float("inf"))
            cost[r][c] = grid[r][c] + before
    return cost

for row in min_path([[1, 3, 1], [1, 5, 1], [4, 2, 1]]):
    print(row)
```

```text [আউটপুট]
[1, 4, 5]
[2, 7, 6]
[6, 8, 7]
```

[Greedy](./greedy) এখানে ঠকতে পারে, কারণ পাশের সস্তা ঘরের পরে দামি রাস্তা থাকতে পারে। (চার দিকেই যাওয়া গেলে DP নয়, [Dijkstra](./shortest-path)।)

### ২. LCS: সবচেয়ে লম্বা মিল

ক্রম ঠিক রেখে, মাঝে বাদ দিয়ে, দুই লেখাতেই আছে:

- শেষ অক্ষর **মিললে**: কোনাকুনি + ১
- **না মিললে**: উপর আর বাঁয়ের বড়টি

```python
def lcs(a, b):
    table = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            if a[i - 1] == b[j - 1]:
                table[i][j] = table[i - 1][j - 1] + 1
            else:
                table[i][j] = max(table[i - 1][j], table[i][j - 1])

    i, j, common = len(a), len(b), []
    while i and j:
        if a[i - 1] == b[j - 1]:
            common.append(a[i - 1])
            i, j = i - 1, j - 1
        elif table[i - 1][j] >= table[i][j - 1]:
            i -= 1
        else:
            j -= 1
    return table, common[::-1]

table, common = lcs("ACE", "ABCDE")
for label, row in zip(" ACE", table):
    print(label, row)
print(common)
```

```text [আউটপুট]
  [0, 0, 0, 0, 0, 0]
A [0, 1, 1, 1, 1, 1]
C [0, 1, 1, 2, 2, 2]
E [0, 1, 1, 2, 2, 3]
['A', 'C', 'E']
```

`a[i - 1]` কেন? টেবিলে একটি বাড়তি সারি ও কলাম আছে, "খালি লেখা"-র জন্য। তাই টেবিলের i মানে লেখার (i − ১) নম্বর অক্ষর।

### ৩. `diff` নিজে বানানো

LCS-এ যা আছে তা "একই", বাকি পুরোনোগুলো মোছা, নতুনগুলো যোগ:

```python
def diff(old, new):
    _, common = lcs(old, new)
    i = j = 0
    for line in common + [None]:
        while i < len(old) and old[i] != line:
            print("-", old[i]); i += 1
        while j < len(new) and new[j] != line:
            print("+", new[j]); j += 1
        if line is not None:
            print(" ", line); i, j = i + 1, j + 1

diff(["চাল", "ডাল", "তেল"], ["চাল", "মাছ", "তেল", "লবণ"])
```

```text [আউটপুট]
  চাল
- ডাল
+ মাছ
  তেল
+ লবণ
```

(`git diff`-ও এই ধরনের কাজ করে, আরও দ্রুত algorithm দিয়ে।)

### ৪. Edit distance

বসানো, মোছা, বদলানো, প্রতিটির খরচ ১:

```python
def edit_distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        corner, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            best = corner if x == y else 1 + min(corner, row[j], row[j - 1])
            corner, row[j] = row[j], best
    return row[-1]

print(edit_distance("kitten", "sitting"), edit_distance("ভলো", "ভালো"))

words = ["আলু", "কালো", "ভালো", "ভাত"]
print(min(words, key=lambda w: edit_distance("ভলো", w)))
```

```text [আউটপুট]
3 1
ভালো
```

- `corner`: বদলানো (কোনাকুনি)
- `row[j]`: মোছা (উপর)
- `row[j - 1]`: বসানো (বাঁ)

একটি সারিতেই কাজ, জায়গা O(দ্বিতীয় লেখা)। সময় O(n × m)।

### ৫. Palindrome-এর ধারাবাহিকতা

সবচেয়ে লম্বা palindromic subsequence = লেখা আর তার **উল্টোর** LCS। জানা হাতিয়ার, নতুন প্রশ্ন:

```python
print(len(lcs("bbbab", "bbbab"[::-1])[1]))
```

```text [আউটপুট]
4
```

## বলুন তো, `edit_distance("abc", "")` আর `edit_distance("", "")` কত?

```python
print(edit_distance("abc", ""), edit_distance("", ""))
```

::: details উত্তর দেখুন
```text [আউটপুট]
3 0
```

তিনটি মুছতে হবে, আর কিছুই করতে হবে না। টেবিলের প্রথম সারি ও কলাম ঠিক এই খালি লেখার উত্তর: ০, ১, ২, ৩...
:::

## সাধারণ ভুল

**১. প্রথম সারি-কলাম শূন্য রেখে দেওয়া।** LCS-এ ঠিক, **edit distance-এ ভুল**। সেখানে ০, ১, ২...

**২. Index-এ এক ঘর ভুল।** টেবিল `(n+1) × (m+1)`, অক্ষর `a[i - 1]`।

**৩. Substring আর subsequence গুলিয়ে ফেলা।** **পরপর** চাইলে না মিললে ০ বসান, `max` নয়, আর উত্তর পুরো টেবিলের সবচেয়ে বড়।

## পাঁচ লাইনে সারাংশ

1. ঘর মানে: a-র প্রথম i, b-র প্রথম j-র উত্তর।
2. মিললে কোনাকুনি, না মিললে উপর ও বাঁ।
3. খালি লেখার সারি-কলাম আগে ঠিক করুন।
4. উল্টো হেঁটে আসল উত্তর বের হয়।
5. এক সারি রাখলে জায়গা O(m)।

## নিজেকে যাচাই করুন

**১. কোন ক্রমে টেবিল ভরতে হবে কীভাবে বুঝব?**

::: details উত্তর
প্রতিটি ঘর যাদের পড়ে তারা আগে তৈরি থাকতে হবে। উপর, বাঁ ও কোনা লাগলে সারি ধরে বাঁ থেকে ডানে।
:::

**২. ১ লাখ অক্ষরের দুই লেখায় চলবে?**

::: details উত্তর
না, ১০০০ কোটি ঘর। তখন আলাদা algorithm, বা লাইন ধরে তুলনা।
:::

## হাতে-কলমে

বাধা (১) এড়িয়ে উপর-বাঁ থেকে নিচ-ডানে কত পথ, শুধু ডানে ও নিচে?

::: details সমাধান
```python
def paths(grid):
    ways = [0] * len(grid[0])
    ways[0] = 1
    for row in grid:
        for c, blocked in enumerate(row):
            if blocked:
                ways[c] = 0
            elif c:
                ways[c] += ways[c - 1]
    return ways[-1]

print(paths([[0, 0, 0], [0, 1, 0], [0, 0, 0]]), paths([[0] * 7 for _ in range(3)]))
```

```text [আউটপুট]
2 28
```
`ways[c]`-এ আগে থেকেই "উপরের" মান আছে, শুধু বাঁয়েরটি যোগ।
:::

## একই কোড Java-তে

::: details LCS ও edit distance
```java
class TextDp {
    static int lcs(String a, String b) {
        int[][] t = new int[a.length() + 1][b.length() + 1];
        for (int i = 1; i <= a.length(); i++)
            for (int j = 1; j <= b.length(); j++)
                t[i][j] = a.charAt(i - 1) == b.charAt(j - 1)
                        ? t[i - 1][j - 1] + 1
                        : Math.max(t[i - 1][j], t[i][j - 1]);
        return t[a.length()][b.length()];
    }

    static int editDistance(String a, String b) {
        int[][] t = new int[a.length() + 1][b.length() + 1];
        for (int i = 0; i <= a.length(); i++) t[i][0] = i;
        for (int j = 0; j <= b.length(); j++) t[0][j] = j;
        for (int i = 1; i <= a.length(); i++)
            for (int j = 1; j <= b.length(); j++)
                t[i][j] = a.charAt(i - 1) == b.charAt(j - 1)
                        ? t[i - 1][j - 1]
                        : 1 + Math.min(t[i - 1][j - 1], Math.min(t[i - 1][j], t[i][j - 1]));
        return t[a.length()][b.length()];
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [62. Unique Paths](https://leetcode.com/problems/unique-paths/) (মাঝারি)
- [63. Unique Paths II](https://leetcode.com/problems/unique-paths-ii/) (মাঝারি)
- [64. Minimum Path Sum](https://leetcode.com/problems/minimum-path-sum/) (মাঝারি)
- [1143. Longest Common Subsequence](https://leetcode.com/problems/longest-common-subsequence/) (মাঝারি)
- [72. Edit Distance](https://leetcode.com/problems/edit-distance/) (মাঝারি)
- [516. Longest Palindromic Subsequence](https://leetcode.com/problems/longest-palindromic-subsequence/) (মাঝারি)

## রিভিশন

- একটি ঘর কোন তিন প্রতিবেশী দেখে?
- Edit distance-এর প্রথম সারি কেমন?
- LCS থেকে `diff` কীভাবে হয়?
