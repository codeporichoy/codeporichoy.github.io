# ১৪. লেখার ভেতরে লেখা খোঁজা

> **এই অধ্যায় শেষে পারবেন:** Ctrl+F-এর ভেতরের তিনটি উপায় (সরল, KMP, Rabin–Karp) বুঝতে, আর কোনটি কখন লাগে বলতে।
>
> **আগে জানা দরকার:** [String-এর ভেতরে](./strings-basics), [Sliding Window](./sliding-window)

## গল্প দিয়ে শুরু

শিক্ষক ৫০০ পাতার খাতায় একটি বাক্য হুবহু কপি কি না খুঁজছেন। প্রথমজন প্রতিটি অক্ষর থেকে বাক্যটি মেলাতে শুরু করেন, একটি না মিললে এক ঘর সরে **আবার গোড়া থেকে**। দ্বিতীয়জন যা মিলেছিল তা ভোলেন না, তাই পেছনে ফেরেন না। তৃতীয়জন প্রতিটি টুকরোর একটি "আঙুলের ছাপ" মেলান, ছাপ মিললে তবেই অক্ষর দেখেন।

## সহজ করে ভাবুন: তিন গোয়েন্দা

| গোয়েন্দা | বুদ্ধি | সবচেয়ে খারাপ সময় |
| --- | --- | --- |
| সরল | সব জায়গায় গোড়া থেকে | O(n × m) |
| KMP | যা মিলেছে, তা কাজে লাগাও | O(n + m) |
| Rabin–Karp | আগে hash মেলাও | গড়ে O(n + m), খারাপে O(n × m) |

n হলো লেখার মাপ, m যা খুঁজছি তার।

## কোডে দেখি

### ১. সরল উপায়

```python
def naive(text, pattern):
    found, compared = [], 0
    for start in range(len(text) - len(pattern) + 1):
        for j, ch in enumerate(pattern):
            compared += 1
            if text[start + j] != ch:
                break
        else:
            found.append(start)
    return found, compared

print(naive("ababcabab", "abab"))
print(naive("a" * 1000, "a" * 49 + "b"))
```

```text [আউটপুট]
([0, 5], 14)
([], 47550)
```

সাধারণ লেখায় প্রথম অক্ষরেই অমিল হয়, তাই ভালোই চলে। কিন্তু দ্বিতীয় উদাহরণে প্রতি জায়গায় ৫০ বার করে তুলনা।

### ২. KMP: পেছনে না ফেরা

`abab` মেলাতে গিয়ে `aba` মিলে চতুর্থটি না মিললে কী জানি? শেষের `a` আবার শুরুর `a`-ও। তাই গোড়ায় না গিয়ে **দ্বিতীয় অক্ষর থেকে** চালু করা যায়। আগেই একটি টেবিল বানাই: প্রতিটি জায়গায় এমন সবচেয়ে লম্বা টুকরো, যা শুরুতেও আছে শেষেও আছে। নাম **LPS** (longest prefix-suffix)।

```python
def build_lps(pattern):
    lps, length = [0] * len(pattern), 0
    for i in range(1, len(pattern)):
        while length and pattern[i] != pattern[length]:
            length = lps[length - 1]
        if pattern[i] == pattern[length]:
            length += 1
        lps[i] = length
    return lps

print(build_lps("abab"), build_lps("aabaaab"))

def kmp(text, pattern):
    lps, matched, found = build_lps(pattern), 0, []
    for i, ch in enumerate(text):
        while matched and ch != pattern[matched]:
            matched = lps[matched - 1]
        if ch == pattern[matched]:
            matched += 1
        if matched == len(pattern):
            found.append(i - matched + 1)
            matched = lps[matched - 1]
    return found

print(kmp("ababcabab", "abab"), kmp("aaaa", "aa"))
```

```text [আউটপুট]
[0, 0, 1, 2] [0, 1, 0, 1, 2, 2, 3]
[0, 5] [0, 1, 2]
```

`text`-এর index `i` কখনো পেছায় না, তাই O(n + m)। প্রথমবার পড়ে পুরো না বুঝলে ঘাবড়াবেন না, খাতায় `ababcabab` দিয়ে একবার চালান।

### ৩. Rabin–Karp: আঙুলের ছাপ

টুকরোর অক্ষরগুলোকে একটি সংখ্যার মতো ধরি, `"123"` যেমন ১২৩। জানালা এক ঘর সরলে নতুন সংখ্যা **হিসাব করে** পাই: সামনেরটি বাদ, ১০ দিয়ে গুণ, নতুনটি যোগ। এর নাম **rolling hash**।

```python
def rabin_karp(text, pattern, base=256, mod=1_000_000_007):
    n, m = len(text), len(pattern)
    if m > n:
        return []
    top = pow(base, m - 1, mod)
    want = have = 0
    for i in range(m):
        want = (want * base + ord(pattern[i])) % mod
        have = (have * base + ord(text[i])) % mod
    found = []
    for start in range(n - m + 1):
        if want == have and text[start:start + m] == pattern:
            found.append(start)
        if start < n - m:
            have = ((have - ord(text[start]) * top) * base + ord(text[start + m])) % mod
    return found

print(rabin_karp("ababcabab", "abab"))
```

```text [আউটপুট]
[0, 5]
```

ছাপ মিললেও আসল লেখা মেলাতে হয়, কারণ দুই লেখার ছাপ এক হতে পারে। আসল সুবিধা: একই মাপের **অনেকগুলো** লেখা একসাথে খোঁজা, যেমন নকল ধরা।

### ৪. Anagram খোঁজা

`"ab"`-র যেকোনো ওলটপালট কোথায় আছে? নির্দিষ্ট মাপের [জানালা](./sliding-window), সাথে গণনা:

```python
from collections import Counter

def find_anagrams(text, pattern):
    need, window, found = Counter(pattern), Counter(), []
    for i, ch in enumerate(text):
        window[ch] += 1
        if i >= len(pattern):
            window[text[i - len(pattern)]] -= 1
        if window == need:
            found.append(i - len(pattern) + 1)
    return found

print(find_anagrams("cbaebabacd", "abc"))
```

```text [আউটপুট]
[0, 6]
```

## বলুন তো, আউটপুট কী?

```python
print(build_lps("aaaa"), build_lps("abcd"))
```

::: details উত্তর দেখুন
```text [আউটপুট]
[0, 1, 2, 3] [0, 0, 0, 0]
```

`aaaa`-তে প্রতি ধাপে মিল লম্বা হয়, `abcd`-তে শুরুর কিছুই শেষে ফেরে না। সব ০ হলে KMP প্রায় সরল উপায়ের মতোই চলে।
:::

## সাধারণ ভুল

**১. রোজকার কাজে নিজে KMP লেখা।** `pattern in text` আর `text.find()` অনেক যত্নে বানানো ও দ্রুত। এগুলো ব্যবহার করুন; KMP শেখা বুঝতে ও ইন্টারভিউতে।

**২. Rabin–Karp-এ শেষ যাচাই বাদ দেওয়া।** hash এক মানেই লেখা এক নয়।

**৩. `while`-এর জায়গায় `if`।** LPS-এ কয়েকবার পেছাতে হতে পারে।

## পাঁচ লাইনে সারাংশ

1. সরল উপায় সাধারণত যথেষ্ট, খারাপ অবস্থায় O(n × m)।
2. KMP লেখায় পেছায় না, LPS টেবিল বলে কোথা থেকে চালু হবে।
3. Rabin–Karp জানালার hash হিসাব করে সরায়।
4. Hash মিললেও লেখা মিলিয়ে নিন।
5. কাজে `in` ও `find()` নিন।

## নিজেকে যাচাই করুন

**১. `lps[-1]` দিয়ে কীভাবে বুঝব `"abcabc"` ছোট একটি টুকরোর পুনরাবৃত্তি?**

::: details উত্তর
`n - lps[-1]` = ৩, আর ৬ তা দিয়ে ভাগ যায়, তাই ৩ অক্ষরের টুকরো বারবার।
:::

**২. ৫০০টি একই মাপের বাক্য একসাথে খুঁজতে কোনটি?**

::: details উত্তর
Rabin–Karp: ৫০০টি hash একটি set-এ রেখে একবারই ঘোরা।
:::

## হাতে-কলমে

লেখা একই টুকরোর একাধিক পুনরাবৃত্তি কি না, `build_lps` দিয়ে বের করুন।

::: details সমাধান
```python
def repeated_unit(text):
    size = len(text) - build_lps(text)[-1]
    return text[:size] if size < len(text) and len(text) % size == 0 else None

print(repeated_unit("abcabcabc"), repeated_unit("abcab"))
```

```text [আউটপুট]
abc None
```
:::

## একই কোড Java-তে

::: details সরল উপায়
```java
public void search(String text, String pat) {
    int n = text.length();
    int m = pat.length();
    for (int i = 0; i <= n - m; i++) {
        int j;
        for (j = 0; j < m; j++) {
            if (text.charAt(i + j) != pat.charAt(j)) break;
        }
        if (j == m) System.out.println("Pattern found at index " + i);
    }
}
```
:::

::: details Rabin–Karp
```java
public void search(String pat, String txt) {
    int m = pat.length();
    int n = txt.length();
    int d = 256;
    int q = 101;
    int i, j;
    int p = 0; // hash value for pattern
    int t = 0; // hash value for txt
    int h = 1;

    for (i = 0; i < m - 1; i++)
        h = (h * d) % q;

    for (i = 0; i < m; i++) {
        p = (d * p + pat.charAt(i)) % q;
        t = (d * t + txt.charAt(i)) % q;
    }

    for (i = 0; i <= n - m; i++) {
        if (p == t) {
            for (j = 0; j < m; j++) {
                if (txt.charAt(i + j) != pat.charAt(j)) break;
            }
            if (j == m) System.out.println("Pattern found at index " + i);
        }
        if (i < n - m) {
            t = (d * (t - txt.charAt(i) * h) + txt.charAt(i + m)) % q;
            if (t < 0) t = (t + q);
        }
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [28. Find the Index of the First Occurrence in a String](https://leetcode.com/problems/find-the-index-of-the-first-occurrence-in-a-string/) (সহজ)
- [438. Find All Anagrams in a String](https://leetcode.com/problems/find-all-anagrams-in-a-string/) (মাঝারি)
- [459. Repeated Substring Pattern](https://leetcode.com/problems/repeated-substring-pattern/) (সহজ)

## রিভিশন

- তিন গোয়েন্দার বুদ্ধি এক লাইনে বলুন।
- LPS টেবিলের প্রতি ঘর কী বলে?
- Rolling hash-এ জানালা সরলে কোন তিনটি কাজ?
