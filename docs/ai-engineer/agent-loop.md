# ৩৩. Agent loop

> **এই অধ্যায় শেষে পারবেন:** ৩০ লাইনে নিজের agent বানাতে, যে নিজে ঠিক করে পরের ধাপ কী, আর সীমার মধ্যে থামে।
>
> **আগে জানা দরকার:** [Tool calling](./tool-calling)

## গল্প দিয়ে শুরু

"অর্ডার ১০৪২-এর দাম আর ভাড়া মিলিয়ে কত?" প্রথমে অর্ডারের দাম জানতে হবে, **তারপর** সেই দাম দিয়ে ভাড়া, তারপর যোগ। আগের অধ্যায়ের এক পালায় এটি হয় না, কারণ দ্বিতীয় slip লিখতে প্রথমটির উত্তর লাগে।

সমাধান অবাক করা রকম ছোট: যতক্ষণ slip আসছে, **ঘুরতে থাকো**।

## সহজ করে ভাবুন: ভোলা কাকার বাজার

ভোলা কাকাকে বললেন, "আজকের কেকের জিনিস আনুন।" তিনি দোকানে যান, দেখেন ডিম নেই, অন্য দোকানে যান, ময়দা কেনেন, আবার তালিকা দেখেন। প্রতিবার: **দেখা → ভাবা → করা**।

কিন্তু আপনি তাঁকে সীমাহীন টাকা আর সারাদিন দেন না। বলেন: "৫০০ টাকা, দুপুরের আগে, আর কিছু না পেলে ফোন কোরো।"

```mermaid
flowchart TB
  A[কাজ] --> B[Model ভাবে]
  B -->|slip আছে| C[Tool চলে] --> D[ফল জুড়ে দাও] --> B
  B -->|slip নেই| E[উত্তর]
  B -->|সীমা শেষ| F[থামো, মানুষকে জানাও]
```

## কোডে দেখি

### ১. পুরো agent

`agent.py` নামে রাখুন:

```python [agent.py]
from llm import chat
from tools import describe, run_tool

def run_agent(task, tools, system="Use the tools for facts. When you have enough, answer in one or two short sentences.", most_steps=6, ask_model=chat):
    messages = [{"role": "system", "content": system}, {"role": "user", "content": task}]
    trace = []
    for _ in range(most_steps):
        message = ask_model(messages, tools=describe(tools)).choices[0].message
        if not message.tool_calls:
            return {"answer": message.content, "trace": trace, "stopped": "done"}
        messages.append({"role": "assistant", "content": message.content or "", "tool_calls": [c.model_dump() for c in message.tool_calls]})
        for call in message.tool_calls:
            slip = (call.function.name, call.function.arguments)
            if [s for s, _ in trace].count(slip) >= 2:
                return {"answer": None, "trace": trace, "stopped": "same call again and again"}
            result = run_tool(*slip, tools)
            trace.append((slip, result))
            messages.append({"role": "tool", "tool_call_id": call.id, "content": result})
    return {"answer": None, "trace": trace, "stopped": "too many steps"}
```

এটিই agent। বাকি সব (framework, planner, sub-agent) এই loop-এর চারপাশের সাজ।

### ২. কয়েক ধাপের কাজ

```python
from pydantic import BaseModel, Field
from agent import run_agent
from tools import TOOLS

class Add(BaseModel):
    """Add numbers exactly. Use it for every sum."""
    numbers: list[float] = Field(min_length=1)

MORE = TOOLS | {"add": (Add, lambda numbers: {"sum": sum(numbers)})}

def show(result):
    for (name, arguments), output in result["trace"]:
        print(f"  {name}({arguments}) -> {output}")
    print(f"  [{result['stopped']}] {result['answer']}")

show(run_agent("Order 1042 goes to Dhaka. What is its price plus the delivery fee?", MORE))
```

```text [নমুনা আউটপুট]
  order_status({"order_id":1042}) -> {"item": "chocolate cake", "taka": 120, "state": "on the way", "minutes": 20, "owner": "mitu"}
  delivery_fee({"total_taka":120,"area":"dhaka"}) -> {"fee_taka": 60}
  [done] The price of the order is 120 taka and the delivery fee is 60 taka, making the total 180 taka.
```

কেউ লিখে দেয়নি "আগে order, তারপর fee"। Model প্রতি পালায় ফল দেখে পরেরটি ঠিক করেছে। আর `add`? আমরা বলেছিলাম "every sum"-এ ব্যবহার করতে, সে পাত্তা না দিয়ে নিজেই যোগ করেছে। এবার ঠিক হয়েছে, ১২০ + ৬০ সহজ। বড় বিলে এই ভরসা করবেন না: যেখানে হিসাব **বাধ্যতামূলক**, সেখানে tool-টিই মোট ফেরত দিক।

### ৩. যখন ভুল হয়

Agent-এর গুণ বোঝা যায় ঝামেলায়। একটি tool প্রথমবার ফেল করে, আরেকবার কিছুই পাওয়া যায় না:

```python
from tools import OrderStatus, order_status

tries = []

def shaky(order_id):
    tries.append(order_id)
    if len(tries) == 1:
        return {"error": "Database is busy. Try once more."}
    return order_status(order_id)

print("busy at first:")
show(run_agent("Where is order 1042?", {"order_status": (OrderStatus, shaky)}))
print("nothing there:")
show(run_agent("Where is order 7777?", {"order_status": (OrderStatus, order_status)}))
```

```text [নমুনা আউটপুট]
busy at first:
  order_status({"order_id":1042}) -> {"error": "Database is busy. Try once more."}
  order_status({"order_id":1042}) -> {"item": "chocolate cake", "taka": 120, "state": "on the way", "minutes": 20, "owner": "mitu"}
  [done] Order 1042 is a chocolate cake for Mitu that is currently on the way and should arrive in 20 minutes.
nothing there:
  order_status({"order_id":7777}) -> {"error": "No order 7777. Ask the customer to check the number."}
  [done] There is no order with the number 7777; please ask the customer to verify their order number.
```

### ৪. সীমা সত্যিই কাজ করে তো?

ভালো model সীমায় পৌঁছায় না, তাই পরীক্ষা করতে একটি **জেদি নকল model** বানাই:

```python
from types import SimpleNamespace as Box

def fake(slips):
    """A model that writes the given slips, one per turn."""
    turns = iter(slips)
    def ask_model(messages, tools):
        name, arguments = next(turns)
        call = Box(id="c1", function=Box(name=name, arguments=arguments), model_dump=lambda: {"id": "c1"})
        return Box(choices=[Box(message=Box(content="", tool_calls=[call]))])
    return ask_model

stubborn = fake([("order_status", '{"order_id": 1}')] * 50)
wanderer = fake(("order_status", f'{{"order_id": {n}}}') for n in range(50))
for name, model in (("stubborn", stubborn), ("wanderer", wanderer)):
    result = run_agent("x", TOOLS, ask_model=model)
    print(name, "->", result["stopped"], "after", len(result["trace"]), "calls")
```

```text [আউটপুট]
stubborn -> same call again and again after 2 calls
wanderer -> too many steps after 6 calls
```

`ask_model` বাইরে থেকে দেওয়ার সুবিধাটি দেখলেন? Model ছাড়াই, এক মুহূর্তে, প্রতিটি বিপদের পথ পরীক্ষা করা গেল।

### ৫. কোন কোন সীমা

| সীমা | কেন |
| --- | --- |
| ধাপ | অনন্ত ঘোরা |
| একই ডাক | একই দেয়ালে মাথা ঠোকা |
| সময় | গ্রাহক অপেক্ষায় |
| টাকা (token) | প্রতি ধাপে পুরো আলোচনা **আবার** পাঠানো হয় |
| ক্ষমতা | কোন tool, কত টাকা পর্যন্ত |

চতুর্থটি অনেকে খেয়াল করেন না:

```python
def total_tokens(steps, start=1_500, each=600):
    return sum(start + each * step for step in range(steps))

for steps in (3, 10, 30):
    print(f"{steps:2} steps: {total_tokens(steps):7,} input tokens")
```

```text [আউটপুট]
 3 steps:   6,300 input tokens
10 steps:  42,000 input tokens
30 steps: 306,000 input tokens
```

১০ গুণ ধাপে প্রায় ৫০ গুণ token। [Prompt caching](./cost-latency) এখানে সবচেয়ে বেশি বাঁচায়।

## বলুন তো, agent লাগবে?

(ক) চিঠি অনুবাদ করে email করা। (খ) "Site কেন ধীর, খুঁজে বের করো।" (গ) প্রতি রাতে বিক্রির report।

::: details উত্তর দেখুন
(ক) আর (গ): না, ধাপগুলো জানা, সাধারণ code-এ সাজান। (খ) হ্যাঁ, পরের ধাপ আগের ফলের ওপর নির্ভর করে, আগে থেকে লেখা যায় না। বিস্তারিত [অধ্যায় ৩৬](./workflows)-এ।
:::

## সাধারণ ভুল

**১. Trace না রাখা।** ভুল উত্তর এলো, মাঝে কী হয়েছে কেউ জানে না। প্রতিটি slip আর ফল রাখুন।

**২. সীমায় পৌঁছে চুপ।** যা জানা গেছে আর কেন থামল, দুটোই মানুষকে দিন।

**৩. প্রতিটি ধাপ ৯৫% ঠিক, তাই নিশ্চিন্ত।** দশ ধাপে ০.৯৫^১০, মোটে ৬০%। ধাপ কমান, আর মাঝে যাচাই রাখুন।

## পাঁচ লাইনে সারাংশ

1. Agent মানে tool-সহ একটি loop।
2. দেখা, ভাবা, করা, যতক্ষণ slip আছে।
3. ধাপ, একই ডাক, সময়, টাকা, ক্ষমতা: পাঁচ সীমা।
4. নকল model দিয়ে বিপদের পথ পরীক্ষা।
5. ধাপ জানা থাকলে agent নয়, code।

## নিজেকে যাচাই করুন

**১. Agent "হয়ে গেছে" বলল, আসলে হয়নি। কী করবেন?**

::: details উত্তর
কথা নয়, **ফল** যাচাই করুন: database-এ সারিটি আছে তো? Test পাস করে তো? না হলে সেই তথ্য দিয়ে আবার loop-এ পাঠান। এই ভাবনার পুরোটা [Harness Engineer](/harness-engineer/)-এর কাজ।
:::

**২. ৩০ ধাপের কাজে context ভরে যাচ্ছে।**

::: details উত্তর
পুরোনো tool-ফল ছেঁটে দিন, মাঝে সারাংশ করুন, আর জরুরি জিনিস ফাইল বা database-এ লিখে রাখতে দিন ([memory](./memory))।
:::

## হাতে-কলমে

সময়ের সীমা যোগ করুন: `deadline` পেরোলে নতুন ধাপ শুরু হবে না। ঘড়ি বাইরে থেকে দিন, যাতে পরীক্ষায় অপেক্ষা করতে না হয়।

::: details সমাধান
```python
def loop(step, deadline, clock):
    count = 0
    while clock() < deadline:
        count += 1
        if step(count):
            return "done", count
    return "out of time", count

def fake_clock(seconds_per_look):
    now = [0.0]
    def clock():
        now[0] += seconds_per_look
        return now[0]
    return clock

print(loop(lambda n: n == 3, deadline=60, clock=fake_clock(5)))
print(loop(lambda n: False, deadline=60, clock=fake_clock(15)))
```

```text [আউটপুট]
('done', 3)
('out of time', 3)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Agent loop মুখে বলুন, চার লাইনে।
- পাঁচটি সীমা?
- ১০ ধাপ, প্রতিটি ৯৫%, মোট কত?
