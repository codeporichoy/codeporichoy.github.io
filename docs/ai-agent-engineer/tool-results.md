# ১০. Tool-এর ফল ছোট রাখা

> **এই অধ্যায় শেষে পারবেন:** বড় ফলকে পাতা, বাছাই আর "ফাইলে রেখে ঠিকানা দেওয়া" দিয়ে ছোট করতে, যাতে দরকারি তথ্যটি হারায় না।
>
> **আগে জানা দরকার:** [ভালো tool](./tool-design)

## গল্প দিয়ে শুরু

মিতু জিজ্ঞেস করলেন, "ডিসেম্বরে সবচেয়ে বেশি কী বিক্রি হয়েছে?" Tool ফেরাল ডিসেম্বরের ৩,০০০ সারির পুরো টেবিল। Agent উত্তর দিল ভুল, আর পরের প্রতিটি ধাপে সেই ৩,০০০ সারি **আবার** পাঠানো হলো।

করিম model বদলাতে যাচ্ছিলেন। মিতু বললেন, "তুমি আমাকে ৩,০০০ সারি পড়ে উত্তর দিতে বললে আমিও ভুল করতাম।"

## সহজ করে ভাবুন: গ্রন্থাগারিক

ভালো গ্রন্থাগারিককে "নদী নিয়ে কী আছে?" জিজ্ঞেস করলে তিনি দুইশো বই টেবিলে ফেলেন না। বলেন, "২০০টি আছে। সবচেয়ে কাজের পাঁচটি এই। বাংলাদেশের নদী চাইলে ৪ নম্বর তাক।" তিনটি কথা: **কত আছে, সেরা কয়েকটি, বাকিটা কীভাবে পাবেন।**

## কোডে দেখি

### ১. ৩,০০০ সারি, নাকি একটি যোগফল

```python
import json
import random

random.seed(7)
ITEMS = {"tea": 25, "cake": 120, "bun": 15, "samosa": 10}
SALES = [{"id": n, "day": random.randint(1, 31), "item": random.choices(list(ITEMS), [5, 1, 3, 4])[0], "pieces": random.randint(1, 6),
          "customer_phone": f"0170000{n:04}", "created_by": "till-1", "sync_state": "ok"} for n in range(3000)]

def size(thing):
    """About how many tokens this costs (4 letters is roughly 1 token in English text)."""
    return len(thing if isinstance(thing, str) else json.dumps(thing)) // 4

def total_by_item(rows):
    totals = {}
    for row in rows:
        totals[row["item"]] = totals.get(row["item"], 0) + row["pieces"]
    return dict(sorted(totals.items(), key=lambda pair: -pair[1]))

print("all rows:      ", f"{size(SALES):,} tokens")
print("needed fields: ", f"{size([{'day': r['day'], 'item': r['item'], 'pieces': r['pieces']} for r in SALES]):,} tokens")
print("already added: ", size(total_by_item(SALES)), "tokens", total_by_item(SALES))
```

```text [আউটপুট]
all rows:       97,742 tokens
needed fields:  31,269 tokens
already added:  13 tokens {'tea': 4154, 'samosa': 3174, 'bun': 2379, 'cake': 842}
```

কয়েক হাজার গুণ তফাত। আর শেষেরটিতে ভুল হওয়ার সুযোগই নেই, কারণ যোগ করেছে code।

::: tip ৪ অক্ষরে ১ token
এটি ইংরেজির মোটা হিসাব। বাংলায় একই অর্থে token অনেক বেশি লাগে। ঠিক সংখ্যা চাইলে provider-এর `usage` দেখুন।
:::

### ২. তালিকা ফেরানোর ভদ্র উপায়

```python
from typing import Annotated, Literal
from pydantic import Field
from toolkit import tool

@tool
def list_sales(item: Literal["tea", "cake", "bun", "samosa"], day: Annotated[int, Field(ge=1, le=31)], page: Annotated[int, Field(ge=1)] = 1) -> dict:
    """List single sales of one item on one day, 5 per page. For totals use sales_total, it is exact and much cheaper."""
    rows = [{"id": r["id"], "pieces": r["pieces"]} for r in SALES if r["item"] == item and r["day"] == day]
    shown = rows[(page - 1) * 5: page * 5]
    more = len(rows) > page * 5
    return {"found": len(rows), "page": page, "sales": shown, "next": f"page={page + 1}" if more else "that was all"}

print(list_sales('{"item": "cake", "day": 9}'))
print(list_sales('{"item": "cake", "day": 9, "page": 2}'))
```

```text [আউটপুট]
{"found": 7, "page": 1, "sales": [{"id": 132, "pieces": 5}, {"id": 191, "pieces": 3}, {"id": 274, "pieces": 2}, {"id": 584, "pieces": 5}, {"id": 819, "pieces": 3}], "next": "page=2"}
{"found": 7, "page": 2, "sales": [{"id": 1694, "pieces": 1}, {"id": 2816, "pieces": 2}], "next": "that was all"}
```

`found` ছাড়া model ভাবত পাঁচটিই সব। "আরও আছে" না জানানো তালিকা একটি **নীরব মিথ্যা**।

### ৩. বড় লেখা: ফাইলে রাখুন, ঠিকানা দিন

Test-এর log, web page, লম্বা report: কোনটি দরকার হবে আগে জানা যায় না। তখন পুরোটা রেখে দিন, model-কে দিন মাথা, লেজ আর ঠিকানা:

```python
import pathlib

class Shelf:
    """Keeps big texts out of the conversation."""
    def __init__(self, folder="shelf", limit=400):
        self.folder, self.limit = pathlib.Path(folder), limit
        self.folder.mkdir(exist_ok=True)

    def put(self, text):
        if len(text) <= self.limit:
            return text
        name = f"result_{len(list(self.folder.iterdir())) + 1}.txt"
        (self.folder / name).write_text(text)
        lines, half = text.splitlines(), self.limit // 2
        return f"{text[:half]}\n... cut, full text ({len(lines)} lines) is in {name}. Use grep_result to search it ...\n{text[-half:]}"

    def grep(self, name, word, around=1):
        lines = (self.folder / pathlib.Path(name).name).read_text().splitlines()
        hits = [n for n, line in enumerate(lines) if word.lower() in line.lower()]
        show = sorted({m for n in hits[:3] for m in range(max(0, n - around), min(len(lines), n + around + 1))})
        return f"{len(hits)} lines match\n" + "\n".join(f"{n + 1}: {lines[n]}" for n in show)

log = "\n".join([f"test_{n:03} passed" for n in range(400)] + ["test_400 FAILED", "  expected 60, got 0 in fee.py line 12"] + [f"test_{n} passed" for n in range(401, 900)] + ["1 failed, 899 passed"])
shelf = Shelf()
short = shelf.put(log)
print(size(log), "->", size(short), "tokens")
lines = short.splitlines()
print(lines[0], next(line for line in lines if "cut" in line), lines[-1], sep="\n")
print("---")
print(shelf.grep("result_1.txt", "failed"))
```

```text [আউটপুট]
3614 -> 121 tokens
test_000 passed
... cut, full text (902 lines) is in result_1.txt. Use grep_result to search it ...
1 failed, 899 passed
---
2 lines match
400: test_399 passed
401: test_400 FAILED
402:   expected 60, got 0 in fee.py line 12
901: test_899 passed
902: 1 failed, 899 passed
```

লেজ রাখা জরুরি: বেশিরভাগ log-এর সারকথা শেষ লাইনে থাকে। শুধু মাথা কাটলে "1 failed" হারিয়ে যেত।

### ৪. ফলে মানুষের ভাষা

```python
raw = {"st": 3, "ts": 1798300800, "cid": "9f1c2e7a-6b1d-4d0e-9a55-0c1b7d2e4f11", "amt_minor": 12000}
STATES = {1: "waiting", 2: "baking", 3: "on the way"}
nice = {"state": STATES[raw["st"]], "day": "2026-12-27", "taka": raw["amt_minor"] // 100}
print(size(raw), "tokens:", raw)
print(size(nice), "tokens:", nice)
```

```text [আউটপুট]
23 tokens: {'st': 3, 'ts': 1798300800, 'cid': '9f1c2e7a-6b1d-4d0e-9a55-0c1b7d2e4f11', 'amt_minor': 12000}
14 tokens: {'state': 'on the way', 'day': '2026-12-27', 'taka': 120}
```

`st: 3` মানে কী, model আন্দাজ করবে। লম্বা এলোমেলো ID-ও বিপদ: model লিখতে গিয়ে একটি অক্ষর বদলে ফেলে। দরকার হলে ছোট নাম দিন (`order_1`), মিলিয়ে রাখুন code-এ।

## বলুন তো, tool কী ফেরাবে?

"আমার email-গুলোর মধ্যে বাড়িওয়ালার শেষ চিঠিতে কী লেখা?" Inbox-এ ৪,০০০ email।

::: details উত্তর দেখুন
`search_email(from_name, newest_first)` ফেরাবে মোট সংখ্যা আর প্রথম পাঁচটির তারিখ, বিষয়, এক লাইন। তারপর `read_email(id)` একটি পুরোটা। দুই ধাপ, কয়েকশো token। খোঁজা আর পড়া আলাদা, এটি প্রায় সব বড় তথ্যভান্ডারে খাটে।
:::

## সাধারণ ভুল

**১. নীরবে কাটা।** `text[:2000]` দিয়ে কেটে কিছু না বললে model ভাবে এটিই সব।

**২. সব field ফেরানো "যদি লাগে"।** প্রতিটি field প্রতি পালায় ভাড়া নেয়। না লাগলে বাদ, বা `detail: "short" | "full"` input রাখুন।

**৩. Token-এর জন্য দরকারি তথ্যও ফেলা।** খুব ছোট ফলে agent বারবার ডাকে, মোট খরচ উল্টো বাড়ে। কাজপ্রতি মোট token মাপুন, এক ডাকেরটি নয়।

## পাঁচ লাইনে সারাংশ

1. ফল প্রতি পালায় আবার পাঠানো হয়, তাই ছোট রাখুন।
2. যোগফল code করুক, সারি নয়, উত্তর ফেরান।
3. কত আছে, সেরা কয়েকটি, বাকিটা কীভাবে।
4. বড় লেখা ফাইলে, model-কে মাথা, লেজ, ঠিকানা।
5. কোড নয়, মানুষের ভাষা।

## নিজেকে যাচাই করুন

**১. Provider ২ লাখ token নেয়। তবু ছোট রাখব কেন?**

::: details উত্তর
তিন কারণে: দাম, সময়, আর মনোযোগ। জায়গা থাকলেও ভিড়ের মধ্যে model দরকারি লাইনটি এড়িয়ে যায়। এ নিয়েই [Part 3](./context-budget)।
:::

**২. `sales_total` আর `list_sales` দুটোই দিলাম। Model তবু list ধরে যোগ করে। কী করবেন?**

::: details উত্তর
`list_sales`-এর বর্ণনায় আমরা যেমন লিখেছি, অন্যটির নাম ধরে পাঠান। তাতেও না হলে `list_sales`-এর **ফলেই** `total_pieces` জুড়ে দিন, তাহলে যোগ করার দরকারই থাকে না।
:::

## হাতে-কলমে

`sales_total` লিখুন: item ঐচ্ছিক, দিনের সীমা দেওয়া যায়, আর ফলে বলা থাকে কোন সময়ের হিসাব। ভুল সীমায় পথ দেখানো বার্তা।

::: details সমাধান
```python
@tool
def sales_total(from_day: int = 1, to_day: int = 31, item: Literal["tea", "cake", "bun", "samosa", "all"] = "all") -> dict:
    """Exact pieces sold in December, by item, best seller first."""
    if from_day > to_day:
        return {"error": f"from_day {from_day} is after to_day {to_day}. Swap them."}
    totals = total_by_item(r for r in SALES if from_day <= r["day"] <= to_day and item in ("all", r["item"]))
    return {"days": f"{from_day} to {to_day} December", "pieces": totals}

print(sales_total("{}"))
print(sales_total('{"from_day": 1, "to_day": 7, "item": "cake"}'))
print(sales_total('{"from_day": 9, "to_day": 2}'))
```

```text [আউটপুট]
{"days": "1 to 31 December", "pieces": {"tea": 4154, "samosa": 3174, "bun": 2379, "cake": 842}}
{"days": "1 to 7 December", "pieces": {"cake": 190}}
{"error": "from_day 9 is after to_day 2. Swap them."}
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- গ্রন্থাগারিকের তিনটি কথা?
- Log কাটলে কোন অংশ রাখবেন, কেন?
- নীরবে কাটার বিপদ?
