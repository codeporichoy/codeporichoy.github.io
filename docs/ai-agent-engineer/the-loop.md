# ৪. পুরো loop, আর নকল model

> **এই অধ্যায় শেষে পারবেন:** এই বইয়ের মূল যন্ত্র `agent.py` লিখতে, আর model ছাড়াই এক সেকেন্ডে তার প্রতিটি পথ পরীক্ষা করতে।
>
> **আগে জানা দরকার:** [Function থেকে tool](./toolkit)

## গল্প দিয়ে শুরু

করিম loop-এ একটি ছোট বদল করলেন। ঠিক আছে কি না দেখতে agent চালালেন: ৪০ সেকেন্ড, ঠিক। আবার চালালেন: এবার model অন্য পথে গেল, বদলটি ছোঁয়াই হলো না। তৃতীয়বার ভুল হলো, কিন্তু ভুলটি তাঁর code-এর, না model-এর?

তিনি বুঝলেন, দুটি আলাদা জিনিস একসাথে পরীক্ষা করছেন। Loop সাধারণ code, তার পরীক্ষা হওয়া চাই সাধারণ code-এর মতো: **দ্রুত, আর প্রতিবার একই**।

## সহজ করে ভাবুন: মহড়ার অভিনেতা

নাটকের আলো-শব্দ পরীক্ষা করতে আসল নায়ককে ডাকেন না। একজন সহকারী মঞ্চে দাঁড়িয়ে লেখা সংলাপ পড়ে যান: "এবার দরজা খুলুন", "এবার আলো নেভান"। তিনি প্রতিবার একই কথা বলেন, তাই গোলমাল হলে দোষ আলোর, অভিনেতার নয়।

আমাদের সহকারীর নাম `script`: model সেজে লেখা চাল একটির পর একটি দেয়।

## কোডে দেখি

### ১. `agent.py`

```python [agent.py]
from dataclasses import dataclass, field
from llm import chat

SYSTEM = "Use the tools for facts, never guess. When you have enough, answer in one or two short sentences."

@dataclass
class Run:
    messages: list
    steps: list = field(default_factory=list)       # (tool name, arguments, result)
    answer: str | None = None
    stopped: str = "running"
    tokens: int = 0

    def show(self, width=100):
        for name, arguments, result in self.steps:
            print(f"  {name} {arguments} -> {result if len(result) <= width else result[:width] + '...'}")
        print(f"  [{self.stopped}] {self.answer}")

def run(task, tools, model=chat, system=SYSTEM, max_steps=8, max_tokens=60_000, max_same=2, guard=None, prepare=None):
    """guard(name, arguments) may return a refusal text. prepare(messages) may shorten what the model sees."""
    messages = task if isinstance(task, list) else [{"role": "system", "content": system}, {"role": "user", "content": task}]
    state, box = Run(messages), {one.name: one for one in tools}
    for _ in range(max_steps):
        if state.tokens >= max_tokens:
            state.stopped = "token budget"
            return state
        reply = model(prepare(messages) if prepare else messages, tools=[one.card() for one in tools])
        state.tokens += reply.usage.total_tokens
        message = reply.choices[0].message
        calls = [{"id": c.id, "type": "function", "function": {"name": c.function.name, "arguments": c.function.arguments}} for c in message.tool_calls or []]
        messages.append({"role": "assistant", "content": message.content or ""} | ({"tool_calls": calls} if calls else {}))
        if not calls:
            state.answer, state.stopped = message.content, "done"
            return state
        for call in calls:
            name, arguments = call["function"]["name"], call["function"]["arguments"]
            if [step[:2] for step in state.steps].count((name, arguments)) >= max_same:
                state.stopped = "same call again"
                return state
            result = guard(name, arguments) if guard else None
            if result is None:
                result = box[name](arguments) if name in box else f'{{"error": "no tool {name}, use one of {sorted(box)}"}}'
            state.steps.append((name, arguments, result))
            messages.append({"role": "tool", "tool_call_id": call["id"], "content": result})
    state.stopped = "step limit"
    return state
```

৪০ লাইন। দুটি দরজা (`guard`, `prepare`) এখন ফাঁকা রাখলাম: প্রথমটি দিয়ে [অনুমতি](./permissions) আর [মানুষের হ্যাঁ](./approval) ঢুকবে, দ্বিতীয়টি দিয়ে [context ছাঁটা](./compaction)। পুরো বই এই একই ফাইল ব্যবহার করবে, আর বদলাতে হবে না।

### ২. `script.py`: মহড়ার model

```python [script.py]
import json
from types import SimpleNamespace as Box

def script(*moves):
    """A pretend model. A move is a final text, a (tool, arguments) pair, a list of pairs, or a function of the messages."""
    left = iter(moves)
    def model(messages, tools=None, **options):
        move = next(left)
        if callable(move):
            move = move(messages)
        pairs = [move] if isinstance(move, tuple) else [] if isinstance(move, str) else move
        calls = [Box(id=f"call_{len(messages)}_{n}", function=Box(name=name, arguments=json.dumps(arguments)))
                 for n, (name, arguments) in enumerate(pairs)]
        text = move if isinstance(move, str) else ""
        seen = sum(len(str(message["content"])) for message in messages) // 4
        return Box(choices=[Box(message=Box(content=text, tool_calls=calls or None))],
                   usage=Box(prompt_tokens=seen, completion_tokens=20, total_tokens=seen + 20))
    return model
```

### ৩. মহড়া

```python
from agent import run
from script import script
from toolkit import tool

@tool
def find_order(customer: str) -> dict:
    """Find the order number of a customer."""
    return {"order_id": {"mitu": 1042, "karim": 1043}.get(customer.lower())}

@tool
def order_status(order_id: int) -> dict:
    """Tell where an order is now."""
    return {"state": {1042: "on the way", 1043: "delivered"}.get(order_id, "unknown")}

SHOP = [find_order, order_status]

run("Where is my tea? I am Mitu.", SHOP, model=script(
    ("find_order", {"customer": "Mitu"}), ("order_status", {"order_id": 1042}), "It is on the way.")).show()
print("two at once, and a wrong name:")
run("Compare 1042 and 1043.", SHOP, model=script(
    [("order_status", {"order_id": 1042}), ("order_status", {"order_id": 1043})], ("fly", {}), "One is on the way, one is delivered.")).show()
```

```text [আউটপুট]
  find_order {"customer": "Mitu"} -> {"order_id": 1042}
  order_status {"order_id": 1042} -> {"state": "on the way"}
  [done] It is on the way.
two at once, and a wrong name:
  order_status {"order_id": 1042} -> {"state": "on the way"}
  order_status {"order_id": 1043} -> {"state": "delivered"}
  fly {} -> {"error": "no tool fly, use one of ['find_order', 'order_status']"}
  [done] One is on the way, one is delivered.
```

এক মুহূর্তে, টাকা ছাড়া, আর কাল চালালেও ঠিক এটিই আসবে। এগুলোই `pytest`-এ বসবে।

### ৪. আসল অভিনেতা

```python
result = run("I am Mitu and Karim is my friend. Whose order is still not here?", SHOP)
result.show()
print("messages:", len(result.messages), " tokens:", result.tokens)
```

```text [নমুনা আউটপুট]
  find_order {"customer":"Mitu"} -> {"order_id": 1042}
  find_order {"customer":"Karim"} -> {"order_id": 1043}
  order_status {"order_id":1042} -> {"state": "on the way"}
  order_status {"order_id":1043} -> {"state": "delivered"}
  [done] Mitu's order is still on the way.
messages: 9  tokens: 1639
```

একই `run`, শুধু `model` বদলেছে।

### ৫. কোনটি কী দিয়ে পরীক্ষা

| প্রশ্ন | কী দিয়ে |
| --- | --- |
| সীমায় থামে? ভুল tool-এ ভাঙে না? অনুমতি মানে? | `script`, প্রতি commit-এ |
| Model ঠিক tool বাছে? ঠিক উত্তর দেয়? | আসল model, eval ([Part 6](./fake-world)) |

## বলুন তো, এটি কার দোষ?

Agent ভুল অর্ডারের খবর দিল। `script` দিয়ে একই চাল চালালে সব ঠিক।

::: details উত্তর দেখুন
Loop নির্দোষ। হয় model ভুল argument লিখেছে, নয়তো tool-এর বর্ণনা তাকে ভুল বুঝিয়েছে। `steps` খুলে দেখুন সে ঠিক কী লিখেছিল।
:::

## সাধারণ ভুল

**১. আসল model দিয়ে loop-এর unit test।** ধীর, দামি, আর এলোমেলো লাল হয়। কিছুদিন পর সবাই লাল দেখেও এড়িয়ে যান।

**২. শুধু উত্তর ফেরত দেওয়া।** `Run`-এ ধাপ, token, থামার কারণ, সব আছে। এগুলো ছাড়া debug করা অন্ধকারে হাতড়ানো।

**৩. Loop-এর ভেতর ব্যবসার নিয়ম ঢোকানো।** "Refund হলে অনুমতি চাও" loop-এ নয়, `guard`-এ। তাহলে loop একবারই লিখবেন।

## পাঁচ লাইনে সারাংশ

1. `run` ফেরায় পুরো ঘটনা, শুধু উত্তর নয়।
2. Loop সাধারণ code, তার পরীক্ষাও নকল model দিয়ে।
3. `script` প্রতিবার একই চাল দেয়।
4. `guard` আর `prepare`: পরে জিনিস ঢোকানোর দুই দরজা।
5. Loop-এর test আর model-এর eval আলাদা কাজ।

## নিজেকে যাচাই করুন

**১. `script`-এর চাল শেষ হয়ে গেলে কী হয়?**

::: details উত্তর
`next(left)` থেকে `StopIteration` ওঠে, test ভাঙে। ভালো: মানে loop আপনার ভাবনার চেয়ে বেশিবার ঘুরেছে।
:::

**২. একটি চাল function হতে পারে কেন?**

::: details উত্তর
আগের ফল দেখে চাল ঠিক করতে। যেমন `lambda messages: messages[-1]["content"]`: শেষ tool-ফলটিই উত্তর হিসেবে ফেরাও। এতে পরীক্ষা করা যায় ফলটি সত্যিই model-এর কাছে পৌঁছেছে।
:::

## হাতে-কলমে

`script` দিয়ে একটি test লিখুন: tool-এর ফল যে সত্যিই পরের পালায় model দেখে, আর `messages`-এর ভূমিকা (role) ক্রম যে ঠিক আছে।

::: details সমাধান
```python
result = run("Where is 1042?", SHOP, model=script(("order_status", {"order_id": 1042}), lambda messages: "I saw " + messages[-1]["content"]))
assert result.answer == 'I saw {"state": "on the way"}'
print([message["role"] for message in result.messages])
```

```text [আউটপুট]
['system', 'user', 'assistant', 'tool', 'assistant']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `Run`-এ কী কী থাকে?
- মহড়ার অভিনেতা কেন?
- `guard` আর `prepare` কোথায় বসে?
