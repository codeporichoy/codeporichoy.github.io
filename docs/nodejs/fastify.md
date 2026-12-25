# ২৭. Fastify, Hono, নাকি Express?

> **এই অধ্যায় শেষে পারবেন:** Express-এর বাইরের দুটি জনপ্রিয় framework চিনে, নিজের project-এর জন্য কারণসহ বাছতে।
>
> **আগে জানা দরকার:** [Express](./express), [Validation](./validation)

## গল্প দিয়ে শুরু

তিন গাড়ি। পুরোনো Toyota: সব মিস্ত্রি চেনে, সব পার্টস মেলে। নতুন গাড়ি: seat belt, sensor সব লাগানোই আছে। আর হালকা স্কুটার: ছোট গলিতেও ঢোকে। কোনটি ভালো? প্রশ্নটি অসম্পূর্ণ। **কোথায় যাবেন?**

## সহজ করে ভাবুন: তিন গাড়ি

| | Express | Fastify | Hono |
| --- | --- | --- | --- |
| শক্তি | সবাই চেনে, সব আছে | যাচাই, log, plugin ভেতরেই | ছোট, edge-সহ সবখানে চলে |
| যাচাই | নিজে বসান | JSON Schema, ভেতরেই | middleware দিয়ে |
| TypeScript | আলাদা types | ভালো | খুব ভালো, client-সহ |

## কোডে দেখি

### ১. Fastify

```bash
npm install fastify
```

```js [app.js]
import Fastify from "fastify";

const app = Fastify({ logger: false });

app.post(
  "/orders",
  {
    schema: {
      body: {
        type: "object",
        required: ["item", "count"],
        additionalProperties: false,
        properties: { item: { type: "string", minLength: 1 }, count: { type: "integer", minimum: 1 } },
      },
      response: { 201: { type: "object", properties: { id: { type: "integer" }, item: { type: "string" } } } },
    },
  },
  async (request, reply) => {
    reply.code(201);
    return { id: 1, item: request.body.item, internalCost: 4 };
  },
);

app.get("/boom", async () => {
  throw new Error("kitchen fire");
});
app.setErrorHandler((error, request, reply) => {
  const status = error.statusCode ?? 500;
  reply.code(status).send({ error: status < 500 ? error.message : "something went wrong" });
});
await app.listen({ port: 3000 });
```

```bash [Terminal ১]
node app.js
```

```bash
api() { curl -w ' [%{http_code}]\n' -H 'content-type: application/json' "$@"; }
api localhost:3000/orders -d '{"item":"tea","count":2}'
api localhost:3000/orders -d '{"item":"tea","count":0}'
api localhost:3000/boom
```

```text [আউটপুট]
{"id":1,"item":"tea"} [201]
{"error":"body/count must be >= 1"} [400]
{"error":"something went wrong"} [500]
```

- Handler থেকে `return` করলেই উত্তর
- ভুল input handler পর্যন্ত আসেই না
- `response` schema-তে নেই বলে `internalCost` ঝরে গেছে। এই schema জানা থাকায় JSON বানানোও দ্রুত

### ২. Plugin: নিজের ঘরের ভেতরে

```js [plugin.js]
import Fastify from "fastify";
const app = Fastify();

app.register(
  async (admin) => {
    admin.addHook("onRequest", async (request, reply) => {
      if (request.headers.authorization !== "Bearer boss") return reply.code(401).send({ error: "login" });
    });
    admin.get("/sales", async () => ({ total: 500 }));
  },
  { prefix: "/admin" },
);
app.get("/tea", async () => ({ name: "tea" }));

for (const [url, authorization] of [["/tea"], ["/admin/sales"], ["/admin/sales", "Bearer boss"]]) {
  const res = await app.inject({ url, headers: { ...(authorization && { authorization }) } });
  console.log(url, res.statusCode, res.body);
}
```

```bash
node plugin.js
```

```text [আউটপুট]
/tea 200 {"name":"tea"}
/admin/sales 401 {"error":"login"}
/admin/sales 200 {"total":500}
```

ভেতরের hook শুধু `/admin`-এ, বাইরে ছড়ায়নি। Express-এ ক্রম ভুল হলে ছড়ায়। আর `app.inject` server না খুলেই [test](./api-testing) করে।

### ৩. Hono

```bash
npm install hono @hono/node-server
```

```js [hono.js]
import { Hono } from "hono";

const app = new Hono();
app.use(async (c, next) => {
  await next();
  c.header("x-shop", "rina");
});
app.get("/items/:id", (c) => c.json({ id: Number(c.req.param("id")) }));
app.notFound((c) => c.json({ error: "no route" }, 404));

const res = await app.request("/items/7");
console.log(res.status, res.headers.get("x-shop"), await res.json());
console.log((await app.request("/nope")).status);
```

```bash
node hono.js
```

```text [আউটপুট]
200 rina { id: 7 }
404
```

Hono browser-এর `Request`/`Response` ব্যবহার করে, তাই একই কোড Node, Bun, Cloudflare Workers, সবখানে চলে। Node-এ চালাতে `serve({ fetch: app.fetch, port: 3000 })`।

### ৪. গতি নিয়ে সৎ কথা

"Fastify Express-এর চেয়ে ৩ গুণ দ্রুত" কথাটি **খালি উত্তরের** পরীক্ষায় ঠিক। আসল app-এ সময় যায় database-এ:

| | Express | Fastify |
| --- | --- | --- |
| Framework | ০.১ ms | ০.০৩ ms |
| Database | ১৫ ms | ১৫ ms |
| **মোট** | **১৫.১ ms** | **১৫.০৩ ms** |

(মোটামুটি মাপ, ধারণার জন্য।) গতির জন্য framework বদলানোর আগে [index আর cache](./caching) দেখুন।

## তাহলে কোনটি?

- **শিখছেন, বা চাকরি খুঁজছেন:** Express। বেশির ভাগ কোড আর প্রশ্ন এখানে।
- **নতুন API, একা বা ছোট দল:** Fastify। কম সিদ্ধান্ত, বেশি তৈরি।
- **Edge/serverless, ছোট service:** Hono।
- **বড় দল, কড়া কাঠামো:** [NestJS](./nestjs) (ভেতরে Express বা Fastify)।

যেটিই নিন, **নিয়মগুলো framework-এর বাইরে** রাখুন ([অধ্যায় ৪৩](./code-structure)), তাহলে বদলানো এক সপ্তাহের কাজ, এক বছরের নয়।

## বলুন তো, উত্তর কী?

```js
import Fastify from "fastify";
const app = Fastify();
const schema = { querystring: { type: "object", properties: { max: { type: "integer", default: 10 } } } };
app.get("/", { schema }, async (request) => ({ max: request.query.max, type: typeof request.query.max }));
console.log((await app.inject("/?max=20")).body, (await app.inject("/")).body, (await app.inject("/?max=x")).statusCode);
```

::: details উত্তর দেখুন
```text [আউটপুট]
{"max":20,"type":"number"} {"max":10,"type":"number"} 400
```

Schema দেখে Fastify লেখাকে সংখ্যা বানিয়েছে, default বসিয়েছে, আর `x`-এ ৪০০। Express-এ তিনটিই আপনাকে করতে হতো।
:::

## সাধারণ ভুল

**১. Fastify-তে `reply.send(x)` **আর** `return y`।** দুবার উত্তর। একটি পথ বাছুন।

**২. `app.decorate` ছাড়া `request.user = ...`।** চলে, কিন্তু ধীর। আগে `app.decorateRequest("user", null)`।

**৩. Express-এর middleware সরাসরি বসানো।** Fastify-র নিজের plugin আছে: `@fastify/helmet`, `@fastify/cors`।

## পাঁচ লাইনে সারাংশ

1. Express সবাই চেনে।
2. Fastify-তে যাচাই ও log ভেতরেই।
3. Hono ছোট, সবখানে চলে।
4. গতি ঠিক করে database, framework নয়।
5. নিয়ম framework-এর বাইরে রাখুন।

## নিজেকে যাচাই করুন

**১. Koa?**

::: details উত্তর
Express-এর লেখকদেরই পরের কাজ, এখন কম দেখা যায়।
:::

**২. Next.js কি backend framework?**

::: details উত্তর
React-এর সাথে ছোট API-র জন্য হ্যাঁ। আলাদা বড় backend-এর জন্য ওপরের একটি।
:::

**৩. Zod কি Fastify-তে চলে?**

::: details উত্তর
হ্যাঁ, `fastify-type-provider-zod` দিয়ে।
:::

## হাতে-কলমে

ওপরের Fastify `/orders`-এ `count` ২০-এর বেশি হলে আটকান, আর `inject` দিয়ে সীমার দুপাশ পরীক্ষা করুন।

::: details সমাধান
```js
import Fastify from "fastify";
const app = Fastify();
const body = {
  type: "object",
  required: ["count"],
  properties: { count: { type: "integer", minimum: 1, maximum: 20 } },
};
app.post("/orders", { schema: { body } }, async () => "ok");
for (const count of [0, 1, 20, 21]) {
  const { statusCode } = await app.inject({ method: "POST", url: "/orders", payload: { count } });
  console.log(count, statusCode);
}
```

```text [আউটপুট]
0 400
1 200
20 200
21 400
```
:::

## রিভিশন

- তিন framework-এর একটি করে শক্তি?
- `app.inject` কী সুবিধা দেয়?
- গতির দাবিটি কোথায় বিভ্রান্ত করে?
