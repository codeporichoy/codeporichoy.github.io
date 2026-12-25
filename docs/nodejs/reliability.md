# ৫৫. Reliability: ভাঙবেই, তবু চলবে

> **এই অধ্যায় শেষে পারবেন:** গুছিয়ে বন্ধ হতে, health check দিতে, timeout-retry-circuit breaker ঠিকভাবে বসাতে, আর একটি অংশ পড়লেও বাকিটা চালু রাখতে।
>
> **আগে জানা দরকার:** [Error handling](./error-handling), [Process](./process-env)

## গল্প দিয়ে শুরু

বিদ্যুৎ যাবেই, গ্যাস ফুরাবেই, দুধওয়ালা একদিন আসবেই না। রিনার দোকান তবু খোলা: মোমবাতি আছে, দুধ না এলে লাল চা, আর বন্ধ করার সময় তিনি আলো নিভিয়ে দৌড় দেন না, **যাঁরা বসে আছেন তাঁদের চা শেষ হতে দেন**। Reliability মানে না-ভাঙা নয়, ভাঙলে সুন্দরভাবে সামলানো।

## সহজ করে ভাবুন: পাঁচটি অভ্যাস

| অভ্যাস | প্রশ্ন |
| --- | --- |
| Graceful shutdown | Deploy-এর সময় চলতি request-এর কী হয়? |
| Health check | Platform কীভাবে জানবে আমি ঠিক আছি? |
| Timeout | কতক্ষণ দাঁড়াব? |
| Retry + jitter | আবার চেষ্টা, ভিড় না বাড়িয়ে |
| Circuit breaker + fallback | ওরা পড়ে গেছে, আমি কী দেখাব? |

## কোডে দেখি

### ১. গুছিয়ে বন্ধ

```bash
npm install express
```

```js [server.js]
import { setTimeout as sleep } from "node:timers/promises";
import express from "express";

const app = express();
let closing = false;

app.get("/health", (req, res) => res.send("alive"));
app.get("/ready", (req, res) => res.status(closing ? 503 : 200).send(closing ? "closing" : "ready"));
app.get("/slow", async (req, res) => {
  await sleep(1000);
  res.send("your tea, sir");
});

const server = app.listen(3000, () => console.log("open"));

async function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`${signal}: no new customers`);
  setTimeout(() => {
    console.log("took too long, leaving");
    process.exit(1);
  }, 10_000).unref();

  await sleep(Number(process.env.DRAIN_MS ?? 300));
  await new Promise((done) => server.close(done));
  // এখানে: await pool.end(); await redis.quit(); await worker.close();
  console.log("everyone served, bye");
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
```

```bash [Terminal ১]
node server.js
```

```bash
curl localhost:3000/slow > tea.txt &
sleep 0.2
pkill -TERM -f 'node server.js'
sleep 0.1
curl -w ' [%{http_code}]\n' localhost:3000/ready
wait %1; cat tea.txt; echo
```

```text [আউটপুট]
closing [503]
your tea, sir
```

```text [Terminal ১]
open
SIGTERM: no new customers
everyone served, bye
```

ধীর request-টি মাঝপথে `SIGTERM` এলেও চা পেলেন। কেন `sleep(DRAIN_MS)`? Load balancer "আমি বন্ধ হচ্ছি" জানতে একটু সময় নেয়; সেই ফাঁকে আসা request-ও যেন উত্তর পায়। Production-এ সাধারণত ৫-১০ সেকেন্ড, আর platform-এর ধৈর্য (Kubernetes-এ ৩০ সেকেন্ড) তার চেয়ে বেশি।

### ২. দুই রকম health

| | `/health` (liveness) | `/ready` (readiness) |
| --- | --- | --- |
| প্রশ্ন | Process বেঁচে আছে? | এখন request নিতে পারি? |
| না হলে | Restart | শুধু request পাঠানো বন্ধ |
| Database দেখবে? | **না** | সাবধানে |

`/health`-এ database দেখলে, database এক মিনিট পড়লে platform আপনার **সব** copy restart করবে। সমস্যা এক থেকে দুই হয়।

### ৩. Timeout আর retry

```js [retry.js]
import { setTimeout as sleep } from "node:timers/promises";

export async function retry(work, { times = 4, base = 100, max = 2000, worthIt = () => true, random = Math.random } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work(attempt);
    } catch (error) {
      if (attempt === times || !worthIt(error)) throw error;
      const limit = Math.min(max, base * 2 ** (attempt - 1));
      await sleep(random() * limit);
    }
  }
}
```

```js [use-retry.js]
import { retry } from "./retry.js";
class HttpError extends Error {
  constructor(status) {
    super(`status ${status}`);
    this.status = status;
  }
}
const worthIt = (error) => !(error instanceof HttpError) || error.status === 429 || error.status >= 500;

const answer = await retry(async (attempt) => {
  console.log("try", attempt);
  if (attempt < 3) throw new HttpError(503);
  return "ok";
}, { worthIt });
console.log(answer);

await retry(async (attempt) => {
  console.log("try", attempt);
  throw new HttpError(400);
}, { worthIt }).catch((error) => console.log("gave up:", error.message));
```

```text [আউটপুট]
try 1
try 2
try 3
ok
try 1
gave up: status 400
```

- **`random() * limit`** (jitter): সবাই ঠিক ১ সেকেন্ড পরে ফিরলে আবার একসাথে ধাক্কা। এলোমেলো হলে ছড়ায়
- **৪০০ আবার নয়**: ভুল চিঠি দশবার পাঠালেও ভুল
- **শুধু idempotent কাজ**: payment আবার পাঠাতে [`Idempotency-Key`](./rest-api) লাগে
- তিন স্তরে তিনবার করে = ২৭ বার! Retry এক জায়গায়, সাধারণত সবচেয়ে বাইরে

### ৪. Circuit breaker: ফিউজ

দুধওয়ালা অসুস্থ। প্রতি ক্রেতার জন্য তাকে ফোন করে এক মিনিট দাঁড়ানো? পাঁচবার না পেলে আধ ঘণ্টা আর ফোন নয়, লাল চা।

```js [breaker.js]
export function breaker(work, { failures = 3, rest = 1000, now = Date.now } = {}) {
  let count = 0;
  let openUntil = 0;
  return async (...args) => {
    if (now() < openUntil) throw new Error("circuit open");
    try {
      const result = await work(...args);
      count = 0;
      return result;
    } catch (error) {
      if (++count >= failures) openUntil = now() + rest;
      throw error;
    }
  };
}

let clock = 0;
let calls = 0;
let healthy = false;
const milk = breaker(async () => {
  calls++;
  if (!healthy) throw new Error("no milk");
  return "milk tea";
}, { now: () => clock });
const order = () => milk().catch((error) => `black tea (${error.message})`);

for (let i = 0; i < 5; i++) console.log(await order());
console.log("calls to the milkman:", calls);
healthy = true;
clock += 1000;
console.log(await order());
```

```text [আউটপুট]
black tea (no milk)
black tea (no milk)
black tea (no milk)
black tea (circuit open)
black tea (circuit open)
calls to the milkman: 3
milk tea
```

ফিউজ কাটার পর উত্তর সাথে সাথে, আর অসুস্থ সেবা দম নেওয়ার সময় পায়। বিরতির পরে প্রথম ডাকটি পরীক্ষা। Package চাইলে `opossum`।

## কম দিয়েও চলা

সব জিনিস সমান জরুরি নয়:

| ভেঙেছে | খারাপ উত্তর | ভালো উত্তর |
| --- | --- | --- |
| "আপনার পছন্দ" সেবা | পুরো পাতা ৫০০ | জনপ্রিয় পণ্যের তালিকা |
| Redis cache | ৫০০ | [ধীরে, database থেকে](./caching) |
| Email সেবা | Order ব্যর্থ | Order হলো, email [queue-তে](./jobs-queues) |
| চাপ অতিরিক্ত | সবাই ধীর | কিছু লোককে দ্রুত `503` + `Retry-After` |

আর **timeout-এর সিঁড়ি**: ভেতরেরটি ছোট। Browser ১০ সেকেন্ড > gateway ৮ > আপনার API ৫ > database ২। উল্টো হলে উপরের জন চলে গেছে, নিচে তবু কাজ চলছে।

Backup-ও reliability। আর যে backup **ফিরিয়ে দেখা হয়নি**, তা backup নয়, আশা।

## বলুন তো, কোথায় সমস্যা?

```js [চালাবেন না]
process.on("uncaughtException", (error) => {
  console.error(error);
});
```

::: details উত্তর দেখুন
App ভুল অবস্থায় চলতেই থাকে: অর্ধেক-হওয়া কাজ, না-ফেরা connection। Log করে **বেরিয়ে যান**; restart-এর কাজ platform-এর। Handler না দিলেও Node ঠিক এটিই করে। ([Error handling](./error-handling))
:::

## সাধারণ ভুল

**১. `fetch`-এ timeout নেই।** ওরা ঝুললে আপনিও ঝোলেন, একে একে সব request। `AbortSignal.timeout(3000)`।

**২. Dockerfile-এ `CMD npm start`।** npm মাঝে থাকায় `SIGTERM` ঠিকমতো পৌঁছায় না। `CMD ["node", "server.js"]`।

**৩. `server.close()` চিরকাল ঝুলে থাকে।** খোলা WebSocket বা SSE। সেগুলো নিজে বন্ধ করুন, আর একটি শেষ সীমা রাখুন।

## পাঁচ লাইনে সারাংশ

1. SIGTERM: নতুন নয়, চলতিগুলো শেষ, তারপর বিদায়।
2. /health-এ database নয়।
3. প্রতি বাইরের ডাকে timeout।
4. Retry: সীমিত, এলোমেলো বিরতি, শুধু নিরাপদ কাজে।
5. বারবার ব্যর্থ হলে ফিউজ আর fallback।

## নিজেকে যাচাই করুন

**১. PM2 বা `restart: always` কি যথেষ্ট?**

::: details উত্তর
Crash-এর পরে তোলে, কিন্তু চলতি request হারায়। দুটিই লাগে।
:::

**২. ৯৯.৯% মানে মাসে কতক্ষণ বন্ধ?**

::: details উত্তর
প্রায় ৪৩ মিনিট।
:::

**৩. পরীক্ষা করব কীভাবে?**

::: details উত্তর
নিজে ভাঙুন: চলন্ত অবস্থায় database থামান, network ধীর করুন, দেখুন কী হয়।
:::

## হাতে-কলমে

`withTimeout(work, ms, fallback)` লিখুন: সময় পেরোলে `fallback` দেয়, আর `work`-কে `signal` দিয়ে থামতে বলে।

::: details সমাধান
```js [with-timeout.js]
import { setTimeout as sleep } from "node:timers/promises";

async function withTimeout(work, ms, fallback) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("too slow")), ms);
  try {
    return await work(controller.signal);
  } catch (error) {
    if (controller.signal.aborted) return fallback;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
const suggestions = (ms) => (signal) => sleep(ms, ["for you"], { signal });
console.log(await withTimeout(suggestions(10), 100, ["popular tea"]));
console.log(await withTimeout(suggestions(500), 100, ["popular tea"]));
```

```text [আউটপুট]
[ 'for you' ]
[ 'popular tea' ]
```

"থামার কারণে ব্যর্থ" আর "সত্যিকার ব্যর্থ" আলাদা: দ্বিতীয়টি লুকানো হয় না।
:::

## রিভিশন

- `/health` আর `/ready`: কে কী করে?
- Jitter ছাড়া retry কী ক্ষতি করে?
- Circuit breaker-এর তিন অবস্থা, দুধওয়ালার গল্পে
