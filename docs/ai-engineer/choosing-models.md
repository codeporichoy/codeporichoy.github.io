# ৭. Model বাছা

> **এই অধ্যায় শেষে পারবেন:** বিজ্ঞাপন বা leaderboard দেখে নয়, নিজের কাজ আর নিজের সংখ্যা দেখে model বাছতে।
>
> **আগে জানা দরকার:** [Token ও বিল](./tokens)

## গল্প দিয়ে শুরু

করিম সবচেয়ে নামী, সবচেয়ে দামি model নিলেন message ভাগ করতে। মিতু একটি ছোট, ফ্রি model নিলেন। ১০০টি message-এ করিমের ৯৮টি ঠিক, মিতুর ৯৭টি। করিমের বিল মাসে কয়েকশো ডলার।

পরের সপ্তাহে উল্টো ঘটনা। চুক্তিপত্র পড়ে ঝুঁকি বের করতে মিতুর ছোট model অর্ধেক বাদ দিল।

"সেরা model" বলে কিছু নেই। আছে **এই কাজের জন্য যথেষ্ট** model।

## সহজ করে ভাবুন: গাড়ি কেনা

বাজারে যেতে truck লাগে না, বাড়ি বদলাতে সাইকেল চলে না। আগে জিজ্ঞেস করেন কী বইব, কত দূর, কত টাকা। তারপর গাড়ি।

## পাঁচটি প্রশ্ন

| প্রশ্ন | কেন |
| --- | --- |
| **কাজটি কত কঠিন?** | ভাগ করা আর তথ্য তোলা ছোট model পারে; অনেক ধাপের যুক্তি, কঠিন code বড়টির |
| **তথ্য বাইরে যেতে পারে?** | না পারলে নিজের server-এ open-weight model |
| **বাংলা কেমন?** | ইংরেজিতে সেরা মানেই বাংলায় সেরা নয়, নিজে মাপুন |
| **কত দ্রুত, কত দামে?** | Chat-এ প্রথম token, রাতের কাজে শুধু দাম |
| **কী কী লাগবে?** | ছবি, tool, structured output, লম্বা context |

### Closed আর open-weight

| | Closed (API) | Open-weight (নিজে চালানো যায়) |
| --- | --- | --- |
| উদাহরণ | Claude, GPT, Gemini | Qwen, Gemma, Llama, DeepSeek, Mistral-এর অনেকগুলো |
| শুরু | পাঁচ মিনিটে | যন্ত্র আর মানুষ লাগে (বা কারও hosting) |
| সবচেয়ে কঠিন কাজ | সাধারণত এগিয়ে | কাছাকাছি আসছে |
| তথ্য | Provider-এর কাছে যায় | আপনার কাছেই থাকতে পারে |
| বদল | Provider পুরোনো version বন্ধ করতে পারে | ফাইলটি আপনার |

**Open-weight আর open source এক নয়।** Weight পাওয়া যায়, কিন্তু licence-এ শর্ত থাকতে পারে: ব্যবসায় ব্যবহার, আকারের সীমা, নাম উল্লেখ। ব্যবহারের আগে licence পড়ুন।

## কোডে দেখি

### ১. ছোট একটি দৌড়

নাম শুনে নয়, নিজের উদাহরণে। দুটি আকার পাশাপাশি:

```python
import time
from llm import ask

CASES = [
    ("Do you have sugar free cake?", "question"),
    ("cha ta ekdom thanda chilo, taka ferot chai", "complaint"),
    ("ek cup dudh cha ar duita shingara pathan", "order"),
    ("Great, another hour of waiting. Love it.", "complaint"),
    ("Is it true that you close on Friday?", "question"),
    ("Send the usual to my office", "order"),
    ("আমার কেকটা ভাঙা এসেছে", "complaint"),
    ("আজ কি দোকান খোলা?", "question"),
]
PROMPT = """You sort messages for a tea stall.
Answer with exactly one word: question, complaint or order.

Message: """

def race(model):
    start, wrong = time.perf_counter(), []
    for text, want in CASES:
        got = ask(PROMPT + text, model=model).strip(".").lower()
        if got != want:
            wrong.append((text, got[:20]))
    seconds = (time.perf_counter() - start) / len(CASES)
    return f"{len(CASES) - len(wrong)}/{len(CASES)}", f"{seconds:.1f}s each", wrong

for model in ("qwen3.5:0.8b", "qwen3.5:4b"):
    ask("hi", model=model, max_tokens=1)     # load it before the clock starts
    print(model, *race(model), sep="\n   ")
```

```text [নমুনা আউটপুট]
qwen3.5:0.8b
   2/8
   0.6s each
   [('Do you have sugar free cake?', 'order'), ('cha ta ekdom thanda chilo, taka ferot chai', 'order'), ('Great, another hour of waiting. Love it.', 'order'), ('Is it true that you close on Friday?', 'order'), ('আমার কেকটা ভাঙা এসেছে', 'order'), ('আজ কি দোকান খোলা?', 'order')]
qwen3.5:4b
   7/8
   1.9s each
   [('Do you have sugar free cake?', 'order')]
```

ছোটটি তিন গুণ দ্রুত, কিন্তু প্রায় সবকিছুকেই "order" বলেছে, মানে প্রশ্নটি সে বোঝেইনি। বড়টিও নিখুঁত নয়, সহজ একটি প্রশ্নকে অর্ডার ভেবেছে। আটটি উদাহরণে শেষ সিদ্ধান্ত হয় না, ৩০-৫০টি লাগবে ([অধ্যায় ২৭](./eval-sets))। কিন্তু কয়েক মিনিটেই দেখা যায় কোনটি **একেবারেই** চলবে না, আর কোথায় হোঁচট খায়।

### ২. সবচেয়ে সস্তা যেটি যথেষ্ট

```python
results = [
    {"model": "tiny", "score": 0.81, "cost": 0.4, "p90": 0.6},
    {"model": "small", "score": 0.94, "cost": 2.0, "p90": 1.1},
    {"model": "big", "score": 0.96, "cost": 41.0, "p90": 2.4},
    {"model": "big, thinking", "score": 0.97, "cost": 120.0, "p90": 14.0},
]

def pick(results, score, p90):
    good = [r for r in results if r["score"] >= score and r["p90"] <= p90]
    return min(good, key=lambda r: r["cost"])["model"] if good else "none: change the task, not the limit"

print(pick(results, score=0.93, p90=3))
print(pick(results, score=0.95, p90=3))
print(pick(results, score=0.99, p90=3))
```

```text [আউটপুট]
small
big
none: change the task, not the limit
```

**আগে সীমা, তারপর model।** সীমা পরে ঠিক করলে মন সব সময় দামিটির পক্ষে যুক্তি খুঁজে নেয়।

## Leaderboard কীভাবে পড়বেন

- সেখানে **আপনার কাজ** নেই। কাছাকাছি একটি তালিকা দেখে তিনটি প্রার্থী বাছুন, বিচার নিজে।
- কিছু প্রশ্ন training-এর ডেটাতেই ঢুকে গেছে, তাই নম্বর ফুলে থাকতে পারে।
- এক-দুই নম্বরের তফাত প্রায়ই শুধু ভাগ্য।

## বলুন তো, কী করবেন?

নতুন model বেরিয়েছে, অর্ধেক দাম, "সব benchmark-এ সেরা"। আপনার app এখন ভালো চলছে।

::: details উত্তর দেখুন
নিজের eval চালান, পুরোনো prompt দিয়ে আর একটু গুছিয়ে নেওয়া prompt দিয়ে, কারণ prompt পুরোনো model-এর স্বভাব দেখে লেখা। ভালো হলে ৫% মানুষ দিয়ে শুরু। আর eval না থাকলে? তাহলে সেটিই আজকের কাজ, model বদলানো নয়।
:::

## সাধারণ ভুল

**১. শুরুতেই সবচেয়ে ছোটটি।** আগে বড়টি দিয়ে দেখুন কাজটি **সম্ভব** কি না। তারপর ছোট করতে থাকুন, যতক্ষণ মান থাকে।

**২. "latest" লেখা।** Version না বেঁধে দিলে একদিন নিজে নিজে বদলে যাবে। হুবহু নাম লিখুন।

**৩. এক model-এ সব কাজ।** ভাগ করা ছোটটিতে, কঠিন উত্তর বড়টিতে ([routing](./cost-latency))।

## পাঁচ লাইনে সারাংশ

1. সেরা নয়, এই কাজের জন্য যথেষ্ট।
2. আগে মান আর দেরির সীমা, তারপর সবচেয়ে সস্তাটি।
3. বড়টি দিয়ে সম্ভব কি না দেখুন, তারপর ছোট করুন।
4. বাংলায় নিজে মাপুন।
5. বদলানোর ক্ষমতা আসে eval থেকে।

## নিজেকে যাচাই করুন

**১. হাসপাতালের রোগীর তথ্য। কী ভাববেন?**

::: details উত্তর
তথ্য বাইরে যেতে পারে কি না, আইন আর চুক্তি কী বলে। হয় নিজের server-এ open-weight, নয়তো লিখিত চুক্তিসহ provider। আর নাম-ঠিকানা না পাঠিয়ে কাজ হয় কি না।
:::

**২. ৭B, 4B, এই সংখ্যাগুলো কী?**

::: details উত্তর
Parameter-এর সংখ্যা, B মানে ১০০ কোটি। বড় মানে সাধারণত বেশি জানা, বেশি memory, ধীর। তবে নতুন ছোট model প্রায়ই পুরোনো বড়টিকে হারায়।
:::

## হাতে-কলমে

৪-bit করা model-এর জন্য মোটামুটি কত GB memory লাগে, সেটি বের করার function লিখুন (প্রতি parameter-এ আধা byte, সঙ্গে ২০% বাড়তি)।

::: details সমাধান
```python
def memory_gb(billions, bits=4, extra=1.2):
    return round(billions * bits / 8 * extra, 1)

for size in (0.8, 4, 8, 70):
    print(f"{size}B: {memory_gb(size)} GB at 4-bit, {memory_gb(size, 16)} GB at 16-bit")
```

```text [আউটপুট]
0.8B: 0.5 GB at 4-bit, 1.9 GB at 16-bit
4B: 2.4 GB at 4-bit, 9.6 GB at 16-bit
8B: 4.8 GB at 4-bit, 19.2 GB at 16-bit
70B: 42.0 GB at 4-bit, 168.0 GB at 16-bit
```

আন্দাজ মাত্র, লম্বা context-এ আরও লাগে। কিন্তু "আমার ৮ GB laptop-এ ৭০B চলবে?" প্রশ্নের উত্তর এক সেকেন্ডে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Model বাছার পাঁচটি প্রশ্ন?
- Leaderboard-এর তিনটি ফাঁদ?
- কেন আগে বড়, পরে ছোট?
