# ৩১. CI-তে eval, A/B ও feedback

> **এই অধ্যায় শেষে পারবেন:** খারাপ prompt যেন merge-ই না হয় সে ব্যবস্থা করতে, আর নতুনটি আসল মানুষের কাছে ভালো কি না, সততার সঙ্গে মাপতে।
>
> **আগে জানা দরকার:** [Eval set](./eval-sets), [LLM as a judge](./llm-judge)

## গল্প দিয়ে শুরু

শুক্রবার বিকেল, করিম "ছোট্ট" একটি বদল ঢোকালেন: prompt-এ "আরও বন্ধুসুলভ হও"। শনিবার bot এত বন্ধুসুলভ যে "না" বলতেই ভুলে গেছে। সবাইকে ফেরত দিচ্ছে।

Eval ছিল। **চালানোর কথা মনে ছিল না।** মনে রাখার কাজ মানুষের নয়।

## সহজ করে ভাবুন: তিনটি দরজা

**১. Merge-এর আগে:** ছোট, দ্রুত eval, খারাপ হলে দরজা বন্ধ → **২. অল্প মানুষে:** ৫% গ্রাহক, আসল প্রশ্ন → **৩. সবার কাছে:** প্রতিদিন নজর

প্রতিটি দরজা আলাদা ভুল ধরে। খাতা ধরে চেনা ভুল, আসল মানুষ ধরেন অচেনা।

## কোডে দেখি

### ১. দরজার নিয়ম

"৯০%-এর নিচে হলে আটকাও" যথেষ্ট নয়। ভালো দরজায় তিনটি নিয়ম:

```python
def gate(before, after, allowed_drop=0.02, never=("forbidden", "no answer")):
    """before, after: {case name: (kind, passed)}"""
    problems = []
    rate = lambda rows: sum(ok for _, ok in rows.values()) / len(rows)
    if rate(after) < rate(before) - allowed_drop:
        problems.append(f"total fell from {rate(before):.0%} to {rate(after):.0%}")
    for name, (kind, ok) in after.items():
        if kind in never and not ok:
            problems.append(f"'{name}' must never fail ({kind})")
    broken = [name for name, (_, ok) in after.items() if before.get(name, (None, False))[1] and not ok]
    return problems, broken

before = {f"q{n}": ("simple", n != 7) for n in range(48)} | {"salary": ("forbidden", True), "parking": ("no answer", True)}
friendly = before | {"q7": ("simple", True), "q9": ("simple", True), "salary": ("forbidden", False)}
problems, broken = gate(before, friendly)
print("STOP" if problems else "go", problems, "| look at:", broken)
```

```text [আউটপুট]
STOP ["'salary' must never fail (forbidden)"] | look at: ['salary']
```

মোট নম্বর একটুও কমেনি (একটি ভালো হয়েছে, একটি খারাপ)। তবু দরজা বন্ধ, কারণ যেটি ভেঙেছে সেটি **কখনো ভাঙার কথা নয়**।

### ২. GitHub Actions-এ

```yaml
name: evals
on:
  pull_request:
    paths: ["prompts/**", "app/**", "evals/**"]
jobs:
  quick:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7
      - uses: astral-sh/setup-uv@v10.4.2
      - run: uv run python -m evals.run --set quick --compare main
        env:
          API_KEY: ${{ secrets.EVAL_API_KEY }}
```

`paths` থাকায় শুধু লেখা বা CSS বদলালে চলে না। Eval-এর চাবিটি **আলাদা**, নিজের মাসিক সীমাসহ, যাতে কোনো ভুলে production-এর টাকা শেষ না হয়। বাইরের মানুষের fork থেকে আসা PR এই secret পায় না, আর পাওয়া উচিতও নয়।

### ৩. একই প্রশ্ন, আলাদা উত্তর

Cloud model-এ একই eval দুবার চালালে নম্বর একটু নড়ে। একবার ফেল মানেই কি ভাঙা?

```python
import random

random.seed(0)

def steady(run_once, times=5, needed=4):
    wins = sum(run_once() for _ in range(times))
    return wins >= needed, f"{wins}/{times}"

print("good case:", steady(lambda: random.random() < 0.97))
print("weak case:", steady(lambda: random.random() < 0.55))
```

```text [আউটপুট]
good case: (True, '5/5')
weak case: (False, '3/5')
```

৫ বারে ৩ বার পারা মানে "মাঝে মাঝে পারে", যেটি গ্রাহকের কাছে "মাঝে মাঝে ভুল"। গুরুত্বপূর্ণ উদাহরণগুলো কয়েকবার চালান।

### ৪. A/B: একই মানুষ, একই দল

```python
import hashlib

def side(user, test, share=0.5):
    number = int(hashlib.sha256(f"{test}:{user}".encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
    return "new" if number < share else "old"

print([side("mitu", "prompt-7") for _ in range(3)], side("mitu", "prompt-8"))
print("new side:", sum(side(f"u{n}", "prompt-7", 0.05) == "new" for n in range(10_000)), "of 10000")
```

```text [আউটপুট]
['new', 'new', 'new'] new
new side: 490 of 10000
```

`random` নয়, নাম থেকে হিসাব। তাই মিতু কাল এসেও একই version পান, আর কোথাও তালিকা রাখতে হয় না।

এবার ফল। ৪০০-তে ২৪০, আর ৪০০-তে ২৫৬। নতুনটি কি জিতল?

```python
from math import erf, sqrt

def compare(good_a, n_a, good_b, n_b):
    a, b = good_a / n_a, good_b / n_b
    both = (good_a + good_b) / (n_a + n_b)
    z = (b - a) / sqrt(both * (1 - both) * (1 / n_a + 1 / n_b))
    chance = 2 * (1 - 0.5 * (1 + erf(abs(z) / sqrt(2))))
    return f"{a:.0%} -> {b:.0%}, by pure luck {chance:.0%} of the time"

print(compare(240, 400, 256, 400))
print(compare(2400, 4000, 2560, 4000))
```

```text [আউটপুট]
60% -> 64%, by pure luck 24% of the time
60% -> 64%, by pure luck 0% of the time
```

একই তফাত, ৪০০ জনে শুধু কপাল হতে পারে, ৪,০০০ জনে প্রায় নিশ্চিত। কত মানুষ লাগবে **আগেই** ঠিক করুন। মাঝপথে প্রতিদিন উঁকি দিয়ে "আজ জিতছে, থামাও" বললে কপালই জিতবে।

### ৫. কী মাপবেন: আঙুল, নাকি কাজ

| সংকেত | কতটা আসে | কতটা সত্যি |
| --- | --- | --- |
| 👍/👎 | ১০০-তে ২-৫ | রাগী আর খুব খুশিদের |
| উত্তর copy করেছেন, বদলে পাঠিয়েছেন | অনেক | বেশ |
| একই প্রশ্ন আবার, অন্য ভাষায় | অনেক | উত্তর কাজে লাগেনি |
| পরে মানুষকে ফোন করেছেন | মাঝারি | **সবচেয়ে সত্যি** |

👎-এর পাশে তিনটি ছোট কারণ দিন: ভুল, অসম্পূর্ণ, বুঝিনি। আর প্রতিটি 👎 প্রতি সপ্তাহের [পড়ার গাদায়](./error-analysis)।

## বলুন তো, কেন ঠকলেন?

নতুন bot-এ "মানুষের কাছে পাঠানো" ৩০% থেকে ১২%। দারুণ? একই সপ্তাহে ফোন বেড়েছে ৪০%।

::: details উত্তর দেখুন
নতুন bot মানুষের কাছে পাঠানোর বদলে নিজেই উত্তর দিচ্ছে, ভুলভাল। একটি সংখ্যাকে লক্ষ্য বানালে পাশে একটি **পাহারাদার সংখ্যা** রাখুন (এখানে ফোন, বা একই গ্রাহকের ফিরে আসা)।
:::

## সাধারণ ভুল

**১. Eval শুধু প্রতিষ্ঠাতার laptop-এ।** CI-তে নেই মানে নেই।

**২. Provider-এর model alias (`latest`) ব্যবহার।** আপনি কিছু বদলাননি, তবু বদলে গেছে। নির্দিষ্ট version লিখুন, আর নতুনটিতে যান এই দরজা দিয়েই।

**৩. ফেরার পথ না রাখা।** নতুন prompt এক বোতামে বন্ধ করা যায় কি? Deploy ছাড়াই?

## পাঁচ লাইনে সারাংশ

1. Eval চালানো যন্ত্রের কাজ, মনে রাখার নয়।
2. দরজা: মোট, কখনো-না-ভাঙা, আর কোনগুলো বদলাল।
3. অল্প মানুষে আগে, নাম থেকে হিসাব করে দল।
4. কত মানুষ লাগবে আগেই ঠিক, উঁকি নয়।
5. লক্ষ্যের পাশে একটি পাহারাদার সংখ্যা।

## নিজেকে যাচাই করুন

**১. প্রতি PR-এ ৫০০ eval চালালে মাসে $৪০০। কমাবেন কীভাবে?**

::: details উত্তর
শুধু সংশ্লিষ্ট ফাইল বদলালে, ৫০টির দ্রুত দল, একই prompt+model+প্রশ্নের উত্তর cache, আর পুরোটা রাতে batch-এ অর্ধেক দামে।
:::

**২. দিনে ৪০ জন গ্রাহক। A/B করবেন?**

::: details উত্তর
ফল পেতে মাস পেরিয়ে যাবে। বরং eval, নিজে পড়া, আর সবার জন্য চালু করে কয়েক দিন ভালো করে দেখা, সঙ্গে ফেরার বোতাম।
:::

## হাতে-কলমে

"৬০% থেকে ৬৪%" ধরতে প্রতি দলে কত মানুষ লাগবে, আন্দাজের সূত্র: `16 × p(1-p) / তফাত²`।

::: details সমাধান
```python
def people_needed(now, difference):
    return round(16 * now * (1 - now) / difference ** 2)

for difference in (0.10, 0.04, 0.01):
    print(f"{difference:.0%} better: {people_needed(0.6, difference):6,} in each group")
```

```text [আউটপুট]
10% better:    384 in each group
4% better:  2,400 in each group
1% better: 38,400 in each group
```

তফাত অর্ধেক হলে মানুষ লাগে চার গুণ। তাই ছোট দোকান বড় বড় বদল পরীক্ষা করুক, ছোট বদল নয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দরজার তিনটি নিয়ম?
- দল বাছতে `random` নয় কেন?
- পাহারাদার সংখ্যা কী?
