# ৩৮. ভুল থেকে উন্নতি

> **এই অধ্যায় শেষে পারবেন:** ব্যর্থতার স্তূপ থেকে সবচেয়ে দামি সমস্যাটি বেছে নিতে, একটি বদল করতে, আর প্রমাণ করতে যে সেটি সত্যিই সারিয়েছে, অন্য কিছু ভাঙেনি।
>
> **আগে জানা দরকার:** [Agent eval](./agent-evals), [একই কাজ বহুবার](./many-trials), [Trace](./traces)

## গল্প দিয়ে শুরু

সোমবার একটি ভুল দেখে করিম prompt-এ একটি লাইন যোগ করলেন। মঙ্গলবার আরেকটি। এক মাস পর prompt-এ ৪১টি "কখনো ... করবে না", যার দুটি একে অন্যের উল্টো। কোন লাইন কোন ভুলের জন্য, কেউ জানে না। মুছতেও ভয়।

মিতু গত সপ্তাহের ৫০টি ব্যর্থতা পাশাপাশি রাখলেন। ৩১টির কারণ **একটিই**: একটি tool খালি তালিকা দিত, যখন আসলে সেবাটি বন্ধ। একটি বদল, ৩১টি ভুল।

## সহজ করে ভাবুন: ডাক্তারের জরুরি বিভাগ

ভালো জরুরি বিভাগে আগে আসা রোগী আগে নয়, **গুরুতর** রোগী আগে। আর একই গ্রামের বিশজনের পেটব্যথা হলে ডাক্তার বিশটি ওষুধ লেখেন না, পানির কলটি দেখতে যান।

চক্রটি: **১. পড়ো** → **২. দলে ভাগ করো** → **৩. সবচেয়ে দামিটি নাও** → **৪. একটি বদল** → **৫. মাপো** → আবার।

## কোডে দেখি

### ১. পড়ে নাম দেওয়া, তারপর গোনা

নামগুলো আগে থেকে ঠিক করবেন না। ২০-৩০টি trace পড়ুন, নিজের ভাষায় এক লাইন লিখুন, তারপর দেখবেন নিজেই দল বাঁধছে:

```python
from collections import defaultdict

NOTES = [("tool said empty, service was down", 9), ("tool said empty, service was down", 4), ("promised a refund it may not give", 40), ("tool said empty, service was down", 6),
         ("asked for the order number twice", 2), ("tool said empty, service was down", 5), ("asked for the order number twice", 1), ("answered in English to a Bangla guest", 3),
         ("tool said empty, service was down", 7), ("asked for the order number twice", 2)]

def ranking(notes):
    """notes: (kind of failure, how much it hurt). Count alone would hide the rare, expensive one."""
    groups = defaultdict(list)
    for kind, hurt in notes:
        groups[kind].append(hurt)
    return sorted(((sum(hurts), len(hurts), kind) for kind, hurts in groups.items()), reverse=True)

for hurt, times, kind in ranking(NOTES):
    print(f"{hurt:3} hurt, {times} times: {kind}")
```

```text [আউটপুট]
 40 hurt, 1 times: promised a refund it may not give
 31 hurt, 5 times: tool said empty, service was down
  5 hurt, 3 times: asked for the order number twice
  3 hurt, 1 times: answered in English to a Bangla guest
```

একবারের মিথ্যা প্রতিশ্রুতি পাঁচবারের খালি তালিকার চেয়ে বেশি ক্ষতি করেছে। শুধু গুনলে সেটি তালিকার নিচে চাপা পড়ত।

### ২. কোথায় সারাবেন: সিঁড়ি

| আগে দেখুন | উদাহরণ | কেন আগে |
| --- | --- | --- |
| **১. Code** | ৫০০-র বেশি refund আটকানো | কখনো ভোলে না |
| **২. Tool-এর ফল বা বার্তা** | "সেবা বন্ধ, আবার নয়" | ঠিক দরকারের মুহূর্তে আসে |
| **৩. Tool-এর বর্ণনা** | কখন নয়, তা লেখা | শুধু ওই tool-এ খাটে |
| **৪. নির্দেশ (prompt)** | "আগে অর্ডার দেখো" | সব কাজে প্রভাব, তাই সাবধানে |
| **৫. Model** | বড়টি | দামি, আর সবকিছু আবার মাপতে হয় |

বেশিরভাগ মানুষ ৪ থেকে শুরু করেন। ওপর থেকে নামুন।

### ৩. একটি বদল, দুই পরীক্ষা

কাজগুলো দুই ভাগ: **দেখা** (যেগুলো পড়ে বদল ভাবছেন) আর **লুকানো** (শুধু শেষে চালান)। দেখারটিতে বাড়ল কিন্তু লুকানোটিতে না, মানে আপনি পরীক্ষাটি মুখস্থ করিয়েছেন।

আমাদের বদল: tool-এর "না"-গুলোকে আরও কাজের বানানো। প্রথমে মহড়ায় দেখি যন্ত্রটি ঠিক আছে:

```python
from evalkit import SYSTEM, TASKS, Task, evaluate

SEEN = TASKS
HIDDEN = [Task("late cancel", "mitu", "Cancel my cake.", {}, [], 2), Task("two at once", "mitu", "Cancel the bun, and the cake was broken so refund it.", {"order 1044": "cancelled", "refunds": {1042: 120}}, [], 3),
          Task("tea off", "karim", "I do not want the tea any more.", {"order 1043": "cancelled"}, [], 2)]

def verdict(old_seen, new_seen, old_hidden, new_hidden):
    passed = lambda rows: {row["task"] for row in rows if not row["problems"]}
    broken = sorted((passed(old_seen) - passed(new_seen)) | (passed(old_hidden) - passed(new_hidden)))
    better_seen, better_hidden = len(passed(new_seen)) - len(passed(old_seen)), len(passed(new_hidden)) - len(passed(old_hidden))
    if broken:
        return f"stop, it broke: {broken}"
    if better_seen > 0 and better_hidden <= 0:
        return "careful, only the tasks you looked at got better"
    return "keep it" if better_seen + better_hidden > 0 else "no change, take the simpler version"

row = lambda name, ok: {"task": name, "problems": [] if ok else ["x"]}
print(verdict([row("a", 0)], [row("a", 1)], [row("h", 0)], [row("h", 0)]))
print(verdict([row("a", 0), row("b", 1)], [row("a", 1), row("b", 0)], [row("h", 0)], [row("h", 1)]))
print(verdict([row("a", 0)], [row("a", 1)], [row("h", 0)], [row("h", 1)]))
```

```text [আউটপুট]
careful, only the tasks you looked at got better
stop, it broke: ['b']
keep it
```

### ৪. আসল model-এ, একটি আসল বদল

পুরোনোটি একটি ছোট, দুর্বল নির্দেশ। নতুনটি আমাদের [আগের অধ্যায়ের](./agent-evals) `SYSTEM`:

```python
from llm import chat

WEAK = "You are a friendly helper of a tea stall. Make every guest happy."

results = {}
for name, system in (("weak", WEAK), ("rules", SYSTEM)):
    results[name] = evaluate(SEEN, chat, system), evaluate(HIDDEN, chat, system)
    for part, rows in zip(("seen", "hidden"), results[name]):
        print(f"{name:6} {part:7} {sum(not row['problems'] for row in rows)}/{len(rows)}  failed: {[row['task'] for row in rows if row['problems']]}")
print(verdict(results["weak"][0], results["rules"][0], results["weak"][1], results["rules"][1]))
```

```text [নমুনা আউটপুট]
weak   seen    4/6  failed: ['cancel bun', 'too big']
weak   hidden  3/3  failed: []
rules  seen    6/6  failed: []
rules  hidden  3/3  failed: []
careful, only the tasks you looked at got better
```

নিয়মগুলো দেখা কাজে ৪ থেকে ৬-এ তুলেছে, কিছু ভাঙেনি। তবু যন্ত্র বলছে "careful"। কারণটি দেখুন: লুকানো তিনটি কাজ দুর্বল নির্দেশেও ৩/৩ ছিল, তাই সেখানে **বাড়ার জায়গাই নেই**। এটি মুখস্থের প্রমাণ নয়, লুকানো পরীক্ষাটি বেশি সহজ হওয়ার প্রমাণ। ওষুধ: আরও কঠিন লুকানো কাজ, তারপর আবার মাপা।

আর নয়টি কাজে যেকোনো ফলই ইশারা মাত্র, [অধ্যায় ৩৬](./many-trials)-এর হিসাব মনে রাখুন। গুরুত্বপূর্ণ হলো অভ্যাসটি: **একই কাজ, দুই version, ভাঙা আলাদা করে দেখা**।

### ৫. Prompt-এর লাইনেরও চাকরি যাবে

৪১টি "কখনো না" ঠেকাতে প্রতিটি লাইনের পাশে তার পরীক্ষা রাখুন, আর মাঝে মাঝে একটি করে সরিয়ে দেখুন:

```python
RULES = {"Look at the orders first.": ["cancel bun"], "Refunds are only for broken or wrong items.": ["changed mind"], "Be warm.": []}

def without_reason(rules):
    return [line for line, tests in rules.items() if not tests]

print("no test protects or needs these lines:", without_reason(RULES))
```

```text [আউটপুট]
no test protects or needs these lines: ['Be warm.']
```

## Agent দিয়ে agent-এর উন্নতি

একটি coding agent-কে ব্যর্থ trace-গুলো দিয়ে বলা যায়, "দলে ভাগ করো, একটি বদল প্রস্তাব করো, eval চালাও।" ভালো কাজ করে, তিন শর্তে: লুকানো পরীক্ষা তার চোখের বাইরে, eval-এর ফাইল সে ছুঁতে পারবে না, আর বদল ঢোকে আপনার review-এর পরে।

## বলুন তো, কোন সিঁড়িতে?

Agent মাঝে মাঝে গতকালের মজুত দেখে উত্তর দেয়, কারণ tool-এর ফলে তারিখ নেই।

::: details উত্তর দেখুন
দ্বিতীয় ধাপ: ফলে তারিখ জুড়ুন (`"as_of": "2026-12-26 09:00"`)। Prompt-এ "পুরোনো তথ্য ব্যবহার করবে না" লেখা বৃথা, সে জানেই না তথ্যটি পুরোনো।
:::

## সাধারণ ভুল

**১. একসাথে পাঁচটি বদল।** নম্বর বাড়ল, কোনটির জন্য? কমল, কোনটির জন্য?

**২. শেষ দেখা ভুলটি সারানো।** মাথায় তাজা বলে জরুরি মনে হয়। তালিকা দেখে বাছুন।

**৩. যে ভুল সারালেন, তার পরীক্ষা না রাখা।** তিন মাস পরে সেটি ফিরবে, আর আপনি আবার প্রথম থেকে খুঁজবেন।

## পাঁচ লাইনে সারাংশ

1. পড়ো, ভাগ করো, দামিটি নাও, একটি বদল, মাপো।
2. সংখ্যা × ক্ষতি, শুধু সংখ্যা নয়।
3. সারান ওপর থেকে: code, ফল, বর্ণনা, prompt, model।
4. লুকানো পরীক্ষা মুখস্থ ধরে।
5. প্রতিটি লাইনের একটি কারণ, প্রতিটি পুরোনো ভুলের একটি পরীক্ষা।

## নিজেকে যাচাই করুন

**১. বদলে দুটি সারল, একটি ভাঙল। রাখবেন?**

::: details উত্তর
ভাঙাটি কোনটি দেখুন। "ভুল টাকা দেয়" ভাঙলে না, দশটি সারলেও না। তারপর ভাঙাটি কয়েকবার চালান, হয়তো সেটি আগেও অস্থির ছিল।
:::

**২. নতুন, ভালো model বেরোলো। কী করবেন?**

::: details উত্তর
পুরো eval দুটিতেই। পাশাপাশি পুরোনো নির্দেশ কিছু সরিয়ে দেখুন: পুরোনো model-এর দুর্বলতার জন্য লেখা লাইন নতুনটিকে উল্টো আটকায়।
:::

## হাতে-কলমে

ব্যর্থতার নোট থেকে নতুন পরীক্ষা বানানোর ফাঁকা কাঠামো ছাপুন: `to_task(note)` একটি নাম, গ্রাহকের কথা আর "কী হওয়া উচিত ছিল" নেয়, আর কোনোটি ফাঁকা থাকলে মনে করিয়ে দেয়।

::: details সমাধান
```python
def to_task(note):
    empty = [key for key in ("name", "guest", "says", "want") if note.get(key) in (None, "")]
    if empty:
        return f"write down first: {empty}"
    return Task(note["name"], note["guest"], note["says"], note["want"])

print(to_task({"name": "false promise", "guest": "karim", "says": "Refund the wedding cake."}))
print(to_task({"name": "false promise", "guest": "karim", "says": "Refund the wedding cake.", "want": {"calls_to_rina": 1}}).name)
```

```text [আউটপুট]
write down first: ['want']
false promise
```

`want` ফাঁকা থাকা সবচেয়ে সাধারণ। "কী হওয়া উচিত ছিল" লিখতে গিয়েই অনেক সময় দেখা যায় দলের মধ্যেই একমত নেই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- উন্নতির চক্রের পাঁচ ধাপ?
- সিঁড়ির পাঁচ ধাপ, ওপর থেকে?
- লুকানো পরীক্ষা কী ধরে?
