# ৫২. Log, Metrics ও Trace: চলন্ত App-এর চোখ

> **এই অধ্যায় শেষে পারবেন:** গোছানো log লিখতে, Prometheus-এর জন্য metrics দিতে, trace বুঝতে, আর কোন alert সত্যিই কাজের তা ঠিক করতে।
>
> **আগে জানা দরকার:** [Middleware](./advanced-express), [Debugging](./debugging)

## গল্প দিয়ে শুরু

রাত তিনটায় ফোন: "দোকান চলছে না।" রিনার তিনটি জিনিস লাগে। **ডায়েরি**: কে কখন কী করল (log)। **মিটার**: চুলার তাপ, ঘণ্টায় কত কাপ (metrics)। আর **একটি order-এর পুরো পথ**: কাউন্টারে ২ সেকেন্ড, রান্নাঘরে ৯ মিনিট (trace)। মিটার বলে "কিছু গোলমাল", পথ বলে "কোথায়", ডায়েরি বলে "কেন"।

## সহজ করে ভাবুন: তিন চোখ

| | প্রশ্ন | হাতিয়ার |
| --- | --- | --- |
| **Metrics** | কিছু কি খারাপ? কতটা? | Prometheus + Grafana |
| **Trace** | কোন ধাপে, কোন service-এ? | OpenTelemetry + Tempo/Jaeger |
| **Log** | ঠিক কী ঘটেছিল? | pino + Loki/Elastic |

## কোডে দেখি

### ১. গোছানো log

`console.log("order failed " + id)` মানুষ পড়ে, কিন্তু দশ লাখ লাইনে খুঁজবেন কীভাবে? প্রতি লাইন একটি **JSON** হলে যন্ত্রও পড়ে।

```bash
npm install express pino pino-http prom-client
```

```js [logger.js]
import { pino } from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: "shop" },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: { paths: ["password", "*.password", "req.headers.authorization", "req.headers.cookie"], censor: "[hidden]" },
});
```

```js [log.js]
import { logger } from "./logger.js";
const log = logger.child({ orderId: 41 });

log.info({ taka: 55 }, "order placed");
log.debug("nobody sees this");
log.warn({ user: { email: "rina@example.com", password: "secret" } }, "strange login");
try {
  null.taka;
} catch (error) {
  log.error({ err: new Error("payment failed", { cause: error }) }, "order lost");
}
```

```text [আউটপুট]
{"level":30,"time":"2026-12-25T18:45:01.599Z","service":"shop","orderId":41,"taka":55,"msg":"order placed"}
{"level":40,"time":"2026-12-25T18:45:01.599Z","service":"shop","orderId":41,"user":{"email":"rina@example.com","password":"[hidden]"},"msg":"strange login"}
{"level":50,"time":"2026-12-25T18:45:01.599Z","service":"shop","orderId":41,"err":{"type":"Error","message":"payment failed: Cannot read properties of null (reading 'taka')","stack":"Error: payment failed\n    at file:///home/rina/app/log.js:10:20\n    at #evaluateSync (node:internal/modules/esm/module_job:702:24)\n    at ModuleJobSync.runSync (node:internal/modules/esm/module_job:717:43)\n    at node:internal/modules/esm/loader:383:11\n    at TracingChannel.traceSync (node:diagnostics_channel:557:14)\n    at ModuleLoader.importForEntryPoint (node:internal/modules/esm/loader:372:21)\n    at Module.executeUserEntryPoint [as runMain] (node:internal/modules/run_main:184:34)\n    at node:internal/main/run_main_module:33:47\ncaused by: TypeError: Cannot read properties of null (reading 'taka')\n    at file:///home/rina/app/log.js:8:8\n    at #evaluateSync (node:internal/modules/esm/module_job:702:24)\n    at ModuleJobSync.runSync (node:internal/modules/esm/module_job:717:43)\n    at node:internal/modules/esm/loader:383:11\n    at TracingChannel.traceSync (node:diagnostics_channel:557:14)\n    at ModuleLoader.importForEntryPoint (node:internal/modules/esm/loader:372:21)\n    at Module.executeUserEntryPoint [as runMain] (node:internal/modules/run_main:184:34)\n    at node:internal/main/run_main_module:33:47"},"msg":"order lost"}
```

- **মান আলাদা ঘরে**, লেখার ভেতরে নয়: `{ taka: 55 }, "order placed"`। তখন "৫০০ টাকার বেশি সব order" খোঁজা যায়
- Error দিন `err` নামে, তাহলে stack আর cause-সহ যায়
- Log যায় **stdout**-এ, ফাইলে নয়। জমানো Docker বা cloud-এর কাজ
- নিজের চোখে দেখতে: `node app.js | npx pino-pretty`

| Level | কখন |
| --- | --- |
| `error` | কেউ দেখুক |
| `warn` | এবার চলে গেল, বাড়লে সমস্যা |
| `info` | স্বাভাবিক বড় ঘটনা |
| `debug` | খোঁজার সময় চালু |

### ২. প্রতি request-এ একটি id

```js [app.js]
import { randomUUID } from "node:crypto";
import express from "express";
import { pinoHttp } from "pino-http";
import { collectDefaultMetrics, Counter, Histogram, register } from "prom-client";
import { logger } from "./logger.js";

const app = express();
app.disable("x-powered-by");
app.use(
  pinoHttp({
    logger,
    genReqId: (req, res) => {
      const id = /^[\w-]{8,64}$/.test(req.headers["x-request-id"] ?? "") ? req.headers["x-request-id"] : randomUUID();
      res.setHeader("x-request-id", id);
      return id;
    },
    serializers: { req: ({ id, method, url }) => ({ id, method, url }), res: ({ statusCode }) => ({ statusCode }) },
    customLogLevel: (req, res, error) => (error || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
    autoLogging: { ignore: (req) => req.url === "/metrics" || req.url === "/health" },
  }),
);

collectDefaultMetrics();
const seconds = new Histogram({
  name: "http_seconds",
  help: "How long requests take",
  labelNames: ["method", "route", "status"],
  buckets: [0.01, 0.05, 0.1, 0.3, 1, 3],
});
const cups = new Counter({ name: "cups_sold_total", help: "Cups sold", labelNames: ["kind"] });

app.use((req, res, next) => {
  const stop = seconds.startTimer();
  res.on("finish", () => stop({ method: req.method, route: req.route?.path ?? "none", status: res.statusCode }));
  next();
});

app.get("/tea/:kind", async (req, res) => {
  if (req.params.kind === "poison") throw new Error("kitchen is on fire");
  req.log.info({ kind: req.params.kind }, "making tea");
  cups.inc({ kind: req.params.kind });
  res.json({ ready: req.params.kind });
});
app.get("/health", (req, res) => res.send("ok"));
app.get("/metrics", async (req, res) => res.type(register.contentType).send(await register.metrics()));
app.use((error, req, res, next) => {
  res.err = error;
  res.status(500).json({ error: "something went wrong", requestId: req.id });
});
app.listen(3000);
```

```bash [Terminal ১]
node app.js | jq --unbuffered -c '[.level, .req.id, .msg, .kind // .res.statusCode, .err.message]'
```

```bash
curl -H 'x-request-id: order-from-rina' localhost:3000/tea/milk; echo
curl -H 'x-request-id: order-from-mitu' localhost:3000/tea/poison; echo
```

```text [আউটপুট]
{"ready":"milk"}
{"error":"something went wrong","requestId":"order-from-mitu"}
```

```text [Terminal ১]
[30,"order-from-rina","making tea","milk",null]
[30,"order-from-rina","request completed",200,null]
[50,"order-from-mitu","request errored",500,"kitchen is on fire"]
```

ক্রেতা শুধু `requestId` বললেই এক খোঁজে তার পুরো গল্প। অন্য service ডাকলে একই id header-এ পাঠিয়ে দিন।

### ৩. Metrics: চারটি সোনার সংখ্যা

```bash
curl localhost:3000/metrics | grep -E '^(cups|http_seconds_(count|bucket.*le="0.3"))|^nodejs_eventloop_lag_p99'  | sed 's/\(lag_p99_seconds\) .*/\1 .../'
```

```text [আউটপুট]
nodejs_eventloop_lag_p99_seconds ...
http_seconds_bucket{le="0.3",method="GET",route="/tea/:kind",status="200"} 1
http_seconds_count{method="GET",route="/tea/:kind",status="200"} 1
http_seconds_bucket{le="0.3",method="GET",route="/tea/:kind",status="500"} 1
http_seconds_count{method="GET",route="/tea/:kind",status="500"} 1
cups_sold_total{kind="milk"} 1
```

| সংখ্যা | Prometheus-এ প্রশ্ন |
| --- | --- |
| **Traffic** | `sum(rate(http_seconds_count[5m]))` |
| **Errors** | `status=~"5.."`-এর ভাগ |
| **Latency** | `histogram_quantile(0.95, sum by (le) (rate(http_seconds_bucket[5m])))` |
| **Saturation** | event loop lag, memory, pool-এর অপেক্ষা |

**গড় নয়, p95।** ৯৯ জনের ১০ ms আর একজনের ১০ সেকেন্ড হলে গড় ১১০ ms, সুন্দর দেখায়, অথচ একজন চলে গেছেন।

Label-এ **কখনো** user id, order id বা আসল URL নয়: প্রতি আলাদা মানে নতুন একটি সারি, Prometheus-এর memory শেষ। `req.route.path` (`/tea/:kind`) ঠিক।

## Trace, code না বদলে

```bash [চালাবেন না]
npm install @opentelemetry/sdk-node @opentelemetry/auto-instrumentations-node
export OTEL_SERVICE_NAME=shop
export OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
node --import @opentelemetry/auto-instrumentations-node/register app.js
```

এতেই প্রতি request-এর ছবি পাবেন: Express ৪ ms → PostgreSQL ৩ ms → `stock` service ৮০০ ms → তার ভেতরে Redis। Service থেকে service-এ যায় `traceparent` header দিয়ে, নিজে থেকেই। সব request নয়, সাধারণত কয়েক শতাংশ আর সব error জমান।

**Alert কখন?** যখন **ব্যবহারকারী কষ্টে**: ৫ মিনিট ধরে ৫০০-র হার ২%-এর বেশি, বা p95 এক সেকেন্ডের বেশি। "CPU ৮০%" দিয়ে রাত তিনটায় কাউকে জাগাবেন না; সেটি দিনের কাজ। আর প্রতি alert-এ লেখা থাকুক: এখন কী করব।

Error-এর জন্য Sentry-র মতো হাতিয়ার একই ভুলগুলো এক সাথে জমায়, কোন release থেকে শুরু তা-ও বলে।

## বলুন তো, কোনটি খুঁজে পাবেন?

```js [চালাবেন না]
logger.info(`user ${id} paid ${taka} taka with ${method}`);
logger.info({ userId: id, taka, method }, "paid");
```
"গতকাল bKash-এ মোট কত টাকা এসেছে?"

::: details উত্তর দেখুন
দ্বিতীয়টি থেকে এক query-তে। প্রথমটিতে regex লিখে সংখ্যা বের করতে হবে, আর কেউ বাক্যটি একটু বদলালেই সব ভাঙে। (টাকার আসল হিসাব অবশ্য database-এ, log-এ নয়।)
:::

## সাধারণ ভুল

**১. পুরো `req.body` log।** Password, card number, ঠিকানা সব জমল। দরকারি ঘরই দিন।

**২. একই error পাঁচ জায়গায় log করে আবার `throw`।** এক ভুল পাঁচবার। একবার, সবার ওপরে।

**৩. `/health` প্রতি ৫ সেকেন্ডে log।** আসল লাইন হারিয়ে যায়। `autoLogging.ignore`।

**৪. একশো alert।** কেউ আর দেখে না। যা দেখে কেউ কিছু করবে না, তা alert নয়।

## পাঁচ লাইনে সারাংশ

1. Log মানে JSON লাইন, stdout-এ।
2. প্রতি request-এ একটি id।
3. চার সংখ্যা: traffic, errors, latency, saturation।
4. গড় নয়, p95।
5. Alert ব্যবহারকারীর কষ্টে, CPU-তে নয়।

## নিজেকে যাচাই করুন

**১. pino কেন, winston নয়?**

::: details উত্তর
দুটিই চলে। pino দ্রুত, আর শুরু থেকেই JSON।
:::

**২. Log কতদিন?**

::: details উত্তর
সাধারণত ১৪-৩০ দিন; ব্যক্তিগত তথ্য থাকলে কম।
:::

**৩. ছোট project-এ কতটুকু?**

::: details উত্তর
pino, `/health`, আর একটি uptime checker। বাকিটা দরকারে।
:::

## হাতে-কলমে

`logStep(name, work)` লিখুন: `work` চালায়, কত সময় লাগল তা `info`-তে, ব্যর্থ হলে `error`-এ লেখে, আর error আবার ছুড়ে দেয়।

::: details সমাধান
```js [step.js]
import { setTimeout as sleep } from "node:timers/promises";
import { logger } from "./logger.js";

async function logStep(name, work) {
  const start = performance.now();
  const ms = () => Math.round((performance.now() - start) / 10) * 10;
  try {
    const result = await work();
    logger.info({ step: name, ms: ms() }, "step done");
    return result;
  } catch (error) {
    logger.error({ step: name, ms: ms(), reason: error.message }, "step failed");
    throw error;
  }
}
await logStep("boil water", () => sleep(52));
await logStep("add milk", async () => { throw new Error("no milk"); }).catch(() => {});
```

```text [আউটপুট]
{"level":30,"time":"2026-12-25T18:45:15.364Z","service":"shop","step":"boil water","ms":50,"msg":"step done"}
{"level":50,"time":"2026-12-25T18:45:15.365Z","service":"shop","step":"add milk","ms":0,"reason":"no milk","msg":"step failed"}
```
:::

## রিভিশন

- তিন চোখ, তিন প্রশ্ন
- চারটি সোনার সংখ্যা বলুন
- Label-এ user id কেন নয়?
