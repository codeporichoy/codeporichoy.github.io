# ২১. Rerank ও filter

> **এই অধ্যায় শেষে পারবেন:** দ্রুত আনা ৫০টি ফল থেকে সত্যিকারের সেরা কয়টি বাছতে, আর ভুল মানুষের পাতা ফলে ঢোকার আগেই আটকাতে।
>
> **আগে জানা দরকার:** [Hybrid search](./hybrid-search)

## গল্প দিয়ে শুরু

প্রশ্ন: "শুক্রবার কি কেক ফেরত দিতে পারব?" ফলের প্রথমে এলো ফেরতের পাতা, পঞ্চমে "শুক্রবার বন্ধ"। Model পেল শুধু প্রথম তিনটি। উত্তর: "হ্যাঁ, আসুন!" গ্রাহক এলেন, দোকান বন্ধ।

ঠিক পাতাটি **ছিল**, শুধু একটু নিচে।

## সহজ করে ভাবুন: CV বাছাই

হাজার CV একজন মন দিয়ে পড়েন না। আগে এক মিনিটে ৫০টি আলাদা করা হয়, তারপর সেই ৫০টি একজন ধীরে পড়ে ৫ জনকে ডাকেন।

| | প্রথম ধাপ: খোঁজা | দ্বিতীয় ধাপ: rerank |
| --- | --- | --- |
| কী দেখে | প্রশ্ন আর পাতা **আলাদা আলাদা** সংখ্যায় | প্রশ্ন আর পাতা **একসাথে** পড়ে |
| গতি | কোটি থেকে মুহূর্তে | ৫০টিতে একটু সময় |
| লক্ষ্য | কিছু যেন বাদ না যায় | ঠিকটি ওপরে |

## কোডে দেখি

### ১. LLM দিয়ে rerank

আসল কাজে এর জন্য ছোট, আলাদা model আছে (**cross-encoder**, যেমন BGE reranker, বা Cohere-র মতো API)। ধারণাটি দেখতে আমাদের chat model-ই যথেষ্ট:

```python
from pydantic import BaseModel, Field
from docs import DOCS
from llm import MODEL, client

TEXT = {d["id"]: f"{d['title']}: {d['text']}" for d in DOCS}

class Useful(BaseModel):
    ids: list[str] = Field(description="ids of the pages needed for the answer, most useful first")

def rerank(question, ids, keep=3):
    pages = "\n".join(f"[{id}] {TEXT[id]}" for id in ids)
    reply = client.chat.completions.parse(
        model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Useful,
        messages=[{"role": "user", "content": f"Which pages are needed to answer the question correctly? Leave out pages that do not help.\n\nQuestion: {question}\n\n{pages}"}])
    chosen = [id for id in reply.choices[0].message.parsed.ids if id in ids]
    return list(dict.fromkeys(chosen))[:keep]

found = ["refund", "birthday", "allergy", "delivery", "hours", "points"]
for question in ("Can I bring my cake back on Friday?", "Does the chocolate cake have nuts?", "Who won the match?"):
    print(question, "->", rerank(question, found))
```

```text [নমুনা আউটপুট]
Can I bring my cake back on Friday? -> ['refund', 'hours']
Does the chocolate cake have nuts? -> ['allergy']
Who won the match? -> ['refund', 'birthday', 'allergy']
```

দুটি ছোট সাবধানতা দেখুন: model-এর দেওয়া id সত্যিই তালিকায় আছে কি না, আর একই id দুবার এলে একবার। প্রথম দুটি দারুণ: শুক্রবারের প্রশ্নে `hours`-ও উঠে এসেছে।

তৃতীয়টি দেখুন। ম্যাচের প্রশ্নেও সে বাধ্য ছেলের মতো তিনটি পাতা ধরিয়ে দিল! "কিছু না মিললে খালি দাও" লিখে দেখেছি, তাতে এই ছোট model উল্টো দরকারি পাতাও ফেলে দেয়। তাই অপ্রাসঙ্গিক প্রশ্ন ধরার কাজ তার নয়: [প্রথম খোঁজার সীমা](./vector-search)-তেই আটকান। আসল reranker model প্রতি পাতায় একটি নম্বর দেয়, সেখানেও সীমা বসানো যায়।

### ২. Filter: খোঁজার আগে

প্রশ্নের কিছু অংশ অর্থ নয়, **শর্ত**: "গত মাসের", "শুধু কেক", "মিরপুর শাখা"। এগুলো vector দিয়ে নয়, ছাঁকনি দিয়ে।

```python
from datetime import date

NOTES = [
    {"id": 1, "branch": "mirpur", "day": date(2026, 12, 20), "who": {"rina", "mitu"}, "text": "oven repaired"},
    {"id": 2, "branch": "mirpur", "day": date(2026, 11, 2), "who": {"rina"}, "text": "oven broken"},
    {"id": 3, "branch": "uttara", "day": date(2026, 12, 21), "who": {"rina", "karim"}, "text": "oven bought"},
]

def allowed(notes, user, branch=None, since=None):
    return [n for n in notes if user in n["who"] and (branch is None or n["branch"] == branch) and (since is None or n["day"] >= since)]

print([n["id"] for n in allowed(NOTES, "rina", since=date(2026, 12, 1))])
print([n["id"] for n in allowed(NOTES, "mitu")])
print([n["id"] for n in allowed(NOTES, "mitu", branch="uttara")])
```

```text [আউটপুট]
[1, 3]
[1]
[]
```

`user` আসে login থেকে, **প্রশ্ন বা model থেকে কখনো নয়**। `branch` আর `since` model প্রশ্ন পড়ে বের করতে পারে ([structured output](./structured-output) দিয়ে), কারণ সেগুলো ভুল হলে ফল খারাপ হয়, গোপন কিছু ফাঁস হয় না।

### ৩. পরে ছাঁকলে কী হয়

```python
ranked = [(0.9, 3), (0.8, 2), (0.7, 1)]          # best first, before looking at permission
mine = {n["id"] for n in allowed(NOTES, "mitu")}
print("top 2, then filter:", [id for _, id in ranked[:2] if id in mine])
print("filter, then top 2:", [id for _, id in [r for r in ranked if r[1] in mine][:2]])
```

```text [আউটপুট]
top 2, then filter: []
filter, then top 2: [1]
```

প্রথমটিতে মিতু খালি হাতে ফিরলেন, অথচ তাঁর পাতা ছিল।

### ৪. একই কথা তিনবার

প্রথম তিনটি ফল যদি একই নিয়মের তিন কপি হয়, জায়গা নষ্ট। নেওয়ার সময় দেখুন, এটি আগেরগুলোর খুব কাছে কি না (**MMR**-এর সরল রূপ):

```python
import numpy as np

def varied(ids, vectors, scores, count, too_close=0.95):
    kept = []
    for i in np.argsort(-np.array(scores)):
        if all(vectors[i] @ vectors[j] < too_close for j in kept):
            kept.append(i)
        if len(kept) == count:
            break
    return [ids[i] for i in kept]

vectors = np.array([[1, 0], [0.999, 0.045], [0.6, 0.8]])
print(varied(["rule", "rule copy", "hours"], vectors, [0.9, 0.89, 0.6], 2))
```

```text [আউটপুট]
['rule', 'hours']
```

## বলুন তো, reranker কি এটি সারাবে?

ঠিক পাতাটি প্রথম ধাপের ৫০টির মধ্যেই নেই।

::: details উত্তর দেখুন
না। Reranker শুধু যা পেয়েছে তা সাজায়। আগে দেখুন প্রথম ধাপের **recall@50** কত ([অধ্যায় ২৮](./retrieval-metrics))। সেটি কম হলে chunking, hybrid বা প্রশ্ন গোছানোতে হাত দিন।
:::

## সাধারণ ভুল

**১. ৫০০টি rerank।** দেরি বাড়ে, লাভ প্রায় নেই। ২০ থেকে ১০০ যথেষ্ট।

**২. না মেপে যোগ করা।** Reranker এক ধাপ দেরি যোগ করে। আপনার প্রশ্নে লাভ আছে কি না দেখুন।

**৩. "Model-কে বলে দেব গোপন পাতা না দেখাতে।"** গোপন পাতা model-এর কাছেই যাবে না।

## পাঁচ লাইনে সারাংশ

1. আগে দ্রুত অনেক, তারপর ধীরে সেরা কয়টি।
2. Reranker প্রশ্ন আর পাতা একসাথে পড়ে।
3. অনুমতি আর শর্ত খোঁজার আগে।
4. User-এর পরিচয় login থেকে।
5. প্রথম ধাপে না থাকলে rerank বাঁচাবে না।

## নিজেকে যাচাই করুন

**১. Cross-encoder কেন সব document-এ চালাই না?**

::: details উত্তর
প্রতি প্রশ্নে প্রতিটি document আবার পড়তে হয়, আগে থেকে হিসাব রাখা যায় না। কোটি document-এ অসম্ভব।
:::

**২. Rerank-এর পরে কয়টি পাতা model-কে দেবেন?**

::: details উত্তর
সাধারণত ৩ থেকে ৮। Eval দিয়ে ঠিক করুন: বেশি দিলে ঠিকটি থাকার সম্ভাবনা বাড়ে, ভিড়ও বাড়ে।
:::

## হাতে-কলমে

প্রশ্ন থেকে শর্ত বের করার ফর্মটি লিখুন: `branch` (mirpur/uttara/null) আর `days_back` (সংখ্যা/null)। চালিয়ে দেখুন।

::: details সমাধান
```python
from typing import Literal

class Conditions(BaseModel):
    branch: Literal["mirpur", "uttara"] | None = Field(description="only if the question names it")
    days_back: int | None = Field(description="only if the question gives a time, in days: last week = 7")
    topic: str = Field(description="what to search for, without the branch and the time")

def read_question(question):
    reply = client.chat.completions.parse(model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Conditions,
        messages=[{"role": "system", "content": "Split the question into search conditions."}, {"role": "user", "content": question}])
    return reply.choices[0].message.parsed

print(read_question("What happened to the oven in Uttara last week?"))
print(read_question("oven problems"))
```

```text [নমুনা আউটপুট]
branch='uttara' days_back=7 topic='oven'
branch='mirpur' days_back=30 topic='oven problems'
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দুই ধাপের লক্ষ্য কীভাবে আলাদা?
- কোন শর্ত model ঠিক করতে পারে, কোনটি কখনো নয়?
- Rerank কখন কাজে লাগে না?
