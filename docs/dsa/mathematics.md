# ৪. দরকারি গণিত: GCD, Prime, Modulo

> **এই অধ্যায় শেষে পারবেন:** ভাগশেষ, গসাগু, মৌলিক সংখ্যা আর দ্রুত ঘাতের হিসাব নিজে লিখতে, আর কখন কোনটি লাগে চিনতে।
>
> **আগে জানা দরকার:** [Big O](./big-o-notation), [Operator](/python/operators)

## গল্প দিয়ে শুরু

একটি অনলাইন লটারিতে নিয়ম: "টিকিট নম্বর মৌলিক হলে জিতবেন"। ১০ লাখ টিকিট। একজন প্রতিটি সংখ্যাকে ২ থেকে তার আগ পর্যন্ত সব দিয়ে ভাগ করে দেখল; রাতভর চলেও শেষ হলো না। ২৩০০ বছর আগের এক গ্রিক পণ্ডিতের ছাঁকনি দিয়ে সেটি এক সেকেন্ডেই হয়।

## সহজ করে ভাবুন: ঘড়ি

ঘড়িতে ১০টার ৫ ঘণ্টা পর ১৫টা নয়, ৩টা। ১২ পেরোলেই আবার শুরু। **Modulo** (`%`) ঠিক এই ঘোরা: `(10 + 5) % 12` হয় ৩। গোল হয়ে ঘোরে এমন সবকিছুতে লাগে: সপ্তাহের দিন, পালাবদল, গোল লিস্ট, hash table।

## কোডে দেখি

### ১. Modulo-র রোজকার ব্যবহার

```python
players = ["রিনা", "করিম", "মিতা"]
print([players[turn % 3] for turn in range(5)])
print(1234 % 10, 1234 // 10)

def digit_sum(n):
    total = 0
    while n:
        total += n % 10
        n //= 10
    return total

print(digit_sum(1234), -1 % 7)
```

```text [আউটপুট]
['রিনা', 'করিম', 'মিতা', 'রিনা', 'করিম']
4 123
10 6
```

`n % 10` শেষ অঙ্ক দেয়, `n // 10` শেষ অঙ্ক কেটে ফেলে। আর Python-এ `-1 % 7` হয় ৬, তাই "এক ঘর পেছনে" লিখতেও ভয় নেই। (Java ও C++-এ কিন্তু −১ আসে!)

### ২. GCD: ইউক্লিডের বুদ্ধি

৪৮ × ১৮ ফুটের ঘরে সমান মাপের সবচেয়ে বড় টাইলস কত? দুটিকেই ভাগ করে এমন সবচেয়ে বড় সংখ্যা, **গসাগু**।

```python
def gcd(a, b):
    while b:
        a, b = b, a % b
    return a

def lcm(a, b):
    return a // gcd(a, b) * b

a, b = 48, 18
while b:
    print(a, b)
    a, b = b, a % b

print("gcd =", gcd(48, 18), "| lcm =", lcm(4, 6))
```

```text [আউটপুট]
48 18
18 12
12 6
gcd = 6 | lcm = 12
```

বুদ্ধিটি: ৪৮ আর ১৮-কে যা ভাগ করে, তা ৪৮ % ১৮ = ১২-কেও ভাগ করে। তাই বড়টি ফেলে ছোট জোড়া নিয়ে চলা যায়। O(log n)। বাস্তবে `math.gcd` ও `math.lcm` আছে।

### ৩. মৌলিক কি না

```python
def is_prime(n):
    if n < 2:
        return False
    d = 2
    while d * d <= n:
        if n % d == 0:
            return False
        d += 1
    return True

print([n for n in range(30) if is_prime(n)])
print(is_prime(1_000_003))
```

```text [আউটপুট]
[2, 3, 5, 7, 11, 13, 17, 19, 23, 29]
True
```

√n পর্যন্তই যথেষ্ট কেন? ৩৬ = ৪ × ৯। গুণনীয়ক জোড়ায় আসে, আর জোড়ার ছোটটি কখনো √n-এর বড় হতে পারে না। ১০ লাখের জন্য তাই ১০ লাখ নয়, ১০০০ বার দেখলেই চলে: O(√n)।

### ৪. অনেকগুলো একসাথে: Sieve

একটি একটি না দেখে উল্টো করুন: ২-এর গুণিতক কাটুন, ৩-এর গুণিতক কাটুন... যারা বেঁচে থাকে তারাই মৌলিক।

```python
def sieve(limit):
    prime = [True] * (limit + 1)
    prime[0] = prime[1] = False
    for n in range(2, int(limit**0.5) + 1):
        if prime[n]:
            for multiple in range(n * n, limit + 1, n):
                prime[multiple] = False
    return [n for n, ok in enumerate(prime) if ok]

print(sieve(30))
print(len(sieve(1_000_000)))
```

```text [আউটপুট]
[2, 3, 5, 7, 11, 13, 17, 19, 23, 29]
78498
```

`n * n` থেকে শুরু, কারণ তার আগের গুণিতক ছোট মৌলিকরা আগেই কেটেছে। সময় O(n log log n), প্রায় O(n)।

### ৫. দ্রুত ঘাত

২¹⁰⁰ বের করতে ১০০ বার গুণ? না: ২¹⁰⁰ = (২⁵⁰)²। প্রতিবার ঘাত অর্ধেক:

```python
def power(base, exponent, mod):
    result = 1
    base %= mod
    while exponent:
        if exponent % 2:
            result = result * base % mod
        base = base * base % mod
        exponent //= 2
    return result

print(power(2, 100, 1_000_000_007), pow(2, 100, 1_000_000_007))
```

```text [আউটপুট]
976371285 976371285
```

O(log n)। প্রশ্নে "উত্তর 1,000,000,007 দিয়ে ভাগশেষে দাও" লেখা থাকলে প্রতি ধাপে `%` নিন, তাহলে সংখ্যা ছোট থাকে।

## বলুন তো, আউটপুট কী?

```python
print(17 % 5, -17 % 5, 17 // 5, -17 // 5)
```

```text [আউটপুট]
2 3 3 -4
```

::: details উত্তর দেখুন
Python-এ ভাগফল নিচের দিকে নামে (−৪), তাই ভাগশেষ সবসময় ভাজকের চিহ্ন পায়: −১৭ = ৫ × (−৪) + ৩।
:::

## সাধারণ ভুল

**১. ১-কে মৌলিক ধরা।** মৌলিক শুরু ২ থেকে।

**২. `int(n ** 0.5)`-এ অন্ধ ভরসা।** খুব বড় সংখ্যায় `float` ভুল করে। `math.isqrt(n)` বা `d * d <= n` নিন।

**৩. অনেক সংখ্যার জন্য বারবার `is_prime`।** একবার sieve চালিয়ে তালিকা রাখুন।

## পাঁচ লাইনে সারাংশ

1. গোল হয়ে ঘোরা মানেই `%`।
2. `% 10` শেষ অঙ্ক, `// 10` বাকিটা।
3. GCD: `a, b = b, a % b` যতক্ষণ b শূন্য নয়।
4. একটি সংখ্যা মৌলিক কি না O(√n), অনেকগুলোয় sieve।
5. ঘাত অর্ধেক করতে করতে O(log n)।

## নিজেকে যাচাই করুন

**১. আজ বুধবার (৩ নম্বর দিন, রবি = ০)। ১০০ দিন পর কী বার?**

::: details উত্তর
(3 + 100) % 7 = 5, শুক্রবার।
:::

**২. gcd(a, b) যদি ১ হয়?**

::: details উত্তর
তাদের কোনো সাধারণ গুণনীয়ক নেই, বলা হয় **সহমৌলিক**। ভগ্নাংশটি তখন আর ছোট করা যায় না।
:::

## হাতে-কলমে

একটি সংখ্যার মৌলিক উৎপাদক বের করুন: ৩৬০ → `[2, 2, 2, 3, 3, 5]`।

::: details সমাধান
```python
def prime_factors(n):
    factors, d = [], 2
    while d * d <= n:
        while n % d == 0:
            factors.append(d)
            n //= d
        d += 1
    if n > 1:
        factors.append(n)
    return factors

print(prime_factors(360), prime_factors(97))
```

```text [আউটপুট]
[2, 2, 2, 3, 3, 5] [97]
```
শেষে যা বেঁচে থাকে (n > 1) সেটিও মৌলিক।
:::

## একই কোড Java-তে

::: details GCD, prime ও sieve
```java
class NumberTools {
    static int gcd(int a, int b) {
        while (b != 0) {
            int rest = a % b;
            a = b;
            b = rest;
        }
        return a;
    }

    static boolean isPrime(int n) {
        if (n < 2) return false;
        for (long d = 2; d * d <= n; d++)
            if (n % d == 0) return false;
        return true;
    }

    static boolean[] sieve(int limit) {
        boolean[] prime = new boolean[limit + 1];
        for (int i = 2; i <= limit; i++) prime[i] = true;
        for (long n = 2; n * n <= limit; n++)
            if (prime[(int) n])
                for (long m = n * n; m <= limit; m += n) prime[(int) m] = false;
        return prime;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [204. Count Primes](https://leetcode.com/problems/count-primes/) (মাঝারি)
- [50. Pow(x, n)](https://leetcode.com/problems/powx-n/) (মাঝারি)
- [202. Happy Number](https://leetcode.com/problems/happy-number/) (সহজ)

## রিভিশন

- ঘড়ির উদাহরণে modulo কী?
- √n পর্যন্ত দেখলেই চলে কেন?
- ২¹⁰⁰ কত ধাপে?
