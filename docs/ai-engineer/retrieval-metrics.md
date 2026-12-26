# ২৮. খোঁজা মাপা

> **এই অধ্যায় শেষে পারবেন:** model-কে না ডেকেই বলতে, আপনার খোঁজা ঠিক পাতাটি আনছে কি না, আর কোন বদলে সেটি ভালো হলো।
>
> **আগে জানা দরকার:** [Eval set](./eval-sets), [Vector search](./vector-search)

## গল্প দিয়ে শুরু

উত্তর ভুল আসছে দেখে করিম দুই দিন ধরে prompt বদলালেন। কিছুতেই কিছু হয় না। শেষে মিতু জিজ্ঞেস করলেন, "Model-এর কাছে ঠিক পাতাটি আদৌ যাচ্ছে তো?" যাচ্ছিল না। রাঁধুনিকে বকা হচ্ছিল, অথচ বাজার থেকে মাছই আসেনি।

খোঁজা **আলাদা করে** মাপুন। দ্রুত, সস্তা, আর প্রতিবার একই ফল।

## সহজ করে ভাবুন: জাল ফেলা

পুকুরে আপনার চাই ৪টি রুই। জাল ফেলে উঠল ১০টি মাছ, তার ৩টি রুই।

- **Recall**: দরকারির কত অংশ উঠল? ৩/৪।
- **Precision**: যা উঠল তার কত অংশ দরকারি? ৩/১০।
- **MRR**: প্রথম রুইটি কত ওপরে? প্রথমেই হলে ১, দ্বিতীয় হলে ½, তৃতীয় হলে ⅓।

RAG-এ সবচেয়ে জরুরি **recall**। বাড়তি পাতা model সামলাতে পারে, না-আসা পাতা পারে না।

## কোডে দেখি

### ১. তিনটি মাপ, ছয় লাইনে

```python
def recall(found, needed, k):
    return len(set(found[:k]) & set(needed)) / len(needed)

def precision(found, needed, k):
    return len(set(found[:k]) & set(needed)) / k

def reciprocal(found, needed):
    return next((1 / place for place, id in enumerate(found, 1) if id in needed), 0.0)

found, needed = ["birthday", "refund", "hours", "points"], ["hours", "refund"]
for k in (1, 2, 3):
    print(f"k={k} recall {recall(found, needed, k):.2f} precision {precision(found, needed, k):.2f}")
print("reciprocal rank", reciprocal(found, needed))
```

```text [আউটপুট]
k=1 recall 0.00 precision 0.00
k=2 recall 0.50 precision 0.50
k=3 recall 1.00 precision 0.67
reciprocal rank 0.5
```

k বাড়ালে recall বাড়ে (বা একই থাকে), precision সাধারণত কমে। সব সময় k বলে দিন: শুধু "recall ৯০%" অর্ধেক কথা।

### ২. আমাদের খোঁজা কেমন

আগের অধ্যায়ের খাতা, এবার শুধু `pages` ঘরটি। একটিও chat model ডাক নেই:

```python
from evals import CASES
from search import search

def measure(find, k=3):
    rows = [(case["ask"], case["pages"], find(case["ask"])) for case in CASES if case["pages"]]
    average = lambda f: sum(f(found, needed) for _, needed, found in rows) / len(rows)
    misses = [(ask, needed, found[:k]) for ask, needed, found in rows if recall(found, needed, k) < 1]
    return average(lambda f, n: recall(f, n, k)), average(reciprocal), misses

plain = lambda question: [p["id"] for p in search(question, count=10, least=-1)]
for k in (1, 3, 5):
    r, mrr, misses = measure(plain, k)
    print(f"recall@{k} {r:.2f}  MRR {mrr:.2f}  misses {len(misses)}")
for miss in measure(plain, 3)[2]:
    print("  ", miss)
```

```text [আউটপুট]
recall@1 0.83  MRR 0.94  misses 2
recall@3 0.94  MRR 0.94  misses 1
recall@5 0.94  MRR 0.94  misses 1
   ('Can I pick up a birthday cake on Friday?', ['hours', 'birthday'], ['birthday', 'refund', 'delivery'])
```

ফসকেছে একটিই: "শুক্রবার জন্মদিনের কেক নিতে পারব?" জন্মদিনের পাতা এসেছে, দোকান বন্ধের পাতা আসেনি, k ৫ করেও না। দুই বিষয় এক প্রশ্নে, [অধ্যায় ২৪](./query-rewriting)-এর রোগ। আপনার খাতাতেও ফসকানোগুলো একটি একটি করে দেখুন। কারণ সাধারণত তিনটির একটি: ভাষা (Banglish), দুই বিষয় একসঙ্গে, বা document-এ অন্য শব্দ।

### ৩. একটি বদল মাপা

শিরোনাম embed করা সত্যিই কাজে দেয়? [অধ্যায় ১৬](./vector-search)-এ বলেছিলাম দেয়। এবার আন্দাজ নয়:

```python
import numpy as np
from docs import DOCS
from llm import embed

public = [d for d in DOCS if d["who"] == "public"]

def finder(texts):
    table = np.array(embed(texts))
    return lambda question: [public[i]["id"] for i in np.argsort(-(table @ np.array(embed([question], query=True)[0])))]

ways = {"text only": [d["text"] for d in public],
        "title + text": [f"{d['title']}. {d['text']}" for d in public],
        "first sentence": [d["text"].split(". ")[0] for d in public]}
for name, texts in ways.items():
    r, mrr, misses = measure(finder(texts), 3)
    print(f"{name:15} recall@3 {r:.2f}  MRR {mrr:.2f}")
```

```text [আউটপুট]
text only       recall@3 0.94  MRR 0.94
title + text    recall@3 0.94  MRR 0.94
first sentence  recall@3 0.83  MRR 0.86
```

অবাক করা ফল: এই খাতায় শিরোনাম জুড়ে **কোনো লাভ হয়নি**। আমাদের পাতাগুলো ছোট, প্রতিটি নিজেই নিজের বিষয় বলে দেয়। লম্বা document-এর মাঝখানের টুকরোয় ফল আলাদা হতে পারে, সেটিও মেপেই জানবেন। আর শুধু প্রথম বাক্যটি রাখলে স্পষ্ট ক্ষতি। ৯টি প্রশ্নে ছোট তফাতকে অবশ্য গুরুত্ব দেবেন না (মনে আছে, [মুদ্রা ছোড়া](./eval-sets)?), কিন্তু পদ্ধতিটি এটিই: **একই প্রশ্ন, একটি বদল, এক সারি সংখ্যা**। Chunk-এর মাপ, hybrid-এর ওজন, নতুন embedding model, সব এভাবে।

### ৪. Reranker থাকলে দুই জায়গায় মাপুন

| কোথায় | কী মাপবেন | কম হলে |
| --- | --- | --- |
| প্রথম খোঁজা | recall@50 | Chunking, hybrid, প্রশ্ন গোছানো |
| Rerank-এর পরে | recall@5, MRR | Reranker বদলান |

প্রথম ৫০-এ যা নেই, reranker তা আনতে পারে না।

## বলুন তো, কোন system নেবেন?

| | recall@5 | precision@5 | সময় |
| --- | --- | --- | --- |
| A | ০.৯৫ | ০.২২ | ৪০ ms |
| B | ০.৮১ | ০.৪০ | ২৫ ms |

::: details উত্তর দেখুন
RAG-এর জন্য A। B-তে প্রতি পাঁচ প্রশ্নের একটিতে দরকারি পাতা **আসেই না**, সেখানে model অসহায়। A-র ভিড় reranker দিয়ে কমানো যায়। মানুষকে সরাসরি তালিকা দেখালে অবশ্য B-ও ভাবা যেত।
:::

## সাধারণ ভুল

**১. শুধু শেষ উত্তর মাপা।** খোঁজা না লেখা, কোনটি ভাঙা, জানবেন না।

**২. দরকারি পাতা একটিই ধরা।** দুটি পাতাতেই উত্তর থাকলে দুটিই লিখুন, নাহলে ঠিক ফলকেও ভুল ধরবেন।

**৩. Chunk বদলে id বদলানো।** খাতায় chunk-এর নম্বর রাখলে প্রতিবার ভাঙে। রাখুন document-এর নাম, বা উত্তর আছে এমন **বাক্যটি**।

## পাঁচ লাইনে সারাংশ

1. খোঁজা আলাদা মাপুন, model ছাড়াই।
2. Recall: দরকারির কতটা এলো।
3. MRR: প্রথম ঠিকটি কত ওপরে।
4. k ছাড়া সংখ্যা অসম্পূর্ণ।
5. এক বদল, একই খাতা, এক সারি সংখ্যা।

## নিজেকে যাচাই করুন

**১. Recall@3 ১.০, তবু উত্তর ভুল। সমস্যা কোথায়?**

::: details উত্তর
পাতা আসছে, তাই লেখার ধাপে: prompt, পাতার গড়ন, বা model।
:::

**২. "No answer" প্রশ্নগুলো এই মাপে নেই কেন?**

::: details উত্তর
দরকারি পাতাই নেই, তাই recall-এর নিচের সংখ্যা শূন্য। এগুলোর জন্য আলাদা মাপ: কতবার সীমা (threshold) পেরিয়ে অকাজের পাতা এলো।
:::

## হাতে-কলমে

**nDCG** লিখুন: পাতার কাজে লাগার মাত্রা ০, ১ বা ২ হতে পারে, আর নিচের দিকেরগুলো কম নম্বর পায়।

::: details সমাধান
```python
from math import log2

def ndcg(found, value, k):
    gain = lambda values: sum(v / log2(place + 1) for place, v in enumerate(values, 1))
    best = gain(sorted(value.values(), reverse=True)[:k])
    return gain([value.get(id, 0) for id in found[:k]]) / best

value = {"refund": 2, "hours": 1}
for found in (["refund", "hours", "points"], ["hours", "refund", "points"], ["points", "birthday", "refund"]):
    print(f"{ndcg(found, value, 3):.2f} {found}")
```

```text [আউটপুট]
1.00 ['refund', 'hours', 'points']
0.86 ['hours', 'refund', 'points']
0.38 ['points', 'birthday', 'refund']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রুই মাছের উদাহরণে recall আর precision?
- RAG-এ recall বেশি জরুরি কেন?
- Reranker থাকলে কোথায় কোথায় মাপবেন?
