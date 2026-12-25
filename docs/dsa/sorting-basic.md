# ২৩. সহজ তিন Sort: Bubble, Selection, Insertion

> **এই অধ্যায় শেষে পারবেন:** তিনটি সহজ sort নিজে লিখতে, আর বলতে কোনটি কখন কাজে লাগে (হ্যাঁ, একটি সত্যিই লাগে)।
>
> **আগে জানা দরকার:** [Array](./arrays-intro), [Big O](./big-o-notation)

## গল্প দিয়ে শুরু

হাতে তাস নিয়ে সাজাচ্ছেন। প্রায় সবাই একইভাবে করেন: একটি করে তাস তুলে হাতের সাজানো তাসের মধ্যে **ঠিক জায়গায় ঢুকিয়ে** দেন। কেউ শেখায়নি, তবু আপনি insertion sort জানেন! আজ তার নাম আর দুই ভাইকে চিনবেন।

## সহজ করে ভাবুন: তিন স্বভাব

| নাম | স্বভাব |
| --- | --- |
| Bubble | পাশের জনের সাথে জায়গা বদলাতে বদলাতে বড়টি শেষে ভেসে ওঠে |
| Selection | প্রতিবার সবচেয়ে ছোটটিকে **বেছে** সামনে আনে |
| Insertion | প্রতিটিকে সাজানো অংশে **ঢুকিয়ে** দেয়, তাসের মতো |

## কোডে দেখি

### ১. Bubble sort

```python
def bubble_sort(items):
    items = items[:]
    for end in range(len(items) - 1, 0, -1):
        swapped = False
        for i in range(end):
            if items[i] > items[i + 1]:
                items[i], items[i + 1] = items[i + 1], items[i]
                swapped = True
        print(items)
        if not swapped:
            break
    return items

bubble_sort([5, 1, 4, 2, 3])
```

```text [আউটপুট]
[1, 4, 2, 3, 5]
[1, 2, 3, 4, 5]
[1, 2, 3, 4, 5]
```

প্রতি ঘোরায় সবচেয়ে বড়টি ডানে পৌঁছায়। কোনো বদল না হলে সাজানো হয়ে গেছে, তাই `break`।

### ২. Selection sort

```python
def selection_sort(items):
    items = items[:]
    for i in range(len(items)):
        smallest = min(range(i, len(items)), key=items.__getitem__)
        items[i], items[smallest] = items[smallest], items[i]
    return items

print(selection_sort([5, 1, 4, 2, 3]))
```

```text [আউটপুট]
[1, 2, 3, 4, 5]
```

তুলনা সবসময় O(n²), কিন্তু জায়গা বদল সর্বোচ্চ n বার। লেখা খুব দামি হলে (যেমন কিছু মেমরি চিপে) এটুকুই লাভ।

### ৩. Insertion sort

```python
def insertion_sort(items):
    items, moves = items[:], 0
    for i in range(1, len(items)):
        card, j = items[i], i - 1
        while j >= 0 and items[j] > card:
            items[j + 1] = items[j]
            j, moves = j - 1, moves + 1
        items[j + 1] = card
    return items, moves

print(insertion_sort([5, 1, 4, 2, 3]))
print(insertion_sort([1, 2, 4, 3, 5]), insertion_sort([5, 4, 3, 2, 1]))
```

```text [আউটপুট]
([1, 2, 3, 4, 5], 6)
([1, 2, 3, 4, 5], 1) ([1, 2, 3, 4, 5], 10)
```

**প্রায় সাজানো** ডেটায় এটি প্রায় O(n)। তাই Python-এর `sort()` (Timsort) ছোট টুকরোগুলোয় insertion sort-ই ব্যবহার করে।

### ৪. Stable মানে কী

একই নম্বরের দুজনের আগের ক্রম ঠিক থাকলে sort-টি **stable**:

```python
students = [("রিনা", 80), ("করিম", 90), ("মিতা", 80)]
print(sorted(students, key=lambda s: s[1]))
```

```text [আউটপুট]
[('রিনা', 80), ('মিতা', 80), ('করিম', 90)]
```

রিনা মিতার আগেই ছিল, আগেই রইল। আগে নাম দিয়ে, পরে নম্বর দিয়ে সাজালে একই নম্বরে নামের ক্রম ঠিক থাকে, এই সুবিধা stable বলেই।

| | সবচেয়ে ভালো | গড় ও খারাপ | জায়গা | Stable |
| --- | --- | --- | --- | --- |
| Bubble | O(n) | O(n²) | O(1) | হ্যাঁ |
| Selection | O(n²) | O(n²) | O(1) | না |
| Insertion | O(n) | O(n²) | O(1) | হ্যাঁ |

## বলুন তো, Selection sort stable নয় কেন?

`[2ক, 2খ, 1]` সাজালে কী হয়?

::: details উত্তর দেখুন
প্রথম ঘোরায় ১ আর ২ক জায়গা বদলায়: `[1, 2খ, 2ক]`। দূরের বদলে ২ক লাফিয়ে ২খ-কে পেরিয়ে গেল।
:::

## সাধারণ ভুল

**১. `items[j] >= card` লেখা।** সমানদেরও সরিয়ে দেয়, stable আর থাকে না।

**২. কাজে নিজের sort লেখা।** `sorted()` ও `.sort()` দ্রুত ও পরীক্ষিত। নিজে লেখা শেখার জন্য।

**৩. `items = items.sort()`।** `sort()` ফেরায় `None`।

## পাঁচ লাইনে সারাংশ

1. Bubble বড়টিকে ভাসায়, Selection ছোটটিকে বাছে, Insertion তাস ঢোকায়।
2. তিনটিই গড়ে O(n²), জায়গা O(1)।
3. প্রায় সাজানো বা ছোট ডেটায় insertion সবচেয়ে ভালো।
4. Stable মানে সমানদের আগের ক্রম অটুট।
5. কাজে `sorted()`।

## নিজেকে যাচাই করুন

**১. ১০ লাখ উপাদানে O(n²) মানে?**

::: details উত্তর
১ লাখ কোটি ধাপ, কয়েক ঘণ্টা। পরের অধ্যায়ের merge sort-এ প্রায় ২ কোটি।
:::

**২. Insertion sort-এর `moves` ০ মানে?**

::: details উত্তর
লিস্ট আগে থেকেই সাজানো।
:::

## হাতে-কলমে

শব্দ সাজান: দৈর্ঘ্য অনুযায়ী, দৈর্ঘ্য এক হলে বর্ণক্রমে। একবার `sorted` দিয়ে, একবার নিজের insertion sort-এ `key` যোগ করে।

::: details সমাধান
```python
def insertion_sort_by(items, key):
    items = items[:]
    for i in range(1, len(items)):
        card, j = items[i], i - 1
        while j >= 0 and key(items[j]) > key(card):
            items[j + 1] = items[j]
            j -= 1
        items[j + 1] = card
    return items

words = ["kiwi", "fig", "apple", "date", "bee"]
rule = lambda w: (len(w), w)
print(insertion_sort_by(words, rule), insertion_sort_by(words, rule) == sorted(words, key=rule))
```

```text [আউটপুট]
['bee', 'fig', 'date', 'kiwi', 'apple'] True
```
:::

## একই কোড Java-তে

::: details bubble
```java
public void bubbleSort(int[] arr) {
    int n = arr.length;
    for (int i = 0; i < n - 1; i++) {
        boolean swapped = false;
        for (int j = 0; j < n - i - 1; j++) {
            if (arr[j] > arr[j + 1]) {
                int temp = arr[j];
                arr[j] = arr[j + 1];
                arr[j + 1] = temp;
                swapped = true;
            }
        }
        if (!swapped) break; // Already sorted
    }
}
```
:::

::: details selection
```java
public void selectionSort(int[] arr) {
    int n = arr.length;
    for (int i = 0; i < n - 1; i++) {
        int minIdx = i;
        for (int j = i + 1; j < n; j++) {
            if (arr[j] < arr[minIdx]) minIdx = j;
        }
        int temp = arr[minIdx];
        arr[minIdx] = arr[i];
        arr[i] = temp;
    }
}
```
:::

::: details insertion
```java
public void insertionSort(int[] arr) {
    int n = arr.length;
    for (int i = 1; i < n; i++) {
        int key = arr[i];
        int j = i - 1;
        while (j >= 0 && arr[j] > key) {
            arr[j + 1] = arr[j];
            j--;
        }
        arr[j + 1] = key;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [1051. Height Checker](https://leetcode.com/problems/height-checker/) (সহজ)
- [905. Sort Array By Parity](https://leetcode.com/problems/sort-array-by-parity/) (সহজ)

## রিভিশন

- তাস সাজানো কোন sort?
- প্রায় সাজানো ডেটায় কোনটি, কেন?
- Stable-এর একটি উদাহরণ দিন।
