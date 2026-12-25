# ২০. Backtracking: চেষ্টা, ভুল, ফিরে আসা

> **এই অধ্যায় শেষে পারবেন:** "সব সম্ভাবনা বের করো" ধরনের প্রশ্ন একটিই ছাঁচে লিখতে, আর অকাজের পথ আগেভাগে কেটে দিতে।
>
> **আগে জানা দরকার:** [Recursion-এ হাত পাকানো](./recursion-problems)

## গল্প দিয়ে শুরু

গোলকধাঁধায় ঢুকে প্রতিটি মোড়ে আপনি বাঁ দিক ধরলেন, আর হাতে চক। দেয়ালে ঠেকলে **শেষ মোড়ে ফিরে**, চকের দাগ মুছে, পরের রাস্তা ধরলেন। বোকার মতো শোনায়, কিন্তু রাস্তা থাকলে আপনি বেরোবেনই। Backtracking ঠিক এই চক হাতে হাঁটা।

## সহজ করে ভাবুন: তিন শব্দের ছাঁচ

**বাছো → এগোও → ফেরাও**

```text
def explore(অবস্থা):
    শেষ হলে: উত্তর লিখে রাখো, ফেরো
    প্রতিটি পছন্দের জন্য:
        চলবে না? → বাদ (pruning)
        বাছো
        explore(পরের অবস্থা)
        ফেরাও            ← চকের দাগ মোছা
```

## কোডে দেখি

### ১. সব দল (subsets)

```python
def subsets(items):
    result, chosen = [], []

    def explore(i):
        if i == len(items):
            result.append(chosen[:])
            return
        explore(i + 1)              # নিলাম না
        chosen.append(items[i])     # বাছো
        explore(i + 1)              # এগোও
        chosen.pop()                # ফেরাও

    explore(0)
    return result

print(subsets([1, 2, 3]))
```

```text [আউটপুট]
[[], [3], [2], [2, 3], [1], [1, 3], [1, 2], [1, 2, 3]]
```

```mermaid
graph TD
    A["[ ]"] -->|১ নয়| B["[ ]"]
    A -->|১ নিই| C["[1]"]
    B -->|২ নয়| D["[ ]"]
    B -->|২ নিই| E["[2]"]
    C -->|২ নয়| F["[1]"]
    C -->|২ নিই| G["[1, 2]"]
```

`chosen[:]` কপি কেন? `chosen` একটিই লিস্ট, পরে বদলাতেই থাকবে। কপি না নিলে শেষে সব উত্তর খালি দেখাবে।

### ২. যোগফল মেলানো, আর ছাঁটাই

দামগুলো থেকে (একই জিনিস বারবার নেওয়া যায়) ঠিক ৭ টাকা:

```python
def combination_sum(prices, target):
    prices, result, chosen = sorted(prices), [], []

    def explore(start, left):
        if left == 0:
            result.append(chosen[:])
            return
        for i in range(start, len(prices)):
            if prices[i] > left:
                break               # সাজানো, তাই বাকিগুলোও বড়
            chosen.append(prices[i])
            explore(i, left - prices[i])
            chosen.pop()

    explore(0, target)
    return result

print(combination_sum([2, 3, 6, 7], 7))
```

```text [আউটপুট]
[[2, 2, 3], [7]]
```

`break` হলো **pruning**: যে ডালে উত্তর নেই জানি, তাতে উঠবই না। `start` রাখে ক্রম, তাই `[2,2,3]` আর `[3,2,2]` দুবার আসে না।

### ৩. N-Queens

n × n বোর্ডে nটি রানি, কেউ কাউকে আক্রমণ করবে না। প্রতি সারিতে একজন। কোনাকুণির চিহ্ন? [Matrix](./matrix-2d-arrays)-এ দেখা `r + c` আর `r - c`।

```python
def queens(n):
    result, places = [], []
    cols, up, down = set(), set(), set()

    def explore(r):
        if r == n:
            result.append(places[:])
            return
        for c in range(n):
            if c in cols or r + c in up or r - c in down:
                continue
            places.append(c); cols.add(c); up.add(r + c); down.add(r - c)
            explore(r + 1)
            places.pop(); cols.remove(c); up.remove(r + c); down.remove(r - c)

    explore(0)
    return result

answers = queens(4)
print(answers, len(queens(6)))
for c in answers[0]:
    print("." * c + "♛" + "." * (3 - c))
```

```text [আউটপুট]
[[1, 3, 0, 2], [2, 0, 3, 1]] 4
.♛..
...♛
♛...
..♛.
```

### ৪. গোলকধাঁধা

```python
def solve_maze(maze):
    n, path = len(maze), []

    def explore(r, c):
        if not (0 <= r < n and 0 <= c < n) or maze[r][c] != 1 or (r, c) in path:
            return False
        path.append((r, c))
        if (r, c) == (n - 1, n - 1):
            return True
        for dr, dc in ((1, 0), (0, 1), (-1, 0), (0, -1)):
            if explore(r + dr, c + dc):
                return True
        path.pop()
        return False

    return path if explore(0, 0) else None

print(solve_maze([[1, 1, 0], [0, 1, 0], [0, 1, 1]]))
```

```text [আউটপুট]
[(0, 0), (0, 1), (1, 1), (2, 1), (2, 2)]
```

একটি পথ পেলেই `True` ফেরে, বাকি খোঁজা থেমে যায়। **সবচেয়ে ছোট** পথ চাইলে backtracking নয়, [BFS](./graph-traversal)।

### ৫. কত দামি

| প্রশ্ন | উত্তরের সংখ্যা |
| --- | --- |
| সব দল | ২ⁿ |
| সব ক্রম | n! |
| প্রতি ধাপে k পছন্দ, n ধাপ | kⁿ |

তাই এসব প্রশ্নে n ছোট থাকে (২০-র নিচে)। Pruning সবচেয়ে খারাপ হিসাব বদলায় না, কিন্তু বাস্তবে বিশাল পার্থক্য আনে।

## বলুন তো, `chosen.pop()` মুছে দিলে?

```python
def leaky(items):
    result, chosen = [], []
    def explore(i):
        if i == len(items):
            result.append(chosen[:])
            return
        explore(i + 1)
        chosen.append(items[i])
        explore(i + 1)
    explore(0)
    return result

print(leaky([1, 2]))
```

::: details উত্তর দেখুন
```text [আউটপুট]
[[], [2], [2, 1], [2, 1, 2]]
```

চকের দাগ মোছা হয়নি, তাই আগের পছন্দ পরের পথে লেগে আছে: `[2, 1]`-ও ভুল, `[2, 1, 2]` তো অসম্ভব।
:::

## সাধারণ ভুল

**১. কপি না রাখা।** `result.append(chosen)` নয়, `chosen[:]`।

**২. ফেরানো ভুলে যাওয়া।** যা যা বদলেছেন (set, লিস্ট, `visited`), উল্টো ক্রমে সব ফেরান।

**৩. দেরিতে যাচাই।** পুরো সাজিয়ে শেষে পরীক্ষা নয়, প্রতি ধাপে পরীক্ষা করুন। এটিই pruning।

## পাঁচ লাইনে সারাংশ

1. বাছো, এগোও, ফেরাও।
2. শেষ হলে উত্তরের কপি রাখুন।
3. Pruning মানে অকাজের ডালে না ওঠা।
4. একই উত্তর দুবার এড়াতে `start` index।
5. সময় ঘাতের হারে বাড়ে, তাই n ছোট।

## নিজেকে যাচাই করুন

**১. Backtracking আর brute force-এর পার্থক্য?**

::: details উত্তর
Brute force পুরোটা বানিয়ে পরীক্ষা করে। Backtracking মাঝপথেই ভুল ধরে ফিরে আসে।
:::

**২. শুধু **কয়টি** উপায়, সেটি চাইলে?**

::: details উত্তর
প্রায়ই [DP](./dp-intro)-তে অনেক দ্রুত হয়, সব উপায় লিখতে হয় না।
:::

## হাতে-কলমে

n জোড়া ব্র্যাকেটের সব ঠিকঠাক সাজানো বের করুন। n = ৩ হলে ৫টি।

::: details সমাধান
```python
def brackets(n):
    result = []

    def explore(text, opened, closed):
        if len(text) == 2 * n:
            result.append(text)
            return
        if opened < n:
            explore(text + "(", opened + 1, closed)
        if closed < opened:
            explore(text + ")", opened, closed + 1)

    explore("", 0, 0)
    return result

print(brackets(3))
```

```text [আউটপুট]
['((()))', '(()())', '(())()', '()(())', '()()()']
```
`text + "("` নতুন string, তাই আলাদা করে ফেরাতে হয় না।
:::

## একই কোড Java-তে

::: details N-Queens
```java
public class NQueens {
    public void solveNQueens(int n) {
        char[][] board = new char[n][n];
        for (int i = 0; i < n; i++)
            for (int j = 0; j < n; j++)
                board[i][j] = '.';
        solve(0, board, n);
    }

    private void solve(int col, char[][] board, int n) {
        if (col == n) {
            printBoard(board, n);
            return;
        }
        for (int row = 0; row < n; row++) {
            if (isSafe(row, col, board, n)) {
                board[row][col] = 'Q';
                solve(col + 1, board, n);
                board[row][col] = '.'; // Backtrack
            }
        }
    }

    private boolean isSafe(int row, int col, char[][] board, int n) {
        for (int i = 0; i < col; i++)
            if (board[row][i] == 'Q') return false;
        for (int i = row, j = col; i >= 0 && j >= 0; i--, j--)
            if (board[i][j] == 'Q') return false;
        for (int i = row, j = col; i < n && j >= 0; i++, j--)
            if (board[i][j] == 'Q') return false;
        return true;
    }

    private void printBoard(char[][] board, int n) {
        for (int i = 0; i < n; i++) {
            System.out.println(new String(board[i]));
        }
        System.out.println();
    }
}
```
:::

::: details গোলকধাঁধা (শুধু নিচে ও ডানে)
```java
public class RatInMaze {
    public boolean solveMaze(int[][] maze, int n) {
        int[][] sol = new int[n][n];
        if (!solve(maze, 0, 0, sol, n)) return false;
        printSolution(sol, n);
        return true;
    }

    private boolean solve(int[][] maze, int x, int y, int[][] sol, int n) {
        if (x == n - 1 && y == n - 1 && maze[x][y] == 1) {
            sol[x][y] = 1;
            return true;
        }
        if (isSafe(maze, x, y, n)) {
            sol[x][y] = 1;
            if (solve(maze, x + 1, y, sol, n)) return true;
            if (solve(maze, x, y + 1, sol, n)) return true;
            sol[x][y] = 0; // Backtrack
            return false;
        }
        return false;
    }

    private boolean isSafe(int[][] maze, int x, int y, int n) {
        return (x >= 0 && x < n && y >= 0 && y < n && maze[x][y] == 1);
    }

    private void printSolution(int[][] sol, int n) {
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < n; j++) System.out.print(" " + sol[i][j] + " ");
            System.out.println();
        }
    }
}
```
:::

::: details সব দল
```java
import java.util.*;
public class Subsets {
    public List<List<Integer>> subsets(int[] nums) {
        List<List<Integer>> res = new ArrayList<>();
        generate(0, nums, new ArrayList<>(), res);
        return res;
    }

    private void generate(int index, int[] nums, List<Integer> current, List<List<Integer>> res) {
        res.add(new ArrayList<>(current));
        for (int i = index; i < nums.length; i++) {
            current.add(nums[i]);
            generate(i + 1, nums, current, res);
            current.remove(current.size() - 1); // Backtrack
        }
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [78. Subsets](https://leetcode.com/problems/subsets/) (মাঝারি)
- [39. Combination Sum](https://leetcode.com/problems/combination-sum/) (মাঝারি)
- [46. Permutations](https://leetcode.com/problems/permutations/) (মাঝারি)
- [22. Generate Parentheses](https://leetcode.com/problems/generate-parentheses/) (মাঝারি)
- [51. N-Queens](https://leetcode.com/problems/n-queens/) (কঠিন)
- [79. Word Search](https://leetcode.com/problems/word-search/) (মাঝারি)

## রিভিশন

- চকের দাগ মোছা কোডের কোন লাইন?
- `chosen[:]` কেন?
- Pruning-এর একটি উদাহরণ দিন।
