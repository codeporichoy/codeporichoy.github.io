# ৪৯. Segment Tree ও Fenwick Tree

> **এই অধ্যায় শেষে পারবেন:** ডেটা বদলাতে থাকলেও যেকোনো অংশের যোগফল বা সর্বনিম্ন O(log n)-এ বলতে।
>
> **আগে জানা দরকার:** [Prefix Sum](./prefix-sum-technique), [Tree](./tree-basics), [Bit Manipulation](./bit-manipulation)

## গল্প দিয়ে শুরু

[Prefix sum](./prefix-sum-technique)-এর দোকানদার এবার বিপদে। তিনি আগের দিনের বিক্রি **সংশোধন** করেন, দিনে শতবার। একটি সংখ্যা বদলালে পরের সব জমা আবার লিখতে হয়। খাতায় জমা না রাখলে আবার প্রতিটি প্রশ্নে যোগ। চাই মাঝামাঝি কিছু: বদলও দ্রুত, প্রশ্নও দ্রুত।

## সহজ করে ভাবুন: অফিসের পদক্রম

প্রতি দুই কর্মীর উপর একজন সুপারভাইজার, যিনি **দুজনের মোট** জানেন। প্রতি দুই সুপারভাইজারের উপর একজন ম্যানেজার... এক কর্মীর সংখ্যা বদলালে শুধু তাঁর উপরের কয়েকজন বদলান (log n)। "৩ থেকে ১২ নম্বর কর্মীর মোট" জানতে গোটা দল জানেন এমন কয়েকজনকে জিজ্ঞেস করলেই হয়।

| | বদল | অংশের প্রশ্ন |
| --- | --- | --- |
| সাধারণ array | O(1) | O(n) |
| Prefix sum | O(n) | O(1) |
| **Segment / Fenwick** | O(log n) | O(log n) |

## কোডে দেখি

### ১. Segment tree

Tree-টি array-তেই: i-এর সন্তান `2i` ও `2i + 1`, পাতাগুলো n থেকে 2n − 1 ঘরে।

```python
class SegmentTree:
    def __init__(self, items, combine, neutral):
        self.n, self.combine, self.neutral = len(items), combine, neutral
        self.tree = [neutral] * self.n + list(items)
        for i in range(self.n - 1, 0, -1):
            self.tree[i] = combine(self.tree[2 * i], self.tree[2 * i + 1])

    def update(self, index, value):
        i = index + self.n
        self.tree[i] = value
        while i > 1:
            i //= 2
            self.tree[i] = self.combine(self.tree[2 * i], self.tree[2 * i + 1])

    def query(self, left, right):                 # দুই প্রান্তসহ
        left_part = right_part = self.neutral
        left, right = left + self.n, right + self.n + 1
        while left < right:
            if left % 2:
                left_part = self.combine(left_part, self.tree[left])
                left += 1
            if right % 2:
                right -= 1
                right_part = self.combine(self.tree[right], right_part)
            left, right = left // 2, right // 2
        return self.combine(left_part, right_part)

sales = [5, 2, 7, 1, 9, 3]
total = SegmentTree(sales, lambda a, b: a + b, 0)
lowest = SegmentTree(sales, min, float("inf"))
print(total.query(1, 4), lowest.query(1, 4))
total.update(3, 10)
lowest.update(3, 10)
print(total.query(1, 4), lowest.query(1, 4))
```

```text [আউটপুট]
19 1
28 2
```

একই কোড, শুধু `combine` বদলে যোগফল, সর্বনিম্ন, সর্বোচ্চ, GCD। `neutral` হলো "কিছু না": যোগে ০, min-এ অসীম।

### ২. ভেতরে কী হচ্ছে

`query`-তে `left` যদি কারও **ডান** সন্তান হয় (বিজোড়), তার বাবা বাঁ দিকের বাড়তি জিনিসও জানেন, তাই তাঁকে জিজ্ঞেস করা যায় না। নিজেকে যোগ করে এক ঘর সরে যাই। ডান প্রান্তেও একই।

### ৩. Fenwick tree (BIT): ছোট ও চটপটে

শুধু যোগফল লাগলে দশ লাইনেই। প্রতিটি ঘর ঠিক ততগুলো উপাদানের যোগফল রাখে, যত তার index-এর **সবচেয়ে ডানের ১-bit** (`i & -i`):

```python
class Fenwick:
    def __init__(self, items):
        self.tree = [0] * (len(items) + 1)
        for i, item in enumerate(items):
            self.add(i, item)

    def add(self, index, change):
        i = index + 1
        while i < len(self.tree):
            self.tree[i] += change
            i += i & -i

    def prefix(self, count):                      # প্রথম count টির যোগফল
        total = 0
        while count:
            total += self.tree[count]
            count -= count & -count
        return total

    def between(self, left, right):
        return self.prefix(right + 1) - self.prefix(left)

f = Fenwick(sales)
print(f.between(1, 4))
f.add(3, 9)
print(f.between(1, 4), [i & -i for i in range(1, 9)])
```

```text [আউটপুট]
19
28 [1, 2, 1, 4, 1, 2, 1, 8]
```

`add` নেয় **পার্থক্য**, নতুন মান নয়: ১ থেকে ১০ হলে ৯।

### ৪. মিলিয়ে দেখা

```python
import random

random.seed(7)
data = [random.randint(0, 99) for _ in range(200)]
s, f = SegmentTree(data, lambda a, b: a + b, 0), Fenwick(data)
for _ in range(500):
    i, value = random.randrange(200), random.randint(0, 99)
    f.add(i, value - data[i])
    s.update(i, value)
    data[i] = value
    left, right = sorted((random.randrange(200), random.randrange(200)))
    assert s.query(left, right) == f.between(left, right) == sum(data[left:right + 1])
print("৫০০ বার মিলেছে")
```

```text [আউটপুট]
৫০০ বার মিলেছে
```

### ৫. কোনটি নেব

| প্রশ্ন | নিন |
| --- | --- |
| ডেটা বদলায় না | Prefix sum |
| বদলায়, শুধু যোগফল | Fenwick |
| বদলায়, min/max/GCD | Segment tree |
| পুরো **অংশ** একসাথে বদলায় | Segment tree + lazy propagation |

**Lazy propagation:** ম্যানেজারকে বলা "তোমার দলের সবার ৫ করে বাড়ল"। তিনি নোট রাখেন, নিচে জানান কেবল কেউ জিজ্ঞেস করলে।

ইন্টারভিউতে এগুলো কম আসে, প্রতিযোগিতায় প্রায়ই। প্রথমবার পড়ে "কখন লাগে" জানলেই যথেষ্ট।

## বলুন তো, Fenwick দিয়ে `min` কেন চলে না?



::: details উত্তর দেখুন
`between` চলে **বিয়োগ** করে: বড় জমা − ছোট জমা। যোগের উল্টো আছে, কিন্তু "প্রথম ৫টির সর্বনিম্ন ২" জেনে "শেষ ৩টির সর্বনিম্ন" বের করার উপায় নেই।
:::

## সাধারণ ভুল

**১. Fenwick-এ index ০ থেকে ঘোরা।** `0 & -0` শূন্য, `add` চিরকাল ঘোরে। ভেতরে সবসময় ১ থেকে।

**২. `add`-এ নতুন মান দেওয়া।** পার্থক্য দিন।

**৩. একবারের প্রশ্নে এত আয়োজন।** prefix sum বা সোজা `sum()`।

## পাঁচ লাইনে সারাংশ

1. বদল আর অংশের প্রশ্ন দুটোই থাকলে O(log n)-এর tree।
2. Segment tree-তে প্রতি বাবা দুই সন্তানের মিলিত উত্তর।
3. `combine` বদলালেই অন্য প্রশ্ন।
4. Fenwick ছোট, শুধু উল্টো করা যায় এমন কাজে।
5. ডেটা না বদলালে prefix sum-ই সেরা।

## নিজেকে যাচাই করুন

**১. ১০ লাখ উপাদানে একটি বদলে কয়টি ঘর লেখা হয়?**

::: details উত্তর
প্রায় ২০।
:::

**২. `tree[1]`-এ কী থাকে?**

::: details উত্তর
পুরো array-র উত্তর।
:::

## হাতে-কলমে

প্রতিটি সংখ্যার **ডানে** তার চেয়ে ছোট কয়টি? `[5, 2, 6, 1]` → `[2, 1, 1, 0]`। Fenwick দিয়ে।

::: details সমাধান
```python
def smaller_after(numbers):
    rank = {value: i for i, value in enumerate(sorted(set(numbers)))}
    seen, result = Fenwick([0] * len(rank)), []
    for n in reversed(numbers):
        result.append(seen.prefix(rank[n]))
        seen.add(rank[n], 1)
    return result[::-1]

print(smaller_after([5, 2, 6, 1]))
```

```text [আউটপুট]
[2, 1, 1, 0]
```
ডান থেকে এসে প্রতিবার জিজ্ঞেস: "আমার চেয়ে ছোট এ পর্যন্ত কয়জন?" O(n log n)।
:::

## একই কোড Java-তে

::: details Fenwick tree
```java
class Fenwick {
    private final long[] tree;

    Fenwick(int n) {
        tree = new long[n + 1];
    }

    void add(int index, long change) {
        for (int i = index + 1; i < tree.length; i += i & -i) tree[i] += change;
    }

    long prefix(int count) {
        long total = 0;
        for (int i = count; i > 0; i -= i & -i) total += tree[i];
        return total;
    }

    long between(int left, int right) {
        return prefix(right + 1) - prefix(left);
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [307. Range Sum Query - Mutable](https://leetcode.com/problems/range-sum-query-mutable/) (মাঝারি)
- [315. Count of Smaller Numbers After Self](https://leetcode.com/problems/count-of-smaller-numbers-after-self/) (কঠিন)

## রিভিশন

- অফিসের পদক্রমে এক কর্মী বদলালে কারা বদলান?
- `combine` ও `neutral` কী?
- কোন চার অবস্থায় কোন হাতিয়ার?
