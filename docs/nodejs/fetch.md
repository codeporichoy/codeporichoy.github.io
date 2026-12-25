# ১৪. fetch: অন্য server-এর সাথে কথা

> **এই অধ্যায় শেষে পারবেন:** অন্য API ডাকতে, আর সে ধীর হলে, ভুল দিলে বা একেবারে চুপ থাকলে নিজের app বাঁচাতে।
>
> **আগে জানা দরকার:** [HTTP](./http-server)

## গল্প দিয়ে শুরু

বন্ধুকে ফোন দিলেন, ধরছে না। আপনি কি সারাদিন কানে ফোন ধরে দাঁড়িয়ে থাকবেন? না। **দশ সেকেন্ড** দেখবেন, কেটে দেবেন, একটু পরে আবার, তারপর আরেকটু পরে। তৃতীয়বারেও না ধরলে অন্য পথ। `fetch` নিজে থেকে এর কিছুই করে না।

## সহজ করে ভাবুন: চারটি প্রশ্ন, প্রতিবার

১. উত্তর এলো তো? (network) ২. **ভালো** উত্তর তো? (`response.ok`) ৩. কতক্ষণ দাঁড়াব? (timeout) ৪. আবার চেষ্টা করব? (retry)

## কোডে দেখি

### ১. একটি নকল দোকান, পরীক্ষার জন্য

```js [shop.js]
import { createServer } from "node:http";
let calls = 0;
createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://x");
  if (pathname === "/tea") return response.end('{"name":"tea","price":15}');
  if (pathname === "/slow") return setTimeout(() => response.end("{}"), 5000);
  if (pathname === "/moody") {
    response.statusCode = ++calls % 3 === 0 ? 200 : 503;
    return response.end('{"calls":' + calls + "}");
  }
  response.writeHead(404).end('{"error":"no such item"}');
}).listen(4000);
```

```bash [Terminal ১]
node shop.js
```

### ২. ঠিকভাবে ডাকা

```js
const response = await fetch("http://localhost:4000/tea");
console.log(response.status, response.ok, await response.json());

const missing = await fetch("http://localhost:4000/coffee");
console.log(missing.status, missing.ok);
```

```text [আউটপুট]
200 true { name: 'tea', price: 15 }
404 false
```

৪০৪-এও `fetch` **error দেয় না**! শুধু network একেবারে না পেলে দেয়। তাই `ok` দেখতেই হবে।

### ৩. একবারে গুছিয়ে

```js [client.js]
export class ApiError extends Error {
  constructor(status, body) {
    super(`api answered ${status}`);
    this.status = status;
    this.body = body;
  }
}
export async function getJson(url, { timeout = 3000, ...options } = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeout), ...options });
  const body = await response.text();
  if (!response.ok) throw new ApiError(response.status, body);
  return JSON.parse(body);
}
```

```js
import { getJson } from "./client.js";

console.log(await getJson("http://localhost:4000/tea"));
for (const [path, timeout] of [["coffee", 3000], ["slow", 300]]) {
  try {
    await getJson(`http://localhost:4000/${path}`, { timeout });
  } catch (error) {
    console.log(error.name, "|", error.message);
  }
}
try {
  await getJson("http://localhost:4999");
} catch (error) {
  console.log(error.message, "|", error.cause.code);
}
```

```text [আউটপুট]
{ name: 'tea', price: 15 }
Error | api answered 404
TimeoutError | The operation was aborted due to timeout
fetch failed | ECONNREFUSED
```

`fetch failed` নিজে কিছু বলে না, আসল কারণ `error.cause`-এ।

### ৪. আবার চেষ্টা, বুদ্ধি করে

```js
import { setTimeout as sleep } from "node:timers/promises";
import { getJson } from "./client.js";

const worthRetry = (error) => !error.status || error.status === 429 || error.status >= 500;

async function retry(work, { tries = 4, wait = 100 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt === tries || !worthRetry(error)) throw error;
      console.log(`try ${attempt}: ${error.message}`);
      await sleep(wait * 2 ** (attempt - 1) * (0.5 + Math.random()));
    }
  }
}
console.log(await retry(() => getJson("http://localhost:4000/moody")));
```

```text [আউটপুট]
try 1: api answered 503
try 2: api answered 503
{ calls: 3 }
```

- **প্রতিবার দ্বিগুণ অপেক্ষা** (exponential backoff): অসুস্থ server-কে হাঁফ ছাড়তে দেয়
- **একটু এলোমেলো** (jitter): নইলে হাজার client একই মুহূর্তে আবার ঝাঁপাবে
- **৪০৪-এ আবার নয়**: একশোবার চাইলেও নেই
- **`POST`-এ সাবধান**: টাকা দুবার কাটতে পারে! [Idempotency key](./rest-api) দিন

### ৫. পাঠানো, আর বড় ফাইল নামানো

```js
import { createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";

const response = await fetch("http://localhost:4000/orders", {
  method: "POST",
  headers: { "content-type": "application/json", authorization: "Bearer secret" },
  body: JSON.stringify({ item: "tea" }),
});
console.log(response.status);

const file = await fetch("http://localhost:4000/tea");
await pipeline(file.body, createWriteStream("tea.json"));
console.log((await stat("tea.json")).size, "bytes saved");
```

```text [আউটপুট]
404
25 bytes saved
```

## বলুন তো, কত সময়?

```js
const start = Date.now();
await Promise.all([
  fetch("http://localhost:4000/slow", { signal: AbortSignal.timeout(300) }).catch((e) => e),
  fetch("http://localhost:4000/tea"),
]);
console.log(Date.now() - start < 1000 ? "under a second" : "slow");
```

::: details উত্তর দেখুন
```text [আউটপুট]
under a second
```

এক সেকেন্ডের কম। `/slow` ৫ সেকেন্ড নিত, কিন্তু ৩০০ ms-এ ছেড়ে দিয়েছি। Timeout না দিলে একটি অসুস্থ API আপনার পুরো app-কে টেনে নামায়।
:::

## সাধারণ ভুল

**১. Timeout ছাড়া `fetch`।** শুরুতে সীমা মিনিটের পর মিনিট। সবসময় `AbortSignal.timeout`।

**২. `ok` না দেখে `.json()`।** HTML-এর error পাতা এলে `Unexpected token '<'`।

**৩. API key কোডে।** [Environment](./process-env)-এ।

**৪. User-এর দেওয়া ঠিকানা `fetch` করা।** ভেতরের গোপন server-এও পৌঁছে যেতে পারে (SSRF)। অনুমোদিত host-এর তালিকা রাখুন।

## পাঁচ লাইনে সারাংশ

1. `fetch` ৪০৪-এ error দেয় না।
2. সবসময় timeout।
3. আসল কারণ `error.cause`।
4. Retry: দ্বিগুণ অপেক্ষা, একটু এলোমেলো।
5. ৪xx-এ আবার নয়, `POST`-এ সাবধান।

## নিজেকে যাচাই করুন

**১. axios লাগবে?**

::: details উত্তর
বেশির ভাগ project-এ না। ওপরের ২০ লাইনই যথেষ্ট, বা `ky`।
:::

**২. একই server-এ অনেক ডাক?**

::: details উত্তর
Node connection নিজেই ধরে রাখে ও আবার ব্যবহার করে।
:::

**৩. `Retry-After` header?**

::: details উত্তর
Server বললে কতক্ষণ পর, সেটিই মানুন।
:::

## হাতে-কলমে

`firstWorking(urls)`: কয়েকটি ঠিকানার মধ্যে যেটি আগে **ভালো** উত্তর দেয়।

::: details সমাধান
```js
import { getJson } from "./client.js";

const firstWorking = (urls) => Promise.any(urls.map((url) => getJson(url)));
console.log(
  await firstWorking([
    "http://localhost:4000/slow",
    "http://localhost:4000/coffee",
    "http://localhost:4000/tea",
  ]),
);
process.exit();
```

```text [আউটপুট]
{ name: 'tea', price: 15 }
```
`race` নয়, `any`: ব্যর্থদের বাদ দিয়ে প্রথম সফলটি। আর সত্যিকারের কোডে বাকিগুলো `AbortController` দিয়ে থামান।
:::

## রিভিশন

- `fetch` কখন error দেয়, কখন দেয় না?
- Jitter কেন লাগে?
- কোন status-এ আবার চেষ্টা বৃথা?
