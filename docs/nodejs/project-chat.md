# ৬২. Project ৩: Chat, যেখানে Message হারায় না

> **এই অধ্যায় শেষে পারবেন:** Socket.IO আর database দিয়ে এমন chat বানাতে, যেখানে connection কাটলেও message হারায় না, দুবারও আসে না।
>
> **আগে জানা দরকার:** [Socket.IO](./socketio), [Database](./database)

## গল্প দিয়ে শুরু

প্রথম chat সবাই বানায়: `io.emit(...)`, শেষ। তারপর মিতু lift-এ ঢুকলেন, network গেল, রিনার তিনটি message **চিরতরে হারাল**। আবার রিনা "পাঠাও" টিপে সাড়া না পেয়ে আবার টিপলেন, এবার একই কথা **দুবার**। আসল chat-এর ৯০% কাজ এই দুটি সমস্যা।

## সহজ করে ভাবুন: তিনটি নিয়ম

| সমস্যা | নিয়ম |
| --- | --- |
| পাঠানোর সময় network নেই | Client রেখে দেয়, আবার পাঠায় |
| দুবার পাঠানো | প্রতি message-এ client-এর দেওয়া এলোমেলো id, database-এ `UNIQUE` |
| পাওয়ার সময় network নেই | ফিরে এসে বলে "আমি ১৭ পর্যন্ত পেয়েছি", server বাকিটা দেয় |

সত্য থাকে **database-এ**। Socket শুধু দ্রুত খবর দেয়।

## কোডে দেখি

### ধাপ ১: খাতা

```bash
npm install socket.io socket.io-client
```

```js [store.js]
import { DatabaseSync } from "node:sqlite";

export function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS members (room TEXT, name TEXT, PRIMARY KEY (room, name)) STRICT;
    CREATE TABLE IF NOT EXISTS messages (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      room      TEXT NOT NULL,
      sender    TEXT NOT NULL,
      client_id TEXT NOT NULL,
      text      TEXT NOT NULL,
      UNIQUE (sender, client_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS messages_room ON messages (room, id);
  `);
  const add = db.prepare("INSERT INTO messages (room, sender, client_id, text) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id, room, sender, text");
  const old = db.prepare("SELECT id, room, sender, text FROM messages WHERE sender = ? AND client_id = ?");
  const after = db.prepare("SELECT id, room, sender, text FROM messages WHERE room = ? AND id > ? ORDER BY id LIMIT ?");
  const member = db.prepare("SELECT 1 FROM members WHERE room = ? AND name = ?");
  const join = db.prepare("INSERT INTO members VALUES (?, ?) ON CONFLICT DO NOTHING");

  return {
    join: (room, name) => join.run(room, name),
    isMember: (room, name) => member.get(room, name) !== undefined,
    after: (room, id, limit = 100) => after.all(room, id, limit),
    add(room, sender, clientId, text) {
      const fresh = add.get(room, sender, clientId, text);
      return fresh ? { message: fresh, isNew: true } : { message: old.get(sender, clientId), isNew: false };
    },
  };
}
```

### ধাপ ২: Server

```js [server.js]
import { createServer } from "node:http";
import { Server } from "socket.io";
import { openStore } from "./store.js";

export function startChat({ store, port = 0 }) {
  const http = createServer();
  const io = new Server(http, { maxHttpBufferSize: 10_000 });

  io.use((socket, next) => {
    const { name } = socket.handshake.auth; // আসল app-এ session cookie
    if (typeof name !== "string" || !/^\w{2,20}$/.test(name)) return next(new Error("who are you?"));
    socket.data.name = name;
    next();
  });

  io.on("connection", (socket) => {
    const { name } = socket.data;
    const allowed = (room, reply) => typeof reply === "function" && (store.isMember(room, name) || void reply({ error: "not your room" }));

    socket.on("catch-up", ({ room, after } = {}, reply) => {
      if (!allowed(room, reply)) return;
      socket.join(room);
      const messages = store.after(room, Number(after) || 0);
      reply({ messages, more: messages.length === 100 });
    });

    socket.on("send", ({ room, clientId, text } = {}, reply) => {
      if (!allowed(room, reply)) return;
      if (typeof text !== "string" || !text.trim() || text.length > 2000 || typeof clientId !== "string") return reply({ error: "bad message" });
      const { message, isNew } = store.add(room, name, clientId, text.trim());
      if (isNew) io.to(room).emit("message", message);
      reply({ id: message.id });
    });
  });

  http.listen(port);
  return { io, port: () => http.address().port };
}

if (import.meta.main) {
  const store = openStore("chat.db");
  for (const name of ["rina", "mitu"]) store.join("hall", name);
  startChat({ store, port: 3000 });
}
```

`catch-up`-এ **আগে `join`, তারপর পড়া**। উল্টো হলে মাঝের ফাঁকের message হারাত। এতে একটি message দুই পথে আসতে পারে, তাই client id দেখে বাদ দেয়।

### ধাপ ৩: Client, আসল বুদ্ধি এখানে

```js [client.js]
import { io } from "socket.io-client";

export function openRoom({ url, name, room, onMessage }) {
  const socket = io(url, { auth: { name }, reconnectionDelay: 100, reconnectionDelayMax: 500, forceNew: true });
  const outbox = new Map();
  let last = 0;

  const receive = (message) => {
    if (message.room !== room || message.id <= last) return;
    last = message.id;
    onMessage(message);
  };

  let flushing = false;
  async function flush() {
    if (flushing) return;
    flushing = true;
    while (outbox.size > 0 && socket.connected) {
      const [clientId, text] = outbox.entries().next().value;
      const answer = await socket.timeout(1000).emitWithAck("send", { room, clientId, text }).catch(() => null);
      if (answer) outbox.delete(clientId);
    }
    flushing = false;
  }

  async function catchUp() {
    for (let more = true; more; ) {
      const answer = await socket.timeout(2000).emitWithAck("catch-up", { room, after: last }).catch(() => null);
      if (!answer?.messages) return;
      answer.messages.forEach(receive);
      more = answer.more;
    }
    await flush();
  }

  socket.on("connect", catchUp);
  socket.on("message", (message) => {
    if (message.id === last + 1 || last === 0) receive(message);
    else catchUp();
  });
  return {
    socket,
    waiting: () => outbox.size,
    send(text) {
      outbox.set(crypto.randomUUID(), text);
      flush();
    },
  };
}
```

`flush()` সামনেরটি পৌঁছেছে জানার পরেই পরেরটি পাঠায়, তাই ক্রম ঠিক থাকে। `flushing` না থাকলে দ্রুত দুবার "পাঠাও" টিপলে দুটি loop একই message পাঠাত।

`id` যদি ঠিক পরেরটি না হয়, মানে মাঝে কিছু বাদ গেছে (বা অন্য ঘরের), তাই `catchUp()`। এভাবে client নিজেই নিজের ফাঁক ধরে।

### ধাপ ৪: Lift-এ মিতু

```js [lift.js]
import { setTimeout as sleep } from "node:timers/promises";
import { openRoom } from "./client.js";
import { startChat } from "./server.js";
import { openStore } from "./store.js";

const store = openStore(":memory:");
for (const name of ["rina", "mitu"]) store.join("hall", name);
const chat = startChat({ store });
await sleep(100);
const url = `http://localhost:${chat.port()}`;

const heard = { rina: [], mitu: [] };
const open = (name) => openRoom({ url, name, room: "hall", onMessage: (m) => heard[name].push(`${m.id} ${m.sender}: ${m.text}`) });
const rina = open("rina");
const mitu = open("mitu");
await sleep(300);

rina.send("চা হয়েছে");
await sleep(100);

mitu.socket.disconnect();
rina.send("কোথায় তুমি?");
rina.send("ঠান্ডা হয়ে যাচ্ছে");
mitu.send("lift-এ আছি");
await sleep(200);
console.log("in the lift, mitu heard", heard.mitu.length, "and waits to send", mitu.waiting());

mitu.socket.connect();
await sleep(400);
console.log(heard.mitu);
console.log("same for both:", heard.mitu.join() === heard.rina.join());

const { io } = await import("socket.io-client");
const raw = io(url, { auth: { name: "rina" }, forceNew: true });
const twice = { room: "hall", clientId: "one-click", text: "আসছি" };
console.log(await raw.emitWithAck("send", twice), await raw.emitWithAck("send", twice));
console.log(await raw.emitWithAck("send", { ...twice, room: "secret" }));

for (const socket of [raw, rina.socket, mitu.socket]) socket.close();
chat.io.close();
```

```text [আউটপুট]
in the lift, mitu heard 1 and waits to send 1
[
  '1 rina: চা হয়েছে',
  '2 rina: কোথায় তুমি?',
  '3 rina: ঠান্ডা হয়ে যাচ্ছে',
  '4 mitu: lift-এ আছি'
]
same for both: true
{ id: 5 } { id: 5 }
{ error: 'not your room' }
```

মিতু কিছু হারাননি, নিজের জমানো কথাও গেছে, আর একই `clientId` দুবার পাঠালে একই `id`, একটিই message।

## বলুন তো, `io.emit`-এর পরে save করলে?

অনেকে আগে `io.to(room).emit(...)`, পরে database-এ লেখেন, "দ্রুত হয় বলে"। কী হতে পারে?

::: details উত্তর দেখুন
Emit হলো, save ব্যর্থ: যাঁরা অনলাইনে ছিলেন তাঁরা দেখলেন, বাকিরা **কখনোই না**, আর refresh দিলে সবার কাছ থেকে উধাও। আগে সত্য, পরে খবর। SQLite বা PostgreSQL-এ একটি insert এক-দুই মিলিসেকেন্ড, টেরই পাওয়া যায় না।
:::

## সাধারণ ভুল

**১. সময় (`createdAt`) দিয়ে "এর পরের গুলো"।** একই মিলিসেকেন্ডে দুটি হলে একটি হারায়। বাড়তে থাকা id।

**২. Client-এর ঘড়ি বিশ্বাস।** ভুল থাকে। ক্রম ঠিক করে server।

**৩. Message `innerHTML` দিয়ে দেখানো।** [XSS](./security)। `textContent`।

## পাঁচ লাইনে সারাংশ

1. আগে database, তারপর emit।
2. Client-এর id দিয়ে দুবার ঠেকানো।
3. "কত পর্যন্ত পেয়েছি" দিয়ে হারানো ঠেকানো।
4. Join আগে, পড়া পরে।
5. প্রতি event-এ সদস্য কি না দেখা।

## হাতে-কলমে

যোগ করুন: (১) "দেখেছেন" চিহ্ন, (২) "লিখছেন...", (৩) [Redis adapter](./socketio) দিয়ে দুই server, (৪) অফলাইন থাকলে push notification।

::: details সমাধান
ইঙ্গিত: (১) প্রতি সদস্যের একটি সংখ্যা `read_until`, প্রতি message-এ আলাদা চিহ্ন নয়। (২) `volatile`, database-এ নয়। (৩) SQLite-এর জায়গায় PostgreSQL; id সেখানে ফাঁক রাখতে পারে (rollback-এ), তাই `last + 1`-এর বদলে server প্রতি message-এ আগেরটির id `prev` পাঠাক। (৪) `io.in(room).fetchSockets()`-এ যাঁরা নেই, তাঁদের জন্য [queue-তে](./jobs-queues) job।
:::

## রিভিশন

- দুটি আসল সমস্যা, দুটি নিয়ম
- `catch-up`-এ join আগে কেন?
- Emit আগে, save পরে হলে কার ক্ষতি?
