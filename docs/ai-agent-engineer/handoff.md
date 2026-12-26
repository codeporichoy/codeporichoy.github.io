# ৩১. Router ও handoff

> **এই অধ্যায় শেষে পারবেন:** গ্রাহককে ঠিক বিশেষজ্ঞ agent-এর কাছে পাঠাতে, মাঝপথে হাতবদল করতে, আর এমনভাবে যে গ্রাহককে একই কথা দুবার বলতে হয় না।
>
> **আগে জানা দরকার:** [একটি, না কয়েকটি?](./one-or-many), [পাঁচটি গড়ন](./patterns)

## গল্প দিয়ে শুরু

মামা phone company-তে ফোন করলেন। "বিলের জন্য ১ চাপুন।" চাপলেন, পুরো সমস্যা বললেন। "এটি কারিগরি বিভাগ দেখবে।" আবার প্রথম থেকে বললেন। "আপনাকে বিল বিভাগে দিচ্ছি।"

হাতবদলে তিনটি ভুল একসাথে: ভুল জায়গায় পাঠানো, **কথা হারানো**, আর **বৃত্তে ঘোরানো**।

## সহজ করে ভাবুন: ভালো reception

ভালো হাসপাতালে reception দুটি প্রশ্ন করে ঠিক ডাক্তারের কাছে পাঠায়, হাতে দেয় একটি কাগজ: "বুকে ব্যথা, দুই দিন, ডায়াবেটিস আছে।" ডাক্তার যদি দেখেন অন্য বিভাগের রোগী, তিনি কাগজে এক লাইন **যোগ করে** পাঠান। আর তৃতীয় বিভাগ থেকে কেউ ফেরত এলে একজন মানুষ এসে দেখেন কী হচ্ছে।

## Subagent আর handoff

| | [Subagent](./subagents) | Handoff |
| --- | --- | --- |
| গ্রাহকের সঙ্গে কথা বলে | মূল agent | নতুন agent |
| আগেরজন | অপেক্ষা করে | সরে যায় |
| মানায় | খোঁজা, হিসাব | আলাদা বিভাগ, আলাদা নিয়ম |

## কোডে দেখি

### ১. তিন বিশেষজ্ঞ, হাতবদলের tool

Handoff-ও একটি tool। ডাকলে কাজ হয় না, বদলে যায় **কে কথা বলছে**:

```python [team.py]
from dataclasses import dataclass, field
from agent import run
from toolkit import tool

@dataclass
class Agent:
    name: str
    about: str                 # what the others read when they choose
    rules: str                 # what the agent itself reads
    tools: list = field(default_factory=list)

class Team:
    def __init__(self, agents, most_moves=3):
        self.agents, self.most_moves = {agent.name: agent for agent in agents}, most_moves

    def handle(self, message, start, model, notes=()):
        """model(name) gives the model of an agent. Returns who answered, the answer and the path."""
        name, notes, path = start, list(notes), [start]
        while True:
            me, moved = self.agents[name], {}
            others = {other.name: other.about for other in self.agents.values() if other.name != name}

            @tool
            def hand_over(to: str, facts: str) -> str:
                """Give this guest to another desk. facts: everything you learned, so that the guest never repeats it."""
                if to not in others:
                    return f'{{"error": "no desk {to}, there are {sorted(others)}"}}'
                moved.update(to=to, facts=facts)
                return "handed over, say nothing more"

            system = f"You are the {name} desk. {me.rules}\nOther desks: " + "; ".join(f"{other}: {about}" for other, about in others.items())
            system += "".join(f"\nNote from the {who} desk: {facts}" for who, facts in notes)
            result = run(message, [*me.tools, hand_over], system=system, model=model(name), max_steps=6)
            if not moved:
                return {"by": name, "answer": result.answer, "path": path}
            notes.append((name, moved["facts"]))
            if len(path) > self.most_moves or path.count(moved["to"]) >= 2:
                return {"by": "person", "answer": "A person will call you.", "path": path + ["person"], "notes": notes}
            name = moved["to"]
            path.append(name)
```

### ২. আসল model দিয়ে

```python
from llm import chat
from team import Agent, Team
from toolkit import tool

@tool
def order_state(order_id: int) -> dict:
    """Look up an order."""
    return {1042: {"item": "cake", "taka": 120, "state": "delivered", "guest": "Mitu"}}.get(order_id, {"error": "no such order"})

@tool
def give_coupon(order_id: int, taka: int) -> str:
    """Give a coupon for a broken or late order, at most 60 taka."""
    return "coupon TEA60 created" if taka <= 60 else '{"error": "60 taka is the limit"}'

team = Team([
    Agent("front", "greets guests", "Do not solve anything yourself. Hand every guest over to the right desk at once, with all facts and numbers."),
    Agent("orders", "where an order is, what was in it", "Look up orders and answer in one sentence. For complaints use the care desk.", [order_state]),
    Agent("care", "broken, late or wrong items, coupons", "Say sorry, give one coupon with the tool, and tell the guest the code. One or two sentences.", [give_coupon])])

for message in ("Where is order 1042?", "Order 1042, my cake, arrived broken this morning. I am sad."):
    print(message)
    print("  ", team.handle(message, "front", model=lambda name: chat))
```

```text [নমুনা আউটপুট]
Where is order 1042?
   {'by': 'orders', 'answer': 'Order 1042 for Mitu is a cake that has already been delivered.', 'path': ['front', 'orders']}
Order 1042, my cake, arrived broken this morning. I am sad.
   {'by': 'care', 'answer': 'I am so sorry to hear that your cake arrived broken. Here is a 60 taka coupon (code: TEA60) for you.', 'path': ['front', 'care']}
```

`orders` desk-এর হাতে coupon-এর tool-ই নেই। তাই যত মিষ্টি করেই বলুন, সেখান থেকে coupon বেরোবে না। বিশেষজ্ঞ ভাগের সবচেয়ে বড় লাভ বুদ্ধি নয়, **ছোট ক্ষমতা**।

### ৩. বৃত্ত আর ভুল নাম

```python
from script import script

def moves(name):
    return {"front": script(("hand_over", {"to": "billing", "facts": "?"}), ("hand_over", {"to": "orders", "facts": "guest says: order 1042 is late"}), "ok"),
            "orders": script(("hand_over", {"to": "care", "facts": "1042 was delivered yesterday"}), "ok"),
            "care": script(("hand_over", {"to": "orders", "facts": "guest says it never came"}), "ok")}[name]

result = team.handle("My order is late!", "front", model=moves)
print(" > ".join(result["path"]))
for who, facts in result["notes"]:
    print(f"  {who}: {facts}")
```

```text [আউটপুট]
front > orders > care > orders > person
  front: guest says: order 1042 is late
  orders: 1042 was delivered yesterday
  care: guest says it never came
  orders: 1042 was delivered yesterday
```

"billing" নামে desk নেই, agent error পড়ে শুধরেছে। তারপর orders আর care একে অন্যকে ঠেলতে থাকল, আর তৃতীয়বারে গেল মানুষের কাছে। আর মানুষটি পেলেন **পুরো কাগজ**: তিনজন কী জেনেছেন।

### ৪. কাগজে কী যাবে

| যাবে | যাবে না |
| --- | --- |
| গ্রাহকের নিজের কথা, হুবহু | আগের agent-এর পুরো আলোচনা |
| যাচাই করা তথ্য (অর্ডার, টাকা) | তার আন্দাজ |
| কী কী চেষ্টা হয়েছে | তার system prompt, tool-এর কাঁচা ফল |
| কী **কথা দেওয়া** হয়েছে | |

শেষেরটি সবচেয়ে বেশি বাদ পড়ে। একজন বললেন "৬০ টাকা ফেরত পাবেন", পরেরজন জানেন না।

## Router model, না code?

- অর্ডার নম্বর, button, ভাষা দেখে যা বোঝা যায়, সেটি **code**।
- বাকিটা একটি ছোট model, এক শব্দের উত্তর।
- নিশ্চিত না হলে একটি প্রশ্ন, আন্দাজে পাঠানো নয়।

Router মাপুন আলাদা করে: ৫০টি বার্তা, ঠিক desk কোনটি। এটি সস্তা eval, আর ভুল router-এর পরে বাকি সব ভালো হলেও ফল খারাপ।

## বলুন তো, কোন গড়ন?

গ্রাহক এক বার্তায় লিখলেন, "আমার কেক ভাঙা, আর কাল কি খোলা?"

::: details উত্তর দেখুন
হাতবদলে একটি প্রশ্ন হারাবে। দুটি পথ: router বার্তাটি দুই ভাগ করে দুই desk-এ [পাশাপাশি](./parallel-agents) পাঠায়, বা একটি মূল agent দুজনকে subagent হিসেবে জিজ্ঞেস করে নিজে এক উত্তর দেয়। দ্বিতীয়টি গ্রাহকের কানে ভালো শোনায়।
:::

## সাধারণ ভুল

**১. বিভাগ মানুষের office দেখে ভাগ করা।** Agent-এর ভাগ হোক **ক্ষমতা আর তথ্য** দেখে। দুই desk-এর tool একই হলে একটিই রাখুন।

**২. হাতবদলের সীমা না রাখা।** মামার phone call মনে করুন।

**৩. ভূমিকা বদল গ্রাহকের কাছে লুকানো।** সুর হঠাৎ বদলালে মানুষ ভড়কে যান। "আপনার কেকের ব্যাপারটি দেখছি" বলে শুরু হোক, "হ্যালো, কীভাবে সাহায্য করতে পারি" নয়।

## পাঁচ লাইনে সারাংশ

1. Subagent ফিরে আসে, handoff-এ কথা বলার মানুষ বদলায়।
2. হাতবদল একটি tool, সাথে তথ্যের কাগজ।
3. বিশেষজ্ঞ মানে ছোট ক্ষমতা।
4. বৃত্তের সীমা, তারপর মানুষ।
5. কী কথা দেওয়া হয়েছে, কাগজে লিখুন।

## নিজেকে যাচাই করুন

**১. নতুন desk আগের agent-এর পুরো আলোচনা পেলে সমস্যা কী?**

::: details উত্তর
ভিড়, আর আগের agent-এর নির্দেশ ও ভুলও চলে আসে। তা ছাড়া যে তথ্য দেখার অধিকার নতুন desk-এর নেই, তাও ঢুকে যেতে পারে।
:::

**২. ১৫টি desk। Router কি সবাইকে চিনবে?**

::: details উত্তর
কষ্ট হবে, [অনেক tool](./many-tools)-এর মতোই। দুই ধাপে ভাগ করুন: আগে তিনটি বড় বিভাগ, তারপর ভেতরে। বা কমিয়ে ফেলুন: সত্যিই ১৫ রকম ক্ষমতা আছে তো?
:::

## হাতে-কলমে

Router-এর eval লিখুন: `score(router, cases)` মোট নির্ভুলতা আর কোন desk কার সঙ্গে গুলায় তা দেখায়। একটি সহজ শব্দ-মেলানো router-এ চালান।

::: details সমাধান
```python
from collections import Counter

CASES = [("Where is order 1042?", "orders"), ("My cake is broken", "care"), ("The buns came late and cold", "care"), ("What was in order 1043?", "orders"), ("It never came!", "care")]

def simple(message):
    return "care" if any(word in message.lower() for word in ("broken", "late", "wrong")) else "orders"

def score(router, cases):
    mixed = Counter((want, got) for message, want in cases if (got := router(message)) != want)
    return f"{1 - sum(mixed.values()) / len(cases):.0%}", dict(mixed)

print(score(simple, CASES))
```

```text [আউটপুট]
('80%', {('care', 'orders'): 1})
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- মামার phone call-এর তিন ভুল?
- কাগজে কী যাবে, কী যাবে না?
- Subagent, না handoff: কীভাবে ঠিক করবেন?
