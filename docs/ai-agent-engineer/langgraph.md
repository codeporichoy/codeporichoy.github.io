# ২৫. LangGraph: থামা ও আবার চলা

> **এই অধ্যায় শেষে পারবেন:** নিজের বানানো graph-টি LangGraph-এ লিখতে, database-এ জমা রাখতে, মানুষের জন্য থামাতে, আর পেছনের কোনো ধাপে ফিরে অন্য পথে চালাতে।
>
> **আগে জানা দরকার:** [নিজের ছোট graph](./own-graph)

## গল্প দিয়ে শুরু

করিমের `graph.py` চলছে। তারপর চাহিদা এলো: জমা রাখতে হবে database-এ, দুটি শাখা একসাথে চলবে, এক ধাপ ব্যর্থ হলে শুধু সেটিই আবার, আর "গতকাল তৃতীয় ধাপে কী ছিল" দেখতে হবে। করিম লিখতে বসলেন।

মিতু বললেন, "ঠিক এগুলোই তো LangGraph-এ আছে।" করিম দেখলেন, আছে, আর ছয় মাসের ছোটখাটো bug-ও অন্যরা আগেই ধরেছেন।

**নিজে একবার বানানো থাকলে library বেছে নেওয়া যায় বুঝে, ভয়ে নয়।**

## নাম মিলিয়ে নিন

| আমাদের | LangGraph |
| --- | --- |
| `Graph("read")` | `StateGraph(State)`, `START` |
| node ফেরায় বদলটুকু | একই |
| label দিয়ে তীর | `add_conditional_edges`, বা `Command(goto=...)` |
| `{"wait": ...}` | `interrupt(...)` |
| JSON করে জমা | checkpointer |
| কোন খেলাটি | `thread_id` |

## কোডে দেখি

### ১. একই refund

```bash
pip install langgraph langgraph-checkpoint-sqlite
```

```python
from typing import TypedDict
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

class State(TypedDict, total=False):
    order_id: int
    why: str
    taka: int
    decision: str
    paid: int
    answer: str

ORDERS, PAID = {1042: 120, 1050: 900}, []

def read(state):
    return {"taka": ORDERS[state["order_id"]]}

def judge(state):
    if state["why"] != "broken":
        return {"decision": "no"}
    return {"decision": "ask" if state["taka"] > 500 else "yes"}

def ask_rina(state):
    reply = interrupt({"question": f"Give {state['taka']} taka back for order {state['order_id']}?", "options": ["yes", "no"]})
    return {"decision": reply}

def pay(state):
    PAID.append((state["order_id"], state["taka"]))
    return {"paid": state["taka"], "answer": f"Sorry! {state['taka']} taka is on its way back."}

def refuse(state):
    return {"answer": "Sorry, we cannot refund this order."}

def build(saver):
    graph = StateGraph(State)
    for node in (read, judge, ask_rina, pay, refuse):
        graph.add_node(node.__name__, node)
    graph.add_edge(START, "read")
    graph.add_edge("read", "judge")
    ways = {"yes": "pay", "no": "refuse", "ask": "ask_rina"}
    graph.add_conditional_edges("judge", lambda state: state["decision"], ways)
    graph.add_conditional_edges("ask_rina", lambda state: state["decision"], {"yes": "pay", "no": "refuse"})
    graph.add_edge("pay", END)
    graph.add_edge("refuse", END)
    return graph.compile(checkpointer=saver)
```

### ২. থামা, program বন্ধ, পরদিন চলা

```python
def thread(name):
    return {"configurable": {"thread_id": name}}

with SqliteSaver.from_conn_string("refunds.db") as saver:
    app = build(saver)
    small = app.invoke({"order_id": 1042, "why": "broken"}, thread("mitu-1"))
    big = app.invoke({"order_id": 1050, "why": "broken"}, thread("karim-1"))
    print("small:", small["answer"])
    print("big waits:", big["__interrupt__"][0].value)

# the program ended here. Another program, the next day:
with SqliteSaver.from_conn_string("refunds.db") as saver:
    app = build(saver)
    print("where:", app.get_state(thread("karim-1")).next)
    done = app.invoke(Command(resume="yes"), thread("karim-1"))
    print("big:", done["answer"], PAID)
```

```text [আউটপুট]
small: Sorry! 120 taka is on its way back.
big waits: {'question': 'Give 900 taka back for order 1050?', 'options': ['yes', 'no']}
where: ('ask_rina',)
big: Sorry! 900 taka is on its way back. [(1042, 120), (1050, 900)]
```

`thread_id` হলো কোন খেলার ছক। ভুল নাম দিলে নতুন খেলা শুরু হয়, তাই এটি অর্ডার বা আলোচনার ID থেকে বানান।

::: warning interrupt-এর আগের code আবার চলে
আবার চালু হলে `ask_rina` node-টি **শুরু থেকে** চলে, `interrupt` এবার উত্তরটি ফেরত দেয়। তাই `interrupt`-এর আগে email পাঠালে সেটি দুবার যাবে। পাঠানোর কাজ আলাদা node-এ রাখুন।
:::

### ৩. পেছনে ফেরা

প্রতিটি ধাপ জমা আছে। তাই "যদি Rina না বলতেন" চালিয়ে দেখা যায়, আসলটি না ছুঁয়ে:

```python
with SqliteSaver.from_conn_string("refunds.db") as saver:
    app = build(saver)
    history = list(app.get_state_history(thread("karim-1")))
    for snapshot in reversed(history):
        print(snapshot.metadata["step"], snapshot.next, {key: value for key, value in snapshot.values.items() if key in ("decision", "paid")})
    before = next(snapshot for snapshot in history if snapshot.next == ("judge",))
    other = app.update_state(before.config, {"why": "changed mind"})
    print("what if:", app.invoke(None, other)["answer"])
```

```text [আউটপুট]
-1 ('__start__',) {}
0 ('read',) {}
1 ('judge',) {}
2 ('ask_rina',) {'decision': 'ask'}
3 ('pay',) {'decision': 'yes'}
4 () {'decision': 'yes', 'paid': 900}
what if: Sorry, we cannot refund this order.
```

ভুল খোঁজার জন্য এটি অমূল্য: যে ধাপে ভুল হয়েছে, ঠিক তার আগের অবস্থা থেকে বারবার চালানো যায়।

### ৪. এক node ব্যর্থ হলে

```python
from langgraph.types import RetryPolicy

tries = []

def shaky(state):
    tries.append(1)
    if len(tries) < 3:
        raise ConnectionError("network")
    return {"answer": f"ok after {len(tries)} tries"}

graph = StateGraph(State)
graph.add_node("shaky", shaky, retry_policy=RetryPolicy(max_attempts=4, initial_interval=0.01))
graph.add_edge(START, "shaky")
graph.add_edge("shaky", END)
print(graph.compile().invoke({}))
```

```text [আউটপুট]
{'answer': 'ok after 3 tries'}
```

## নেবেন কি?

| আপনার আছে | পরামর্শ |
| --- | --- |
| তিন-চার ধাপ, থামা নেই | সাধারণ function, graph-ও লাগে না |
| থামা, শাখা, জমা রাখা চাই | LangGraph, বা সমমানের কিছু |
| আগে থেকেই Temporal-এর মতো workflow engine | সেটিই ব্যবহার করুন, model-ডাক একটি ধাপ |
| শুধু tool-সহ একটি loop | [আপনার ৪০ লাইন](./the-loop) |

## বলুন তো, কী হবে?

দুজন manager একসাথে "yes" চাপলেন, দুটি program একই `thread_id`-তে `resume` পাঠাল।

::: details উত্তর দেখুন
দুটিই যদি একই মুহূর্তে জমা অবস্থা পড়ে, দুটিই `pay` চালাতে পারে। Library আপনার হয়ে সব দৌড়াদৌড়ি ঠেকায় না। `pay`-এর ভেতরে একবারই-ঘটার চাবি (order ধরে) চাই, আর একই thread-এ একবারে একজন।
:::

## সাধারণ ভুল

**১. `MemorySaver` নিয়ে production।** নামটি বলেই দেয়, restart-এ সব যায়। SQLite একজনের জন্য, দলের জন্য PostgreSQL-এর saver।

**২. State-এর গড়ন বদলে পুরোনো thread চালানো।** থেমে থাকা কাজগুলো পুরোনো গড়নের। নতুন ঘর ঐচ্ছিক রাখুন (`state.get`), বা পুরোনোগুলো শেষ হতে দিন।

**৩. Checkpoint-এ গোপন তথ্য।** State পুরোটাই database-এ লেখা হয়, বহু কপি। চাবি বা card নম্বর state-এ নয়।

## পাঁচ লাইনে সারাংশ

1. LangGraph চেনা জিনিসের নতুন নাম।
2. Checkpointer + `thread_id` = থামা ও ফেরা।
3. `interrupt`-এর আগের code আবার চলে।
4. পেছনের ধাপ থেকে "যদি এমন হতো" চালানো যায়।
5. একবারই-ঘটার দায় আপনার।

## নিজেকে যাচাই করুন

**১. `interrupt` দিয়ে থামা আর `input()` দিয়ে অপেক্ষার তফাত?**

::: details উত্তর
`input()`-এ program বেঁচে থেকে বসে থাকে, restart হলে শেষ। `interrupt`-এ অবস্থা জমা রেখে program **ছেড়ে দেয়**। তিন দিন পর অন্য server-এও চলতে পারে।
:::

**২. `invoke(None, config)` মানে কী?**

::: details উত্তর
নতুন input নেই, জমা অবস্থা থেকে এগোও। আমরা `update_state`-এর পর তা-ই করেছি।
:::

## হাতে-কলমে

সব থেমে থাকা কাজের তালিকা বানান: `waiting(app, names)` প্রতিটি thread-এর প্রশ্নটি দেয়, আর শেষ হওয়াগুলো বাদ।

::: details সমাধান
```python
def waiting(app, names):
    rows = {}
    for name in names:
        for task in app.get_state(thread(name)).tasks:
            for stop in task.interrupts:
                rows[name] = stop.value["question"]
    return rows

with SqliteSaver.from_conn_string("refunds.db") as saver:
    app = build(saver)
    app.invoke({"order_id": 1050, "why": "broken"}, thread("mama-1"))
    print(waiting(app, ["mitu-1", "mama-1"]))
```

```text [আউটপুট]
{'mama-1': 'Give 900 taka back for order 1050?'}
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- আমাদের পাঁচ জিনিসের LangGraph নাম?
- `interrupt`-এর ফাঁদ?
- কখন graph library নেবেন না?
