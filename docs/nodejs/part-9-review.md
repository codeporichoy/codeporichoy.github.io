# 🛠 Part 9: Project ও Revision

App লেখা অর্ধেক কাজ, বাকি অর্ধেক তাকে বাঁচিয়ে রাখা। এই Part-এর সব এক জায়গায় আনুন।

## Project: Production-এর জন্য তৈরি একটি API

ছোট একটি server, কিন্তু সব অভ্যাসসহ:

- Setting শুরুতেই যাচাই; `/health`, `/ready`, `/metrics`
- প্রতি request-এ id, JSON log
- `/price` একটি বাইরের সেবা ডাকে: timeout, দুবার চেষ্টা, না পেলে শেষ জানা দাম
- `SIGTERM`-এ গুছিয়ে বিদায়

```bash
npm install express pino pino-http prom-client
```

::: details একটি সমাধান
```js [price-service.js]
import { createServer } from "node:http";
let calls = 0;
createServer((req, res) => {
  calls++;
  if (calls === 2) return res.writeHead(503).end();
  if (calls > 3) return;
  res.end(JSON.stringify({ taka: 15 }));
}).listen(4000);
```

```js [app.js]
import { setTimeout as sleep } from "node:timers/promises";
import express from "express";
import { pino } from "pino";
import { pinoHttp } from "pino-http";
import { Counter, register } from "prom-client";

const { PORT = "3000", PRICE_URL } = process.env;
if (!URL.canParse(PRICE_URL)) {
  console.error("PRICE_URL must be a url");
  process.exit(1);
}
const logger = pino({ base: undefined, timestamp: false });
const fallbacks = new Counter({ name: "price_fallbacks_total", help: "Times we answered with the last known price" });

let lastPrice;
async function getPrice(log) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(PRICE_URL, { signal: AbortSignal.timeout(300) });
      if (!res.ok) throw new Error(`status ${res.status}`);
      lastPrice = await res.json();
      return { ...lastPrice, fresh: true };
    } catch (error) {
      log.warn({ attempt, reason: error.message }, "price service failed");
      if (attempt < 2) await sleep(Math.random() * 100);
    }
  }
  if (!lastPrice) throw new Error("no price at all");
  fallbacks.inc();
  return { ...lastPrice, fresh: false };
}

let closing = false;
let next = 1;
const app = express();
app.get("/health", (req, res) => res.send("ok"));
app.get("/ready", (req, res) => res.sendStatus(closing ? 503 : 200));
app.get("/metrics", async (req, res) => res.type(register.contentType).send(await register.metrics()));
app.use(pinoHttp({ logger, genReqId: () => next++, serializers: { req: ({ id }) => ({ id }), res: ({ statusCode }) => ({ statusCode }) }, customAttributeKeys: { responseTime: "ms" } }));
app.get("/price", async (req, res) => res.json(await getPrice(req.log)));
app.use((error, req, res, next) => {
  req.log.error({ reason: error.message }, "request failed");
  res.status(503).set("Retry-After", "5").json({ error: "try again soon", requestId: req.id });
});

const server = app.listen(Number(PORT));
process.on("SIGTERM", async () => {
  closing = true;
  await sleep(200);
  server.close(() => logger.info("bye"));
});
```

```bash [Terminal ২]
node price-service.js
```

```bash [Terminal ১]
PRICE_URL=http://localhost:4000 node app.js
```

```bash
for i in 1 2 3; do curl localhost:3000/price; echo; done
curl localhost:3000/metrics | grep '^price'
pkill -TERM -f 'node app.js'
```

```text [আউটপুট]
{"taka":15,"fresh":true}
{"taka":15,"fresh":true}
{"taka":15,"fresh":false}
price_fallbacks_total 1
```

```text [Terminal ১]
{"level":30,"req":{"id":1},"res":{"statusCode":200},"ms":34,"msg":"request completed"}
{"level":40,"req":{"id":2},"attempt":1,"reason":"status 503","msg":"price service failed"}
{"level":30,"req":{"id":2},"res":{"statusCode":200},"ms":97,"msg":"request completed"}
{"level":40,"req":{"id":3},"attempt":1,"reason":"The operation was aborted due to timeout","msg":"price service failed"}
{"level":40,"req":{"id":3},"attempt":2,"reason":"The operation was aborted due to timeout","msg":"price service failed"}
{"level":30,"req":{"id":3},"res":{"statusCode":200},"ms":622,"msg":"request completed"}
{"level":30,"msg":"bye"}
```

প্রথমবার ঠিক, দ্বিতীয়বার ৫০৩ পেয়ে আবার চেষ্টায় ঠিক, তৃতীয়বার বাইরের সেবা ঝুলে গেছে, তবু ক্রেতা শেষ জানা দাম পেলেন, আর metrics-এ তার চিহ্ন রইল।
:::

## মিশ্র প্রশ্ন

**১. প্রতি deploy-এ কয়েকজন `502` পান।**

::: details উত্তর
`SIGTERM`-এ গুছিয়ে থামা নেই, বা `/ready` দেখার আগেই রাস্তা ঘোরানো। ([Reliability](./reliability))
:::

**২. Database এক মিনিট পড়ল, সব container restart হতে লাগল।**

::: details উত্তর
Liveness check-এ database দেখা হচ্ছে। ([Reliability](./reliability))
:::

**৩. Memory ধীরে ধীরে বাড়ে, দুদিন পরপর crash।**

::: details উত্তর
সীমাহীন `Map` বা না-সরানো listener। দুটি heap snapshot তুলনা। ([Debugging](./debugging), [Performance](./performance))
:::

**৪. একটি report চাইলে পুরো site থেমে যায়।**

::: details উত্তর
CPU-র কাজ event loop-এ। Worker thread বা queue। ([Worker](./workers-cluster))
:::

**৫. Image ১.৪ GB।**

::: details উত্তর
`.dockerignore` নেই, devDependencies ভেতরে, এক ধাপের build। ([Docker](./docker))
:::

**৬. Prometheus-এর memory শেষ।**

::: details উত্তর
Label-এ user id বা পুরো URL। ([Monitoring](./logging-monitoring))
:::

**৭. App-এর copy ২ থেকে ১০ করতেই database "too many clients"।**

::: details উত্তর
Copy × pool > ১০০। Pool ছোট করুন বা PgBouncer। ([PostgreSQL](./postgres))
:::

## নিজেকে টিক দিন

- [ ] Request id দিয়ে একজনের পুরো গল্প বের করতে পারি
- [ ] CPU profile নিয়ে দোষী লাইন ধরেছি
- [ ] চলতি request না হারিয়ে app থামাতে পারি
- [ ] Rollback একবার মহড়া দিয়েছি
- [ ] যোগ করার আগে জিজ্ঞেস করি: কোন সংখ্যা এটি চাইছে?
