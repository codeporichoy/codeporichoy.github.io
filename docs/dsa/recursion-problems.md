# ১৯. Recursion-এ হাত পাকানো

> **এই অধ্যায় শেষে পারবেন:** লিস্ট, লেখা, ঘাত, সিঁড়ি আর Hanoi-র মতো সমস্যাকে "ছোটটি + একটু কাজ" রূপে ভাঙতে।
>
> **আগে জানা দরকার:** [Recursion](./recursion-fundamentals)

## গল্প দিয়ে শুরু

তিনটি খুঁটি, একটিতে বড় থেকে ছোট ৬৪টি চাকতি। একবারে একটি সরানো যাবে, বড়টি ছোটর উপরে রাখা যাবে না। গল্পে আছে, এক মন্দিরে সন্ন্যাসীরা এটি করছেন, শেষ হলে পৃথিবীও শেষ। চিন্তা নেই: সেকেন্ডে একটি করে সরালেও লাগবে প্রায় ৫৮,০০০ কোটি বছর। অথচ সমাধানের কোড মাত্র পাঁচ লাইন।

## সহজ করে ভাবুন: এক টুকরো আমার, বাকিটা সহকারীর

আপনি অলস ম্যানেজার, আর আপনার এমন এক সহকারী আছে যে **একটু ছোট** কাজটি ঠিকঠাক করে দেয়। আপনি শুধু দুটি কথা বলবেন: সহকারী কোন ছোট কাজটি করবে, আর তার ফল দিয়ে আমি কী করব।

## কোডে দেখি

### ১. ছোটগুলো, পরপর

```python
def total(items, i=0):
    return 0 if i == len(items) else items[i] + total(items, i + 1)

def reverse(text):
    return text if len(text) <= 1 else reverse(text[1:]) + text[0]

def digit_sum(n):
    return n if n < 10 else n % 10 + digit_sum(n // 10)

def count_up(n):
    if n > 0:
        count_up(n - 1)
        print(n, end=" ")

print(total([1, 2, 3, 4]), reverse("কলম"), digit_sum(9875))
count_up(5); print()
```

```text [আউটপুট]
10 মলক 29
1 2 3 4 5
```

`total`-এ index পাঠাই, `items[1:]` নয়, কারণ slice প্রতিবার কপি করে।

### ২. দ্রুত ঘাত

```python
def power(x, n):
    if n == 0:
        return 1
    half = power(x, n // 2)
    return half * half * (x if n % 2 else 1)

print(power(2, 10), power(3, 5))
```

```text [আউটপুট]
1024 243
```

`power(x, n // 2) * power(x, n // 2)` লিখলে সহকারীকে একই কাজ **দুবার** দিচ্ছেন, O(log n) হয়ে যায় O(n)।

### ৩. সিঁড়ি

একবারে ১ বা ২ ধাপ। n ধাপের সিঁড়ি কত রকমে ওঠা যায়? শেষ লাফটি ভাবুন: সেটি হয় ১, নয় ২।

```python
from functools import cache

@cache
def climb(n):
    return 1 if n <= 1 else climb(n - 1) + climb(n - 2)

print([climb(n) for n in range(1, 8)], climb(80))
```

```text [আউটপুট]
[1, 2, 3, 5, 8, 13, 21] 37889062373143906
```

`@cache` পুরোনো উত্তর মনে রাখে, তাই ৮০ ধাপও মুহূর্তে।

### ৪. Tower of Hanoi

সবচেয়ে বড় চাকতিটি সরাতে হলে উপরের সবাইকে সরে যেতে হবে মাঝের খুঁটিতে:

1. উপরের n−1টি → মাঝে (সহকারী)
2. বড়টি → গন্তব্যে (আমি)
3. মাঝের n−1টি → গন্তব্যে (সহকারী)

```python
def hanoi(n, source, target, spare):
    if n == 0:
        return []
    return (hanoi(n - 1, source, spare, target)
            + [f"{n}: {source}→{target}"]
            + hanoi(n - 1, spare, target, source))

print(hanoi(3, "ক", "গ", "খ"))
print(len(hanoi(10, "ক", "গ", "খ")), 2**10 - 1)
```

```text [আউটপুট]
['1: ক→গ', '2: ক→খ', '1: গ→খ', '3: ক→গ', '1: খ→ক', '2: খ→গ', '1: ক→গ']
1023 1023
```

প্রতি চাকতিতে কাজ দ্বিগুণ + ১, তাই ২ⁿ − ১।

### ৫. ভাগ করে গোনা: একটি folder-এর মাপ

```python
def size(node):
    if isinstance(node, int):
        return node
    return sum(size(child) for child in node.values())

print(size({"photos": {"eid": 300, "tour": {"day1": 120, "day2": 80}}, "notes.txt": 4}))
```

```text [আউটপুট]
504
```

## বলুন তো, আউটপুট কী?

```python
def f(text):
    if len(text) <= 1:
        return True
    return text[0] == text[-1] and f(text[1:-1])

print(f("racecar"), f("abca"))
```

::: details উত্তর দেখুন
```text [আউটপুট]
True False
```

Palindrome যাচাই। দুই প্রান্ত মিললে মাঝেরটুকু সহকারীর। `abca`-তে প্রান্ত মেলে, কিন্তু `bc` মেলে না।
:::

## সাধারণ ভুল

**১. একই recursive ডাক দুবার।** ফল ভ্যারিয়েবলে রাখুন, `half`-এর মতো।

**২. পুরো শিকল মাথায় চালানোর চেষ্টা।** তিন ধাপের বেশি মাথায় থাকে না। base case আর এক ধাপ ঠিক থাকলে বাকিটাও ঠিক।

**৩. `fib`-এ cache না দেওয়া।** `fib(50)`-এ হাজার কোটি ডাক, cache দিলে মাত্র ৫১টি হিসাব।

## পাঁচ লাইনে সারাংশ

1. "এক টুকরো আমার, বাকিটা সহকারীর" ভাবুন।
2. শেষ সিদ্ধান্তটি ধরে ভাঙুন: শেষ লাফ, বড় চাকতি।
3. অর্ধেক করতে পারলে O(log n)।
4. Hanoi ২ⁿ − ১ ধাপ, এর কমে সম্ভব নয়।
5. একই প্রশ্ন ফিরলে `@cache`।

## নিজেকে যাচাই করুন

**১. Hanoi-র জায়গা কত?**

::: details উত্তর
O(n): একসাথে সর্বোচ্চ n টি ডাক খোলা থাকে, যদিও মোট ডাক ২ⁿ-এর মতো।
:::

**২. সিঁড়িতে ৩ ধাপও লাফানো গেলে?**

::: details উত্তর
`climb(n-1) + climb(n-2) + climb(n-3)`, আর base case-এ ঋণাত্মক হলে ০।
:::

## হাতে-কলমে

`"ABC"`-র সব ওলটপালট (permutation) বের করুন: একটি অক্ষর আমার, বাকিটা সহকারীর।

::: details সমাধান
```python
def permutations(text):
    if len(text) <= 1:
        return [text]
    result = []
    for i, ch in enumerate(text):
        for rest in permutations(text[:i] + text[i + 1:]):
            result.append(ch + rest)
    return result

print(permutations("ABC"))
```

```text [আউটপুট]
['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA']
```
৩ × ২ × ১ = ৬টি।
:::

## একই কোড Java-তে

::: details Fibonacci
```java
public int fib(int n) {
    if (n <= 1) return n;
    return fib(n - 1) + fib(n - 2);
}
```
:::

::: details অঙ্কের যোগফল
```java
public int sumOfDigits(int n) {
    if (n == 0) return 0;
    return (n % 10) + sumOfDigits(n / 10);
}
```
:::

::: details ঘাত (O(n))
```java
public int power(int x, int n) {
    if (n == 0) return 1;
    return x * power(x, n - 1);
}
```
:::

::: details Hanoi
```java
public void towerOfHanoi(int n, char from, char to, char aux) {
    if (n == 1) {
        System.out.println("Move disk 1 from " + from + " to " + to);
        return;
    }
    towerOfHanoi(n - 1, from, aux, to);
    System.out.println("Move disk " + n + " from " + from + " to " + to);
    towerOfHanoi(n - 1, aux, to, from);
}
```
:::

::: details ১ থেকে N
```java
public void print1ToN(int n) {
    if (n == 0) return;
    print1ToN(n - 1);
    System.out.print(n + " ");
}
```
:::

::: details array-র যোগফল
```java
public int arraySum(int[] arr, int n) {
    if (n <= 0) return 0;
    return arraySum(arr, n - 1) + arr[n - 1];
}
```
:::

::: details লেখা উল্টানো
```java
public String reverseString(String s) {
    if (s.isEmpty()) return s;
    return reverseString(s.substring(1)) + s.charAt(0);
}
```
:::

## LeetCode-এ অনুশীলন

- [70. Climbing Stairs](https://leetcode.com/problems/climbing-stairs/) (সহজ)
- [50. Pow(x, n)](https://leetcode.com/problems/powx-n/) (মাঝারি)
- [46. Permutations](https://leetcode.com/problems/permutations/) (মাঝারি)

## রিভিশন

- অলস ম্যানেজার কোন দুটি কথা বলেন?
- Hanoi-র তিন ধাপ বলুন।
- `half` ভ্যারিয়েবলটি কত কাজ বাঁচায়?
