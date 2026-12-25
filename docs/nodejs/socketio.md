# ৪৫. Socket.IO: ঘর, উত্তর ও আবার জোড়া

> **এই অধ্যায় শেষে পারবেন:** Socket.IO দিয়ে room, acknowledgement আর হারানো message ফেরত নিয়ে একটি ছোট chat বানাতে, আর অনেক server-এ চালাতে।
>
> **আগে জানা দরকার:** [Real-time](./realtime-communication)

## গল্প দিয়ে শুরু

খালি ফোনলাইন দিয়ে অনেক কিছু হয়, কিন্তু অফিসে লাগে **switchboard**: "হিসাব বিভাগের সবাইকে দিন", "বার্তা পেলে জানান", "লাইন কেটেছিল, এর মাঝে কে ফোন করেছিল?" প্রতিবার নিজে বানানোর চেয়ে তৈরি switchboard ভালো। WebSocket হলো লাইন, Socket.IO হলো switchboard।

## সহজ করে ভাবুন: যা তৈরি পাওয়া যায়

| সুবিধা | মানে |
| --- | --- |
| Event-এর নাম | `emit("order", ...)`, `on("order", ...)` |
| Room | একদলকে একসাথে |
| Ack | "পেয়েছি" উত্তর, সময়সীমাসহ |
| Reconnect | নিজে থেকে, বাড়তি বিরতি দিয়ে |
| Recovery | একটু কেটে গেলে মাঝের message |

দাম: নিজের protocol। সাধারণ WebSocket client দিয়ে Socket.IO server-এ কথা বলা যায় **না**।

## কোডে দেখি

### ১. Server

```bash
npm install socket.io socket.io-client @socket.io/redis-adapter ioredis
```

```js [server.js]
import { createServer } from "node:http";
import { Server } from "socket.io";

const http = createServer();
const io = new Server(http, {
  cors: { origin: "http://localhost:5173" },
  maxHttpBufferSize: 10_000,
  connectionStateRecovery: { maxDisconnectionDuration: 2 * 60_000 },
});

const members = { rina: ["kitchen", "hall"], mitu: ["hall"] };

io.use((socket, next) => {
  const { name } = socket.handshake.auth; // আসল app-এ session বা token যাচাই
  if (!members[name]) return next(new Error("who are you?"));
  socket.data.name = name;
  next();
});

io.on("connection", (socket) => {
  const { name } = socket.data;

  socket.on("join", (room, reply) => {
    if (!members[name].includes(room)) return reply({ error: "not your room" });
    socket.join(room);
    socket.to(room).emit("joined", name);
    reply({ ok: true });
  });

  socket.on("say", ({ room, text }, reply) => {
    if (!socket.rooms.has(room)) return reply({ error: "join first" });
    if (typeof text !== "string" || text.length > 500) return reply({ error: "bad text" });
    io.to(room).emit("said", { room, from: name, text });
    reply({ ok: true });
  });
});

http.listen(3000);
```

```bash [Terminal ১]
node server.js
```

### ২. Client

```js [client.js]
import { io } from "socket.io-client";
const connect = (name) => io("http://localhost:3000", { auth: { name }, forceNew: true });
const ask = (socket, ...args) => socket.timeout(1000).emitWithAck(...args);

const rina = connect("rina");
const mitu = connect("mitu");
rina.on("said", (m) => console.log("rina hears:", m.from, "-", m.text));
mitu.on("said", (m) => console.log("mitu hears:", m.from, "-", m.text));

console.log("rina, kitchen:", await ask(rina, "join", "kitchen"));
console.log("rina, hall:", await ask(rina, "join", "hall"));
console.log("mitu, kitchen:", await ask(mitu, "join", "kitchen"));
console.log("mitu, hall:", await ask(mitu, "join", "hall"));
await ask(rina, "say", { room: "hall", text: "tea is ready" });
await ask(rina, "say", { room: "kitchen", text: "make ten more" });
console.log("mitu says:", await ask(mitu, "say", { room: "kitchen", text: "hi" }));

const thief = connect("thief");
thief.on("connect_error", (error) => {
  console.log("thief:", error.message);
  for (const socket of [rina, mitu, thief]) socket.close();
});
```

```text [আউটপুট]
rina, kitchen: { ok: true }
rina, hall: { ok: true }
mitu, kitchen: { error: 'not your room' }
mitu, hall: { ok: true }
rina hears: rina - tea is ready
mitu hears: rina - tea is ready
rina hears: rina - make ten more
mitu says: { error: 'join first' }
thief: who are you?
```

- `io.to(room)`: ঘরের সবাই; `socket.to(room)`: নিজে বাদে সবাই
- `emitWithAck` + `timeout`: উত্তর না এলে `await` চিরকাল ঝোলে না, error দেয়
- প্রতিটি event-এ permission: `join` পাহারা দিলেই `say` পাহারা হয় না

### ৩. অনেক server

```js [scale.js]
import { createServer } from "node:http";
import { createAdapter } from "@socket.io/redis-adapter";
import { Redis } from "ioredis";
import { Server } from "socket.io";
import { io } from "socket.io-client";

const redises = [];
const start = (port) => {
  const pub = new Redis("redis://localhost:6379");
  const sub = pub.duplicate();
  redises.push(pub, sub);
  const server = new Server(createServer().listen(port), { adapter: createAdapter(pub, sub) });
  server.on("connection", (socket) => socket.join("hall"));
  return server;
};
const one = start(4001);
const two = start(4002);

const rina = io("http://localhost:4001");
const mitu = io("http://localhost:4002");
await Promise.all([rina, mitu].map((socket) => new Promise((done) => socket.on("connect", done))));
await new Promise((done) => setTimeout(done, 200));

const heard = Promise.all([rina, mitu].map((s, i) => new Promise((done) => s.on("news", (text) => done(`client ${i + 1}: ${text}`)))));
one.to("hall").emit("news", "closing at 9");
console.log(await heard);
for (const thing of [rina, mitu, one, two]) thing.close();
for (const redis of redises) redis.disconnect();
```

```text [আউটপুট]
[ 'client 1: closing at 9', 'client 2: closing at 9' ]
```

`one` পাঠাল, `two`-এর client-ও শুনল। মাঝে Redis। Load balancer-এ **sticky session** লাগবে (একই client বারবার একই server-এ), নইলে শুরুর HTTP ধাপ ভাঙে; বা দুই পাশে শুধু `transports: ["websocket"]`।

## Message কি পৌঁছাবেই?

Socket.IO-র কথা: **সর্বোচ্চ একবার**। কেটে থাকা অবস্থায় `emit` করা কিছু হারাতে পারে; recovery ছোট বিরতি সামলায়, সব নয়। তাই জরুরি জিনিস:

1. আগে **database-এ লিখুন**, তারপর `emit`
2. Client জুড়লেই শেষ দেখা message-এর id পাঠাক, server বাকিটা দিক
3. Client-এর প্রতি message-এ নিজের একটি id, যাতে আবার পাঠালে দুবার না হয়

Real-time হলো **দ্রুত খবর**, সত্যের জায়গা database। [শেষের chat project](./project-chat)-এ তিনটিই করব।

## বলুন তো, কে শুনবে?

```js [চালাবেন না]
io.on("connection", (socket) => {
  io.on("connection", () => socket.emit("count", io.engine.clientsCount));
});
```
১০০ জন জুড়েছেন। একজন নতুন এলে `count` কতবার পাঠানো হয়?

::: details উত্তর দেখুন
১০০ বার বা তার বেশি, আর প্রতি নতুন জনে বাড়তেই থাকে: connection-এর **ভেতরে** আবার `io.on("connection")` লাগানো হয়েছে, আর কেউ চলে গেলেও listener থেকে যায়। বাইরে একটিই: `io.on("connection", () => io.emit("count", ...))`।
:::

## সাধারণ ভুল

**১. Client-এ `connect`-এর ভেতরে `socket.on(...)`।** প্রতি reconnect-এ আরেকটি listener, একই message দুবার-তিনবার। বাইরে লাগান।

**২. `socket.id` দিয়ে user চেনা।** প্রতি জোড়ায় বদলায়। `socket.data.userId`, আর user-এর নিজের room (`user:7`)।

**৩. CORS error।** `new Server(http, { cors: { origin: [...] } })`।

## পাঁচ লাইনে সারাংশ

1. WebSocket লাইন, Socket.IO switchboard।
2. Room দিয়ে দল, ack দিয়ে "পেয়েছি"।
3. প্রতি event-এ যাচাই ও permission।
4. অনেক server হলে Redis adapter।
5. সত্য থাকে database-এ।

## নিজেকে যাচাই করুন

**১. শুধু `ws` কখন?**

::: details উত্তর
সরল প্রয়োজন, নিজের protocol, বা অন্য ভাষার client।
:::

**২. একজন তিন device-এ?**

::: details উত্তর
Login-এ `socket.join("user:7")`, তারপর `io.to("user:7")`।
:::

**৩. কত জন সামলায়?**

::: details উত্তর
এক process-এ হাজার হাজার অলস connection; আসল চাপ কত message যায়।
:::

## হাতে-কলমে

"লিখছেন..." দেখান: `typing` event, শুধু room-এর অন্যদের, হারালেও ক্ষতি নেই। কোন method?

::: details সমাধান
```js [typing.js]
import { createServer } from "node:http";
import { Server } from "socket.io";
import { io } from "socket.io-client";

const server = new Server(createServer().listen(4003));
server.on("connection", (socket) => {
  socket.join("hall");
  socket.on("typing", () => socket.volatile.to("hall").emit("typing", socket.handshake.auth.name));
});
const [rina, mitu] = ["rina", "mitu"].map((name) => io("http://localhost:4003", { auth: { name } }));
await Promise.all([rina, mitu].map((socket) => new Promise((done) => socket.on("connect", done))));
rina.on("typing", () => console.log("never"));
mitu.on("typing", (name) => {
  console.log(name, "is typing...");
  for (const thing of [rina, mitu, server]) thing.close();
});
rina.emit("typing");
```

```text [আউটপুট]
rina is typing...
```

`volatile`: পৌঁছাতে না পারলে ফেলে দাও, জমিও না।
:::

## রিভিশন

- `io.to`, `socket.to`, `socket.emit`: কে শোনে?
- তিন ধাপে জরুরি message না হারানো?
- দুই server-এর মাঝে কী লাগে, কেন?
