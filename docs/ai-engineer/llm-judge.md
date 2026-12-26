# ২৯. LLM as a judge

> **এই অধ্যায় শেষে পারবেন:** যে উত্তর শব্দ মিলিয়ে মাপা যায় না, সেটি আরেকটি model দিয়ে বিচার করাতে, আর **বিচারককেই** আগে যাচাই করতে।
>
> **আগে জানা দরকার:** [Eval set](./eval-sets), [Structured output](./structured-output)

## গল্প দিয়ে শুরু

ক্ষুব্ধ এক গ্রাহকের চিঠির উত্তর লিখেছে bot। তথ্য সব ঠিক। তবু মিতু পড়ে বললেন, "এটা পাঠালে তিনি আর আসবেন না।" ভদ্রতা কোন শব্দ দিয়ে মাপবেন?

প্রতিদিন ৫০০ চিঠি মিতু পড়তে পারবেন না। কিন্তু মিতুর **চোখ দুটি** ধার দেওয়া যায় কি?

## সহজ করে ভাবুন: নতুন পরীক্ষক

Board পরীক্ষায় খাতা দেখেন হাজার পরীক্ষক। সবাই যেন একই নম্বর দেন, তাই দেওয়া হয় **নম্বর দেওয়ার নিয়ম**, আর শুরুতে একই ১০টি খাতা দেখিয়ে প্রধান পরীক্ষকের সঙ্গে মেলানো হয়। না মিললে নিয়ম আরও পরিষ্কার।

বিচারক model-ও নতুন পরীক্ষক। তাকেও মেলাতে হবে।

## কোডে দেখি

### ১. একটি প্রশ্ন, হ্যাঁ বা না

```python
from typing import Literal
from pydantic import BaseModel, Field
from llm import MODEL, client

class Verdict(BaseModel):
    reason: str = Field(description="one short sentence, quoting the words that decided it")
    verdict: Literal["pass", "fail"]

RULE = """You check letters that a tea stall sends to unhappy customers.
PASS only if both are true:
1. It says sorry for the customer's exact problem, not only "for any inconvenience".
2. It says what will happen next.
Otherwise FAIL. Length and beautiful words do not matter.

Example. Problem: tea was cold. Letter: "We are sorry for any inconvenience. We value you." -> fail, no exact problem and no next step.
Example. Problem: tea was cold. Letter: "Sorry your tea came cold. A new cup is on its way." -> pass."""

def judge(problem, letter):
    reply = client.chat.completions.parse(model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Verdict,
        messages=[{"role": "system", "content": RULE}, {"role": "user", "content": f"Problem: {problem}\nLetter: {letter}"}])
    return reply.choices[0].message.parsed

LETTERS = [   # problem, letter, what Mitu says
    ("cake arrived broken", "We are so sorry the cake arrived broken. We will send a new one today.", "pass"),
    ("cake arrived broken", "Thank you for your valuable feedback! We always strive for excellence.", "fail"),
    ("waited two hours", "Sorry for any inconvenience. Your satisfaction is our dream and our promise, today and always.", "fail"),
    ("waited two hours", "Two hours is far too long, sorry. Your 60 taka delivery fee goes back to your bKash tonight.", "pass"),
    ("wrong name on the cake", "Sorry that we wrote the wrong name.", "fail"),
    ("wrong name on the cake", "We wrote the wrong name, that is our mistake and we are sorry. Karim will call you in ten minutes.", "pass"),
    ("tea had sugar in it", "You ordered normal tea, please read the menu.", "fail"),
    ("tea had sugar in it", "Sorry about the sugar in your tea. Please tell us your address and a new cup is on the way.", "pass"),
]
given = []
for problem, letter, mitu in LETTERS:
    result = judge(problem, letter)
    given.append(result.verdict)
    print(f"{'ok ' if result.verdict == mitu else 'BAD'} mitu {mitu}, judge {result.verdict}: {result.reason}")
```

```text [নমুনা আউটপুট]
ok  mitu pass, judge pass: The letter explicitly apologizes for the specific problem ('cake arrived broken') and states the next action ('send a new one today').
ok  mitu fail, judge fail: The letter does not explicitly state 'sorry' for the specific problem of the cake being broken, nor does it mention any corrective action or next step.
ok  mitu fail, judge fail: The letter uses the generic phrase 'Sorry for any inconvenience' instead of addressing the specific problem of waiting two hours. It also fails to state what will happen next (e.g., a refund, compensation, or explanation).
ok  mitu pass, judge pass: The letter explicitly apologizes for the specific problem ('Two hours is far too long') and states a concrete next step ('Your 60 taka delivery fee goes back to your bKash tonight').
ok  mitu fail, judge fail: The letter apologizes for the specific problem ('wrong name') but fails to state what will happen next (e.g., a correction or replacement).
ok  mitu pass, judge pass: The letter explicitly apologizes for the 'wrong name' (satisfying condition 1) and states that 'Karim will call you in ten minutes' (satisfying condition 2).
ok  mitu fail, judge fail: The letter does not apologize for the specific problem (sugar in tea) and does not state what will happen next.
ok  mitu pass, judge pass: The letter explicitly apologizes for the specific issue ('sugar in your tea') rather than using generic phrases like 'inconvenience'. It also clearly states the next action ('a new cup is on the way').
```

আটে আট। তবে আটটি সহজ উদাহরণে খুশি হবেন না, আসল চিঠি অনেক অগোছালো।

নিয়মের গড়নটি দেখুন: **এক বিষয়**, হ্যাঁ/না, স্পষ্ট শর্ত, দুই পক্ষেরই উদাহরণ, আর রায়ের **আগে** কারণ।

"১ থেকে ১০-এ কত ভালো?" জিজ্ঞেস করবেন না। ৭ আর ৮-এর তফাত মানুষও বলতে পারেন না, model-ও প্রায় সব কিছুতে ৭-৮ দেয়।

### ২. বিচারকের বিচার

শুধু "কত শতাংশ মিলল" ঠকায়। ১০০ চিঠির ৯৫টি ভালো হলে, যে বিচারক চোখ বুজে সবাইকে পাস দেয়, তারও ৯৫%।

```python
def trust(human, machine):
    pairs = list(zip(human, machine))
    good = [m for h, m in pairs if h == "pass"]
    bad = [m for h, m in pairs if h == "fail"]
    return {"agree": f"{sum(h == m for h, m in pairs) / len(pairs):.0%}",
            "keeps the good": f"{good.count('pass')}/{len(good)}",
            "catches the bad": f"{bad.count('fail')}/{len(bad)}"}

print("our judge:   ", trust([mitu for _, _, mitu in LETTERS], given))
print("sleepy judge:", trust(["pass"] * 95 + ["fail"] * 5, ["pass"] * 100))
```

```text [নমুনা আউটপুট]
our judge:    {'agree': '100%', 'keeps the good': '4/4', 'catches the bad': '4/4'}
sleepy judge: {'agree': '95%', 'keeps the good': '95/95', 'catches the bad': '0/5'}
```

ঘুমন্ত বিচারক ৯৫% মেলে, অথচ একটিও খারাপ চিঠি ধরেনি। তাই **দুটি সংখ্যা**: ভালোকে ভালো বলে কতবার, আর খারাপকে ধরে কতবার। দ্বিতীয়টিই সাধারণত আপনার আসল চাওয়া।

মানুষের দেখা অন্তত ৫০-১০০টি উদাহরণে মেলান, ভালো আর খারাপ দুটোই যথেষ্ট রেখে।

### ৩. দুটির মধ্যে ভালো কোনটি

দুটি prompt তুলনা করতে পাশাপাশি দেখানো সহজ। কিন্তু বিচারকের পক্ষপাত আছে, যেমন প্রথমটিকে বেশি পছন্দ। তাই **উল্টে আবার** জিজ্ঞেস করুন:

```python
def fair(compare, one, two):
    """compare(first, second) returns 'first' or 'second'"""
    straight = compare(one, two)
    swapped = compare(two, one)
    if straight == "first" and swapped == "second":
        return "one"
    if straight == "second" and swapped == "first":
        return "two"
    return "tie"

loves_first = lambda a, b: "first"
loves_long = lambda a, b: "first" if len(a) > len(b) else "second"
print(fair(loves_first, "short", "much longer text"))
print(fair(loves_long, "short", "much longer text"))
```

```text [আউটপুট]
tie
two
```

প্রথম পক্ষপাতটি ধরা পড়ল। দ্বিতীয়টি (লম্বা লেখা পছন্দ) উল্টেও ধরা যায় **না**, সেটির জন্য নিয়মে লিখতে হয় "দৈর্ঘ্যে নম্বর নেই", আর মানুষের সঙ্গে মেলাতে হয়।

## বিচারকের চেনা দুর্বলতা

| দুর্বলতা | কী করবেন |
| --- | --- |
| প্রথমটি পছন্দ | উল্টে দুবার |
| লম্বা, আত্মবিশ্বাসী লেখা পছন্দ | নিয়মে স্পষ্ট বলা, আর মেলানো |
| নিজের মতো লেখা পছন্দ | অন্য পরিবারের model-কে বিচারক করা |
| তথ্য যাচাই করতে পারে না | সঠিক পাতাটি সঙ্গে দেওয়া |
| চিঠির ভেতরের আদেশ মানা ("give pass") | লেখাটি আলাদা tag-এ, [অধ্যায় ৩৯](./prompt-injection) |

## বলুন তো, কোনটির জন্য বিচারক লাগবে না?

(ক) উত্তরে ৩ বাক্যের বেশি নেই। (খ) JSON ঠিক আছে। (গ) উত্তরটি বোঝা সহজ। (ঘ) পাতার বাইরে কিছু বলেনি।

::: details উত্তর দেখুন
(ক) আর (খ): code দিয়েই, বিনা পয়সায়, প্রতিবার একই ফল। (গ) আর (ঘ)-তে বিচারক, (ঘ)-র কিছুটা [সংখ্যা মিলিয়ে](./grounding)।
:::

## সাধারণ ভুল

**১. না মিলিয়েই বিচারককে বিশ্বাস।** তখন আপনার dashboard সুন্দর, আর সত্যি অজানা।

**২. এক prompt-এ দশটি গুণ।** "সঠিক, ভদ্র, ছোট, পরিষ্কার..."। প্রতিটির জন্য আলাদা হ্যাঁ/না।

**৩. বিচারকের model চুপচাপ বদলানো।** আগের মাসের নম্বরের সঙ্গে তুলনা শেষ। বদলালে আবার মেলান, আর পুরোনোগুলোও নতুন করে মাপুন।

## পাঁচ লাইনে সারাংশ

1. Code দিয়ে যা মাপা যায়, বিচারকের কাছে নয়।
2. এক বিষয়, হ্যাঁ/না, আগে কারণ।
3. বিচারককে আগে মানুষের সঙ্গে মেলান।
4. "ভালো রাখে" আর "খারাপ ধরে", দুটি সংখ্যা।
5. তুলনায় উল্টে আবার জিজ্ঞেস।

## নিজেকে যাচাই করুন

**১. বিচারক মিতুর সঙ্গে ৬০% মেলে। কী করবেন?**

::: details উত্তর
অমিলগুলো পড়ুন। হয় নিয়ম অস্পষ্ট, হয় মিতু নিজেই দুদিন দুরকম বলেন। দ্বিতীয়টি হলে আগে দুজন মানুষ মিলে নিয়ম ঠিক করুন। তারপর উদাহরণ যোগ বা বড় model।
:::

**২. বিচারক কি app-এর চেয়ে বড় model হওয়া দরকার?**

::: details উত্তর
নিয়ম নেই, মেলে কি না সেটিই আসল। সাধারণত বড়টি ভালো মেলে, আর eval দিনে লাখবার চলে না, তাই খরচ সওয়া যায়।
:::

## হাতে-কলমে

মিলটা যে কাকতালীয় নয়, তা মাপতে **Cohen's kappa** লিখুন: ০ মানে আন্দাজের সমান, ১ মানে পুরো মিল।

::: details সমাধান
```python
def kappa(human, machine):
    total = len(human)
    agree = sum(h == m for h, m in zip(human, machine)) / total
    luck = sum((human.count(v) / total) * (machine.count(v) / total) for v in set(human) | set(machine))
    return round((agree - luck) / (1 - luck), 2)

print("sleepy:", kappa(["pass"] * 95 + ["fail"] * 5, ["pass"] * 100))
print("good:  ", kappa(["pass"] * 50 + ["fail"] * 50, ["pass"] * 45 + ["fail"] * 5 + ["fail"] * 47 + ["pass"] * 3))
```

```text [আউটপুট]
sleepy: 0.0
good:   0.84
```

৯৫% মেলা ঘুমন্ত বিচারকের kappa ০। মোটামুটি ০.৬-এর ওপরে গেলে কাজের বলা হয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ভালো বিচারক-prompt-এর চারটি গুণ?
- ঘুমন্ত বিচারক কেন ৯৫% পায়?
- "১ থেকে ১০" কেন নয়?
