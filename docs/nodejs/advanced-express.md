# ২১. Middleware ও Error Handler

> **এই অধ্যায় শেষে পারবেন:** প্রতিটি request-এর পথে লাগবে এমন কাজ (log, login, ভুল) একবার লিখে সবখানে বসাতে।
>
> **আগে জানা দরকার:** [Express](./express), [ভুল সামলানো](./error-handling)

## গল্প দিয়ে শুরু

বিমানবন্দর। টিকিট দেখা, ব্যাগ scan, পাসপোর্ট, তারপর গেট। প্রতিটি কাউন্টার একই প্রশ্ন করে: "ঠিক আছে? **পরেরজনের কাছে যান**। ঠিক নেই? **এখানেই শেষ**।" কোনো পাইলট নিজে পাসপোর্ট দেখেন না। Middleware হলো কাউন্টার, route হলো পাইলট।

## সহজ করে ভাবুন: সারি ধরে কাউন্টার

```mermaid
flowchart LR
  R[request] --> A[log] --> B[json] --> C[login?] --> D[route] --> S[response]
  C -->|না| E[error handler]
  D -->|ভুল| E --> S
```

`next()` মানে পরের কাউন্টার। `next(error)` বা `throw` মানে সোজা error handler।

## কোডে দেখি

### ১. নিজের কাউন্টার

```bash
npm install express
```

```js [middleware.js]
import { randomUUID } from "node:crypto";

export function requestLog(req, res, next) {
  req.id = randomUUID();
  const start = performance.now();
  res.on("finish", () => {
    const ms = Math.round(performance.now() - start);
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms} ms`);
  });
  next();
}

export const onlyRole = (role) => (req, res, next) => {
  if (req.get("x-role") !== role) throw new HttpError(403, `only for ${role}`);
  next();
};

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function onError(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = error.status ?? 500;
  if (status >= 500) console.error(error.message);
  res.status(status).json({
    error: status >= 500 ? "something went wrong" : error.message,
    requestId: req.id,
  });
}
```

- `requestLog`: `finish` শুনে লেখে, কারণ status আগে জানা থাকে না
- `onlyRole("admin")`: function দেয় function, তাই setting দেওয়া যায়
- `onError`: **চারটি** parameter, Express গুনেই বোঝে

### ২. বসানো: ক্রমই সব

```js [app.js]
import express from "express";
import { HttpError, onError, onlyRole, requestLog } from "./middleware.js";

const app = express();
app.use(requestLog);
app.use(express.json({ limit: "20kb" }));

app.get("/tea", (req, res) => res.json({ name: "tea" }));

app.get("/tea/:id", async (req, res) => {
  const tea = await findTea(req.params.id);
  if (!tea) throw new HttpError(404, "no such tea");
  res.json(tea);
});
app.delete("/tea/:id", onlyRole("admin"), (req, res) => res.sendStatus(204));

app.use((req, res) => {
  throw new HttpError(404, `no route ${req.path}`);
});
app.use(onError);
app.listen(3000);

async function findTea(id) {
  if (id === "boom") throw new Error("database password is hunter2");
  return id === "1" ? { id: 1, name: "milk tea" } : null;
}
```

```bash [Terminal ১]
node app.js
```

```bash
api() { curl -w '\n' "$@"; }
api localhost:3000/tea/1
api localhost:3000/tea/9
api localhost:3000/tea/boom
api -X DELETE localhost:3000/tea/1
api -X DELETE localhost:3000/tea/1 -H 'x-role: admin'
api localhost:3000/tea -H 'content-type: application/json' -d '{bad'
```

```text [আউটপুট]
{"id":1,"name":"milk tea"}
{"error":"no such tea","requestId":"fbb36416-5b98-4a30-985b-b7f613cb5238"}
{"error":"something went wrong","requestId":"cd8a3ac6-7d91-4540-a86f-736f835a3d3f"}
{"error":"only for admin","requestId":"4c3a7b39-4a58-458b-be42-ac281b27d309"}

{"error":"Expected property name or '}' in JSON at position 1 (line 1 column 2)","requestId":"a8fc246e-389c-41c0-8a5d-830b22e490a4"}
```

```text [Terminal ১]
GET /tea/1 200 4 ms
GET /tea/9 404 1 ms
database password is hunter2
GET /tea/boom 500 1 ms
DELETE /tea/1 403 1 ms
DELETE /tea/1 204 1 ms
POST /tea 400 5 ms
```

দেখুন তিনটি জিনিস: `async` route-এর `throw` নিজেই পৌঁছেছে; ভেতরের password বাইরে যায়নি, শুধু log-এ; আর খারাপ JSON-এ Express নিজেই ৪০০ দিয়েছে।

(`x-role` header শুধু উদাহরণ, যে কেউ লিখে দিতে পারে! আসলটি [Part 6-এ](./authorization)।)

### ৩. তৈরি কাউন্টার

| Package | কাজ |
| --- | --- |
| `helmet` | নিরাপত্তার header ([অধ্যায় ৩৮](./security)) |
| `cors` | অন্য domain-এর frontend |
| `express-rate-limit` | বেশি ডাকলে থামানো |
| `pino-http` | গোছানো log ([অধ্যায় ৫২](./logging-monitoring)) |

`compression` সাধারণত লাগে না, সামনের Nginx বা CDN করে দেয়।

### ৪. Request-এর সাথে তথ্য, হাতে হাতে না দিয়ে

```js [context.js]
import { AsyncLocalStorage } from "node:async_hooks";
import { setTimeout as sleep } from "node:timers/promises";

const context = new AsyncLocalStorage();
const log = (message) => console.log(`[${context.getStore()?.id ?? "-"}] ${message}`);

async function saveOrder() {
  await sleep(10);
  log("order saved");
}
await Promise.all([
  context.run({ id: "rina" }, saveOrder),
  context.run({ id: "mitu" }, saveOrder),
]);
log("outside");
```

```bash
node context.js
```

```text [আউটপুট]
[rina] order saved
[mitu] order saved
[-] outside
```

`saveOrder`-কে id দেওয়া হয়নি, তবু সে জানে কার কাজ করছে, `await`-এর পরেও। Middleware-এ `context.run({ id: req.id }, next)` দিলে গভীরের যেকোনো log-এ request-এর id বসে যায়।

## বলুন তো, কী হবে?

```js [quiz.js]
import express from "express";
const app = express();
app.use((req, res, next) => {
  console.log("checking ticket");
});
app.get("/", (req, res) => res.send("welcome"));
app.listen(3006);
```
```bash [Terminal ২]
node quiz.js
```
```bash
curl --max-time 1 localhost:3006 || echo "still waiting..."
```

::: details উত্তর দেখুন
```text [আউটপুট]
curl: (28) Operation timed out after 1002 milliseconds with 0 bytes received
still waiting...
```

`next()` নেই, উত্তরও নেই: যাত্রী কাউন্টারে দাঁড়িয়েই থাকে। প্রতিটি middleware-এ হয় `next()`, নয় উত্তর, নয় `throw`।
:::

## সাধারণ ভুল

**১. `app.use(onError)` route-এর আগে।** কখনো ডাকা হবে না। সবার **শেষে**।

**২. Error handler-এ তিন parameter।** Express একে সাধারণ middleware ভাবে। `next` ব্যবহার না করলেও লিখুন।

**৩. `next()`-এর পরেও কোড।** উত্তর যাওয়ার পর আবার চলে। `return next()`।

**৪. সবকিছু global `app.use`-এ।** শুধু যেখানে লাগে সেখানে বসান, যেমন `onlyRole`।

## পাঁচ লাইনে সারাংশ

1. Middleware হলো সারির কাউন্টার।
2. `next()`, উত্তর, বা `throw`: একটি চাই-ই।
3. ক্রম ঠিক করে কে আগে।
4. Error handler শেষে, চার parameter।
5. ৫০০-র আসল কথা শুধু log-এ।

## নিজেকে যাচাই করুন

**১. `next("route")`?**

::: details উত্তর
এই route-এর বাকি handler বাদ দিয়ে পরের মেলানো route-এ যায়।
:::

**২. Middleware না সাধারণ function?**

::: details উত্তর
সব route-এ লাগলে middleware। একটিতে লাগলে handler-এর ভেতরে ডাকুন, পড়তে সহজ।
:::

**৩. `req.user = ...` রাখা কি ঠিক?**

::: details উত্তর
হ্যাঁ, রীতি। TypeScript-এ type বাড়াতে হয়।
:::

## হাতে-কলমে

`slowDown(ms)`: `ms`-এর বেশি লাগলে `console.warn` করে এমন middleware।

::: details সমাধান
```js [slow.js]
import express from "express";
import { setTimeout as sleep } from "node:timers/promises";

const warnIfSlow = (limit) => (req, res, next) => {
  const start = performance.now();
  res.on("finish", () => {
    if (performance.now() - start > limit) console.warn(`SLOW ${req.originalUrl}`);
  });
  next();
};
const app = express();
app.use(warnIfSlow(100));
app.get("/fast", (req, res) => res.end());
app.get("/slow", async (req, res) => {
  await sleep(200);
  res.end();
});
app.listen(3007);
```
```bash [Terminal ২]
node slow.js
```
```bash
curl localhost:3007/fast
curl localhost:3007/slow
```
```text [Terminal ২]
SLOW /slow
```
:::

## রিভিশন

- Middleware-এর তিনটি বৈধ শেষ কী?
- Error handler Express কীভাবে চেনে?
- ৫০০-এ user-কে আসল message কেন নয়?
