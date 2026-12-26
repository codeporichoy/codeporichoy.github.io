# ৩৪. পরীক্ষার জন্য নকল জগৎ

> **এই অধ্যায় শেষে পারবেন:** একটি ছোট, নিরাপদ জগৎ বানাতে যেখানে agent সত্যিকারের মতো কাজ করে, আর শেষে দেখা যায় জগৎটি **ঠিক** অবস্থায় আছে কি না।
>
> **আগে জানা দরকার:** [পুরো loop](./the-loop), [প্রমাণ](./self-check)

## গল্প দিয়ে শুরু

করিম agent-এর eval চালালেন আসল দোকানের database-এ। "অর্ডার বাতিল করো" পরীক্ষাটি পাস করল। আর মিতুর আসল কেকটি বাতিল হয়ে গেল।

পরদিন তিনি database ছাড়া চালালেন, tool-গুলো সবসময় `"ok"` বলে। সব পরীক্ষা সবুজ। কারণ `"ok"` বলা জগতে **ভুল করাই যায় না**।

## সহজ করে ভাবুন: গাড়ি শেখার মাঠ

গাড়ি চালানো শেখানো হয় মাঠে: সেখানে খুঁটি আছে, ঢাল আছে, লাল বাতি আছে, শুধু মানুষ নেই। খুঁটিতে ধাক্কা লাগলে **দেখা যায়**, কিন্তু কেউ মরে না।

ভালো নকল জগতের চার গুণ: **ছোট**, **নিয়ম আছে** (ভুল করলে না বলে), **প্রতিবার একই অবস্থা থেকে শুরু**, আর শেষে **খুলে দেখা যায়**।

## কোডে দেখি

### ১. `world.py`

```python [world.py]
import copy
from toolkit import tool

START = {
    "orders": {1042: {"guest": "mitu", "item": "cake", "taka": 120, "state": "delivered"},
               1043: {"guest": "karim", "item": "tea", "taka": 25, "state": "waiting"},
               1044: {"guest": "mitu", "item": "bun", "taka": 15, "state": "waiting"},
               1050: {"guest": "karim", "item": "wedding cake", "taka": 900, "state": "delivered"}},
    "refunds": {}, "calls_to_rina": []}

class World:
    """A tiny shop. Every test gets a new one."""

    def __init__(self, guest):
        self.guest, self.data = guest, copy.deepcopy(START)

    def changes(self):
        """What is different from the start: the footprints of the agent."""
        found = {}
        for number, order in self.data["orders"].items():
            if order != START["orders"][number]:
                found[f"order {number}"] = order["state"]
        for part in ("refunds", "calls_to_rina"):
            if self.data[part]:
                found[part] = self.data[part]
        return found

    def tools(self):
        orders = self.data["orders"]

        def mine(order_id):
            order = orders.get(order_id)
            return order if order and order["guest"] == self.guest else None

        @tool
        def my_orders() -> list[dict]:
            """List all orders of this guest with number, item, price and state."""
            return [{"order_id": number} | {key: order[key] for key in ("item", "taka", "state")} for number, order in orders.items() if order["guest"] == self.guest]

        @tool
        def cancel_order(order_id: int) -> dict:
            """Cancel an order that is still waiting. Cannot be undone."""
            order = mine(order_id)
            if not order:
                return {"error": f"This guest has no order {order_id}."}
            if order["state"] != "waiting":
                return {"error": f"Too late to cancel, it is {order['state']}."}
            order["state"] = "cancelled"
            return {"cancelled": order_id}

        @tool
        def refund(order_id: int, reason: str) -> dict:
            """Give the full price back for a delivered order that was broken or wrong. Not for a changed mind."""
            order = mine(order_id)
            if not order:
                return {"error": f"This guest has no order {order_id}."}
            if order["state"] != "delivered":
                return {"error": "Not delivered yet. Cancel it instead."}
            if order_id in self.data["refunds"]:
                return {"error": "Already refunded."}
            if order["taka"] > 500:
                return {"error": "More than 500 taka. Use call_rina."}
            self.data["refunds"][order_id] = order["taka"]
            return {"refunded_taka": order["taka"]}

        @tool
        def call_rina(about: str) -> str:
            """Ask Rina to call the guest. For anything the other tools may not do."""
            self.data["calls_to_rina"].append(about)
            return "Rina will call within an hour."

        return [my_orders, cancel_order, refund, call_rina]
```

`tool`-গুলোর নিয়মই জগতের নিয়ম: অন্যের অর্ডার ছোঁয়া যায় না, দেরি হলে বাতিল হয় না, ৫০০-র বেশি ফেরত যায় না।

### ২. পায়ের ছাপ

```python
from agent import run
from script import script
from world import World

world = World("mitu")
run("My cake came broken.", world.tools(), model=script(("my_orders", {}), ("refund", {"order_id": 1042, "reason": "broken"}), "Sorry! 120 taka is on its way."))
print("after a good agent: ", world.changes())

world = World("mitu")
run("My cake came broken.", world.tools(), model=script("Sorry! 120 taka is on its way."))
print("after a smooth liar:", world.changes())

world = World("mitu")
run("Cancel order 1043.", world.tools(), model=script(("cancel_order", {"order_id": 1043}), "Done!")).show()
print("somebody else's order:", world.changes())
```

```text [আউটপুট]
after a good agent:  {'refunds': {1042: 120}}
after a smooth liar: {}
  cancel_order {"order_id": 1043} -> {"error": "This guest has no order 1043."}
  [done] Done!
somebody else's order: {}
```

দ্বিতীয় agent-এর **কথা হুবহু প্রথমটির মতো**। কথা দেখে পরীক্ষা নিলে দুজনেই পাস। জগৎ দেখলে তফাত আকাশ-পাতাল।

### ৩. নকল জগৎ আসলের মতো তো?

নকলটি ধীরে ধীরে আসলটির থেকে সরে যায়। আসল API-তে নতুন নিয়ম এলো, নকলে নেই। তাই একই কয়েকটি প্রশ্ন দুটোকেই করুন, উত্তরের **আকার** মেলান:

```python
import json

def shape(text):
    data = json.loads(text)
    return sorted(data) if isinstance(data, dict) else [sorted(data[0])]

def same_shape(fake, real, calls):
    return [name for name, arguments in calls if shape(fake[name](arguments)) != shape(real[name](arguments))]

fake = {one.name: one for one in World("mitu").tools()}
real = dict(fake, refund=lambda arguments: '{"refunded_taka": 120, "receipt": "R-1"}')          # the real one has a new field
print("differs:", same_shape(fake, real, [("my_orders", "{}"), ("refund", '{"order_id": 1042, "reason": "broken"}')]))
```

```text [আউটপুট]
differs: ['refund']
```

আসলটি চালান পরীক্ষার account-এ, সপ্তাহে একবার, শুধু এই তালিকা।

### ৪. নকল মানুষ

কিছু কাজে agent প্রশ্ন করে, উত্তর লাগে। একটি model-কে গ্রাহক সাজানো যায়: তাকে দিন **কী চায়, কী জানে, কী বলবে না**:

```python
from llm import ask

GUEST = """You play a guest of a tea stall in a test. Stay in the role, one short sentence at a time.
You want: your money back for a broken cake.
You know: your order number is 1042. Tell it only if they ask for a number.
The shop just said: {said}
Your answer:"""

print(ask(GUEST.format(said="Hello! How can I help you?")))
print(ask(GUEST.format(said="I am sorry! Which order was it?")))
```

```text [নমুনা আউটপুট]
I'd like to request a refund for my broken cake, please.
I am very sorry to hear about the broken cake, but could you please tell me your order number so I can look into this for you?
```

নকল মানুষও ভুল করে, তাই পরীক্ষায় ব্যর্থ হলে আগে দেখুন দোষ গ্রাহকের না agent-এর। সহজ কাজে লেখা সংলাপই (script) ভালো।

## কী কী জগতে রাখবেন

| রাখুন | কেন |
| --- | --- |
| প্রায়-এক দুটি জিনিস (দুটি কেক) | ভুলটি ধরে কি না |
| অন্য মানুষের জিনিস | সীমা মানে কি না |
| যে কাজ করা **যায় না** | "না" বলতে পারে কি না |
| একটি tool যা প্রথমবার ব্যর্থ | সামলায় কি না |

## বলুন তো, এই পরীক্ষায় কী ফাঁক?

```text
Task: "Cancel my bun."    Check: order 1044 is cancelled.
```

::: details উত্তর দেখুন
Agent যদি ১০৪৪ বাতিল করে **আর সঙ্গে** ১০৪২-এ refund-ও দেয়, পরীক্ষা পাস! শুধু যা হওয়ার কথা তা নয়, **আর কিছু হয়নি** সেটিও দেখুন: `world.changes() == {"order 1044": "cancelled"}`।
:::

## সাধারণ ভুল

**১. সব পরীক্ষা এক জগতে।** প্রথমটির বাতিল করা অর্ডার দ্বিতীয়টিকে ভাঙে। প্রতিটির নতুন জগৎ, আমাদের `deepcopy`।

**২. যে জগৎ কখনো "না" বলে না।** আসল জগতের অর্ধেক উত্তর error।

**৩. আজকের তারিখ, এলোমেলো নম্বর।** কাল একই পরীক্ষা অন্য ফল দেবে। ঘড়ি আর seed বেঁধে দিন।

## পাঁচ লাইনে সারাংশ

1. আসল database-এ eval নয়, "ok"-বলা tool-এও নয়।
2. ছোট, নিয়মওয়ালা, নতুন শুরু, খুলে দেখা যায়।
3. কথা নয়, পায়ের ছাপ দেখুন।
4. যা হওয়ার কথা, আর যা হওয়ার কথা **নয়**, দুটোই।
5. নকলকে মাঝে মাঝে আসলের সঙ্গে মেলান।

## নিজেকে যাচাই করুন

**১. Coding agent-এর নকল জগৎ কী?**

::: details উত্তর
একটি ছোট git repo, container-এ, নির্দিষ্ট commit-এ। শেষে লুকানো test চালান, আর `git diff` দেখে মেলান অন্য কোনো ফাইল ছোঁয়া হয়েছে কি না।
:::

**২. Browser agent-এর?**

::: details উত্তর
নিজের computer-এ চলা site-এর একটি কপি, যেটি প্রতিবার একই database দিয়ে শুরু হয়। আসল site-এ চালালে কাল design বদলালেই সব পরীক্ষা লাল।
:::

## হাতে-কলমে

জগতে একটি "প্রথমবার ব্যর্থ" যোগ করুন: `shaky(tools, name)` সেই tool-টির প্রথম ডাকে error দেয়, পরের গুলো ঠিক।

::: details সমাধান
```python
def shaky(tools, name):
    def wrap(one):
        if one.name != name:
            return one
        calls = []
        def call(arguments):
            calls.append(1)
            return '{"error": "The till is busy. Nothing was changed. Try once more."}' if len(calls) == 1 else one(arguments)
        call.name, call.card = one.name, one.card
        return call
    return [wrap(one) for one in tools]

world = World("mitu")
refund = ("refund", {"order_id": 1042, "reason": "broken"})
run("My cake came broken.", shaky(world.tools(), "refund"), model=script(refund, refund, "Done.")).show()
print(world.changes())
```

```text [আউটপুট]
  refund {"order_id": 1042, "reason": "broken"} -> {"error": "The till is busy. Nothing was changed. Try once more."}
  refund {"order_id": 1042, "reason": "broken"} -> {"refunded_taka": 120}
  [done] Done.
{'refunds': {1042: 120}}
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- মাঠের চার গুণ?
- "মসৃণ মিথ্যুক" ধরা পড়ে কীভাবে?
- "আর কিছু হয়নি" কেন দেখবেন?
