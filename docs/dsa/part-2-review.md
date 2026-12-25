# 🛠 Part 2: Project ও Revision

Array আর string-এর সব কৌশল হাতে এলো। এবার একসাথে।

## প্রজেক্ট: বিক্রির ড্যাশবোর্ড

দোকানের ৩০ দিনের লাভ-ক্ষতির লিস্ট (ক্ষতি ঋণাত্মক)। মালিক জানতে চান:

1. যেকোনো দুই তারিখের মধ্যে মোট, **সাথে সাথে**
2. সেরা টানা ৭ দিন
3. সবচেয়ে লাভজনক টানা সময়, যত দিনেরই হোক
4. কত টানা অংশের যোগফল ঠিক শূন্য

প্রতিটির জন্য আগে নিজে বলুন কোন কৌশল, তারপর লিখুন।

::: details একটি সমাধান
```python
class Dashboard:
    def __init__(self, profits):
        self.profits = profits
        self.prefix = [0]
        for p in profits:
            self.prefix.append(self.prefix[-1] + p)

    def between(self, first, last):              # prefix sum, দিন ১ থেকে
        return self.prefix[last] - self.prefix[first - 1]

    def best_run(self, days):                    # নির্দিষ্ট মাপের জানালা
        starts = range(1, len(self.profits) - days + 2)
        start = max(starts, key=lambda s: self.between(s, s + days - 1))
        return start, self.between(start, start + days - 1)

    def best_period(self):                       # Kadane
        current = best = self.profits[0]
        start, answer = 1, (1, 1)
        for day, p in enumerate(self.profits[1:], 2):
            if current < 0:
                current, start = 0, day
            current += p
            if current > best:
                best, answer = current, (start, day)
        return answer, best

    def zero_periods(self):                      # জমা + গণনা
        seen, count = {}, 0
        for total in self.prefix:
            count += seen.get(total, 0)
            seen[total] = seen.get(total, 0) + 1
        return count

shop = Dashboard([5, -2, 7, -9, 4, 6, -1, 3, -8, 2, 6, -6])
print("৩ থেকে ৮:", shop.between(3, 8))
print("সেরা ৭ দিন:", shop.best_run(7))
print("সেরা সময়:", shop.best_period())
print("শূন্য অংশ:", shop.zero_periods())
```

```text [আউটপুট]
৩ থেকে ৮: 10
সেরা ৭ দিন: (5, 12)
সেরা সময়: ((1, 8), 13)
শূন্য অংশ: 6
```
:::

**আরও এগোতে:** বিক্রির ডেটা [CSV ফাইল](/python/file-handling) থেকে পড়ুন।

## মিশ্র প্রশ্ন

প্রতিটিতে বলুন **কোন কৌশল**:

**১. সাজানো লিস্টে এমন দুটি সংখ্যা, যাদের পার্থক্য সবচেয়ে কম।**

::: details উত্তর
কৌশলেরও দরকার নেই: সাজানো হলে উত্তর পাশাপাশি দুটির মধ্যেই। এক লুপ।
:::

**২. ১০ লাখ বার প্রশ্ন: index l থেকে r পর্যন্ত যোগফল কত?**

::: details উত্তর
[Prefix Sum](./prefix-sum-technique), প্রতি প্রশ্নে O(1)।
:::

**৩. একটি লেখার সবচেয়ে লম্বা টুকরো, যাতে সর্বোচ্চ ৩ রকম অক্ষর।**

::: details উত্তর
বদলানো মাপের [জানালা](./sliding-window), সাথে গণনার dict।
:::

**৪. সাজানো লিস্টে যোগফল ১০০, এমন দুটি সংখ্যা, O(1) জায়গায়।**

::: details উত্তর
[Two Pointer](./two-pointer), দুই প্রান্ত থেকে।
:::

**৫. লাভ-ক্ষতির লিস্টে সেরা টানা সময়।**

::: details উত্তর
[Kadane](./kadanes-algorithm)।
:::

**৬. n × n ছবি ১৮০° ঘোরাবেন কীভাবে?**

::: details উত্তর
৯০° দুবার, অথবা সারির ক্রম উল্টে প্রতিটি সারিও উল্টান। ([Matrix](./matrix-2d-arrays))
:::
