# 🛠 Part 1: Project ও Revision

Part 1 শেষ! এবার শেখা জিনিসগুলো একসাথে কাজে লাগান।

## প্রজেক্ট: Big O মাপার যন্ত্র

মুখে "O(n²)" বলা এক কথা, নিজের চোখে দেখা আরেক কথা। এমন একটি টুল বানান যা যেকোনো ফাংশনকে n, 2n, 4n মাপের ডেটা দিয়ে চালিয়ে ধাপ বাড়ার হার দেখায়, আর আন্দাজ করে সেটি কোন Big O।

**বুদ্ধি:** ডেটা দ্বিগুণ করলে

| কাজ বাড়ে | তাহলে সম্ভবত |
| --- | --- |
| প্রায় ১ গুণ | O(1) বা O(log n) |
| প্রায় ২ গুণ | O(n) বা O(n log n) |
| প্রায় ৪ গুণ | O(n²) |
| প্রায় ৮ গুণ | O(n³) |

সেকেন্ডের বদলে **ধাপ** গুনুন, তাহলে ফল প্রতিবার একই আসে।

::: details একটি সমাধান
```python
class Counter:
    def __init__(self):
        self.steps = 0

    def tick(self):
        self.steps += 1

def linear(data, c):
    for _ in data:
        c.tick()

def all_pairs(data, c):
    for i in range(len(data)):
        for j in range(i + 1, len(data)):
            c.tick()

def halving(data, c):
    n = len(data)
    while n > 1:
        n //= 2
        c.tick()

def measure(func, n=256):
    results = []
    for size in (n, 2 * n, 4 * n):
        counter = Counter()
        func(range(size), counter)
        results.append(counter.steps)
    ratio = results[2] / results[1]
    guess = min([(1, "O(1) বা O(log n)"), (2, "O(n)"), (4, "O(n^2)"), (8, "O(n^3)")],
                key=lambda pair: abs(pair[0] - ratio))[1]
    return results, round(ratio, 2), guess

for func in (linear, all_pairs, halving):
    print(func.__name__, *measure(func))
```

```text [আউটপুট]
linear [256, 512, 1024] 2.0 O(n)
all_pairs [32640, 130816, 523776] 4.0 O(n^2)
halving [8, 9, 10] 1.11 O(1) বা O(log n)
```
:::

**আরও এগোতে:** `time.perf_counter()` দিয়ে সত্যিকারের সময় মেপে মেলান। `x in list` আর `x in set` পাশাপাশি রাখুন।

## মিশ্র প্রশ্ন

**১. প্রশ্নে লেখা n ≤ ১০⁵। O(n²) চলবে?**

::: details উত্তর
না, ১০¹⁰ ধাপ। লক্ষ্য রাখুন O(n log n) বা O(n)। ([Big O](./big-o-notation))
:::

**২. লুপের ভেতরে `if x in items_list`। কী বদলাবেন?**

::: details উত্তর
লুপের আগে `items_set = set(items_list)`। O(n²) থেকে O(n), বিনিময়ে O(n) জায়গা। ([Space](./space-complexity))
:::

**৩. প্রতি ১৫ মিনিটে বাস A, প্রতি ২০ মিনিটে বাস B। একসাথে ছাড়ার কত মিনিট পর আবার একসাথে?**

::: details উত্তর
লসাগু(১৫, ২০) = ৬০ মিনিট। ([গণিত](./mathematics))
:::

**৪. বাড়তি জায়গা ছাড়া জোড়াহীন সংখ্যা খুঁজবেন কীভাবে?**

::: details উত্তর
সবগুলোর XOR। ([Bit](./bit-manipulation))
:::

**৫. ১ কোটি সাজানো নামে একটি খুঁজতে সর্বোচ্চ কত ধাপ লাগা উচিত?**

::: details উত্তর
প্রায় ২৪, কারণ ২²⁴ ≈ ১.৬ কোটি। প্রতিবার অর্ধেক বাদ।
:::
