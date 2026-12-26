# ৪২. Agent-কে service বানানো

> **এই অধ্যায় শেষে পারবেন:** এমন একটি API বানাতে যা agent চালু করে, ধাপে ধাপে কী হচ্ছে জানায়, লাইন কেটে গেলে যেখানে থেমেছিল সেখান থেকে ধরে, আর চাইলে থামে।
>
> **আগে জানা দরকার:** [পেছনে চলা agent](./background), [খরচ ও গতি](./cost-speed)। FastAPI-র মূল কথা [AI Engineer বইয়ের API অধ্যায়ে](/ai-engineer/api)।

## গল্প দিয়ে শুরু

মিতু ট্রেনে বসে লিখলেন, "আমার কেক ভাঙা, টাকা ফেরত চাই।" পর্দায় একটি চাকা ঘুরছে। সুড়ঙ্গে ঢুকতেই লাইন গেল। বেরিয়ে দেখেন, "Error"। আবার চাপলেন।

পেছনে প্রথম agent-টি কিন্তু চলছিলই। এবার দ্বিতীয়টিও চলছে। দুজন মিলে একই কেকের টাকা ফেরত দিতে ব্যস্ত।

## সহজ করে ভাবুন: রসিদ আর ঘোষণার খাতা

ডাক্তারখানায় আপনি ফোন ধরে দাঁড়িয়ে থাকেন না। একটি **রসিদ** পান, নম্বর ১৭। দেয়ালের খাতায় লেখা হতে থাকে: "১৭: রক্ত নেওয়া হলো", "১৭: পরীক্ষা চলছে", "১৭: ফল তৈরি"। বাইরে চা খেয়ে এসে খাতা দেখুন, কিছুই হারায়নি। আবার গেলেও একই রসিদ।

**কাজ চলা আর কাজ দেখা, দুটি আলাদা জিনিস।** Service বানানোর পুরো কৌশল এই এক বাক্যে।

## কোডে দেখি

### ১. ঘোষণার খাতা

```python [events.py]
import json
import sqlite3
import threading

class Events:
    """Everything a run tells the outside, numbered, so that a reader can leave and come back."""

    def __init__(self, path=":memory:"):
        self.db, self.lock = sqlite3.connect(path, check_same_thread=False, isolation_level=None), threading.Lock()
        self.db.execute("CREATE TABLE IF NOT EXISTS events (run TEXT, n INTEGER, kind TEXT, data TEXT, PRIMARY KEY (run, n))")

    def add(self, run, kind, data):
        with self.lock:
            self.db.execute("INSERT INTO events SELECT ?, COALESCE(MAX(n), 0) + 1, ?, ? FROM events WHERE run = ?", (run, kind, json.dumps(data, ensure_ascii=False), run))

    def after(self, run, n):
        with self.lock:
            return self.db.execute("SELECT n, kind, data FROM events WHERE run = ? AND n > ? ORDER BY n", (run, n)).fetchall()
```

### ২. চারটি দরজা

```python [service.py]
import asyncio
import threading
import uuid
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from agent import run
from events import Events

WORDS = {"my_orders": "আপনার অর্ডার দেখছি", "refund": "টাকা ফেরতের ব্যবস্থা করছি"}
LAST = {"done", "stopped", "failed"}

class Stopped(Exception):
    pass

class Say(BaseModel):
    text: str = Field(min_length=1, max_length=2000)

def make_app(model, tools_for, who):
    """who is a FastAPI dependency that turns the sign-in into a person. tools_for(person) gives tools for that person only."""
    app, events, runs, keys, lock = FastAPI(), Events(), {}, {}, threading.Lock()

    def work(number, person, text):
        stop = runs[number]["stop"]

        def careful(messages, **options):
            if stop.is_set():                                   # between two steps, never in the middle of one
                raise Stopped
            return model(messages, **options)

        def tell(name, arguments):
            events.add(number, "step", WORDS.get(name, "কাজ করছি"))   # friendly words, not raw arguments
            return None

        try:
            result = run(text, tools_for(person), model=careful, guard=tell)
            events.add(number, "done", result.answer or f"শেষ করতে পারিনি ({result.stopped})")
        except Stopped:
            events.add(number, "stopped", "আপনার কথায় থামলাম")
        except Exception as problem:
            print("run failed:", type(problem).__name__)        # the details go to our log, not to the guest
            events.add(number, "failed", "কিছু একটা ভুল হয়েছে, আবার চেষ্টা করুন")
        finally:
            runs[number]["active"] = False

    def mine(number: str, person: str = Depends(who)):
        if number not in runs or runs[number]["person"] != person:
            raise HTTPException(404, "no such run")             # the same answer for "not there" and "not yours"
        return number

    @app.post("/runs", status_code=202)
    def start(say: Say, person: str = Depends(who), idempotency_key: str = Header()):
        with lock:
            if (person, idempotency_key) in keys:
                return {"run": keys[person, idempotency_key]}
            if any(one["person"] == person and one["active"] for one in runs.values()):
                raise HTTPException(409, "one run at a time")
            number = keys[person, idempotency_key] = uuid.uuid4().hex
            runs[number] = {"person": person, "active": True, "stop": threading.Event()}
        threading.Thread(target=work, args=(number, person, say.text), daemon=True).start()
        return {"run": number}

    @app.get("/runs/{number}/events")
    async def watch(number: str = Depends(mine), last_event_id: int = Header(0)):
        async def stream():
            seen = last_event_id
            while True:
                for seen, kind, data in events.after(number, seen):
                    yield f"id: {seen}\nevent: {kind}\ndata: {data}\n\n"
                    if kind in LAST:
                        return
                await asyncio.sleep(0.05)
        return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})

    @app.post("/runs/{number}/stop", status_code=202)
    def stop(number: str = Depends(mine)):
        runs[number]["stop"].set()
        return {"stopping": True}

    return app
```

| দরজা | কাজ |
| --- | --- |
| `POST /runs` | শুরু করে, সঙ্গে সঙ্গে রসিদ |
| `GET /runs/{number}/events` | যা যা হলো, শুরু থেকে বা মাঝখান থেকে |
| `POST /runs/{number}/stop` | পরের ধাপের আগে থামে |
| `who` | কে ডাকছেন, সবার আগে |

### ৩. চালিয়ে দেখি

```python
from fastapi import Header, HTTPException
from fastapi.testclient import TestClient
from script import script
from service import make_app
from toolkit import tool

DOOR = {"key-of-mitu": "mitu", "key-of-karim": "karim"}

def who(authorization: str = Header()):
    person = DOOR.get(authorization.removeprefix("Bearer "))
    if not person:
        raise HTTPException(401, "sign in first")
    return person

REFUNDS = []

def tools_for(person):
    @tool
    def my_orders() -> dict:
        """Your orders."""
        return {"1042": "lemon cake"}

    @tool
    def refund(order_id: int) -> str:
        """Give the money back."""
        REFUNDS.append((person, order_id))
        return "done"
    return [my_orders, refund]

model = script(("my_orders", {}), ("refund", {"order_id": 1042}), "১০৪২ নম্বরের টাকা ফেরত দেওয়া হয়েছে।")
guest = TestClient(make_app(model, tools_for, who), headers={"Authorization": "Bearer key-of-mitu"})

first = guest.post("/runs", json={"text": "আমার কেক ভাঙা"}, headers={"Idempotency-Key": "press-1"})
again = guest.post("/runs", json={"text": "আমার কেক ভাঙা"}, headers={"Idempotency-Key": "press-1"})
number = first.json()["run"]
print(first.status_code, "same receipt:", again.json()["run"] == number)
print(guest.get(f"/runs/{number}/events").text)
print("refunds:", REFUNDS)
```

```text [আউটপুট]
202 same receipt: True
id: 1
event: step
data: "আপনার অর্ডার দেখছি"

id: 2
event: step
data: "টাকা ফেরতের ব্যবস্থা করছি"

id: 3
event: done
data: "১০৪২ নম্বরের টাকা ফেরত দেওয়া হয়েছে।"


refunds: [('mitu', 1042)]
```

দুবার চাপা, একটি রসিদ, একবার ফেরত। চাবিটি (`press-1`) বানায় browser, বোতাম চাপার **আগে**, আর আবার চেষ্টায় একই চাবি পাঠায়।

### ৪. সুড়ঙ্গ থেকে বেরিয়ে

Browser মনে রাখে শেষ কোন `id` পেয়েছিল। ফিরে এসে সেটি বলে, বাকিটা পায়:

```python
back = guest.get(f"/runs/{number}/events", headers={"Last-Event-ID": "2"})
print(back.text)
karim = {"Authorization": "Bearer key-of-karim"}
print("karim looks:", guest.get(f"/runs/{number}/events", headers=karim).status_code, "| stranger:", guest.get(f"/runs/{number}/events", headers={"Authorization": "x"}).status_code)
```

```text [আউটপুট]
id: 3
event: done
data: "১০৪২ নম্বরের টাকা ফেরত দেওয়া হয়েছে।"


karim looks: 404 | stranger: 401
```

Browser-এর নিজের `EventSource` এই ফেরা নিজেই করে, তবে তাতে `Authorization` header দেওয়া যায় না। তখন cookie, বা `fetch` দিয়ে নিজে পড়া।

### ৫. থামানো

```python
import threading

gate = threading.Event()

def slow(messages):
    gate.wait(5)                          # a long thought
    return ("my_orders", {})

REFUNDS.clear()
guest = TestClient(make_app(script(slow, ("refund", {"order_id": 1042}), "never"), tools_for, who), headers={"Authorization": "Bearer key-of-mitu"})
number = guest.post("/runs", json={"text": "টাকা ফেরত দিন"}, headers={"Idempotency-Key": "press-2"}).json()["run"]
print("a second run meanwhile:", guest.post("/runs", json={"text": "আরেকটা কথা"}, headers={"Idempotency-Key": "press-3"}).status_code)
print("stop:", guest.post(f"/runs/{number}/stop").json())
gate.set()
print(guest.get(f"/runs/{number}/events").text)
print("refunds:", REFUNDS)
```

```text [আউটপুট]
a second run meanwhile: 409
stop: {'stopping': True}
id: 1
event: step
data: "আপনার অর্ডার দেখছি"

id: 2
event: stopped
data: "আপনার কথায় থামলাম"


refunds: []
```

যে ধাপ শুরু হয়ে গিয়েছিল (অর্ডার দেখা), সেটি শেষ হলো। তারপর থামল, টাকা ফেরতের আগেই। "থামুন" মানে "যা হয়েছে মুছুন" নয়, সেটি পর্দায় লিখে দিন।

## আসল service-এ যা বদলাবে

এই নমুনায় `runs` থাকে memory-তে, আর কাজ চলে একই process-এ। Deploy হলে চলন্ত কাজ মরে যায়। আসলে:

- কাজ যায় [অধ্যায় ২৮](./background)-এর `Jobs`-এর মতো queue-তে, চালায় আলাদা worker
- `runs`, `keys`, `events` সবাই এক database-এ, যাতে যেকোনো server উত্তর দিতে পারে
- Worker বন্ধ হওয়ার আগে নতুন কাজ নেয় না, হাতেরটি শেষ করে বা [লিখে রেখে](./durable) ছাড়ে
- Proxy-তে buffering বন্ধ, নইলে সব ঘটনা একসাথে শেষে পৌঁছায়। আর ১৫ সেকেন্ড পরপর একটি ফাঁকা মন্তব্য (`: ping`), যাতে লাইন কেটে না দেয়

## বলুন তো, tab বন্ধ করলে?

মিতু tab বন্ধ করে দিলেন। Agent থামবে?

::: details উত্তর দেখুন
এই নকশায় না, আর সাধারণত সেটিই চাই: কাজ দেখা বন্ধ হয়েছে, কাজ নয়। থামাতে `stop` লাগবে। তবে শুধু গল্প করার chatbot-এ, যার কোনো ফল জমা থাকে না, দর্শক না থাকলে থামানোই সাশ্রয়ী।
:::

## সাধারণ ভুল

**১. এক HTTP অনুরোধে পুরো agent চালানো।** ৩০ বা ৬০ সেকেন্ডে কোনো proxy লাইন কাটবেই, আর browser আবার পাঠাবে।

**২. কাঁচা ধাপ দেখানো।** `refund {"order_id": 1042, "internal_note": ...}` গ্রাহকের জন্য নয়। বন্ধু-ভাষায় এক লাইন, বাকিটা নিজের trace-এ।

**৩. Run-এর নম্বর জানলেই দেখতে দেওয়া।** লম্বা এলোমেলো নম্বরও log-এ, link-এ ফাঁস হয়। প্রতিবার মালিক মেলান।

## পাঁচ লাইনে সারাংশ

1. কাজ চলা আর কাজ দেখা আলাদা।
2. শুরুতেই রসিদ, একই চাবিতে একই রসিদ।
3. ঘটনা নম্বর দিয়ে জমা, তাই মাঝখান থেকে ধরা যায়।
4. থামা হয় দুই ধাপের মাঝে।
5. প্রতিটি দরজায় মালিক মেলান।

## নিজেকে যাচাই করুন

**১. `mine` কেন ৪০৩ না দিয়ে ৪০৪ দেয়?**

::: details উত্তর
৪০৩ বলত, "এই run আছে, তবে আপনার নয়"। সেটুকুও তথ্য। দুই ক্ষেত্রে একই উত্তর দিলে কিছু জানা যায় না।
:::

**২. একজনের একসাথে একটি run কেন?**

::: details উত্তর
দুটি run একই অর্ডারে হাত দিতে পারে, আর একজনই সব জায়গা দখল করতে পারেন। আলাদা আলাদা কাজের পণ্যে সীমাটি বাড়িয়ে ২ বা ৩ করা যায়, তবে একই আলোচনায় একটিই।
:::

## হাতে-কলমে

মানুষের অনুমতি লাগলে ঘটনা হোক `"ask"`, আর stream সেখানেই শেষ হোক, কারণ উত্তর আসতে এক ঘণ্টাও লাগতে পারে। Browser-এর দিকটি লিখুন: `read(lines)` SSE লেখা থেকে `(kind, data)` তালিকা বানায়, আর `next_move` বলে এবার কী দেখাবে।

::: details সমাধান
```python
import json

def read(text):
    found = []
    for block in text.strip().split("\n\n"):
        fields = dict(line.split(": ", 1) for line in block.splitlines() if not line.startswith(":"))
        if fields:
            found.append((fields["event"], json.loads(fields["data"])))
    return found

def next_move(events):
    kind, data = events[-1]
    return {"ask": f"show yes and no buttons for: {data}", "step": "connect again", "done": "show the answer", "stopped": "show a start button", "failed": "show a try again button"}[kind]

text = 'id: 1\nevent: step\ndata: "looking"\n\n: ping\n\nid: 2\nevent: ask\ndata: "Refund 900 taka?"\n\n'
print(read(text))
print(next_move(read(text)))
print(next_move(read(text)[:1]))
```

```text [আউটপুট]
[('step', 'looking'), ('ask', 'Refund 900 taka?')]
show yes and no buttons for: Refund 900 taka?
connect again
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রসিদ আর ঘোষণার খাতা কোন দুটি জিনিস?
- `Last-Event-ID` কী কাজে লাগে?
- "থামুন" ঠিক কখন কাজ করে?
