# ২০. Hybrid search: অর্থ ও শব্দ একসাথে

> **এই অধ্যায় শেষে পারবেন:** শব্দ ধরে খোঁজা আর অর্থ ধরে খোঁজা মিলিয়ে এমন search বানাতে, যেটি ঘুরিয়ে বলা প্রশ্ন বোঝে, আবার না থাকা code-কে "নেই" বলতেও পারে।
>
> **আগে জানা দরকার:** [Vector search](./vector-search)

## গল্প দিয়ে শুরু

রিনা এবার ৪০ রকম উপহারের বাক্স রেখেছেন। গ্রাহক লিখলেন, "BX-199 কত?" এমন কোনো বাক্সই নেই। মিতুর vector search তবু সবচেয়ে **কাছের** বাক্সটি আনল, আর bot আত্মবিশ্বাস নিয়ে অন্য বাক্সের দাম বলে দিল।

পুরোনো শব্দ-খোঁজা, যেটি মিতু "সেকেলে" বলে ফেলে দিয়েছিলেন, এক সেকেন্ডে বলত: "BX-199 নেই।" কিন্তু সে আবার "টাকা ফেরত" আর "refund" এক জিনিস, তা জানে না।

## সহজ করে ভাবুন: দুজন দোকানদার

একজনকে বললেই হয় "গলা ব্যথার জন্য কিছু", তিনি আদা চা দেন। আরেকজন শুধু নাম চেনেন, কিন্তু হাজার code মুখস্থ। দুজনকেই জিজ্ঞেস করুন, আর যেটি **দুজনের** তালিকাতেই ওপরে, সেটি আগে নিন।

## কোডে দেখি

### ১. শব্দ ধরে খোঁজা: BM25

তিনটি বুদ্ধি: মেলা শব্দ বেশি হলে ভালো; **বিরল** শব্দের দাম বেশি (`BX-117` মিললে বড় কথা, `is` মিললে কিছু নয়); লম্বা লেখা অকারণে জিতবে না।

```python
import math, re
from collections import Counter
from docs import DOCS

PAGES = [d for d in DOCS if d["who"] == "public"]
PAGES += [{"id": f"BX-{n}", "title": "Gift box", "text": f"Gift box BX-{n} costs {150 + n % 7 * 20} taka, shelf {n % 12 + 1}."} for n in range(101, 141)]

def words(text):
    return re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*|[\u0980-\u09ff]+", text.lower())

class BM25:
    def __init__(self, docs, k=1.5, b=0.75):
        self.ids = [d["id"] for d in docs]
        self.counts = [Counter(words(f"{d['title']} {d['text']}")) for d in docs]
        self.sizes = [sum(c.values()) for c in self.counts]
        self.average, self.k, self.b = sum(self.sizes) / len(docs), k, b
        self.found_in = Counter(w for c in self.counts for w in c)

    def rare(self, word):
        n = self.found_in[word]
        return math.log(1 + (len(self.ids) - n + 0.5) / (n + 0.5))

    def search(self, question, count=3):
        scores = []
        for id, c, size in zip(self.ids, self.counts, self.sizes):
            score = sum(self.rare(w) * c[w] * (self.k + 1) / (c[w] + self.k * (1 - self.b + self.b * size / self.average)) for w in words(question))
            if score > 0:
                scores.append((round(score, 2), id))
        return [id for _, id in sorted(scores, reverse=True)[:count]]

bm25 = BM25(PAGES)
print("worth of 'bx-117':", round(bm25.rare("bx-117"), 2), " worth of 'taka':", round(bm25.rare("taka"), 2))
print(bm25.search("BX-117 available?"), bm25.search("I want my money back"), bm25.search("diabetic drink"))
```

```text [আউটপুট]
worth of 'bx-117': 3.49  worth of 'taka': 0.12
['BX-117'] ['refund'] []
```

`words`-এ `[\u0980-\u09ff]` বাংলা অক্ষরের ঘর। এটি না রাখলে বাংলা প্রশ্ন থেকে একটি শব্দও আসে না, আবারও কোনো error ছাড়াই।

### ২. দুজনের তালিকা মেলানো: RRF

দুই রকম নম্বর যোগ করা যায় না, একটি ০ থেকে ১, অন্যটি ০ থেকে ২০। তাই নম্বর নয়, **স্থান** দেখি। নাম **Reciprocal Rank Fusion**:

```python
def fuse(*rankings, k=60):
    score = Counter()
    for ranking in rankings:
        for place, id in enumerate(ranking, 1):
            score[id] += 1 / (k + place)
    return [id for id, _ in score.most_common()]

print(fuse(["a", "b", "c"], ["c", "d", "a"]))
```

```text [আউটপুট]
['a', 'c', 'b', 'd']
```

`a` আর `c` দুজনের তালিকাতেই আছে, তাই ওপরে। `k=60` প্রচলিত মান, প্রথম স্থানের দাপট একটু কমায়।

### ৩. তিনটি পাশাপাশি

```python
import numpy as np
from llm import embed

table = np.array(embed([f"{d['title']}. {d['text']}" for d in PAGES]))

def by_meaning(question, count=3):
    scores = table @ np.array(embed([question], query=True)[0])
    return [PAGES[i]["id"] for i in np.argsort(-scores)[:count]]

def hybrid(question, count=3):
    return fuse(bm25.search(question, 5), by_meaning(question, 5))[:count]

TESTS = [("BX-117 available?", "BX-117"), ("How much is BX-132?", "BX-132"), ("which shelf has BX-104", "BX-104"), ("I want my money back", "refund"), ("I am diabetic, what can I drink?", "sugar"),
         ("Can I pay half now for a cake with a name?", "birthday"), ("Ramadan timing", "hours"), ("peanut problem", "allergy"), ("কেক ফেরত দেওয়া যাবে?", "refund")]

for name, search in (("words", bm25.search), ("meaning", by_meaning), ("hybrid", hybrid)):
    first = sum(search(q)[:1] == [want] for q, want in TESTS)
    top3 = sum(want in search(q) for q, want in TESTS)
    missed = [q for q, want in TESTS if want not in search(q)]
    print(f"{name:8} first {first}/{len(TESTS)}  in top 3 {top3}/{len(TESTS)}  missed: {missed}")
```

```text [নমুনা আউটপুট]
words    first 6/9  in top 3 6/9  missed: ['I am diabetic, what can I drink?', 'peanut problem', 'কেক ফেরত দেওয়া যাবে?']
meaning  first 9/9  in top 3 9/9  missed: []
hybrid   first 8/9  in top 3 9/9  missed: []
```

সৎ হওয়া যাক: এই ছোট পরীক্ষায় **অর্থ-খোঁজা একাই সব পেয়েছে**, code-সহ। Hybrid বরং একটিতে প্রথম স্থান হারিয়েছে, কারণ শব্দ-খোঁজার ভুল পরামর্শও সে শোনে। নতুন embedding model-গুলো আগের চেয়ে অনেক ভালো। তাহলে শব্দ-খোঁজা কেন রাখব?

### ৪. যা নেই, তা "নেই" বলা

```python
def exact_code(question):
    codes = re.findall(r"\b[a-z]{2}-\d{3}\b", question.lower())
    return {code: bm25.found_in[code] > 0 for code in codes}

question = "How much is BX-199?"
scores = table @ np.array(embed([question], query=True)[0])
best = int(scores.argmax())
print("meaning says:", PAGES[best]["id"], round(float(scores[best]), 2))
print("words say:   ", exact_code(question))
print("and for a real one:", exact_code("bx-117 ache?"))
```

```text [নমুনা আউটপুট]
meaning says: BX-119 0.58
words say:    {'bx-199': False}
and for a real one: {'bx-117': True}
```

অর্থ-খোঁজার নম্বরটি বেশ উঁচু, [অধ্যায় ১৬](./vector-search)-এর সীমা সেটিকে আটকাত না। হুবহু মেলা দরকার এমন জায়গায় (code, নম্বর, নাম) শেষ কথা শব্দের। বাকি কারণগুলো: লম্বা টুকরোর ভেতরে একটিমাত্র code চাপা পড়া, দুর্বল বা পুরোনো embedding model, আর model যে শব্দ কখনো শেখেনি।

## PostgreSQL-এ

আলাদা server ছাড়াই: `tsvector` দিয়ে শব্দ, `pgvector` দিয়ে অর্থ, দুটি query, তারপর `fuse`। একটি কথা মনে রাখুন: PostgreSQL-এর নিজের full-text নম্বর BM25 নয়, আর বাংলার শব্দমূল সে চেনে না। বাংলায় `pg_trgm` (অক্ষরের টুকরো মেলানো) প্রায়ই বেশি কাজে দেয়, বানান ভুলেও।

## বলুন তো, "কেকগুলো" কি "কেক"-কে পাবে?

BM25-এ প্রশ্ন "কেকগুলোর দাম", document-এ "কেক"।

```python
print(words("কেকগুলোর দাম"), "কেক" in words("কেকগুলোর দাম"))
```

::: details উত্তর দেখুন
```text [আউটপুট]
['কেকগুলোর', 'দাম'] False
```
না। শব্দ-খোঁজা হুবহু মেলায়, আর বাংলায় একই শব্দের গায়ে নানা বিভক্তি লাগে। উপায়: পরিচিত শেষাংশ (গুলো, র, টা, তে) ছেঁটে নেওয়া, অক্ষরের টুকরো মেলানো, আর অর্থ-খোঁজাকে পাশে রাখা।
:::

## সাধারণ ভুল

**১. নম্বর সরাসরি যোগ।** যার নম্বর বড়, সে-ই সব ঠিক করে। স্থান দিয়ে মেলান, বা আগে একই মাপে আনুন।

**২. দুই তালিকার শুধু প্রথম ৩টি মেলানো।** প্রতিটি থেকে ২০-৫০টি নিন, তারপর মিলিয়ে ওপরের কয়টি।

**৩. না মেপে hybrid।** ওপরেই দেখলেন, লাভ সব সময় হয় না। নিজের প্রশ্নে তিনটিই চালান।

## পাঁচ লাইনে সারাংশ

1. অর্থ-খোঁজা "নেই" বলতে পারে না, শব্দ-খোঁজা ঘুরিয়ে বলা বোঝে না।
2. BM25: বিরল শব্দের দাম বেশি।
3. RRF নম্বর নয়, স্থান মেলায়।
4. বাংলায় শব্দ ভাগ আর বিভক্তি খেয়াল করুন।
5. ভুলগুলো কোথায়, সেটি দেখে সিদ্ধান্ত।

## নিজেকে যাচাই করুন

**১. BM25-এ `the` শব্দটি বাদ দিতে হয় না কেন?**

::: details উত্তর
প্রায় সব পাতায় থাকে, তাই `rare` নম্বর প্রায় শূন্য। নিজে নিজেই গুরুত্ব হারায়।
:::

**২. ব্যবহারকারী উদ্ধৃতি চিহ্নে `"BX-117"` লিখলেন। কী করবেন?**

::: details উত্তর
হুবহু চান, তাই শুধু শব্দ-খোঁজা, অর্থেরটি বাদ।
:::

## হাতে-কলমে

`fuse`-এ প্রতিটি তালিকার ওজন যোগ করুন, আর প্রশ্নে code থাকলে (`AB-123` গড়ন) শব্দ-খোঁজার ওজন বাড়ান।

::: details সমাধান
```python
def weighted(rankings, weights, k=60):
    score = Counter()
    for ranking, weight in zip(rankings, weights):
        for place, id in enumerate(ranking, 1):
            score[id] += weight / (k + place)
    return [id for id, _ in score.most_common()]

def weights_for(question):
    return (3, 1) if re.search(r"\b[A-Z]{2}-\d{3}\b", question.upper()) else (1, 1)

by_word, by_sense = ["prices"], ["refund", "sugar", "prices"]
for question in ("sn-007?", "cheap snack?"):
    print(question, weights_for(question), weighted([by_word, by_sense], weights_for(question)))
```

```text [আউটপুট]
sn-007? (3, 1) ['prices', 'refund', 'sugar']
cheap snack? (1, 1) ['prices', 'refund', 'sugar']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- BM25-এর তিনটি বুদ্ধি?
- RRF কেন নম্বর দেখে না?
- বাংলায় শব্দ-খোঁজার দুটি সমস্যা?
