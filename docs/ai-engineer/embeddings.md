# ১৫. Embedding: অর্থকে সংখ্যা বানানো

> **এই অধ্যায় শেষে পারবেন:** দুটি লেখার অর্থ কতটা কাছাকাছি তা সংখ্যায় মাপতে, আর কোথায় এই মাপ ঠকায় তা বলতে।
>
> **আগে জানা দরকার:** [প্রথম AI app](./first-app), [NumPy](/python/data-processing)

## গল্প দিয়ে শুরু

রিনার নিয়মের খাতায় লেখা, "কেক ৭ দিনের মধ্যে ফেরত দেওয়া যায়।" গ্রাহক search-এ লিখলেন, "টাকা ফেরত পাব?" ফল শূন্য। খাতায় "টাকা" শব্দটি নেই।

মানুষ এক পলকে বোঝেন দুটি একই কথা। Computer দেখে আলাদা অক্ষর। Embedding সেই ফাঁক জোড়ে।

## সহজ করে ভাবুন: অর্থের মানচিত্র

মানচিত্রে ঢাকা আর গাজীপুর পাশাপাশি, ঢাকা আর লন্ডন দূরে। নাম মেলে কি না তাতে কিছু যায় আসে না, **অবস্থান**ই সব।

Embedding model প্রতিটি লেখাকে এমন এক মানচিত্রে একটি জায়গা দেয়। সাধারণ মানচিত্রে দুটি সংখ্যা (অক্ষাংশ, দ্রাঘিমাংশ), এখানে কয়েকশো। "ফেরত" আর "টাকা ফেরত পাব" পাশাপাশি, "ক্রিকেট" অনেক দূরে।

## কোডে দেখি

### ১. মানচিত্র পড়া, হাতে আঁকা

```python
import numpy as np

# how sweet, how hot
taste = {"milk tea": [6, 9], "coffee": [3, 9], "ice cream": [9, 0], "cold coffee": [5, 1]}

def closeness(a, b):
    a, b = np.array(a, float), np.array(b, float)
    return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b)))

for name in ("coffee", "ice cream", "cold coffee"):
    print(f"milk tea and {name:12} {closeness(taste['milk tea'], taste[name]):.2f}")
```

```text [আউটপুট]
milk tea and coffee       0.96
milk tea and ice cream    0.55
milk tea and cold coffee  0.71
```

এই মাপের নাম **cosine similarity**: দুটি তীর কতটা একদিকে। ১ মানে একই দিক, ০ মানে সম্পর্ক নেই।

### ২. আসল embedding

```python
from llm import embed

vector = np.array(embed(["Can I get my money back?"])[0])
print(len(vector), "numbers, first three:", vector[:3].round(3), "length:", round(float(np.linalg.norm(vector)), 2))
```

```text [নমুনা আউটপুট]
768 numbers, first three: [-0.027  0.008 -0.004] length: 1.0
```

৭৬৮টি সংখ্যা। কোনোটির মানে "মিষ্টি" বা "গরম" নয়, model নিজে শিখে নিয়েছে। দৈর্ঘ্য ১ হওয়ায় শুধু `a @ b` করলেই cosine পাওয়া যায়।

### ৩. অর্থ মেলানো

```python
RULES = [
    "Cake can be returned within 7 days with the receipt.",
    "Delivery is free above 500 taka.",
    "Sugar free items: green tea, lemon tea and salted biscuit.",
    "We open at 7 in the morning and close at 9 at night.",
]
places = np.array(embed(RULES))

def nearest(question):
    scores = places @ np.array(embed([question], query=True)[0])
    best = int(scores.argmax())
    return f"{scores[best]:.2f}  {question}  ->  {RULES[best]}"

for question in ("Can I get my money back?", "I am diabetic, what can I drink?", "আমার কেক ফেরত দেওয়া যাবে?", "When do you close?"):
    print(nearest(question))
```

```text [নমুনা আউটপুট]
0.40  Can I get my money back?  ->  Cake can be returned within 7 days with the receipt.
0.40  I am diabetic, what can I drink?  ->  Sugar free items: green tea, lemon tea and salted biscuit.
0.70  আমার কেক ফেরত দেওয়া যাবে?  ->  Cake can be returned within 7 days with the receipt.
0.61  When do you close?  ->  We open at 7 in the morning and close at 9 at night.
```

"money back" আর "returned", "diabetic" আর "sugar free", এমনকি **বাংলা প্রশ্ন আর ইংরেজি নিয়ম**। কোনো শব্দ মেলেনি, অর্থ মিলেছে।

### ৪. যেখানে ঠকায়

```python
for question in ("koyta porjonto khola?", "Who won the cricket match?", "Cake can NOT be returned", "TX-204"):
    print(nearest(question))
```

```text [নমুনা আউটপুট]
0.20  koyta porjonto khola?  ->  Delivery is free above 500 taka.
0.10  Who won the cricket match?  ->  Cake can be returned within 7 days with the receipt.
0.73  Cake can NOT be returned  ->  Cake can be returned within 7 days with the receipt.
0.15  TX-204  ->  Delivery is free above 500 taka.
```

::: warning চারটি ফাঁদ
- **Banglish** (ইংরেজি অক্ষরে বাংলা): অনেক embedding model দুর্বল। আগে বাংলা বা ইংরেজিতে বদলে নিন ([অধ্যায় ২৪](./query-rewriting))।
- **সম্পর্কহীন প্রশ্নেও** একটি "সবচেয়ে কাছের" থাকবেই। তাই সীমা লাগে।
- **উল্টো অর্থ** কাছাকাছিই থাকে: "ফেরত যায়" আর "ফেরত যায় না", দুটোই ফেরত নিয়ে।
- **Code আর নম্বর** (`TX-204`): খাতায় না থাকলেও কিছু একটা আসে, "নেই" কখনো নয়। এজন্য [শব্দ-খোঁজাও](./hybrid-search) লাগে।
:::

## দুটি নিয়ম, কখনো ভাঙবেন না

**১. প্রশ্ন আর document একই model-এ।** দুই model-এর মানচিত্র আলাদা, একটির ঢাকা অন্যটির সাগর। Model বদলালে **সব** document আবার embed করতে হয়।

**২. Model যেভাবে চায় সেভাবে দিন।** অনেক model প্রশ্ন আর document-এর আগে আলাদা ছোট কথা চায়। আমাদের `embed()` সেটিই করে (`query=True`)। বাদ দিলে কোনো error আসে না, শুধু ফল খারাপ হয়। Model-এর পাতা পড়ুন।

## কোন model

| প্রশ্ন | কেন |
| --- | --- |
| বাংলা পারে? | "Multilingual" লেখা থাকলেও নিজের ২০টি প্রশ্নে দেখুন |
| কত লম্বা লেখা নেয়? | বেশি হলে চুপচাপ কেটে দেয় |
| কয়টি সংখ্যা? | বেশি মানে বেশি জায়গা; কিছু model-এ কমানো যায় |
| কোথায় চলে? | নিজের কাছে, না API-তে |

## বলুন তো, আউটপুট কী?

```python
a, b = [1, 0], [0, 1]
print(closeness(a, b), closeness(a, [5, 0]), closeness(a, [-1, 0]))
```

::: details উত্তর দেখুন
```text [আউটপুট]
0.0 1.0 -1.0
```
সমকোণে ০। দৈর্ঘ্য পাঁচ গুণ হলেও দিক একই, তাই ১। উল্টো দিকে -১। তবে আসল embedding-এ উল্টো **অর্থ** মানে -১ নয়, ওপরেই দেখলেন।
:::

## সাধারণ ভুল

**১. "০.৭-এর ওপরে মানে মিল।"** সীমা model-ভেদে আলাদা। একটিতে ০.৪ ভালো মিল, আরেকটিতে ০.৮-ও কিছু নয়। নিজের উদাহরণে ঠিক করুন।

**২. প্রতি প্রশ্নে সব document আবার embed করা।** একবার করে জমিয়ে রাখুন। প্রশ্নে লাগে একটি মাত্র।

**৩. পুরো বই এক vector-এ।** ৫০টি বিষয় মিশে সব ঝাপসা। আগে [টুকরো](./chunking)।

## পাঁচ লাইনে সারাংশ

1. Embedding লেখাকে অর্থের মানচিত্রে বসায়।
2. Cosine বলে দুটি কতটা একদিকে।
3. শব্দ না মিললেও, ভাষা আলাদা হলেও ধরা পড়ে।
4. উল্টো অর্থ, code আর Banglish-এ ঠকায়।
5. প্রশ্ন আর document একই model-এ, একই নিয়মে।

## নিজেকে যাচাই করুন

**১. Embedding model আর chat model কি এক?**

::: details উত্তর
না। Embedding model লেখা তৈরি করে না, শুধু সংখ্যা দেয়। অনেক ছোট, দ্রুত আর সস্তা।
:::

**২. খোঁজা ছাড়া আর কোথায় লাগে?**

::: details উত্তর
একই রকম অভিযোগ এক দলে আনা, প্রায় একই লেখা ধরা, "এটির মতো আরও", আর prompt-এর জন্য কাছের উদাহরণ বাছা।
:::

## হাতে-কলমে

প্রায় একই message-গুলো এক দলে আনুন: প্রতিটিকে আগের দলের প্রথমটির সঙ্গে মেলান, যথেষ্ট কাছে হলে সেই দলে, নাহলে নতুন দল।

::: details সমাধান
```python
def group(texts, vectors, least):
    groups = []
    for text, vector in zip(texts, np.array(vectors)):
        home = next((g for g in groups if g["first"] @ vector >= least), None)
        if home:
            home["texts"].append(text)
        else:
            groups.append({"first": vector, "texts": [text]})
    return [g["texts"] for g in groups]

texts = ["The tea was cold", "My tea came cold", "Cake box was broken", "cold tea again!", "The box of my cake arrived broken"]
for found in group(texts, embed(texts), least=0.7):
    print(found)
```

```text [নমুনা আউটপুট]
['The tea was cold', 'My tea came cold', 'cold tea again!']
['Cake box was broken', 'The box of my cake arrived broken']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Embedding-এ "কাছে" মানে কী?
- চারটি ফাঁদ?
- Model বদলালে কী করতে হয়?
