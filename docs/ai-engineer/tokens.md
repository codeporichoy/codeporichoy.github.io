# ৩. Token, context window ও বিল

> **এই অধ্যায় শেষে পারবেন:** একটি feature মাসে কত খরচ করবে, code লেখার আগেই হিসাব করতে।
>
> **আগে জানা দরকার:** [LLM কীভাবে কাজ করে](./how-llm-works)

## গল্প দিয়ে শুরু

মিতু support bot চালু করলেন। প্রতিটি উত্তরে খরচ কয়েক পয়সা, কে গোনে? মাস শেষে বিল এলো ভাবনার দশ গুণ।

খুঁজে দেখা গেল দুটি কারণ। প্রতিটি প্রশ্নের সঙ্গে পুরো নিয়মের বই যাচ্ছিল। আর গ্রাহকরা লিখছিলেন **বাংলায়**, যেখানে একই কথায় বেশি token লাগে।

## সহজ করে ভাবুন: Lego-র টুকরো

Model শব্দ দেখে না, অক্ষরও না। দেখে **token**: আগে থেকে ঠিক করা টুকরোর একটি বাক্স। "tea" হয়তো এক টুকরো, কম চেনা শব্দ কয়েক টুকরো জুড়ে। যে ভাষার লেখা বাক্স বানানোর সময় বেশি ছিল, তার শব্দের জন্য বড় টুকরো আছে। বাকিদের ছোট ছোট টুকরো দিয়ে গড়তে হয়।

দাম, গতি আর জায়গা, তিনটিই মাপা হয় token-এ।

## কোডে দেখি

### ১. টুকরো দেখা

`tiktoken` OpenAI-এর কিছু model-এর tokenizer। অন্য model-এর বাক্স আলাদা, কিন্তু ধারণা এক। (`pip install tiktoken`)

```python
import tiktoken

box = tiktoken.get_encoding("o200k_base")

for text in ("I want hot tea", "আমি গরম চা চাই", "ami gorom cha chai"):
    print(f"{len(text):3} letters {len(box.encode(text)):3} tokens  {text}")

print([box.decode([t]) for t in box.encode("unbelievably hot samosa")])
```

```text [আউটপুট]
 14 letters   4 tokens  I want hot tea
 14 letters   6 tokens  আমি গরম চা চাই
 18 letters   5 tokens  ami gorom cha chai
['un', 'bel', 'ievably', ' hot', ' sam', 'osa']
```

### ২. একই কথা, আলাদা দাম

```python
english = "Your order is ready. Please collect it from the counter before nine tonight."
bangla = "আপনার অর্ডার তৈরি। অনুগ্রহ করে আজ রাত নয়টার আগে কাউন্টার থেকে নিয়ে যান।"

old_box = tiktoken.get_encoding("cl100k_base")
for name, encoder in (("older tokenizer", old_box), ("newer tokenizer", box)):
    e, b = len(encoder.encode(english)), len(encoder.encode(bangla))
    print(f"{name}: english {e}, bangla {b}, ratio {b / e:.1f}")
```

```text [আউটপুট]
older tokenizer: english 15, bangla 88, ratio 5.9
newer tokenizer: english 15, bangla 23, ratio 1.5
```

নতুন tokenizer-গুলো বাংলায় অনেক ভালো, পুরোনোটিতে তফাত ছিল প্রায় ছয় গুণ। তবু সমান নয়। তাই ইংরেজি blog-এর "১০০০ token মানে ৭৫০ শব্দ" বাংলায় খাটে না। **নিজের আসল লেখা দিয়ে, নিজের model-এ মাপুন।**

### ৩. Model নিজেই বলে দেয়

আন্দাজের দরকার নেই, প্রতিটি উত্তরের সঙ্গে হিসাব আসে:

```python
from llm import chat

reply = chat("Write one line to welcome a customer to a tea stall.")
print(reply.choices[0].message.content.strip())
print("in:", reply.usage.prompt_tokens, "out:", reply.usage.completion_tokens, "why it stopped:", reply.choices[0].finish_reason)
```

```text [নমুনা আউটপুট]
Welcome in, and may your day be as refreshing as our freshly brewed tea!
in: 24 out: 17 why it stopped: stop
```

`finish_reason` দেখার অভ্যাস করুন। `stop` মানে কথা শেষ, `length` মানে জায়গা ফুরিয়েছে, উত্তর **মাঝপথে কাটা**:

```python
cut = chat("Tell me the story of a tea stall.", max_tokens=15)
print(repr(cut.choices[0].message.content), cut.choices[0].finish_reason)
```

```text [নমুনা আউটপুট]
'In the heart of an old, winding alleyway in Kyoto, where cherry' length
```

### ৪. মাসের বিল, আগেই

ঢোকা আর বেরোনোর দাম আলাদা, বেরোনোরটি সাধারণত কয়েক গুণ। দাম ধরা হয় প্রতি ১০ লাখ token-এ:

```python
def monthly_cost(chats_a_day, tokens_in, tokens_out, price_in, price_out):
    one = (tokens_in * price_in + tokens_out * price_out) / 1_000_000
    return one * chats_a_day * 30

plans = {
    "whole rule book, big model": (30_000, 300, 4.0, 20.0),
    "two right pages, big model": (1_500, 300, 4.0, 20.0),
    "two right pages, small model": (1_500, 300, 0.1, 0.5),
}
for name, plan in plans.items():
    print(f"{name:30} ${monthly_cost(2_000, *plan):9,.2f}")
```

```text [আউটপুট]
whole rule book, big model     $ 7,560.00
two right pages, big model     $   720.00
two right pages, small model   $    18.00
```

দামগুলো উদাহরণ, provider-এর পাতা থেকে আজকেরটি নিন। শিক্ষাটি বদলাবে না: **কী পাঠাচ্ছেন** আর **কোন model**, বিল এই দুটিতে।

## Context window

Model একবারে যত token দেখতে পারে: নির্দেশ, document, আগের কথা **আর তার নিজের উত্তর**, সব মিলিয়ে। এখন অনেক model-এর window কয়েক লাখ, এমনকি ১০ লাখ token।

তবু পুরোটা ভরা ভালো বুদ্ধি নয়: প্রতিবার টাকা, প্রতিবার অপেক্ষা, আর হাজার পাতার মাঝখানের একটি লাইন model-ও অনেক সময় এড়িয়ে যায়।

::: warning Ollama-য় একটি ফাঁদ
Ollama নিজে থেকে যে context ধরে, তা model-এর সর্বোচ্চের চেয়ে অনেক ছোট হতে পারে। বেশি লেখা দিলে পুরোনো অংশ কেটে যেতে পারে, কোনো error ছাড়াই। `ollama ps`-এ `CONTEXT` ঘরটি দেখুন, দরকারে `OLLAMA_CONTEXT_LENGTH` বাড়ান।
:::

## বলুন তো, আউটপুট কী?

প্রতিটি প্রশ্নে আগের সব কথা আবার পাঠাতে হয়। প্রতি পালায় ২০০ token যোগ হলে, ১০ পালায় মোট কত token **পাঠানো** হলো?

```python
print(sum(200 * turn for turn in range(1, 11)))
```

::: details উত্তর দেখুন
```text [আউটপুট]
11000
```
২,০০০ নয়। প্রথম কথাটির দাম দশবার দিয়েছেন। লম্বা chat-এর খরচ বাড়ে সিঁড়ির মতো, তাই [পরের অধ্যায়ে](./messages) ছাঁটাই।
:::

## সাধারণ ভুল

**১. শব্দ গুনে token ধরা**, বিশেষ করে বাংলা, code বা JSON-এ।

**২. `max_tokens` ছোট রেখে JSON চাওয়া।** মাঝপথে কাটা JSON পড়া যায় না। `finish_reason` দেখুন।

**৩. Reasoning-এর token ভোলা।** ভাবা অংশটিও বেরোনো token, দেখা না গেলেও দাম আছে।

## পাঁচ লাইনে সারাংশ

1. Model দেখে token, শব্দ নয়।
2. বাংলায় সাধারণত বেশি token, নিজের লেখায় মাপুন।
3. বেরোনো token ঢোকার চেয়ে দামি।
4. Window বড় মানেই ভরতে হবে, তা নয়।
5. `usage` আর `finish_reason` প্রতিবার log করুন।

## নিজেকে যাচাই করুন

**১. উত্তর অর্ধেকে থেমে গেল, error নেই। কেন?**

::: details উত্তর
`finish_reason` সম্ভবত `length`: `max_tokens` বা window ফুরিয়েছে। সীমা বাড়ান বা ছোট উত্তর চান।
:::

**২. খরচ অর্ধেক করার প্রথম চেষ্টা কী?**

::: details উত্তর
কম পাঠানো: অদরকারি document, পুরোনো কথা, লম্বা নির্দেশ। তারপর ছোট model, [eval](./eval-sets) দিয়ে মেপে।
:::

## হাতে-কলমে

`fits(parts, window, reply)` লিখুন: লেখার টুকরোগুলো ক্রমে নেয়, উত্তরের জায়গা রেখে যতগুলো ধরে ততগুলো ফেরত দেয়।

::: details সমাধান
```python
def fits(parts, window, reply):
    room, kept = window - reply, []
    for part in parts:
        size = len(box.encode(part))
        if size > room:
            break
        room -= size
        kept.append(part)
    return kept, room

rules = ["Cake can be returned within 7 days.", "Delivery is free above 500 taka.", "We open at 7 in the morning."]
print(fits(rules, window=40, reply=20))
```

```text [আউটপুট]
(['Cake can be returned within 7 days.', 'Delivery is free above 500 taka.'], 3)
```

ক্রম গুরুত্বপূর্ণ: সবচেয়ে দরকারি টুকরো আগে দিন, কারণ বাদ পড়বে শেষেরগুলো।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একটি feature-এর মাসের খরচ কীভাবে হিসাব করবেন?
- `finish_reason` কোন দুটি মান বেশি দেখবেন, মানে কী?
- বড় window ভরে ফেলা কেন খারাপ?
