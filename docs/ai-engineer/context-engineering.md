# ১৩. Context engineering

> **এই অধ্যায় শেষে পারবেন:** প্রতিটি ডাকে model-এর সামনে কী থাকবে, কোন ক্রমে, কতটুকু, একটি বাজেট ধরে সাজাতে।
>
> **আগে জানা দরকার:** [Token](./tokens), [কথোপকথন](./messages)

## গল্প দিয়ে শুরু

মিতুর bot শুরুতে চমৎকার ছিল। তারপর একটু একটু করে যোগ হলো: পুরো মেনু, সব নিয়ম, ২০টি উদাহরণ, পুরো chat, গ্রাহকের তিন বছরের অর্ডার। "বেশি জানলে তো ভালোই।"

এক সকালে bot পুরোনো ঠিকানায় কেক পাঠাতে বলল। নতুন ঠিকানাও context-এ ছিল। দুটোই ছিল। মাঝে ১১ হাজার token।

Prompt-এর ভাষা নিখুঁত ছিল। সমস্যা ছিল **টেবিলের ওপর কাগজের স্তূপে**।

## সহজ করে ভাবুন: সার্জনের টেবিল

অপারেশনের টেবিলে হাসপাতালের সব যন্ত্র রাখা হয় না। রাখা হয় **এই** অপারেশনের যন্ত্র, হাতের নাগালে, পরিষ্কার। বাকিগুলো আলমারিতে, নার্স জানেন কোথায়।

**Prompt engineering** মানে সার্জনকে কী বলব। **Context engineering** মানে টেবিলে কী থাকবে।

## টেবিলে কী কী আসে

```mermaid
flowchart TB
  S[নিয়ম ও tool: প্রায় বদলায় না] --> D[খুঁজে আনা পাতা] --> N[পুরোনো কথার নোট] --> H[শেষ কয়েক পালা] --> Q[এখনকার প্রশ্ন]
```

এই ক্রমের দুটি কারণ। যা বদলায় না তা সামনে থাকলে **prompt caching** কাজ করে, দাম আর সময় কমে ([অধ্যায় ৪১](./cost-latency))। আর প্রশ্নটি শেষে থাকলে model সেটি ভালো ধরে।

## কোডে দেখি

### ১. ভিড়ের ক্ষতি, নিজের চোখে

একই প্রশ্ন, একই উত্তর টেবিলে আছে। একবার একা, একবার অদরকারি কাগজের ভিড়ে:

```python
import time
from llm import chat

RIGHT = "Order 58: Mitu, one lemon cake, deliver to House 9, Road 4."
JUNK = [f"Order {n}: {name}, {n % 5 + 1} milk tea, deliver to House {n % 30}, Road {n % 9}."
        for n, name in enumerate(["Karim", "Bhola", "Mitu", "Salma", "Rahim"] * 24) if n != 58]

def look(pages):
    start = time.perf_counter()
    reply = chat("Orders:\n" + "\n".join(pages) + "\n\nWhere does order 58 go? Answer with only the house and road.")
    return reply.choices[0].message.content.strip(), reply.usage.prompt_tokens, f"{time.perf_counter() - start:.1f}s"

print("alone:   ", look([RIGHT]))
print("in crowd:", look(JUNK[:60] + [RIGHT] + JUNK[60:]))
```

```text [নমুনা আউটপুট]
alone:    ('House 9, Road 4', 54, '2.7s')
in crowd: ('House 9, Road 4', 2999, '68.9s')
```

উত্তর ঠিক থাকলেও দাম আর সময় দেখুন। আর ভিড় যত বাড়ে, যত **কাছাকাছি** জিনিস থাকে (পুরোনো ঠিকানা, আগের দাম), ভুলের সম্ভাবনা তত বাড়ে। এই ক্ষয়কে অনেকে **context rot** বলেন।

### ২. বাজেট

প্রতিটি অংশের একটি সীমা, আর একটি গুরুত্ব। জায়গা কম পড়লে কম জরুরিটি আগে যায়:

```python
def size(text):
    return len(text.split())          # good enough for a demo, use real tokens in your app

def pack(parts, budget):
    """parts: (name, text, importance). 1 is most important. Order on the table stays the same."""
    chosen, left = set(), budget
    for name, text, _ in sorted(parts, key=lambda part: part[2]):
        if size(text) <= left:
            chosen.add(name)
            left -= size(text)
    dropped = [name for name, _, _ in parts if name not in chosen]
    return "\n".join(text for name, text, _ in parts if name in chosen), dropped

parts = [
    ("rules", "Answer for Rina's tea stall in one sentence.", 1),
    ("page", "Cake can be returned within 7 days with the receipt.", 2),
    ("history", "Customer said hello and asked about the weather and the new road and the match.", 4),
    ("note", "Customer is Bhola, no sugar.", 3),
    ("question", "Can I return my cake?", 1),
]
text, dropped = pack(parts, budget=30)
print(text)
print("left out:", dropped)
```

```text [আউটপুট]
Answer for Rina's tea stall in one sentence.
Cake can be returned within 7 days with the receipt.
Customer is Bhola, no sugar.
Can I return my cake?
left out: ['history']
```

কী বাদ গেল, সেটি **log করুন**। নাহলে "bot কেন এটা জানত না?" প্রশ্নের উত্তর কোনোদিন পাবেন না।

### ৩. চারটি কৌশল

| কৌশল | মানে | উদাহরণ |
| --- | --- | --- |
| **বাইরে লেখা** | টেবিলে না রেখে খাতায় | কাজের অগ্রগতি একটি ফাইলে |
| **বেছে আনা** | দরকার হলে তবেই | প্রশ্নের সঙ্গে মেলা তিনটি পাতা |
| **চেপে রাখা** | সারাংশ, ছাঁটাই | পুরোনো chat-এর নোট |
| **আলাদা রাখা** | আলাদা কাজ আলাদা টেবিলে | খোঁজার কাজ অন্য ডাকে, ফেরে শুধু ফল |

### ৪. Tool-এর ফলও কাগজ

Database থেকে পুরো সারি ঢেলে দেওয়া সবচেয়ে সাধারণ অপচয়:

```python
import json

row = {"id": 58, "status": "on the way", "created_at": "2026-12-20T10:22:31.004Z", "updated_at": "2026-12-20T11:02:10.881Z",
       "internal_hash": "9f8a7c6d5e4b3a2f1e0d", "warehouse": None, "rider": {"name": "Jamal", "phone": "017xxxxxxxx", "device": "android-13"}, "eta_minutes": 12}

def for_model(row):
    return f"Order {row['id']} is {row['status']}, about {row['eta_minutes']} minutes left."

print(len(json.dumps(row)), "letters ->", len(for_model(row)), "letters")
print(for_model(row))
```

```text [আউটপুট]
273 letters -> 46 letters
Order 58 is on the way, about 12 minutes left.
```

ছোট, পরিষ্কার, আর rider-এর ফোন নম্বর ভুলেও গ্রাহকের কাছে যাবে না, কারণ model সেটি **দেখেইনি**।

## বলুন তো, কেন cache কাজ করল না?

System prompt-এর প্রথম লাইন: `Now it is 2026-12-26 14:03:22. You are ...`

::: details উত্তর দেখুন
প্রতি সেকেন্ডে প্রথম লাইনটি বদলায়, তাই শুরু থেকে আর কিছুই মেলে না। সময়টি শেষে, প্রশ্নের কাছে রাখুন। আর সত্যিই লাগলে তবেই, সেকেন্ড ছাড়া।
:::

## সাধারণ ভুল

**১. "Window ১০ লাখ, সব দিয়ে দাও।"** ধরে যাওয়া আর কাজে লাগা এক নয়।

**২. একই তথ্য দুই জায়গায়, দুই রকম।** Model যেকোনো একটি মানবে। একটি উৎস রাখুন।

**৩. ভুল উত্তরও history-তে থেকে যাওয়া।** Model নিজের আগের ভুলকে সত্যি ধরে এগোয়। ভুল ধরা পড়লে সেই পালা সরিয়ে নতুন করে শুরু করুন।

## পাঁচ লাইনে সারাংশ

1. বেশিরভাগ খারাপ উত্তরের কারণ খারাপ টেবিল, খারাপ model নয়।
2. যা বদলায় না সামনে, প্রশ্ন শেষে।
3. বাজেট রাখুন, কী বাদ গেল log করুন।
4. বাইরে লেখা, বেছে আনা, চেপে রাখা, আলাদা রাখা।
5. যা দেখানোর দরকার নেই, তা দেখাবেন না।

## নিজেকে যাচাই করুন

**১. উত্তর ভুল হলে প্রথম কী দেখবেন?**

::: details উত্তর
Model-এর কাছে **ঠিক যা গিয়েছিল**, পুরোটা, নিজের চোখে পড়ুন। নিজেকে জিজ্ঞেস করুন: শুধু এটুকু পড়ে আমি কি ঠিক উত্তর দিতে পারতাম?
:::

**২. ২০টি tool-এর বর্ণনা প্রতি ডাকে যায়। সমস্যা?**

::: details উত্তর
টাকা, আর model ভুল tool বাছে। এই কাজের জন্য দরকারি কয়টি দিন, বাকিগুলো দরকারে খুঁজে আনুন।
:::

## হাতে-কলমে

`assemble(rules, pages, note, history, question)` লিখুন: `messages` বানায় ঠিক ক্রমে, খালি অংশ বাদ দিয়ে।

::: details সমাধান
```python
def assemble(rules, pages, note, history, question):
    system = [rules]
    if note:
        system.append(f"<earlier>\n{note}\n</earlier>")
    ask_now = question
    if pages:
        ask_now = "<pages>\n" + "\n".join(pages) + f"\n</pages>\n\n{question}"
    return [{"role": "system", "content": "\n\n".join(system)}, *history, {"role": "user", "content": ask_now}]

for message in assemble("Be kind.", ["Cake: 7 days."], "", [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "Hello!"}], "Return cake?"):
    print(message)
```

```text [আউটপুট]
{'role': 'system', 'content': 'Be kind.'}
{'role': 'user', 'content': 'hi'}
{'role': 'assistant', 'content': 'Hello!'}
{'role': 'user', 'content': '<pages>\nCake: 7 days.\n</pages>\n\nReturn cake?'}
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Prompt আর context engineering-এর তফাত?
- চারটি কৌশল?
- ক্রম কেন গুরুত্বপূর্ণ?
