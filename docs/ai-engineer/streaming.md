# ৫. Streaming: প্রথম শব্দ দ্রুত

> **এই অধ্যায় শেষে পারবেন:** উত্তর তৈরি হতে হতেই মানুষকে দেখাতে, আর "ধীর" কথাটিকে দুটি সংখ্যায় মাপতে।
>
> **আগে জানা দরকার:** [কথোপকথন](./messages), [Python generator](/python/iter-gen)

## গল্প দিয়ে শুরু

মিতুর bot উত্তর দেয় ৮ সেকেন্ডে। গ্রাহকরা ৪ সেকেন্ডেই পাতা বন্ধ করে দেন। মিতু ছোট model নিলেন, ৬ সেকেন্ড। তবু একই।

করিম একটিও সংখ্যা কমালেন না। শুধু লেখাটি তৈরি হতে হতে দেখাতে শুরু করলেন। মোট সময় এখনো ৮ সেকেন্ড, কিন্তু প্রথম শব্দ আসে এক সেকেন্ডের আগেই। কেউ আর পাতা বন্ধ করেন না।

## সহজ করে ভাবুন: পুরো থালা, না গরম গরম লুচি

সব লুচি ভাজা শেষ করে থালা সাজিয়ে আনলে আধা ঘণ্টা খিদে নিয়ে বসে থাকা। একটি একটি করে গরম দিলে মেহমান প্রথম মিনিটেই খাচ্ছেন। রান্নার মোট সময় একই, **অপেক্ষা** আলাদা।

Model এমনিতেই একটি একটি token বানায়। Streaming মানে শুধু সেগুলো জমিয়ে না রাখা।

## কোডে দেখি

### ১. একটি একটি করে

```python
from llm import MODEL, client

def stream(prompt, **options):
    settings = {"model": MODEL, "temperature": 0, "seed": 1, "reasoning_effort": "none"} | options
    reply = client.chat.completions.create(messages=[{"role": "user", "content": prompt}], stream=True, **settings)
    for piece in reply:
        if piece.choices and piece.choices[0].delta.content:
            yield piece.choices[0].delta.content

pieces = list(stream("Name three kinds of tea, separated by commas."))
print(pieces)
print("".join(pieces))
```

```text [নমুনা আউটপুট]
['Black', ' tea', ',', ' green', ' tea', ',', ' white', ' tea']
Black tea, green tea, white tea
```

Terminal-এ সরাসরি দেখতে `print(piece, end="", flush=True)`। `flush` না দিলে Python নিজেই জমিয়ে রাখে, streaming করেও লাভ নেই।

### ২. দুটি সংখ্যা

```python
import time

def timing(prompt, **options):
    start = time.perf_counter()
    first, count = None, 0
    for _ in stream(prompt, **options):
        first = first or time.perf_counter() - start
        count += 1
    total = time.perf_counter() - start
    return {"first piece": round(first, 1), "total": round(total, 1), "pieces a second": round((count - 1) / (total - first), 1)}

stream_ready = list(stream("hi", max_tokens=1))      # wake the model up first
print("short question:", timing("Explain how to make milk tea.", max_tokens=80))
print("long question: ", timing("Rules: be kind. " * 300 + "Explain how to make milk tea.", max_tokens=80))
```

```text [নমুনা আউটপুট]
short question: {'first piece': 1.0, 'total': 8.1, 'pieces a second': 10.3}
long question:  {'first piece': 37.1, 'total': 45.7, 'pieces a second': 8.9}
```

| সংখ্যা | নাম | কে ঠিক করে |
| --- | --- | --- |
| প্রথম টুকরো | **TTFT** (time to first token) | প্রশ্ন কত লম্বা, লাইনে কত ভিড় |
| পরের গতি | token প্রতি সেকেন্ড | model-এর আকার, যন্ত্র |

লম্বা প্রশ্নে শুধু প্রথম সংখ্যাটি বাড়ল। তাই "ধীর" শুনলে আগে জিজ্ঞেস করুন, **কোনটি?** (সংখ্যাগুলো একটি সাধারণ laptop-এর CPU-তে; GPU-তে বা provider-এর কাছে অনেক দ্রুত।)

### ৩. মাঝপথে যাচাইয়ের সমস্যা

Streaming-এ মানুষ লেখা দেখে ফেলেন, আপনি যাচাই করার **আগেই**। একটি আপস: বাক্য শেষ হলে তবে ছাড়া।

```python
def by_sentence(pieces):
    waiting = ""
    for piece in pieces:
        waiting += piece
        while (end := min((i for i in (waiting.find(c) for c in ".?!।") if i >= 0), default=-1)) >= 0:
            yield waiting[:end + 1].strip()
            waiting = waiting[end + 1:]
    if waiting.strip():
        yield waiting.strip()

fake = ["Your c", "ake is rea", "dy. Come bef", "ore nine! আজ ", "বন্ধ। Th", "anks"]
for sentence in by_sentence(fake):
    print("->", sentence)
```

```text [আউটপুট]
-> Your cake is ready.
-> Come before nine!
-> আজ বন্ধ।
-> Thanks
```

প্রতি বাক্যে নিষিদ্ধ কিছু আছে কি না দেখে তবে পাঠানো যায়। Voice app-এও এই কৌশল, কারণ আধখানা শব্দ উচ্চারণ করা যায় না। (দশমিক সংখ্যা, "Dr." এগুলোতে ঠকবে, আসল কাজে নিয়ম একটু বাড়াতে হয়।)

### ৪. মানুষ চলে গেলে থামুন

```python
def talk():
    try:
        for word in ("milk", "tea", "is", "ready"):
            yield word
    finally:
        print("[stopped, no more tokens paid for]")

answer = talk()
print(next(answer), next(answer))
answer.close()
```

```text [আউটপুট]
milk tea
[stopped, no more tokens paid for]
```

আসল `stream`-এও একই কথা: পাতা বন্ধ হলে model-এর সঙ্গে সংযোগটিও বন্ধ করুন (`reply.close()`)। নাহলে কেউ পড়ছে না এমন লেখার দামও দিচ্ছেন।

## বলুন তো, কোথায় streaming নয়?

(ক) chat, (খ) message ভাগ করা (`question`/`order`), (গ) রাতে ৫ হাজার review-এর সারাংশ, (ঘ) JSON-এ অর্ডার।

::: details উত্তর দেখুন
শুধু (ক)-তে লাভ। (খ) এক শব্দ। (গ) কেউ বসে দেখছে না। (ঘ) আধখানা JSON কাজে লাগে না। Streaming মানুষের চোখের জন্য, code-এর জন্য নয়।
:::

## সাধারণ ভুল

**১. মাঝের কেউ জমিয়ে রাখছে।** App stream করছে, কিন্তু nginx বা অন্য proxy পুরোটা জমিয়ে একবারে দিচ্ছে। Buffering বন্ধ করুন ([অধ্যায় ৩৮](./api))।

**২. History-তে জমা না রাখা।** শেষে সব টুকরো জুড়ে পুরো উত্তরটি রাখুন, নাহলে পরের পালায় bot নিজের কথা ভুলে যায়।

**৩. মাঝপথে ছিঁড়লে চুপ থাকা।** অর্ধেক লেখার নিচে "আবার চেষ্টা করুন" দেখান।

## পাঁচ লাইনে সারাংশ

1. Streaming মোট সময় কমায় না, অপেক্ষা কমায়।
2. মাপুন দুটি: প্রথম token আর পরের গতি।
3. লম্বা প্রশ্ন প্রথম token-কে দেরি করায়।
4. যাচাই লাগলে বাক্য ধরে ছাড়ুন।
5. মানুষ চলে গেলে model-কেও থামান।

## নিজেকে যাচাই করুন

**১. TTFT ৫ সেকেন্ড, তারপর লেখা দ্রুত। কী করবেন?**

::: details উত্তর
প্রশ্ন ছোট করুন, না বদলানো অংশ সামনে রেখে [prompt caching](./cost-latency) নিন, আর দেখুন আগে কোনো ধীর কাজ (খোঁজা, database) হচ্ছে কি না।
:::

**২. ততক্ষণ মানুষকে কী দেখাবেন?**

::: details উত্তর
সত্যি অবস্থা: "নিয়মের পাতা খুঁজছি..."। খালি পাতার চেয়ে অনেক ভালো।
:::

## হাতে-কলমে

`watched(pieces, banned)` লিখুন: বাক্য ধরে ছাড়ে, নিষিদ্ধ শব্দ পেলে সেই বাক্যের বদলে একটি ভদ্র কথা দিয়ে থেমে যায়।

::: details সমাধান
```python
def watched(pieces, banned):
    for sentence in by_sentence(pieces):
        if any(word in sentence.lower() for word in banned):
            yield "A person from our shop will continue."
            return
        yield sentence

print(list(watched(["We are open. Our sup", "plier pays 40 taka. Come soon."], {"supplier"})))
```

```text [আউটপুট]
['We are open.', 'A person from our shop will continue.']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- TTFT কী, কীসে বাড়ে?
- Streaming-এ যাচাই কীভাবে করবেন?
- কোন কাজে streaming লাগে না?
