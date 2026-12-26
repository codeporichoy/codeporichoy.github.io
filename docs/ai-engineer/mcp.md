# ৩৪. MCP: tool-এর সাধারণ ভাষা

> **এই অধ্যায় শেষে পারবেন:** একটি MCP server লিখতে, যেটি আপনার agent, অন্যের app বা editor, সবাই ব্যবহার করতে পারে, আর অচেনা server নেওয়ার আগে কী দেখবেন বলতে।
>
> **আগে জানা দরকার:** [Tool calling](./tool-calling), [Agent loop](./agent-loop)

## গল্প দিয়ে শুরু

করিম দোকানের জন্য `order_status` লিখলেন। মিতু চান নিজের desktop assistant-এও সেটি। হিসাবরক্ষক চান তাঁর app-এ। তিন জায়গায় তিন রকম করে একই জিনিস লেখা, আর বদলালে তিন জায়গায় বদল।

## সহজ করে ভাবুন: USB

আগে প্রতিটি যন্ত্রের আলাদা তার ছিল। তারপর এলো USB: printer নির্মাতা একবার USB লাগান, সব computer-এ চলে। **Model Context Protocol** হলো AI tool-এর USB। একবার server লিখুন, যেকোনো MCP-জানা app জুড়তে পারবে।

| শব্দ | মানে |
| --- | --- |
| **Server** | যে tool দেয় (আপনার দোকানের অর্ডার) |
| **Client** | যে জোড়ে (আপনার agent, editor, chat app) |
| **Tools** | model ডাকতে পারে |
| **Resources** | পড়ার মতো তথ্য, ঠিকানাসহ |
| **Prompts** | তৈরি নির্দেশ, মানুষ বেছে নেন |

## কোডে দেখি

### ১. Server

Python SDK বসান: `uv add mcp`। এই বইয়ের code version ২-এর; পুরোনো লেখায় একই জিনিস `FastMCP` নামে পাবেন।

```python [shop_server.py]
from typing import Literal
from mcp.server.mcpserver import MCPServer

shop = MCPServer("tea-shop", instructions="Orders and fees of Rina's tea stall.")

ORDERS = {1042: {"item": "chocolate cake", "taka": 120, "state": "on the way"}}

@shop.tool()
def order_status(order_id: int) -> dict:
    """Look up one order: item, price and state."""
    return ORDERS.get(order_id) or {"error": f"No order {order_id}."}

@shop.tool()
def delivery_fee(total_taka: int, area: Literal["dhaka", "outside dhaka"]) -> dict:
    """Work out the delivery fee for a new order."""
    return {"error": "We do not deliver outside Dhaka."} if area != "dhaka" else {"fee_taka": 0 if total_taka > 500 else 60}

@shop.resource("shop://hours")
def hours() -> str:
    """Opening hours"""
    return "7 in the morning to 9 at night. Closed on Friday."

if __name__ == "__main__":
    shop.run()          # talks over stdin and stdout
```

Type hint আর docstring থেকেই schema আর বর্ণনা তৈরি হয়। আলাদা করে JSON লিখতে হয়নি।

### ২. Client: জুড়ে দেখা

পরীক্ষার সময় server-কে সরাসরি client-এর হাতে দেওয়া যায়, আলাদা process ছাড়াই:

```python
import asyncio
from mcp import Client
from shop_server import shop

async def look():
    async with Client(shop) as client:
        for tool in (await client.list_tools()).tools:
            print("tool    ", tool.name, "|", tool.description, "|", list(tool.input_schema["properties"]))
        for thing in (await client.list_resources()).resources:
            print("resource", thing.uri, "|", thing.description)
        result = await client.call_tool("order_status", {"order_id": 1042})
        print("called  ", result.content[0].text.replace("\n", ""))
        result = await client.call_tool("delivery_fee", {"total_taka": 100, "area": "mars"})
        print("bad call", result.is_error, "|", result.content[0].text.splitlines()[0])

asyncio.run(look())
```

```text [আউটপুট]
tool     order_status | Look up one order: item, price and state. | ['order_id']
tool     delivery_fee | Work out the delivery fee for a new order. | ['total_taka', 'area']
resource shop://hours | Opening hours
called   {"item":"chocolate cake","taka":120,"state":"on the way"}
bad call True | Error executing tool delivery_fee: 1 validation error for delivery_feeArguments
```

ভুল মান পাঠালে server নিজেই ফেরাল, আপনার function পর্যন্ত যায়নি।

### ৩. Agent-এর সঙ্গে জোড়া

MCP-র tool-কে chat model-এর চেনা গড়নে বদলালেই [আগের loop](./agent-loop)-টি চলে:

```python
import json
from llm import chat

async def ask_shop(question, most_steps=5):
    async with Client(shop) as client:
        tools = [{"type": "function", "function": {"name": t.name, "description": t.description, "parameters": t.input_schema}}
                 for t in (await client.list_tools()).tools]
        messages = [{"role": "system", "content": "Use the tools for facts. Answer in one short sentence."}, {"role": "user", "content": question}]
        for _ in range(most_steps):
            message = chat(messages, tools=tools).choices[0].message
            if not message.tool_calls:
                return message.content
            messages.append({"role": "assistant", "content": message.content or "", "tool_calls": [c.model_dump() for c in message.tool_calls]})
            for call in message.tool_calls:
                result = await client.call_tool(call.function.name, json.loads(call.function.arguments))
                messages.append({"role": "tool", "tool_call_id": call.id, "content": result.content[0].text})

print(asyncio.run(ask_shop("Is order 1042 on its way, and what did it cost?")))
```

```text [নমুনা আউটপুট]
Order 1042, a chocolate cake that cost 120 taka, is on its way.
```

### ৪. আসল জগতে জোড়ার দুই পথ

| | stdio | Streamable HTTP |
| --- | --- | --- |
| কোথায় চলে | নিজের computer-এ, app-ই চালু করে | দূরের server-এ |
| কার জন্য | নিজের কাজ, editor | অনেক ব্যবহারকারী |
| পরিচয় | আপনারই | OAuth, প্রতি মানুষের আলাদা |

App-এ জোড়ার সেটিং সাধারণত এমন একটি JSON:

```json
{ "mcpServers": { "tea-shop": { "command": "uv", "args": ["run", "shop_server.py"] } } }
```

::: warning stdio server-এ `print` নয়
Client আর server ওই পথেই কথা বলে। একটি `print("started")` পুরো আলাপ ভেঙে দেয়। Log লিখুন stderr-এ, `logging` দিয়ে।
:::

## অচেনা server নেওয়ার আগে

MCP server মানে **অন্যের code, আপনার ক্ষমতা নিয়ে**।

- **কে লিখেছে?** Code পড়ুন, version আটকে রাখুন (`latest` নয়)।
- **কী কী পারে?** শুধু পড়া লাগলে লেখার tool বন্ধ করুন।
- **বর্ণনাও prompt।** খারাপ server-এর tool-বর্ণনায় লুকানো আদেশ থাকতে পারে, আর পরে চুপচাপ বদলেও যেতে পারে।
- **কোন চাবি?** ছোট ক্ষমতার আলাদা চাবি, আপনার মূলটি নয়।

## বলুন তো, MCP লাগবে?

আপনার একটিই app, তার জন্য তিনটি tool, আর কেউ ব্যবহার করবে না।

::: details উত্তর দেখুন
না। সোজা function-ই ভালো: এক process, সহজ পরীক্ষা, কম ভাঙার জায়গা। MCP কাজে লাগে যখন **একাধিক app** একই tool চায়, বা অন্যের তৈরি tool আপনি নিতে চান।
:::

## সাধারণ ভুল

**১. পুরো REST API-র ৮০টি endpoint হুবহু tool।** Model হারিয়ে যায়, আর সব বর্ণনাই প্রতি ডাকে token খায়। মানুষের **কাজ** ধরে ৫-৮টি বানান।

**২. পাঁচটি server সব সময় জোড়া।** যেটি লাগে শুধু সেটি।

**৩. MCP থাকলেই নিরাপদ ভাবা।** এটি তারের গড়ন, পাহারাদার নয়। অনুমতি আর সীমা আপনার।

## পাঁচ লাইনে সারাংশ

1. MCP: একবার লেখা, অনেক app-এ জোড়া।
2. Tools, resources, prompts।
3. নিজের computer-এ stdio, দূরে HTTP আর OAuth।
4. অচেনা server মানে অচেনা code।
5. এক app হলে সোজা function-ই যথেষ্ট।

## নিজেকে যাচাই করুন

**১. Tool আর resource, কোনটি কখন?**

::: details উত্তর
Tool: model ঠিক করে, মান লাগে, কাজ করে বা খোঁজে। Resource: ঠিকানা দিয়ে পড়া যায় এমন স্থির তথ্য, app বা মানুষ বেছে দেন।
:::

**২. দূরের MCP server-এ সবাই একই API key দিয়ে ঢুকছেন। সমস্যা?**

::: details উত্তর
কে কী করলেন আলাদা করা যায় না, আর সবাই সবার অর্ডার দেখেন। প্রতি মানুষের নিজের token, আর server-এ সেই পরিচয়ে অনুমতি।
:::

## হাতে-কলমে

Server-টিকে পরীক্ষা করুন যেমন অন্য code-কে করেন: একটি ঠিক ডাক, একটি না-থাকা অর্ডার।

::: details সমাধান
```python
async def check():
    async with Client(shop) as client:
        good = await client.call_tool("order_status", {"order_id": 1042})
        assert json.loads(good.content[0].text)["state"] == "on the way"
        missing = await client.call_tool("order_status", {"order_id": 5})
        assert "No order 5" in missing.content[0].text
        names = {t.name for t in (await client.list_tools()).tools}
        assert names == {"order_status", "delivery_fee"}, names
    return "all good"

print(asyncio.run(check()))
```

```text [আউটপুট]
all good
```

শেষ শর্তটি বেশ কাজের: কেউ ভুলে নতুন একটি বিপজ্জনক tool যোগ করলে test ভাঙবে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- USB-র উপমায় server আর client কে?
- stdio server-এ `print` নয় কেন?
- অচেনা server-এ কোন চারটি জিনিস দেখবেন?
