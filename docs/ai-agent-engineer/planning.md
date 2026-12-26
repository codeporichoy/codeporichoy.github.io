# ৭. আগে পরিকল্পনা, পরে কাজ

> **এই অধ্যায় শেষে পারবেন:** লম্বা কাজে agent-কে দিয়ে তালিকা লেখাতে, সেটি code-এ ধরে রাখতে, আর জগৎ বদলালে তালিকাও বদলাতে।
>
> **আগে জানা দরকার:** [পুরো loop](./the-loop), [ভুলকে তথ্য বানানো](./errors)

## গল্প দিয়ে শুরু

স্কুলের মেলা। রিনা agent-কে দিলেন ছয়টি কাজ: মজুত দেখা, দাম মেলানো, দুধ order, গাড়ি ঠিক করা, স্কুলে email, হিসাব রাখা। Agent মজুত দেখল, দাম দেখতে গিয়ে একটি অদ্ভুত দাম পেল, সেটি নিয়ে পাঁচ ধাপ কাটাল, আর শেষে সুন্দর করে জানাল দামের ব্যাখ্যা। গাড়ি আর email? **ভুলেই গেছে।**

মানুষও ভোলে। তাই মানুষ তালিকা লেখে।

## সহজ করে ভাবুন: ফ্রিজের গায়ের তালিকা

ভোলা কাকা বাজারের তালিকা **হাতে রাখেন**, মাথায় না। প্রতিটি জিনিস কেনার পর টিক দেন, আর দেখেন কী বাকি। দুধ না পেলে তালিকায় লেখেন, "দুধ নেই, গুঁড়ো দুধ?"

তিনটি জিনিস: তালিকা **বাইরে লেখা**, প্রতি ধাপে **চোখের সামনে**, আর দরকারে **বদলায়**।

## কোডে দেখি

### ১. তালিকা নিজেই একটি tool

```python
from typing import Annotated, Literal
from pydantic import BaseModel, Field
from toolkit import tool

class Item(BaseModel):
    text: str
    state: Literal["todo", "doing", "done", "dropped"] = "todo"
    note: str = ""

class Plan:
    def __init__(self):
        self.items = []

        @tool
        def write_plan(items: Annotated[list[Item], Field(min_length=1, max_length=12)]) -> str:
            """Write or update the whole plan. Send every item each time. Use it first on any job with 3 or more parts, and after each finished part."""
            if sum(item.state == "doing" for item in items) > 1:
                return '{"error": "Only one item can be doing at a time."}'
            lost = {item.text for item in self.items} - {item.text for item in items}
            if lost:
                return f'{{"error": "You lost these items: {sorted(lost)}. Keep them, or mark them dropped with a note."}}'
            self.items = items
            return self.text()
        self.tool = write_plan

    def text(self):
        marks = {"todo": "[ ]", "doing": "[>]", "done": "[x]", "dropped": "[-]"}
        return "\n".join(f"{marks[item.state]} {item.text}{' (' + item.note + ')' if item.note else ''}" for item in self.items)

    def left(self):
        return [item.text for item in self.items if item.state in ("todo", "doing")]
```

এটি কোনো কাজ করে না, শুধু মনে রাখে। তবু লম্বা কাজে এমন tool প্রায় সব বড় coding agent-এ আছে।

দুটি পাহারা লক্ষ করুন: একসাথে একটিই "doing", আর কোনো কাজ চুপচাপ **হারাতে পারবে না**, বাদ দিলে কারণ লিখতে হবে।

```python
import json

plan = Plan()
def send(*items):
    print(plan.tool(json.dumps({"items": [{"text": text, "state": state, "note": note} for text, state, note in items]})), "\n")

send(("check stock", "doing", ""), ("order milk", "todo", ""), ("email school", "todo", ""))
send(("check stock", "done", ""), ("order milk", "doing", ""))
send(("check stock", "done", ""), ("order milk", "dropped", "enough milk"), ("email school", "doing", ""))
print("left:", plan.left())
```

```text [আউটপুট]
[>] check stock
[ ] order milk
[ ] email school 

{"error": "You lost these items: ['email school']. Keep them, or mark them dropped with a note."} 

[x] check stock
[-] order milk (enough milk)
[>] email school 

left: ['email school']
```

### ২. শেষ হওয়ার আগে তালিকা দেখা

Model থামতে চাইলেই থামবে না। তালিকায় কিছু বাকি থাকলে loop তাকে ফেরত পাঠাবে:

```python
from agent import run

def run_with_plan(task, tools, plan, rounds=3, **options):
    result = run(task, [plan.tool, *tools], **options)
    for _ in range(rounds):
        if result.stopped != "done" or not plan.left():
            break
        result.messages.append({"role": "user", "content": f"Not finished. Still open: {plan.left()}. Go on, or mark them dropped with a reason."})
        more = run(result.messages, [plan.tool, *tools], **options)
        more.steps, more.tokens = result.steps + more.steps, result.tokens + more.tokens
        result = more
    return result
```

```python
STOCK = {"milk": 2, "tea": 40}
SENT = []

@tool
def check_stock(item: str) -> dict:
    """How many packs of an item we have."""
    return {"item": item, "packs": STOCK.get(item.lower(), 0)}

@tool
def order_item(item: str, packs: Annotated[int, Field(ge=1)]) -> str:
    """Order more packs from the supplier."""
    SENT.append(f"order {packs} {item}")
    return "ordered"

@tool
def send_email(to: str, text: str) -> str:
    """Send an email."""
    SENT.append(f"email {to}")
    return "sent"

JOB = """The school fair is on Saturday. Do all of this:
1. Check the stock of milk and of tea. We need 10 packs of each.
2. Order what is missing.
3. Email school@example.com that we will come."""

plan = Plan()
result = run_with_plan(JOB, [check_stock, order_item, send_email], plan, max_steps=14,
                       system="Write a plan first with write_plan. Do one part at a time. Update the plan after each part.")
for name, arguments, _ in result.steps:
    print(name, arguments[:110])
print(plan.text())
print("really done:", SENT)
```

```text [নমুনা আউটপুট]
write_plan {"items":["Check stock of milk","Check stock of tea","Order missing items (need 10 packs each)","Email school@
write_plan {"items":[{"state":"todo","text":"Check stock of milk"},{"state":"todo","text":"Check stock of tea"},{"state":
check_stock {"item":"milk"}
write_plan {"items":[{"state":"done","text":"Check stock of milk"},{"state":"todo","text":"Check stock of tea"},{"state":
check_stock {"item":"tea"}
write_plan {"items":[{"state":"done","text":"Check stock of milk"},{"state":"done","text":"Check stock of tea"},{"state":
order_item {"item":"milk","packs":8}
write_plan {"items":[{"state":"done","text":"Check stock of milk"},{"state":"done","text":"Check stock of tea"},{"state":
send_email {"to":"school@example.com","text":"We will be attending the school fair on Saturday."}
write_plan {"items":[{"state":"done","text":"Check stock of milk"},{"state":"done","text":"Check stock of tea"},{"state":
[x] Check stock of milk
[x] Check stock of tea
[x] Order missing items (need 10 packs each)
[x] Email school@example.com to confirm attendance
really done: ['order 8 milk', 'email school@example.com']
```

শেষ লাইনটি সবচেয়ে জরুরি: **তালিকার টিক নয়, আসলে কী হয়েছে** সেটি। টিক দেয় model, প্রমাণ দেয় জগৎ। এ নিয়ে [পরের অধ্যায়](./self-check)।

### ৩. আগে পুরো plan, না চলতে চলতে?

| ধরন | কখন |
| --- | --- |
| **চলতে চলতে** (ReAct): প্রতি ধাপে পরেরটি ভাবা | ছোট কাজ, পথ অজানা |
| **আগে plan, পরে কাজ** | লম্বা কাজ, মানুষ আগে plan দেখে হ্যাঁ বলতে চান |
| **Plan, আর বদলানো** | বেশিরভাগ আসল কাজ |

প্রথম সফল agent-গুলোর একটি বড় সুবিধা এখানেই: মানুষ দশ মিনিটের কাজ শুরুর **আগে** এক মিনিটে plan পড়ে ভুলটি ধরতে পারেন। ভুল plan-এর সংশোধন সস্তা, ভুল কাজের নয়।

## বলুন তো, plan-টিতে কী সমস্যা?

```text
[ ] সবকিছু ঠিক করা
[ ] ভালোভাবে যাচাই
[ ] শেষ করা
```

::: details উত্তর দেখুন
কোনোটিতেই "শেষ হলো" বোঝার উপায় নেই। ভালো কাজের লাইনে একটি জিনিস আর একটি প্রমাণ থাকে: "`test_orders.py` সবুজ", "স্কুলের email পাঠানো, ID আছে"।
:::

## সাধারণ ভুল

**১. দুই ধাপের কাজেও plan।** সেখানে plan লেখাই সবচেয়ে বড় খরচ। বর্ণনায় তাই "3 or more parts" লেখা।

**২. একবার লিখে আর না দেখা।** লম্বা আলোচনায় প্রথম plan চাপা পড়ে। প্রতি বদলে পুরো তালিকা ফেরত আসে, তাই সেটি সবসময় **শেষের দিকে** থাকে, যেখানে model সবচেয়ে ভালো দেখে।

**৩. Plan-কে শপথ ভাবা।** দুধ যথেষ্ট থাকলে দুধ কেনার ধাপটি বাদ দেওয়াই বুদ্ধি। শুধু কারণটি লেখা থাকুক।

## পাঁচ লাইনে সারাংশ

1. লম্বা কাজে agent কাজ ভোলে, তালিকা ভোলে না।
2. তালিকা একটি tool, code-এ রাখা।
3. একসাথে একটি "doing", হারানো চলবে না।
4. বাকি থাকলে loop ফেরত পাঠায়।
5. টিক প্রমাণ নয়।

## নিজেকে যাচাই করুন

**১. প্রতিবার পুরো তালিকা পাঠাতে বলেছি, শুধু বদলটুকু নয়। কেন?**

::: details উত্তর
দুটি লাভ: নম্বর গুলিয়ে "৩ নম্বরটি শেষ" ভুল জায়গায় বসে না, আর model নিজে পুরো তালিকা আবার লেখে বলে বাকি কাজগুলো তার সামনে তাজা হয়। খরচ: কিছু বাড়তি token।
:::

**২. ছোট model plan ঠিকমতো রাখতে পারছে না। উপায়?**

::: details উত্তর
Plan-টি code-এ লিখুন, model শুধু প্রতিটি ধাপ করুক। মানে agent থেকে এক পা workflow-এর দিকে ফেরা। বড় model দিয়ে plan, ছোট model দিয়ে ধাপ, এটিও চলে।
:::

## হাতে-কলমে

মহড়ার model দিয়ে দেখান: agent একটি কাজ বাকি রেখে "সব শেষ" বললে `run_with_plan` তাকে ফেরত পাঠায়।

::: details সমাধান
```python
from script import script

def items(*states):
    return ("write_plan", {"items": [{"text": text, "state": state} for text, state in zip(("check stock", "email school"), states)]})

plan, SENT[:] = Plan(), []
result = run_with_plan("fair", [check_stock, send_email], plan, model=script(
    items("doing", "todo"), ("check_stock", {"item": "tea"}), items("done", "todo"), "All done!",
    ("send_email", {"to": "school@example.com", "text": "We will come."}), items("done", "done"), "Now it is really done."))
print([message["content"] for message in result.messages if message["role"] == "user"][-1])
print(result.answer, SENT)
```

```text [আউটপুট]
Not finished. Still open: ['email school']. Go on, or mark them dropped with a reason.
Now it is really done. ['email school@example.com']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তালিকার তিনটি গুণ?
- দুটি পাহারা কী কী?
- কখন plan লাগে না?
