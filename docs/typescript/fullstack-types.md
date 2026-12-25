# ৪৪. এক Type, দুই প্রান্ত: Frontend ও Backend

> **এই অধ্যায় শেষে পারবেন:** Server-এ ঘর বদলালে frontend-এর কোড যেন **সাথে সাথে** লাল হয়, সেই ব্যবস্থা করতে।
>
> **আগে জানা দরকার:** [Node ও Express](./node-backend), [React](./react)

## গল্প দিয়ে শুরু

রান্নাঘর menu-তে "চা" কেটে "দুধ চা" করল, কিন্তু waiter-কে বলেনি। সারাদিন waiter "চা" লিখল, রান্নাঘর বলল "এমন কিছু নেই"। Backend `name`-কে `title` করল, frontend-এ ৩০ জায়গায় `undefined`। দোষ কারও একার নয়: **একই menu দুজনের হাতে ছিল না**।

## সহজ করে ভাবুন: তিনটি পথ

| পথ | কখন |
| --- | --- |
| **ভাগ করা schema** | এক repo, দুদিকেই TypeScript, সাধারণ REST |
| **OpenAPI থেকে type** | Backend অন্য ভাষায়, বা অন্য দলের |
| **tRPC / Hono RPC** | এক দল, দুদিকেই TypeScript, দ্রুত কাজ |

## কোডে দেখি

### ১. ভাগ করা schema

```text
my-shop/
├── package.json        "workspaces": ["shared", "api", "web"]
├── shared/items.ts     schema থাকে এখানে, একবার
├── api/
└── web/
```

```ts [shared.ts]
import { z } from "zod";

export const Item = z.object({ id: z.number(), name: z.string(), price: z.number() });
export type Item = z.infer<typeof Item>;
export const NewItem = Item.omit({ id: true });

export const api = {
  "GET /items": { input: z.undefined(), output: z.array(Item) },
  "POST /items": { input: NewItem, output: Item },
} as const;
export type Api = typeof api;
```

একটি object-ই চুক্তি: কোন ঠিকানা, কী যায়, কী আসে।

### ২. চুক্তি থেকে client

```ts [client.ts]
import type { z } from "zod";
import { api, type Api } from "./shared.ts";

type Input<K extends keyof Api> = z.input<Api[K]["input"]>;
type Output<K extends keyof Api> = z.infer<Api[K]["output"]>;
type Args<K extends keyof Api> = Input<K> extends undefined ? [] : [input: Input<K>];

export async function call<K extends keyof Api>(route: K, ...[input]: Args<K>): Promise<Output<K>> {
  const [method = "GET", path = "/"] = route.split(" ");
  const res = await fetch(new URL(path, process.env.API_URL ?? "http://localhost:3000"), {
    method,
    headers: { "content-type": "application/json" },
    ...(input !== undefined && { body: JSON.stringify(input) }),
  });
  if (!res.ok) throw new Error(`${route} failed: ${res.status}`);
  return api[route].output.parse(await res.json()) as Output<K>;
}
```

ব্যবহার, আর ভুল:

```ts
import { call } from "./client.ts";

const items = await call("GET /items");
//    ^? { id: number; name: string; price: number; }[]
const made = await call("POST /items", { name: "tea", price: 15 });

await call("POST /items", { title: "tea", price: 15 });
await call("GET /item");
items[0]?.title;
```

```text [tsc]
main.ts(7,29): error TS2353: Object literal may only specify known properties, and 'title' does not exist in type '{ name: string; price: number; }'.
main.ts(8,7): error TS2554: Expected 2 arguments, but got 1.
main.ts(9,11): error TS2339: Property 'title' does not exist on type '{ id: number; name: string; price: number; }'.
```

`shared.ts`-এ `name` বদলে `title` করলে ভুলের তালিকা উল্টে যাবে: যেখানে যেখানে পুরোনো নাম আছে, সব লাল। **এটিই চেয়েছিলাম।**

সত্যিই চলে কি না দেখি, একটি ছোট server-সহ:

```ts
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { json } from "node:stream/consumers";
import { call } from "./client.ts";
import { NewItem, type Item } from "./shared.ts";

const items: Item[] = [{ id: 1, name: "tea", price: 15 }];
const server = createServer(async (req, res) => {
  res.setHeader("content-type", "application/json");
  if (req.method === "GET") return res.end(JSON.stringify(items));
  const item = { id: items.length + 1, ...NewItem.parse(await json(req)) };
  items.push(item);
  res.end(JSON.stringify(item));
});
server.listen(0);
await once(server, "listening");
process.env.API_URL = `http://localhost:${(server.address() as AddressInfo).port}`;

console.log(await call("POST /items", { name: "cake", price: 40 }));
console.log((await call("GET /items")).map((i) => i.name));
server.close();
```

```text [আউটপুট]
{ id: 2, name: 'cake', price: 40 }
[ 'tea', 'cake' ]
```

### ৩. OpenAPI: backend অন্য ভাষায় হলে

Django, FastAPI, Spring সবাই `openapi.json` দিতে পারে। সেখান থেকে type বানিয়ে নিন:

```bash [চালাবেন না]
npx openapi-typescript http://localhost:8000/openapi.json -o src/api.d.ts
```

```ts [চালাবেন না]
import createClient from "openapi-fetch";
import type { paths } from "./api.d.ts";

const client = createClient<paths>({ baseUrl: "http://localhost:8000" });
const { data, error } = await client.GET("/items/{id}", { params: { path: { id: 7 } } });
```

`api.d.ts` হাতে বদলাবেন না। CI-তে আবার বানিয়ে `git diff --exit-code` দিলে পুরোনো হয়ে থাকলে ধরা পড়ে।

### ৪. tRPC: ঠিকানাই নেই

```ts [router.ts]
import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";

const t = initTRPC.create();
const items = [{ id: 1, name: "tea", price: 15 }];

export const appRouter = t.router({
  list: t.procedure.query(() => items),
  byId: t.procedure.input(z.object({ id: z.number() })).query(({ input }) => {
    const item = items.find((i) => i.id === input.id);
    if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "no such item" });
    return item;
  }),
});
export type AppRouter = typeof appRouter;
```

```ts
import { appRouter } from "./router.ts";

const caller = appRouter.createCaller({});
const item = await caller.byId({ id: 1 });
//    ^? { id: number; name: string; price: number; }
console.log(item);
await caller.byId({ id: 9 }).catch((error: unknown) => console.log(String(error)));
```

```text [আউটপুট]
{ id: 1, name: 'tea', price: 15 }
TRPCError: no such item
```

Frontend শুধু `import type { AppRouter }` নেয় (কোনো server-এর কোড যায় না) আর `trpc.byId.query({ id: 1 })` ডাকে। কোথাও type লেখা নেই, তবু সব জানা।

### ৫. যে ফাঁক সবার থাকে

JSON-এ `Date` নেই। Server `Date` পাঠালে client পায় **string**:

```ts
const sent = { at: new Date("2026-12-25T10:00:00Z") };
const got = JSON.parse(JSON.stringify(sent)) as typeof sent;
console.log(typeof got.at);
```

```text [আউটপুট]
string
```

Schema-তে `z.iso.datetime()` রাখুন, লাগলে client-এ `new Date(...)`।

দ্বিতীয় ফাঁক: **দুটি একসাথে deploy হয় না**। User-এর browser-এ গতকালের frontend খোলা। তাই ঘর মুছবেন দুই ধাপে: আগে নতুনটি যোগ, পরের সপ্তাহে পুরোনোটি বাদ।

## বলুন তো, কোন পথ?

Backend Django-তে, অন্য দলের হাতে। Frontend React + TypeScript। কোনটি নেবেন?

::: details উত্তর দেখুন
**OpenAPI থেকে type**। ভাগ করা schema আর tRPC, দুটিতেই backend-এ TypeScript লাগে। Django REST Framework-এ `drf-spectacular` দিয়ে `openapi` পাওয়া যায়।
:::

## সাধারণ ভুল

**১. দুই জায়গায় হাতে একই `interface`।** এক মাসেই আলাদা। একটি উৎস।

**২. Server-এর ফাইল থেকে সাধারণ `import`।** Database-এর কোড browser-এ! `import type`।

**৩. বাইরের জনগণের API-তে tRPC।** অন্য ভাষার লোক ডাকতে পারবে না। REST + OpenAPI।

**৪. Database-এর row সরাসরি পাঠানো।** `passwordHash`-সহ চলে যাবে। Output schema দিন।

## পাঁচ লাইনে সারাংশ

1. একটি চুক্তি, দুই প্রান্ত।
2. এক repo: ভাগ করা schema।
3. অন্য ভাষা: OpenAPI।
4. সব TypeScript: tRPC।
5. JSON-এ `Date` হয় string।

## নিজেকে যাচাই করুন

**১. Next.js বা এমন framework-এ?**

::: details উত্তর
Server component থেকে সরাসরি ডেটা আসে, type-ও। Server action-এর input তবু যাচাই করুন, কারণ ওটিও খোলা দরজা।
:::

**২. GraphQL?**

::: details উত্তর
একই ভাবনা: schema থেকে `graphql-codegen` type বানায়।
:::

**৩. Monorepo না হলে?**

::: details উত্তর
Schema-টি একটি ছোট npm package করে দুদিকে।
:::

## হাতে-কলমে

ওপরের `api` object-এ `"DELETE /items"` যোগ করুন (input: `{ id }`, output: `{ ok: true }`)। `call`-এ কী কী বদলাতে হলো?

::: details সমাধান
```ts
import { z } from "zod";
import { api } from "./shared.ts";

export const bigger = {
  ...api,
  "DELETE /items": { input: z.object({ id: z.number() }), output: z.object({ ok: z.literal(true) }) },
} as const;
```
`call`-এ **কিছুই না**। চুক্তিতে এক লাইন, client নিজেই জেনে গেছে।
:::

## রিভিশন

- তিনটি পথ কখন কোনটি?
- `import type` কেন জরুরি?
- ঘর মোছা দুই ধাপে কেন?
