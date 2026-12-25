# ১৬. Hash Table: এক লাফে খুঁজে পাওয়া

> **এই অধ্যায় শেষে পারবেন:** dict আর set কেন এত দ্রুত তা বোঝাতে, আর নিজের হাতে একটি ছোট hash map বানাতে।
>
> **আগে জানা দরকার:** [Array](./arrays-intro), [ডিকশনারি](/python/dictionaries)

## গল্প দিয়ে শুরু

বড় লাইব্রেরির জিনিস জমা রাখার কাউন্টার। ব্যাগ দিলে কর্মী আপনার ফোন নম্বরের শেষ অঙ্ক দেখে সেই নম্বরের তাকে রাখেন। ফেরত নিতে এলে আবার শেষ অঙ্ক দেখে **সোজা সেই তাকে** যান, বাকি নয়টি তাক ছুঁয়েও দেখেন না। দুজনের শেষ অঙ্ক এক হলে? একই তাকে দুটি ব্যাগ, তখন নাম মিলিয়ে দেন।

## সহজ করে ভাবুন: Key থেকে ঘর নম্বর

```text
"রিনা" ──hash()──► 8842117 ──% 8──► ঘর 5
```

- **Hash function:** যেকোনো key-কে একটি সংখ্যা বানায়। একই key সবসময় একই সংখ্যা।
- **Bucket:** সেই সংখ্যা `%` ঘরের মোট সংখ্যা, মানে কোন তাক।
- **Collision:** দুই key একই তাকে। এটি ভুল নয়, স্বাভাবিক ঘটনা; সামলানোর নিয়ম থাকতে হয়।

Array-র index দিয়ে পড়া O(1)। Hash table সেই সুবিধাটাই **যেকোনো key**-র জন্য এনে দেয়।

## কোডে দেখি

### ১. নিজের hash map

একই তাকে একাধিক জিনিস এলে ছোট একটি লিস্টে রাখি, এর নাম **chaining**:

```python
class HashMap:
    def __init__(self, size=4):
        self.buckets = [[] for _ in range(size)]
        self.count = 0

    def _bucket(self, key):
        return self.buckets[hash(key) % len(self.buckets)]

    def set(self, key, value):
        bucket = self._bucket(key)
        for pair in bucket:
            if pair[0] == key:
                pair[1] = value
                return
        bucket.append([key, value])
        self.count += 1
        if self.count > 0.75 * len(self.buckets):
            self._grow()

    def get(self, key, default=None):
        for k, value in self._bucket(key):
            if k == key:
                return value
        return default

    def remove(self, key):
        bucket = self._bucket(key)
        for i, (k, _) in enumerate(bucket):
            if k == key:
                bucket.pop(i)
                self.count -= 1
                return True
        return False

    def _grow(self):
        pairs = [pair for bucket in self.buckets for pair in bucket]
        self.buckets = [[] for _ in range(2 * len(self.buckets))]
        for key, value in pairs:
            self._bucket(key).append([key, value])

phone = HashMap()
for number in (10, 14, 18, 3, 7):
    phone.set(number, f"গ্রাহক {number}")
print(phone.get(14), phone.get(99, "নেই"), len(phone.buckets))
print([[k for k, _ in bucket] for bucket in phone.buckets])
```

```text [আউটপুট]
গ্রাহক 14 নেই 8
[[], [], [10, 18], [3], [], [], [14], [7]]
```

### ২. Load factor আর rehash

**Load factor** = কয়টি জিনিস ÷ কয়টি তাক। ৪টি তাকে ৪০০ জিনিস হলে প্রতি তাকে ১০০টি, আবার সেই ধীর খোঁজা। তাই ০.৭৫ পেরোলেই তাক দ্বিগুণ করে **সবাইকে নতুন করে বসাই** (rehash)। একবার O(n), কিন্তু এত কম ঘটে যে গড়ে O(1), ঠিক [`append`-এর মতো](./big-o-notation)।

### ৩. আরেক উপায়: open addressing

লিস্ট না রেখে, ঘর ভরা থাকলে **পরের খালি ঘরে** যাওয়া:

```python
def place(keys, size):
    table = [None] * size
    for key in keys:
        i = key % size
        while table[i] is not None:
            i = (i + 1) % size
        table[i] = key
    return table

print(place([10, 18, 26, 3], 8))
```

```text [আউটপুট]
[None, None, 10, 18, 26, 3, None, None]
```

১০, ১৮ ও ২৬, তিনটিই ২ নম্বর ঘর চায়। খুঁজতে গেলেও একই পথে হাঁটতে হয়। Python-এর `dict` এই ধরনেরই (আরও চালাক লাফ দিয়ে), Java-র `HashMap` chaining।

| | Chaining | Open addressing |
| --- | --- | --- |
| একই ঘরে হলে | ছোট লিস্ট | পরের খালি ঘর |
| মেমরি | বাড়তি লাগে | কম, পাশাপাশি |
| মোছা | সহজ | "মোছা হয়েছে" চিহ্ন লাগে |

### ৪. কত দ্রুত

| কাজ | গড় | সবচেয়ে খারাপ |
| --- | --- | --- |
| রাখা, খোঁজা, মোছা | O(1) | O(n), সবাই এক তাকে গেলে |
| ক্রম ধরে (ছোট থেকে বড়) | নেই | আগে সাজাতে হবে |

সবচেয়ে সরল রূপ **direct addressing**: key নিজেই index, যেমন ২৬ অক্ষরের array। Key ছোট সংখ্যা হলে hash-ই লাগে না।

## বলুন তো, আউটপুট কী?

```python
print(hash(5) == hash(5.0), {5: "ক", 5.0: "খ"})
try:
    {[1, 2]: "লিস্ট"}
except TypeError:
    print("TypeError")
```

```text [আউটপুট]
True {5: 'খ'}
TypeError
```

::: details উত্তর দেখুন
`5 == 5.0`, তাই hash-ও এক, দ্বিতীয়টি প্রথমটির মান বদলে দেয় (key `5`-ই থাকে)। আর লিস্ট বদলাতে পারে; বদলালে তার তাকও বদলাত, আর আগের জায়গায় পাওয়া যেত না। তাই key হতে হয় [hashable](/python/tuples)।
:::

## সাধারণ ভুল

**১. `for k in d: if k == x`।** পুরোটা ঘুরছেন, O(n)। সোজা `x in d`।

**২. `__eq__` লিখে `__hash__` ভুলে যাওয়া।** নিজের class-এর object তখন key হতে পারে না। সমান দুটি object-এর hash সমান হতেই হবে।

**৩. `hash("লেখা")` ফাইলে রেখে দেওয়া।** Python প্রতিবার চালালে লেখার hash বদলায় (নিরাপত্তার জন্য)। স্থায়ী ছাপ চাইলে `hashlib`।

## পাঁচ লাইনে সারাংশ

1. Hash function key থেকে সংখ্যা, `%` সেখান থেকে ঘর।
2. একই ঘরে দুজন মানে collision, chaining বা open addressing।
3. Load factor বাড়লে ঘর দ্বিগুণ ও rehash।
4. গড়ে O(1), সবচেয়ে খারাপে O(n)।
5. Key হতে হলে বদলানো যায় না এমন জিনিস চাই।

## নিজেকে যাচাই করুন

**১. Collision হলে ভুল মান ফেরে না কেন?**

::: details উত্তর
তাকে গিয়ে key-ও `==` দিয়ে মেলানো হয়।
:::

**২. সবচেয়ে ছোট key দ্রুত চাই, dict চলবে?**

::: details উত্তর
না, পুরোটা দেখতে হয়। তার জন্য [heap](./heap-data-structure) বা [BST](./binary-search-tree)।
:::

## হাতে-কলমে

উপরের `HashMap`-এর মতো `HashSet` লিখুন: `add`, `has`।

::: details সমাধান
```python
class HashSet:
    def __init__(self):
        self._map = HashMap()

    def add(self, item):
        self._map.set(item, True)

    def has(self, item):
        return self._map.get(item, False)

seen = HashSet()
seen.add("চা"); seen.add("চা")
print(seen.has("চা"), seen.has("কফি"), seen._map.count)
```

```text [আউটপুট]
True False 1
```
Set আসলে মান ছাড়া map। Python-এর `set`-ও একই hash table-এর বুদ্ধিতে।
:::

## একই কোড Java-তে

::: details ছোট hash map
```java
class SmallHashMap {
    private static class Entry {
        final int key;
        int value;
        Entry next;

        Entry(int key, int value, Entry next) {
            this.key = key;
            this.value = value;
            this.next = next;
        }
    }

    private final Entry[] buckets = new Entry[16];

    private int index(int key) {
        return Math.floorMod(key, buckets.length);   // % ঋণাত্মক দিতে পারে
    }

    void put(int key, int value) {
        for (Entry e = buckets[index(key)]; e != null; e = e.next)
            if (e.key == key) { e.value = value; return; }
        buckets[index(key)] = new Entry(key, value, buckets[index(key)]);
    }

    Integer get(int key) {
        for (Entry e = buckets[index(key)]; e != null; e = e.next)
            if (e.key == key) return e.value;
        return null;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [706. Design HashMap](https://leetcode.com/problems/design-hashmap/) (সহজ)
- [705. Design HashSet](https://leetcode.com/problems/design-hashset/) (সহজ)

## রিভিশন

- ব্যাগ রাখার কাউন্টারে hash function কোনটি?
- Collision সামলানোর দুই উপায়?
- লিস্ট কেন key হতে পারে না?
