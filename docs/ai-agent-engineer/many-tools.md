# ১১. অনেক tool: খুঁজে নেওয়া

> **এই অধ্যায় শেষে পারবেন:** ৫০-১০০ tool থাকলেও প্রতি পালায় শুধু দরকারি কয়েকটি দেখাতে, আর জানতে কখন এত আয়োজন লাগে না।
>
> **আগে জানা দরকার:** [ভালো tool](./tool-design), [ফল ছোট রাখা](./tool-results)

## গল্প দিয়ে শুরু

দোকান বড় হলো। Agent এখন অর্ডার, মজুত, কর্মী, হিসাব, delivery, সব দেখে: ৬০টি tool। "আমার চা কোথায়?" প্রশ্নের আগেই model-কে পড়তে হয় ৬০টি পরিচয়পত্র, প্রতিবার। আর `list_orders`, `list_deliveries`, `list_shipments`-এর মধ্যে সে মাঝে মাঝেই গুলিয়ে ফেলে।

## সহজ করে ভাবুন: Hardware-এর দোকান

মিস্ত্রি দোকানের সব যন্ত্র কাঁধে নিয়ে বাড়ি আসেন না। একটি ব্যাগ আনেন, আর জানেন দোকানটি কোথায়। "পাইপ কাটার কিছু লাগবে" বললে দোকানি এনে দেন।

Agent-এর জন্যও দুটি উপায়:

- **আগে বাছাই:** কাজ শুনে code-ই ব্যাগ গুছিয়ে দেয়।
- **নিজে চাওয়া:** Agent-এর হাতে একটি "tool খোঁজার tool"।

## কোডে দেখি

### ১. পরিচয়পত্রের ওজন

```python
import json
from toolkit import Tool

AREAS = {"order": "a customer order", "stock": "a stock item", "worker": "a worker of the stall", "bill": "a supplier bill", "delivery": "a delivery trip",
         "table": "a table booking", "coupon": "a discount coupon", "review": "a customer review", "shift": "a work shift", "machine": "a kitchen machine"}
DOES = {"get": "Read", "search": "Find by words", "create": "Add a new record for", "update": "Change", "delete": "Remove", "export": "Make a CSV file of"}

def make(verb, area):
    def function(text: str) -> dict:
        return {"did": f"{verb}_{area}", "with": text}
    function.__name__, function.__doc__ = f"{verb}_{area}", f"{DOES[verb]} {AREAS[area]}."
    return Tool(function)

ALL = [make(verb, area) for area in AREAS for verb in DOES]
weight = len(json.dumps([one.card() for one in ALL])) // 4
print(len(ALL), "tools, about", f"{weight:,}", "tokens on every single turn")
print("a 10-turn task:", f"{weight * 10:,}", "tokens only for the cards")
```

```text [আউটপুট]
60 tools, about 4,219 tokens on every single turn
a 10-turn task: 42,190 tokens only for the cards
```

আর এগুলো একদম ছোট পরিচয়পত্র। আসল tool-এ তিন-চার গুণ বড় হয়।

### ২. আগে বাছাই: code ব্যাগ গোছায়

প্রতিটি tool-এর বর্ণনার embedding একবার বানিয়ে রাখি (অর্থকে সংখ্যা বানানো, বিস্তারিত [আগের বইয়ে](/ai-engineer/embeddings))। তারপর কাজের সবচেয়ে কাছের কয়েকটি:

```python
from llm import embed

def words(one):
    card = one.card()["function"]
    return f"{card['name'].replace('_', ' ')}: {card['description']}"

VECTORS = embed([words(one) for one in ALL])

def pick(task, count=5):
    [goal] = embed([task])
    scores = [sum(a * b for a, b in zip(goal, vector)) for vector in VECTORS]
    best = sorted(range(len(ALL)), key=lambda n: -scores[n])[:count]
    return [ALL[n] for n in best]

for task in ("The coffee grinder is broken, note it down.", "Who works on Friday evening?", "Give 10% off to school children."):
    print(task, "->", [one.name for one in pick(task)])
```

```text [নমুনা আউটপুট]
The coffee grinder is broken, note it down. -> ['get_machine', 'delete_machine', 'update_machine', 'create_machine', 'export_machine']
Who works on Friday evening? -> ['get_worker', 'search_worker', 'get_shift', 'search_shift', 'update_worker']
Give 10% off to school children. -> ['get_coupon', 'search_coupon', 'create_coupon', 'export_coupon', 'delete_coupon']
```

সবসময় লাগে এমন দু-তিনটি (যেমন `ask_human`) বাছাইয়ের বাইরে, স্থায়ীভাবে ব্যাগে রাখুন।

### ৩. নিজে চাওয়া: tool খোঁজার tool

কাজের শুরুতে জানা না থাকলে কী লাগবে, agent মাঝপথে চাইবে। দুটি tool যথেষ্ট:

```python
from agent import run
from toolkit import tool

BY_NAME = {one.name: one for one in ALL}

@tool
def find_tools(need: str) -> str:
    """Search the tool shelf. Say in a few words what you need to do. You get back names that call_tool can use."""
    return "\n".join(f"{one.name}: {one.card()['function']['description']} Input: {list(one.inputs.model_fields)}" for one in pick(need, 4))

@tool
def call_tool(name: str, arguments: dict) -> str:
    """Run a tool that find_tools has shown you."""
    if name not in BY_NAME:
        return json.dumps({"error": f"No tool {name}. Use find_tools first."})
    return BY_NAME[name](json.dumps(arguments))

result = run("The coffee grinder is broken. Add it to the kitchen machine records.", [find_tools, call_tool],
             system="You have a big shelf of tools. First find the right one with find_tools, then run it with call_tool. Then say what was done.")
result.show(width=330)
print("card tokens per turn:", len(json.dumps([find_tools.card(), call_tool.card()])) // 4)
```

```text [নমুনা আউটপুট]
  find_tools {"need":"add coffee grinder to kitchen machine records"} -> create_machine: Add a new record for a kitchen machine. Input: ['text']
update_machine: Change a kitchen machine. Input: ['text']
export_machine: Make a CSV file of a kitchen machine. Input: ['text']
get_machine: Read a kitchen machine. Input: ['text']
  call_tool {"name":"create_machine","arguments":{"text":"coffee grinder"}} -> {"did": "create_machine", "with": "coffee grinder"}
  [done] I have added the coffee grinder to the kitchen machine records.
card tokens per turn: 184
```

`call_tool` ভেতরে আসল `Tool`-কেই ডাকে, তাই argument যাচাই আগের মতোই হয়। কোনো কোনো provider-এর API-তে এই "tool search" তৈরিই থাকে।

### ৪. কোনটি কখন

| Tool-এর সংখ্যা | কী করবেন |
| --- | --- |
| ১০-১৫ পর্যন্ত | সব দেখান, আয়োজন লাগবে না |
| ১৫-৫০, আলাদা আলাদা বিভাগ | আগে বাছাই, বা বিভাগ ধরে [আলাদা agent](./handoff) |
| ৫০+, বা বাইরের অনেক [MCP server](./mcp-client) | খোঁজার tool |

সংখ্যাগুলো মোটা দাগের। নিজের model-এ মেপে নিন, ছোট model আগে গুলায়।

## বলুন তো, কেন ভেস্তে গেল?

করিম প্রতি **পালায়** নতুন করে ৫টি tool বাছলেন। বিল কমার বদলে বাড়ল।

::: details উত্তর দেখুন
Tool-এর তালিকা থাকে আলোচনার একদম শুরুতে। সেটি বদলালে provider-এর জমানো শুরু (prompt cache) বাতিল, পুরো আলোচনা আবার পুরো দামে। তাই কাজের **শুরুতে একবার** বাছুন, মাঝে নতুন লাগলে `find_tools`-এর মতো ফল হিসেবে আনুন, তাতে শুরুটা একই থাকে। আরও [অধ্যায় ৪১](./cost-speed)-এ।
:::

## সাধারণ ভুল

**১. ২০টি প্রায়-একই tool রেখে খোঁজা বসানো।** আগে জুড়ুন আর মুছুন। অনেক সময় ২০টি কমে ৬টি হয়, খোঁজা আর লাগেই না।

**২. বাছাইকে নিরাপত্তা ভাবা।** `delete_worker` না দেখালেও `call_tool` দিয়ে নাম আন্দাজ করে ডাকা যায়। অনুমতি আলাদা জিনিস ([অধ্যায় ৩৯](./permissions))।

**৩. বাছাই না মাপা।** ঠিক tool প্রথম পাঁচে না এলে model যত ভালোই হোক, পারবে না। ৩০টি কাজের তালিকায় দেখুন কতবার আসে (recall)।

## পাঁচ লাইনে সারাংশ

1. পরিচয়পত্র প্রতি পালায় ভাড়া নেয়, আর গুলিয়ে দেয়।
2. আগে কমান, তারপর খোঁজা।
3. আগে বাছাই: code কাজ শুনে ব্যাগ গোছায়।
4. খোঁজার tool: agent মাঝপথে চেয়ে নেয়।
5. বাছাই নিরাপত্তা নয়, আর বাছাইও মাপতে হয়।

## নিজেকে যাচাই করুন

**১. `find_tools` কিছুই ঠিক পেল না। Agent কী করবে?**

::: details উত্তর
অন্য শব্দে আরেকবার খুঁজবে, তারপর থামবে আর বলবে "এই কাজের tool নেই"। নির্দেশে এটি লিখে দিন, নয়তো সে কাছাকাছি কিছু দিয়ে জোর করে চালাবে।
:::

**২. বর্ণনা বদলালে কী মনে রাখতে হবে?**

::: details উত্তর
Embedding আবার বানাতে হবে। পুরোনো vector পুরোনো বর্ণনার।
:::

## হাতে-কলমে

বাছাই মাপুন: পাঁচটি কাজ ও তাদের ঠিক tool-এর নাম দিয়ে `recall(cases, count)` লিখুন, যা বলে প্রথম `count`-এ কতবার ঠিকটি আছে।

::: details সমাধান
```python
CASES = [("The coffee grinder is broken, note it down.", "update_machine"), ("Who works on Friday evening?", "search_shift"),
         ("Make a new discount code for children.", "create_coupon"), ("A guest wants a table for 8.", "create_table"), ("Send me a file with all supplier bills.", "export_bill")]

def recall(cases, count):
    return sum(want in [one.name for one in pick(task, count)] for task, want in cases) / len(cases)

for count in (1, 3, 5, 10):
    print(f"top {count:2}: {recall(CASES, count):.0%}")
```

```text [নমুনা আউটপুট]
top  1: 20%
top  3: 80%
top  5: 100%
top 10: 100%
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দুটি উপায়, কোনটি কখন?
- মাঝপথে tool-এর তালিকা বদলালে কী দাম?
- বাছাই মাপবেন কীভাবে?
