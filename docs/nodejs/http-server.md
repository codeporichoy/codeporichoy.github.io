# ১৩. HTTP: Framework ছাড়া একটি server

> **এই অধ্যায় শেষে পারবেন:** Request আর response-এর ভেতরে কী থাকে তা নিজের চোখে দেখতে, আর Express আসলে কী বাঁচায় তা বুঝতে।
>
> **আগে জানা দরকার:** [Stream](./streams-buffers)

## গল্প দিয়ে শুরু

চিঠি। খামের ওপর ঠিকানা, ডাকটিকিট, আর ভেতরে লেখা। HTTP-ও দুটি চিঠি: একটি যায়, একটি আসে। খামের ওপরের কথাগুলো **header**, ভেতরের লেখা **body**। পিয়ন হলো `node:http`।

## সহজ করে ভাবুন: চিঠি দেখতে কেমন

```mermaid
sequenceDiagram
  Browser->>Server: GET /items?max=20 + header
  Server->>Browser: 200 OK + header + body
```

- **Method**: কী চাই (`GET` দাও, `POST` রাখো, `DELETE` মোছো)
- **Status**: কী হলো (২xx ঠিক, ৪xx তোমার ভুল, ৫xx আমার ভুল)

## কোডে দেখি

### ১. কাঁচা চিঠি

```js [echo.js]
import { createServer } from "node:http";
import { text } from "node:stream/consumers";

createServer(async (request, response) => {
  const body = await text(request);
  console.log(request.method, request.url, request.headers["content-type"], body);
  response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  response.end("পেয়েছি\n");
}).listen(3000);
```

```bash [Terminal ১]
node echo.js
```

```bash
curl -i localhost:3000/orders -H 'content-type: application/json' -d '{"item":"tea"}'
```

```text [আউটপুট]
HTTP/1.1 200 OK
content-type: text/plain; charset=utf-8
Date: Fri, 25 Dec 2026 17:53:45 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

পেয়েছি
```

```text [Terminal ১]
POST /orders application/json {"item":"tea"}
```

`request` হলো Readable stream, `response` Writable। তাই body পড়তে `await` লাগে।

### ২. ছোট একটি API

```js [api.js]
import { createServer } from "node:http";
import { json } from "node:stream/consumers";

const items = new Map([[1, { id: 1, name: "tea" }]]);

function send(response, status, data) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(data));
}

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    const id = Number(/^\/items\/(\d+)$/.exec(url.pathname)?.[1]);

    if (request.method === "GET" && url.pathname === "/items") {
      return send(response, 200, [...items.values()]);
    }
    if (request.method === "GET" && id) {
      const item = items.get(id);
      return item ? send(response, 200, item) : send(response, 404, { error: "no such item" });
    }
    if (request.method === "POST" && url.pathname === "/items") {
      const { name } = await json(request);
      const item = { id: items.size + 1, name };
      items.set(item.id, item);
      return send(response, 201, item);
    }
    send(response, 404, { error: "not found" });
  } catch (error) {
    if (error instanceof SyntaxError) return send(response, 400, { error: "bad json" });
    console.error(error);
    send(response, 500, { error: "something went wrong" });
  }
});
server.listen(3000);
```

```bash [Terminal ১]
node api.js
```

```bash
show() { curl -w ' %{http_code}\n' "$@"; }
show localhost:3000/items/1
show localhost:3000/items -d '{"name":"cake"}'
show localhost:3000/items/9
show localhost:3000/items -d 'oops'
show -X DELETE localhost:3000/items
```

```text [আউটপুট]
{"id":1,"name":"tea"} 200
{"id":2,"name":"cake"} 201
{"error":"no such item"} 404
{"error":"bad json"} 400
{"error":"not found"} 404
```

চলে, কিন্তু প্রতিটি পথ হাতে মেলানো, হাতে JSON, হাতে ভুল ধরা। [Express](./express) ঠিক এই একঘেয়ে অংশটুকু নেয়।

### ৩. যা মনে রাখতে হয়

- **একবারই উত্তর**। `end()`-এর পর আর কিছু নয়, নইলে `ERR_STREAM_WRITE_AFTER_END` বা `ERR_HTTP_HEADERS_SENT`।
- **উত্তর দিতেই হবে**। ভুলে গেলে খদ্দের দাঁড়িয়েই থাকে।
- **Body-র সীমা**। `json(request)` যত বড় দেবেন তত নেবে। আসল server-এ সীমা দিতে হয়, Express নিজে ১০০ KB-তে আটকায়।

### ৪. ঠিকভাবে থামা

```js
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";

const server = createServer(async (request, response) => {
  await sleep(200);
  response.end("your tea");
});
server.listen(0);
const url = `http://localhost:${server.address().port}`;

const order = fetch(url).then((r) => r.text());
await sleep(50);
server.close(() => console.log("server closed"));
console.log("closing, but finishing the last order:", await order);
```

```text [আউটপুট]
closing, but finishing the last order: your tea
server closed
```

`close()` নতুন কাউকে নেয় না, কিন্তু যারা ভেতরে আছে তাদের চা দিয়ে তবে দরজা বন্ধ করে।

## বলুন তো, কী পাবে?

```js
import { createServer } from "node:http";
const server = createServer((request, response) => {
  response.statusCode = 404;
  response.end(JSON.stringify({ ok: true }));
}).listen(0);
const r = await fetch(`http://localhost:${server.address().port}/`);
console.log(r.status, r.ok, await r.json());
server.close();
```

::: details উত্তর দেখুন
```text [আউটপুট]
404 false { ok: true }
```

Status আর body আলাদা কথা বলছে, আর `fetch` error দেয়নি! Status দেখেই সবাই সিদ্ধান্ত নেয়, তাই ঠিকটি দিন।
:::

## সাধারণ ভুল

**১. `request.body`।** কাঁচা Node-এ নেই, ওটি Express-এর। এখানে `await json(request)`।

**২. `localhost:3000`-এ চলে, Docker-এ বাইরে থেকে পাওয়া যায় না।** `server.listen(3000, "0.0.0.0")`।

**৩. সব ভুলে ২০০।** Client বুঝবে কীভাবে?

## পাঁচ লাইনে সারাংশ

1. Request পড়া যায়, response লেখা যায়।
2. Status সত্যি বলুক।
3. একবার, আর অবশ্যই একবার উত্তর।
4. Body-র সীমা রাখুন।
5. `close()` শেষ খদ্দেরকে চা দিয়ে বন্ধ করে।

## নিজেকে যাচাই করুন

**১. HTTPS কি Node-এই করব?**

::: details উত্তর
`node:https` পারে, কিন্তু সাধারণত সামনে Nginx, Caddy বা cloud তা সামলায়।
:::

**২. HTTP/2, HTTP/3?**

::: details উত্তর
`node:http2` আছে। বাস্তবে সামনের proxy-ই দেয়।
:::

**৩. Port ৮০ দিলে `EACCES`?**

::: details উত্তর
১০২৪-এর নিচে বিশেষ অনুমতি লাগে। ৩০০০ রাখুন, সামনে proxy।
:::

## হাতে-কলমে

`GET /tea` দিলে ২০০, অন্য method দিলে ৪০৫ আর `allow: GET` header।

::: details সমাধান
```js [method.js]
import { createServer } from "node:http";
createServer((request, response) => {
  if (request.url !== "/tea") return response.writeHead(404).end();
  if (request.method !== "GET") return response.writeHead(405, { allow: "GET" }).end();
  response.end("hot tea\n");
}).listen(3005);
```
```bash [Terminal ২]
node method.js
```
```bash
curl localhost:3005/tea
curl -i -X PUT localhost:3005/tea | head -2
```

```text [আউটপুট]
hot tea
HTTP/1.1 405 Method Not Allowed
allow: GET
```
:::

## রিভিশন

- ৪xx আর ৫xx-এর পার্থক্য কী?
- `request` কোন ধরনের stream?
- Express কোন একঘেয়ে কাজগুলো নেয়?
