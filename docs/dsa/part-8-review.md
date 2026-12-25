# 🛠 Part 8: Project ও Revision

শেষ Part! এবার পুরো বই একসাথে।

## প্রজেক্ট: মাসের বাজেট পরিকল্পক

২০ (হাজার) টাকার বাজেট। প্রতিটি কেনাকাটার দাম ও আনন্দ আছে।

1. সর্বোচ্চ আনন্দের তালিকা (DP), **কোন কোনটি** সেটিও
2. একই কাজ greedy দিয়ে, তারপর তুলনা
3. কাজগুলোর সময় থেকে সবচেয়ে বেশি কয়টি করা যায়

::: details একটি সমাধান
```python
def best_plan(items, budget):
    best = [[0] * (budget + 1) for _ in range(len(items) + 1)]
    for i, (_, price, joy) in enumerate(items, 1):
        for b in range(budget + 1):
            best[i][b] = best[i - 1][b]
            if price <= b:
                best[i][b] = max(best[i][b], best[i - 1][b - price] + joy)
    chosen, b = [], budget
    for i in range(len(items), 0, -1):
        if best[i][b] != best[i - 1][b]:
            name, price, _ = items[i - 1]
            chosen.append(name)
            b -= price
    return best[-1][budget], chosen[::-1]

def greedy_plan(items, budget):
    joy_total, chosen = 0, []
    for name, price, joy in sorted(items, key=lambda x: -x[2] / x[1]):
        if price <= budget:
            budget -= price
            joy_total += joy
            chosen.append(name)
    return joy_total, chosen

def most_events(events):
    count, free_at = 0, 0
    for start, end in sorted(events, key=lambda e: e[1]):
        if start >= free_at:
            count, free_at = count + 1, end
    return count

shopping = [("Course", 9, 60), ("Shoes", 5, 38), ("Trip", 11, 72), ("Books", 4, 25)]
print("DP    :", best_plan(shopping, 20))
print("Greedy:", greedy_plan(shopping, 20))
print("কাজ:", most_events([(9, 11), (10, 12), (11, 13), (13, 15), (9, 15)]))
```

```text [আউটপুট]
DP    : (135, ['Shoes', 'Trip', 'Books'])
Greedy: (123, ['Shoes', 'Course', 'Books'])
কাজ: 3
```

দুই উত্তরের পার্থক্য দেখুন, আর নিজের মতো সংখ্যা বদলে খুঁজুন কখন দুটি মেলে।
:::

## মিশ্র প্রশ্ন

পুরো বই থেকে। প্রতিটিতে কৌশল আর Big O বলুন।

**১. ১ লাখ কর্মীর বেতন থেকে সেরা ১০।**

::: details উত্তর
১০ মাপের min heap, O(n log ১০)। ([Heap-এর কৌশল](./heap-operations-problems))
:::

**২. দুই লেখার সবচেয়ে লম্বা মিল (পরপর না হলেও চলে)।**

::: details উত্তর
LCS, O(n × m)। ([DP: দুই লেখা](./dp-strings))
:::

**৩. প্রতি মুহূর্তে একটি মান বদলায়, আর প্রশ্ন আসে "l থেকে r-এর সর্বোচ্চ?"**

::: details উত্তর
[Segment tree](./segment-tree), দুটোই O(log n)।
:::

**৪. সব জায়গায় Wi-Fi তার, মোট তার সবচেয়ে কম।**

::: details উত্তর
[Minimum spanning tree](./union-find-mst), Kruskal, O(E log E)।
:::

**৫. ৫ জন বন্ধু কত রকমে লাইনে দাঁড়ায়, সব লিখে দিন।**

::: details উত্তর
[Backtracking](./backtracking-intro), ৫! = ১২০।
:::

**৬. নোট ১, ৫, ১০, ২৫। ৩০ টাকা সবচেয়ে কম নোটে। Greedy চলবে?**

::: details উত্তর
এই নোটগুলোয় চলে: ২৫ + ৫। কিন্তু নোট বদলালে নিশ্চিত নয়, সন্দেহ হলে DP। ([Greedy](./greedy))
:::

## এরপর কী?

আপনি পুরো বই শেষ করেছেন! এখন [কোন প্রশ্নে কোন কৌশল](./interview-patterns)-এর ৮ সপ্তাহের পরিকল্পনা ধরুন। আর এই জ্ঞান বড় সফটওয়্যারে কীভাবে লাগে দেখতে যান [System Design](/system-design/)-এ।
