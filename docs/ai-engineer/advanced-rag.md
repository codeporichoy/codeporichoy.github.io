# ২৬. Advanced RAG: কখন লাগে, কখন না

> **এই অধ্যায় শেষে পারবেন:** agentic RAG, GraphRAG, contextual retrieval আর লম্বা context-এর মধ্যে নিজের সমস্যার জন্য ঠিকটি বাছতে, বা কোনোটিই না নিতে।
>
> **আগে জানা দরকার:** [প্রথম RAG](./rag), [প্রশ্ন গোছানো](./query-rewriting), [Rerank](./reranking)

## গল্প দিয়ে শুরু

করিম এক সপ্তাহে শিখলেন ১৪ রকম RAG-এর নাম, আর সবগুলো বসালেন। উত্তর আসতে ৯ সেকেন্ড, বিল পাঁচ গুণ, মান? প্রায় আগের মতোই।

মিতু ৩০টি ভুল উত্তর পড়লেন। ১৯টিতে document-টিই ছিল না। ৭টিতে টেবিল ভাঙা। ৪টিতে সত্যিই কঠিন প্রশ্ন। Advanced কিছু লাগে শুধু ওই ৪টিতে।

## সহজ করে ভাবুন

কাশি হলে আগে গরম পানি, তারপর syrup, তারপর ডাক্তার। কেউ সরাসরি অপারেশনে যান না। কোন উপসর্গে কোন ওষুধ:

| উপসর্গ | ওষুধ |
| --- | --- |
| তথ্যই নেই | Document লিখুন। কোনো কৌশল এটি সারায় না |
| ঠিক টুকরোটি খোঁজায় আসে না | Chunking, hybrid, প্রশ্ন গোছানো |
| এসেছে, কিন্তু নিচে | Reranker |
| টুকরো একা অর্থহীন | Parent, বা **contextual retrieval** |
| উত্তর পেতে কয়েক ধাপ লাগে | **Agentic RAG** |
| "সব মিলিয়ে কী বলছে?" | সারাংশের স্তর, বা **GraphRAG** |
| পুরো document-ই ছোট | **RAG বাদ**, সবটা দিন |

## কোডে দেখি

### ১. Contextual retrieval: টুকরোর পরিচয়পত্র

শিরোনামেও না কুলালে, index করার **সময়** model দিয়ে প্রতি টুকরোর জন্য একটি পরিচয়-লাইন লেখানো হয়:

```python
from llm import ask

DOCUMENT = """Agreement between Rina's Tea Stall and Rahim Dairy, from 1 January 2027.
Rahim Dairy brings milk every morning before 6.
The price is 90 taka a litre.
If it is late by more than one hour, 10% is taken off that day's bill."""

def introduce(chunk):
    return ask(f"""<document>
{DOCUMENT}
</document>

<chunk>
{chunk}
</chunk>

Write one short sentence that says what this chunk is about and who it concerns, so that it can be found by search. Only the sentence.""")

chunk = "If it is late by more than one hour, 10% is taken off that day's bill."
print(introduce(chunk))
```

```text [নমুনা আউটপুট]
The clause regarding a 10% penalty for milk delivery delays concerns Rahim Dairy.
```

এই লাইনটি টুকরোর মাথায় জুড়ে embed আর BM25, দুটোতেই যায়। "Rahim Dairy দেরি করলে কী হয়?" এখন ধরা পড়বে। খরচ একবার, index-এর সময়, আর document অংশটি বারবার একই বলে [prompt caching](./cost-latency)-এ সস্তা।

### ২. Agentic RAG: নিজে ঠিক করে আবার খোঁজা

"যে supplier-এর দুধ নিই, তার দাম বাড়লে এক কাপ চায়ে কত লাভ কমবে?" এক খোঁজায় হবে না। Model-কে খোঁজার tool দিয়ে দিন, সে ফল দেখে ঠিক করুক আর লাগবে কি না:

```python
from pydantic import BaseModel, Field
from llm import MODEL, client
from search import search

class Step(BaseModel):
    missing: str = Field(description="what fact is still missing, or 'nothing'")
    search_for: str | None = Field(description="next search question, or null when nothing is missing")

def collect(question, who, most_steps=4):
    pages, log = {}, []
    query = question
    for _ in range(most_steps):
        new = [p for p in search(query, who, count=1) if p["id"] not in pages]
        pages |= {p["id"]: p["text"] for p in new}
        log.append((query, [p["id"] for p in new]))
        if not new and len(log) > 1:
            break                                        # the last search brought nothing new
        reply = client.chat.completions.parse(model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Step,
            messages=[{"role": "system", "content": "You collect facts to answer a question. Look at what is known and decide if one more search is needed. Do not repeat a search."},
                      {"role": "user", "content": f"Question: {question}\n\nKnown:\n" + "\n".join(pages.values()) + "\n\nSearches done:\n" + "\n".join(q for q, _ in log)}])
        step = reply.choices[0].message.parsed
        if not step.search_for:
            break
        query = step.search_for
    return pages, log

pages, log = collect("Compare what we pay for a litre of milk with what a customer pays for a cup of milk tea.", who=("public", "staff"))
for query, found in log:
    print(found, "<-", query)
```

```text [নমুনা আউটপুট]
['suppliers'] <- Compare what we pay for a litre of milk with what a customer pays for a cup of milk tea.
['prices'] <- What does a customer pay for a cup of milk tea?
[] <- What does a customer pay for a cup of milk tea?
```

প্রথম খোঁজায় supplier-এর দাম, সেটি দেখে model নিজেই দ্বিতীয় প্রশ্নটি লিখেছে। তারপর একই প্রশ্ন আবার করেছে, নতুন কিছু আসেনি, তাই code থামিয়ে দিয়েছে।

তিনটি থামার নিয়ম দেখুন: সর্বোচ্চ ধাপ, নতুন কিছু না পাওয়া, আর model নিজে "যথেষ্ট" বলা। প্রথম দুটি code-এ, কারণ তৃতীয়টির ওপর ভরসা নেই।

### ৩. GraphRAG: সম্পর্কের জাল

"Rahim Dairy বন্ধ হলে কোন কোন জিনিস বিক্রি করা যাবে না?" এক টুকরোয় উত্তর নেই, আছে **সম্পর্কে**:

```python
LINKS = [("Rahim Dairy", "supplies", "milk"), ("milk", "is in", "milk tea"), ("milk", "is in", "cream cake"),
         ("Karwan Bazar", "supplies", "sugar"), ("sugar", "is in", "cream cake"), ("sugar", "is in", "milk tea")]

def reaches(start, most=3):
    found, edge = {}, {start: [start]}
    for _ in range(most):
        edge = {b: path + [b] for a, path in edge.items() for x, _, b in LINKS if x == a and b not in found}
        found |= edge
    return found

for thing, path in reaches("Rahim Dairy").items():
    print(f"{thing:11} {' -> '.join(path)}")
```

```text [আউটপুট]
milk        Rahim Dairy -> milk
milk tea    Rahim Dairy -> milk -> milk tea
cream cake  Rahim Dairy -> milk -> cream cake
```

GraphRAG-এ এই `LINKS` model দিয়ে লেখা থেকে তোলা হয়, সঙ্গে দলের সারাংশ। শক্তিশালী, কিন্তু বানানো দামি, আর ভুল সম্পর্ক একবার ঢুকলে সবখানে ছড়ায়। আপনার সম্পর্কগুলো যদি **আগে থেকেই database-এ** থাকে, তাহলে একটি SQL join-ই GraphRAG।

### ৪. পুরোটা দিয়ে দেওয়া

```python
def cheaper(document_tokens, questions_a_day, price_in=1.0, cached=0.1, rag_tokens=2_000):
    whole = document_tokens * cached * questions_a_day * price_in / 1e6     # after the first call, from cache
    rag = rag_tokens * questions_a_day * price_in / 1e6
    return f"whole ${whole:.2f}, RAG ${rag:.2f} a day"

for tokens in (8_000, 60_000, 900_000):
    print(f"{tokens:7,} tokens:", cheaper(tokens, 1_000))
```

```text [আউটপুট]
  8,000 tokens: whole $0.80, RAG $2.00 a day
 60,000 tokens: whole $6.00, RAG $2.00 a day
900,000 tokens: whole $90.00, RAG $2.00 a day
```

ছোট document-এ পুরোটা দেওয়া সস্তাও, সহজও, ভুলও কম। (ধরে নিয়েছি পুরো document cache-এ থাকে আর cache-এর দাম দশ ভাগের এক; নিজের provider-এর সংখ্যা বসান।)

## বলুন তো, কোন ওষুধ?

"গত বছরের ৪০০টি অভিযোগে মানুষ সবচেয়ে বেশি কী নিয়ে বিরক্ত?" RAG তিনটি অভিযোগ এনে সেগুলোর কথা বলল।

::: details উত্তর দেখুন
এটি খোঁজার প্রশ্ন নয়, **গোনার** প্রশ্ন। আগে প্রতিটি অভিযোগকে ভাগ করুন ([তথ্য তোলা](./extraction)), database-এ রাখুন, তারপর SQL-এ `GROUP BY`। কোনো RAG লাগবে না।
:::

## সাধারণ ভুল

**১. ভুল না পড়ে কৌশল যোগ।** মিতুর ৩০টির মতো আগে গুনুন।

**২. একসাথে তিনটি বদল।** কোনটিতে লাভ হলো জানবেন না। একটি একটি করে, eval-সহ।

**৩. Agentic RAG সব প্রশ্নে।** "কয়টায় খোলে?" প্রশ্নে চার ধাপ। সহজগুলো সোজা পথে, কঠিনগুলো শুধু ওদিকে।

## পাঁচ লাইনে সারাংশ

1. আগে উপসর্গ, তারপর ওষুধ।
2. সবচেয়ে সাধারণ কারণ: তথ্যটিই নেই।
3. কয়েক ধাপের প্রশ্নে agentic, কড়া সীমাসহ।
4. সম্পর্ক জানা থাকলে SQL-ই graph।
5. ছোট document হলে RAG বাদ দিন।

## নিজেকে যাচাই করুন

**১. Agentic RAG-এ দেরি তিন গুণ। কীভাবে মানা যায়?**

::: details উত্তর
শুধু কঠিন প্রশ্নে চালান, প্রতি ধাপ মানুষকে দেখান ("supplier-এর পাতা দেখছি..."), আর একসাথে করা যায় এমন খোঁজা একসাথে।
:::

**২. Contextual retrieval-এ model ভুল পরিচয় লিখলে?**

::: details উত্তর
টুকরোটি ভুল প্রশ্নে আসবে, ঠিক প্রশ্নে আসবে না। কিন্তু উত্তর লেখার সময় আসল টুকরোটিই দিন, পরিচয়টি শুধু খোঁজার জন্য, তাহলে ভুল তথ্য গ্রাহকের কাছে যাবে না।
:::

## হাতে-কলমে

ভুলের তালিকা থেকে "কোন ওষুধ আগে" বের করুন: প্রতিটি ভুলের কারণ গুনে, মোট ভুলের কত অংশ সারবে দেখান।

::: details সমাধান
```python
from collections import Counter

CURE = {"no document": "write it", "broken table": "fix the parser", "many steps": "agentic RAG", "low rank": "reranker"}
mistakes = ["no document"] * 19 + ["broken table"] * 7 + ["many steps"] * 4

for cause, count in Counter(mistakes).most_common():
    print(f"{count / len(mistakes):4.0%} {cause:13} -> {CURE[cause]}")
```

```text [আউটপুট]
 63% no document   -> write it
 23% broken table  -> fix the parser
 13% many steps    -> agentic RAG
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- সাতটি উপসর্গের অন্তত চারটির ওষুধ?
- Agentic RAG-এর তিনটি থামার নিয়ম?
- "সবচেয়ে বেশি কী নিয়ে" প্রশ্নে কী করবেন?
