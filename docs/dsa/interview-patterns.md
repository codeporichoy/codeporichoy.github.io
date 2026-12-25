# ৫০. কোন প্রশ্নে কোন কৌশল

> **এই অধ্যায় শেষে পারবেন:** নতুন প্রশ্ন দেখে দুই মিনিটে সম্ভাব্য কৌশল বাছতে, আর ৮ সপ্তাহের একটি প্র্যাকটিস পরিকল্পনা চালাতে।
>
> **আগে জানা দরকার:** এই বইয়ের বাকি অধ্যায়গুলো

## গল্প দিয়ে শুরু

অভিজ্ঞ ডাক্তার রোগী দেখেই সব রোগের বই খোলেন না। জ্বর আর গলাব্যথা শুনে তিন-চারটি সম্ভাবনা মাথায় আসে, দুটি প্রশ্ন করেন, একটি থাকে। প্রোগ্রামিং প্রশ্নেও তা-ই: **লক্ষণ → সম্ভাবনা → যাচাই**। এই অধ্যায় সেই লক্ষণের তালিকা।

## সহজ করে ভাবুন: তিনটি সূত্র

1. **প্রশ্নের শব্দ** ("পরপর", "সবচেয়ে কম", "সব উপায়")
2. **ইনপুটের চেহারা** (সাজানো? tree? grid?)
3. **n-এর সীমা** (কত ধাপ চলবে?)

## কোডে দেখি

### ১. লক্ষণের তালিকা

| প্রশ্নে যা দেখবেন | আগে ভাবুন |
| --- | --- |
| সাজানো array, একটি খোঁজা | [Binary Search](./searching-basic) |
| "সবচেয়ে কম কত হলে চলবে" | [উত্তরের উপর Binary Search](./binary-search-answer) |
| সাজানো array-তে জোড়া | [Two Pointer](./two-pointer) |
| পরপর অংশ, সবচেয়ে লম্বা/ছোট | [Sliding Window](./sliding-window) |
| অংশের যোগফল, ঋণাত্মকও আছে | [Prefix Sum](./prefix-sum-technique) + dict |
| "আগে দেখেছি?", গোনা, দল | [Hashing](./hashing-problems) |
| পরের বড়/ছোট, ব্র্যাকেট | [Stack](./stack-problems) |
| সেরা k, চলন্ত median | [Heap](./heap-operations-problems) |
| সবচেয়ে কম ধাপ, স্তর ধরে | [BFS](./graph-traversal) |
| টুকরো গোনা, সংযোগ | [DFS](./graph-traversal) বা [Union-Find](./union-find-mst) |
| কোনটির আগে কোনটি | [Topological Sort](./topological-sort) |
| ওজনওয়ালা সবচেয়ে ছোট পথ | [Dijkstra](./shortest-path) |
| সব উপায় **লিখে দাও** | [Backtracking](./backtracking-intro) |
| কত উপায়, সর্বোচ্চ, সর্বনিম্ন | [DP](./dp-intro), আগে [Greedy](./greedy) ভেঙে দেখুন |
| শব্দের শুরু, autocomplete | [Trie](./trie) |
| Linked list, O(1) জায়গা | [ধীর ও দ্রুত আঙুল](./linked-list-problems) |

### ২. n দেখে ছাঁটাই

| n | সর্বোচ্চ | সাধারণত |
| --- | --- | --- |
| ≤ ২০ | O(2ⁿ) | Backtracking |
| ≤ ৫০০ | O(n³) | DP, Floyd |
| ≤ ৫,০০০ | O(n²) | দুই মাত্রার DP |
| ≤ ১০⁶ | O(n log n) | Sort, heap, binary search |
| বেশি | O(n) বা O(log n) | এক লুপ, গণিত |

### ৩. ৪৫ মিনিটের ইন্টারভিউ

| সময় | কাজ |
| --- | --- |
| ০–৫ | প্রশ্ন নিজের ভাষায় বলুন, সীমা ও কিনারা জিজ্ঞেস করুন |
| ৫–১০ | উদাহরণ হাতে করুন, সরল উপায় ও তার Big O **মুখে বলুন** |
| ১০–১৫ | উন্নত উপায়, কোড লেখার আগে সম্মতি নিন |
| ১৫–৩৫ | কোড, ভাবনা মুখে বলতে বলতে |
| ৩৫–৪৫ | উদাহরণ ধরে হাতে চালান, কিনারা, সময় ও জায়গা |

চুপ করে ঠিক কোড লেখার চেয়ে **ভাবনা শোনানো** বেশি নম্বর আনে। আটকালে বলুন: "আমি দেখছি X বারবার হচ্ছে, সেটি মনে রাখার উপায় খুঁজছি।"

### ৪. একটি প্রশ্ন, পুরো পথ

*"লেখা থেকে সর্বোচ্চ k টি অক্ষর বদলে একই অক্ষরের সবচেয়ে লম্বা টুকরো কত বড় করা যায়?"*

- **শব্দ:** "সবচেয়ে লম্বা টুকরো" → জানালা
- **শর্ত:** জানালার মাপ − সবচেয়ে বেশি অক্ষরের গণনা ≤ k
- **একমুখী?** জানালা ছোট করলে শর্ত ভাঙে না → চলবে

```python
def longest_repeat(text, k):
    counts, left, best = {}, 0, 0
    for right, ch in enumerate(text):
        counts[ch] = counts.get(ch, 0) + 1
        while right - left + 1 - max(counts.values()) > k:
            counts[text[left]] -= 1
            left += 1
        best = max(best, right - left + 1)
    return best

print(longest_repeat("AABABBA", 1), longest_repeat("ABAB", 2))
```

```text [আউটপুট]
4 4
```

### ৫. ৮ সপ্তাহের পরিকল্পনা

| সপ্তাহ | অধ্যায় | প্রতিদিন |
| --- | --- | --- |
| ১ | Part 1, আর array | ১টি অধ্যায় + ১টি সহজ |
| ২ | Two pointer থেকে string | ২টি সহজ |
| ৩ | Hashing, recursion, backtracking | ১ সহজ + ১ মাঝারি |
| ৪ | Search, sort, linked list | ১ সহজ + ১ মাঝারি |
| ৫ | Stack, queue, tree | ২ মাঝারি |
| ৬ | Heap, trie, graph | ২ মাঝারি |
| ৭ | Greedy, DP | ২ মাঝারি |
| ৮ | মিশ্র, ঘড়ি ধরে | ১টি পূর্ণ mock |

**২৫ মিনিটের নিয়ম:** ২৫ মিনিট চেষ্টা, না হলে সমাধান পড়ুন, **বন্ধ করে** নিজে লিখুন। তারপর ১, ৭ ও ৩০ দিন পর আবার। একবার দেখা সমাধান মনে থাকে না, ফিরে করা থাকে।

প্রতিটির পাশে এক লাইন: `Koko: "সবচেয়ে কম গতি" → উত্তরের উপর binary search`। দুই মাসে এই খাতাই আপনার সবচেয়ে দামি নোট।

## বলুন তো, কোন কৌশল?

(ক) ১০⁵ সংখ্যায় যোগফল k-র কয়টি অংশ, ঋণাত্মকও আছে। (খ) ১৫টি শহর একবার করে ঘুরে সবচেয়ে কম খরচে ফেরা। (গ) প্রতিদিন তালিকায় নতুন দাম আসে, যেকোনো সময় ৫ম সর্বোচ্চ চাই।

::: details উত্তর দেখুন
(ক) [Prefix sum + dict](./prefix-sum-technique), জানালা নয়, কারণ ঋণাত্মক আছে। (খ) n ≤ ২০, তাই কোন কোন শহর ঘোরা হয়েছে তার bitmask নিয়ে DP, O(2ⁿ × n²)। (গ) ৫ মাপের [min heap](./heap-operations-problems)।
:::

## সাধারণ ভুল

**১. কৌশল মুখস্থ, কারণ নয়।** প্রতিবার লিখুন **কেন** এটি চলে। প্রশ্ন ঘুরলেও কারণ ঘোরে না।

**২. কঠিন দিয়ে শুরু।** সহজগুলোই ছাঁচ শেখায়। প্রতি কৌশলে ৩টি সহজ, তারপর মাঝারি।

**৩. শুধু নতুন প্রশ্ন করা।** পুরোনো ১০টি আবার করা নতুন ১০টির চেয়ে বেশি কাজের।

## পাঁচ লাইনে সারাংশ

1. লক্ষণ, সম্ভাবনা, যাচাই।
2. শব্দ, ইনপুটের চেহারা আর n দেখুন।
3. সরল উপায় আগে মুখে বলুন।
4. ২৫ মিনিট চেষ্টা, তারপর পড়ে নিজে লেখা।
5. ১, ৭, ৩০ দিনে ফিরে করা।

## নিজেকে যাচাই করুন

**১. Greedy আর DP-র মধ্যে দ্বিধা হলে?**

::: details উত্তর
ছোট একটি উদাহরণে greedy ভাঙার চেষ্টা করুন। ভাঙলে DP।
:::

**২. "সব উপায় লিখে দাও" আর "কত উপায়" আলাদা কেন?**

::: details উত্তর
প্রথমটিতে উত্তরই ঘাতের হারে বড়, backtracking ছাড়া গতি নেই। দ্বিতীয়টি শুধু একটি সংখ্যা, DP-তে দ্রুত।
:::

## হাতে-কলমে

১৫ শহরের প্রশ্নটি ছোট করে লিখুন: দূরত্বের matrix থেকে সব শহর একবার ঘুরে শুরুতে ফেরার সর্বনিম্ন খরচ (bitmask DP)।

::: details সমাধান
```python
from functools import cache

def travelling_salesman(distance):
    n = len(distance)

    @cache
    def best(city, visited):
        if visited == (1 << n) - 1:
            return distance[city][0]
        return min(distance[city][nxt] + best(nxt, visited | 1 << nxt)
                   for nxt in range(n) if not visited >> nxt & 1)

    return best(0, 1)

print(travelling_salesman([[0, 10, 15, 20], [10, 0, 35, 25], [15, 35, 0, 30], [20, 25, 30, 0]]))
```

```text [আউটপুট]
80
```
`visited` একটি সংখ্যা, প্রতিটি bit এক শহর। ([Bit Manipulation](./bit-manipulation), [Recursion](./recursion-problems) ও [DP](./dp-intro) একসাথে!)
:::

## LeetCode-এ অনুশীলন

- [424. Longest Repeating Character Replacement](https://leetcode.com/problems/longest-repeating-character-replacement/) (মাঝারি)
- [42. Trapping Rain Water](https://leetcode.com/problems/trapping-rain-water/) (কঠিন)
- [621. Task Scheduler](https://leetcode.com/problems/task-scheduler/) (মাঝারি)
- [221. Maximal Square](https://leetcode.com/problems/maximal-square/) (মাঝারি)

## রিভিশন

- তিনটি সূত্র কী কী?
- তালিকার বাঁ দিক দেখে ডান দিক বলুন, অন্তত ১০টি।
- ২৫ মিনিটের নিয়মটি কী?
