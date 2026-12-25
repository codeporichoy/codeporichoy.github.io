# ৪৯. gRPC ও tRPC: দূরের Function ডাকা

> **এই অধ্যায় শেষে পারবেন:** tRPC দিয়ে type-সহ API আর gRPC দিয়ে service-থেকে-service কথা লিখতে, আর কোনটি কোথায় মানায় বলতে।
>
> **আগে জানা দরকার:** [Node.js-এ TypeScript](./typescript), [REST API](./rest-api)

## গল্প দিয়ে শুরু

REST-এ চিঠি লেখেন: ঠিকানা, খাম, টিকিট। কিন্তু পাশের ঘরের সহকর্মীকে? ডাক দিলেই হয়: `makeTea(2)`। **RPC** (remote procedure call) সেই ডাক, শুধু মানুষটি অন্য computer-এ। দুজন একই ভাষায় কথা বললে (TypeScript) **tRPC**, আলাদা দেশের হলে লিখিত চুক্তি লাগে: **gRPC**।

## সহজ করে ভাবুন: তিন রকম কথা

| | REST | tRPC | gRPC |
| --- | --- | --- | --- |
| চুক্তি | OpenAPI (চাইলে) | TypeScript type-ই | `.proto` ফাইল |
| ভাষা | সব | শুধু TypeScript | প্রায় সব |
| তারে যা যায় | JSON | JSON | Binary, HTTP/2 |
| Browser থেকে | হ্যাঁ | হ্যাঁ | সরাসরি না |
| জায়গা | Public API | এক দলের frontend + backend | ভেতরের service |

## কোডে দেখি

### ১. tRPC

```bash
npm install @trpc/server @trpc/client zod
npm install -D typescript @types/node
```

```ts [router.ts]
import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";

const t = initTRPC.context<{ user?: string }>().create();
const forUsers = t.procedure.use(({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { user: ctx.user } });
});

const orders = [{ id: 1, item: "tea", by: "rina" }];

export const appRouter = t.router({
  orders: t.router({
    list: t.procedure.query(() => orders),
    add: forUsers.input(z.object({ item: z.string().min(1) })).mutation(({ input, ctx }) => {
      const order = { id: orders.length + 1, item: input.item, by: ctx.user };
      orders.push(order);
      return order;
    }),
  }),
});
export type AppRouter = typeof appRouter;
```

```ts [server.ts]
import { createHTTPServer } from "@trpc/server/adapters/standalone";
import { appRouter } from "./router.ts";

createHTTPServer({
  router: appRouter,
  createContext: ({ req }) => {
    const user = req.headers["x-user"]; // আসল app-এ session
    return typeof user === "string" ? { user } : {};
  },
}).listen(3000);
```

```ts [client.ts]
import { createTRPCClient, httpBatchLink, TRPCClientError } from "@trpc/client";
import type { AppRouter } from "./router.ts";

const as = (user?: string) =>
  createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "http://localhost:3000", headers: user ? { "x-user": user } : {} })],
  });

const added = await as("mitu").orders.add.mutate({ item: "cake" });
console.log(added);
console.log((await as().orders.list.query()).map((order) => order.item));
await as().orders.add.mutate({ item: "x" }).catch((error: unknown) => {
  if (error instanceof TRPCClientError) console.log(error.data.code);
});
```

```bash [Terminal ১]
node server.ts
```

```bash
node client.ts
```

```text [আউটপুট]
{ id: 2, item: 'cake', by: 'mitu' }
[ 'tea', 'cake' ]
UNAUTHORIZED
```

`added.item` লিখতে গেলে editor নিজেই বলে দেয়, অথচ কোনো code generate হয়নি। `import type`, তাই server-এর code client-এ যায় না। Server-এ `item` নাম বদলান, client-এর `tsc` তখনই লাল।

### ২. gRPC: আগে চুক্তি

```bash
npm install @grpc/grpc-js @grpc/proto-loader
```

```proto [stock.proto]
syntax = "proto3";
package stock;

service Stock {
  rpc Take (TakeRequest) returns (TakeReply);
  rpc Watch (WatchRequest) returns (stream TakeReply);
}
message TakeRequest { string item = 1; int32 count = 2; }
message TakeReply { string item = 1; int32 left = 2; }
message WatchRequest { string item = 1; }
```

`= 1`, `= 2` মান নয়, **ঘরের নম্বর**: তারে নামের বদলে এগুলোই যায়। তাই চালু হওয়ার পরে নম্বর বদলাবেন না, মুছলে `reserved 2;`।

```js [grpc-server.js]
import { EventEmitter } from "node:events";
import { loadPackageDefinition, Server, ServerCredentials, status } from "@grpc/grpc-js";
import { loadSync } from "@grpc/proto-loader";

const { stock } = loadPackageDefinition(loadSync("stock.proto", { defaults: true }));
const shelf = new Map([["tea", 10]]);
const changes = new EventEmitter();

const server = new Server();
server.addService(stock.Stock.service, {
  take({ request: { item, count } }, reply) {
    const left = (shelf.get(item) ?? 0) - count;
    if (left < 0) return reply({ code: status.FAILED_PRECONDITION, details: `not enough ${item}` });
    shelf.set(item, left);
    changes.emit(item, { item, left });
    reply(null, { item, left });
  },
  watch(call) {
    const { item } = call.request;
    const send = (change) => call.write(change);
    send({ item, left: shelf.get(item) ?? 0 });
    changes.on(item, send);
    call.on("cancelled", () => changes.off(item, send));
  },
});
server.bindAsync("0.0.0.0:50051", ServerCredentials.createInsecure(), (error) => {
  if (error) throw error;
});
```

```js [grpc-client.js]
import { once } from "node:events";
import { promisify } from "node:util";
import { credentials, loadPackageDefinition, status } from "@grpc/grpc-js";
import { loadSync } from "@grpc/proto-loader";

const { stock } = loadPackageDefinition(loadSync("stock.proto", { defaults: true }));
const client = new stock.Stock("localhost:50051", credentials.createInsecure());
const take = (request) => promisify(client.take.bind(client))(request, { deadline: Date.now() + 2000 });

const watching = client.watch({ item: "tea" });
watching.on("data", ({ left }) => console.log("watcher sees", left));
watching.on("error", () => {});
await once(watching, "data");

console.log(await take({ item: "tea", count: 3 }));
await take({ item: "tea", count: 30 }).catch((error) => console.log(status[error.code], "-", error.details));

setTimeout(() => {
  watching.cancel();
  client.close();
}, 100);
```

```bash [Terminal ২]
node grpc-server.js
```

```bash
node grpc-client.js
```

```text [আউটপুট]
watcher sees 10
watcher sees 7
{ item: 'tea', left: 7 }
FAILED_PRECONDITION - not enough tea
```

- **`deadline`** সবসময় দিন; gRPC-তে default মানে অসীম অপেক্ষা
- `stream` মানে একটি ডাকে অনেক উত্তর। Client থেকে, বা দুদিকেও হয়
- `createInsecure()` শুধু শেখার জন্য; আসলে TLS

## কোনটি নেবেন

1. অন্য কোম্পানি বা অচেনা কেউ ডাকবে: **REST + OpenAPI**
2. এক দল, এক repo, দুই পাশেই TypeScript: **tRPC**
3. ভেতরের অনেক service, নানা ভাষা, গতি জরুরি: **gRPC**
4. অনেক রকম client, নানা চাহিদা: **[GraphQL](./graphql)**

বেশির ভাগ project-এর উত্তর এখনো ১। বাকিগুলো সমস্যা টের পেলে।

## বলুন তো, কেন চলছে না?

Mobile দল (Swift) বলল, "তোমাদের tRPC API-র type আমরা কীভাবে পাব?"

::: details উত্তর দেখুন
পাবে না, সোজা পথে: চুক্তিটি TypeScript-এর type, Swift তা পড়ে না। হয় ওই অংশটুকু REST + OpenAPI-তে দিন, নয়তো শুরুতেই ভাবুন client কারা।
:::

## সাধারণ ভুল

**১. tRPC-র `AppRouter` সাধারণ `import` দিয়ে client-এ।** পুরো server bundle হয়ে যায়। `import type`।

**২. `.proto`-তে ঘরের নম্বর আবার ব্যবহার।** পুরোনো client ভুল মান পড়ে, error ছাড়াই।

**৩. দূরের ডাককে কাছের ভাবা।** ব্যর্থ হতে পারে, ধীর হতে পারে, দুবার হতে পারে। Timeout ও [retry](./reliability)।

## পাঁচ লাইনে সারাংশ

1. RPC মানে দূরের function ডাকা।
2. tRPC: TypeScript-এর type-ই চুক্তি।
3. gRPC: `.proto` চুক্তি, binary, stream।
4. ঘরের নম্বর কখনো বদলায় না।
5. সবসময় deadline।

## নিজেকে যাচাই করুন

**১. gRPC browser-এ?**

::: details উত্তর
সোজা না। gRPC-Web বা Connect দিয়ে, মাঝে proxy।
:::

**২. Protobuf JSON-এর চেয়ে কত ছোট?**

::: details উত্তর
নাম যায় না বলে প্রায়ই অর্ধেক বা কম, খোলাও দ্রুত। ছোট API-তে টের পাবেন না।
:::

**৩. tRPC-তে file?**

::: details উত্তর
`FormData` নেয়, তবে বড় ফাইলে [presigned URL](./file-handling)।
:::

## হাতে-কলমে

চুক্তিতে `rpc Put (TakeRequest) returns (TakeReply);` যোগ করলে পুরোনো client কি ভাঙবে? `TakeRequest`-এ `string note = 3;` দিলে?

::: details সমাধান
কোনোটিতেই না। নতুন method পুরোনোরা ডাকেই না, আর অচেনা ঘর নম্বর দেখে নীরবে পেরিয়ে যায়। ভাঙে নম্বর বা ধরন বদলালে। একে বলে **backward compatible**, আর এটিই চুক্তি-আগে পদ্ধতির বড় লাভ।
:::

## রিভিশন

- REST, tRPC, gRPC, GraphQL: এক লাইনে কোনটি কখন?
- `= 1` মানে কী?
- Deadline না দিলে কী হয়?
