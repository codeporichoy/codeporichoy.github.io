# ২৪. প্রশ্ন গুছিয়ে নেওয়া

> **এই অধ্যায় শেষে পারবেন:** "আর ওইটার দাম?" ধরনের অসম্পূর্ণ, Banglish বা একসাথে কয়েকটি প্রশ্নকে খোঁজার মতো করে নিতে।
>
> **আগে জানা দরকার:** [প্রথম RAG](./rag), [Structured output](./structured-output)

## গল্প দিয়ে শুরু

"Green tea আছে?" "আছে।" "ওইটার দাম কত?" Bot বলল, "কোনটির?"

খোঁজার যন্ত্রের কাছে গিয়েছিল শুধু তিনটি শব্দ: "ওইটার দাম কত"। মানুষ আগের কথাটি মাথায় রাখেন, vector search রাখে না।

## সহজ করে ভাবুন: ভালো গ্রন্থাগারিক

আপনি বললেন, "ওই যে লাল মলাটের, গতবার যেটা নিয়েছিলাম, ওটার পরেরটা।" ভালো গ্রন্থাগারিক সেটি নিয়ে তাকে দৌড়ান না। আগে মনে মনে বদলে নেন: "ফেলুদা, দ্বিতীয় খণ্ড।" তারপর খোঁজেন।

## কোডে দেখি

### ১. একা দাঁড়াতে পারে এমন প্রশ্ন

```python
from llm import ask
from search import search

def standalone(history, question):
    chat = "\n".join(f"{who}: {text}" for who, text in history)
    return ask(f"""Rewrite the last question so that it can be understood without the chat.
Replace words like "it", "that one" and "oita" with the real name from the chat. Write it in English. Do not answer it. Write only the question.
Some customers write Bangla in English letters: koto = how much, dam = price, koyta = what time, porjonto = until, khola = open, ache = is there, kobe = when.

<chat>
{chat}
</chat>

Last question: {question}""")

history = [("customer", "Do you have green tea?"), ("bot", "Yes, we have green tea.")]
for question in ("Oitar dam koto?", "and without sugar?", "koyta porjonto khola?"):
    clear = standalone(history, question)
    print(f"{question:25} -> {clear}")
    print(f"{'':25}    before {[p['id'] for p in search(question)]}  after {[p['id'] for p in search(clear)]}")
```

```text [নমুনা আউটপুট]
Oitar dam koto?           -> What is the price of green tea?
                             before ['points', 'birthday', 'allergy']  after ['prices', 'sugar', 'points']
and without sugar?        -> Do you have green tea without sugar?
                             before ['sugar', 'allergy', 'prices']  after ['sugar', 'prices', 'allergy']
koyta porjonto khola?     -> What time until open?
                             before ['points', 'prices', 'birthday']  after ['hours', 'refund']
```

তিনটিই এখন ঠিক পাতা পায় সবার আগে। মনে আছে, [অধ্যায় ১৫](./embeddings)-এ "koyta porjonto khola" ভুল পাতায় গিয়েছিল?

ছোট শব্দতালিকাটি কিন্তু শখের নয়। সেটি ছাড়া আমাদের ছোট model "koyta porjonto khola"-কে বানিয়েছিল "How much is a cup of green tea?"। বড় model-এ হয়তো লাগবে না, ছোটটিতে নিজের গ্রাহকদের চেনা শব্দগুলো ধরিয়ে দিন।

::: warning উত্তর লেখার সময় আসল প্রশ্নটিই দিন
গুছিয়ে নেওয়া প্রশ্ন শুধু **খোঁজার** জন্য। গ্রাহক Banglish-এ লিখলে উত্তরও সেভাবে চান, আর গোছানোর সময় কিছু হারিয়ে থাকলে আসলটি দেখেই ধরা পড়বে।
:::

### ২. এক প্রশ্নে কয়েকটি

```python
from pydantic import BaseModel, Field
from llm import MODEL, client

class Searches(BaseModel):
    questions: list[str] = Field(description="1 to 3 separate questions, each about one subject")

def split(question):
    reply = client.chat.completions.parse(model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Searches,
        messages=[{"role": "system", "content": "Split what the customer asks into separate search questions. Keep one if there is only one."},
                  {"role": "user", "content": question}])
    return reply.choices[0].message.parsed.questions[:3]

def gather(question, count=4):
    pages = {}
    for part in split(question):
        for page in search(part, count=2):
            pages.setdefault(page["id"], page)
    return list(pages)[:count]

big = "What time do you open, do you bring it home, and is there anything without sugar?"
print(split(big))
print("one search:  ", [p["id"] for p in search(big)])
print("split search:", gather(big))
```

```text [নমুনা আউটপুট]
['What time do you open?', 'Do you deliver to my home?', 'Is there a non-sugar option available?']
one search:   ['sugar', 'hours', 'refund']
split search: ['hours', 'refund', 'delivery', 'sugar']
```

এক vector-এ তিন বিষয় মিশলে সেটি তিনটিরই মাঝামাঝি, কোনোটিরই কাছে নয়। ভাগ করলে প্রতিটি নিজের পাতা পায়: `delivery` আগে আসেইনি, এখন আছে।

### ৩. সব প্রশ্নে লাগে না

গোছানো মানে বাড়তি একটি ডাক, বাড়তি দেরি। সহজ নিয়ম দিয়ে আগে ছেঁকে নিন:

```python
import re

POINTERS = r"\b(it|its|that|this|them|those|one|same|there|also|oita|oitar|eta|etar)\b|ওইটা|এটা|ওটা|সেটা"

def needs_rewrite(question, has_history):
    if not re.search(r"[\u0980-\u09ff]", question) and re.search(r"\b(koto|ache|khola|dam|kobe|lagbe|chai)\b", question.lower()):
        return True                                     # looks like Banglish
    return has_history and (len(question.split()) < 4 or bool(re.search(POINTERS, question.lower())))

for question, history_exists in (("What time do you open on Saturday?", True), ("and its price?", True), ("dam koto?", False), ("Price?", False)):
    print(needs_rewrite(question, history_exists), question)
```

```text [আউটপুট]
False What time do you open on Saturday?
True and its price?
True dam koto?
False Price?
```

শেষটিতে আগের কথা নেই, তাই গোছানোর কিছু নেই। এখানে ভালো কাজ হলো **জিজ্ঞেস করা**: "কোনটির দাম?"

## আরও দুটি কৌশল

| নাম | কী করে | কখন |
| --- | --- | --- |
| **Multi-query** | একই প্রশ্ন ৩ ভাবে লিখে তিনবার খোঁজা, তারপর [RRF](./hybrid-search) | মানুষ নানা শব্দে একই জিনিস বোঝান |
| **HyDE** | আগে একটি কাল্পনিক উত্তর লেখানো, সেটি দিয়ে খোঁজা | প্রশ্ন ছোট, document লম্বা আর আলাদা ভাষায় লেখা |

HyDE-র কাল্পনিক উত্তরটি ভুল হলেও ক্ষতি নেই, সেটি শুধু টোপ, গ্রাহককে দেখানো হয় না। তবে নতুন embedding model-এ লাভ প্রায়ই কম। আগে মাপুন।

## বলুন তো, কী ভুল হতে পারে?

গোছানোর model লিখল: "কেক ফেরত দেওয়ার নিয়ম কী, আর **৭ দিনের মধ্যে** দেওয়া যায় কি?" গ্রাহক ৭ দিনের কথা বলেননি।

::: details উত্তর দেখুন
গোছানোর ধাপও বানিয়ে বলতে পারে, আর সেটি এখন খোঁজাকে ভুল দিকে টানবে। তাই প্রতিটি গোছানো প্রশ্ন log-এ রাখুন, eval-এ আলাদা করে দেখুন, আর বলে দিন "নতুন কিছু যোগ কোরো না"।
:::

## সাধারণ ভুল

**১. পুরো history embed করা।** সব বিষয় মিশে ঝাপসা। শেষ ৩-৪ পালা দেখে **একটি** প্রশ্ন বানান।

**২. বড়, ধীর model।** এই কাজ ছোট model-ই পারে।

**৩. বিষয় বদলেছে, টের পায়নি।** চা থেকে হঠাৎ delivery। "আগের কথার সঙ্গে সম্পর্ক না থাকলে বদলিয়ো না" বলে দিন, আর eval-এ এমন উদাহরণ রাখুন।

## পাঁচ লাইনে সারাংশ

1. খোঁজার যন্ত্র আগের কথা জানে না, প্রশ্নকে একা দাঁড় করান।
2. Banglish আর অন্য ভাষা এখানেই সামলান।
3. একাধিক বিষয় হলে ভাগ করে খুঁজুন।
4. সব প্রশ্নে নয়, দরকারে।
5. উত্তর লেখার সময় আসল প্রশ্নটিও দিন।

## নিজেকে যাচাই করুন

**১. "Price?" এলো, আগে কোনো কথা নেই। কী করবেন?**

::: details উত্তর
আন্দাজ নয়, একটি ছোট প্রশ্ন: "কোনটির দাম জানতে চান?" সাথে জনপ্রিয় তিনটির বোতাম।
:::

**২. গোছানোয় ৮০০ ms লাগে। কমাবেন কীভাবে?**

::: details উত্তর
নিয়ম দিয়ে ছেঁকে কম ডাকুন, ছোট model নিন, আর আসল প্রশ্ন দিয়ে খোঁজা **একই সঙ্গে** শুরু করে দিন।
:::

## হাতে-কলমে

`best_of(question, rewrites, search)` লিখুন: আসল আর গোছানো সব প্রশ্ন দিয়ে খুঁজে RRF-এ মেলায়, যাতে একটি খারাপ গোছানো সব নষ্ট না করে।

::: details সমাধান
```python
from collections import Counter

def best_of(question, rewrites, find, count=3, k=60):
    score = Counter()
    for text in [question, *rewrites]:
        for place, id in enumerate(find(text), 1):
            score[id] += 1 / (k + place)
    return [id for id, _ in score.most_common(count)]

fake = {"dam koto?": ["hours"], "price of green tea": ["prices", "sugar"], "tea price": ["prices"], "weather today": ["hours", "delivery"]}
print(best_of("dam koto?", ["price of green tea", "tea price"], fake.get))
print(best_of("dam koto?", ["price of green tea", "weather today"], fake.get))
```

```text [আউটপুট]
['prices', 'hours', 'sugar']
['hours', 'prices', 'sugar']
```

দ্বিতীয়টিতে খারাপ গোছানো ঠিক পাতাটিকে নিচে নামিয়েছে, কিন্তু ফেলে দিতে পারেনি।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- প্রশ্ন "একা দাঁড় করানো" মানে কী?
- কখন ভাগ করবেন, কখন জিজ্ঞেস করবেন?
- গোছানোর ধাপের ঝুঁকি কী?
