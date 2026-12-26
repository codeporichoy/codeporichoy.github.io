# ২২. প্রথম RAG

> **এই অধ্যায় শেষে পারবেন:** নিজের document থেকে উত্তর দেয় এমন একটি সহকারী বানাতে, যেটি কোন পাতা থেকে বলছে তা-ও জানায়।
>
> **আগে জানা দরকার:** [Vector search](./vector-search), [ভালো prompt](./prompting)

## গল্প দিয়ে শুরু

মিতু ভাবলেন, model-কে দোকানের নিয়ম "শিখিয়ে" নেবেন, fine-tuning করে। দুই সপ্তাহ লাগবে। করিম জিজ্ঞেস করলেন, "শনিবার নিয়ম বদলালে?" আবার দুই সপ্তাহ।

"নতুন কর্মচারীকে নিয়মের বই মুখস্থ করাও, নাকি **বইটা হাতে দাও**?"

## সহজ করে ভাবুন: বই খুলে পরীক্ষা

মুখস্থ পরীক্ষায় ছাত্র ভুলে গেলে বানিয়ে লেখে। বই খুলে পরীক্ষায় আগে ঠিক পাতাটি খোঁজে, তারপর নিজের ভাষায় লেখে, আর পাতা নম্বরও দিতে পারে। **Retrieval-Augmented Generation** সেই বই খুলে পরীক্ষা।

**১. প্রশ্ন** → **২. খোঁজা** → **৩. সেরা ৩টি পাতা** → **৪. Prompt: নিয়ম + পাতা + প্রশ্ন** → **৫. উত্তর, সঙ্গে কোন পাতা থেকে**

## কোডে দেখি

### ১. খোঁজার ফাইল

[অধ্যায় ১৬](./vector-search)-এর জিনিসই, অনুমতিসহ। `search.py` নামে রাখুন, সামনে বারবার লাগবে:

```python [search.py]
import numpy as np
from docs import DOCS
from llm import embed

TABLE = np.array(embed([f"{d['title']}. {d['text']}" for d in DOCS]))

def search(question, who=("public",), count=3, least=0.2):
    """Best pages this person may read, best first."""
    scores = TABLE @ np.array(embed([question], query=True)[0])
    rows = [i for i in np.argsort(-scores) if DOCS[i]["who"] in who and scores[i] >= least]
    return [DOCS[i] | {"score": round(float(scores[i]), 2)} for i in rows[:count]]
```

### ২. পাতা হাতে দিয়ে প্রশ্ন

```python
from llm import ask
from search import search

RULES = """You answer customers of Rina's tea stall.
Use only the pages. After each fact, write the page id in square brackets, like [hours].
If the pages do not answer the question, write exactly: I do not know.
At most two short sentences. Answer in the language of the question."""

def show(pages):
    return "\n".join(f'<page id="{p["id"]}">{p["text"]}</page>' for p in pages)

def answer(question, who=("public",)):
    pages = search(question, who)
    if not pages:
        return "I do not know.", []
    text = ask([{"role": "system", "content": RULES},
                {"role": "user", "content": f"{show(pages)}\n\nQuestion: {question}"}])
    return text, [p["id"] for p in pages]

for question in ("Can I return a cake after 10 days?", "How much is a green tea and is it sugar free?", "কেক ফেরত দিলে টাকা কবে পাব?", "Do you have wifi?"):
    text, pages = answer(question)
    print(f"Q: {question}\nA: {text}\n   saw: {pages}\n")
```

```text [নমুনা আউটপুট]
Q: Can I return a cake after 10 days?
A: No, you cannot return the cake as it is outside the 7-day limit. [refund]
   saw: ['refund', 'birthday', 'sugar']

Q: How much is a green tea and is it sugar free?
A: A green tea costs 25 taka, and it is sugar free [prices][sugar].
   saw: ['sugar', 'prices', 'points']

Q: কেক ফেরত দিলে টাকা কবে পাব?
A: টাকা ৩ দিনে আপনার মূল কার্ড বা bKash নম্বরে ফিরে আসবে। [refund]
   saw: ['refund', 'birthday', 'sugar']

Q: Do you have wifi?
A: I do not know.
   saw: []
```

দশ পাতার খাতা, ত্রিশ লাইনের code, আর একটি সহকারী যে বাংলা প্রশ্নে ইংরেজি পাতা থেকে উত্তর দেয়। রিনা কাল নিয়ম বদলালে শুধু `docs.py`-এর এক লাইন বদলাবে।

### ৩. RAG ছাড়া কী হতো

```python
for question in ("How many days do I have to return a cake at Rina's tea stall?", "What does a milk tea cost at Rina's tea stall, in taka?"):
    print("without pages:", ask(question + " Answer in one short sentence."))
    print("with pages:   ", answer(question)[0])
```

```text [নমুনা আউটপুট]
without pages: You generally have 7 days to return a cake at Rina's Tea Stall, though this can vary based on the specific store policy or if you are returning it for a refund versus an exchange.
with pages:    You can return the cake within 7 days with the receipt [refund].
without pages: A milk tea at Rina's tea stall costs 150 taka.
with pages:    A milk tea TX-101 costs 30 taka. [prices]
```

পাতা ছাড়া model কখনো রিনার খাতা দেখেনি, তবু দুবারই নিশ্চিন্ত গলায় উত্তর দিয়েছে।

### ৪. ভুল হলে কোথায় দেখবেন

উত্তর ভুল মানেই model খারাপ নয়। **চারটি জায়গা**, এই ক্রমে:

| প্রশ্ন | না হলে |
| --- | --- |
| তথ্যটি document-এ আদৌ আছে? | লিখে যোগ করুন |
| ঠিক পাতাটি খোঁজায় এসেছে? | Chunking, hybrid, প্রশ্ন গোছানো |
| Prompt-এ ঠিকভাবে গেছে? | ছাঁটাইয়ে বাদ, গড়ন ভাঙা |
| তবু ভুল লিখেছে? | নির্দেশ, বা বড় model |

```python
def diagnose(question, needed_page, must_say, who=("public",)):
    text, pages = answer(question, who)
    if needed_page not in [p["id"] for p in search(question, ("public", "staff"), count=99, least=-1)]:
        return "write the page first"
    if needed_page not in pages:
        return f"search problem: saw {pages}"
    if must_say.lower() not in text.lower():
        return f"writing problem: {text}"
    return "ok"

print(diagnose("Can I return opened tea?", "refund", "not"))
print(diagnose("Will you come to Chattogram?", "delivery", "not"))
print(diagnose("When is salary paid?", "salary", "5"))
```

```text [নমুনা আউটপুট]
ok
ok
search problem: saw []
```

শেষটি আসলে **সমস্যা নয়**: গ্রাহক বেতনের পাতা পাননি, সেটিই চাই। যন্ত্র বলে কোথায়, মানুষ বলেন সেটি ঠিক না ভুল।

## বলুন তো, RAG লাগবে?

(ক) ৩ পাতার FAQ, দিনে ৫০ প্রশ্ন। (খ) ২ লাখ আইনের পাতা। (গ) "আমার অর্ডার কোথায়?"। (ঘ) কবিতার ভঙ্গিতে উত্তর।

::: details উত্তর দেখুন
(ক) না, পুরোটা prompt-এ দিন। (খ) হ্যাঁ। (গ) না, এটি database query ([tool](./tool-calling))। (ঘ) না, এটি তথ্য নয়, ভঙ্গি: prompt বা উদাহরণ।
:::

## সাধারণ ভুল

**১. শুরুতেই framework, vector database, reranker, agent।** আগে এই ৩০ লাইন, eval, তারপর যেখানে ফেল করে শুধু সেখানে যোগ।

**২. পাতার id না পাঠানো।** তখন উদ্ধৃতি মেলানোর উপায় থাকে না।

**৩. খালি ফলেও model ডাকা।** পাতা না থাকলে model নিজের স্মৃতি থেকে বানাবে। আগেই থামুন।

## পাঁচ লাইনে সারাংশ

1. RAG: আগে খোঁজা, তারপর পাতা দেখে লেখা।
2. তথ্য বদলালে document বদলান, model নয়।
3. প্রতিটি তথ্যের পাশে পাতার id।
4. ভুল হলে চার জায়গা, ক্রমে।
5. ছোট খাতা হলে RAG ছাড়াই।

## নিজেকে যাচাই করুন

**১. উত্তর ঠিক, কিন্তু পাতায় নেই। খুশি হবেন?**

::: details উত্তর
না। Model নিজের স্মৃতি থেকে বলেছে, আজ মিলে গেছে, কাল মিলবে না। ধরা শিখবেন [পরের অধ্যায়ে](./grounding)।
:::

**২. ৩টির বদলে ২০টি পাতা দিলে?**

::: details উত্তর
ঠিকটি থাকার সম্ভাবনা বাড়ে, কিন্তু দাম, দেরি আর কাছাকাছি-কিন্তু-ভুল তথ্যও বাড়ে। মেপে ঠিক করুন।
:::

## হাতে-কলমে

`answer`-কে streaming করুন: আগে কোন পাতা পাওয়া গেল, তারপর লেখা। নকল model দিয়ে পরীক্ষা।

::: details সমাধান
```python
def stream_answer(question, search, write):
    pages = search(question)
    yield {"pages": [p["id"] for p in pages]}
    if not pages:
        yield {"text": "I do not know."}
        return
    for piece in write(question, pages):
        yield {"text": piece}

fake_search = lambda q: [{"id": "hours"}] if "open" in q else []
fake_write = lambda q, pages: iter(["From 7 ", "to 9 [hours]."])
print(list(stream_answer("open today?", fake_search, fake_write)))
print(list(stream_answer("wifi?", fake_search, fake_write)))
```

```text [আউটপুট]
[{'pages': ['hours']}, {'text': 'From 7 '}, {'text': 'to 9 [hours].'}]
[{'pages': []}, {'text': 'I do not know.'}]
```

মানুষ সঙ্গে সঙ্গে দেখেন "Opening hours পড়ছি", অপেক্ষাটা তখন কাজ মনে হয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- RAG-এর ধাপগুলো?
- ভুল উত্তরে কোন চার জায়গায় দেখবেন?
- কখন RAG লাগে না?
