# ৪৩. বড় হলে সাজানো: Layer, Module, Dependency

> **এই অধ্যায় শেষে পারবেন:** Code-কে route, service আর repository-তে ভাগ করতে, dependency বাইরে থেকে দিতে, আর কতটা ভাগ যথেষ্ট তা বুঝতে।
>
> **আগে জানা দরকার:** [API test](./api-testing), [Transaction](./transactions)

## গল্প দিয়ে শুরু

ছোট চায়ের দোকানে রিনা একাই order নেন, চা বানান, হিসাব রাখেন। বড় রেস্তোরাঁয়? **ওয়েটার** order নেন কিন্তু রাঁধেন না, **রাঁধুনি** রাঁধেন কিন্তু ক্রেতার সাথে কথা বলেন না, **ভাঁড়ারি** জানেন কোন তাকে কী। ওয়েটার বদলালে রান্না বদলায় না। তবে তিন চেয়ারের দোকানে তিনজন লোক রাখাও বোকামি।

## সহজ করে ভাবুন: তিন ঘর

```mermaid
flowchart LR
  H[Route<br/>HTTP চেনে] --> S[Service<br/>নিয়ম চেনে] --> R[Repository<br/>SQL চেনে] --> D[(DB)]
```

| ঘর | জানে | জানে না |
| --- | --- | --- |
| Route | `req`, `res`, status | SQL, দামের নিয়ম |
| Service | "১০টির বেশি নিলে ছাড়" | `req`, `res`, SQL |
| Repository | Table, column | নিয়ম, HTTP |

## কোডে দেখি

### ১. আগে: সব এক জায়গায়

```js [চালাবেন না]
app.post("/orders", async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM items WHERE id = $1", [req.body.itemId]);
  if (!rows[0]) return res.status(404).json({ error: "no such item" });
  const taka = rows[0].taka * req.body.count * (req.body.count >= 10 ? 0.9 : 1);
  await pool.query("INSERT INTO orders ...");
  await fetch("https://sms.example/send", { /* ... */ });
  res.status(201).json({ taka });
});
```

ছাড়ের নিয়মটুকু test করতে database, HTTP আর SMS, তিনটিই লাগবে। আর কাল WhatsApp bot থেকেও order নিতে হলে পুরোটা copy।

### ২. পরে: তিন ফাইল

```bash
npm install express
mkdir -p orders
```

```js [orders/repo.js]
export const makeOrderRepo = (db) => ({
  findItem: (id) => db.prepare("SELECT * FROM items WHERE id = ?").get(id),
  add: ({ itemId, count, taka }) =>
    db.prepare("INSERT INTO orders (item_id, count, taka) VALUES (?, ?, ?) RETURNING id, taka").get(itemId, count, taka),
});
```

```js [orders/service.js]
export class Problem extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}

export const makeOrderService = ({ repo, notify }) => ({
  async place({ itemId, count }) {
    const item = await repo.findItem(itemId);
    if (!item) throw new Problem("missing", "no such item");
    const taka = Math.round(item.taka * count * (count >= 10 ? 0.9 : 1));
    const order = await repo.add({ itemId, count, taka });
    await notify(`order ${order.id}: ${taka} taka`);
    return order;
  },
});
```

```js [orders/routes.js]
import { Router } from "express";

export function orderRoutes(service) {
  const router = Router();
  router.post("/", async (req, res) => {
    res.status(201).json(await service.place(req.body));
  });
  return router;
}
```

### ৩. সব জোড়া, এক জায়গায়

```js [app.js]
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { makeOrderRepo } from "./orders/repo.js";
import { orderRoutes } from "./orders/routes.js";
import { makeOrderService, Problem } from "./orders/service.js";

const db = new DatabaseSync(":memory:");
db.exec(`
  CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT, taka INTEGER);
  CREATE TABLE orders (id INTEGER PRIMARY KEY, item_id INTEGER, count INTEGER, taka INTEGER);
  INSERT INTO items VALUES (1, 'tea', 15);
`);

const orders = makeOrderService({ repo: makeOrderRepo(db), notify: async (text) => console.log("sms:", text) });

const app = express();
app.use(express.json());
app.use("/orders", orderRoutes(orders));

const STATUS = { missing: 404, conflict: 409, invalid: 400 };
app.use((error, req, res, next) => {
  if (error instanceof Problem) return res.status(STATUS[error.kind]).json({ error: error.message });
  console.error(error);
  res.status(500).json({ error: "something went wrong" });
});
app.listen(3000);
```

```bash [Terminal ১]
node app.js
```

```bash
api() { curl -w ' [%{http_code}]\n' -H 'content-type: application/json' "$@"; }
api localhost:3000/orders -d '{"itemId":1,"count":10}'
api localhost:3000/orders -d '{"itemId":5,"count":1}'
```

```text [আউটপুট]
{"id":1,"taka":135} [201]
{"error":"no such item"} [404]
```

```text [Terminal ১]
sms: order 1: 135 taka
```

`app.js`-ই একমাত্র জায়গা যে জানে কে কার সাথে জুড়বে। একে **dependency injection** বলে, আর তার জন্য কোনো library লাগেনি, শুধু function-এর parameter। Service বলে `Problem("missing")`, ৪০৪ নয়: HTTP সে চেনে না।

### ৪. লাভ: নিয়মের test

```js [discount.test.js]
import assert from "node:assert/strict";
import { test } from "node:test";
import { makeOrderService } from "./orders/service.js";

const service = makeOrderService({
  repo: { findItem: () => ({ taka: 15 }), add: (order) => ({ id: 1, ...order }) },
  notify: async () => {},
});
for (const [count, taka] of [[1, 15], [9, 135], [10, 135], [11, 149]]) {
  test(`${count} cups cost ${taka}`, async () => assert.equal((await service.place({ itemId: 1, count })).taka, taka));
}
```

```bash
node --test discount.test.js | grep '✔'
```

```text [আউটপুট]
✔ 1 cups cost 15 (0.753882ms)
✔ 9 cups cost 135 (0.090512ms)
✔ 10 cups cost 135 (0.065234ms)
✔ 11 cups cost 149 (0.069111ms)
```

৯ কাপ আর ১০ কাপের দাম এক! নিয়মটি ঠিক আছে কি না, এবার রিনাকে জিজ্ঞেস করা যায়। Test এমন প্রশ্নও তোলে।

## Folder: জিনিস ধরে, ধরন ধরে নয়

```text
ধরন ধরে (কষ্ট)              জিনিস ধরে (আরাম)
controllers/orders.js       orders/routes.js
controllers/users.js        orders/service.js
services/orders.js          orders/repo.js
services/users.js           orders/orders.test.js
models/orders.js            users/...
```

Order-এর নিয়ম বদলাতে এক folder-ই খোলা থাকে। অন্য folder থেকে শুধু `orders/service.js` ডাকুন, তার `repo.js` নয়: **দরজা দিয়ে আসুন, জানালা দিয়ে নয়।**

**কতটা ভাগ?**

| Project | গঠন |
| --- | --- |
| Script, ৩টি route | এক ফাইল |
| ১০-২০টি route | `routes` + `service`, repo পরে |
| বড় দল | Module ধরে folder, প্রতিটির এক দরজা ([modular monolith](./microservices)) |

## বলুন তো, Transaction কোথায়?

Order লেখা আর stock কমানো একসাথে হতে হবে। দুটি আলাদা repo-তে। `BEGIN` লিখবেন কোন ঘরে?

::: details উত্তর দেখুন
Service-এ, কারণ "এই দুটি একসাথে" একটি **নিয়ম**। কিন্তু SQL ছাড়া: `await inTransaction(async (tx) => { await orders(tx).add(...); await stock(tx).take(...); })`। Repo `tx` নেয়, নিজে `BEGIN` করে না ([Transaction](./transactions))।
:::

## সাধারণ ভুল

**১. তিন route-এর app-এ আট layer।** প্রতি বদলে আট ফাইল। কষ্ট হলে তখন ভাগ।

**২. Service-এ `req` পাঠানো।** তখন HTTP ছাড়া ডাকা যায় না। শুধু দরকারি মান দিন।

**৩. `utils.js`-এ ৮০০ লাইন।** নাম দিন কাজে: `money.js`, `phone.js`।

**৪. A import করে B, B import করে A।** `undefined` আসে হঠাৎ। দুটিরই যা লাগে তা তৃতীয় ফাইলে, বা [event](./events)।

## পাঁচ লাইনে সারাংশ

1. Route HTTP চেনে, service নিয়ম, repo SQL।
2. Dependency parameter দিয়ে আসে।
3. জোড়া লাগে এক জায়গায়, app.js-এ।
4. Folder জিনিস ধরে।
5. কষ্ট শুরু হলে ভাগ, আগে নয়।

## নিজেকে যাচাই করুন

**১. Class না function?**

::: details উত্তর
দুটিই চলে। Function-এ `this` হারানোর ভয় নেই, NestJS-এ class।
:::

**২. Repository থাকলে database বদলানো সহজ?**

::: details উত্তর
খুব কমই কেউ বদলায়। আসল লাভ test আর পড়তে সুবিধা।
:::

**৩. Zod কোথায়?**

::: details উত্তর
Route-এ, দরজায়। ভেতরে যা আসে তা বিশ্বাসযোগ্য।
:::

## হাতে-কলমে

একই `orders` service দিয়ে command line থেকে order নিন, HTTP ছাড়া।

::: details সমাধান
```js [cli.js]
import { DatabaseSync } from "node:sqlite";
import { makeOrderRepo } from "./orders/repo.js";
import { makeOrderService } from "./orders/service.js";

const db = new DatabaseSync(":memory:");
db.exec(`
  CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT, taka INTEGER);
  CREATE TABLE orders (id INTEGER PRIMARY KEY, item_id INTEGER, count INTEGER, taka INTEGER);
  INSERT INTO items VALUES (1, 'tea', 15);
`);
const orders = makeOrderService({ repo: makeOrderRepo(db), notify: async () => {} });

const [itemId, count] = process.argv.slice(2).map(Number);
await orders.place({ itemId, count }).then(
  ({ taka }) => console.log(`${taka} taka`),
  (error) => console.log(error.message),
);
```

```bash
node cli.js 1 10
node cli.js 9 1
```

```text [আউটপুট]
135 taka
no such item
```

Route নেই, তবু নিয়ম একই। এটিই ভাগ ঠিক হওয়ার প্রমাণ।
:::

## রিভিশন

- তিন ঘর, কে কী জানে না?
- Service ৪০৪ বলে না কেন?
- Dependency injection library ছাড়া কীভাবে?
