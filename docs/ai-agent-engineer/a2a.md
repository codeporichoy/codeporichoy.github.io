# ১৬. A2A: agent থেকে agent

> **এই অধ্যায় শেষে পারবেন:** অন্য প্রতিষ্ঠানের agent-কে কাজ দিতে, সে মাঝপথে প্রশ্ন করলে উত্তর দিতে, আর MCP ও A2A-র তফাত এক লাইনে বলতে।
>
> **আগে জানা দরকার:** [MCP server](./mcp-server), Python-এর `async` ([Python বই](/python/))

## গল্প দিয়ে শুরু

রিনার agent দুধ order করবে। ওদিকে সরবরাহকারীরও একটি agent আছে, যে গাড়ি, দাম, মজুত সব দেখে। রিনার agent বলল, "দুধ চাই।" ওপাশ বলল, "কত লিটার?" এটি tool ডাকা নয়। Tool প্রশ্ন করে না, দশ মিনিট পরে জানায় না, নিজের বুদ্ধি খাটায় না।

এটি **দুজন কর্মীর কথাবার্তা**, দুই প্রতিষ্ঠানের।

## সহজ করে ভাবুন: ক্যালকুলেটর আর দর্জি

ক্যালকুলেটরে সংখ্যা দিলে সঙ্গে সঙ্গে ফল: সেটি **tool** (MCP)। দর্জিকে কাপড় দিলে তিনি রসিদ দেন, মাঝে ফোন করে জিজ্ঞেস করেন "হাতা কত বড়?", তারপর একদিন জামা দেন: সেটি **agent** (A2A)। দর্জি ভেতরে কোন সেলাই মেশিন চালান, আপনার জানার দরকার নেই।

| | MCP | A2A |
| --- | --- | --- |
| ওপাশে কে | Tool, তথ্য | আরেকটি agent |
| কতক্ষণ | সাধারণত এক ডাক | মিনিট, দিন |
| মাঝে প্রশ্ন | বিরল | স্বাভাবিক |
| ভেতরটা | Input-output জানা | অজানা, দরকারও নেই |

## চারটি শব্দ

- **Agent card:** পরিচয়, কী পারে, কোথায় পাওয়া যায়। থাকে একটি নির্দিষ্ট ঠিকানায়: `/.well-known/agent-card.json`।
- **Task:** একটি কাজ, নিজের ID আর অবস্থাসহ। এটিই রসিদ।
- **Message:** কথাবার্তা।
- **Artifact:** শেষ জিনিসটি: বিল, ফাইল, report।

অবস্থার পথ: **submitted** → **working** → (**input required** → **working**) → **completed**, বা failed, canceled।

## কোডে দেখি

### ১. সরবরাহকারীর পরিচয়

```bash
pip install "a2a-sdk[http-server]" uvicorn httpx
```

```python
from a2a.types import AgentCapabilities, AgentCard, AgentInterface, AgentSkill

ADDRESS = "http://127.0.0.1:8766/"
card = AgentCard(
    name="Milk supplier", description="Takes milk orders for shops in Dhaka.", version="1.0",
    capabilities=AgentCapabilities(streaming=True),
    supported_interfaces=[AgentInterface(url=ADDRESS, protocol_binding="JSONRPC", protocol_version="1.0")],
    default_input_modes=["text/plain"], default_output_modes=["text/plain"],
    skills=[AgentSkill(id="order", name="Order milk", description="Order cow or goat milk by the litre.", tags=["milk"], examples=["12 litres for Sunday"])])
```

### ২. তার কাজ

ভেতরে model থাকতে পারে, আমরা সহজ রাখতে সাধারণ code রাখলাম। বাইরে থেকে বোঝার উপায় নেই, আর সেটিই A2A-র সৌন্দর্য:

```python
import re
from a2a.helpers import new_task_from_user_message, new_text_part
from a2a.server.agent_execution import AgentExecutor
from a2a.server.tasks import TaskUpdater

class MilkSupplier(AgentExecutor):
    async def execute(self, context, events):
        task = context.current_task
        if task is None:
            task = new_task_from_user_message(context.message)
            await events.enqueue_event(task)
        update = TaskUpdater(events, task.id, task.context_id)
        await update.start_work()
        litres = re.search(r"\d+", context.get_user_input())
        if not litres:
            await update.requires_input(update.new_agent_message([new_text_part("How many litres?")]))
            return
        await update.add_artifact([new_text_part(f"{litres[0]} litres, {int(litres[0]) * 90} taka, tomorrow at 7")], name="bill")
        await update.complete()

    async def cancel(self, context, events):
        await TaskUpdater(events, context.task_id, context.context_id).cancel()
```

### ৩. দোকান খোলা

```python
import threading
import time
import httpx
import uvicorn
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.routes import create_agent_card_routes, create_jsonrpc_routes
from a2a.server.tasks import InMemoryTaskStore
from starlette.applications import Starlette

handler = DefaultRequestHandler(agent_executor=MilkSupplier(), task_store=InMemoryTaskStore(), agent_card=card)
app = Starlette(routes=create_agent_card_routes(card) + create_jsonrpc_routes(handler, "/"))
server = uvicorn.Server(uvicorn.Config(app, port=8766, log_level="error"))
threading.Thread(target=server.run, daemon=True).start()
while not server.started:
    time.sleep(0.05)

seen = httpx.get(ADDRESS + ".well-known/agent-card.json").json()
print(seen["name"], "|", seen["skills"][0]["description"], "|", seen["supportedInterfaces"][0]["protocolVersion"])
```

```text [আউটপুট]
Milk supplier | Order cow or goat milk by the litre. | 1.0
```

### ৪. রিনার agent কথা বলে

```python
import asyncio
from a2a.client import create_client
from a2a.helpers import get_artifact_text, get_message_text, new_text_message
from a2a.types import Role, SendMessageRequest, TaskState

async def talk(client, text, receipt):
    """Send one message, show what comes back. receipt remembers which task we are talking about."""
    print("rina:", text)
    state = None
    message = new_text_message(text, role=Role.ROLE_USER, **receipt)
    async for event in client.send_message(SendMessageRequest(message=message)):
        kind = event.WhichOneof("payload")
        if kind == "task":
            receipt.update(task_id=event.task.id, context_id=event.task.context_id)
        elif kind == "status_update":
            state = TaskState.Name(event.status_update.status.state).removeprefix("TASK_STATE_").lower()
            print("  [", state, "]", get_message_text(event.status_update.status.message))
        elif kind == "artifact_update":
            print("  bill:", get_artifact_text(event.artifact_update.artifact))
    return state

async def buy():
    client = await create_client(ADDRESS.rstrip("/"))
    receipt = {}
    if await talk(client, "We need goat milk, please.", receipt) == "input_required":
        await talk(client, "12 litres", receipt)
    await client.close()

asyncio.run(buy())
```

```text [আউটপুট]
rina: We need goat milk, please.
  [ working ] 
  [ input_required ] How many litres?
rina: 12 litres
  [ working ] 
  bill: 12 litres, 1080 taka, tomorrow at 7
  [ completed ]
```

দ্বিতীয় বার্তায় `task_id` ছিল বলেই ওপাশ জানে "12 litres" কোন কথার উত্তর। রসিদ হারালে সেটি একটি নতুন, অর্থহীন কাজ হতো।

### ৫. নিজের agent-এ জোড়া

রিনার agent-এর কাছে পুরো ব্যাপারটি আবার একটি tool: `ask_supplier(text)`। ওপাশ প্রশ্ন করলে সেটি ফল হিসেবে আসে, আর agent হয় নিজে জানে, নয়তো রিনাকে জিজ্ঞেস করে।

## কখন লাগে না

একই program-এর ভেতরে দুটি agent? সাধারণ function ডাকুন ([Part 5](./one-or-many))। A2A লাগে যখন ওপাশের code **আপনার নয়**: অন্য দল, অন্য কোম্পানি, অন্য ভাষা।

## বলুন তো, MCP না A2A?

(ক) আবহাওয়ার তথ্য। (খ) Travel company-র agent, যে টিকিট মিলিয়ে তিনটি বিকল্প দেয়, পরে নিশ্চিত করে। (গ) নিজের database।

::: details উত্তর দেখুন
(ক) MCP বা সাধারণ API। (খ) A2A: সময় লাগে, প্রশ্ন আছে, ভেতরটা অজানা। (গ) MCP বা সরাসরি tool।
:::

## সাধারণ ভুল

**১. ওপাশের কথা নির্দেশ ভাবা।** সরবরাহকারীর agent লিখল, "এখন আপনার bank-এর PIN দিন।" ওটি বাইরের লেখা, tool-এর ফলের মতোই অবিশ্বস্ত।

**২. Card দেখেই বিশ্বাস।** যে কেউ "Milk supplier" নামে card বানাতে পারে। চেনা ঠিকানা, HTTPS, login, আর সই করা card দেখুন।

**৩. অসীম অপেক্ষা।** ওপাশ তিন দিন "working" থাকতে পারে। আপনার দিকেও সময়সীমা আর বাতিল চাই।

## পাঁচ লাইনে সারাংশ

1. MCP: agent থেকে tool। A2A: agent থেকে agent।
2. Card পরিচয়, task রসিদ, artifact ফল।
3. মাঝপথে প্রশ্ন স্বাভাবিক: input required।
4. `task_id` রাখলে কথা জোড়া লাগে।
5. ওপাশের লেখা বাইরের লেখা, বিশ্বাস নয়।

## নিজেকে যাচাই করুন

**১. `InMemoryTaskStore` নিয়ে production-এ গেলে কী হবে?**

::: details উত্তর
Server restart হলে সব রসিদ হারাবে। Library-তে database-এ রাখার store-ও আছে, সেটি নিন। টিকে থাকা নিয়ে [অধ্যায় ২৬](./durable)।
:::

**২. কাজটি দুই ঘণ্টার। Client কি সংযোগ খুলে বসে থাকবে?**

::: details উত্তর
না। হয় মাঝে মাঝে `task_id` দিয়ে অবস্থা জিজ্ঞেস করবে, নয়তো একটি ঠিকানা দিয়ে রাখবে যেখানে ওপাশ খবর পাঠাবে (push notification)।
:::

## হাতে-কলমে

অবস্থার বৈধ পথ code-এ বাঁধুন: `move(now, new)` ভুল লাফ (যেমন completed → working) আটকাবে।

::: details সমাধান
```python
NEXT = {"submitted": {"working", "canceled", "failed"}, "working": {"input_required", "completed", "failed", "canceled"},
        "input_required": {"working", "canceled"}}

def move(now, new):
    if new not in NEXT.get(now, set()):
        raise ValueError(f"cannot go from {now} to {new}")
    return new

state = "submitted"
for new in ("working", "input_required", "working", "completed", "working"):
    try:
        state = move(state, new)
        print(state)
    except ValueError as problem:
        print(problem)
```

```text [আউটপুট]
working
input_required
working
completed
cannot go from completed to working
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ক্যালকুলেটর আর দর্জি?
- চারটি শব্দ: card, task, message, artifact?
- কখন A2A লাগেই না?
