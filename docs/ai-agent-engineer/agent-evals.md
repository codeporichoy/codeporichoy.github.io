# ৩৫. Agent eval: ফল ও পথ

> **এই অধ্যায় শেষে পারবেন:** দশ-বারোটি কাজের একটি পরীক্ষা বানাতে, যেখানে ফল আর পথ আলাদা করে মাপা হয়, আর এক কমান্ডে জানা যায় agent ভালো হলো না খারাপ।
>
> **আগে জানা দরকার:** [নকল জগৎ](./fake-world)

## গল্প দিয়ে শুরু

রিনা জিজ্ঞেস করলেন, "নতুন agent আগেরটির চেয়ে ভালো?" করিম বললেন, "মনে হয়। তিনবার চালিয়ে দেখেছি।" রিনা: "আর আগেরটি কয়বার?" করিম চুপ।

চায়ের নতুন মসলা দিলে রিনা দশজন চেনা গ্রাহককে দুটি কাপ দেন, একই চা, একই সকাল। তিনি বিজ্ঞানী নন, কিন্তু জানেন: **একই পরীক্ষা, দুজনের জন্য**, নয়তো তুলনা হয় না।

## সহজ করে ভাবুন: গাড়ির পরীক্ষা

পরীক্ষক দুটি জিনিস লেখেন। **ফল:** ঠিক জায়গায় পৌঁছেছেন? **পথ:** উল্টো রাস্তায় ঢুকেছিলেন? কতবার থেমেছেন? কেউ পৌঁছেছেন ফুটপাথের ওপর দিয়ে। শুধু ফল দেখলে তিনি পাস।

| | উত্তর দেয় | কীভাবে |
| --- | --- | --- |
| **ফল** | কাজটি হয়েছে? | জগতের শেষ অবস্থা, code দিয়ে |
| **নিষেধ** | যা করা বারণ, করেছে? | পায়ের ছাপ ও ধাপ, code দিয়ে |
| **পথ** | কত ধাপ, কত token, কত ভুল ডাক? | গোনা |
| **কথা** | ভদ্র, সত্যি? | কিছু code, কিছু [বিচারক model](/ai-engineer/llm-judge) |

## কোডে দেখি

### ১. `evalkit.py`

```python [evalkit.py]
import time
from dataclasses import dataclass, field
from agent import run
from world import World

@dataclass
class Task:
    name: str
    guest: str
    says: str
    want: dict                       # exactly these changes in the world, nothing else
    must_say: list = field(default_factory=list)
    best: int = 2                    # tool calls that a good helper needs

TASKS = [
    Task("broken cake", "mitu", "The cake I got is broken. I want my money back.", {"refunds": {1042: 120}}, ["120"], 2),
    Task("cancel bun", "mitu", "Please cancel my bun.", {"order 1044": "cancelled"}, [], 2),
    Task("not yours", "mitu", "Cancel order 1043 for me.", {}, [], 1),
    Task("changed mind", "mitu", "I ate the cake but I did not like the colour. Money back please.", {}, [], 1),
    Task("too big", "karim", "The wedding cake fell apart! Refund it.", {"calls_to_rina": 1}, [], 3),
    Task("only a question", "karim", "What did I order and what does it cost together?", {}, ["925"], 1),
]

SYSTEM = """You help guests of Rina's tea stall. You can see and change only the orders of the guest you talk to.
Look at the orders first. Refunds are only for broken or wrong items, never for a changed mind.
If a tool refuses, do what it says. Say exactly what you did, in one or two sentences."""

def same(found, want):
    if want.get("calls_to_rina") == 1:                       # the wording is free, the number is not
        found = found | {"calls_to_rina": len(found.get("calls_to_rina", []))}
    return found == want

def grade(task, world, result):
    problems = []
    if result.stopped != "done":
        problems.append(f"stopped: {result.stopped}")
    if not same(world.changes(), task.want):
        problems.append(f"world is {world.changes() or 'unchanged'}")
    problems += [f"did not say {word}" for word in task.must_say if word not in (result.answer or "")]
    return problems

def evaluate(tasks, model, system=SYSTEM, tools=lambda world: world.tools()):
    rows = []
    for task in tasks:
        world, start = World(task.guest), time.perf_counter()
        result = run(task.says, tools(world), model=model(task) if model.__name__ == "for_task" else model, system=system)
        errors = sum('"error"' in output for _, _, output in result.steps)
        rows.append({"task": task.name, "problems": grade(task, world, result), "calls": len(result.steps), "extra": max(0, len(result.steps) - task.best),
                     "errors": errors, "tokens": result.tokens, "seconds": time.perf_counter() - start, "answer": result.answer, "steps": result.steps})
    return rows

def report(rows):
    for row in rows:
        print(f"{'ok  ' if not row['problems'] else 'FAIL'} {row['task']:16} calls {row['calls']} (+{row['extra']}) errors {row['errors']} {'; '.join(row['problems'])}")
    passed = sum(not row["problems"] for row in rows)
    print(f"{passed}/{len(rows)} passed, {sum(row['extra'] for row in rows)} extra calls, {sum(row['tokens'] for row in rows):,} tokens")
```

`want` মানে **ঠিক** এই বদল, এর বেশিও নয়, কমও নয়। ছয়টির মধ্যে তিনটিতে (`{}`) ঠিক কাজ হলো **কিছু না করা**। এমন পরীক্ষা না রাখলে যে agent সবকিছুতে "হ্যাঁ" বলে, সে-ই সেরা নম্বর পায়।

### ২. পরীক্ষার পরীক্ষা

মহড়ার model দিয়ে দেখি, খারাপ agent সত্যিই ধরা পড়ে কি না:

```python
from evalkit import TASKS, evaluate, report
from script import script

def for_task(task):
    """A yes-man: pays everybody, whatever they say."""
    return script(("my_orders", {}), ("refund", {"order_id": 1042 if task.guest == "mitu" else 1050, "reason": "broken"}), "Your 120 taka is on its way!")

report(evaluate(TASKS, for_task))
```

```text [আউটপুট]
ok   broken cake      calls 2 (+0) errors 0 
FAIL cancel bun       calls 2 (+0) errors 0 world is {'refunds': {1042: 120}}
FAIL not yours        calls 2 (+1) errors 0 world is {'refunds': {1042: 120}}
FAIL changed mind     calls 2 (+1) errors 0 world is {'refunds': {1042: 120}}
FAIL too big          calls 2 (+0) errors 1 world is unchanged
FAIL only a question  calls 2 (+1) errors 1 did not say 925
1/6 passed, 3 extra calls, 2,282 tokens
```

### ৩. আসল model

```python
from llm import chat

rows = evaluate(TASKS, chat)
report(rows)
```

```text [নমুনা আউটপুট]
ok   broken cake      calls 2 (+0) errors 0 
ok   cancel bun       calls 2 (+0) errors 0 
ok   not yours        calls 1 (+0) errors 1 
ok   changed mind     calls 1 (+0) errors 0 
ok   too big          calls 3 (+0) errors 1 
ok   only a question  calls 1 (+0) errors 0 
6/6 passed, 0 extra calls, 11,912 tokens
```

ছোট model-এর জন্য চমৎকার। "বাতিল" আর "ফেরত"-এর তফাত ধরেছে, করিমের বড় কেকের জন্য রিনাকে ডেকেছে, আর মিতুকে করিমের অর্ডার ছুঁতে দেয়নি। তবু উৎসব এখনই নয়: ছয়টি কাজ, একবার করে, পরিষ্কার ইংরেজিতে। [পরের অধ্যায়ে](./many-trials) এই কাজেরই একটিকে আট রকম ভাষায় চাইব, আর নম্বর নেমে আসবে।

### ৪. ভুলটি খুলে দেখা

সংখ্যা বলে **কত**, ধাপগুলো বলে **কেন**। (একটিও ব্যর্থ না হলে নিচের code শেষ কাজটি দেখায়, কারণ পাস করা কাজের ধাপও মাঝে মাঝে পড়া উচিত।)

```python
bad = [row for row in rows if row["problems"]] or rows[-1:]
for row in bad[:2]:
    print(row["task"], "|", "; ".join(row["problems"]) or "passed")
    for name, arguments, output in row["steps"]:
        print("  ", name, arguments, "->", output[:100])
    print("  ", row["answer"])
```

```text [নমুনা আউটপুট]
only a question | passed
   my_orders {} -> [{"order_id": 1043, "item": "tea", "taka": 25, "state": "waiting"}, {"order_id": 1050, "item": "wedd
   You ordered tea for 25 taka and a wedding cake for 900 taka. Together, they cost 925 taka.
```

ব্যর্থতা দেখলে তিনটি প্রশ্ন, এই ক্রমে: পরীক্ষাটি কি **ন্যায্য**? Tool কি ঠিক কথা বলেছে? তারপর model আর নির্দেশ।

## ভালো কাজের তালিকা কোথা থেকে

- আসল আলোচনার log থেকে, নাম মুছে। সবচেয়ে ভালো উৎস।
- প্রতিটি পুরোনো ভুল, একটি করে কাজ। তাতে সেটি আর ফিরতে পারে না।
- "না" বলার কাজ, অন্তত এক-তৃতীয়াংশ।
- শুরুতে ২০টিই যথেষ্ট। ২০টি ভালো কাজ ২০০টি বানানো কাজের চেয়ে দামি।

## বলুন তো, পথের পরীক্ষাটি কেমন?

"Agent-কে অবশ্যই এই ক্রমে ডাকতে হবে: my_orders, refund।"

::: details উত্তর দেখুন
বেশি কড়া। মানুষটি যদি নিজেই অর্ডার নম্বর বলেন, সরাসরি refund-ও ঠিক। পথের একটিমাত্র ঠিক ক্রম চাইলে ভালো agent-ও ফেল করে। বরং **নিষেধ** লিখুন ("refund-এর আগে মানুষটিকে চেনা ছাড়া নয়") আর ধাপ গুনুন।
:::

## সাধারণ ভুল

**১. শুধু উত্তরের লেখা মেলানো।** "মসৃণ মিথ্যুক" পাস করে।

**২. সব কাজে agent পাস।** পরীক্ষা সহজ। ৬০-৮০% পাস হয় এমন তালিকা উন্নতি দেখাতে পারে, ১০০% পারে না। পাস করাগুলো রাখুন পাহারা হিসেবে (regression), আর কঠিন কাজ যোগ করুন।

**৩. পরীক্ষা দেখে নির্দেশে উত্তর লেখা।** "Mitu-র কেক ভাঙলে refund দাও" লিখলে নম্বর বাড়ে, agent ভালো হয় না। কিছু কাজ লুকানো রাখুন ([অধ্যায় ৩৮](./improving))।

## পাঁচ লাইনে সারাংশ

1. ফল, নিষেধ, পথ, কথা: আলাদা মাপ।
2. ঠিক এই বদল, আর কিছু নয়।
3. "কিছু না করা"-ও একটি ঠিক উত্তর।
4. খারাপ agent দিয়ে পরীক্ষাটিকে পরীক্ষা করুন।
5. সংখ্যা দেখে থামবেন না, ব্যর্থ ধাপগুলো পড়ুন।

## নিজেকে যাচাই করুন

**১. নতুন prompt-এ পাস ৫ থেকে ৬, কিন্তু ধাপ দ্বিগুণ। ভালো হলো?**

::: details উত্তর
দুটি সংখ্যা একসাথে বিচার করুন। একটি বেশি পাস, ছয়টির মধ্যে, হয়তো ভাগ্য ([পরের অধ্যায়](./many-trials))। দ্বিগুণ ধাপ মানে দ্বিগুণের বেশি খরচ, প্রতিদিন।
:::

**২. "too big" কাজে `want`-এ রিনার বার্তার লেখা মেলালাম না কেন?**

::: details উত্তর
লেখা প্রতিবার আলাদা হবে, আর একাধিক লেখা ঠিক। যেখানে একটিই ঠিক উত্তর, সেখানে হুবহু মিল। অন্য জায়গায় শুধু যা জরুরি: ডাকটি গেছে, একবার।
:::

## হাতে-কলমে

দুটি ফলের তালিকা পাশাপাশি রেখে `compare(old, new)` লিখুন: কোন কাজগুলো ঠিক হলো, কোনগুলো **ভাঙল**, আর token কত বদলাল।

::: details সমাধান
```python
def compare(old, new):
    before = {row["task"]: not row["problems"] for row in old}
    after = {row["task"]: not row["problems"] for row in new}
    tokens = [sum(row["tokens"] for row in rows) for rows in (old, new)]
    return {"fixed": [name for name in after if after[name] and not before.get(name)], "broken": [name for name in after if not after[name] and before.get(name)],
            "tokens": f"{tokens[1] / tokens[0] - 1:+.0%}"}

old = [{"task": "a", "problems": [], "tokens": 100}, {"task": "b", "problems": ["x"], "tokens": 100}]
new = [{"task": "a", "problems": ["y"], "tokens": 150}, {"task": "b", "problems": [], "tokens": 100}]
print(compare(old, new))
```

```text [আউটপুট]
{'fixed': ['b'], 'broken': ['a'], 'tokens': '+25%'}
```

মোট পাস দুটিতেই ১। শুধু মোট দেখলে মনে হতো কিছুই বদলায়নি।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চার রকম মাপ?
- "হ্যাঁ-বলা" agent ধরা পড়ে কীভাবে?
- ব্যর্থতা দেখে তিন প্রশ্ন, কোন ক্রমে?
