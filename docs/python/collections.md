# ৩১. collections: তৈরি টুলবক্স

> **এই অধ্যায় শেষে পারবেন:** গোনা, দলে ভাগ করা, আর লাইনে দাঁড় করানোর কাজ তৈরি টুল দিয়ে এক-দুই লাইনে করতে।
>
> **আগে জানা দরকার:** [লিস্ট](./lists), [টাপল](./tuples), [ডিকশনারি](./dictionaries)

## গল্প দিয়ে শুরু

ডিকশনারি অধ্যায়ে ভোট গুনতে লিখেছিলেন `count[v] = count.get(v, 0) + 1`। ভাগ করতে `setdefault(...)`। কাজগুলো এত সাধারণ যে Python-এর বাক্সে এগুলোর জন্য আলাদা যন্ত্র আছে।

## সহজ করে ভাবুন: রান্নাঘরের বিশেষ যন্ত্র

ছুরি দিয়ে সব কাটা যায়, তবু রসুন ছেঁচার আলাদা যন্ত্র আছে। `dict` আর `list` হলো ছুরি; `collections` হলো বিশেষ যন্ত্রের ড্রয়ার।

| কাজ | যন্ত্র |
| --- | --- |
| গোনা | `Counter` |
| দলে ভাগ | `defaultdict` |
| দুই মাথা থেকে তোলা-রাখা | `deque` |
| ঘরের নামসহ টাপল | `namedtuple` |
| স্তরে স্তরে সেটিংস | `ChainMap` |

## কোডে দেখি

### ১. Counter

```python
from collections import Counter

votes = Counter(["চা", "কফি", "চা", "চা", "কফি", "লাচ্ছি"])

print(votes.most_common(2))
print(votes["চা"], votes["পানি"])

votes.update(["কফি", "কফি"])
print(votes["কফি"], votes.total())
```

```text [আউটপুট]
[('চা', 3), ('কফি', 2)]
3 0
4 8
```

না থাকা চাবিতে `KeyError` নয়, `0`। দুটি Counter যোগ-বিয়োগও করা যায়: `week1 + week2`।

### ২. defaultdict

```python
from collections import defaultdict

people = [("রিনা", "ঢাকা"), ("করিম", "খুলনা"), ("মিতা", "ঢাকা")]

by_city = defaultdict(list)
for name, city in people:
    by_city[city].append(name)

print(dict(by_city))
```

```text [আউটপুট]
{'ঢাকা': ['রিনা', 'মিতা'], 'খুলনা': ['করিম']}
```

চাবি না থাকলে `list()` ডেকে খালি লিস্ট বসায়। `defaultdict(int)` গোনার জন্য, `defaultdict(set)` ডুপ্লিকেট ছাড়া দলের জন্য।

### ৩. deque

```python
from collections import deque

queue = deque(["রিনা", "করিম"])
queue.append("মিতা")
print(queue.popleft(), list(queue))

recent = deque(maxlen=3)
for page in ["home", "cart", "pay", "done"]:
    recent.append(page)
print(list(recent))
```

```text [আউটপুট]
রিনা ['করিম', 'মিতা']
['cart', 'pay', 'done']
```

লিস্টে `pop(0)` করলে পেছনের সবাইকে এক ঘর সরতে হয়, `popleft()`-এ কাউকে নয়। `maxlen` দিলে পুরনোটি নিজেই পড়ে যায়: "শেষ ৩টি দেখা পাতা" এক লাইনে।

### ৪. namedtuple

```python
from collections import namedtuple

Point = namedtuple("Point", ["lat", "lon"])
dhaka = Point(23.81, 90.41)

print(dhaka.lat, dhaka[0], dhaka)
```

```text [আউটপুট]
23.81 23.81 Point(lat=23.81, lon=90.41)
```

`p[0]` এর চেয়ে `p.lat` নিজেই নিজের ব্যাখ্যা। নতুন কোডে `typing.NamedTuple` বা `@dataclass(frozen=True)`-ও নিতে পারেন, টাইপ লেখা যায়।

### ৫. ChainMap

```python
from collections import ChainMap

defaults = {"theme": "light", "lang": "bn"}
user = {"theme": "dark"}
settings = ChainMap(user, defaults)

print(settings["theme"], settings["lang"])
```

```text [আউটপুট]
dark bn
```

আগে `user`-এ খোঁজে, না পেলে `defaults`-এ। কপি হয় না, তাই মূল ডিকশনারি বদলালে এখানেও বদলায়।

## বলুন তো, আউটপুট কী?

```python
stock = defaultdict(int)
stock["চা"] = 5

if stock["কেক"] == 0:
    pass
print(len(stock))
```

::: details উত্তর দেখুন
```text [আউটপুট]
2
```
শুধু **দেখতে গিয়েই** "কেক" তৈরি হয়ে গেছে! না বানিয়ে দেখতে `stock.get("কেক", 0)` বা `"কেক" in stock`।
:::

## সাধারণ ভুল

**১. defaultdict-এ উঁকি দিয়ে চাবি বানানো।** উপরের ধাঁধা।

**২. `defaultdict([])` লেখা।** দিতে হয় ফাংশন, মান নয়: `defaultdict(list)`।

**৩. deque-তে মাঝখানের নম্বর ধরে খোঁজা।** `d[50000]` ধীর। মাঝখানে যেতে হলে লিস্ট।

**৪. নিজের ফাইলের নাম `collections.py`।** ১৫ নম্বর অধ্যায়ের ফাঁদটি মনে আছে তো?

## পাঁচ লাইনে সারাংশ

1. গোনা: `Counter`, সেরা কয়েকটি `most_common(n)`।
2. দলে ভাগ: `defaultdict(list)`।
3. সামনে থেকে তোলা, বা শেষ n-টি রাখা: `deque`।
4. নামসহ ছোট তথ্য: `namedtuple`।
5. defaultdict-এ পড়লেও চাবি তৈরি হয়।

## নিজেকে যাচাই করুন

**১. দুটি শব্দ anagram কি না (একই অক্ষর, ভিন্ন ক্রম)?**

::: details উত্তর
`Counter("listen") == Counter("silent")`
:::

**২. ব্যাংকের লাইনের হিসাব রাখতে কোনটি?**

::: details উত্তর
`deque`: পেছনে `append`, সামনে `popleft`।
:::

## হাতে-কলমে

`"the cat the dog a end"` থেকে সবচেয়ে বেশি আসা শব্দ, আর শব্দগুলো দৈর্ঘ্য অনুযায়ী দলে (ডুপ্লিকেট ছাড়া) দেখান।

::: details সমাধান
```python
words = "the cat the dog a end".split()
by_length = defaultdict(set)
for word in words:
    by_length[len(word)].add(word)

print(Counter(words).most_common(1))
print({n: sorted(group) for n, group in by_length.items()})
```

```text [আউটপুট]
[('the', 2)]
{3: ['cat', 'dog', 'end', 'the'], 1: ['a']}
```
:::

## রিভিশন

- পাঁচটি যন্ত্র ও তাদের কাজ না দেখে বলুন।
- `pop(0)` ধীর, `popleft()` দ্রুত, কেন?
- defaultdict-এ `if d[x]` লেখার পার্শ্বপ্রতিক্রিয়া?
