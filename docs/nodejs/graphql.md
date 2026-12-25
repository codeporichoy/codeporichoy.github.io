# ৪৮. GraphQL: যতটুকু চাই, ততটুকু

> **এই অধ্যায় শেষে পারবেন:** GraphQL Yoga দিয়ে schema ও resolver লিখতে, DataLoader দিয়ে N+1 সারাতে, আর কখন REST-ই ভালো তা বুঝতে।
>
> **আগে জানা দরকার:** [REST API](./rest-api), [ORM](./prisma)

## গল্প দিয়ে শুরু

REST হলো **থালি**: "৩ নম্বর থালি" চাইলে ভাত, ডাল, মাছ, সবজি সব আসে, আপনি শুধু ডাল চাইলেও। GraphQL হলো **বুফে**: ছোট একটি ফর্দে লিখে দিন "ডাল, আর মাছের শুধু মাথা", ঠিক তা-ই আসে, এক থালায়। তবে বুফেতে কেউ যদি লেখেন "সবকিছু, একশোবার"? পাহারা লাগে।

## সহজ করে ভাবুন: REST-এর পাশে

| | REST | GraphQL |
| --- | --- | --- |
| ঠিকানা | অনেক | একটি, `/graphql` |
| উত্তরের গঠন | Server ঠিক করে | Client ঠিক করে |
| এক পর্দার জন্য | কয়েকটি request | একটি |
| HTTP cache | সহজ | কঠিন |
| Error | Status code | ২০০, ভেতরে `errors` |

## কোডে দেখি

### ১. Schema আর resolver

```bash
npm install graphql graphql-yoga dataloader
```

```js [data.js]
export const customers = [{ id: 1, name: "Rina" }, { id: 2, name: "Mitu" }];
export const orders = [
  { id: 41, customerId: 1, item: "tea", taka: 15 },
  { id: 42, customerId: 1, item: "cake", taka: 40 },
  { id: 43, customerId: 2, item: "tea", taka: 15 },
];
export const db = {
  trips: 0,
  async ordersOf(ids) {
    this.trips++;
    return orders.filter((order) => ids.includes(order.customerId));
  },
};
```

```js [server.js]
import { createServer } from "node:http";
import DataLoader from "dataloader";
import { GraphQLError } from "graphql";
import { createSchema, createYoga } from "graphql-yoga";
import { customers, db, orders } from "./data.js";

const schema = createSchema({
  typeDefs: /* GraphQL */ `
    type Customer { id: ID!  name: String!  orders(first: Int = 10): [Order!]! }
    type Order { id: ID!  item: String!  taka: Int! }
    input NewOrder { customerId: ID!  item: String!  taka: Int! }
    type Query { customers: [Customer!]!  customer(id: ID!): Customer }
    type Mutation { addOrder(input: NewOrder!): Order! }
  `,
  resolvers: {
    Query: {
      customers: () => customers,
      customer: (_, { id }) => customers.find((customer) => customer.id === Number(id)),
    },
    Customer: {
      orders: async (customer, { first }, { ordersOf }) => (await ordersOf.load(customer.id)).slice(0, first),
    },
    Mutation: {
      addOrder(_, { input }, { user }) {
        if (!user) throw new GraphQLError("log in first", { extensions: { code: "UNAUTHENTICATED" } });
        const order = { ...input, id: 41 + orders.length, customerId: Number(input.customerId) };
        orders.push(order);
        return order;
      },
    },
  },
});

export const yoga = createYoga({
  schema,
  logging: "error",
  context: ({ request }) => ({
    user: request.headers.get("x-user"), // আসল app-এ session
    ordersOf: new DataLoader(async (ids) => {
      const rows = await db.ordersOf(ids);
      return ids.map((id) => rows.filter((row) => row.customerId === id));
    }),
  }),
});
if (import.meta.main) createServer(yoga).listen(4000);
```

```bash [Terminal ১]
node server.js
```

```bash
ask() { curl localhost:4000/graphql -H 'content-type: application/json' "${@:2}" --data "$(jq -n --arg query "$1" '{$query}')" | jq -c; }
ask '{ customers { name orders(first: 1) { item } } }'
ask '{ customer(id: 9) { name } }'
ask 'mutation { addOrder(input: { customerId: 2, item: "juice", taka: 25 }) { id item } }'
ask 'mutation { addOrder(input: { customerId: 2, item: "juice", taka: 25 }) { id item } }' -H 'x-user: rina'
ask '{ customers { phone } }'
```

```text [আউটপুট]
{"data":{"customers":[{"name":"Rina","orders":[{"item":"tea"}]},{"name":"Mitu","orders":[{"item":"tea"}]}]}}
{"data":{"customer":null}}
{"errors":[{"message":"log in first","locations":[{"line":1,"column":12}],"path":["addOrder"],"extensions":{"code":"UNAUTHENTICATED"}}],"data":null}
{"data":{"addOrder":{"id":"44","item":"juice"}}}
{"errors":[{"message":"Cannot query field \"phone\" on type \"Customer\".","locations":[{"line":1,"column":15}],"extensions":{"code":"GRAPHQL_VALIDATION_FAILED"}}]}
```

Schema-ই docs: browser-এ `http://localhost:4000/graphql` খুললে লেখার জায়গাসহ সব দেখা যায় (GraphiQL)।

### ২. N+1 আর DataLoader

প্রতি ক্রেতার জন্য `orders` resolver আলাদা চলে। ১০০ ক্রেতা মানে ১০০ query, যদি না কেউ জমায়:

```js [n-plus-one.js]
import DataLoader from "dataloader";
import { customers, db } from "./data.js";

await Promise.all(customers.map((customer) => db.ordersOf([customer.id])));
console.log("without loader:", db.trips, "trips");

db.trips = 0;
const loader = new DataLoader(async (ids) => {
  const rows = await db.ordersOf(ids);
  return ids.map((id) => rows.filter((row) => row.customerId === id));
});
await Promise.all(customers.map((customer) => loader.load(customer.id)));
console.log("with loader:", db.trips, "trip");
```

```text [আউটপুট]
without loader: 2 trips
with loader: 1 trip
```

DataLoader এই মুহূর্তের সব `load()` জমিয়ে **একবারে** আনে (`WHERE customer_id = ANY($1)`)। দুটি নিয়ম: ফেরত array-র ক্রম হুবহু `ids`-এর ক্রমে, আর loader **প্রতি request-এ নতুন**, নইলে একজনের ডেটা আরেকজন পায়।

### ৩. বুফের পাহারা

```graphql
{ customer(id: 1) { orders { customer { orders { customer { name } } } } } }
```

এমন ঘোরানো query-তে server কাবু হয়। তাই:

- **Depth ও খরচের সীমা**: `@escape.tech/graphql-armor`, এক লাইনে
- তালিকায় সবসময় `first`, সর্বোচ্চ মানসহ
- নিজের frontend হলে **persisted operations**: আগে থেকে জমা দেওয়া query ছাড়া কিছু চলবে না। সবচেয়ে শক্ত পাহারা
- Permission resolver-এ নয়, [service-এ](./code-structure): একই ডেটায় পৌঁছানোর অনেক রাস্তা আছে

## কখন GraphQL?

| নিন | নেবেন না |
| --- | --- |
| Web, iOS, Android, প্রত্যেকের আলাদা চাহিদা | এক frontend, এক backend |
| পর্দাপ্রতি অনেক জিনিসের জোড়া | সাধারণ CRUD |
| অনেক দলের ডেটা এক জায়গায় (federation) | File upload, HTTP cache জরুরি |

এক TypeScript দলের জন্য [tRPC](./grpc-trpc) প্রায়ই আরও সরল। **Apollo Server**-ও জনপ্রিয়, schema আর resolver একইভাবে লেখা; version ৬ শুধু ESM আর `graphql` ১৭ চায়।

## বলুন তো, Status কত?

```bash
curl -o /dev/null -w '%{http_code}\n' localhost:4000/graphql -H 'content-type: application/json' -d '{"query":"mutation { addOrder(input: { customerId: 2, item: \"x\", taka: 1 }) { id } }"}'
```

::: details উত্তর দেখুন
```text [আউটপুট]
200
```

২০০, অথচ login নেই! GraphQL-এ "request পৌঁছেছে" আর "কাজ হয়েছে" আলাদা; সত্যি থাকে `errors`-এ। তাই monitoring-এ শুধু status দেখলে সব সবুজ মনে হবে।
:::

## সাধারণ ভুল

**১. DataLoader module-এর ওপরে, একবার বানানো।** এক user-এর ডেটা আরেকজন পায়, আর চিরকাল পুরোনো।

**২. Database-এর error সোজা client-এ।** Yoga অজানা error ঢেকে `Unexpected error.` দেয়, `GraphQLError` দেখায়। এই অভ্যাস রাখুন।

**৩. সব ঘর `!` (non-null)।** একটি ঘর ব্যর্থ হলে পুরো ওপরের object `null` হয়ে যায়।

## পাঁচ লাইনে সারাংশ

1. Schema আগে, resolver পরে।
2. Client যা চায়, ঠিক তা-ই পায়।
3. N+1-এর ওষুধ DataLoader, প্রতি request-এ নতুন।
4. Depth ও সংখ্যার সীমা দিন।
5. Status ২০০ মানেই সফল নয়।

## নিজেকে যাচাই করুন

**১. Query আর mutation-এর তফাত?**

::: details উত্তর
Mutation বদলায়, আর একটির পর একটি চলে; query-র ঘর একসাথে।
:::

**২. Version কীভাবে?**

::: details উত্তর
সাধারণত নেই। নতুন ঘর যোগ, পুরোনোটি `@deprecated(reason: "...")`।
:::

**৩. Type হাতে লিখব?**

::: details উত্তর
GraphQL Code Generator schema থেকে বানায়।
:::

## হাতে-কলমে

`Customer`-এ `spent: Int!` যোগ করুন: মোট খরচ, একই loader দিয়ে, নতুন query ছাড়া।

::: details সমাধান
```js [spent.js]
import { createSchema, createYoga } from "graphql-yoga";
import DataLoader from "dataloader";
import { customers, db } from "./data.js";

const yoga = createYoga({
  schema: createSchema({
    typeDefs: `type Customer { name: String! spent: Int! count: Int! } type Query { customers: [Customer!]! }`,
    resolvers: {
      Query: { customers: () => customers },
      Customer: {
        spent: async (c, _, { ordersOf }) => (await ordersOf.load(c.id)).reduce((sum, order) => sum + order.taka, 0),
        count: async (c, _, { ordersOf }) => (await ordersOf.load(c.id)).length,
      },
    },
  }),
  logging: "error",
  context: () => ({
    ordersOf: new DataLoader(async (ids) => {
      const rows = await db.ordersOf(ids);
      return ids.map((id) => rows.filter((row) => row.customerId === id));
    }),
  }),
});
const res = await yoga.fetch("http://test/graphql", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ query: "{ customers { name spent count } }" }),
});
console.log(JSON.stringify((await res.json()).data), "trips:", db.trips);
```

```text [আউটপুট]
{"customers":[{"name":"Rina","spent":55,"count":2},{"name":"Mitu","spent":15,"count":1}]} trips: 1
```

`yoga.fetch` দিয়ে port ছাড়াই test-ও হয়।
:::

## রিভিশন

- থালি আর বুফে: কোনটির কী লাভ, কী ঝামেলা?
- DataLoader-এর দুই নিয়ম?
- ২০০ status-এ error কেন?
