# ৪৩. Node ও Express: Server-এ TypeScript

> **এই অধ্যায় শেষে পারবেন:** Express server-এ request যাচাই, error আর setting সবকিছুতে type রেখে API লিখতে।
>
> **আগে জানা দরকার:** [Runtime Validation](./runtime-validation), [Error Handling](./error-handling)

## গল্প দিয়ে শুরু

হোটেলের reception। অতিথি বললেন, "আমার room ৭"। ভালো receptionist সরাসরি চাবি দেয় না: পরিচয় দেখে, খাতায় মেলায়, তারপর চাবি। ভেতরের কর্মচারীরা আর জিজ্ঞেস করে না। Route handler হলো reception।

## সহজ করে ভাবুন: তিন স্তর

```mermaid
flowchart LR
  R[Request] --> H["Route: যাচাই, উত্তর"] --> S["Service: নিয়ম"] --> D[("Store: ডেটা")]
```

`req`, `res` শুধু প্রথম স্তরে থাকে। তাই বাকি দুটি server ছাড়াই [test](./testing) হয়।

## কোডে দেখি

### ১. শুরু

```bash [চালাবেন না]
npm install express zod
npm install -D typescript @types/node @types/express
node --watch src/main.ts
```

```ts
import express from "express";

const app = express();
app.use(express.json());

app.post("/items/:id", (req, res) => {
  const id = req.params.id;
  //    ^? string
  const body = req.body;
  //    ^? any
  body.anything.goes.here;
  id.toFixed();
  res.json({ id });
});
```

```text [tsc]
main.ts(12,6): error TS2551: Property 'toFixed' does not exist on type 'string'. Did you mean 'fixed'?
```

- `:id` থেকে `req.params.id` নিজে এসেছে ([template literal type](./template-literal-types)), তবে সবসময় **string**
- `req.body` হলো `any`! TypeScript-এর পাহারা এখানে শেষ। তাই দরজায় schema।

### ২. যাচাই, একবার লিখে সবখানে

```ts [http.ts]
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function read<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError(400, z.prettifyError(result.error));
  return result.data;
}

export function onError(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "something went wrong" });
}
```

`onError`-এর **চারটি** parameter-ই থাকতে হবে, Express গুনে বোঝে এটি error-এর। আর ৫০০-তে ভেতরের কথা বাইরে নয়, শুধু log-এ।

### ৩. Route

```ts [app.ts]
import express from "express";
import { z } from "zod";
import { HttpError, onError, read } from "./http.ts";

const NewItem = z.object({ name: z.string().min(1), price: z.number().positive() });
const Id = z.coerce.number().int().positive();
type Item = z.infer<typeof NewItem> & { id: number };

export function makeApp(items = new Map<number, Item>()) {
  const app = express();
  app.use(express.json());

  app.post("/items", (req, res) => {
    const item = { id: items.size + 1, ...read(NewItem, req.body) };
    items.set(item.id, item);
    res.status(201).json(item);
  });

  app.get("/items/:id", async (req, res) => {
    const item = items.get(read(Id, req.params.id));
    if (!item) throw new HttpError(404, "no such item");
    res.json(item);
  });

  app.use(onError);
  return app;
}
```

Express 5-এ `async` handler-এর error নিজে থেকেই `onError`-এ যায়, `try/catch` লাগে না।

চালিয়ে দেখি:

```ts
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { makeApp } from "./app.ts";

const server = makeApp().listen(0);
await once(server, "listening");
const { port } = server.address() as AddressInfo;

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`http://localhost:${port}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  console.log(method, path, res.status, await res.json());
}
await call("POST", "/items", { name: "tea", price: 15 });
await call("GET", "/items/1");
await call("GET", "/items/9");
await call("GET", "/items/abc");
await call("POST", "/items", { name: "cake", price: "40" });
server.close();
```

```text [আউটপুট]
POST /items 201 { id: 1, name: 'tea', price: 15 }
GET /items/1 200 { id: 1, name: 'tea', price: 15 }
GET /items/9 404 { error: 'no such item' }
GET /items/abc 400 { error: '✖ Invalid input: expected number, received NaN' }
POST /items 400 {
  error: '✖ Invalid input: expected number, received string\n  → at price'
}
```

### ৪. Middleware থেকে তথ্য পাঠানো

`req.user`-এ রাখতে [type বাড়াতে হয়](./declaration-files), আর সেটি সবসময় `| undefined`। সহজ পথ: ছোট function যা হয় user দেয়, নয় ছুড়ে মারে:

```ts
import type { Request } from "express";
import { HttpError } from "./http.ts";

type User = { id: number; role: "admin" | "viewer" };
const tokens = new Map<string, User>([["abc", { id: 7, role: "admin" }]]);

export function requireUser(req: Pick<Request, "headers">, role?: User["role"]): User {
  const token = req.headers.authorization?.replace("Bearer ", "");
  const user = token ? tokens.get(token) : undefined;
  if (!user) throw new HttpError(401, "please log in");
  if (role && user.role !== role) throw new HttpError(403, "not allowed");
  return user;
}
console.log(requireUser({ headers: { authorization: "Bearer abc" } }, "admin"));
```

```text [আউটপুট]
{ id: 7, role: 'admin' }
```

Handler-এর প্রথম লাইনে `const user = requireUser(req, "admin")`। ভুলে গেলে `user` নেই, কোড compile-ই হবে না। Middleware ভুললে চুপচাপ খোলা দরজা।

### ৫. Setting, আর ভদ্রভাবে থামা

```ts [চালাবেন না]
const env = z.object({ PORT: z.coerce.number().default(3000) }).parse(process.env);
const server = makeApp().listen(env.PORT);
process.on("SIGTERM", () => server.close(() => process.exit(0)));
```

## অন্য framework

| | TypeScript-এর সাথে |
| --- | --- |
| **Express** | সবচেয়ে চেনা, type আলাদা (`@types/express`) |
| **Fastify** | নিজেই TypeScript বোঝে, schema থেকে দ্রুত JSON |
| **Hono** | ছোট, edge-এ চলে, client-এও type পৌঁছায় |
| **NestJS** | বড় দলের জন্য কড়া কাঠামো, [পুরোনো decorator](./decorators) |

## বলুন তো, কোন status?

`GET /items/0`-এ ওপরের app কী দেবে?

::: details উত্তর দেখুন
**400**, 404 নয়: `Id` বলছে `positive()`, তাই `0` দরজাতেই আটকায়, খাতা পর্যন্ত যায় না।
:::

## সাধারণ ভুল

**১. `req.body as Item`।** বাইরের লোকের কথা বিশ্বাস। Schema।

**২. `Request<{}, {}, Item>` দিয়ে body-র type।** এটিও শুধু কথা দেওয়া, যাচাই নয়।

**৩. `return res.json()`-এর পর আরও `res.json()`।** "headers already sent"। এক handler, এক উত্তর।

**৪. `items.size + 1` দিয়ে id।** এখানে ছোট রাখতে। মুছলে id মিলে যাবে; database বা `crypto.randomUUID()`।

## পাঁচ লাইনে সারাংশ

1. `params` string, `body` `any`।
2. দরজায় schema, একবার।
3. Error এক জায়গায় সামলান।
4. `requireUser` দিলে ভোলা যায় না।
5. `makeApp()` আলাদা রাখলে test সহজ।

## নিজেকে যাচাই করুন

**১. Production-এ কি `node main.ts` চলে?**

::: details উত্তর
চলে, type ছাঁটতে সামান্যই সময়। অনেকে তবু `tsc` দিয়ে JavaScript বানিয়ে পাঠায়।
:::

**২. Database-এর type?**

::: details উত্তর
Drizzle বা Prisma schema থেকে দেয়। নিজে একটি ছোটটি [বানাব](./project-query-builder)।
:::

**৩. Docker-এ?**

::: details উত্তর
[Docker বইয়ে](/docker/) Node-এর অধ্যায়টি দেখুন।
:::

## হাতে-কলমে

`GET /items?max=20` যোগ করুন: `max` ঐচ্ছিক, দিলে সংখ্যা হতে হবে। শুধু schema আর ছাঁকার function-টুকু লিখুন।

::: details সমাধান
```ts
import { read } from "./http.ts";
import { z } from "zod";

const Query = z.object({ max: z.coerce.number().positive().default(Infinity) });
const items = [{ name: "tea", price: 15 }, { name: "cake", price: 40 }];

const list = (query: unknown) => {
  const { max } = read(Query, query);
  return items.filter((i) => i.price <= max);
};
console.log(list({ max: "20" }), list({}).length);
try {
  list({ max: "cheap" });
} catch (error) {
  console.log(error instanceof Error && error.message);
}
```

```text [আউটপুট]
[ { name: 'tea', price: 15 } ] 2
✖ Invalid input: expected number, received NaN
  → at max
```
:::

## রিভিশন

- `req.body`-র type কী, কেন বিপদ?
- Error handler-এ চার parameter কেন?
- `requireUser` কেন middleware-এর চেয়ে নিরাপদ?
