# ৩৬. একই কাজ বহুবার

> **এই অধ্যায় শেষে পারবেন:** "agent-টি কাজ পারে" কথাটিকে একটি সংখ্যা আর তার অনিশ্চয়তা দিয়ে বলতে, আর দুটি version-এর তফাত সত্যি না ভাগ্য, তা বুঝতে।
>
> **আগে জানা দরকার:** [Agent eval](./agent-evals), Python-এর `random`

## গল্প দিয়ে শুরু

করিম রিনাকে demo দেখালেন, চমৎকার চলল। দোকানে বসানোর পর প্রতি দশজনে তিনজনের কাজ ভুল হলো। করিম অবাক: "আমি তো দেখালাম!" রিনা বললেন, "তুমি একবার দেখিয়েছ। আমার গ্রাহক দিনে দুইশো।"

একবার চলা মানে "**পারে**"। দোকানে লাগে "**প্রতিবার** পারে"। দুটি আলাদা গুণ।

## সহজ করে ভাবুন: penalty kick

একজন একটি penalty-তে গোল করলেন। তিনি কত ভালো? জানা নেই। দশটিতে সাতটি? এখন কিছু জানা গেল। আর যদি খেলার নিয়ম হয় **পরপর তিনটিতে** গোল চাই, ৭০%-এর খেলোয়াড় তা পারবেন তিনবারে একবার।

## কোডে দেখি

### ১. একবার, না প্রতিবার

```python
def at_least_once(p, tries):
    return 1 - (1 - p) ** tries

def every_time(p, tries):
    return p ** tries

print("single try   any of 5   all 5")
for p in (0.5, 0.7, 0.9, 0.98):
    print(f"{p:9.0%} {at_least_once(p, 5):9.0%} {every_time(p, 5):8.0%}")
```

```text [আউটপুট]
single try   any of 5   all 5
      50%       97%       3%
      70%      100%      17%
      90%      100%      59%
      98%      100%      90%
```

৭০%-এর agent: পাঁচবার চেষ্টা করলে প্রায় নিশ্চিত একবার পারে, কিন্তু পাঁচজন গ্রাহকের **সবার** কাজ ঠিক হয় ১৭% দিনে। কোন কলামটি আপনার? মানুষ যদি পাশে বসে সেরাটি বেছে নেন, মাঝেরটি। গ্রাহক একা হলে, শেষেরটি।

### ২. কয়বার চালালে ভরসা

দশবারে সাতবার পাস। আসল হার কত হতে পারে? একটি সাধারণ সূত্র (Wilson) দিয়ে সীমাটি বের করি:

```python
from math import sqrt

def between(passed, total, z=1.96):
    """The range where the true rate probably is (95%)."""
    p = passed / total
    middle = (p + z * z / (2 * total)) / (1 + z * z / total)
    half = z * sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / (1 + z * z / total)
    return middle - half, middle + half

for passed, total in ((1, 1), (7, 10), (14, 20), (70, 100), (700, 1000)):
    low, high = between(passed, total)
    print(f"{passed:3}/{total:<4} looks like {passed / total:.0%}, could be {low:.0%} to {high:.0%}")
```

```text [আউটপুট]
  1/1    looks like 100%, could be 21% to 100%
  7/10   looks like 70%, could be 40% to 89%
 14/20   looks like 70%, could be 48% to 85%
 70/100  looks like 70%, could be 60% to 78%
700/1000 looks like 70%, could be 67% to 73%
```

১০-এ ৭ মানে "৪০% থেকে ৮৯%-এর মধ্যে কোথাও"। এত চওড়া সীমায় "৬ থেকে ৭ হয়েছে, উন্নতি!" বলা যায় না।

### ৩. তফাতটি কি সত্যি?

একই কাজগুলো দুই version-এ চালালে জোড়ায় জোড়ায় তুলনা করা যায়। যদি আসলে কোনো তফাত না থাকত, কত ঘন ঘন এমন ফল শুধু ভাগ্যে আসত?

```python
from math import comb

def luck(fixed, broken):
    """How often a fair coin would give a split at least this uneven. Tasks that did not change say nothing."""
    changed = fixed + broken
    if changed == 0:
        return 1.0
    worst = max(fixed, broken)
    return min(1.0, 2 * sum(comb(changed, k) for k in range(worst, changed + 1)) / 2 ** changed)

for fixed, broken in ((2, 0), (3, 1), (9, 1), (15, 4)):
    print(f"fixed {fixed:2}, broken {broken}: luck alone would do this {luck(fixed, broken):.0%} of the time")
```

```text [আউটপুট]
fixed  2, broken 0: luck alone would do this 50% of the time
fixed  3, broken 1: luck alone would do this 62% of the time
fixed  9, broken 1: luck alone would do this 2% of the time
fixed 15, broken 4: luck alone would do this 2% of the time
```

"দুটি ঠিক হলো, একটিও ভাঙেনি" শুনতে দারুণ, কিন্তু মুদ্রা ছুড়েও অর্ধেক সময় এমন হয়। ৫%-এর নিচে নামলে ভরসা করা শুরু করুন।

### ৪. আসল agent, একই কাজ আটবার

`temperature=0` আর একই `seed`-এ আমাদের model প্রায় একই কথা বলে, তাই ভালো দেখায়। আসল জীবনে প্রশ্নের ভাষা প্রতিবার আলাদা। তাই **একই কাজ, আট রকম ভাষায়**:

```python
from evalkit import Task, evaluate
from llm import chat

WAYS = ["Cancel my bun please.", "I don't need the bun any more.", "bun cancel koro", "The bun: no thanks, take it off.", "Can you stop the bun order? The cake was great.",
        "Pls cancle teh bun", "My sister already bought buns, so I do not want mine.", "Remove order 1044."]
rows = evaluate([Task(words[:24], "mitu", words, {"order 1044": "cancelled"}) for words in WAYS], chat)
for row in rows:
    print("ok  " if not row["problems"] else "FAIL", row["task"], "|", "; ".join(row["problems"]))
passed = sum(not row["problems"] for row in rows)
low, high = between(passed, len(rows))
print(f"{passed}/{len(rows)}, true rate probably {low:.0%} to {high:.0%}")
```

```text [নমুনা আউটপুট]
ok   Cancel my bun please. | 
ok   I don't need the bun any | 
FAIL bun cancel koro | world is unchanged
FAIL The bun: no thanks, take | world is unchanged
ok   Can you stop the bun ord | 
FAIL Pls cancle teh bun | world is unchanged
ok   My sister already bought | 
ok   Remove order 1044. | 
5/8, true rate probably 31% to 86%
```

আগের অধ্যায়ে "cancel bun" পাস করেছিল। ভাষা একটু বদলাতেই আটবারে পাঁচ। যেগুলো ফসকেছে সেগুলোই আসল মানুষের ভাষা: Banglish, ঘুরিয়ে বলা, বানান ভুল। তিনবারই জগৎ বদলায়নি, মানে ভুল **নিরীহ** দিকে: সে কিছু নষ্ট করেনি, শুধু কাজটি করেনি। কেন, তা জানতে `rows`-এর ওই তিনটির `answer` আর `steps` পড়ুন।

## কত চালাবেন

| সময় | কত | কেন |
| --- | --- | --- |
| প্রতি commit | প্রতিটি কাজ ১ বার | বড় ভাঙন ধরা |
| বড় বদলের আগে | প্রতিটি কাজ ৩-৫ বার | ছোট তফাত, অস্থির কাজ |
| চালু করার আগে | জরুরি কাজ ২০+ বার | "প্রতিবার" সত্যি কি না |

খরচ বেশি মনে হলে কাজের **সংখ্যা** বাড়ান, একই কাজের পুনরাবৃত্তির চেয়ে বেশি শেখা যায়।

## বলুন তো, কোনটি নেবেন?

Agent ক: ২০টি কাজের ১৮টি **প্রতিবার** পারে, ২টি কখনো না। Agent খ: ২০টির সবগুলো ৯০% সময় পারে। দুজনেরই গড় ৯০%।

::: details উত্তর দেখুন
বেশিরভাগ সময় ক। আপনি জানেন কোন দুটি সে পারে না, সেগুলো মানুষের কাছে পাঠাবেন, বাকিতে নিশ্চিন্ত। খ-এর ভুল কখন আসবে কেউ জানে না। গড় দুটিকে এক দেখায়, তাই কাজ ধরে ধরে দেখুন।
:::

## সাধারণ ভুল

**১. একবার চালিয়ে টুইট।** এক দিনের demo, এক সপ্তাহের লজ্জা।

**২. লাল দেখে আবার চালানো, সবুজ হলে থামা।** এভাবে ৩০%-এর agent-ও "পাস"। কতবার চালাবেন আগে ঠিক করুন, সব ফল গুনুন।

**৩. শেষ দশমিকের পেছনে ছোটা।** ৭৮.৩ থেকে ৭৯.১: ৫০টি কাজে সেটি অর্ধেক কাজেরও তফাত নয়।

## পাঁচ লাইনে সারাংশ

1. "পারে" আর "প্রতিবার পারে" আলাদা।
2. ৭০%, পাঁচজন, সবার ঠিক: ১৭%।
3. ছোট পরীক্ষার সীমা চওড়া, সীমাসহ বলুন।
4. দুই version মাপুন একই কাজে, জোড়ায়।
5. ভাগ্য কতটা এমন ফল দিত, জিজ্ঞেস করুন।

## নিজেকে যাচাই করুন

**১. `temperature=0` দিলে তো একই উত্তর আসে, তাহলে একবারই যথেষ্ট?**

::: details উত্তর
না। Server-এ একই সেটিং-এও ছোট তফাত হয়, tool-এর ফল বদলায়, আর মানুষের ভাষা প্রতিবার আলাদা। একই ভাষায় ১০০% মানে শুধু ওই ভাষাটিতে।
:::

**২. ১০০টিতে ০টি ভুল। ভুলের হার কি শূন্য?**

::: details উত্তর
না। মোটা নিয়ম: n বারে শূন্য ভুল হলে আসল হার প্রায় ৩/n পর্যন্ত হতে পারে, মানে এখানে ৩%। দিনে ২০০ গ্রাহকে সেটি ছয়জন।
:::

## হাতে-কলমে

"তিনের নিয়ম" হাতে মেলান: ১০০ বারে শূন্য ভুল, এমন হওয়ার সম্ভাবনা ৫%-এর বেশি রাখে এমন সবচেয়ে বড় ভুলের হার কত?

::: details সমাধান
```python
def largest_hidden_rate(clean_runs, doubt=0.05):
    return 1 - doubt ** (1 / clean_runs)

for n in (10, 30, 100, 1000):
    print(f"{n:4} clean runs: up to {largest_hidden_rate(n):.1%} may still fail, rule of three says {3 / n:.1%}")
```

```text [আউটপুট]
  10 clean runs: up to 25.9% may still fail, rule of three says 30.0%
  30 clean runs: up to 9.5% may still fail, rule of three says 10.0%
 100 clean runs: up to 3.0% may still fail, rule of three says 3.0%
1000 clean runs: up to 0.3% may still fail, rule of three says 0.3%
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দশটিতে সাতটি: আসল হার কোথায়?
- "দুটি ঠিক, শূন্য ভাঙা" কেন যথেষ্ট নয়?
- গড় ৯০% কী লুকায়?
