# 🛠 Part 8: Project ও Revision

SSE, WebSocket, queue, broker, GraphQL, RPC, Nest, microservice: অনেক হাতিয়ার। সবচেয়ে বড় দক্ষতা হলো কোনটি **না** নেওয়া।

## Project: রান্নাঘরের পর্দা

- `POST /orders`: order নেয়, সাথে সাথে ২০২ দেয়, চা বানানো queue-তে
- Worker চা বানায়, তিন ধাপে অবস্থা বদলায়: `waiting → making → ready`
- `GET /orders/:id/events`: ক্রেতা SSE-তে অবস্থা দেখেন; দেরিতে এলেও এখনকার অবস্থা পান
- API আর worker আলাদা process, মাঝে Redis

```bash
npm install express bullmq ioredis
```

::: details একটি সমাধান
```js [shared.js]
import { Redis } from "ioredis";

const url = process.env.REDIS_URL ?? "redis://localhost:6379";
export const connection = { url };
export const redis = new Redis(url);
export const newSubscriber = () => new Redis(url);

export async function setStatus(id, status) {
  await redis.set(`order:${id}`, status, "EX", 3600);
  await redis.publish(`order:${id}`, status);
}
```

```js [worker.js]
import { setTimeout as sleep } from "node:timers/promises";
import { Worker } from "bullmq";
import { connection, setStatus } from "./shared.js";

new Worker(
  "kitchen",
  async ({ data: { id, item } }) => {
    await setStatus(id, "making");
    await sleep(500);
    await setStatus(id, "ready");
    console.log(`${item} is ready`);
  },
  { connection, concurrency: 2 },
);
```

```js [api.js]
import { Queue } from "bullmq";
import express from "express";
import { connection, newSubscriber, redis, setStatus } from "./shared.js";

const kitchen = new Queue("kitchen", { connection, defaultJobOptions: { attempts: 3, removeOnComplete: true } });
const app = express();
app.use(express.json());

app.post("/orders", async (req, res) => {
  const id = await redis.incr("orders");
  await setStatus(id, "waiting");
  await kitchen.add("make", { id, item: String(req.body?.item ?? "tea") });
  res.status(202).location(`/orders/${id}/events`).json({ id });
});

app.get("/orders/:id/events", async (req, res) => {
  const key = `order:${req.params.id}`;
  const subscriber = newSubscriber();
  res.on("close", () => subscriber.disconnect());
  const send = (status) => {
    res.write(`data: ${status}\n\n`);
    if (status === "ready") res.end();
  };

  const early = [];
  let live = false;
  subscriber.on("message", (_, status) => (live ? send(status) : early.push(status)));
  await subscriber.subscribe(key);
  const now = await redis.get(key);
  if (!now) return res.status(404).json({ error: "no such order" });

  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
  send(now);
  live = true;
  early.filter((status) => status !== now).forEach(send);
});
app.listen(3000);
```

```bash [Terminal ১]
node worker.js
```

```bash [Terminal ২]
node api.js
```

```bash
curl localhost:3000/orders -H 'content-type: application/json' -d '{"item":"milk tea"}'; echo
curl --no-buffer --max-time 3 localhost:3000/orders/1/events | grep ready
echo "late visitor:"
curl --max-time 1 localhost:3000/orders/1/events
curl localhost:3000/orders/99/events; echo
```

```text [আউটপুট]
{"id":1}
data: ready
late visitor:
data: ready

{"error":"no such order"}
```

আগে `subscribe`, **তারপর** `get`। উল্টো হলে মাঝের ফাঁকে `ready` এলে ক্রেতা চিরকাল দাঁড়িয়ে থাকতেন।
:::

## মিশ্র প্রশ্ন

**১. শুধু "order হয়েছে" জানাতে কেউ WebSocket বসাচ্ছেন।**

::: details উত্তর
SSE যথেষ্ট, আর নিজে থেকে আবার জোড়ে। ([Real-time](./realtime-communication))
:::

**২. একই email দুবার যাচ্ছে।**

::: details উত্তর
Job অন্তত একবার চলে, দুবারও পারে। Idempotent করুন। ([Job](./jobs-queues))
:::

**৩. একটি খারাপ message পুরো queue আটকে রেখেছে।**

::: details উত্তর
চেষ্টার সীমা আর dead letter queue। ([Message queue](./message-queues))
:::

**৪. দুই server চালু করার পর chat-এর অর্ধেক মানুষ message পান না।**

::: details উত্তর
প্রতি server শুধু নিজের socket চেনে। Redis adapter। ([Socket.IO](./socketio))
:::

**৫. GraphQL-এ ৫০ জন ক্রেতা চাইলে ৫১টি query।**

::: details উত্তর
DataLoader। ([GraphQL](./graphql))
:::

**৬. তিনজনের দল, নতুন product, "microservice দিয়ে শুরু করি?"**

::: details উত্তর
Modular monolith। দেয়াল রাখুন, network নয়। ([Microservice](./microservices))
:::

**৭. Order save হলো, কিন্তু গুদাম খবর পেল না।**

::: details উত্তর
Save আর publish-এর মাঝে process মরেছে। Outbox। ([Message queue](./message-queues))
:::

## নিজেকে টিক দিন

- [ ] Polling, SSE, WebSocket-এর মধ্যে কারণসহ বাছতে পারি
- [ ] ধীর কাজ request-এ রাখি না
- [ ] Ack, retry, dead letter, idempotency: চারটির সম্পর্ক বলতে পারি
- [ ] "microservice লাগবে?" প্রশ্নে আগে "কেন?" জিজ্ঞেস করি
