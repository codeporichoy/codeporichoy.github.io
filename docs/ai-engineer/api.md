# ৩৮. AI API: FastAPI ও SSE

> **এই অধ্যায় শেষে পারবেন:** সহকারীকে একটি web API বানাতে, যেখানে উত্তর লিখতে লিখতে পৌঁছায়, গ্রাহক চলে গেলে কাজ থামে, আর একজন সবার জায়গা নিতে পারেন না।
>
> **আগে জানা দরকার:** [Streaming](./streaming), [প্রথম RAG](./rag)

## গল্প দিয়ে শুরু

করিমের terminal-এ সব চলছে। রিনা বললেন, "আমার website-এ বসাও।" করিম বসালেন। ১১ সেকেন্ড সাদা পর্দা, তারপর পুরো উত্তর একসাথে। অর্ধেক গ্রাহক তার আগেই চলে গেছেন, আর তাঁদের উত্তরও **শেষ পর্যন্ত লেখা হয়েছে**, টাকা খরচ করে।

## সহজ করে ভাবুন: ডাকপিয়ন আর বেতার

সাধারণ HTTP হলো চিঠি: পুরোটা লেখা হলে তবে আসে। **SSE** (Server-Sent Events) হলো বেতারের ধারাভাষ্য: একটি সংযোগ খোলা থাকে, খবর আসতে থাকে। Chat-এর উত্তরের জন্য এটুকুই যথেষ্ট। WebSocket লাগে দুই দিকেই একসাথে কথা চললে, যেমন [voice](/voice-ai-engineer/)।

SSE দেখতে খুব সরল, প্রতিটি খবরের শেষে একটি খালি লাইন:

```text
event: piece
data: {"text": "We close"}

event: done
data: {"pages": ["hours"]}
```

## কোডে দেখি

### ১. Server

`uv add "fastapi[standard]"`। নতুন FastAPI-তে SSE-র তৈরি সুবিধা আছে (`fastapi.sse`)। ভেতরে কী যায় দেখতে এখানে event-গুলো নিজে লিখছি:

```python [shop_api.py]
import asyncio
import json
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

class Question(BaseModel):
    text: str = Field(min_length=1, max_length=2_000)

USERS = {"key-mitu": "mitu", "key-karim": "karim"}      # in a real app: a table with hashed keys
closed_early = []

def who(authorization: str = Header(default="")):
    user = USERS.get(authorization.removeprefix("Bearer "))
    if not user:
        raise HTTPException(401, "Please log in.")
    return user

async def write_answer(text):
    """Stands for the model. The real one: async for chunk in await client.chat.completions.create(stream=True, ...)"""
    if "break" in text:
        yield "We are "
        raise ConnectionError("model is gone")
    for word in "We close at 9 at night, except on Friday .".split():
        await asyncio.sleep(0.02)
        yield word + " "

def event(name, **data):
    return f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

app = FastAPI()

@app.get("/health")
async def health():
    return {"ok": True}

@app.post("/ask")
async def ask_question(question: Question, request: Request, user: str = Depends(who)):
    async def events():
        try:
            async for piece in write_answer(question.text):
                yield event("piece", text=piece)
            yield event("done", pages=["hours"])
        except asyncio.CancelledError:
            closed_early.append(user)               # the browser has gone: stop paying
            raise
        except Exception:
            yield event("error", message="Something went wrong. Please try again.")
    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
```

চালান `fastapi dev shop_api.py` দিয়ে, তারপর browser-এ `/docs`।

### ২. সত্যিই চালিয়ে দেখা

পেছনে server তুলে, আসল HTTP দিয়ে:

```python
import socket, threading, time
import httpx, uvicorn
import shop_api

with socket.socket() as s:
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
server = uvicorn.Server(uvicorn.Config(shop_api.app, port=port, log_level="error"))
threading.Thread(target=server.run, daemon=True).start()
while not server.started:
    time.sleep(0.05)

web = httpx.Client(base_url=f"http://127.0.0.1:{port}", headers={"Authorization": "Bearer key-mitu"})

def read(text):
    with web.stream("POST", "/ask", json={"text": text}) as reply:
        for line in reply.iter_lines():
            if line:
                yield line

lines = list(read("When do you close?"))
print(*lines[:4], "...", *lines[-2:], sep="\n")
print("no key:   ", web.post("/ask", json={"text": "hi"}, headers={"Authorization": ""}).status_code)
print("too long: ", web.post("/ask", json={"text": "x" * 3_000}).status_code)
```

```text [আউটপুট]
event: piece
data: {"text": "We "}
event: piece
data: {"text": "close "}
...
event: done
data: {"pages": ["hours"]}
no key:    401
too long:  422
```

### ৩. মাঝপথে ভাঙা, আর চলে যাওয়া

Streaming শুরু হয়ে গেলে status 200 **আগেই চলে গেছে**। তাই ভুলের খবরও একটি event:

```python
print(*read("please break"), sep="\n")

with web.stream("POST", "/ask", json={"text": "long one"}) as reply:
    print("left after:", next(reply.iter_lines()))
time.sleep(0.3)
print("server noticed:", shop_api.closed_early)
```

```text [আউটপুট]
event: piece
data: {"text": "We are "}
event: error
data: {"message": "Something went wrong. Please try again."}
left after: event: piece
server noticed: ['mitu']
```

গ্রাহক tab বন্ধ করতেই server টের পেল। আসল app-এ ঠিক এখানে model-এর stream-ও বন্ধ করুন, নাহলে শূন্য ঘরে বক্তৃতা চলতে থাকবে।

### ৪. Browser-এর দিক

```js
const reply = await fetch('/ask', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ text }),
  signal: stopButton.signal,          // AbortController: "থামান" বোতাম
})
const reader = reply.body.pipeThrough(new TextDecoderStream()).getReader()
let waiting = ''
while (true) {
  const { value, done } = await reader.read()
  if (done) break
  waiting += value
  const events = waiting.split('\n\n')
  waiting = events.pop()              // the last one may be half
  for (const one of events) show(JSON.parse(one.split('\ndata: ')[1]))
}
```

`waiting` কেন? Network লেখাকে যেখানে খুশি কাটে। অর্ধেক event এলে বাকিটার জন্য অপেক্ষা করতে হয়। (`EventSource` শুধু GET পারে, তাই প্রশ্ন পাঠাতে `fetch`।)

::: warning মাঝের proxy
Nginx উত্তর জমিয়ে একসাথে পাঠাতে পারে, তখন streaming উধাও। `X-Accel-Buffering: no` header-টি সে জন্য। আর লম্বা নীরবতায় proxy সংযোগ কেটে দেয়, তাই ১৫ সেকেন্ড পর পর একটি `: ping` লাইন পাঠান।
:::

## বলুন তো, কত worker?

প্রতিটি উত্তর ৮ সেকেন্ড, তার ৭.৯ সেকেন্ডই model-এর অপেক্ষা। একসাথে ২০০ জন। ২০০টি process লাগবে?

::: details উত্তর দেখুন
না। অপেক্ষার সময় CPU খালি, তাই `async` হলে একটি process-ই ২০০ জনকে সামলাতে পারে। আসল সীমা হবে provider-এর rate limit। কিন্তু `async def`-এর ভেতরে সাধারণ (sync) client দিয়ে ডাকলে এক জনের অপেক্ষায় বাকি ১৯৯ জন আটকে যাবেন। ব্যবহার করুন `AsyncOpenAI`।
:::

## সাধারণ ভুল

**১. Browser থেকে সরাসরি provider ডাকা।** API key যে কেউ দেখতে পাবেন। সব সময় আপনার server হয়ে।

**২. গ্রাহকের পাঠানো পুরো `messages` বিশ্বাস করা।** তাতে নকল `system` বা `assistant` বার্তা থাকতে পারে। নিন শুধু নতুন লেখাটি, বাকি history নিজের database থেকে।

**৩. লেখার মাপের সীমা না রাখা।** কেউ ৫ লাখ অক্ষর পাঠালে বিল আপনার।

## পাঁচ লাইনে সারাংশ

1. SSE: এক সংযোগ, খবর আসতে থাকে।
2. শুরু হওয়ার পরের ভুলও একটি event।
3. গ্রাহক গেলে model-ও থামুক।
4. পরিচয়, মাপের সীমা, history: server-এর হাতে।
5. Proxy-র জমানো বন্ধ করুন।

## নিজেকে যাচাই করুন

**১. ৩ মিনিটের কাজ (report বানানো)। SSE-তেই?**

::: details উত্তর
না, সংযোগ ছিঁড়লে সব যাবে। কাজটি queue-তে দিন, সঙ্গে সঙ্গে একটি id ফেরত দিন, অবস্থা জানতে আলাদা পথ ([অধ্যায় ৪২](./scaling))।
:::

**২. `/health` কেন model ডাকে না?**

::: details উত্তর
প্রতি কয়েক সেকেন্ডে ডাকা হয়, তাতে টাকা যাবে। আর provider একটু থামলে সব server "অসুস্থ" ধরে restart হতে থাকবে, যাতে কোনো লাভ নেই।
:::

## হাতে-কলমে

Python-এ SSE পড়ার `parse_events(chunks)` লিখুন, যেখানে টুকরো যেকোনো জায়গায় কাটা থাকতে পারে।

::: details সমাধান
```python
import json

def parse_events(chunks):
    waiting = ""
    for chunk in chunks:
        waiting += chunk
        *whole, waiting = waiting.split("\n\n")
        for one in whole:
            name, data = one.split("\ndata: ", 1)
            yield name.removeprefix("event: "), json.loads(data)

text = 'event: piece\ndata: {"text": "চা"}\n\nevent: done\ndata: {"pages": []}\n\n'
print(list(parse_events([text[:9], text[9:31], text[31:40], text[40:]])))
print(list(parse_events(text)))      # one letter at a time
```

```text [আউটপুট]
[('piece', {'text': 'চা'}), ('done', {'pages': []})]
[('piece', {'text': 'চা'}), ('done', {'pages': []})]
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- SSE না WebSocket, কখন কোনটি?
- Stream-এর মাঝে ভুল হলে status কোড কাজ করে না কেন?
- গ্রাহকের পাঠানো history বিশ্বাস করবেন না কেন?
