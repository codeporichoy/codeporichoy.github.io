# ১৩. String-এর ভেতরে

> **এই অধ্যায় শেষে পারবেন:** string কেন বদলানো যায় না ও তার দাম কত বলতে, আর উল্টানো, palindrome, anagram, অক্ষর গোনা নিজে লিখতে।
>
> **আগে জানা দরকার:** [স্ট্রিং](/python/strings), [Array](./arrays-intro)

## গল্প দিয়ে শুরু

পাথরে খোদাই করা নামফলক। "রহিম" মুছে "করিম" করা যায় না, নতুন ফলক বানাতে হয়। Python আর Java-র string ঠিক এমন: একবার তৈরি হলে আর বদলায় না (**immutable**)। একটি অক্ষর যোগ করলেও পুরো নতুন ফলক।

## সহজ করে ভাবুন: অক্ষরের array, তবে তালা মারা

String হলো অক্ষরের সারি: `text[2]` O(1), `len(text)` O(1)। কিন্তু `text[2] = "x"` চলে না। তালার লাভ: নিশ্চিন্তে dict-এর key করা যায়, আর একই string অনেকে ভাগ করে নিতে পারে।

## কোডে দেখি

### ১. তালা, আর তার দাম

```python
text = "ঢাকা"
try:
    text[0] = "ক"
except TypeError as error:
    print("TypeError:", error)

def copies(n):                 # লুপে += করলে মোট কত অক্ষর কপি হতে পারে
    return sum(range(1, n + 1))

print(copies(10), copies(10_000))
```

```text [আউটপুট]
TypeError: 'str' object does not support item assignment
55 50005000
```

১০,০০০ অক্ষর একটি একটি করে `+=` করলে প্রায় ৫ কোটি কপি, মানে O(n²)। (CPython কখনো কখনো ভেতরে চালাকি করে বাঁচায়, তবে তার ভরসায় লিখবেন না।) ঠিক উপায়: টুকরো জমিয়ে শেষে একবার `join`:

```python
parts = []
for i in range(5):
    parts.append(str(i * i))
print("-".join(parts))
```

```text [আউটপুট]
0-1-4-9-16
```

Java-তে একই কাজে `StringBuilder`।

### ২. তুলনা

```python
a = "test"
b = "".join(["te", "st"])
print(a == b, "Apple" < "apple", "10" < "9")
```

```text [আউটপুট]
True True True
```

`==` লেখা মেলায়। Java-তে কিন্তু `==` দেখে একই **বস্তু** কি না, লেখা মেলাতে `.equals()`! আর তুলনা হয় অক্ষর ধরে, তাই `"10" < "9"`।

### ৩. উল্টানো ও palindrome

```python
def is_palindrome(word):
    left, right = 0, len(word) - 1
    while left < right:
        if word[left] != word[right]:
            return False
        left, right = left + 1, right - 1
    return True

print("level"[::-1], is_palindrome("level"), is_palindrome("hello"))
```

```text [আউটপুট]
level True False
```

`word == word[::-1]`-ও চলে, তবে নতুন string বানায় (O(n) জায়গা), আর প্রথম অক্ষরেই অমিল হলেও পুরোটা উল্টায়।

### ৪. অক্ষর গোনা ও anagram

```python
from collections import Counter

def is_anagram(a, b):
    return Counter(a) == Counter(b)

print(Counter("banana").most_common(2), is_anagram("listen", "silent"))

def first_unique(text):
    counts = Counter(text)
    for i, ch in enumerate(text):
        if counts[ch] == 1:
            return i
    return -1

print(first_unique("leetcode"), first_unique("aabb"))
```

```text [আউটপুট]
[('a', 3), ('n', 2)] True
0 -1
```

`sorted(a) == sorted(b)`-ও ঠিক, তবে O(n log n)। গোনা O(n)। **String প্রশ্নের অর্ধেকই "অক্ষর গোনো" দিয়ে শুরু**।

### ৫. অক্ষর আর সংখ্যা

```python
print(ord("a"), chr(ord("a") + 3), ord("c") - ord("a"))

def caesar(text, shift):
    return "".join(chr((ord(c) - 97 + shift) % 26 + 97) if "a" <= c <= "z" else c for c in text)

print(caesar("xyz abc", 3), caesar(caesar("hello", 5), -5))
```

```text [আউটপুট]
97 d 2
abc def hello
```

`ord(c) - ord("a")` দেয় ০ থেকে ২৫, তাই ২৬ ঘরের একটি array-ই ছোট হাতের অক্ষরের গণনার খাতা।

::: tip বাংলা লেখায় সাবধান
`len("কি")` হয় ২, কারণ "ক" আর "ি" আলাদা code point। তাই `"কি"[::-1]` উল্টালে কার চিহ্ন ভুল জায়গায় বসে। বিস্তারিত [স্ট্রিং](/python/strings) অধ্যায়ে।
:::

## বলুন তো, আউটপুট কী?

```python
s = "hello"
s.upper()
print(s, s.replace("l", "L", 1), "ab" * 2 in "xababy")
```

```text [আউটপুট]
hello heLlo True
```

::: details উত্তর দেখুন
`s.upper()` নতুন string দেয়, `s` একই থাকে। ফল রাখতে হলে `s = s.upper()`।
:::

## সাধারণ ভুল

**১. লুপে `+=`।** বড় লেখায় O(n²)। `join`।

**২. `.replace()`-এর ফল না রাখা।** string-এর কোনো method আসলটি বদলায় না।

**৩. ছোট-বড় হাত ভুলে যাওয়া।** প্রশ্নে "case-insensitive" আছে কি না দেখুন, থাকলে আগে `.lower()`।

## পাঁচ লাইনে সারাংশ

1. String অক্ষরের array, কিন্তু বদলানো যায় না।
2. বারবার জোড়া নয়, জমিয়ে `join`।
3. Palindrome-এ দুই প্রান্তে দুই আঙুল।
4. Anagram মানে অক্ষরের গণনা সমান।
5. `ord(c) - ord("a")` অক্ষরকে index বানায়।

## নিজেকে যাচাই করুন

**১. String-এর slice কি O(1)?**

::: details উত্তর
না, নতুন string হয়, O(টুকরোর মাপ)।
:::

**২. `Counter`-এর জায়গা কত?**

::: details উত্তর
O(আলাদা অক্ষরের সংখ্যা)। শুধু ছোট হাতের ইংরেজি হলে সর্বোচ্চ ২৬, অর্থাৎ O(1)।
:::

## হাতে-কলমে

শব্দের **ক্রম** উল্টান, বাড়তি space বাদে: `"  আমি  ভাত খাই "` → `"খাই ভাত আমি"`।

::: details সমাধান
```python
def reverse_words(text):
    return " ".join(reversed(text.split()))

print(repr(reverse_words("  আমি  ভাত খাই ")))
```

```text [আউটপুট]
'খাই ভাত আমি'
```
`split()` খালি রাখলে বাড়তি space নিজেই বাদ যায়।
:::

## একই কোড Java-তে

::: details উল্টানো
```java
public String reverse(String s) {
    return new StringBuilder(s).reverse().toString();
}
```
:::

::: details anagram
```java
public boolean isAnagram(String s1, String s2) {
    if (s1.length() != s2.length()) return false;
    char[] c1 = s1.toCharArray();
    char[] c2 = s2.toCharArray();
    java.util.Arrays.sort(c1);
    java.util.Arrays.sort(c2);
    return java.util.Arrays.equals(c1, c2);
}
```
:::

::: details তুলনা
```java
String a = "test";
String b = "test";
if (a.equals(b)) {
    System.out.println("Equal");
}
```
:::

## LeetCode-এ অনুশীলন

- [242. Valid Anagram](https://leetcode.com/problems/valid-anagram/) (সহজ)
- [387. First Unique Character in a String](https://leetcode.com/problems/first-unique-character-in-a-string/) (সহজ)
- [151. Reverse Words in a String](https://leetcode.com/problems/reverse-words-in-a-string/) (মাঝারি)
- [383. Ransom Note](https://leetcode.com/problems/ransom-note/) (সহজ)

## রিভিশন

- পাথরের ফলকের তুলনায় `+=` কেন দামি?
- Java-তে `==` আর `.equals()`-এর পার্থক্য?
- ২৬ ঘরের array কোথায় লাগে?
