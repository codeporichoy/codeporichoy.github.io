# ৯. ভালো tool বানানো

> **এই অধ্যায় শেষে পারবেন:** এমন tool বানাতে যা model ভুল বোঝে না, আর মেপে দেখতে নাম, বর্ণনা ও input-এর আকার কোথায় কতটা তফাত করে।
>
> **আগে জানা দরকার:** [Function থেকে tool](./toolkit)

## গল্প দিয়ে শুরু

করিম দোকানের পুরো API-টিই agent-কে দিয়ে দিলেন: ২৩টি endpoint, ২৩টি tool। `getOrd`, `getOrdV2`, `updOrdSt`, `procTxn`। Agent `procTxn` দিয়ে refund করতে গিয়ে নতুন বিক্রি বসিয়ে দিল।

মিতু জিজ্ঞেস করলেন, "এগুলোর কোনটি কী, তুমি না দেখে বলতে পারো?" করিম পারলেন না। **যা আপনি নতুন সহকর্মীকে বোঝাতে পারেন না, model-কেও পারবেন না।**

## সহজ করে ভাবুন: রান্নাঘরের দেয়াল

ভালো রান্নাঘরে দেয়ালে ঝোলে ছয়টি জিনিস, প্রতিটি হাতের কাছে, প্রতিটির কাজ আলাদা। খারাপ রান্নাঘরে একটি drawer-এ চল্লিশটি চামচ। API বানানো হয় program-এর জন্য, সে সব চামচ চেনে। Tool বানানো হয় **তাড়াহুড়ায় থাকা রাঁধুনির** জন্য।

## কোডে দেখি

### ১. একই কাজ, দুই সেট tool

```python
from typing import Literal
from toolkit import tool

@tool
def getOrd(id: int) -> dict:
    """Get ord."""

@tool
def getOrdV2(q: str) -> dict:
    """Get ord v2."""

@tool
def updOrdSt(id: int, st: str) -> dict:
    """Upd status."""

@tool
def procTxn(id: int, amt: int) -> dict:
    """Process txn."""

UNCLEAR = [getOrd, getOrdV2, updOrdSt, procTxn]

@tool
def get_order(order_id: int) -> dict:
    """Read one order by its number: items, price, state. Changes nothing."""

@tool
def search_orders(customer_name: str) -> dict:
    """Find the orders of a customer when you do not know the order number. Changes nothing."""

@tool
def cancel_order(order_id: int, reason: str) -> dict:
    """Cancel an order that is not baked yet. This cannot be undone."""

@tool
def refund_order(order_id: int, taka: int) -> dict:
    """Give money back for a delivered order. Not for cancelling."""

CLEAR = [get_order, search_orders, cancel_order, refund_order]
```

ভেতরের কাজ দুই সেটে একই ধরে নিন। শুধু নাম আর বর্ণনা আলাদা। এবার ছয়টি প্রশ্নে দেখি model প্রথমে কোনটি ধরে:

```python
from llm import chat

CASES = [("What is in order 1042?", 0), ("Karim forgot his order number. What did he buy?", 1), ("I am Mitu, find my last order.", 1),
         ("Order 1050 is not baked yet and I do not want it any more. I changed my mind.", 2), ("The cake of order 1042 arrived broken. Give the 120 taka back.", 3),
         ("Show me order 1043.", 0)]

def first_choice(tools, question):
    message = chat([{"role": "system", "content": "Call one tool."}, {"role": "user", "content": question}], tools=[one.card() for one in tools]).choices[0].message
    return message.tool_calls[0].function.name if message.tool_calls else "(no call)"

for label, tools in (("unclear", UNCLEAR), ("clear", CLEAR)):
    picks = [first_choice(tools, question) for question, _ in CASES]
    right = sum(pick == tools[want].name for pick, (_, want) in zip(picks, CASES))
    print(f"{label:8} {right}/{len(CASES)}  {picks}")
```

```text [নমুনা আউটপুট]
unclear  5/6  ['getOrd', '(no call)', 'getOrdV2', 'updOrdSt', 'procTxn', 'getOrd']
clear    6/6  ['get_order', 'search_orders', 'search_orders', 'cancel_order', 'refund_order', 'get_order']
```

**৫ আর ৬।** আমরা ভেবেছিলাম স্পষ্ট নাম বিরাট ব্যবধানে জিতবে। জেতেনি। আমাদের আগের একবারের চেষ্টায় তো দুটোই ৫/৬ ছিল। মাত্র চারটি tool আর সহজ প্রশ্নে model `getOrd` থেকেও আন্দাজ করে নেয়। তবে অস্পষ্ট সেটে সে একবার হালই ছেড়েছে (কোনো ডাক নেই)।

দুটি শিক্ষা। এক, "ভালো নাম দিলেই ফল বাড়ে" বিশ্বাস নয়, **মাপার** জিনিস, আর ছয়টি প্রশ্নে এক নম্বরের তফাত কাকতালও হতে পারে ([Part 6](./many-trials))। দুই, আন্দাজে যা চলে তা চলে, যতক্ষণ আন্দাজ করার উপায় থাকে। এবার এমন জায়গা দেখি যেখানে নেই।

### ২. Input-এর আকার: যেখানে আন্দাজ চলে না

```python
@tool
def set_order_state(order_id: int, state: Literal["waiting", "baking", "on_the_way", "delivered"]) -> dict:
    """Change where an order is now."""

NEWS = ["Order 1050 just left the stall with the rider.", "The guest has order 1050 in hand now.", "Order 1050 went into the oven."]

for one in (updOrdSt, set_order_state):
    for news in NEWS:
        [call] = chat([{"role": "system", "content": "Save the news with the tool."}, {"role": "user", "content": news}], tools=[one.card()]).choices[0].message.tool_calls
        print(one.name, call.function.arguments)
```

```text [নমুনা আউটপুট]
updOrdSt {"id":1050,"st":"Delivered"}
updOrdSt {"id":1050,"st":"delivered"}
updOrdSt {"id":1050,"st":"In Oven"}
set_order_state {"order_id":1050,"state":"on_the_way"}
set_order_state {"order_id":1050,"state":"on_the_way"}
set_order_state {"order_id":1050,"state":"baking"}
```

`st: str` দেখে model নিজের মতো শব্দ বানায়, আর আপনার database সেই শব্দ চেনে না। বিকল্প বেঁধে দিলে বানানোর জায়গাই নেই। **নাম সাহায্য করে, আকার আটকায়।**

### ৩. সাতটি নিয়ম

| নিয়ম | খারাপ | ভালো |
| --- | --- | --- |
| কাজের নামে নাম | `post_v2_orders_id` | `cancel_order` |
| বর্ণনায় **কখন** | "Cancels order" | "...যা এখনো বানানো হয়নি" |
| পাশেরটির সঙ্গে তফাত | চুপ | "Not for cancelling" |
| একসাথে ডাকা জিনিস এক tool-এ | খোঁজো, খোলো, পড়ো | `get_order_details` |
| Input-এ বিকল্প বাঁধা | `status: str` | `Literal["baked", "sent"]` |
| জানা জিনিস চাইবেন না | `user_id` চাওয়া | Login থেকে code নেয় |
| পড়া আর লেখা আলাদা | `manage_order(action)` | `get_order`, `cancel_order` |

শেষেরটি নিরাপত্তারও নিয়ম: আলাদা থাকলে পড়ার tool অবাধে দেওয়া যায়, লেখারগুলোয় অনুমতি।

### ৪. তিন ডাককে এক করা

```python
STOCK = {"cake": 3, "bun": 0}
PRICE = {"cake": 120, "bun": 15}
AREA = {"dhaka": 60}

@tool
def quote(item: Literal["cake", "bun"], pieces: int, area: Literal["dhaka", "other"]) -> dict:
    """Everything needed to answer "can I get it and what will it cost": stock, price, delivery and total. Changes nothing."""
    if area not in AREA:
        return {"error": "We deliver only in Dhaka. The customer can still pick it up from the stall."}
    enough = STOCK[item] >= pieces
    return {"can_deliver_today": enough, "in_stock": STOCK[item], "items_taka": PRICE[item] * pieces,
            "delivery_taka": AREA[area], "total_taka": PRICE[item] * pieces + AREA[area]}

print(quote('{"item": "cake", "pieces": 2, "area": "dhaka"}'))
print(quote('{"item": "cake", "pieces": 2, "area": "other"}'))
```

```text [আউটপুট]
{"can_deliver_today": true, "in_stock": 3, "items_taka": 240, "delivery_taka": 60, "total_taka": 300}
{"error": "We deliver only in Dhaka. The customer can still pick it up from the stall."}
```

তিন ধাপ হলো এক ধাপ। আর লক্ষ করুন, যোগফল model করছে না, code করছে।

### ৫. নিজের tool-এর পরীক্ষক

কিছু ভুল code-ই ধরতে পারে। CI-তে বসান:

```python
def lint(tools):
    notes = []
    for one in tools:
        card = one.card()["function"]
        about, inputs = card["description"] or "", card["parameters"].get("properties", {})
        if len(about.split()) < 6:
            notes.append(f"{one.name}: description is too short")
        if one.name.lower() != one.name or len(max(one.name.split("_"), key=len)) < 4:
            notes.append(f"{one.name}: unclear name")
        notes += [f"{one.name}: what is '{name}'?" for name in inputs if len(name) <= 3]
    return notes

print("\n".join(lint(UNCLEAR)))
print("clear set:", lint(CLEAR))
```

```text [আউটপুট]
getOrd: description is too short
getOrd: unclear name
getOrd: what is 'id'?
getOrdV2: description is too short
getOrdV2: unclear name
getOrdV2: what is 'q'?
updOrdSt: description is too short
updOrdSt: unclear name
updOrdSt: what is 'id'?
updOrdSt: what is 'st'?
procTxn: description is too short
procTxn: unclear name
procTxn: what is 'id'?
procTxn: what is 'amt'?
clear set: []
```

## বলুন তো, কীভাবে ভাগ করবেন?

একটি calendar agent-এর জন্য API-তে আছে: `list_users`, `list_events`, `create_event`, `get_free_slots`। কাজটি সবসময়: "করিমের সঙ্গে আগামী সপ্তাহে ৩০ মিনিট রাখো।"

::: details উত্তর দেখুন
দুটি tool: `find_time(people, minutes, from_day, to_day)`, যা ভেতরে মানুষ খোঁজে, দুজনের ফাঁকা সময় মেলায়, তিনটি বিকল্প দেয়। আর `book(option_id)`। চারটি tool দিলে model নিজে শত শত event পড়ে ফাঁকা সময় হিসাব করত, আর ভুল করত।
:::

## সাধারণ ভুল

**১. API = tool।** পুরো API হুবহু দিলে তার সব জটিলতা context-এ আসে। Tool হলো কাজের ধাপ, endpoint-এর নয়।

**২. বর্ণনা একবার লিখে ভুলে যাওয়া।** বর্ণনা মানে prompt। ভুল বাছাই দেখলে আগে বর্ণনা বদলান, তারপর model।

**৩. `run_anything(command)` ধরনের সর্বশক্তিমান tool।** সুবিধা আছে, তবে তখন অনুমতি, log, সীমা, সব আপনাকে sandbox-এ করতে হবে ([অধ্যায় ১৪](./code-sandbox))।

## পাঁচ লাইনে সারাংশ

1. Tool বানান রাঁধুনির জন্য, program-এর জন্য নয়।
2. নাম কাজের, বর্ণনায় কখন এবং কখন না।
3. একসাথে ডাকা জিনিস জুড়ুন, পড়া আর লেখা আলাদা রাখুন।
4. হিসাব code-এ, model-এ নয়।
5. বর্ণনাও prompt: বদলান, মাপুন।

## নিজেকে যাচাই করুন

**১. দুটি tool-এর বর্ণনা প্রায় একই। কী করবেন?**

::: details উত্তর
আগে ভাবুন এক করা যায় কি না। না গেলে দুটির বর্ণনাতেই অন্যটির নাম লিখুন: "নম্বর জানা থাকলে `get_order`, না জানলে এটি।"
:::

**২. বর্ণনায় উদাহরণ দেওয়া কি ভালো?**

::: details উত্তর
অনেক সময়, বিশেষ করে আকার নিয়ে ধন্দ থাকলে ("তারিখ যেমন 2026-12-31")। তবে প্রতিটি শব্দ **প্রতি পালায়** পাঠানো হয়, তাই ছোট রাখুন।
:::

## হাতে-কলমে

`lint`-এ একটি নিয়ম যোগ করুন: যে tool-এর নামে `cancel`, `delete`, `refund`, `send` আছে, তার বর্ণনায় "cannot be undone" বা "Ask" না থাকলে সতর্ক করবে।

::: details সমাধান
```python
RISKY = ("cancel", "delete", "refund", "send")

def lint_risky(tools):
    return [f"{one.name}: say that it cannot be undone, or that it must ask first"
            for one in tools
            if any(word in one.name for word in RISKY)
            and not any(words in one.card()["function"]["description"] for words in ("cannot be undone", "Ask"))]

print(lint_risky(CLEAR))
```

```text [আউটপুট]
['refund_order: say that it cannot be undone, or that it must ask first']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- সাতটি নিয়মের অন্তত পাঁচটি?
- API আর tool-এর তফাত?
- কোন tool-গুলো জুড়বেন, কোনগুলো আলাদা রাখবেন?
