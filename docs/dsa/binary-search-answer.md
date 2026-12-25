# ২২. উত্তরের উপর Binary Search

> **এই অধ্যায় শেষে পারবেন:** "সবচেয়ে কম কত হলে চলবে?" ধরনের প্রশ্ন চিনে উত্তরটিকেই binary search করতে।
>
> **আগে জানা দরকার:** [Binary Search](./searching-basic)

## গল্প দিয়ে শুরু

পরীক্ষার আগে ১১টি অধ্যায় পড়তে হবে ৮ ঘণ্টায়। ঘণ্টায় কত পাতা পড়লে শেষ হবে, অথচ সবচেয়ে কম কষ্টে? ৪০ পাতা পারলে ৪১-ও পারবেন, ৫০-ও। ১০ পাতায় না হলে ৯-এও হবে না। মানে গতির লাইনটি এমন: **না না না না হ্যাঁ হ্যাঁ হ্যাঁ**। প্রথম "হ্যাঁ" খুঁজলেই উত্তর।

## সহজ করে ভাবুন: না-না-হ্যাঁ-হ্যাঁ

```text
গতি:   1  2  3  4  5  6  7  8
চলে?   ✗  ✗  ✗  ✓  ✓  ✓  ✓  ✓
                ↑ উত্তর
```

সাজানো লিস্ট নেই, তবু binary search চলে, কারণ দরকার আসলে এই **একবারই বদলানো** হ্যাঁ/না। দুটি জিনিস লাগে:

1. উত্তরের সীমা: সবচেয়ে কম কত, সবচেয়ে বেশি কত হতে পারে
2. `can(x)`: x হলে চলবে কি?

## কোডে দেখি

### ১. ছাঁচ

```python
def first_true(low, high, can):
    while low < high:
        mid = (low + high) // 2
        if can(mid):
            high = mid          # চলে, আরও কম দেখি
        else:
            low = mid + 1       # চলে না, বাড়াও
    return low

print(first_true(1, 100, lambda x: x * x >= 50))
```

```text [আউটপুট]
8
```

এটি আগের অধ্যায়ের `lower_bound`-ই, শুধু লিস্টের জায়গায় একটি প্রশ্ন।

### ২. পড়ার গতি

প্রতি ঘণ্টায় একটি অধ্যায়ই ধরবেন, আগে শেষ হলে বাকি সময় বিশ্রাম।

```python
from math import ceil

def reading_speed(chapters, hours):
    def can(speed):
        return sum(ceil(pages / speed) for pages in chapters) <= hours

    return first_true(1, max(chapters), can)

print(reading_speed([3, 6, 7, 11], 8), reading_speed([30, 11, 23, 4, 20], 5))
```

```text [আউটপুট]
4 30
```

`max(chapters)`-ই সর্বোচ্চ যথেষ্ট গতি, কারণ এক ঘণ্টায় একটির বেশি অধ্যায় ধরা যায় না।

### ৩. জাহাজের ধারণক্ষমতা

পার্সেলগুলো **এই ক্রমেই** তুলতে হবে, ৫ দিনে সব পাঠাতে সবচেয়ে ছোট কত বড় জাহাজ লাগবে?

```python
def ship_capacity(weights, days):
    def can(capacity):
        used, load = 1, 0
        for w in weights:
            if load + w > capacity:
                used, load = used + 1, 0
            load += w
        return used <= days

    return first_true(max(weights), sum(weights), can)

print(ship_capacity([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5))
```

```text [আউটপুট]
15
```

নিচের সীমা `max(weights)`, কারণ সবচেয়ে ভারী পার্সেলটি অন্তত তোলা চাই। উপরের সীমা সব একদিনে।

`can` প্রতিবার O(n), আর মোট ডাক log(সীমা) বার: **O(n log S)**।

### ৪. উল্টোটি: সবচেয়ে বেশি কত?

তিনটি গরু বাঁধতে হবে খুঁটিতে, যেন সবচেয়ে কাছের দুটির দূরত্ব যত বেশি হয়। এবার লাইনটি **হ্যাঁ হ্যাঁ না না**, চাই শেষ "হ্যাঁ":

```python
def farthest(posts, cows):
    posts = sorted(posts)

    def can(gap):
        placed, last = 1, posts[0]
        for p in posts[1:]:
            if p - last >= gap:
                placed, last = placed + 1, p
        return placed >= cows

    return first_true(1, posts[-1] - posts[0] + 1, lambda gap: not can(gap)) - 1

print(farthest([1, 2, 4, 8, 9], 3))
```

```text [আউটপুট]
3
```

"প্রথম না"-এর ঠিক আগেরটিই "শেষ হ্যাঁ"। একটিই ছাঁচ মনে রাখলে চলে।

## বলুন তো, এই প্রশ্নে কি কৌশলটি চলবে?

"একটি লিস্টের যোগফল ঠিক ১০০ হতে কয়টি সংখ্যা নিতে হবে?"

::: details উত্তর দেখুন
না। ৩টিতে হয় মানে ৪টিতেও হবে, এমন নিশ্চয়তা নেই। হ্যাঁ/না একাধিকবার বদলাতে পারলে binary search ভুল দেবে।
:::

## সাধারণ ভুল

**১. একমুখী কি না যাচাই না করা।** নিজেকে জিজ্ঞেস করুন: "x চললে x + ১-ও চলবে?" উত্তর নিশ্চিত হ্যাঁ না হলে থামুন।

**২. সীমা ভুল ধরা।** জাহাজের নিচের সীমা ১ ধরলে `can`-এর ভেতরে একটি পার্সেল জাহাজের চেয়ে ভারী হয়ে যায়, হিসাব ভেঙে যায়।

**৩. দশমিক উত্তরে `low < high`।** দশমিকে নির্দিষ্ট সংখ্যক বার (যেমন ১০০) ঘুরুন, বা পার্থক্য যথেষ্ট ছোট হলে থামুন।

## পাঁচ লাইনে সারাংশ

1. "সবচেয়ে কম/বেশি কত হলে চলবে" মানে উত্তরের উপর binary search।
2. হ্যাঁ/না লাইনে বদল হবে একবারই।
3. `can(x)` লিখুন, তারপর সীমা ঠিক করুন।
4. সময় O(can × log সীমা)।
5. শেষ "হ্যাঁ" চাইলে প্রথম "না" − ১।

## নিজেকে যাচাই করুন

**১. প্রশ্নে কোন শব্দ দেখলে মনে পড়বে?**

::: details উত্তর
"minimum capacity", "smallest speed", "minimize the maximum", "maximize the minimum"।
:::

**২. সীমা ১০¹⁸ হলে কত ধাপ?**

::: details উত্তর
প্রায় ৬০।
:::

## হাতে-কলমে

কারখানার তিনটি মেশিন যথাক্রমে ২, ৩ ও ৭ মিনিটে একটি করে পণ্য বানায়, একসাথে চলে। ১০টি পণ্যের জন্য সবচেয়ে কম কত মিনিট?

::: details সমাধান
```python
def factory(machines, products):
    return first_true(1, min(machines) * products,
                      lambda t: sum(t // m for m in machines) >= products)

print(factory([2, 3, 7], 10))
```

```text [আউটপুট]
12
```
১১ মিনিটে ৫ + ৩ + ১ = ৯টি, ১২ মিনিটে ৬ + ৪ + ১ = ১১টি। তাই ১২।
:::

## একই কোড Java-তে

::: details পড়ার গতি
```java
class ReadingSpeed {
    static int slowest(int[] chapters, int hours) {
        int low = 1, high = 1;
        for (int pages : chapters) high = Math.max(high, pages);
        while (low < high) {
            int mid = low + (high - low) / 2;
            if (hoursNeeded(chapters, mid) <= hours) high = mid;
            else low = mid + 1;
        }
        return low;
    }

    private static long hoursNeeded(int[] chapters, int speed) {
        long total = 0;
        for (int pages : chapters) total += (pages + speed - 1) / speed;
        return total;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [875. Koko Eating Bananas](https://leetcode.com/problems/koko-eating-bananas/) (মাঝারি)
- [1011. Capacity To Ship Packages Within D Days](https://leetcode.com/problems/capacity-to-ship-packages-within-d-days/) (মাঝারি)
- [410. Split Array Largest Sum](https://leetcode.com/problems/split-array-largest-sum/) (কঠিন)
- [162. Find Peak Element](https://leetcode.com/problems/find-peak-element/) (মাঝারি)

## রিভিশন

- পড়ার গতির লাইনটি আঁকুন, কোনটি উত্তর?
- কৌশলটি চালাতে কোন দুটি জিনিস লাগে?
- একমুখী না হলে কী হয়?
