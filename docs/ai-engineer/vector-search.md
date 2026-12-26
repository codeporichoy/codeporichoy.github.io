# ১৬. Vector search

> **এই অধ্যায় শেষে পারবেন:** নিজের document-এ অর্থ ধরে খোঁজার একটি ইঞ্জিন বানাতে, আর কখন সব মেলানো চলবে না তা মাপতে।
>
> **আগে জানা দরকার:** [Embedding](./embeddings)

## গল্প দিয়ে শুরু

মিতুর খাতায় এখন দশ পাতা। খোঁজা মানে প্রশ্নটিকে দশটির সঙ্গে মেলানো, চোখের পলকে। করিমের কোম্পানিতে ২ কোটি document। একই code, একই যুক্তি। চলে, তবে প্রতি প্রশ্নে কয়েক সেকেন্ড।

"সঠিক কিন্তু ধীর" আর "প্রায় সঠিক কিন্তু দ্রুত", মাঝের সিদ্ধান্তটি এই অধ্যায়।

## কোডে দেখি

### ১. আমাদের খাতা

এই ফাইলটিও পুরো বইয়ে লাগবে। `docs.py` নামে রাখুন:

```python [docs.py]
DOCS = [
    {"id": "refund", "who": "public", "title": "Refunds", "text": "Cake can be returned within 7 days with the receipt. Opened tea cannot be returned. Money comes back to the same card or bKash number in 3 days."},
    {"id": "delivery", "who": "public", "title": "Delivery", "text": "Delivery is free above 500 taka, otherwise it costs 60 taka. Inside Dhaka it takes 45 minutes. We do not deliver outside Dhaka."},
    {"id": "hours", "who": "public", "title": "Opening hours", "text": "The stall is open from 7 in the morning to 9 at night. On Friday it is closed. In Ramadan it opens at 4 in the afternoon."},
    {"id": "sugar", "who": "public", "title": "Sugar free", "text": "Sugar free items are green tea, lemon tea and salted biscuit. All cakes contain sugar."},
    {"id": "allergy", "who": "public", "title": "Allergy", "text": "Chocolate cake and nut biscuit contain nuts. All milk tea contains milk. The kitchen is shared, so traces are possible everywhere."},
    {"id": "birthday", "who": "public", "title": "Birthday cakes", "text": "A birthday cake must be ordered one day before. A name can be written on it for free. Half of the price is paid in advance."},
    {"id": "points", "who": "public", "title": "Points", "text": "Every 100 taka gives 1 point. 20 points buy one milk tea. Points end after one year."},
    {"id": "prices", "who": "public", "title": "Prices", "text": "Milk tea TX-101 is 30 taka. Green tea TX-204 is 25 taka. Lemon tea TX-205 is 25 taka. Chocolate cake CK-310 is 120 taka. Samosa SN-007 is 10 taka."},
    {"id": "salary", "who": "staff", "title": "Salary", "text": "Staff salary is paid on day 5 of the month. The yearly bonus is one month of salary."},
    {"id": "suppliers", "who": "staff", "title": "Suppliers", "text": "Milk comes from Rahim Dairy at 90 taka a litre. Sugar comes from Karwan Bazar at 135 taka a kg."},
]
```

### ২. খোঁজার ইঞ্জিন, পনেরো লাইনে

```python
import numpy as np
from docs import DOCS
from llm import embed

class VectorIndex:
    def __init__(self, docs):
        self.docs = docs
        self.table = np.array(embed([f"{d['title']}. {d['text']}" for d in docs]))

    def search(self, question, count=3, least=0.0):
        scores = self.table @ np.array(embed([question], query=True)[0])
        order = np.argsort(-scores)[:count]
        return [(self.docs[i]["id"], round(float(scores[i]), 2)) for i in order if scores[i] >= least]

index = VectorIndex(DOCS)
for question in ("Can I get my money back?", "my daughter's birthday is tomorrow", "Do you go to Chattogram?", "Is there peanut in anything?"):
    print(question, index.search(question))
```

```text [নমুনা আউটপুট]
Can I get my money back? [('refund', 0.5), ('points', 0.2), ('birthday', 0.15)]
my daughter's birthday is tomorrow [('birthday', 0.39), ('salary', 0.14), ('points', 0.13)]
Do you go to Chattogram? [('prices', 0.28), ('delivery', 0.21), ('points', 0.2)]
Is there peanut in anything? [('allergy', 0.48), ('sugar', 0.35), ('prices', 0.21)]
```

তৃতীয় প্রশ্নে ঠিক পাতাটি (`delivery`) দ্বিতীয় স্থানে, আর কারও নম্বরই ভালো নয়। Model জানে না যে Chattogram ঢাকার বাইরে। এই দুর্বলতা মনে রাখুন, সামনে কাজে লাগবে।

শিরোনামটিও embed করেছি। "Refunds" শব্দটি টুকরোর গায়ে লেগে থাকলে অর্থ আরও পরিষ্কার হয়।

### ৩. সীমা কোথায়

উত্তর নেই এমন প্রশ্নেও প্রথম তিনটি আসে। সীমা ঠিক করতে দুই রকম প্রশ্ন লাগে:

```python
known = ["Can I get my money back?", "When do you open?", "Is green tea sugar free?", "How do points work?", "Delivery cost?", "Name on a cake?"]
unknown = ["Who won the cricket match?", "Do you sell shoes?", "What is the capital of France?", "Can you fix my phone?"]

good = [index.search(q, 1)[0][1] for q in known]
bad = [index.search(q, 1)[0][1] for q in unknown]
print("known:  ", sorted(good))
print("unknown:", sorted(bad))
for least in (0.1, 0.2, 0.3, 0.4):
    print(least, "keeps", sum(s >= least for s in good), "of", len(good), "good, lets in", sum(s >= least for s in bad), "of", len(bad), "bad")
```

```text [নমুনা আউটপুট]
known:   [0.47, 0.5, 0.51, 0.54, 0.56, 0.61]
unknown: [0.09, 0.09, 0.12, 0.21]
0.1 keeps 6 of 6 good, lets in 2 of 4 bad
0.2 keeps 6 of 6 good, lets in 1 of 4 bad
0.3 keeps 6 of 6 good, lets in 0 of 4 bad
0.4 keeps 6 of 6 good, lets in 0 of 4 bad
```

যে সীমায় ভালো সব থাকে আর খারাপ কম ঢোকে, সেটি নিন, **আপনার** ডেটায়, এই model-এর জন্য। এখানে ০.৩ সুন্দর আলাদা করে। আসল জীবনে দুই দল মিশে থাকলে অবাক হবেন না, শেষ বিচার করবে [reranker](./reranking) বা উত্তর লেখার ধাপ।

### ৪. কখন ধীর হয়

```python
import time

rng = np.random.default_rng(0)
for rows in (10_000, 100_000):
    table = rng.normal(size=(rows, 768)).astype("float32")
    question = table[0]
    table @ question
    start = time.perf_counter()
    for _ in range(5):
        scores = table @ question
        np.argpartition(-scores, 5)[:5]
    print(f"{rows:7,} rows, {table.nbytes / 1e6:4.0f} MB, {(time.perf_counter() - start) / 5 * 1000:6.2f} ms")
```

```text [নমুনা আউটপুট]
 10,000 rows,   31 MB,   5.34 ms
100,000 rows,  307 MB,  13.06 ms
```

এক লাখ টুকরো পর্যন্ত NumPy-ই যথেষ্ট, কোনো আলাদা database ছাড়া। অনেক project এখানেই শেষ।

### ৫. প্রায় ঠিক, কিন্তু দ্রুত

কোটি সারিতে সব মেলানো চলে না। তখন **ANN** (approximate nearest neighbour)। সহজ একটি রূপ: আগে মহল্লা ভাগ করো, তারপর শুধু কাছের মহল্লায় খোঁজো।

```python
points = rng.normal(size=(20_000, 32)).astype("float32")
points /= np.linalg.norm(points, axis=1, keepdims=True)
centers = points[:100]
area = (points @ centers.T).argmax(axis=1)

def exact(q, k=10):
    return set(np.argsort(-(points @ q))[:k])

def quick(q, areas, k=10):
    near = np.argsort(-(centers @ q))[:areas]
    rows = np.flatnonzero(np.isin(area, near))
    return set(rows[np.argsort(-(points[rows] @ q))[:k]]), len(rows)

questions = rng.normal(size=(50, 32)).astype("float32")
for areas in (2, 10, 40):
    found = [(len(quick(q, areas)[0] & exact(q)) / 10, quick(q, areas)[1]) for q in questions]
    print(f"look in {areas:2} areas: finds {np.mean([f for f, _ in found]):.0%} of the true top 10, reads {np.mean([n for _, n in found]):6.0f} rows")
```

```text [আউটপুট]
look in  2 areas: finds 26% of the true top 10, reads    408 rows
look in 10 areas: finds 58% of the true top 10, reads   2015 rows
look in 40 areas: finds 91% of the true top 10, reads   7974 rows
```

এটি **IVF**-এর মূল কথা। আজকাল বেশি চলে **HNSW**: কাছের বন্ধুদের জাল, এক বন্ধু থেকে আরেক বন্ধুতে লাফিয়ে লাফিয়ে। দুটোতেই একই দর-কষাকষি: **কতটা মিস করতে রাজি, কত গতির বদলে।** মিসের এই হিসাবের নাম recall। (এখানে এলোমেলো সংখ্যা, তাই কাজটি কঠিন; আসল লেখায় ফল সাধারণত ভালো।)

## বলুন তো, কোনটি আগে?

"ঢাকার বাইরের document"-এর মধ্যে অর্থ ধরে সেরা ৫টি চাই। আগে সেরা ৫টি এনে তারপর ছাঁকলে কী হতে পারে?

::: details উত্তর দেখুন
৫টির সবগুলোই ঢাকার হতে পারে, হাতে থাকবে শূন্য, অথচ বাইরেরগুলোও ছিল। আগে ছাঁকুন, তারপর খুঁজুন ([অধ্যায় ২১](./reranking))।
:::

## সাধারণ ভুল

**১. প্রথম দিনেই আলাদা vector database।** দশ হাজার টুকরোর জন্য আরেকটি server চালানো।

**২. প্রতিবার app চালু হলে সব আবার embed।** `np.save` বা database-এ রাখুন।

**৩. Index-এ শুধু vector, id নেই।** ফল পেলেন, কিন্তু কোন পাতা জানেন না।

## পাঁচ লাইনে সারাংশ

1. Vector search মানে table @ question, তারপর সবচেয়ে বড়গুলো।
2. শিরোনামসহ embed করুন।
3. সীমা ঠিক করুন জানা আর অজানা, দুই রকম প্রশ্নে।
4. এক লাখ পর্যন্ত সব মেলানোই চলে।
5. তারপর ANN: একটু কম ঠিক, অনেক দ্রুত।

## নিজেকে যাচাই করুন

**১. ১০ লাখ টুকরো, ৭৬৮ সংখ্যা, প্রতিটি ৪ byte। কত memory?**

::: details উত্তর
১০ লাখ × ৭৬৮ × ৪, প্রায় ৩ GB। অর্ধেক মাপের সংখ্যা (float16) নিলে ১.৫ GB, মানের ক্ষতি সাধারণত সামান্য।
:::

**২. ANN-এর recall ৯৫%। উত্তর কি ৫% খারাপ?**

::: details উত্তর
অগত্যা নয়। হারানোটি হয়তো দশম স্থানেরটি ছিল। শেষ বিচার উত্তরের eval-এ।
:::

## হাতে-কলমে

`save` আর `load` লিখুন, আর model-এর নামও রাখুন, যাতে ভুল model-এর index খুললে error দেয়।

::: details সমাধান
```python
def save(path, table, ids, model):
    np.savez(path, table=table.astype("float32"), ids=np.array(ids), model=model)

def load(path, model):
    data = np.load(path)
    if str(data["model"]) != model:
        raise ValueError(f"index was made with {data['model']}, not {model}")
    return data["table"], [str(i) for i in data["ids"]]

save("shop.npz", index.table, [d["id"] for d in DOCS], "embeddinggemma")
table, ids = load("shop.npz", "embeddinggemma")
print(table.shape, ids[:2])
try:
    load("shop.npz", "another-model")
except ValueError as error:
    print(error)
```

```text [আউটপুট]
(10, 768) ['refund', 'delivery']
index was made with embeddinggemma, not another-model
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- সীমা কীভাবে ঠিক করবেন?
- ANN কী ছাড়ে, কী পায়?
- আলাদা vector database কখন?
