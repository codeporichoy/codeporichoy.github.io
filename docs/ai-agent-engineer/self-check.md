# ৮. "হয়ে গেছে" নয়, প্রমাণ

> **এই অধ্যায় শেষে পারবেন:** Agent-এর কথার বদলে ফল যাচাই করতে, ভুলটি তাকে ফেরত দিতে, আর জানতে কখন "নিজেই নিজের কাজ দেখো" কাজ করে, কখন না।
>
> **আগে জানা দরকার:** [আগে পরিকল্পনা](./planning)

## গল্প দিয়ে শুরু

মামা বাড়ির মিস্ত্রিকে phone করলেন, "কল সারানো হয়েছে?" "জি, একদম!" মামা বাড়ি ফিরে দেখলেন কল থেকে পানি পড়ছে। মিস্ত্রি মিথ্যা বলেননি, তিনি washer বদলেছেন, আর **ধরে নিয়েছেন** তাতেই হবে। কল খুলে দেখেননি।

Agent হুবহু এই মিস্ত্রি। সে নিজের কাজের বর্ণনা দেয়, ফলের না।

## সহজ করে ভাবুন: কল খুলে দেখা

যাচাইয়ের একটি সিঁড়ি আছে, ওপরেরটি সবচেয়ে ভরসার:

| ধাপ | উদাহরণ |
| --- | --- |
| ১. জগৎ দেখা | Database-এ সারি আছে? ফাইল খোলে? Test সবুজ? |
| ২. নিয়মে মেলানো | যোগফল মেলে? তারিখ ঠিক আকারে? |
| ৩. অন্য model-এর চোখ | নতুন context-এ, শুধু কাজ আর ফল দেখে |
| ৪. একই model, একই আলোচনায় "ঠিক আছে তো?" | সবচেয়ে দুর্বল |

## কোডে দেখি

### ১. যাচাইসহ loop

```python
from agent import run

def run_until(task, tools, check, rounds=3, **options):
    """check() returns None when all is well, or a text that says what is wrong."""
    result, history = run(task, tools, **options), []
    for _ in range(rounds):
        problem = check()
        history.append(problem or "ok")
        if problem is None:
            break
        result.messages.append({"role": "user", "content": f"A check failed: {problem}\nFix it."})
        result = run(result.messages, tools, **options)
    else:
        history.append(check() or "ok")
    return result, history
```

`check` কোনো model নয়, সাধারণ function। সে agent-এর কথা **শোনেই না**।

### ২. পরীক্ষা: একটি function লেখানো

Agent-কে একটি ফাইল লিখতে দিই। যাচাই: সত্যিকারের test, আলাদা process-এ।

```python
import pathlib
import subprocess
import sys
from toolkit import tool

FOLDER = pathlib.Path("shop")
FOLDER.mkdir(exist_ok=True)

@tool
def write_file(name: str, text: str) -> str:
    """Write a whole file."""
    (FOLDER / pathlib.Path(name).name).write_text(text)
    return "written"

TESTS = """
from fee import delivery_fee
cases = [((400, "dhaka"), 60), ((500, "dhaka"), 0), ((900, "dhaka"), 0), ((100, "khulna"), 120), ((900, "khulna"), 120)]
bad = [f"delivery_fee{args} gave {delivery_fee(*args)}, expected {want}" for args, want in cases if delivery_fee(*args) != want]
raise SystemExit("; ".join(bad) or 0)
"""

def tests():
    (FOLDER / "check_fee.py").write_text(TESTS)
    done = subprocess.run([sys.executable, "check_fee.py"], cwd=FOLDER, capture_output=True, text=True, timeout=10)
    return None if done.returncode == 0 else (done.stderr.strip().splitlines() or ["failed"])[-1]
```

```python
TASK = """Write fee.py with delivery_fee(taka, city). In dhaka it is 60, but free from 500 taka. In any other city it is always 120.
Use write_file, then say you are done."""

result, history = run_until(TASK, [write_file], tests)
print("the agent says:", result.answer)
print("the tests say: ", history)
print((FOLDER / "fee.py").read_text())
```

```text [নমুনা আউটপুট]
the agent says: I am done.
the tests say:  ['ok']
def delivery_fee(taka, city):
    if city == "dhaka":
        if taka >= 500:
            return 0
        else:
            return 60
    else:
        return 120
```

::: danger নিজের computer-এ সাবধান
এখানে model-এর লেখা code আপনার computer-এ চলল। ছোট, চেনা কাজে শেখার জন্য ঠিক আছে। আসল কাজে এটি চলবে [sandbox](./code-sandbox)-এ।
:::

### ৩. ভুল হলে কী ঘটে

ভালো model প্রথমবারেই পেরে যেতে পারে, তাই ভুল পথটি মহড়ায় দেখি:

```python
from script import script

WRONG = "def delivery_fee(taka, city):\n    return 0 if taka > 500 else 60\n"
RIGHT = "def delivery_fee(taka, city):\n    if city != 'dhaka':\n        return 120\n    return 0 if taka >= 500 else 60\n"

result, history = run_until(TASK, [write_file], tests, model=script(
    ("write_file", {"name": "fee.py", "text": WRONG}), "Done! Everything works perfectly.",
    ("write_file", {"name": "fee.py", "text": RIGHT}), "Fixed the limit and the other cities."))
print("\n".join(history))
```

```text [আউটপুট]
delivery_fee(500, 'dhaka') gave 60, expected 0; delivery_fee(100, 'khulna') gave 60, expected 120; delivery_fee(900, 'khulna') gave 0, expected 120
ok
```

"Everything works perfectly" লেখাটি কোথাও ব্যবহারই হয়নি। আর test-এর বার্তাটি দেখুন: কোন input, কী এলো, কী আসার কথা। এই বার্তা যত ভালো, পরের চেষ্টা তত ভালো।

### ৪. অন্য চোখ

যেখানে test লেখা যায় না (একটি email-এর ভদ্রতা, report-এর সম্পূর্ণতা), সেখানে model-কে বিচারক করুন। তিনটি নিয়ম: **নতুন আলোচনা**, **নির্দিষ্ট তালিকা**, আর **প্রমাণ চাওয়া**।

```python
import json
from llm import ask

REVIEW = """You check an email before it is sent. For each rule, first copy the words of the email that show it, then say pass true or false.
Rules: day = it names the day of the visit. time = it names the time of the visit. phone = it gives a phone number.
Answer as JSON: {{"day": {{"words": "...", "pass": true}}, "time": {{...}}, "phone": {{...}}}}. If nothing in the email shows a rule, words is "" and pass is false.

Email:
{email}"""

def review(email):
    marks = json.loads(ask(REVIEW.format(email=email), response_format={"type": "json_object"}))
    return [rule for rule, mark in marks.items() if not mark["pass"] or mark["words"].lower() not in email.lower() or not mark["words"]]

print(review("Dear teacher, we will come on Saturday at 10 in the morning. Call me: 01700-000000. Rina"))
print(review("Dear teacher, we will come on Saturday. We are very happy! Rina"))
```

```text [নমুনা আউটপুট]
[]
['time', 'phone']
```

`words` সত্যিই email-এ আছে কি না, সেটি code মিলিয়ে দেখে। তাই বিচারক প্রমাণ বানিয়ে লিখলে ধরা পড়ে।

## বলুন তো, কী দিয়ে যাচাই করবেন?

(ক) Agent ৩০০ ছবির নাম বদলেছে। (খ) Agent একটি research-এর সারাংশ লিখেছে। (গ) Agent website-এর button-এর রং বদলেছে।

::: details উত্তর দেখুন
(ক) Code: সংখ্যা ৩০০-ই আছে? নাম নিয়মে মেলে? কোনোটির আকার শূন্য? (খ) উদ্ধৃতিগুলো উৎসে আছে কি না code-এ, বাকিটা অন্য চোখে। (গ) Browser-এ খুলে ছবি তুলে দেখা ([অধ্যায় ১৫](./browser))।
:::

## সাধারণ ভুল

**১. "নিজের উত্তর আবার দেখো" বলেই নিশ্চিন্ত।** বাইরের কোনো নতুন তথ্য না এলে model প্রায়ই ঠিক উত্তরকেও ভুল বানায়, আর ভুলকে সমর্থন করে। যাচাই মানে **নতুন তথ্য**।

**২. Agent-কে test বদলানোর অধিকার দেওয়া।** সবুজ করার সবচেয়ে সহজ পথ test মুছে দেওয়া। আমাদের `tests()` তাই প্রতিবার test ফাইলটি নিজে নতুন করে লেখে।

**৩. যাচাইয়ের সীমা না রাখা।** `rounds=3` ছাড়া এটিও অনন্ত loop।

## পাঁচ লাইনে সারাংশ

1. Agent কাজের কথা বলে, ফলের না।
2. জগৎ দেখা সবচেয়ে ভালো যাচাই, "ঠিক আছে তো?" সবচেয়ে দুর্বল।
3. যাচাই ভাঙলে বার্তা ফেরত, আবার চেষ্টা, সীমার মধ্যে।
4. বিচারক model হলে: নতুন আলোচনা, তালিকা, প্রমাণ।
5. যে পরীক্ষা দেয়, সে প্রশ্নপত্র ছোঁবে না।

## নিজেকে যাচাই করুন

**১. সব test সবুজ, তবু কাজ ভুল। কীভাবে সম্ভব?**

::: details উত্তর
Test-এ যে পাঁচটি উদাহরণ আছে, code শুধু সেগুলোই মেলায় (`if taka == 400: return 60`)। তাই কিছু test agent-কে **দেখাবেন না**, শেষে আলাদা করে চালান।
:::

**২. যাচাই নিজে ভুল হলে?**

::: details উত্তর
Agent ঠিক কাজকে বদলে ভুল বানাবে, আর তিন পালার খরচ যাবে। তাই যাচাইটি আগে দুটি জানা উদাহরণে চালান: একটি ঠিক, একটি ভুল। দুটোই ঠিক চিনলে তবেই বসান।
:::

## হাতে-কলমে

যাচাইয়ের যাচাই: `trust(check, good, bad)` লিখুন, যা নিশ্চিত করে check ঠিককে `None` আর ভুলকে লেখা ফেরায়। `tests`-এর ওপর চালান।

::: details সমাধান
```python
def trust(check, good, bad):
    good()
    calm = check() is None
    bad()
    return calm and check() is not None

def put(text):
    return lambda: (FOLDER / "fee.py").write_text(text)

print(trust(tests, put(RIGHT), put(WRONG)))
print(trust(lambda: None, put(RIGHT), put(WRONG)))
```

```text [আউটপুট]
True
False
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- যাচাইয়ের চার ধাপের সিঁড়ি?
- কেন "আবার দেখো" দুর্বল?
- বিচারক model-এর তিন নিয়ম?
