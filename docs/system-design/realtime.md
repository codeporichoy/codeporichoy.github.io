# ১২. Real-time: Polling, SSE, WebSocket, Webhook

> **এই অধ্যায় শেষে পারবেন:** "খবর এলে সাথে সাথে জানাও" কাজটি পাঁচভাবে করতে, আর কোনটির খরচ কত তা হিসাব করে বাছতে।
>
> **আগে জানা দরকার:** [HTTP](./http-https)

## গল্প দিয়ে শুরু

অর্ডার দিয়ে মিতু প্রতি দশ সেকেন্ডে চেঁচাচ্ছে: "হলো? হলো? হলো?" রিনার মাথা ধরে গেল। শেষে বললেন, "বসো, হলে আমি ডাকব।"

HTTP-র মূল নিয়ম হলো client জিজ্ঞেস করে, server উত্তর দেয়। Server **নিজে থেকে** কিছু বলতে পারে না। Real-time মানে এই নিয়মের পাশ কাটানো।

## সহজ করে ভাবুন: পাঁচ রকম অপেক্ষা

| উপায় | দোকানে | কে কথা বলে |
| --- | --- | --- |
| Polling | "হলো?" বারবার | Client, বারবার |
| Long polling | "হলে বলবেন", ফোন ধরে থাকা | Server, একবার, তারপর আবার ফোন |
| SSE | দোকানের মাইক | Server → client |
| WebSocket | দুজনের খোলা ফোন | দুদিকেই |
| Webhook | "নম্বর দিন, আমরা ফোন করব" | Server → আপনার **server** |

```mermaid
flowchart TD
  A{দুদিকেই ঘন ঘন কথা?} -->|হ্যাঁ| W[WebSocket]
  A -->|না| B{কে শুনবে?}
  B -->|Browser| C{প্রতি কয়েক সেকেন্ডে নতুন কিছু?}
  B -->|আরেকটি server| H[Webhook]
  C -->|হ্যাঁ| S[SSE]
  C -->|না, মিনিটে একবার| P[Polling]
```

## কোডে দেখি

### ১. Polling-এর খরচ

```python
def polling(users, every_seconds, events_per_hour):
    requests = users / every_seconds
    useful = users * events_per_hour / 3600
    return requests, useful / requests

for every in (2, 10, 60):
    requests, useful = polling(100_000, every, events_per_hour=6)
    print(f"every {every:2} s: {requests:>8,.0f} requests/s, {useful:.1%} find news, up to {every} s late")
```

```text [আউটপুট]
every  2 s:   50,000 requests/s, 0.3% find news, up to 2 s late
every 10 s:   10,000 requests/s, 1.7% find news, up to 10 s late
every 60 s:    1,667 requests/s, 10.0% find news, up to 60 s late
```

দুই সেকেন্ড পরপর হলে সেকেন্ডে ৫০ হাজার request, যার প্রায় সব বৃথা। মিনিটে একবার হলে সস্তা, কিন্তু খবর বাসি। তবু **মিনিটে একবার যথেষ্ট হলে polling-ই সেরা**: ভাঙার কিছু নেই।

### ২. Long polling

```python
import asyncio

async def main():
    news = asyncio.Queue()

    async def long_poll(timeout):
        try:
            return await asyncio.wait_for(news.get(), timeout)
        except asyncio.TimeoutError:
            return "nothing, ask again"

    async def kitchen():
        await asyncio.sleep(0.05)
        await news.put("tea is ready")

    cook = asyncio.create_task(kitchen())
    print("1:", await long_poll(0.01))
    print("2:", await long_poll(1))
    await cook

asyncio.run(main())
```

```text [আউটপুট]
1: nothing, ask again
2: tea is ready
```

Server উত্তর **আটকে রাখে** যতক্ষণ খবর না আসে, বা সময় শেষ না হয়। সাধারণ HTTP-তেই চলে, পুরোনো proxy-ও আটকায় না।

### ৩. SSE: একমুখী মাইক

একটি সাধারণ HTTP উত্তর, যেটি শেষ হয় না:

```python
def sse(event_id, event, data):
    return f"id: {event_id}\nevent: {event}\ndata: {data}\n\n"

events = [(1, "cooking"), (2, "ready"), (3, "picked up")]

def stream(last_event_id=0):
    return "".join(sse(i, "order", d) for i, d in events if i > last_event_id)

print(stream(last_event_id=2))
```

```text [আউটপুট]
id: 3
event: order
data: picked up
```

Connection কাটলে browser **নিজেই** আবার জোড়ে, আর `Last-Event-ID` পাঠিয়ে বলে কোথায় ছিল। তাই ১ আর ২ আবার আসেনি। Live score, notification, progress bar, AI-এর লেখা ভেসে ওঠা: সব SSE-র কাজ।

### ৪. WebSocket: দুমুখী

প্রথমে সাধারণ HTTP request, তারপর "চলো নিয়ম বদলাই" (`101 Switching Protocols`), তারপর দুজনেই যখন খুশি কথা বলে। Chat, game, একসাথে লেখা।

আসল দাম এখানে: **connection খোলা থাকে**, তাই server আর stateless নয়।

```python
online = {"server1": {"rina"}, "server2": {"mitu"}}

def deliver(server, to):
    return "delivered" if to in online[server] else "LOST: not connected here"

print("rina -> mitu, same server only:", deliver("server1", "mitu"))

def publish(to):
    return [f"{s}: delivered" for s, people in online.items() if to in people]

print("rina -> mitu, through pub/sub :", publish("mitu"))
```

```text [আউটপুট]
rina -> mitu, same server only: LOST: not connected here
rina -> mitu, through pub/sub : ['server2: delivered']
```

মিতু অন্য server-এ বসে আছে। তাই মাঝে একটি **pub/sub** (যেমন Redis) লাগে, যেটি খবরটি সব server-কে জানায়। [Chat design](./chat)-এ এটি পুরো দেখব।

```python
connections, memory_kb = 1_000_000, 20
print(connections * memory_kb / 1e6, "GB just to keep a million connections open")
```

```text [আউটপুট]
20.0 GB just to keep a million connections open
```

### ৫. Webhook: server থেকে server

Payment কোম্পানি টাকা পেলে আপনার URL-এ POST করে। দুটি জিনিস না করলে বিপদ:

```python
import hashlib, hmac

SECRET = b"shared-with-the-payment-company"

def sign(body):
    return hmac.new(SECRET, body, hashlib.sha256).hexdigest()

seen = set()

def webhook(body, signature, event_id):
    if not hmac.compare_digest(sign(body), signature):
        return 401, "bad signature"
    if event_id in seen:
        return 200, "seen before, ignored"
    seen.add(event_id)
    return 200, "order marked as paid"

body = b'{"order": 42, "paid": 500}'
print(webhook(body, sign(body), "evt1"))
print(webhook(body, sign(body), "evt1"))
print(webhook(b'{"order": 43, "paid": 500}', "guess", "evt2"))
```

```text [আউটপুট]
(200, 'order marked as paid')
(200, 'seen before, ignored')
(401, 'bad signature')
```

**সই মিলান** (নাহলে যে কেউ "টাকা দিয়েছি" বলবে) আর **দুবার এলে সামলান** ([অধ্যায় ১১](./idempotency))। কাজটি দীর্ঘ হলে queue-তে রেখে সাথে সাথে 200 দিন, নাহলে তারা ভাববে ব্যর্থ আর আবার পাঠাবে।

### ৬. WebRTC: মাঝে কেউ নেই

ভিডিও call-এ ছবি server ঘুরে গেলে দেরি আর খরচ। WebRTC-তে দুই ফোন **সরাসরি** (peer-to-peer) কথা বলে, UDP-তে। Server লাগে শুধু শুরুতে পরিচয় করাতে (**signaling**), আর সরাসরি পথ না পেলে মাঝখানে দাঁড়াতে (**TURN**)। দশজনের call-এ প্রত্যেকে নয়জনকে পাঠাতে পারে না, তাই মাঝে একটি server (**SFU**) এক copy নিয়ে সবাইকে বিলায়।

## বলুন তো, কোনটি বাছবেন?

(ক) দিনে দুবার বদলানো আবহাওয়া। (খ) Live cricket score, দশ লাখ দর্শক। (গ) দুজনের দাবা খেলা। (ঘ) Courier কোম্পানি আপনার server-কে জানাবে মাল পৌঁছেছে।

::: details উত্তর দেখুন
ক: polling (বা শুধু cache), ঘণ্টায় একবার। খ: SSE, একমুখী, আর CDN-এর পেছনে ছোট একটি JSON প্রতি ২ সেকেন্ডে polling করাও চমৎকার চলে। গ: WebSocket। ঘ: webhook।
:::

## সাধারণ ভুল

**১. সবকিছুতে WebSocket।** Load balancer, deploy, server বাড়ানো সব কঠিন হয়। একমুখী হলে SSE।

**২. Heartbeat না রাখা।** মরা connection জীবিত দেখায়। প্রতি ৩০ সেকেন্ডে ping, উত্তর না এলে কেটে দিন।

**৩. Deploy-এ সবাই একসাথে আবার জোড়া।** দশ লাখ client এক সেকেন্ডে এসে server ফেলে দেয়। এলোমেলো দেরি (jitter) দিয়ে জুড়তে বলুন।

## পাঁচ লাইনে সারাংশ

1. বারবার জিজ্ঞেস: polling। ধরে থাকা: long polling।
2. একমুখী মাইক: SSE। দুমুখী ফোন: WebSocket।
3. Server থেকে server: webhook, সই আর দুবার-সামলানো সহ।
4. খোলা connection মানে server আর stateless নয়, মাঝে pub/sub।
5. সবচেয়ে সরল যেটিতে কাজ হয় সেটিই নিন।

## নিজেকে যাচাই করুন

**১. SSE-র একটি সীমা?**

::: details উত্তর
শুধু লেখা, আর শুধু server থেকে client। HTTP/1.1-এ এক site-এ browser প্রতি ৬টি connection-এর সীমাও আছে, HTTP/2-তে নেই।
:::

**২. Webhook হারালে?**

::: details উত্তর
পাঠানো পক্ষ কয়েকবার চেষ্টা করে। তবু দিনে একবার নিজে API ডেকে মিলিয়ে নিন (reconciliation)।
:::

**৩. Mobile app বন্ধ থাকলে WebSocket?**

::: details উত্তর
চলে না। তখন push notification (APNs, FCM), [অধ্যায় ৬৪](./notification-service)।
:::

## হাতে-কলমে

৫০ হাজার মানুষ ঘণ্টায় গড়ে ৩টি notification পান। ১০ সেকেন্ড polling আর SSE-তে সেকেন্ডে কতগুলো message যায় তুলনা করুন।

::: details সমাধান
```python
requests, useful = polling(50_000, 10, 3)
print(f"polling: {requests:,.0f} requests/s, SSE: {50_000 * 3 / 3600:.0f} messages/s")
```

```text [আউটপুট]
polling: 5,000 requests/s, SSE: 42 messages/s
```

একশো গুণের বেশি তফাত। বদলে SSE-তে ৫০ হাজার connection খোলা রাখতে হচ্ছে। Trade-off সব জায়গায়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- পাঁচ উপায়ের দোকানি রূপ বলুন।
- WebSocket-এ server বাড়াতে মাঝে কী লাগে, কেন?
- Webhook-এর দুটি অবশ্যকর্তব্য?
