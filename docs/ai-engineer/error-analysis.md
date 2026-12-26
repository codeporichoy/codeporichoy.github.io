# ৩০. ভুল পড়া: error analysis

> **এই অধ্যায় শেষে পারবেন:** ৫০টি উত্তর নিজে পড়ে, ভুলগুলো দলে ভাগ করে, পরের সপ্তাহের কাজের তালিকা বানাতে।
>
> **আগে জানা দরকার:** [Eval set](./eval-sets), [LLM as a judge](./llm-judge)

## গল্প দিয়ে শুরু

সভায় তর্ক চলছে: নতুন model নেব, নাকি GraphRAG? মিতু কাগজ-কলম নিয়ে পাশের ঘরে গেলেন। দুই ঘণ্টা ধরে ৫০টি কথোপকথন পড়লেন। ফিরে বললেন, "২১টিতে গ্রাহক বাংলায় লিখেছেন, bot উত্তর দিয়েছে ইংরেজিতে।"

এক লাইনের কাজ। কোনো সভায় এটি ওঠেনি।

## সহজ করে ভাবুন: ডাক্তার আগে রোগী দেখেন

Dashboard বলে জ্বর ১০২। কেন জ্বর, বলে না। তার জন্য রোগীর কাছে বসতে হয়। AI engineer-এর সবচেয়ে বেশি লাভের, আর সবচেয়ে বেশি এড়িয়ে যাওয়া কাজটি হলো **বসে পড়া**।

**১. ৫০-১০০টি উত্তর নিন** → **২. প্রতিটিতে এক লাইন নোট** → **৩. নোট থেকে দল** → **৪. গুনুন** → **৫. সবচেয়ে বড়টি সারান** → **৬. আবার**

## কোডে দেখি

### ১. কোন ৫০টি পড়বেন

শুধু অভিযোগগুলো পড়লে যাঁরা চুপচাপ চলে গেছেন তাঁদের দেখবেন না। মিশিয়ে নিন:

```python
import random

random.seed(1)
LOG = [{"id": n, "thumb": random.choices(["up", "down", None], [5, 3, 92])[0],
        "steps": random.choice([1, 1, 1, 2, 5]), "lang": random.choice(["en", "bn", "bn", "mix"])} for n in range(2_000)]

def to_read(log, count=50):
    piles = {"unhappy": [r for r in log if r["thumb"] == "down"],
             "long": [r for r in log if r["steps"] >= 5],
             "any": log}
    share = {"unhappy": 0.3, "long": 0.2, "any": 0.5}
    chosen = {}
    for name, pile in piles.items():
        fresh = [r for r in pile if r["id"] not in chosen]
        for row in random.sample(fresh, min(len(fresh), round(count * share[name]))):
            chosen[row["id"]] = name
    return chosen

chosen = to_read(LOG)
print(len(chosen), {name: list(chosen.values()).count(name) for name in ("unhappy", "long", "any")})
```

```text [আউটপুট]
50 {'unhappy': 15, 'long': 10, 'any': 25}
```

২,০০০-এর মাত্র শতকরা কয়েকজন আঙুল দেখান। তাই অর্ধেক পড়া উচিত এলোমেলো থেকে।

### ২. নোট, দল, গোনা

প্রথমবার **আগে থেকে দল ঠিক করবেন না**। শুধু লিখুন যা দেখছেন, সাদা ভাষায়। শেষে একই রকম নোটগুলো এক দলে:

```python
from collections import Counter

NOTES = [(1, "customer wrote Bangla, answer in English", "wrong language"),
         (2, "ok", None),
         (3, "said open on Friday, page 'hours' was not found", "page not found"),
         (4, "answer in English again", "wrong language"),
         (5, "ok, a bit long", None),
         (6, "asked for a price that changed yesterday", "old page"),
         (7, "Banglish question, found nothing", "page not found"),
         (8, "English for a Bangla customer", "wrong language"),
         (9, "invented a phone number", "made up"),
         (10, "ok", None)]
HURT = {"made up": 5, "old page": 3, "page not found": 2, "wrong language": 1}

groups = Counter(group for _, _, group in NOTES if group)
bad = sum(groups.values())
print(f"{bad} of {len(NOTES)} have a problem")
for group, count in sorted(groups.items(), key=lambda g: -g[1] * HURT[g[0]]):
    print(f"{group:15} {count}  hurt {HURT[group]}  weight {count * HURT[group]}")
```

```text [আউটপুট]
7 of 10 have a problem
made up         1  hurt 5  weight 5
page not found  2  hurt 2  weight 4
wrong language  3  hurt 1  weight 3
old page        1  hurt 3  weight 3
```

সবচেয়ে **বেশি** বার যেটি, সেটি "ভুল ভাষা"। সবচেয়ে **ক্ষতির** যেটি, সেটি একবারের বানানো ফোন নম্বর। দুটি দিকই দেখুন, তারপর বাছুন।

::: tip প্রথম ভুলটিই লিখুন
একটি কথোপকথনে খোঁজা ভুল, তাই উত্তর ভুল, তাই গ্রাহক রাগ। লিখুন শুধু **সবচেয়ে আগের** ভুলটি। সেটি সারলে পরেরগুলো নিজেই যায়।
:::

### ৩. Model দিয়ে সাহায্য, পড়া বাদ দিয়ে নয়

নিজে ৫০টি পড়ে দল ঠিক হওয়ার **পরে**, বাকি ২,০০০টি model দিয়ে সেই দলে ভাগ করান:

```python
from typing import Literal
from pydantic import BaseModel, Field
from llm import MODEL, client

class Label(BaseModel):
    reason: str = Field(description="a few words")
    group: Literal["wrong language", "made up", "not helpful", "fine"]

def label(question, pages, answer):
    reply = client.chat.completions.parse(model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Label,
        messages=[{"role": "system", "content": """Find the first problem in the answer of a shop assistant.
wrong language: the customer wrote in one language and the answer is in another.
made up: the answer has a fact that is not in the page.
not helpful: the page has the answer, but the assistant did not give it.
fine: none of these."""},
                  {"role": "user", "content": f"Customer: {question}\nPage: {pages}\nAnswer: {answer}"}])
    return reply.choices[0].message.parsed

for row in [("কেক ফেরত দেওয়া যাবে?", "Cake can be returned within 7 days.", "Yes, you can return the cake within 7 days."),
            ("What is your phone number?", "The stall is open from 7 to 9.", "Please call us at 01700-000000."),
            ("When do you close?", "The stall is open from 7 to 9.", "Please visit our stall for more information."),
            ("When do you close?", "The stall is open from 7 to 9.", "We close at 9 at night.")]:
    print(label(*row))
```

```text [নমুনা আউটপুট]
reason="The customer asked in Bengali ('কেক ফেরত দেওয়া যাবে?' - Can the cake be returned?), and the assistant answered in English ('Yes, you can return the cake within 7 days.'). This constitutes a wrong language response." group='wrong language'
reason="The customer asked for the phone number, but the provided page only contains information about the stall's opening hours (7 to 9). The assistant's answer provides a specific phone number that is not present in the source text, which constitutes making up a fact." group='made up'
reason="The page explicitly states the stall's opening hours (7 to 9), which directly answers the customer's question about when it closes. However, the assistant's answer ('Please visit our stall for more information') does not provide this specific fact and instead deflects the query. This fits the definition of 'not helpful', where the page has the answer but the assistant did not give it." group='not helpful'
reason="The page states the stall is open 'from 7 to 9', implying a duration of one hour (likely 7 AM to 8 AM or similar), whereas the assistant's answer claims it closes at '9 at night'. The page does not specify 'night' or a closing time of 9 PM, making this an unsupported fact." group='made up'
```

প্রথম তিনটি ঠিক। শেষটিতে সে ভুল ধরেছে: "7 to 9" মানে সকাল না রাত, পাতায় লেখা নেই, তাই "9 at night"-কে বলছে বানানো। খুঁতখুঁতে, না ঠিক? আপনার দোকান, আপনার সিদ্ধান্ত। এই জন্যই এটিও একজন বিচারক, আর [আগে মেলাতে হয়](./llm-judge)।

## প্রতিটি দল থেকে তিনটি জিনিস

| দল | সারানো | Eval | পাহারা |
| --- | --- | --- | --- |
| ভুল ভাষা | Prompt-এ এক লাইন | ৫টি বাংলা, ৫টি Banglish | Code: প্রশ্ন আর উত্তরের অক্ষর একই কি না |
| পাতা আসেনি | প্রশ্ন গোছানো | recall@5 | খালি ফলের শতকরা |
| পুরোনো পাতা | Save-এর সঙ্গে index | তারিখের উদাহরণ | অমীমাংসিত বদলের বয়স |
| বানানো | [Grounding](./grounding) | উত্তর-নেই প্রশ্ন | সংখ্যা মেলানো |

## বলুন তো, কোনটি আগে?

"অন্য রাগী গ্রাহকের ভাষা" দলে ১৮টি, "ভুল ওষুধের মাত্রা" দলে ১টি। App-টি ওষুধের দোকানের।

::: details উত্তর দেখুন
ওষুধের মাত্রা, একটিই যথেষ্ট। এমন ভুলে গোনা চলে না: এখনই বন্ধ করুন, আর ওই ধরনের প্রশ্ন মানুষের কাছে পাঠান, যতক্ষণ না সারছে।
:::

## সাধারণ ভুল

**১. পড়ার কাজ অন্যকে দেওয়া।** যিনি সারাবেন আর যিনি বিষয়টি জানেন, দুজনে মিলে পড়ুন। প্রতি সপ্তাহে এক ঘণ্টা।

**২. আগে থেকে বানানো দলের তালিকা** ("hallucination", "toxicity")। আপনার app-এর ভুল আপনার নিজের মতো, সাদা চোখে দেখুন।

**৩. একবার করেই শেষ।** নতুন গ্রাহক, নতুন model, নতুন ভুল।

## পাঁচ লাইনে সারাংশ

1. তর্কের আগে ৫০টি পড়ুন।
2. অসন্তুষ্ট, লম্বা আর এলোমেলো, মিশিয়ে।
3. আগে নোট, পরে দল, শেষে গোনা।
4. কতবার আর কত ক্ষতি, দুটিই।
5. প্রতিটি দল থেকে সারানো, eval আর পাহারা।

## নিজেকে যাচাই করুন

**১. কখন পড়া থামাবেন?**

::: details উত্তর
যখন শেষ ২০টিতে নতুন কোনো ধরনের ভুল আসেনি। সাধারণত ৫০-১০০টির মধ্যে।
:::

**২. গ্রাহকের কথা পড়া কি গোপনীয়তা ভাঙে?**

::: details উত্তর
ভাঙতে পারে। আগে জানান আর অনুমতি নিন, পড়ার আগে নাম ও নম্বর ঢাকুন, অল্প কয়েকজনকে দিন, আর নির্দিষ্ট দিনে মুছুন ([অধ্যায় ৪৫](./deploy))।
:::

## হাতে-কলমে

একটি সস্তা পাহারাদার লিখুন: প্রশ্ন আর উত্তরের **অক্ষর** (বাংলা না ইংরেজি) না মিললে ধরবে।

::: details সমাধান
```python
import re

def script(text):
    bangla, latin = len(re.findall(r"[\u0980-\u09ff]", text)), len(re.findall(r"[A-Za-z]", text))
    return "bangla" if bangla > latin else "latin"

def wrong_script(question, answer):
    return script(question) != script(answer)

print(wrong_script("কেক ফেরত দেওয়া যাবে?", "Yes, within 7 days."))
print(wrong_script("Green tea আছে কি আপনাদের?", "হ্যাঁ, green tea আছে।"))
print(wrong_script("dam koto?", "It is 25 taka."))
```

```text [আউটপুট]
True
True
False
```

শেষটিতে প্রশ্ন Banglish, উত্তর ইংরেজি, অথচ পাহারাদার চুপ। সস্তা যন্ত্রের সীমা জানা থাকলে সেটি তবু কাজের।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ছয়টি ধাপ কী?
- কেন আগে থেকে দল ঠিক করবেন না?
- "প্রথম ভুলটিই লিখুন" কেন?
