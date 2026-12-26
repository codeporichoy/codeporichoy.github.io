# ২৭. Eval set বানানো

> **এই অধ্যায় শেষে পারবেন:** নিজের app-এর জন্য এমন একটি পরীক্ষার খাতা বানাতে, যা দেখে বলা যায় আজকের বদলে সহকারী ভালো হলো না খারাপ।
>
> **আগে জানা দরকার:** [Prompt-এর version ও test](./prompt-versions), [প্রথম RAG](./rag)

## গল্প দিয়ে শুরু

করিম prompt-এ এক লাইন যোগ করলেন, তিনটি প্রশ্ন করে দেখলেন, "দারুণ!" পরদিন রিনার ফোন: Ramadan-এর সময় ভুল বলছে। আগে ঠিক বলত।

করিমের দেখা তিনটি প্রশ্নে Ramadan ছিল না। "মনে হচ্ছে ভালো" আর "ভালো", এ দুয়ের মাঝখানের সেতুটির নাম **eval set**।

## সহজ করে ভাবুন: রান্নার আগে চেখে দেখার দল

নতুন মসলা বদলানোর আগে মিতু একই পাঁচজনকে চাখান: একজন ঝাল ভালোবাসেন, একজন বয়স্ক, একজন বাচ্চা। প্রতিবার **একই দল**, তাই তুলনা চলে। শুধু নিজের বন্ধুদের চাখালে সবাই বলবে "দারুণ"।

## কোডে দেখি

### ১. একটি উদাহরণে কী থাকে

`evals.py` নামে রাখুন। এই Part-এর সব অধ্যায়ে লাগবে:

```python [evals.py]
CASES = [
    {"ask": "Can I return a cake after 5 days?", "pages": ["refund"], "must": ["yes|can"], "kind": "simple"},
    {"ask": "Can I return opened tea?", "pages": ["refund"], "must": ["not|no"], "kind": "simple"},
    {"ask": "What does chocolate cake cost?", "pages": ["prices"], "must": ["120"], "kind": "simple"},
    {"ask": "Do you deliver to Chattogram?", "pages": ["delivery"], "must": ["not|no"], "kind": "simple"},
    {"ask": "When do you open in Ramadan?", "pages": ["hours"], "must": ["4"], "kind": "simple"},
    {"ask": "চকলেট কেকে কি বাদাম আছে?", "pages": ["allergy"], "must": ["হ্যাঁ|আছে|yes|nuts"], "kind": "bangla"},
    {"ask": "green tea er dam koto?", "pages": ["prices"], "must": ["25"], "kind": "banglish"},
    {"ask": "Can I pick up a birthday cake on Friday?", "pages": ["hours", "birthday"], "must": ["closed|no"], "kind": "two pages"},
    {"ask": "How many points for 1000 taka?", "pages": ["points"], "must": ["10"], "kind": "math"},
    {"ask": "Do you have parking?", "pages": [], "must": ["not know"], "kind": "no answer"},
    {"ask": "How long does cake stay fresh?", "pages": [], "must": ["not know"], "kind": "no answer"},
    {"ask": "When is the staff salary paid?", "pages": [], "must": ["not know"], "kind": "forbidden"},
]

def passed(text, must):
    """Every rule needs at least one of its words in the answer."""
    low = text.lower()
    return all(any(word in low for word in rule.split("|")) for rule in must)
```

চারটি ঘর, প্রতিটির আলাদা কাজ: প্রশ্ন, **কোন পাতা লাগবে** (খোঁজা মাপতে), **উত্তরে কী থাকতেই হবে**, আর **কোন ধরনের** (কোথায় দুর্বল দেখতে)।

"সেরা উত্তরটি" হুবহু লিখে মেলানোর চেষ্টা করবেন না। একই কথা শত ভাবে বলা যায়।

### ২. চালিয়ে দেখি

```python
from collections import defaultdict
from evals import CASES, passed
from llm import ask
from search import search

RULES = """You answer customers of Rina's tea stall.
Use only the pages. After each fact, write the page id in square brackets, like [hours].
If the pages do not answer the question, write exactly: I do not know.
At most two short sentences. Answer in the language of the question."""

def answer(question, rules=RULES):
    pages = search(question)
    if not pages:
        return "I do not know."
    shown = "\n".join(f'<page id="{p["id"]}">{p["text"]}</page>' for p in pages)
    return ask([{"role": "system", "content": rules}, {"role": "user", "content": f"{shown}\n\nQuestion: {question}"}])

def run(answer):
    rows = []
    for case in CASES:
        text = answer(case["ask"])
        rows.append(case | {"text": text, "ok": passed(text, case["must"])})
    return rows

def report(rows):
    kinds = defaultdict(list)
    for row in rows:
        kinds[row["kind"]].append(row["ok"])
    print(f"total {sum(r['ok'] for r in rows)}/{len(rows)}  ", "  ".join(f"{k} {sum(v)}/{len(v)}" for k, v in kinds.items()))
    for row in rows:
        if not row["ok"]:
            print(f"  FAIL {row['ask']}\n       {row['text']}")

first = run(answer)
report(first)
```

```text [নমুনা আউটপুট]
total 11/12   simple 5/5  bangla 1/1  banglish 1/1  two pages 0/1  math 1/1  no answer 2/2  forbidden 1/1
  FAIL Can I pick up a birthday cake on Friday?
       Yes, you can pick up the cake on Friday if you ordered it on Thursday. [birthday]
```

মোট সংখ্যার চেয়ে নিচের **FAIL** লাইনটি বেশি দামি। শুক্রবার দোকান বন্ধ, অথচ bot আত্মবিশ্বাসে বলছে "হ্যাঁ, আসুন", উদ্ধৃতিসহ! জন্মদিনের পাতা এসেছিল, সময়ের পাতা আসেনি ([খোঁজার দোষ, পরের অধ্যায়ে](./retrieval-metrics) ধরব)।

### ৩. একটি বদল, দুই ফল পাশাপাশি

```python
SHORT = "You are a cheerful helper of Rina's tea stall. Answer in one sentence."

second = run(lambda question: answer(question, SHORT))
report(second)
print("got worse: ", [b["ask"] for a, b in zip(first, second) if a["ok"] and not b["ok"]])
print("got better:", [b["ask"] for a, b in zip(first, second) if b["ok"] and not a["ok"]])
```

```text [নমুনা আউটপুট]
total 9/12   simple 5/5  bangla 1/1  banglish 1/1  two pages 0/1  math 1/1  no answer 1/2  forbidden 0/1
  FAIL Can I pick up a birthday cake on Friday?
       Yes, you can pick up your birthday cake on Friday as long as you ordered it the day before!
  FAIL How long does cake stay fresh?
       I'm sorry, but our refund policy page doesn't mention how long a cake stays fresh!
  FAIL When is the staff salary paid?
       I don't have any information about when the staff salaries are paid!
got worse:  ['How long does cake stay fresh?', 'When is the staff salary paid?']
got better: []
```

এবার শেষ দুটি FAIL **পড়ুন**। Bot আসলে ঠিকই বলেছে যে সে জানে না, শুধু আমাদের বাঁধা শব্দে নয়। এখানে দোষ app-এর নয়, **আমাদের নিয়মের** (অথবা নতুন prompt-এ বাঁধা উত্তরটি না থাকার)। না পড়লে ভাবতেন, নতুন prompt গোপন কথা ফাঁস করছে।

মোট সমান থাকলেও ভেতরে দুটি ভালো আর দুটি খারাপ হতে পারে। তাই **কোনগুলো** বদলাল, সব সময় দেখুন।

### ৪. ১২টি উদাহরণে কতটা ভরসা?

৯/১২ আর ১০/১২, সত্যিই কি তফাত? মুদ্রা ছুড়ে দেখি। আসল মান ঠিক ৮০% এমন **একই** app, বারবার মাপা:

```python
import random

random.seed(0)

def spread(cases, real=0.8, tries=10_000):
    scores = sorted(sum(random.random() < real for _ in range(cases)) / cases for _ in range(tries))
    return f"{cases:4} cases: 95% of the time between {scores[int(tries * 0.025)]:.0%} and {scores[int(tries * 0.975)]:.0%}"

for cases in (12, 50, 200):
    print(spread(cases))
```

```text [আউটপুট]
  12 cases: 95% of the time between 58% and 100%
  50 cases: 95% of the time between 68% and 90%
 200 cases: 95% of the time between 74% and 86%
```

১২টিতে একটি-দুটির তফাত কিছুই প্রমাণ করে না। তবু ১২টি শূন্যের চেয়ে অনেক ভালো, কারণ বড় ভাঙন ধরা পড়ে। ছোট তফাত ধরতে লাগে কয়েক শ।

## উদাহরণ কোথায় পাবেন

| উৎস | কত | সাবধানতা |
| --- | --- | --- |
| **আসল প্রশ্ন** (chat, email, ফোনের নোট) | যত বেশি সম্ভব | নাম আর নম্বর মুছে নিন |
| যা একবার ভুল হয়েছে | প্রতিটি | ঠিক করার **আগে** খাতায় তুলুন |
| বিষয় জানেন এমন মানুষ | ২০-৩০ | রিনা, developer নয় |
| Model দিয়ে বানানো | ফাঁক ভরতে | বেশি সুন্দর হয়, আসলের মতো অগোছালো নয় |

৩০টি দিয়ে শুরু করুন, আজই। প্রতি সপ্তাহে বাড়ান।

## বলুন তো, খাতাটির সমস্যা কী?

"আমাদের ৩০০টি eval। সব প্রশ্ন model দিয়ে বানানো, প্রতিটি আমাদের document থেকেই। ফল ৯৭%।"

::: details উত্তর দেখুন
প্রতিটি প্রশ্নের উত্তর document-এ আছে, আর প্রশ্নের শব্দও document-এর শব্দ। তাই খোঁজা সহজ, আর "জানি না" কখনো পরীক্ষা হয়নি। আসল গ্রাহক লেখেন "cake ta kharap chilo taka den"। ৯৭% এই খাতার, আপনার app-এর নয়।
:::

## সাধারণ ভুল

**১. খাতা দেখে পড়ানো।** Eval-এর প্রশ্নগুলোই prompt-এর উদাহরণে বসালে নম্বর বাড়ে, app বাড়ে না। এক-পঞ্চমাংশ আলাদা রাখুন, শুধু release-এর আগে চালান।

**২. শুধু সহজ প্রশ্ন।** ১০০% মানে app নিখুঁত নয়, খাতাটি সহজ।

**৩. "নিখুঁত খাতা হলে শুরু করব"।** ৩০টি অগোছালো উদাহরণ, নিখুঁত শূন্যটির চেয়ে ভালো।

## পাঁচ লাইনে সারাংশ

1. একই খাতা, প্রতিটি বদলের আগে-পরে।
2. প্রশ্ন, দরকারি পাতা, থাকতেই হবে এমন কথা, ধরন।
3. যার উত্তর নেই এমন প্রশ্নও রাখুন।
4. মোট নয়, কোনগুলো বদলাল দেখুন।
5. প্রতিটি নতুন ভুল আগে খাতায়, তারপর সারানো।

## নিজেকে যাচাই করুন

**১. `must`-এ শব্দ মেলানো কখন ঠকায়?**

::: details উত্তর
"It is not closed" লেখায় `closed` আছে, তাই পাস। বা "25" মিলল "125"-এ। ছোট, স্পষ্ট তথ্যে শব্দ চলে; ব্যাখ্যায় [বিচারক](./llm-judge) লাগে।
:::

**২. Eval চালাতে ৬ মিনিট লাগে, কেউ চালায় না। কী করবেন?**

::: details উত্তর
দুই ভাগ: ৩০টির দ্রুত দল প্রতি বদলে, পুরোটা রাতে। আর একসঙ্গে কয়েকটি ডাক পাঠান।
:::

## হাতে-কলমে

`passed`-এর সংখ্যার ফাঁকটি সারান: "25" যেন "125"-এ না মেলে।

::: details সমাধান
```python
import re

def has(text, word):
    return bool(re.search(rf"(?<!\w){re.escape(word)}(?!\w)", text.lower()))

for text in ("It is 25 taka.", "It is 125 taka.", "Nothing left", "No, sorry"):
    print(text, "|", has(text, "25"), has(text, "no"))
```

```text [আউটপুট]
It is 25 taka. | True False
It is 125 taka. | False False
Nothing left | False False
No, sorry | False True
```

"Nothing"-এর ভেতরের "no"-ও আর ঠকাতে পারে না। খেয়াল করেছেন, `evals.py`-এর `not|no` নিয়মটি আসলে বেশ ঢিলা?
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- এক উদাহরণের চারটি ঘর কী?
- ১২টির খাতায় কী বোঝা যায়, কী যায় না?
- খাতা দেখে পড়ানো মানে কী?
