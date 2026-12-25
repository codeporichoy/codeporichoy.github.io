# ১৭. Hashing-এর কৌশল: "আগে দেখেছি কি?"

> **এই অধ্যায় শেষে পারবেন:** dict আর set দিয়ে দুই লুপের কাজ এক লুপে নামাতে, আর কখন কী key রাখতে হবে ঠিক করতে।
>
> **আগে জানা দরকার:** [Hash Table](./hashing-intro), [Prefix Sum](./prefix-sum-technique)

## গল্প দিয়ে শুরু

মেলায় প্রত্যেকের হাতে একটি সংখ্যা। যে দুজনের যোগফল ১০০, তারা পুরস্কার পাবে। সবাই যদি সবাইকে জিজ্ঞেস করে, সন্ধ্যা হয়ে যাবে। একজন বোর্ড টাঙাল। যে আসে, আগে দেখে বোর্ডে তার **দরকারি সংখ্যাটি** আছে কি না। না থাকলে নিজেরটা লিখে রেখে যায়। পরেরজন এসে ঠিকই পেয়ে যাবে।

## সহজ করে ভাবুন: বোর্ডে কী লিখব?

Hashing-এর প্রশ্নে আসল সিদ্ধান্ত একটিই: **key কী হবে, value কী হবে**।

| প্রশ্ন | Key | Value |
| --- | --- | --- |
| জোড়ার যোগফল | সংখ্যা | কোথায় দেখেছি |
| কতবার আছে | জিনিস | গণনা |
| এক দলের জিনিস | দলের পরিচয় | সদস্যদের লিস্ট |
| যোগফল k-র অংশ | এ পর্যন্ত জমা | কতবার, বা প্রথম কোথায় |

## কোডে দেখি

### ১. Two Sum

```python
def two_sum(numbers, target):
    board = {}
    for i, n in enumerate(numbers):
        if target - n in board:
            return board[target - n], i
        board[n] = i
    return None

print(two_sum([2, 7, 11, 15], 9), two_sum([3, 3], 6), two_sum([5], 10))
```

```text [আউটপুট]
(0, 1) (0, 1) None
```

**আগে খোঁজা, পরে লেখা।** উল্টো করলে `[5]`, ১০-এ সংখ্যাটি নিজের সাথেই জোড়া বাঁধত।

### ২. গোনা, আর প্রথম যে আবার এলো

```python
from collections import Counter

words = "চা কফি চা জুস কফি চা".split()
print(Counter(words).most_common(2), len(set(words)))

def first_repeated(items):
    """সবচেয়ে আগে শুরু হওয়া উপাদান, যা পরে আবার এসেছে"""
    counts = Counter(items)
    return next((x for x in items if counts[x] > 1), None)

print(first_repeated([10, 5, 3, 4, 3, 5, 6]))
```

```text [আউটপুট]
[('চা', 3), ('কফি', 2)] 3
5
```

### ৩. দল বানানো: anagram

একই দলের সবার জন্য **একই key** চাই। অক্ষর সাজালে `eat`, `tea`, `ate` সবাই `aet`:

```python
from collections import defaultdict

def group_anagrams(words):
    groups = defaultdict(list)
    for word in words:
        groups["".join(sorted(word))].append(word)
    return list(groups.values())

print(group_anagrams(["eat", "tea", "tan", "ate", "nat", "bat"]))
```

```text [আউটপুট]
[['eat', 'tea', 'ate'], ['tan', 'nat'], ['bat']]
```

### ৪. যোগফল ০, আর সবচেয়ে লম্বা যোগফল k

```python
def has_zero_sum(numbers):
    seen, running = {0}, 0
    for n in numbers:
        running += n
        if running in seen:
            return True
        seen.add(running)
    return False

def longest_sum(numbers, k):
    first, running, best = {0: -1}, 0, 0
    for i, n in enumerate(numbers):
        running += n
        if running - k in first:
            best = max(best, i - first[running - k])
        first.setdefault(running, i)
    return best

print(has_zero_sum([4, 2, -3, 1, 6]), has_zero_sum([4, 2, 1]))
print(longest_sum([10, 5, 2, 7, 1, 9], 15))
```

```text [আউটপুট]
True False
4
```

সবচেয়ে **লম্বা** চাই, তাই একই জমার **প্রথম** জায়গাটিই রাখি, `setdefault` দিয়ে।

### ৫. টানা সংখ্যার সারি

`[100, 4, 200, 1, 3, 2]`-এ ১, ২, ৩, ৪ আছে, মাপ ৪। না সাজিয়ে O(n)-এ:

```python
def longest_streak(numbers):
    numbers, best = set(numbers), 0
    for n in numbers:
        if n - 1 not in numbers:          # n কি কোনো সারির শুরু?
            end = n
            while end + 1 in numbers:
                end += 1
            best = max(best, end - n + 1)
    return best

print(longest_streak([100, 4, 200, 1, 3, 2]))
```

```text [আউটপুট]
4
```

ভেতরের `while` শুধু সারির **শুরু** থেকে চলে, তাই প্রতিটি সংখ্যা মোটে একবার হাঁটা হয়। ওই একটি `if` না থাকলে O(n²)।

### ৬. Set-এর অঙ্ক

```python
monday, tuesday = {"রিনা", "করিম", "মিতা"}, {"করিম", "সুমন"}
print(monday & tuesday, len(monday | tuesday), sorted(monday - tuesday), len(monday ^ tuesday))
```

```text [আউটপুট]
{'করিম'} 4 ['মিতা', 'রিনা'] 3
```

`&` দুদিনই এসেছে, `|` অন্তত একদিন, `-` শুধু সোমবার, `^` ঠিক একদিন।

## বলুন তো, আউটপুট কী?

```python
numbers = [3, 2, 4]
board = {n: i for i, n in enumerate(numbers)}
print([(i, board[6 - n]) for i, n in enumerate(numbers) if 6 - n in board])
```

::: details উত্তর দেখুন
```text [আউটপুট]
[(0, 0), (1, 2), (2, 1)]
```

প্রথম জোড়া `(0, 0)`: ৩ নিজের সাথেই জোড়া বেঁধেছে! পুরো বোর্ড আগে বানালে `board[6 - n] != i` শর্ত লাগে।
:::

## সাধারণ ভুল

**১. দুবার খোঁজা।** `if x in d: d[x] += 1 else: d[x] = 1`-এর বদলে `Counter` বা `defaultdict(int)`।

**২. লিস্টকে key করা।** `tuple(...)` বা `"".join(...)` করুন।

**৩. ছোট জায়গার প্রশ্নে dict।** ইনপুট সাজানো থাকলে [Two Pointer](./two-pointer)-এ O(1) জায়গায় হয়।

## পাঁচ লাইনে সারাংশ

1. আগে ঠিক করুন key কী, value কী।
2. আগে খুঁজুন, পরে লিখুন।
3. এক দলের সবার একই key বানান।
4. যোগফলের অংশে জমা (prefix) হলো key।
5. টানা সারি গুনুন শুধু শুরু থেকে।

## নিজেকে যাচাই করুন

**১. Two Sum: সাজিয়ে two pointer, না dict?**

::: details উত্তর
Index চাইলে বা একবারই করলে dict, O(n)। আগেই সাজানো থাকলে two pointer, O(1) জায়গা।
:::

**২. `group_anagrams`-এ সাজানো ছাড়া আর কী key হতে পারে?**

::: details উত্তর
২৬ অক্ষরের গণনার tuple। লম্বা শব্দে দ্রুত।
:::

## হাতে-কলমে

দুটি লেখা কি একই ছাঁচের? `"egg"`–`"add"` হ্যাঁ, `"foo"`–`"bar"` না। প্রতিটি অক্ষর ঠিক একটি অক্ষরে বদলায়।

::: details সমাধান
```python
def same_pattern(a, b):
    if len(a) != len(b):
        return False
    forward, backward = {}, {}
    for x, y in zip(a, b):
        if forward.setdefault(x, y) != y or backward.setdefault(y, x) != x:
            return False
    return True

print(same_pattern("egg", "add"), same_pattern("foo", "bar"), same_pattern("ab", "aa"))
```

```text [আউটপুট]
True False False
```
দুই দিকেই মেলাতে হয়, নইলে `"ab"`–`"aa"` ভুল করে পাস করত।
:::

## একই কোড Java-তে

::: details Two Sum
```java
public int[] twoSum(int[] nums, int target) {
    Map<Integer, Integer> map = new HashMap<>();
    for (int i = 0; i < nums.length; i++) {
        int complement = target - nums[i];
        if (map.containsKey(complement)) return new int[]{map.get(complement), i};
        map.put(nums[i], i);
    }
    return new int[]{-1, -1};
}
```
:::

::: details যোগফল ০
```java
public boolean hasZeroSumSubarray(int[] arr) {
    Set<Integer> set = new HashSet<>();
    int sum = 0;
    for (int x : arr) {
        sum += x;
        if (sum == 0 || set.contains(sum)) return true;
        set.add(sum);
    }
    return false;
}
```
:::

::: details গোনা
```java
public Map<Integer, Integer> countFreq(int[] arr) {
    Map<Integer, Integer> map = new HashMap<>();
    for (int x : arr) map.put(x, map.getOrDefault(x, 0) + 1);
    return map;
}
```
:::

::: details anagram-এর দল
```java
public List<List<String>> groupAnagrams(String[] strs) {
    Map<String, List<String>> map = new HashMap<>();
    for (String s : strs) {
        char[] ca = s.toCharArray();
        Arrays.sort(ca);
        String key = String.valueOf(ca);
        if (!map.containsKey(key)) map.put(key, new ArrayList<>());
        map.get(key).add(s);
    }
    return new ArrayList<>(map.values());
}
```
:::

## LeetCode-এ অনুশীলন

- [1. Two Sum](https://leetcode.com/problems/two-sum/) (সহজ)
- [49. Group Anagrams](https://leetcode.com/problems/group-anagrams/) (মাঝারি)
- [128. Longest Consecutive Sequence](https://leetcode.com/problems/longest-consecutive-sequence/) (মাঝারি)
- [205. Isomorphic Strings](https://leetcode.com/problems/isomorphic-strings/) (সহজ)
- [347. Top K Frequent Elements](https://leetcode.com/problems/top-k-frequent-elements/) (মাঝারি)

## রিভিশন

- মেলার বোর্ডে আগে কোন কাজ, পরে কোনটি?
- Anagram-এর দলের key কী?
- টানা সারিতে `if n - 1 not in numbers` কী বাঁচায়?
