# ২. Agent কখন লাগে, কখন না

> **এই অধ্যায় শেষে পারবেন:** একটি কাজ শুনে বলতে সেটিতে agent লাগবে, না সাধারণ code-ই যথেষ্ট, আর সংখ্যা দিয়ে তা বোঝাতে।
>
> **আগে জানা দরকার:** [প্রথম agent](./first-agent)

## গল্প দিয়ে শুরু

রিনা agent দেখে মুগ্ধ। বললেন, "রোজ রাতে বিক্রির হিসাব আমাকে SMS করুক একটি agent।" করিম বানালেন। প্রথম রাতে ঠিক, দ্বিতীয় রাতেও। তৃতীয় রাতে agent হিসাব না পাঠিয়ে রিনাকে জিজ্ঞেস করল, "আপনি কোন দিনের হিসাব চান?"

করিম agent ফেলে দিয়ে ছয় লাইনের script লিখলেন: database থেকে যোগফল, তারপর SMS। দুই বছর ধরে চলছে, খরচ শূন্য।

এই বইয়ের দ্বিতীয় অধ্যায়টি তাই agent **না বানানো** নিয়ে।

## সহজ করে ভাবুন: ট্রেন, ট্যাক্সি, পথপ্রদর্শক

- **ট্রেন (code):** লাইন পাতা, প্রতিদিন একই পথ। সস্তা, সময়মতো।
- **ট্রেন, মাঝে একজন দোভাষী (workflow):** পথ বাঁধা, কিন্তু কোনো কোনো station-এ ভাষা বোঝার কাজ model করে।
- **ট্যাক্সি (agent):** গন্তব্য বলেন, পথ চালক ঠিক করেন। দাম বেশি, মাঝে মাঝে ভুল গলিতে ঢোকেন, কিন্তু এমন জায়গায়ও যান যেখানে লাইন নেই।

লাইন থাকলে কেউ ট্যাক্সিতে রোজ অফিস যান না।

## চারটি প্রশ্ন

| প্রশ্ন | "হ্যাঁ" হলে |
| --- | --- |
| ধাপগুলো কি আগে থেকে লেখা যায়? | Code বা workflow |
| ভুল হলে কি ধরা যায়, আর ফেরানো যায়? | না হলে agent-কে একা ছাড়বেন না |
| কাজটির দাম কি কয়েক গুণ খরচ সইবে? | না হলে agent নয় |
| পরের ধাপ কি আগের ফল দেখে বদলায়? | Agent ভাবুন |

## কোডে দেখি

### ১. প্রতি ধাপের ছোট ভুল জমে কত

```python
def whole_task(each_step, steps):
    return each_step ** steps

for each in (0.90, 0.95, 0.99):
    print(f"{each:.0%} per step:", "  ".join(f"{steps} steps {whole_task(each, steps):.0%}" for steps in (1, 5, 10, 20)))
```

```text [আউটপুট]
90% per step: 1 steps 90%  5 steps 59%  10 steps 35%  20 steps 12%
95% per step: 1 steps 95%  5 steps 77%  10 steps 60%  20 steps 36%
99% per step: 1 steps 99%  5 steps 95%  10 steps 90%  20 steps 82%
```

প্রতি ধাপে ৯৫% শুনতে ভালো, ২০ ধাপে সেটি পয়সা ছুড়ে মাথা-লেজ করার চেয়েও খারাপ। তাই দুটি পথ: **ধাপ কমান**, নয়তো **মাঝে যাচাই বসান**।

### ২. যাচাই বসালে কী হয়

প্রতি ধাপের পর যদি ভুল ধরা যায়, আর একবার আবার চেষ্টা করা যায়:

```python
def with_check(each_step, steps, catch, tries=2):
    """catch: how often the check notices a wrong step."""
    good, reach = 0.0, 1.0
    for _ in range(tries):
        good += reach * each_step
        reach *= (1 - each_step) * catch
    return good ** steps

for catch in (0, 0.5, 0.9):
    print(f"check notices {catch:.0%} of mistakes: 20 steps -> {with_check(0.95, 20, catch):.0%}")
```

```text [আউটপুট]
check notices 0% of mistakes: 20 steps -> 36%
check notices 50% of mistakes: 20 steps -> 59%
check notices 90% of mistakes: 20 steps -> 86%
```

Model একই, শুধু যাচাই বসেছে। এই একটি সারণি এই পেশার সবচেয়ে বড় কথা: **ভালো model-এর চেয়ে ভালো যাচাই অনেক সময় বেশি লাভ দেয়।** সরল হিসাব অবশ্য, আসলে এক ধাপের ভুল পরের ধাপকেও টেনে নামায়।

### ৩. একই কাজ, তিনভাবে

"অর্ডার ১০৪২-এর দাম আর ভাড়া মিলিয়ে কত?" রোজ হাজারবার আসে। কত পালা model লাগে?

```python
TURNS = {"code": 0, "workflow": 1, "agent": 3}      # model turns for one question
TOKENS_PER_TURN, TAKA_PER_MILLION = 900, 60

for way, turns in TURNS.items():
    tokens = sum(TOKENS_PER_TURN + 200 * turn for turn in range(turns))
    print(f"{way:8} {turns} turns  {tokens:5} tokens  {1000 * tokens * TAKA_PER_MILLION / 1_000_000:6.0f} taka a day")
```

```text [আউটপুট]
code     0 turns      0 tokens       0 taka a day
workflow 1 turns    900 tokens      54 taka a day
agent    3 turns   3300 tokens     198 taka a day
```

দামটি উদাহরণ মাত্র, আপনার provider-এর দাম বসিয়ে নিন। অনুপাতটাই আসল।

- **Code:** বোতাম "আমার অর্ডার"। প্রশ্ন বোঝারই দরকার নেই।
- **Workflow:** model শুধু লেখা থেকে নম্বরটি তোলে, বাকি code।
- **Agent:** যখন মানুষ কী চাইবেন তা আগে থেকে জানা নেই।

### ৪. মিশিয়ে নেওয়া

বাস্তবের ভালো system-এ বাইরেটা workflow, আর ভেতরে **একটি মাত্র** জায়গায় agent, যেখানে সত্যিই পথ অজানা। চেনা প্রশ্নগুলো আগেই code সামলায়:

```python
import re

def front_desk(text):
    number = re.search(r"\b\d{4}\b", text)
    if number and "where" in text.lower():
        return f"code: status of order {number[0]}"
    if "hours" in text.lower() or "open" in text.lower():
        return "code: opening hours"
    return "agent: nobody wrote a path for this"

for text in ("Where is order 1042?", "When are you open?", "My cake was wrong, and I leave town at 5, what can we do?"):
    print(front_desk(text))
```

```text [আউটপুট]
code: status of order 1042
code: opening hours
agent: nobody wrote a path for this
```

## বলুন তো, কোনটি?

(ক) প্রতিটি CV থেকে নাম, ফোন, অভিজ্ঞতা তুলে টেবিলে রাখা। (খ) "Website রাতে ধীর হয়, কারণ খুঁজে বের করো।" (গ) গ্রাহকের টাকা ফেরত, নিয়ম দুই পাতার। (ঘ) ২০০টি ফাইলে একটি function-এর নাম বদলানো।

::: details উত্তর দেখুন
(ক) Workflow: এক ধাপে তোলা, code-এ যাচাই। (খ) Agent: পরের পরীক্ষা আগের ফলের ওপর নির্ভর করে, আর ভুল হলে ক্ষতি নেই, সে শুধু পড়ছে। (গ) Workflow, টাকার ধাপে মানুষ: নিয়ম লেখা আছে, তাই পথও লেখা যায়। (ঘ) আগে editor-এর rename, তাতে না হলে ছোট script। Agent তৃতীয় পছন্দ, আর তখন test চালিয়ে যাচাই।
:::

## সাধারণ ভুল

**১. "ভবিষ্যতে লাগতে পারে" বলে agent।** Workflow থেকে agent-এ যাওয়া সহজ, উল্টোটা কষ্টের। সহজটা দিয়ে শুরু করুন।

**২. Demo দেখে সিদ্ধান্ত।** একবার চলা মানে ৭০%-ও হতে পারে। [অধ্যায় ৩৬](./many-trials)-এ মাপব।

**৩. শুধু নির্ভুলতা দেখা।** Agent ধীরও। গ্রাহক phone হাতে ৪০ সেকেন্ড বসে থাকবেন কি?

## পাঁচ লাইনে সারাংশ

1. পথ জানা থাকলে code, ভাষা বুঝতে হলে workflow, পথ অজানা হলে agent।
2. ধাপের ভুল গুণ হয়ে জমে: ২০ ধাপে ৯৫% নেমে আসে ৩৬%-এ।
3. ধাপ কমান, মাঝে যাচাই বসান।
4. ভুল ফেরানো না গেলে মানুষ রাখুন।
5. বাইরে workflow, ভেতরে এক জায়গায় agent।

## নিজেকে যাচাই করুন

**১. আপনার boss বললেন, "সবাই agent বানাচ্ছে, আমরাও বানাব।" প্রথম প্রশ্ন কী করবেন?**

::: details উত্তর
"কোন কাজটি আজ মানুষ করছেন, যার ধাপ লিখে দেওয়া যায় না?" উত্তরে যদি ধাপগুলো গড়গড় করে বলে দেন, workflow-ই চাই।
:::

**২. কোন কাজে agent সবচেয়ে মানায়: ভুল ধরা সহজ, না কঠিন?**

::: details উত্তর
সহজ। Coding agent এত ভালো চলে কারণ test আছে: ভুল হলে সঙ্গে সঙ্গে লাল। যে কাজের ভুল ধরতে বিশেষজ্ঞের এক ঘণ্টা লাগে, সেখানে agent-এর দ্রুততার লাভ যাচাইয়ে চলে যায়।
:::

## হাতে-কলমে

আপনার নিজের কাজের পাঁচটি লিখুন। চারটি প্রশ্নের উত্তর `True`/`False` দিয়ে একটি function বানান, যে "code", "workflow" বা "agent" বলে, আর বিপদ থাকলে "agent + human"।

::: details সমাধান
```python
def choose(steps_known, needs_language, undoable, worth_it):
    if steps_known:
        return "workflow" if needs_language else "code"
    if not worth_it:
        return "leave it to a person"
    return "agent" if undoable else "agent + human"

print(choose(True, False, True, True), "|", choose(True, True, True, True))
print(choose(False, True, True, True), "|", choose(False, True, False, True), "|", choose(False, True, True, False))
```

```text [আউটপুট]
code | workflow
agent | agent + human | leave it to a person
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ট্রেন, দোভাষী, ট্যাক্সি: কোনটি কী?
- চারটি প্রশ্ন?
- ৯৫%, ২০ ধাপ: কত, আর কী করবেন?
