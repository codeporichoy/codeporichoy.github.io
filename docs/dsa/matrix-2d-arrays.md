# ১২. Matrix: সারি আর কলাম

> **এই অধ্যায় শেষে পারবেন:** grid ধরে যেকোনো পথে হাঁটতে (সারি, কলাম, কোণাকুণি, spiral), ঘোরাতে, আর সাজানো matrix-এ দ্রুত খুঁজতে।
>
> **আগে জানা দরকার:** [Array](./arrays-intro), [Comprehension](/python/comprehensions)

## গল্প দিয়ে শুরু

ফোনে ছবি তুলে ৯০ ডিগ্রি ঘোরালেন, এক মুহূর্তে হয়ে গেল। ছবিটি আসলে সংখ্যার একটি ছক, প্রতিটি ঘরে একটি রং। দাবার বোর্ড, Excel, গেমের মানচিত্র, সবই ছক। ঘোরানোর গোপন কথা মাত্র দুটি সহজ ধাপ, একটু পরেই দেখবেন।

## সহজ করে ভাবুন: ঠিকানা মানে (সারি, কলাম)

`grid[r][c]`: আগে কোন **সারি**, তারপর সেই সারির কোন **ঘর**। বাড়ির ঠিকানার মতো: আগে তলা, পরে ফ্ল্যাট।

মেমরিতে অবশ্য সব এক লাইনে। C বা Java-র মতো ভাষায় সারি ধরে ঘোরা সাধারণত কলাম ধরে ঘোরার চেয়ে দ্রুত, কারণ পাশের ঘরগুলো কাছাকাছি থাকে। এক লাইনে রাখলে ঘর নম্বর `r * cols + c`।

## কোডে দেখি

### ১. বানানো, আর একটি বিখ্যাত ফাঁদ

```python
bad = [[0] * 3] * 2
bad[0][0] = 9
good = [[0] * 3 for _ in range(2)]
good[0][0] = 9
print(bad, good)
```

```text [আউটপুট]
[[9, 0, 0], [9, 0, 0]] [[9, 0, 0], [0, 0, 0]]
```

`* 2` নতুন সারি বানায় না, **একই সারিকে দুবার** দেখায়। সবসময় comprehension।

### ২. সারি, কলাম, কোণাকুণি

```python
grid = [[1, 2, 3],
        [4, 5, 6],
        [7, 8, 9]]
rows, cols = len(grid), len(grid[0])

print([sum(row) for row in grid])
print([sum(grid[r][c] for r in range(rows)) for c in range(cols)])
print([grid[i][i] for i in range(rows)], [grid[i][cols - 1 - i] for i in range(rows)])

diagonals = {}
for r in range(rows):
    for c in range(cols):
        diagonals.setdefault(r + c, []).append(grid[r][c])
print(list(diagonals.values()))
```

```text [আউটপুট]
[6, 15, 24]
[12, 15, 18]
[1, 5, 9] [3, 5, 7]
[[1], [2, 4], [3, 5, 7], [6, 8], [9]]
```

একই কোণাকুণির (`/`) সব ঘরে `r + c` সমান, আর `\` দিকে `r - c` সমান। N-Queens-এ এটিই লাগবে।

### ৩. চার প্রতিবেশী

```python
def neighbours(r, c):
    for dr, dc in ((-1, 0), (0, 1), (1, 0), (0, -1)):
        nr, nc = r + dr, c + dc
        if 0 <= nr < rows and 0 <= nc < cols:
            yield nr, nc

print([grid[r][c] for r, c in neighbours(0, 0)], [grid[r][c] for r, c in neighbours(1, 1)])
```

```text [আউটপুট]
[2, 4] [2, 6, 8, 4]
```

সীমানা পরীক্ষা এক জায়গায়, পরে [Graph](./graph-traversal)-এ বারবার কাজে লাগবে।

### ৪. Spiral: পেঁয়াজের খোসা

```python
def spiral(grid):
    result = []
    top, bottom, left, right = 0, len(grid) - 1, 0, len(grid[0]) - 1
    while top <= bottom and left <= right:
        result += [grid[top][c] for c in range(left, right + 1)]
        top += 1
        result += [grid[r][right] for r in range(top, bottom + 1)]
        right -= 1
        if top <= bottom:
            result += [grid[bottom][c] for c in range(right, left - 1, -1)]
            bottom -= 1
        if left <= right:
            result += [grid[r][left] for r in range(bottom, top - 1, -1)]
            left += 1
    return result

print(spiral(grid))
print(spiral([[1, 2, 3]]))
```

```text [আউটপুট]
[1, 2, 3, 6, 9, 8, 7, 4, 5]
[1, 2, 3]
```

মাঝের দুটি `if` না থাকলে এক সারির matrix-এ উত্তর দুবার লেখা হতো।

### ৫. ছবি ৯০° ঘোরানো

ধাপ ১: কোণাকুণি আয়না (**transpose**), সারি হয় কলাম। ধাপ ২: প্রতিটি সারি উল্টাও।

```python
def rotate(grid):
    n = len(grid)
    for r in range(n):
        for c in range(r + 1, n):
            grid[r][c], grid[c][r] = grid[c][r], grid[r][c]
    for row in grid:
        row.reverse()

photo = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
rotate(photo)
print(photo)
print([list(row) for row in zip(*[[1, 2, 3], [4, 5, 6], [7, 8, 9]][::-1])])
```

```text [আউটপুট]
[[7, 4, 1], [8, 5, 2], [9, 6, 3]]
[[7, 4, 1], [8, 5, 2], [9, 6, 3]]
```

ভেতরের লুপ `r + 1` থেকে; ০ থেকে হলে প্রতিটি জোড়া দুবার বদলে আবার আগের মতো হয়ে যেত।

### ৬. সাজানো matrix-এ খোঁজা

প্রতিটি সারি ডানে বাড়ে, প্রতিটি কলাম নিচে বাড়ে। শুরু করুন **উপরের ডান কোণে**: বড় হলে বাঁয়ে, ছোট হলে নিচে।

```python
def search(grid, target):
    r, c = 0, len(grid[0]) - 1
    while r < len(grid) and c >= 0:
        if grid[r][c] == target:
            return r, c
        if grid[r][c] > target:
            c -= 1
        else:
            r += 1
    return None

print(search([[1, 4, 7], [2, 5, 8], [3, 6, 9]], 6))
```

```text [আউটপুট]
(2, 1)
```

প্রতি ধাপে পুরো একটি সারি বা কলাম বাতিল: O(rows + cols)।

### ৭. শূন্য ছড়ানো

কোনো ঘরে ০ থাকলে তার পুরো সারি ও কলাম ০ হবে। **আগে লিখে রাখুন, পরে বদলান**:

```python
def set_zeros(grid):
    zero_rows = {r for r, row in enumerate(grid) if 0 in row}
    zero_cols = {c for row in grid for c, v in enumerate(row) if v == 0}
    for r, row in enumerate(grid):
        for c in range(len(row)):
            if r in zero_rows or c in zero_cols:
                row[c] = 0
    return grid

print(set_zeros([[1, 1, 1], [1, 0, 1], [1, 1, 1]]))
```

```text [আউটপুট]
[[1, 0, 1], [0, 0, 0], [1, 0, 1]]
```

## বলুন তো, আউটপুট কী?

```python
g = [[1, 2], [3, 4], [5, 6]]
print(len(g), len(g[0]), g[2][0], g[-1][-1])
print([list(col) for col in zip(*g)])
```

```text [আউটপুট]
3 2 5 6
[[1, 3, 5], [2, 4, 6]]
```

::: details উত্তর দেখুন
৩ সারি, ২ কলাম। `zip(*g)` সারি-কলাম অদলবদল করে।
:::

## সাধারণ ভুল

**১. `[[0] * c] * r`।** এক সারি বদলালে সব বদলায়।

**২. `grid[x][y]`-তে গোলমাল।** x সাধারণত ডানে, মানে **কলাম**। `r` ও `c` নাম রাখুন, ভুল কমবে।

**৩. ঘুরতে ঘুরতে শূন্য বসানো।** নতুন শূন্যটিও পরে "আসল শূন্য" মনে হবে, পুরো matrix ০।

## পাঁচ লাইনে সারাংশ

1. `grid[সারি][কলাম]`, বানান comprehension দিয়ে।
2. `/` কোণাকুণিতে r + c এক, `\`-তে r − c এক।
3. ঘোরানো মানে transpose, তারপর সারি উল্টানো।
4. Spiral-এ চারটি দেয়াল, প্রতি পাশে একটি কমে।
5. সাজানো matrix-এ খোঁজা শুরু উপরের ডান কোণে।

## নিজেকে যাচাই করুন

**১. ঘড়ির উল্টো দিকে ৯০° ঘোরাতে?**

::: details উত্তর
Transpose করে তারপর সারিগুলোর **ক্রম** উল্টান (উপরেরটি নিচে)।
:::

**২. উপরের বাঁ কোণ থেকে খোঁজা শুরু করলে কী সমস্যা?**

::: details উত্তর
বড় লাগলে ডানেও যাওয়া যায়, নিচেও; কোনটি বাতিল বলা যায় না।
:::

## হাতে-কলমে

৯ × ৯-এর বদলে ছোট করে: একটি বর্গ grid-এর কোনো সারি বা কলামে (০ বাদে) সংখ্যা দুবার আছে কি না দেখুন।

::: details সমাধান
```python
def valid(grid):
    lines = [list(row) for row in grid] + [list(col) for col in zip(*grid)]
    for line in lines:
        filled = [n for n in line if n]
        if len(filled) != len(set(filled)):
            return False
    return True

print(valid([[1, 0, 3], [0, 3, 0], [3, 0, 1]]), valid([[1, 2, 0], [1, 0, 0], [0, 0, 0]]))
```

```text [আউটপুট]
True False
```
:::

## একই কোড Java-তে

::: details বানানো
```java
int[][] matrix = {
    {1, 2, 3, 4},
    {5, 6, 7, 8},
    {9, 10, 11, 12}
};
```
:::

::: details spiral
```java
public List<Integer> spiralOrder(int[][] matrix) {
    List<Integer> res = new ArrayList<>();
    if (matrix.length == 0) return res;
    int top = 0, bottom = matrix.length - 1;
    int left = 0, right = matrix[0].length - 1;

    while (top <= bottom && left <= right) {
        for (int i = left; i <= right; i++) res.add(matrix[top][i]);
        top++;
        for (int i = top; i <= bottom; i++) res.add(matrix[i][right]);
        right--;
        if (top <= bottom) {
            for (int i = right; i >= left; i--) res.add(matrix[bottom][i]);
            bottom--;
        }
        if (left <= right) {
            for (int i = bottom; i >= top; i--) res.add(matrix[i][left]);
            left++;
        }
    }
    return res;
}
```
:::

::: details ৯০° ঘোরানো
```java
public void rotate(int[][] matrix) {
    int n = matrix.length;
    // Transpose
    for (int i = 0; i < n; i++) {
        for (int j = i; j < n; j++) {
            int temp = matrix[i][j];
            matrix[i][j] = matrix[j][i];
            matrix[j][i] = temp;
        }
    }
    // Reverse rows
    for (int i = 0; i < n; i++) {
        for (int j = 0; j < n / 2; j++) {
            int temp = matrix[i][j];
            matrix[i][j] = matrix[i][n - 1 - j];
            matrix[i][n - 1 - j] = temp;
        }
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [54. Spiral Matrix](https://leetcode.com/problems/spiral-matrix/) (মাঝারি)
- [48. Rotate Image](https://leetcode.com/problems/rotate-image/) (মাঝারি)
- [73. Set Matrix Zeroes](https://leetcode.com/problems/set-matrix-zeroes/) (মাঝারি)
- [240. Search a 2D Matrix II](https://leetcode.com/problems/search-a-2d-matrix-ii/) (মাঝারি)
- [36. Valid Sudoku](https://leetcode.com/problems/valid-sudoku/) (মাঝারি)

## রিভিশন

- `[[0] * 3] * 2`-এর সমস্যা কী?
- ছবি ঘোরানোর দুই ধাপ?
- সাজানো matrix-এ কোন কোণ থেকে শুরু, কেন?
