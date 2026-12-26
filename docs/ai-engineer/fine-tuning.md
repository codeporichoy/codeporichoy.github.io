# ৪৪. Fine-tuning কখন, কখন না

> **এই অধ্যায় শেষে পারবেন:** কেউ "চলুন fine-tune করি" বললে ঠিক প্রশ্নগুলো করতে, আর সত্যিই লাগলে data তৈরি ও ফল মাপতে।
>
> **আগে জানা দরকার:** [ভালো prompt](./prompting), [প্রথম RAG](./rag), [Eval set](./eval-sets)

## গল্প দিয়ে শুরু

মিতুর প্রথম ইচ্ছা মনে আছে? দোকানের নিয়ম fine-tuning করে শেখানো। তিনি সত্যিই একবার করেছিলেন। দুই সপ্তাহ পরে model সুন্দর দোকানি-ভঙ্গিতে, আত্মবিশ্বাসে, **পুরোনো দাম** বলছিল। আর কোন পাতা থেকে বলছে, জিজ্ঞেস করলে চুপ।

## সহজ করে ভাবুন: স্বভাব আর তথ্য

নতুন কর্মচারীকে দুভাবে গড়া যায়। **বই হাতে দেওয়া**: নিয়ম, দাম, ঠিকানা। **দিনের পর দিন পাশে রেখে অভ্যাস করানো**: কীভাবে কথা বলতে হয়, চিঠির ধরন, কোনটি কোন তাকে যায়।

Fine-tuning দ্বিতীয়টি। **স্বভাব শেখায়, তথ্য নয়।**

| চাই | ওষুধ |
| --- | --- |
| নতুন বা বদলানো তথ্য | RAG |
| Database-এর খবর | Tool |
| উত্তরের গড়ন ঠিক | Structured output |
| একটু অন্য ভঙ্গি | Prompt, ৩-৫টি উদাহরণ |
| লাখো ডাকে একই ছোট কাজ, সস্তায় | **Fine-tune করা ছোট model** |
| Prompt-এ বলে বোঝানো যায় না এমন ধারাবাহিক ধরন | **Fine-tuning** |
| বিশেষ ভাষা বা ক্ষেত্র, যেখানে model দুর্বল | Fine-tuning, অনেক data |

## আগে এই তালিকা শেষ করুন

**১. Eval আছে** → **২. ভালো prompt** → **৩. উদাহরণসহ prompt** → **৪. RAG বা tool** → **৫. বড় model দিয়ে সম্ভব কি না দেখা** → **৬. তবু ফাঁক? এবার fine-tuning**

৫ নম্বরটি জরুরি: সবচেয়ে ভালো model-ও না পারলে সমস্যা সম্ভবত data বা কাজের সংজ্ঞায়।

## কোডে দেখি

### ১. হিসাব: লাভ হবে তো?

```python
def months_to_earn_back(calls_a_month, big_cost, small_cost, people_hours, hour_price=15, training=50, upkeep=100):
    once = people_hours * hour_price + training
    saved = calls_a_month * (big_cost - small_cost) - upkeep
    return f"saves {saved:,.0f} dollars a month, " + (f"paid back in {once / saved:.1f} months" if saved > 0 else "never pays back")

print("  5,000 calls:", months_to_earn_back(5_000, 0.004, 0.0004, people_hours=80))
print("500,000 calls:", months_to_earn_back(500_000, 0.004, 0.0004, people_hours=80))
```

```text [আউটপুট]
  5,000 calls: saves -82 dollars a month, never pays back
500,000 calls: saves 1,700 dollars a month, paid back in 0.7 months
```

`upkeep` ভুলবেন না: নতুন উদাহরণ, নতুন version, আবার শেখানো, আবার eval। Fine-tune করা model একটি **পোষা প্রাণী**, একবার কিনলেই শেষ নয়।

### ২. Data তৈরি

প্রতি লাইনে একটি উদাহরণ, ঠিক যেভাবে app-এ ডাক যাবে:

```python
import json, random, re

random.seed(0)
kinds = {"late": ["Tea came late", "Waited two hours", "দেরিতে এসেছে", "Still waiting for my cake"],
         "taste": ["Too sweet", "Tea was cold", "চিনি বেশি", "Cake was dry"],
         "praise": ["Lovely tea", "Best cake in Dhaka", "খুব ভালো", "Too sweet"]}
raw = [(text, kind) for kind, texts in kinds.items() for text in texts] + [("lovely tea!", "praise"), ("Call me at 01712345678, tea was cold", "taste")]

def clean(rows):
    seen, good, dropped = {}, [], []
    for text, kind in rows:
        key = " ".join(re.findall(r"\w+", text.lower()))
        if re.search(r"01[3-9]\d{8}", text):
            dropped.append(("private", text))
        elif key in seen and seen[key] != kind:
            dropped.append(("two answers", text))
            good = [row for row in good if row[0].lower() != text.lower()]      # we cannot trust the first one either
        elif key in seen:
            dropped.append(("repeated", text))
        else:
            seen[key] = kind
            good.append((text, kind))
    return good, dropped

good, dropped = clean(raw)
random.shuffle(good)
cut = round(len(good) * 0.8)
train, test = good[:cut], good[cut:]
line = lambda text, kind: json.dumps({"messages": [{"role": "system", "content": "Sort the review: late, taste or praise."}, {"role": "user", "content": text}, {"role": "assistant", "content": kind}]}, ensure_ascii=False)
print("dropped:", dropped)
print(len(train), "to learn,", len(test), "to test")
print(line(*train[0]))
```

```text [আউটপুট]
dropped: [('two answers', 'Too sweet'), ('repeated', 'lovely tea!'), ('private', 'Call me at 01712345678, tea was cold')]
8 to learn, 2 to test
{"messages": [{"role": "system", "content": "Sort the review: late, taste or praise."}, {"role": "user", "content": "Lovely tea"}, {"role": "assistant", "content": "praise"}]}
```

"Too sweet" দুই ঘরে ছিল। মানুষ নিজেরাই একমত না হলে model কী শিখবে? এমন অমিলগুলো মেটানোই data তৈরির অর্ধেক কাজ।

::: warning কত উদাহরণ
৫০-১০০টি **ভালো** উদাহরণে গড়ন আর ভঙ্গি শেখা শুরু হয়। কঠিন ভাগ করার কাজে কয়েক শ থেকে কয়েক হাজার। ১০ হাজার এলোমেলোর চেয়ে ৫০০টি যত্ন করে দেখা ভালো।
:::

### ৩. ভেতরে কী ঘটে: LoRA

পুরো model-এর কোটি কোটি সংখ্যা বদলানো দামি। **LoRA** মূল সংখ্যাগুলো ছোঁয় না, পাশে দুটি সরু টেবিল শেখে, যাদের গুণফল একটি ছোট "সংশোধন":

```python
import numpy as np

rng = np.random.default_rng(0)
size, rank = 1024, 8
W = rng.normal(size=(size, size))               # the big table, frozen
A, B = rng.normal(size=(rank, size)) * 0.01, np.zeros((size, rank))     # two thin tables, trained

x = rng.normal(size=size)
print("changes nothing at the start:", np.allclose(W @ x, (W + B @ A) @ x))
print(f"numbers to train: {A.size + B.size:,} instead of {W.size:,} ({(A.size + B.size) / W.size:.1%})")
```

```text [আউটপুট]
changes nothing at the start: True
numbers to train: 16,384 instead of 1,048,576 (1.6%)
```

**QLoRA** একই জিনিস, শুধু বড় টেবিলটি ৪-bit-এ রেখে, তাই সাধারণ একটি GPU-তেও হয়। কীভাবে শেখানো হয়, DPO আর RLHF কী, সেটি [LLM Engineer](/llm-engineer/) আর [Gen AI Engineer](/genai-engineer/) বইয়ের কাজ।

### ৪. ফল মাপা

আলাদা রাখা অংশে, **তিনটি** জিনিস পাশাপাশি:

| | ঠিক | দাম |
| --- | --- | --- |
| ছোট model, ভালো prompt | ? | সস্তা |
| ছোট model, fine-tuned | ? | সস্তা + রক্ষণাবেক্ষণ |
| বড় model, ভালো prompt | ? | দামি |

মাঝেরটি প্রথমটিকে **স্পষ্টভাবে** না হারালে ফেলে দিন। আর পুরোনো কাজগুলোও মাপুন: নতুন স্বভাব শিখতে গিয়ে model পুরোনো গুণ ভুলে যেতে পারে (catastrophic forgetting)।

## Distillation: বড়টি শিক্ষক

চেনা, লাভজনক পথ: বড় model দিয়ে হাজার কয়েক উত্তর বানান, মানুষ দেখে খারাপগুলো ফেলে দিন, সেগুলো দিয়ে ছোট model-কে শেখান। তবে আগে শর্তাবলি পড়ুন: অনেক provider তাদের উত্তর দিয়ে **প্রতিযোগী** model বানাতে দেয় না।

## বলুন তো, fine-tuning?

(ক) "নতুন menu শেখাতে হবে"। (খ) "দিনে ১০ লাখ পণ্যের নাম ১২টি ঘরে ভাগ"। (গ) "মাঝে মাঝে JSON ভাঙে"।

::: details উত্তর দেখুন
(ক) না, RAG। (খ) হ্যাঁ, খুব ভালো কারণ। এমনকি LLM-ও না লাগতে পারে, [embedding](./embeddings)-এর ওপর ছোট একটি classifier আগে দেখুন। (গ) না, structured output।
:::

## সাধারণ ভুল

**১. Eval ছাড়া শুরু।** ভালো হলো কি না জানার উপায়ই নেই।

**২. পরীক্ষার উদাহরণ শেখার মধ্যে।** প্রায়-একই লেখাও। ৯৯% দেখাবে, আসলে ৮০%।

**৩. ভিত্তি model বন্ধ হওয়া ভুলে যাওয়া।** নতুন ভিত্তিতে আবার শেখাতে হবে। তাই **data আর eval-ই আপনার আসল সম্পদ**, model নয়।

## পাঁচ লাইনে সারাংশ

1. Fine-tuning স্বভাব শেখায়, তথ্য নয়।
2. আগে prompt, উদাহরণ, RAG, tool।
3. লাভ হিসাব করুন, রক্ষণাবেক্ষণসহ।
4. অল্প কিন্তু পরিষ্কার, একমত data।
5. ভালো prompt-এর ছোট model-কে না হারালে ফেলে দিন।

## নিজেকে যাচাই করুন

**১. "আমাদের data-তে fine-tune করলে hallucination কমবে"?**

::: details উত্তর
তথ্যের hallucination কমার বদলে বাড়তেও পারে: সে আত্মবিশ্বাসী ভঙ্গি শেখে, তথ্য শেখে আধা-আধি। কমাতে চাইলে পাতা দিন, উদ্ধৃতি মেলান, আর "জানি না" বলতে দিন। "জানি না" বলার **অভ্যাসটি** অবশ্য fine-tuning-এ শেখানো যায়।
:::

**২. Fine-tune আর RAG একসাথে?**

::: details উত্তর
যায়, ভালোই যায়: ছোট model-কে শেখানো হয় "পাতা দেখে, আমাদের গড়নে, উদ্ধৃতিসহ উত্তর দিতে"; তথ্য আসে পাতা থেকে।
:::

## হাতে-কলমে

শেখার আর পরীক্ষার data-তে **প্রায় একই** লেখা আছে কি না ধরুন, শব্দের মিল দিয়ে।

::: details সমাধান
```python
def leaks(train, test, least=0.7):
    words = lambda text: set(re.findall(r"\w+", text.lower()))
    return [(a, b) for a in test for b in train if len(words(a) & words(b)) / len(words(a) | words(b)) >= least]

print(leaks(["The tea came very late today", "Lovely cake"], ["the tea came late today", "Too much sugar"]))
```

```text [আউটপুট]
[('the tea came late today', 'The tea came very late today')]
```

অর্থে একই কিন্তু শব্দে আলাদা হলে embedding দিয়ে একই কাজ করুন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- স্বভাব আর তথ্য: কোনটির জন্য কী?
- ছয় ধাপের তালিকা?
- LoRA কেন সস্তা?
