# 🛠 Part 4: Project ও Revision

খোঁজা ও সাজানো, প্রায় সব সফটওয়্যারের ভিত।

## প্রজেক্ট: ফলাফলের তালিকা

ছাত্রদের নাম ও নম্বর আছে। বানান:

1. নম্বর অনুযায়ী মেধাতালিকা; নম্বর এক হলে নাম ধরে, আর **একই নম্বরে একই স্থান**
2. "৭০ থেকে ৮৫-র মধ্যে কতজন?" O(log n)-এ
3. বৃত্তির ন্যূনতম নম্বর কত রাখলে সর্বোচ্চ ৩ জন পাবে?

::: details একটি সমাধান
```python
from bisect import bisect_left, bisect_right

class ResultSheet:
    def __init__(self, students):
        self.ranking = sorted(students, key=lambda s: (-s[1], s[0]))
        self.marks = sorted(mark for _, mark in students)

    def table(self):
        place = 0
        for i, (name, mark) in enumerate(self.ranking):
            if i == 0 or mark != self.ranking[i - 1][1]:
                place = i + 1
            yield place, name, mark

    def between(self, low, high):
        return bisect_right(self.marks, high) - bisect_left(self.marks, low)

    def cutoff(self, seats):
        low, high = 0, 101
        while low < high:
            mid = (low + high) // 2
            if self.between(mid, 100) <= seats:
                high = mid
            else:
                low = mid + 1
        return low

sheet = ResultSheet([("Rina", 88), ("Karim", 72), ("Mita", 88), ("Sumon", 95), ("Joy", 60), ("Tuli", 81)])
for row in sheet.table():
    print(*row)
print(sheet.between(70, 85), sheet.cutoff(3))
```

```text [আউটপুট]
1 Sumon 95
2 Mita 88
2 Rina 88
4 Tuli 81
5 Karim 72
6 Joy 60
2 82
```

`cutoff` হলো [উত্তরের উপর binary search](./binary-search-answer): নম্বর বাড়লে প্রাপক কেবল কমে।
:::

## মিশ্র প্রশ্ন

**১. ১০ লাখ লোকের বয়স সাজাবেন। কোন sort?**

::: details উত্তর
Counting sort: মান ০ থেকে ১৫০-র মধ্যে, তাই O(n)। ([Merge ও Quick](./merge-quick-sort))
:::

**২. প্রায় সাজানো ২০টি উপাদান?**

::: details উত্তর
Insertion sort। ([সহজ তিন Sort](./sorting-basic))
:::

**৩. `while left <= right`-এর সাথে `right = mid` লিখলে?**

::: details উত্তর
left = right = mid হলে আর কিছু বদলায় না, লুপ থামে না। ([Binary Search](./searching-basic))
:::

**৪. "সবচেয়ে বড় ভাগটি যেন সবচেয়ে ছোট হয়" দেখে কী মনে পড়বে?**

::: details উত্তর
উত্তরের উপর binary search: "সর্বোচ্চ ভাগ x হলে চলবে?"
:::

**৫. ১ কোটি সংখ্যার মাঝেরটি (median) চাই, পুরো সাজানো ছাড়া।**

::: details উত্তর
Quickselect, গড়ে O(n)।
:::
