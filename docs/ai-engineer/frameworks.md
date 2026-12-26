# ৩৭. Framework: LangChain, LangGraph ও অন্যরা

> **এই অধ্যায় শেষে পারবেন:** কখন framework সময় বাঁচায় আর কখন বাধা, বুঝে বলতে, আর LangGraph দিয়ে থেমে-থেমে চলা একটি কাজ লিখতে।
>
> **আগে জানা দরকার:** [Agent loop](./agent-loop), [Workflow](./workflows)

## গল্প দিয়ে শুরু

চাকরির বিজ্ঞাপনে লেখা "LangChain জানতে হবে"। করিম দুই সপ্তাহ শুধু সেটিই শিখলেন। Interview-তে প্রশ্ন এলো, "ভেতরে কী হচ্ছে?" চুপ।

আপনি উল্টো পথে এসেছেন: loop, tool, memory, সব নিজের হাতে বানিয়েছেন। এখন framework মানে শুধু **নতুন নাম**।

## সহজ করে ভাবুন: তৈরি মসলা

তৈরি বিরিয়ানি মসলায় সময় বাঁচে। কিন্তু লবণ বেশি হলে কমানোর উপায় নেই, আর কী আছে জানতে packet পড়তে হয়। নিজে মসলা বানাতে জানলে দুটোই পারবেন: প্রতিদিন packet, অতিথি এলে নিজের।

## নাম মিলিয়ে নিন

| এই বইয়ে বানিয়েছেন | Framework-এ নাম |
| --- | --- |
| `ask`, `chat` | chat model |
| `search` | retriever |
| `TOOLS`, `run_tool` | tools, tool node |
| `run_agent` | agent, agent executor |
| `Notebook` | store, memory |
| `Desk.waiting` | interrupt, checkpoint |
| trace | tracing, spans |

## কে কোন কাজে

| Framework | এক কথায় | কখন ভাবুন |
| --- | --- | --- |
| **LangGraph** | কাজকে graph হিসেবে, প্রতি ধাপ সংরক্ষিত | লম্বা, থেমে-থেমে, মানুষের অনুমতিসহ |
| **LangChain** | অনেক provider আর উৎসের তৈরি সংযোগ | দ্রুত নমুনা, অনেক রকম জোড়া |
| **LlamaIndex** | Document আর RAG-কেন্দ্রিক | জটিল document |
| **Pydantic AI** | Type-ওয়ালা, হালকা | Python দল, structured output |
| Provider-এর **agent SDK** | ওই provider-এর সেরা সুবিধা | এক provider-এই থাকবেন |
| **কিছুই না** | এই বইয়ের code | সরল app, পুরো নিয়ন্ত্রণ |

## কোডে দেখি

### ১. LangGraph: refund, আবার

[আগের অধ্যায়](./workflows)-এর কাজটিই। `uv add langgraph`:

```python
from typing import TypedDict
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

class State(TypedDict, total=False):
    order_id: int
    taka: int
    approved: bool
    reply: str

def look_up(state):
    return {"taka": {1042: 120, 1050: 900}[state["order_id"]]}

def ask_human(state):
    answer = interrupt({"question": f"Send {state['taka']} taka back for {state['order_id']}?"})
    return {"approved": answer == "yes"}

def pay(state):
    return {"reply": f"{state['taka']} taka is on its way back."}

def refuse(state):
    return {"reply": "Sorry, we cannot refund this order."}

graph = StateGraph(State)
for step in (look_up, ask_human, pay, refuse):
    graph.add_node(step)
graph.add_edge(START, "look_up")
graph.add_conditional_edges("look_up", lambda s: "ask_human" if s["taka"] > 500 else "pay", ["ask_human", "pay"])
graph.add_conditional_edges("ask_human", lambda s: "pay" if s["approved"] else "refuse", ["pay", "refuse"])
graph.add_edge("pay", END)
graph.add_edge("refuse", END)
app = graph.compile(checkpointer=InMemorySaver())

small = {"configurable": {"thread_id": "a"}}
print(app.invoke({"order_id": 1042}, small)["reply"])

big = {"configurable": {"thread_id": "b"}}
waiting = app.invoke({"order_id": 1050}, big)
print("stopped at:", app.get_state(big).next, waiting["__interrupt__"][0].value)
print(app.invoke(Command(resume="yes"), big)["reply"])
```

```text [আউটপুট]
120 taka is on its way back.
stopped at: ('ask_human',) {'question': 'Send 900 taka back for 1050?'}
900 taka is on its way back.
```

`interrupt`-এ এসে কাজ **জমে** গেল, আর `resume` দিয়ে ঠিক সেখান থেকে চলল। আসল app-এ `InMemorySaver`-এর জায়গায় PostgreSQL-এর checkpointer দিন, তাহলে মাঝখানে তিন দিন আর একটি server restart গেলেও সমস্যা নেই। **এটিই** LangGraph নেওয়ার আসল কারণ।

::: warning Resume-এ ধাপটি শুরু থেকে চলে
`ask_human` আবার **প্রথম লাইন থেকে** চলে, `interrupt` এবার উত্তরটি ফেরত দেয়। তাই `interrupt`-এর আগে, একই ধাপে, email পাঠানোর মতো কাজ রাখবেন না। দুবার যাবে।
:::

### ২. LangChain দিয়ে নিজের model

```python
from langchain_openai import ChatOpenAI

model = ChatOpenAI(model="qwen3.5:4b", base_url="http://localhost:11434/v1", api_key="ollama", temperature=0, seed=1, reasoning_effort="none")
print(model.invoke("Say good morning to Mitu in Bangla. Only the greeting.").content)
```

```text [নমুনা আউটপুট]
সুন্দর সকাল, মিটু!
```

("শুভ সকাল, মিতু" হলে ঠিক হতো। ছোট model বাংলায় এমনই, framework তা সারায় না।) একটি ডাকের জন্য এতটুকু লাভ নেই, `ask` একই কাজ করে। লাভ তখন, যখন তৈরি সংযোগ বা LangGraph-এর streaming লাগে।

## নেবেন কি নেবেন না: চারটি প্রশ্ন

1. এটি ছাড়া কত লাইন লাগত? ৫০-এর কম হলে নিজে লিখুন।
2. শেষ prompt-টি **হুবহু** দেখতে পাচ্ছি তো? না পেলে নেবেন না।
3. ভুল হলে ভেতরে ঢুকে পড়া যায়?
4. বাদ দিতে হলে কতটা বদলাতে হবে? নিজের code আর framework-এর মাঝে পাতলা একটি স্তর রাখুন।

## বলুন তো, নেবেন?

"FAQ bot, এক provider, এক খোঁজা, এক উত্তর।" আর "ঋণের আবেদন: ৮ ধাপ, দুই জায়গায় মানুষের অনুমতি, চলে তিন দিন ধরে।"

::: details উত্তর দেখুন
প্রথমটি: না, ৩০ লাইন। দ্বিতীয়টি: LangGraph (বা Temporal-এর মতো durable workflow engine) ভাবার মতো, কারণ থেমে থাকা আর ফিরে আসা নিজে ঠিকমতো বানানো কঠিন।
:::

## সাধারণ ভুল

**১. Framework শেখাকে AI শেখা ভাবা।** নাম বদলায় প্রতি বছর, loop বদলায় না।

**২. পুরোনো লেখা copy করা।** এসব library দ্রুত বদলায়। Version আটকে রাখুন, আর চলতি docs দেখুন, দুই বছর আগের ব্লগ নয়।

**৩. তিন framework একসাথে।** প্রতিটির নিজের "message" ধরন। বদলাতে বদলাতেই দিন শেষ।

## পাঁচ লাইনে সারাংশ

1. আগে নিজে বানিয়ে বুঝুন, তারপর framework।
2. LangGraph: থামা, জমা রাখা, আবার চলা।
3. ৫০ লাইনের কম হলে নিজের code।
4. শেষ prompt দেখা না গেলে নেবেন না।
5. মাঝে পাতলা একটি স্তর।

## নিজেকে যাচাই করুন

**১. Interview: "LangChain জানেন?"**

::: details উত্তর
"হ্যাঁ, আর তার ভেতরে কী হয় সেটিও। এখানে LangGraph নিয়েছি কারণ মানুষের অনুমতির জন্য কাজ থামাতে হয়; বাকিটা সোজা SDK, কারণ..."। কারণসহ বাছা দেখানোই আসল উত্তর।
:::

**২. Provider বদলানোর ভয়ে framework নেবেন?**

::: details উত্তর
শুধু সে জন্য নয়। একটি ছোট `llm.py` (আমাদের যেমন), বা একটি gateway-ই যথেষ্ট। Prompt আর eval বদলানোই আসল খাটুনি, সেটি কোনো framework করে দেয় না।
:::

## হাতে-কলমে

Framework ছাড়াই checkpoint বানান: প্রতি ধাপের পরে অবস্থা JSON-এ, আর crash-এর পরে সেখান থেকেই শুরু।

::: details সমাধান
```python
import json
from pathlib import Path

def run(steps, state, saved):
    at = 0
    if saved.exists():
        at, state = json.loads(saved.read_text())
        print("  continue from step", at)
    for number in range(at, len(steps)):
        state = steps[number](state)
        saved.write_text(json.dumps([number + 1, state]))
        print("  did", steps[number].__name__)
    return state

power = {"on": False}
def read(state): return state | {"taka": 900}
def write_letter(state):
    if not power["on"]:
        raise RuntimeError("power cut")
    return state | {"letter": "ready"}

saved = Path("job.json")
try:
    run([read, write_letter], {"order": 1050}, saved)
except RuntimeError as problem:
    print(problem)
power["on"] = True
print(run([read, write_letter], {}, saved))
```

```text [আউটপুট]
  did read
power cut
  continue from step 1
  did write_letter
{'order': 1050, 'taka': 900, 'letter': 'ready'}
```

দ্বিতীয়বার `read` আর চলেনি। LangGraph-এর হৃদয় এটুকুই, বাকিটা অনেক যত্ন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- নেওয়ার আগে চারটি প্রশ্ন?
- `interrupt`-এর আগে email পাঠাবেন না কেন?
- LangGraph-এর আসল লাভ কোথায়?
