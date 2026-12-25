# 🛠 Part 3: Project ও Revision

Hashing দিয়ে মনে রাখা, recursion দিয়ে ভাঙা, backtracking দিয়ে সব পথ দেখা। এবার প্রজেক্ট।

## প্রজেক্ট: Sudoku সমাধানকারী

৪ × ৪ Sudoku: প্রতি সারি, কলাম ও ২ × ২ ঘরে ১ থেকে ৪ একবার করে। ০ মানে ফাঁকা।

**ভাবুন:** (ক) কোথায় কোন সংখ্যা চলে তা O(1)-এ জানতে কয়টি set লাগবে? (খ) বাছো–এগোও–ফেরাও কোথায় বসবে?

::: details একটি সমাধান
```python
def solve(board):
    n = len(board)
    box = int(n**0.5)
    rows = [set() for _ in range(n)]
    cols = [set() for _ in range(n)]
    boxes = [set() for _ in range(n)]
    empty = []

    def box_of(r, c):
        return r // box * box + c // box

    for r in range(n):
        for c in range(n):
            v = board[r][c]
            if v == 0:
                empty.append((r, c))
            else:
                rows[r].add(v); cols[c].add(v); boxes[box_of(r, c)].add(v)

    def explore(i):
        if i == len(empty):
            return True
        r, c = empty[i]
        b = box_of(r, c)
        for v in range(1, n + 1):
            if v in rows[r] or v in cols[c] or v in boxes[b]:
                continue
            board[r][c] = v
            rows[r].add(v); cols[c].add(v); boxes[b].add(v)
            if explore(i + 1):
                return True
            board[r][c] = 0
            rows[r].remove(v); cols[c].remove(v); boxes[b].remove(v)
        return False

    return explore(0)

puzzle = [[1, 0, 0, 4],
          [0, 0, 1, 0],
          [0, 1, 0, 0],
          [4, 0, 0, 1]]
print(solve(puzzle))
for line in puzzle:
    print(*line)
```

```text [আউটপুট]
True
1 2 3 4
3 4 1 2
2 1 4 3
4 3 2 1
```
:::

**আরও এগোতে:** একই কোড ৯ × ৯-এও চলে। গতি বাড়াতে প্রতিবার সেই ফাঁকা ঘরটি আগে ধরুন, যেখানে সবচেয়ে **কম** সংখ্যা চলে।

## মিশ্র প্রশ্ন

**১. ১ লাখ সংখ্যায় কোনো duplicate আছে কি না?**

::: details উত্তর
`len(set(numbers)) != len(numbers)`, O(n)। ([Hashing](./hashing-intro))
:::

**২. দুটি লেখায় একই অক্ষর একই সংখ্যায় আছে কি না?**

::: details উত্তর
`Counter(a) == Counter(b)`। ([String](./strings-basics))
:::

**৩. Recursive ফাংশন `None` ফেরাচ্ছে। প্রথমে কী দেখবেন?**

::: details উত্তর
recursive ডাকের আগে `return` আছে কি না। ([Recursion](./recursion-fundamentals))
:::

**৪. ২৫ জন থেকে সব সম্ভাব্য দল লিখে ফেলতে চাই। কত?**

::: details উত্তর
২²⁵ ≈ ৩.৩৫ কোটি দল। গোনা যায়, লিখে রাখা বোকামি। ([Backtracking](./backtracking-intro))
:::

**৫. যোগফল k-র সবচেয়ে লম্বা অংশে dict-এ কোন জায়গা রাখি, প্রথম না শেষ?**

::: details উত্তর
প্রথম, কারণ যত আগে শুরু তত লম্বা। ([Hashing-এর কৌশল](./hashing-problems))
:::
