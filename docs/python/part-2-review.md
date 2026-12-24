# 🛠 Part 2: Project ও Revision

এই Part-এ তথ্য রাখার চারটি পাত্র আর কাজ ভাগ করার উপায় শিখেছেন।

## কোন পাত্র কখন?

```mermaid
flowchart TD
    A{"চাবি দিয়ে খুঁজবেন?"} -->|হ্যাঁ| D["ডিকশনারি"]
    A -->|না| B{"শুধু আছে কি না,<br/>ডুপ্লিকেট ছাড়া?"}
    B -->|হ্যাঁ| S["সেট"]
    B -->|না| C{"বদলাবে?"}
    C -->|হ্যাঁ| L["লিস্ট"]
    C -->|না| T["টাপল"]
```

## প্রজেক্ট: খরচের খাতা

খরচের তালিকা থেকে মোট খরচ, খাত অনুযায়ী যোগফল আর সবচেয়ে বড় খাত বের করুন।

```python
expenses = [
    ("খাবার", 250), ("যাতায়াত", 80), ("খাবার", 120),
    ("বই", 400), ("যাতায়াত", 60),
]
```

**ধাপ:** (১) `total_by_category(expenses)` একটি ডিকশনারি দেবে। (২) `report(expenses)` বড় থেকে ছোট সাজিয়ে দেখাবে, সাথে শতাংশ।

::: details সমাধান
```python
def total_by_category(expenses):
    totals = {}
    for category, amount in expenses:
        totals[category] = totals.get(category, 0) + amount
    return totals

def report(expenses):
    totals = total_by_category(expenses)
    grand_total = sum(totals.values())
    for category, amount in sorted(totals.items(), key=lambda pair: pair[1], reverse=True):
        print(f"{category}: {amount} ({amount / grand_total:.0%})")
    print("মোট:", grand_total)

report(expenses)
```

```text [আউটপুট]
বই: 400 (44%)
খাবার: 370 (41%)
যাতায়াত: 140 (15%)
মোট: 910
```
:::

**আরও এগোতে:** ব্যবহারকারীর কাছ থেকে খরচ নিন। একটি বাজেট ডিকশনারি রেখে কোন খাতে সীমা ছাড়াল তা দেখান।

### আরও অনুশীলন

- **শব্দ গণনা:** একটি অনুচ্ছেদের সবচেয়ে বেশি আসা ৫টি শব্দ।
- **ফোনবুক:** যোগ, খোঁজা, মোছা, সব দেখানো, প্রতিটি আলাদা ফাংশন।
- **পাসওয়ার্ড তৈরি:** দৈর্ঘ্য ও সংখ্যা থাকবে কি না, তা parameter। (`random` নয়, `secrets` মডিউল নিন।)

## মিশ্র প্রশ্ন

**১. `a = [1]; b = a; b += [2]` এর পর `a` কী?**

::: details উত্তর
`[1, 2]`। একই লিস্টের দুই ট্যাগ, আর লিস্টে `+=` নিজের জায়গায় বদলায়। ([লিস্ট](./lists))
:::

**২. `{}` আর `set()` এর পার্থক্য?**

::: details উত্তর
প্রথমটি খালি ডিকশনারি, দ্বিতীয়টি খালি সেট। ([সেট](./sets))
:::

**৩. `def f(x, seen=set())` এ সমস্যা কী?**

::: details উত্তর
একই সেট সব ডাকে ভাগ হবে। `seen=None` দিয়ে ভেতরে বানান। ([ফাংশন](./functions))
:::

**৪. `d["x"]` আর `d.get("x")` এর মধ্যে কোনটি বানান ভুল তাড়াতাড়ি ধরায়?**

::: details উত্তর
`d["x"]`, কারণ `KeyError` দেয়। ([ডিকশনারি](./dictionaries))
:::

**৫. `print(sorted([3, 1, 2]).reverse())` কী দেখায়?**

::: details উত্তর
`None`। `.reverse()` নিজের জায়গায় বদলায়। `sorted(..., reverse=True)` নিন। ([লিস্ট](./lists))
:::
