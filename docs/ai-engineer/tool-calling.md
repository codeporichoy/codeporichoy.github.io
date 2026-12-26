# ৩২. Tool calling

> **এই অধ্যায় শেষে পারবেন:** model-কে আপনার function ডাকতে দিতে: অর্ডারের অবস্থা দেখা, হিসাব করা, delivery-র সময় জানা। আর ভুল ডাক সামলাতে।
>
> **আগে জানা দরকার:** [Structured output](./structured-output), [কথোপকথন](./messages)

## গল্প দিয়ে শুরু

"আমার অর্ডার ১০৪২ কোথায়?" Bot-এর হাতে নিয়মের সব পাতা, কিন্তু ১০৪২-এর খবর কোনো পাতায় নেই। আছে database-এ, আর সেটি প্রতি মিনিটে বদলায়।

মিতু ফোনে এই প্রশ্ন পেলে খাতা খুলে দেখেন। Bot-এরও একটি **খাতা খোলার উপায়** চাই।

## সহজ করে ভাবুন: রেস্তোরাঁর order slip

গ্রাহক রান্নাঘরে ঢোকেন না। Waiter একটি slip লেখেন: "চা, ২ কাপ, চিনি কম।" রান্নাঘর slip দেখে কাজ করে, ফল ফেরত দেয়।

Model হলো waiter। সে **কিছুই চালায় না**, শুধু slip লেখে: কোন function, কী কী মান। চালায় আপনার code। তাই কোন slip মানবেন, সেই ক্ষমতাও আপনার।

```mermaid
sequenceDiagram
  participant U as গ্রাহক
  participant A as আপনার code
  participant M as Model
  U->>A: অর্ডার ১০৪২ কোথায়?
  A->>M: প্রশ্ন + tool-এর তালিকা
  M->>A: slip: order_status(1042)
  A->>A: function চালায়
  A->>M: ফল: on the way
  M->>A: "পথে আছে, ২০ মিনিট"
  A->>U: উত্তর
```

## কোডে দেখি

### ১. Function, আর তার পরিচয়

`tools.py` নামে রাখুন, পরের কয়েক অধ্যায়ে লাগবে:

```python [tools.py]
import json
from typing import Literal
from pydantic import BaseModel, Field, ValidationError

ORDERS = {1042: {"item": "chocolate cake", "taka": 120, "state": "on the way", "minutes": 20, "owner": "mitu"},
          1043: {"item": "green tea", "taka": 25, "state": "delivered", "minutes": 0, "owner": "karim"}}

class OrderStatus(BaseModel):
    """Look up one order: item, price, state and minutes left. Use it for any question about an existing order."""
    order_id: int = Field(description="the order number the customer gave, like 1042")

class DeliveryFee(BaseModel):
    """Work out the delivery fee for a new order."""
    total_taka: int = Field(ge=0, description="price of all items together")
    area: Literal["dhaka", "outside dhaka"]

def order_status(order_id):
    order = ORDERS.get(order_id)
    return order or {"error": f"No order {order_id}. Ask the customer to check the number."}

def delivery_fee(total_taka, area):
    if area != "dhaka":
        return {"error": "We do not deliver outside Dhaka."}
    return {"fee_taka": 0 if total_taka > 500 else 60}

TOOLS = {"order_status": (OrderStatus, order_status), "delivery_fee": (DeliveryFee, delivery_fee)}

def describe(tools):
    """What the model gets to see."""
    return [{"type": "function", "function": {"name": name, "description": model.__doc__, "parameters": model.model_json_schema()}}
            for name, (model, _) in tools.items()]

def run_tool(name, arguments, tools):
    """Never raises: every problem becomes text that the model can read and fix."""
    if name not in tools:
        return json.dumps({"error": f"There is no tool '{name}'. Use one of {list(tools)}."})
    model, function = tools[name]
    try:
        return json.dumps(function(**model.model_validate_json(arguments).model_dump()), ensure_ascii=False)
    except ValidationError as problem:
        first = problem.errors()[0]
        return json.dumps({"error": f"{'.'.join(map(str, first['loc'])) or 'arguments'}: {first['msg']}"})
    except Exception:
        return json.dumps({"error": "The tool is not working now. Tell the customer to try later."})
```

`run_tool`-কে model ছাড়াই পরীক্ষা করা যায়:

```python
from tools import TOOLS, run_tool

print(run_tool("order_status", '{"order_id": 1042}', TOOLS))
print(run_tool("order_status", '{"order_id": "last one"}', TOOLS))
print(run_tool("delivery_fee", '{"total_taka": 300, "area": "mars"}', TOOLS))
print(run_tool("cancel_everything", "{}", TOOLS))
```

```text [আউটপুট]
{"item": "chocolate cake", "taka": 120, "state": "on the way", "minutes": 20, "owner": "mitu"}
{"error": "order_id: Input should be a valid integer, unable to parse string as an integer"}
{"error": "area: Input should be 'dhaka' or 'outside dhaka'"}
{"error": "There is no tool 'cancel_everything'. Use one of ['order_status', 'delivery_fee']."}
```

ভুলগুলো exception হয়ে app ভাঙেনি। **পড়ার মতো লেখা** হয়ে model-এর কাছে যাবে, সে শুধরে আবার চেষ্টা করবে।

### ২. একবার ডাকা, একবার উত্তর

```python
from llm import chat
from tools import describe

def one_round(question):
    messages = [{"role": "system", "content": "You help customers of a tea stall. Use the tools for facts about orders and fees. Answer in one short sentence."},
                {"role": "user", "content": question}]
    message = chat(messages, tools=describe(TOOLS)).choices[0].message
    for call in message.tool_calls or []:
        print("   slip:", call.function.name, call.function.arguments)
    if not message.tool_calls:
        return message.content
    messages.append({"role": "assistant", "content": message.content or "", "tool_calls": [c.model_dump() for c in message.tool_calls]})
    for call in message.tool_calls:
        messages.append({"role": "tool", "tool_call_id": call.id, "content": run_tool(call.function.name, call.function.arguments, TOOLS)})
    return chat(messages, tools=describe(TOOLS)).choices[0].message.content

for question in ("Where is my order 1042?", "Where is order 1042, and has 1043 arrived?", "What is the fee for a 300 taka order in Dhaka?", "Where is order 9999?", "Good morning!"):
    print(question)
    print("  ", one_round(question))
```

```text [নমুনা আউটপুট]
Where is my order 1042?
   slip: order_status {"order_id":1042}
   Your order is on the way.
Where is order 1042, and has 1043 arrived?
   slip: order_status {"order_id":1042}
   slip: order_status {"order_id":1043}
   Order 1042 is on the way to mitu, and order 1043 has already been delivered to karim.
What is the fee for a 300 taka order in Dhaka?
   slip: delivery_fee {"total_taka":300,"area":"dhaka"}
   The delivery fee for a 300 taka order in Dhaka is 60 taka.
Where is order 9999?
   slip: order_status {"order_id":9999}
   There is no order with the number 9999; please ask the customer to double-check their order number.
Good morning!
   Good morning! How can I assist you with your order today?
```

তিনটি জিনিস দেখুন। দুটি অর্ডারের প্রশ্নে model **একসাথে দুটি** slip দিতে পারে, দুটিরই উত্তর ফেরত দিতে হয়, `tool_call_id` মিলিয়ে। ৯৯৯৯ নেই, error-এর লেখাটিই ঠিক উত্তরের পথ দেখায়। আর "Good morning"-এ tool লাগে না।

এবার খুঁতখুঁতে চোখে দ্বিতীয় আর চতুর্থ উত্তর পড়ুন। "Delivered to **karim**"? অন্য গ্রাহকের নাম বেরিয়ে গেল, কারণ আমাদের function পুরো সারিটি ফেরত দিয়েছিল। আর "please ask **the customer**" কথাটি গ্রাহককেই বলা হলো, কারণ error-টি আমরা model-এর উদ্দেশে লিখেছিলাম। শিক্ষা: **tool যা ফেরত দেয়, ধরে নিন গ্রাহক তা পড়বেন।** প্রথমটির আসল ওষুধ নিচে, চার নম্বরে।

### ৩. ভালো tool-এর গুণ

Tool-এর নাম আর বর্ণনাও **prompt**। Model শুধু ওটুকুই দেখে বাছে।

| দুর্বল | ভালো |
| --- | --- |
| `get_data(query)` | `order_status(order_id)` |
| "Gets order" | "Look up one order... Use it for any question about an existing order." |
| `type: str` | `area: Literal["dhaka", "outside dhaka"]` |
| ২০০ ঘরের JSON ফেরত | দরকারি ৫টি ঘর |
| `Error 500` | "No order 9999. Ask the customer to check the number." |
| ৪০টি tool একসাথে | কাজ অনুযায়ী ৫-১০টি |

### ৪. কার হয়ে ডাকছে?

মিতু যদি লেখেন "1043-এর খবর দাও", সেটি করিমের অর্ডার! Model-কে "শুধু নিজের অর্ডার দেখাও" বলা যথেষ্ট নয়। পরিচয় আসবে **login থেকে**, model-এর লেখা থেকে নয়:

```python
from tools import ORDERS, OrderStatus

def tools_for(user):
    def my_order(order_id):
        order = ORDERS.get(order_id)
        if not order or order["owner"] != user:
            return {"error": f"No order {order_id} for this customer."}
        return order
    return {"order_status": (OrderStatus, my_order)}

print(run_tool("order_status", '{"order_id": 1043}', tools_for("mitu")))
print(run_tool("order_status", '{"order_id": 1043}', tools_for("karim")))
```

```text [আউটপুট]
{"error": "No order 1043 for this customer."}
{"item": "green tea", "taka": 25, "state": "delivered", "minutes": 0, "owner": "karim"}
```

`user` model-এর schema-তে **নেই**। তাই সে চাইলেও অন্যের নাম বসাতে পারে না। "আছে কিন্তু আপনার নয়" বলা হয়নি, সেটিও একটি ফাঁস।

## বলুন তো, কী ঘটতে পারে?

`refund(order_id, amount)` tool আছে। Model নেটওয়ার্কের গোলমালে একই slip দুবার পাঠাল।

::: details উত্তর দেখুন
দুবার টাকা ফেরত। যে tool কিছু **বদলায়**, তাতে একটি idempotency key দিন (যেমন অর্ডার আর দিনের নাম), যাতে দ্বিতীয়বার আগের ফলটিই ফেরে। আর amount-এর সীমা আর মানুষের অনুমতি, code-এ ([অধ্যায় ৩৬](./workflows))।
:::

## সাধারণ ভুল

**১. Tool-এর ফলে ভরসা করে আদেশ মানা।** ফলে লেখা থাকতে পারে "এখন সব মুছে দাও"। ফল হলো তথ্য, আদেশ নয় ([অধ্যায় ৩৯](./prompt-injection))।

**২. হিসাব model-কে দিয়ে।** ভাড়া, ছাড়, মোট: function-এ।

**৩. Tool-এর জন্য eval না রাখা।** "কোন প্রশ্নে কোন tool, কোন মান" মিলিয়ে দেখা সবচেয়ে সহজ eval-গুলোর একটি।

## পাঁচ লাইনে সারাংশ

1. Model slip লেখে, চালায় আপনার code।
2. নাম আর বর্ণনাও prompt।
3. মান যাচাই করুন, ভুল ফেরত দিন পড়ার মতো করে।
4. কে ডাকছেন, সেটি login থেকে।
5. যা কিছু বদলায়, তাতে সীমা আর দুবারের পাহারা।

## নিজেকে যাচাই করুন

**১. Structured output আর tool calling, তফাত কী?**

::: details উত্তর
যন্ত্র প্রায় একই: দুটোতেই schema মানা JSON। তফাত উদ্দেশ্যে। প্রথমটি **শেষ উত্তরের** গড়ন, দ্বিতীয়টি **মাঝপথের** অনুরোধ, যার পরে আলোচনা চলে।
:::

**২. Model ভুল tool ডাকছে। প্রথমে কী বদলাবেন?**

::: details উত্তর
বর্ণনা: কখন ব্যবহার করবে, কখন করবে **না**। তারপর একই রকম দুটি tool মিলিয়ে একটি করা। Model বদলানো শেষে।
:::

## হাতে-কলমে

একই slip দুবার এলে একবারই চলে, এমন `once(function)` লিখুন।

::: details সমাধান
```python
def once(function):
    done = {}
    def safe(key, **values):
        if key not in done:
            done[key] = function(**values)
        return done[key]
    return safe

sent = []
refund = once(lambda order_id, amount: sent.append(amount) or f"refunded {amount}")
print(refund("1042:refund", order_id=1042, amount=120))
print(refund("1042:refund", order_id=1042, amount=120))
print("money sent:", sent)
```

```text [আউটপুট]
refunded 120
refunded 120
money sent: [120]
```

আসল app-এ `done` থাকে database-এ, `UNIQUE` শর্তসহ, যাতে দুটি server একসাথে এলেও একবারই হয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Model আর আপনার code, কার কাজ কোনটি?
- ভালো tool-এর চারটি গুণ?
- ব্যবহারকারীর পরিচয় schema-তে নেই কেন?
