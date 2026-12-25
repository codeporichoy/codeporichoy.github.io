# ৪৪. Real-time: SSE ও WebSocket

> **এই অধ্যায় শেষে পারবেন:** Polling, SSE আর WebSocket-এর মধ্যে বাছতে, দুটিই নিজের হাতে লিখতে, আর মরা connection সামলাতে।
>
> **আগে জানা দরকার:** [HTTP server](./http-server), [Events](./events)

## গল্প দিয়ে শুরু

"আমার চা হয়েছে?" প্রতি মিনিটে কাউন্টারে গিয়ে জিজ্ঞেস করা: **polling**। হাতে একটি বাজার দিয়ে বলা "হলে বাজবে": **SSE**, শুধু দোকান থেকে আপনার দিকে। আর দুজনের কানে ফোন, দুজনই যখন খুশি কথা বলেন: **WebSocket**। তিনটিই কাজের। ফোন কানে রেখে "চা হয়েছে?" জানতে বসে থাকাটা শুধু বাড়াবাড়ি।

## সহজ করে ভাবুন: কোনটি কখন

| | Polling | SSE | WebSocket |
| --- | --- | --- | --- |
| দিক | জিজ্ঞেস করলে | Server → client | দুই দিকেই |
| চলে | সাধারণ HTTP | সাধারণ HTTP | আলাদা protocol |
| কেটে গেলে | প্রশ্নই নেই | Browser **নিজে** আবার জোড়ে | নিজে লিখতে হয় |
| উদাহরণ | প্রতি ৩০ সেকেন্ডের report | Notification, order-এর অবস্থা, AI-এর উত্তর | Chat, game, একসাথে লেখা |

নিশ্চিত না হলে **SSE** দিয়ে শুরু করুন।

## কোডে দেখি

### ১. SSE: বাজার

```bash
npm install express ws
```

```js [sse.js]
import { EventEmitter } from "node:events";
import express from "express";

const news = new EventEmitter().setMaxListeners(0);
const history = [];
const app = express();
app.use(express.json());

app.get("/events", (req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
  res.flushHeaders();

  const send = ({ id, status }) => res.write(`id: ${id}\nevent: order\ndata: ${JSON.stringify({ status })}\n\n`);
  const last = Number(req.headers["last-event-id"] ?? 0);
  history.filter((item) => item.id > last).forEach(send);

  news.on("order", send);
  const beat = setInterval(() => res.write(": still here\n\n"), 15_000);
  req.on("close", () => {
    clearInterval(beat);
    news.off("order", send);
  });
});

app.post("/orders", (req, res) => {
  const item = { id: history.length + 1, status: req.body.status };
  history.push(item);
  news.emit("order", item);
  res.status(202).json({ watching: news.listenerCount("order") });
});
app.listen(3000);
```

```bash [Terminal ১]
node sse.js
```

```bash
post() { curl -H 'content-type: application/json' localhost:3000/orders -d "{\"status\":\"$1\"}"; echo; }
post new
curl --no-buffer --max-time 1 localhost:3000/events > heard.txt 2>/dev/null &
sleep 0.4
post ready
wait
cat heard.txt
echo "--- back again, after number 1"
curl --max-time 0.4 -H 'Last-Event-ID: 1' localhost:3000/events 2>/dev/null
```

```text [আউটপুট]
{"watching":0}
{"watching":1}
id: 1
event: order
data: {"status":"new"}

id: 2
event: order
data: {"status":"ready"}

--- back again, after number 1
id: 2
event: order
data: {"status":"ready"}
```

Protocol এটুকুই: `id:`, `event:`, `data:`, তারপর **একটি ফাঁকা লাইন**। Browser-এ:

```js [চালাবেন না]
const events = new EventSource("/events");
events.addEventListener("order", (event) => show(JSON.parse(event.data).status));
```

কেটে গেলে browser নিজেই ফেরে, আর `Last-Event-ID` পাঠিয়ে বলে "এর পর থেকে দাও"। তাই মাঝের খবর হারায় না।

### ২. WebSocket: ফোন

```js [ws.js]
import { createServer } from "node:http";
import { WebSocketServer } from "ws";

const server = createServer((req, res) => res.end("ok"));
const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const ALLOWED = ["http://localhost:3001"];

server.on("upgrade", (req, socket, head) => {
  const name = URL.parse(req.url, "http://x")?.searchParams.get("name"); // আসল app-এ session cookie
  if (!name || !ALLOWED.includes(req.headers.origin)) {
    return socket.end("HTTP/1.1 401 Unauthorized\r\n\r\n");
  }
  sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit("connection", Object.assign(ws, { name })));
});

const shout = (message) => {
  for (const ws of sockets.clients) if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
};

sockets.on("connection", (ws) => {
  ws.alive = true;
  ws.on("pong", () => (ws.alive = true));
  ws.on("error", console.error);
  ws.on("message", (data) => {
    let text;
    try {
      ({ text } = JSON.parse(data));
    } catch {}
    if (typeof text !== "string") return ws.send(JSON.stringify({ error: "send { text }" }));
    shout({ from: ws.name, text });
  });
  ws.on("close", () => shout({ left: ws.name }));
  shout({ joined: ws.name });
});

setInterval(() => {
  for (const ws of sockets.clients) {
    if (!ws.alive) ws.terminate();
    ws.alive = false;
    ws.ping();
  }
}, 30_000);

server.listen(3001);
```

```bash [Terminal ২]
node ws.js
```

```js [talk.js]
import { once } from "node:events";
import { WebSocket } from "ws";

const join = async (name, origin = "http://localhost:3001") => {
  const ws = new WebSocket(`ws://localhost:3001/?name=${name}`, { origin });
  await once(ws, "open");
  return ws;
};
const rina = await join("rina");
rina.on("message", (data) => console.log("rina hears", data.toString()));
const mitu = await join("mitu");
mitu.on("message", (data) => data.includes("error") && console.log("mitu hears", data.toString()));
mitu.send(JSON.stringify({ text: "is the tea ready?" }));
mitu.send("not json");
mitu.once("close", () => setTimeout(() => rina.close(), 50));
setTimeout(() => mitu.close(), 100);

await join("karim", "https://evil.example").catch((error) => console.log("karim:", error.message));
```

```text [আউটপুট]
rina hears {"joined":"rina"}
rina hears {"joined":"mitu"}
rina hears {"from":"mitu","text":"is the tea ready?"}
mitu hears {"error":"send { text }"}
karim: Unexpected server response: 401
rina hears {"left":"mitu"}
```

তিনটি জিনিস প্রায় সবাই ভোলে:

- **Origin দেখা**: WebSocket-এ CORS নেই! অন্য site আপনার user-এর cookie দিয়ে জুড়তে পারে
- **ping/pong**: ফোনের network চলে গেলে `close` আসে না। ৩০ সেকেন্ডে সাড়া না দিলে `terminate()`
- **`maxPayload`**: নইলে একজন ১০০ MB পাঠাবে

## ধীর শ্রোতা

```js [চালাবেন না]
if (ws.bufferedAmount > 1_000_000) ws.terminate();
else ws.send(message);
```

একজনের internet ধীর হলে তার জন্য message জমতে থাকে **আপনার** memory-তে ([backpressure](./streams-buffers))। সীমা পেরোলে কেটে দিন; সে আবার জুড়ে `Last-Event-ID`-র মতো কৌশলে বাকিটা নেবে।

**অনেক copy:** Server ১-এর user-কে server ২-এর খবর দিতে মাঝে Redis Pub/Sub লাগে ([Socket.IO](./socketio)-তে তৈরি আছে)।

## বলুন তো, কোনটি নেবেন?

(ক) AI chatbot-এর উত্তর শব্দে শব্দে দেখানো, (খ) দুজন মিলে ছবি আঁকা, (গ) প্রতি রাতে হিসাব হয়েছে কি না দেখা।

::: details উত্তর দেখুন
(ক) SSE বা streaming response, উত্তর একদিকেই যায়। (খ) WebSocket, দুদিকে ঘন ঘন। (গ) Polling, বা email-ই যথেষ্ট।
:::

## সাধারণ ভুল

**১. Nginx-এর পেছনে SSE এক ঝাঁকে আসে।** Buffer করছে। `X-Accel-Buffering: no` header দিন।

**২. `compression()` middleware-এর সাথে SSE আটকে থাকে।** ওই route বাদ দিন।

**৩. `req.on("close")` নেই।** প্রতি দর্শক একটি listener রেখে যায়, memory বাড়তেই থাকে।

**৪. WebSocket-এর message-এ যাচাই নেই।** HTTP-র মতোই Zod, আর প্রতিটিতে permission।

## পাঁচ লাইনে সারাংশ

1. একদিকে হলে SSE, দুদিকে হলে WebSocket।
2. SSE: id, event, data, ফাঁকা লাইন।
3. WebSocket-এ Origin নিজে দেখুন।
4. ping/pong দিয়ে মরা connection ধরুন।
5. close-এ সব listener তুলে নিন।

## নিজেকে যাচাই করুন

**১. SSE-তে ৬টির বেশি tab খুললে আটকে যায় কেন?**

::: details উত্তর
HTTP/1.1-এ browser প্রতি site-এ ৬টি connection দেয়। HTTP/2 হলে সমস্যা নেই।
:::

**২. WebSocket-এ login?**

::: details উত্তর
Upgrade-এর সময় session cookie পড়ুন। Token URL-এ নয়, log-এ থেকে যায়।
:::

**৩. Node-এ WebSocket client?**

::: details উত্তর
Global `WebSocket` আছে, browser-এর মতো। Server-এর জন্য `ws`।
:::

## হাতে-কলমে

`events` generator লিখুন, যা SSE-র লেখা পড়ে `{ id, event, data }` দেয়। এক event দুই chunk-এ ভাগ হয়ে এলেও যেন চলে।

::: details সমাধান
```js [parse.js]
async function* events(chunks) {
  let rest = "";
  for await (const chunk of chunks) {
    const blocks = (rest + chunk).split("\n\n");
    rest = blocks.pop();
    for (const block of blocks) {
      const fields = block.split("\n").filter((line) => !line.startsWith(":")).map((line) => line.split(/: ?(.*)/s));
      if (fields.length) yield Object.fromEntries(fields.map(([key, value]) => [key, value]));
    }
  }
}
const pieces = [": hi\n\nid: 1\nevent: or", "der\ndata: {\"a\":1}\n", "\nid: 2\ndata: x\n\n"];
for await (const event of events(pieces)) console.log(event);
```

```text [আউটপুট]
{ id: '1', event: 'order', data: '{"a":1}' }
{ id: '2', data: 'x' }
```
:::

## রিভিশন

- তিন উপায়, তিন উদাহরণ
- `Last-Event-ID` কী বাঁচায়?
- WebSocket-এ কোন তিন পাহারা নিজে দিতে হয়?
