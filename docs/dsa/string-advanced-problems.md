# ১৫. String-এর বিখ্যাত প্রশ্ন

> **এই অধ্যায় শেষে পারবেন:** ইন্টারভিউয়ের সাতটি বহুল জিজ্ঞাসিত string প্রশ্ন সমাধান করতে, আর প্রতিটির মূল বুদ্ধি এক লাইনে বলতে।
>
> **আগে জানা দরকার:** [Sliding Window](./sliding-window), [String-এর ভেতরে](./strings-basics)

## গল্প দিয়ে শুরু

এক বন্ধু ২০০টি প্রশ্নের সমাধান মুখস্থ করে ইন্টারভিউতে গেল, প্রশ্ন একটু ঘুরিয়ে দিতেই শেষ। আরেকজন করেছিল মাত্র ৩০টি, তবে প্রতিটির পাশে লিখেছিল: "**কোন বুদ্ধিতে হলো**"। সে নতুন প্রশ্নেও চিনে ফেলল। এই অধ্যায় দ্বিতীয় বন্ধুর খাতা।

## সহজ করে ভাবুন: চার রকম চাবি

| প্রশ্নে যা থাকে | চাবি |
| --- | --- |
| "সবচেয়ে ছোট/লম্বা টুকরো, শর্তসহ" | জানালা |
| "উল্টালেও এক" | মাঝখান থেকে দুদিকে |
| "ভাঙা যাবে কি?" | আগের উত্তর মনে রাখা (DP) |
| "পরপর একই অক্ষর" | গুনতে গুনতে চলা |

## কোডে দেখি

### ১. সবার মিলিত শুরু

```python
def common_prefix(words):
    prefix = words[0]
    for word in words[1:]:
        while not word.startswith(prefix):
            prefix = prefix[:-1]
    return prefix

print(common_prefix(["flower", "flow", "flight"]), repr(common_prefix(["dog", "car"])))
```

```text [আউটপুট]
fl ''
```

### ২. সবচেয়ে লম্বা palindrome টুকরো

প্রতিটি জায়গাকে মাঝখান ধরে দুদিকে ছড়ান। মাঝখান **অক্ষরও** হতে পারে (`aba`), **দুই অক্ষরের ফাঁকও** (`abba`):

```python
def longest_palindrome(text):
    best = ""
    for centre in range(len(text)):
        for left, right in ((centre, centre), (centre, centre + 1)):
            while left >= 0 and right < len(text) and text[left] == text[right]:
                left, right = left - 1, right + 1
            piece = text[left + 1:right]
            if len(piece) > len(best):
                best = piece
    return best

print(longest_palindrome("babad"), longest_palindrome("cbbd"))
```

```text [আউটপুট]
bab bb
```

সময় O(n²), যা সব টুকরো পরীক্ষার O(n³)-এর চেয়ে অনেক ভালো।

### ৩. সব অক্ষর আছে, এমন সবচেয়ে ছোট জানালা

```python
from collections import Counter

def min_window(text, need):
    missing, left = Counter(need), 0
    remaining, best = len(need), ""
    for right, ch in enumerate(text):
        if missing[ch] > 0:
            remaining -= 1
        missing[ch] -= 1
        while remaining == 0:
            if not best or right - left + 1 < len(best):
                best = text[left:right + 1]
            missing[text[left]] += 1
            if missing[text[left]] > 0:
                remaining += 1
            left += 1
    return best

print(min_window("ADOBECODEBANC", "ABC"))
```

```text [আউটপুট]
BANC
```

`missing` ঋণাত্মক মানে "দরকারের চেয়ে বেশি আছে", ফেলে দিলেও ক্ষতি নেই। শূন্যের উপরে উঠলেই জানালা অসম্পূর্ণ।

### ৪. লেখা কি অভিধানের শব্দে ভাঙে?

`"আমিভাতখাই"` কি `আমি`, `ভাত`, `খাই`-এ ভাঙে? `ok[i]` মানে "প্রথম i অক্ষর ভাঙা যায়":

```python
def word_break(text, words):
    words = set(words)
    ok = [True] + [False] * len(text)
    for end in range(1, len(text) + 1):
        ok[end] = any(ok[start] and text[start:end] in words for start in range(end))
    return ok[-1]

print(word_break("আমিভাতখাই", ["আমি", "ভাত", "খাই"]), word_break("catsandog", ["cats", "dog", "sand", "and", "cat"]))
```

```text [আউটপুট]
True False
```

এটি আপনার প্রথম দিকের DP। পুরো ব্যাখ্যা [DP](./dp-intro) অধ্যায়ে।

### ৫. চেপে লেখা

```python
from itertools import groupby

def compress(text):
    short = "".join(ch + str(len(list(group))) for ch, group in groupby(text))
    return short if len(short) < len(text) else text

print(compress("aaabbc"), compress("aaaaabbb"), compress("abc"))
```

```text [আউটপুট]
aaabbc a5b3 abc
```

### ৬. Wildcard: `?` আর `*`

`?` ঠিক একটি অক্ষর, `*` যত খুশি (শূন্যও)। ফাইল খোঁজার `*.py` এভাবেই চলে।

```python
def matches(text, pattern):
    ok = [True] + [False] * len(text)
    for p in pattern:
        new = [ok[0] and p == "*"]
        for i, ch in enumerate(text):
            if p == "*":
                new.append(ok[i + 1] or new[i])
            else:
                new.append(ok[i] and p in (ch, "?"))
        ok = new
    return ok[-1]

print(matches("main.py", "*.py"), matches("cat", "c?t"), matches("cat", "c?"))
```

```text [আউটপুট]
True True False
```

`*`-এর জন্য দুটি পথ: কিছুই না নিলাম (`ok[i + 1]`), অথবা আরও একটি অক্ষর নিলাম (`new[i]`)।

### ৭. একই অক্ষর ছাড়া সবচেয়ে লম্বা

[Sliding Window](./sliding-window)-এ `longest_unique` হিসেবে করেছেন। এখন আবার না দেখে লিখুন।

## বলুন তো, `min_window("aa", "aa")` কী দেবে?

```python
print(min_window("aa", "aa"), repr(min_window("a", "aa")))
```

::: details উত্তর দেখুন
```text [আউটপুট]
aa ''
```

দুটি `a`-ই লাগবে। তাই শুধু "অক্ষরটি আছে কি না" নয়, **কয়টি** লাগবে তা গুনতে হয়। দ্বিতীয়টিতে সম্ভব নয়, তাই খালি।
:::

## সাধারণ ভুল

**১. Palindrome-এ শুধু বিজোড় মাঝখান।** `abba` ধরা পড়ে না।

**২. `word_break`-এ লোভ করে প্রথম মেলা শব্দ নেওয়া।** `catsand`-এ `cats` নিলে বাকি `and` থাকে; `cat` নিলে `sand`। সব সম্ভাবনা রাখতে হয়।

**৩. `compress`-এ ছোট না হলেও চাপা লেখা দেওয়া।** `aaabbc` থেকে `a3b2c1` ৬ অক্ষরই, লাভ নেই।

## পাঁচ লাইনে সারাংশ

1. সবচেয়ে ছোট শর্তসহ টুকরো: জানালা ও `missing` গণনা।
2. Palindrome: প্রতিটি মাঝখান থেকে, জোড় ও বিজোড়।
3. Word break: `ok[i]` আগের `ok` থেকে।
4. `*` মানে হয় কিছু না, নয় আরেকটি অক্ষর।
5. প্রতিটি প্রশ্নের পাশে লিখে রাখুন কোন বুদ্ধি।

## নিজেকে যাচাই করুন

**১. Palindrome টুকরো O(n)-এ সম্ভব?**

::: details উত্তর
হ্যাঁ, Manacher's algorithm। ইন্টারভিউতে O(n²) সমাধানই সাধারণত যথেষ্ট, নামটি জানা থাকুক।
:::

**২. `min_window` কেন O(n)?**

::: details উত্তর
`left` আর `right` দুজনেই শুধু সামনে যায়।
:::

## হাতে-কলমে

একটি লেখায় মোট কয়টি palindrome টুকরো আছে গুনুন। `"aaa"` → ৬।

::: details সমাধান
```python
def count_palindromes(text):
    count = 0
    for centre in range(len(text)):
        for left, right in ((centre, centre), (centre, centre + 1)):
            while left >= 0 and right < len(text) and text[left] == text[right]:
                count += 1
                left, right = left - 1, right + 1
    return count

print(count_palindromes("aaa"), count_palindromes("abc"))
```

```text [আউটপুট]
6 3
```
:::

## একই কোড Java-তে

::: details মিলিত শুরু
```java
public String longestCommonPrefix(String[] strs) {
    if (strs.length == 0) return "";
    String prefix = strs[0];
    for (int i = 1; i < strs.length; i++) {
        while (strs[i].indexOf(prefix) != 0) {
            prefix = prefix.substring(0, prefix.length() - 1);
            if (prefix.isEmpty()) return "";
        }
    }
    return prefix;
}
```
:::

::: details word break
```java
public boolean wordBreak(String s, List<String> wordDict) {
    boolean[] dp = new boolean[s.length() + 1];
    dp[0] = true;
    for (int i = 1; i <= s.length(); i++) {
        for (int j = 0; j < i; j++) {
            if (dp[j] && wordDict.contains(s.substring(j, i))) {
                dp[i] = true;
                break;
            }
        }
    }
    return dp[s.length()];
}
```
:::

::: details সবচেয়ে ছোট জানালা
```java
public String minWindow(String s, String t) {
    int[] count = new int[128];
    for (char c : t.toCharArray()) count[c]++;
    int from = 0, to = 0, minLen = Integer.MAX_VALUE, cnt = t.length(), start = 0;
    while (to < s.length()) {
        if (count[s.charAt(to++)]-- > 0) cnt--;
        while (cnt == 0) {
            if (to - from < minLen) {
                minLen = to - from;
                start = from;
            }
            if (count[s.charAt(from++)]++ == 0) cnt++;
        }
    }
    return minLen == Integer.MAX_VALUE ? "" : s.substring(start, start + minLen);
}
```
:::

::: details চেপে লেখা (একটি হলে ১ লেখে না)
```java
public String compress(String s) {
    if (s == null || s.isEmpty()) return s;
    StringBuilder sb = new StringBuilder();
    int count = 1;
    for (int i = 0; i < s.length(); i++) {
        if (i + 1 < s.length() && s.charAt(i) == s.charAt(i + 1)) {
            count++;
        } else {
            sb.append(s.charAt(i));
            if (count > 1) {
                sb.append(count);
            }
            count = 1;
        }
    }
    String compressedString = sb.toString();
    return compressedString.length() < s.length() ? compressedString : s;
}
```
:::

::: details wildcard
```java
public boolean isMatch(String s, String p) {
    boolean[][] dp = new boolean[s.length() + 1][p.length() + 1];
    dp[0][0] = true;
    for (int j = 1; j <= p.length(); j++) {
        if (p.charAt(j - 1) == '*') dp[0][j] = dp[0][j - 1];
    }
    for (int i = 1; i <= s.length(); i++) {
        for (int j = 1; j <= p.length(); j++) {
            if (p.charAt(j - 1) == '?' || s.charAt(i - 1) == p.charAt(j - 1)) {
                dp[i][j] = dp[i - 1][j - 1];
            } else if (p.charAt(j - 1) == '*') {
                dp[i][j] = dp[i - 1][j] || dp[i][j - 1];
            }
        }
    }
    return dp[s.length()][p.length()];
}
```
:::

## LeetCode-এ অনুশীলন

- [14. Longest Common Prefix](https://leetcode.com/problems/longest-common-prefix/) (সহজ)
- [5. Longest Palindromic Substring](https://leetcode.com/problems/longest-palindromic-substring/) (মাঝারি)
- [76. Minimum Window Substring](https://leetcode.com/problems/minimum-window-substring/) (কঠিন)
- [139. Word Break](https://leetcode.com/problems/word-break/) (মাঝারি)
- [647. Palindromic Substrings](https://leetcode.com/problems/palindromic-substrings/) (মাঝারি)
- [44. Wildcard Matching](https://leetcode.com/problems/wildcard-matching/) (কঠিন)

## রিভিশন

- চার রকম চাবি বলুন।
- `missing` ঋণাত্মক মানে কী?
- Palindrome-এ দুই রকম মাঝখান কেন?
