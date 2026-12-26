# ২৩. উদ্ধৃতি ও "জানি না"

> **এই অধ্যায় শেষে পারবেন:** সহকারীর প্রতিটি দাবি পাতার সঙ্গে মিলিয়ে দেখতে, আর না জানলে তাকে সত্যিই থামাতে।
>
> **আগে জানা দরকার:** [প্রথম RAG](./rag), [তথ্য তোলা](./extraction)

## গল্প দিয়ে শুরু

"কেক ফ্রিজে কতদিন ভালো থাকে?" Bot বলল, "৩ দিন [refund]।" মিতু খুশি, উদ্ধৃতিও আছে। করিম পাতাটি খুললেন। সেখানে ৩ দিন আছে ঠিকই, **টাকা ফেরত** আসার সময়।

উদ্ধৃতি থাকা আর উদ্ধৃতি **ঠিক** থাকা এক নয়।

## সহজ করে ভাবুন: তিন রকম ভুল

| ভুল | উদাহরণ | কে ধরবে |
| --- | --- | --- |
| পাতাই নেই | `[freshness]`, এমন কোনো পাতা নেই | code |
| পাতা আছে, কথাটি নেই | "৫ দিনে টাকা", পাতায় ৩ | code অনেকটা (সংখ্যা), বাকিটা model |
| কথা আছে, অর্থ আলাদা | ফেরতের ৩ দিনকে কেকের মেয়াদ বলা | model বা মানুষ |

সস্তা পরীক্ষা আগে, দামি পরে।

## কোডে দেখি

### ১. Code দিয়ে যা ধরা যায়

```python
import re
from docs import DOCS

TEXT = {d["id"]: d["text"] for d in DOCS}

def cheap_check(answer, seen):
    """seen: ids of the pages the model really got"""
    problems = []
    for sentence in re.split(r"(?<=[.!?।])\s+(?!\[)", answer.strip()):
        cited = re.findall(r"\[([\w-]+)\]", sentence)
        plain = re.sub(r"\[[\w-]+\]", "", sentence)
        for id in cited:
            if id not in seen:
                problems.append(f"page '{id}' was never shown")
        if not cited and "do not know" not in plain.lower():
            problems.append(f"no page for: {plain.strip()}")
        source = " ".join(TEXT.get(id, "") for id in cited)
        for number in re.findall(r"\d+", plain):
            if cited and number not in re.findall(r"\d+", source):
                problems.append(f"{number} is not on {cited}")
    return problems

seen = ["refund", "hours"]
print(cheap_check("You can return cake within 7 days [refund].", seen))
print(cheap_check("You can return cake within 10 days [refund].", seen))
print(cheap_check("Cake stays fresh [freshness]. Come on Friday!", seen))
print(cheap_check("I do not know.", seen))
print(cheap_check("Cake stays fresh for 3 days [refund].", seen))
```

```text [আউটপুট]
[]
["10 is not on ['refund']"]
["page 'freshness' was never shown", 'no page for: Come on Friday!']
[]
[]
```

প্রথম চারটি ঠিকঠাক। পঞ্চমটি **পার হয়ে গেল**: ৩ সংখ্যাটি পাতায় আছে, অর্থ আলাদা।

### ২. অর্থ মেলানো: দ্বিতীয় একজোড়া চোখ

```python
from typing import Literal
from pydantic import BaseModel, Field
from llm import MODEL, client

class Verdict(BaseModel):
    page_says: str = Field(description="what the page says about exactly this subject, or 'nothing'")
    supported: Literal["yes", "no"]

def supported(claim, page_id):
    reply = client.chat.completions.parse(
        model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Verdict,
        messages=[{"role": "system", "content": "Check if the page states the claim. Same subject and same meaning is needed. A matching number about another subject is not support."},
                  {"role": "user", "content": f"Page: {TEXT[page_id]}\n\nClaim: {claim}"}])
    return reply.choices[0].message.parsed

for claim in ("Cake stays fresh for 3 days.", "The money comes back in 3 days.", "Opened tea can be returned."):
    print(claim, "->", supported(claim, "refund"))
```

```text [নমুনা আউটপুট]
Cake stays fresh for 3 days. -> page_says='Cake can be returned within 7 days with the receipt. Opened tea cannot be returned. Money comes back to the same card or bKash number in 3 days.' supported='no'
The money comes back in 3 days. -> page_says="The page states that 'Money comes back to the same card or bKash number in 3 days.'" supported='yes'
Opened tea can be returned. -> page_says='Opened tea cannot be returned.' supported='no'
```

বিচারককে উত্তর লেখার prompt দেখাবেন না, শুধু **পাতা আর দাবি**। আর বিচারকও model, সে-ও ভুল করে; কতবার, সেটি মাপবেন [অধ্যায় ২৯](./llm-judge)-এ।

### ৩. "জানি না" বলতে দেওয়া

"I do not know" লিখতে বলা এক জিনিস, app-এর কাজ আরেক। আলাদা একটি ঘর দিলে code বুঝতে পারে:

```python
from search import search

class Answer(BaseModel):
    can_answer: bool = Field(description="true only if the pages directly answer the question")
    text: str = Field(description="the answer in one or two sentences, or an empty string")
    pages: list[str] = Field(description="ids of the pages used")

def grounded(question):
    found = search(question)
    shown = "\n".join(f'<page id="{p["id"]}">{p["text"]}</page>' for p in found)
    reply = client.chat.completions.parse(
        model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Answer,
        messages=[{"role": "system", "content": "Answer customers of a tea stall, using only the pages."},
                  {"role": "user", "content": f"{shown}\n\nQuestion: {question}"}])
    answer = reply.choices[0].message.parsed
    if not answer.can_answer or not set(answer.pages) <= {p["id"] for p in found} or not answer.pages:
        return "I am not sure. I have asked Rina, she will write to you."
    return f"{answer.text} (from: {', '.join(answer.pages)})"

for question in ("What does lemon tea cost?", "How long does a cake stay fresh in the fridge?", "Is there parking?"):
    print(question, "->", grounded(question))
```

```text [নমুনা আউটপুট]
What does lemon tea cost? -> Lemon tea TX-205 is 25 taka. (from: prices)
How long does a cake stay fresh in the fridge? -> I am not sure. I have asked Rina, she will write to you.
Is there parking? -> I am not sure. I have asked Rina, she will write to you.
```

::: tip "জানি না"-র পরের লাইনটিই আসল
শুধু "জানি না" বললে মানুষ রাগ করেন। "রিনাকে জানিয়েছি" বললে করেন না। আর সত্যিই জানান: প্রতিটি না-জানা প্রশ্ন একটি তালিকায় রাখুন। সেটি আপনার **পরের document-এর সূচিপত্র**।
:::

### ৪. দর-কষাকষি: কখন থামবে

বেশি থামলে bot অকাজের, কম থামলে বিপজ্জনক। দুটি সংখ্যা একসাথে দেখুন:

```python
def balance(results):
    """results: (answerable, answered, right)"""
    could = [r for r in results if r[0]]
    could_not = [r for r in results if not r[0]]
    return {"answered when it could": f"{sum(r[1] for r in could)}/{len(could)}",
            "wrong answers": sum(r[1] and not r[2] for r in results),
            "stopped when it should": f"{sum(not r[1] for r in could_not)}/{len(could_not)}"}

shy = [(True, True, True)] * 5 + [(True, False, False)] * 5 + [(False, False, False)] * 4
bold = [(True, True, True)] * 9 + [(True, True, False)] + [(False, True, False)] * 3 + [(False, False, False)]
print("shy: ", balance(shy))
print("bold:", balance(bold))
```

```text [আউটপুট]
shy:  {'answered when it could': '5/10', 'wrong answers': 0, 'stopped when it should': '4/4'}
bold: {'answered when it could': '10/10', 'wrong answers': 4, 'stopped when it should': '1/4'}
```

চায়ের দোকানে একটু সাহসী চলে। ওষুধের দোকানে লাজুকটিই চাই।

## বলুন তো, কোনটি বেশি খারাপ?

(ক) উদ্ধৃতি ছাড়া ঠিক উত্তর। (খ) ভুল উত্তর, সাথে দেখতে-সুন্দর একটি উদ্ধৃতি।

::: details উত্তর দেখুন
(খ), অনেক বেশি। উদ্ধৃতি দেখে মানুষ আর যাচাই করেন না। তাই উদ্ধৃতি দেখাবেন শুধু মিলিয়ে নেওয়ার **পরে**, আর চাপ দিলে যেন ঠিক সেই লাইনটি খোলে।
:::

## সাধারণ ভুল

**১. উত্তর লেখার পরে সূত্র খোঁজানো।** Model পছন্দমতো একটি পাতা জুড়ে দেয়। লেখার সময়েই চান।

**২. সব উত্তরে দামি যাচাই।** সস্তাটি সব সময়, দামিটি টাকা, স্বাস্থ্য বা আইনের প্রশ্নে।

**৩. Eval set-এ শুধু উত্তর আছে এমন প্রশ্ন।** Bot কখনো থামে কি না জানবেনই না। অন্তত এক-চতুর্থাংশ প্রশ্ন এমন দিন যার উত্তর খাতায় নেই।

## পাঁচ লাইনে সারাংশ

1. উদ্ধৃতি থাকা যথেষ্ট নয়, মেলাতে হয়।
2. পাতা আছে কি না আর সংখ্যা মেলে কি না, code দেখে।
3. অর্থ মেলে কি না, আলাদা একটি বিচারক।
4. "জানি না"-র জন্য আলাদা ঘর, আর পরের পথ।
5. না-জানা প্রশ্নের তালিকাই পরের document।

## নিজেকে যাচাই করুন

**১. Provider-এর নিজের "citations" সুবিধা থাকলে?**

::: details উত্তর
কাজে লাগান, কোনো কোনোটি হুবহু অংশটিও দেয়, তাই পাতাটি বানানো হয় না। তবু অর্থ ঠিক বুঝেছে কি না, eval-এ মাপুন।
:::

**২. দুই পাতা উল্টো কথা বলছে। Bot কী করবে?**

::: details উত্তর
নতুন তারিখেরটি, যদি তারিখ জানা থাকে আর নিয়মটি আপনি বলে দেন। নাহলে মানুষের কাছে। আর document-এর মালিককে জানান, দুটির একটি মোছা দরকার।
:::

## হাতে-কলমে

না-জানা প্রশ্ন জমান, আর কোনটি কতবার এসেছে দেখান, সবচেয়ে বেশিটি আগে।

::: details সমাধান
```python
from collections import Counter

unknown = Counter()

def remember(question):
    unknown[" ".join(re.findall(r"\w+", question.lower()))] += 1

for question in ("Is there parking?", "is there parking", "Do you have wifi?", "Is there PARKING??"):
    remember(question)
print(unknown.most_common(2))
```

```text [আউটপুট]
[('is there parking', 3), ('do you have wifi', 1)]
```

একই প্রশ্ন নানা ভাষায় এলে শব্দ মিলবে না, তখন [embedding দিয়ে দল](./embeddings)।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- উদ্ধৃতির তিন রকম ভুল?
- "জানি না"-র জন্য আলাদা ঘর কেন?
- লাজুক আর সাহসী, কীভাবে মাপবেন?
