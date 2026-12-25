# 🛠 Part 5: Project ও Revision

এই Part-এর টুলগুলো কোডকে ছোট, পরিষ্কার আর "Pythonic" করে।

## কোন টুল কখন?

| মাথায় যে কথা আসছে | টুল |
| --- | --- |
| "ডেটা বড়, একটি একটি করে" | [Generator](./iter-gen) |
| "অনেক ফাংশনের আগে-পরে একই কাজ" | [Decorator](./adv-decorators) |
| "শেষে অবশ্যই বন্ধ বা ফেরত" | [Context manager](./context-managers) |
| "কতবার এসেছে", "দলে ভাগ" | [collections](./collections) |
| "সবচেয়ে জরুরিটি আগে", "কোন ধাপে পড়ে" | [heapq ও bisect](./heapq-bisect) |
| "এই হিসাব test করতে কষ্ট" | [Pure function](./functional) |
| "এখানে কী পাঠাব?" | [Type hint](./type-hints) |

## প্রজেক্ট: বিক্রির ডেটার পাইপলাইন

CSV-র মতো লাইন থেকে বৈধ বিক্রি বেছে, শহর অনুযায়ী মোট বের করুন। শর্ত: পুরো ডেটা একসাথে মেমরিতে তোলা যাবে না, হিসাবের ফাংশন pure, আর পুরো কাজের সময় মাপা হবে।

```python
lines = [
    "Dhaka,tea,120",
    "Khulna,cake,300",
    "Dhaka,cake,abc",
    "Dhaka,cake,250",
]
```

::: details সমাধান
```python
import time
from collections import defaultdict
from collections.abc import Iterable, Iterator
from contextlib import contextmanager
from typing import NamedTuple

class Sale(NamedTuple):
    city: str
    item: str
    amount: int

@contextmanager
def timer(label: str) -> Iterator[None]:
    start = time.perf_counter()
    try:
        yield
    finally:
        print(f"{label}: {time.perf_counter() - start:.1f}s")

def parse(lines: Iterable[str]) -> Iterator[Sale]:
    for line in lines:
        city, item, amount = line.strip().split(",")
        if amount.isdigit():
            yield Sale(city, item, int(amount))

def total_by_city(sales: Iterable[Sale]) -> dict[str, int]:
    totals: defaultdict[str, int] = defaultdict(int)
    for sale in sales:
        totals[sale.city] += sale.amount
    return dict(totals)

with timer("রিপোর্ট"):
    print(total_by_city(parse(lines)))
```

```text [আউটপুট]
{'Dhaka': 370, 'Khulna': 300}
রিপোর্ট: 0.0s
```

`lines`-এর জায়গায় খোলা ফাইল দিলেও একই কোড চলবে, ১০ GB হলেও। কারণ `parse` একটি generator, আর ফাইলও একটি iterator।
:::

**আরও এগোতে:** বাদ পড়া লাইনগুলো গুনে দেখান। `@logged` decorator বসান। `mypy` চালিয়ে শূন্য error আনুন।

### আরও অনুশীলন

- `@cache`-এর নিজের সংস্করণ লিখুন, ডিকশনারি দিয়ে।
- `@validate_positive` decorator: কোনো সংখ্যার argument ঋণাত্মক হলে `ValueError`।
- `windows(items, size)` generator: `[1,2,3,4]`, 2 থেকে `(1,2) (2,3) (3,4)`।

## মিশ্র প্রশ্ন

**১. একই generator দুবার `sum` করলে দ্বিতীয়বার ০। কেন?**

::: details উত্তর
একবারেই ফুরিয়ে যায়। ([Generator](./iter-gen))
:::

**২. Decorator বসানোর পর সব ফাংশন `None` দিচ্ছে।**

::: details উত্তর
wrapper-এ `return` নেই। ([Decorator](./adv-decorators))
:::

**৩. `@contextmanager`-এ error হলে পরিষ্কারের কোড চলছে না।**

::: details উত্তর
`yield`-কে `try/finally`-তে রাখেননি। ([Context Manager](./context-managers))
:::

**৪. `if d[key]:` লিখতেই `defaultdict` বড় হয়ে যাচ্ছে।**

::: details উত্তর
পড়াতেই চাবি তৈরি হয়। `key in d` লিখুন। ([collections](./collections))
:::

**৫. Hint আছে `int`, তবু `str` ঢুকে গেল। Python থামাল না কেন?**

::: details উত্তর
চালানোর সময় hint যাচাই হয় না। ([Type Hint](./type-hints))
:::

**৬. `bisect_left` ভুল index দিচ্ছে, কোনো error নেই।**

::: details উত্তর
লিস্টটি সাজানো নয়। আগে `sort()`। ([heapq ও bisect](./heapq-bisect))
:::

**৭. আপনার decorator বসানোর পর editor আর ভুল argument ধরে না। কী বদলাবেন?**

::: details উত্তর
`Callable[..., R]`-এর বদলে `[**P, R]` দিয়ে argument-এর তথ্য ধরে রাখুন। ([Advanced Type Hint](./advanced-type-hints))
:::
