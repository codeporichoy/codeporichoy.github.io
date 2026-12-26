# ১৪. Prompt-ও code: version ও test

> **এই অধ্যায় শেষে পারবেন:** prompt বদলালে কী ভালো হলো আর কী ভাঙল তা দুই মিনিটে দেখতে, আর দরকারে আগেরটিতে ফিরতে।
>
> **আগে জানা দরকার:** [ভালো prompt](./prompting), [Git](/git/), [Test](/python/testing)

## গল্প দিয়ে শুরু

শুক্রবার বিকেলে মিতু prompt-এ একটি লাইন যোগ করলেন: "উত্তর ছোট রাখো।" উত্তর সুন্দর ছোট হলো। সোমবার জানা গেল, bot ক্ষমা চাওয়া বন্ধ করে দিয়েছে, আর ফেরতের শর্তও বলছে না। ছোট রাখতে গিয়ে সেগুলোই বাদ।

আগের prompt কোথায়? মিতু সরাসরি admin panel-এ বদলেছিলেন। নেই।

## সহজ করে ভাবুন: রেসিপির খাতা

ভালো বাবুর্চি রেসিপি বদলালে তারিখ দিয়ে লেখেন, আর **চেখে** দেখেন, একা নয়, কয়েকজনকে দিয়ে। Prompt-ও রেসিপি।

## কোডে দেখি

### ১. Prompt থাকবে ফাইলে, নামসহ

```python
import hashlib
from string import Template

PROMPTS = {
    "reply/1": "You write replies for Rina's tea stall.\nFacts: $facts\nSay sorry if something went wrong, then say what happens next. Two short sentences.",
    "reply/2": "You write replies for Rina's tea stall.\nFacts: $facts\nKeep it as short as possible.",
}

def render(name, **values):
    text = Template(PROMPTS[name]).substitute(values)
    return text, f"{name}#{hashlib.sha256(PROMPTS[name].encode()).hexdigest()[:6]}"

text, tag = render("reply/1", facts="Broken cake: new one free.")
print(tag)
print(text)
```

```text [আউটপুট]
reply/1#089018
You write replies for Rina's tea stall.
Facts: Broken cake: new one free.
Say sorry if something went wrong, then say what happens next. Two short sentences.
```

আসল app-এ `prompts/reply.md`, Git-এ। প্রতিটি উত্তরের সঙ্গে `tag` log-এ রাখুন, তাহলে তিন সপ্তাহ পরেও জানবেন **কোন prompt** এই উত্তর দিয়েছিল। `substitute` কোনো ঘর বাদ পড়লে error দেয়, চুপ থাকে না:

```python
try:
    render("reply/1")
except KeyError as error:
    print("missing:", error)
```

```text [আউটপুট]
missing: 'facts'
```

### ২. ছোট test, code দিয়ে

অনেক কিছু মাপতে model লাগে না:

```python
CASES = [
    {"message": "My cake was broken!", "facts": "Broken cake: new one free.", "must": ["free"], "sorry": True},
    {"message": "Are you open on Friday?", "facts": "Closed on Friday.", "must": ["closed", "friday"], "sorry": False},
    {"message": "I waited one hour for tea", "facts": "Late delivery: fee returned.", "must": ["fee"], "sorry": True},
]

def judge(answer, case):
    low, failed = answer.lower(), []
    failed += [f"no '{word}'" for word in case["must"] if word not in low]
    if case["sorry"] and not any(word in low for word in ("sorry", "apolog")):
        failed.append("no sorry")
    if len(answer.split()) > 45:
        failed.append("too long")
    return failed

print(judge("We are closed on Friday.", CASES[1]))
print(judge("New cake coming.", CASES[0]))
```

```text [আউটপুট]
[]
["no 'free'", 'no sorry']
```

### ৩. দুই version পাশাপাশি

```python
from llm import ask

def run(name):
    results = []
    for case in CASES:
        system, _ = render(name, facts=case["facts"])
        answer = ask([{"role": "system", "content": system}, {"role": "user", "content": case["message"]}])
        results.append((answer, judge(answer, case)))
    return results

old, new = run("reply/1"), run("reply/2")
for case, (a, failed_a), (b, failed_b) in zip(CASES, old, new):
    print(f"\n{case['message']}\n  1 {failed_a or 'ok'}: {a}\n  2 {failed_b or 'ok'}: {b}")
```

```text [নমুনা আউটপুট]

My cake was broken!
  1 ok: I am so sorry to hear that your cake broke. We will give you a brand new one for free.
  2 ['no sorry']: No worries! Here is a fresh one for free.

Are you open on Friday?
  1 ok: I'm sorry, but I am closed on Fridays. You can visit me again tomorrow!
  2 ok: No, I'm closed on Fridays.

I waited one hour for tea
  1 ["no 'fee'"]: I am so sorry for the long wait and the inconvenience it caused you. We will refund your payment immediately to make it right.
  2 ["no 'fee'"]: Sorry for the wait! Here is your free tea.
```

দুই নম্বর version ক্ষমা চাইতে ভুলেছে, যন্ত্র ধরেছে। শেষ প্রশ্নে **দুটিই** ফেল: একটি পুরো টাকা, অন্যটি ফ্রি চা দিতে চেয়েছে, অথচ নিয়ম শুধু delivery fee। আর একটি জিনিস যন্ত্র ধরেনি, পড়ে দেখতে হয়: "কাল আসুন" কথাটি কোথা থেকে এলো?

শুক্রবার বিকেলে এই দুই মিনিট খরচ করলে সোমবারটা অন্যরকম হতো।

### ৪. নিয়ম: ভাঙলে আটকাও

```python
def compare(old, new):
    broke = [case["message"] for case, a, b in zip(CASES, old, new) if not a[1] and b[1]]
    fixed = [case["message"] for case, a, b in zip(CASES, old, new) if a[1] and not b[1]]
    return {"fixed": fixed, "broke": broke, "ship": not broke}

good, bad = ("fine", []), ("oops", ["no sorry"])
print(compare([good, bad, good], [good, good, bad]))
```

```text [আউটপুট]
{'fixed': ['Are you open on Friday?'], 'broke': ['I waited one hour for tea'], 'ship': False}
```

গড় নম্বর একই, ৩-এর মধ্যে ২। কিন্তু **একটি সারল, একটি ভাঙল**। শুধু গড় দেখলে এটি কখনো চোখে পড়ত না।

## কোথায় রাখবেন

| পথ | ভালো | খারাপ |
| --- | --- | --- |
| Git-এ ফাইল | Review, ইতিহাস, code-এর সঙ্গে মিল | বদলাতে deploy লাগে |
| Prompt registry (Langfuse-এর মতো tool) | যাঁরা code লেখেন না তাঁরাও বদলান, সঙ্গে সঙ্গে | Test এড়িয়ে যাওয়া সহজ |
| Admin panel-এর একটি ঘর, ইতিহাস ছাড়া | কিছুই না | মিতুর সোমবার |

যেখানেই রাখুন: version, কে বদলালেন, আর **চালু হওয়ার আগে test**।

## বলুন তো, কোনটি prompt-এর version?

একই prompt, শুধু model বদলেছে। নতুন version ধরবেন?

::: details উত্তর দেখুন
হ্যাঁ, পুরো সেটটির: prompt + model + settings (temperature, effort) + tool-এর বর্ণনা। একটি বদলালেই আচরণ বদলাতে পারে, তাই log-এ সবগুলো।
:::

## সাধারণ ভুল

**১. Test হুবহু লেখা মেলায়।** `answer == "Sorry, ..."` কালই ভাঙবে। কী থাকতে হবে, কী থাকা চলবে না, সেটি দেখুন।

**২. "sorry" শব্দ খোঁজা মানেই মান মাপা।** ওপরের পরীক্ষা মোটা দাগের। সূক্ষ্ম বিচারে [LLM judge](./llm-judge)।

**৩. একই উদাহরণে বারবার ঠিক করা।** একসময় prompt শুধু ওই তিনটিই পারে। মাঝে মাঝে নতুন, আসল উদাহরণ যোগ করুন।

## পাঁচ লাইনে সারাংশ

1. Prompt Git-এ, version-সহ।
2. প্রতিটি উত্তরের log-এ prompt আর model-এর নাম।
3. ছোট test code দিয়েই হয়।
4. গড় নয়, কোনটি ভাঙল সেটি দেখুন।
5. চালুর আগে test, শুক্রবার বিকেলেও।

## নিজেকে যাচাই করুন

**১. Prompt আর code একই PR-এ কেন ভালো?**

::: details উত্তর
নতুন prompt হয়তো নতুন একটি ঘর চায়, যেটি code দেয়। আলাদা হলে মাঝখানে কিছুক্ষণ ভাঙা অবস্থা থাকে।
:::

**২. ৩টি test-এ ৩টিই ঠিক। চালু করবেন?**

::: details উত্তর
শুরুর জন্য কিছু না থাকার চেয়ে ভালো, কিন্তু ৩০টির লক্ষ্যে যান, বিশেষ করে গত সপ্তাহের আসল ভুলগুলো।
:::

## হাতে-কলমে

`placeholders(template)` লিখুন যেটি prompt-এর সব ঘরের নাম দেয়, আর একটি test লিখুন যে প্রতিটি version একই ঘর চায়।

::: details সমাধান
```python
def placeholders(template):
    return sorted(Template(template).get_identifiers())

needs = {name: placeholders(text) for name, text in PROMPTS.items()}
print(needs, "same:", len({tuple(v) for v in needs.values()}) == 1)
```

```text [আউটপুট]
{'reply/1': ['facts'], 'reply/2': ['facts']} same: True
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একটি উত্তরের সঙ্গে log-এ কী কী থাকবে?
- গড় নম্বর কী লুকায়?
- Prompt কোথায় রাখবেন, কেন?
