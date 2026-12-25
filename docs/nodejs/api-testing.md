# ৪১. API Test: আসল Request দিয়ে

> **এই অধ্যায় শেষে পারবেন:** পুরো API আসল HTTP দিয়ে test করতে, প্রতি test-কে পরিষ্কার database দিতে, আর বাইরের সেবা নকল করতে।
>
> **আগে জানা দরকার:** [Test লেখা](./testing-quality), [Express](./express), [Database](./database)

## গল্প দিয়ে শুরু

গাড়ির প্রতিটি যন্ত্র আলাদা পরীক্ষায় পাস। জোড়া লাগানোর পর দেখা গেল ব্রেকের তার লাগানোই হয়নি! তাই শেষে একবার **গাড়িটি চালিয়ে** দেখতে হয়, ফাঁকা মাঠে, আসল রাস্তায় নয়। API test সেই মাঠ: আসল request, আসল database, কিন্তু সবই আলাদা।

## সহজ করে ভাবুন: Test-এর যোগ্য গঠন

```mermaid
flowchart LR
  T[test] --> M["makeApp({ db, sendSms })"]
  S[server.js] --> M
  T -.-> D1[(নতুন database)] & F[নকল SMS]
  S -.-> D2[(আসল database)] & R[আসল SMS]
```

App **বানানো** আর **চালু করা** আলাদা ফাইলে। এটুকুই আসল কৌশল।

## কোডে দেখি

### ১. App, দুই ভাগে

```bash
npm install express
```

```js [app.js]
import express from "express";

export function makeApp({ db, sendSms }) {
  const app = express();
  app.use(express.json());

  app.post("/orders", async (req, res) => {
    const { phone, item } = req.body ?? {};
    if (!phone || !item) return res.status(400).json({ error: "phone and item are needed" });
    const order = db.prepare("INSERT INTO orders (phone, item) VALUES (?, ?) RETURNING *").get(phone, item);
    await sendSms(phone, `Order ${order.id}: ${item}`).catch(() => {});
    res.status(201).json(order);
  });

  app.get("/orders/:id", (req, res) => {
    const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(req.params.id);
    if (!order) return res.status(404).json({ error: "no such order" });
    res.json(order);
  });
  return app;
}
```

```js [db.js]
import { DatabaseSync } from "node:sqlite";

export function openDb(path) {
  const db = new DatabaseSync(path);
  db.exec("CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY, phone TEXT NOT NULL, item TEXT NOT NULL) STRICT");
  return db;
}
```

```js [server.js]
import { makeApp } from "./app.js";
import { openDb } from "./db.js";
import { sendSms } from "./sms.js";

makeApp({ db: openDb("shop.db"), sendSms }).listen(3000);
```

### ২. মাঠ বানানো

```js [test-helper.js]
import { once } from "node:events";
import { makeApp } from "./app.js";
import { openDb } from "./db.js";

export async function startApp(t, parts = {}) {
  const db = openDb(":memory:");
  const sendSms = t.mock.fn(async () => {});
  const server = makeApp({ db, sendSms, ...parts }).listen(0);
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
    db.close();
  });

  const call = async (method, path, body) => {
    const res = await fetch(`http://localhost:${server.address().port}${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  return { call, db, sendSms };
}
```

- **`listen(0)`**: Node নিজে খালি port দেয়, তাই অনেক test একসাথে চলে
- **`:memory:`**: প্রতি test-এর একদম নতুন database
- **`t.after`**: ব্যর্থ হলেও পরিষ্কার হয়

### ৩. Test

```js [orders.test.js]
import assert from "node:assert/strict";
import { test } from "node:test";
import { startApp } from "./test-helper.js";

test("an order is saved and an sms is sent", async (t) => {
  const { call, sendSms } = await startApp(t);

  const made = await call("POST", "/orders", { phone: "01711", item: "tea" });
  assert.equal(made.status, 201);
  assert.deepEqual((await call("GET", `/orders/${made.body.id}`)).body, made.body);
  assert.deepEqual(sendSms.mock.calls[0].arguments, ["01711", "Order 1: tea"]);
});

test("a broken sms service does not lose the order", async (t) => {
  const { call, db } = await startApp(t, { sendSms: async () => { throw new Error("sms is down"); } });

  assert.equal((await call("POST", "/orders", { phone: "01711", item: "tea" })).status, 201);
  assert.equal(db.prepare("SELECT count(*) AS n FROM orders").get().n, 1);
});

test("bad input changes nothing", async (t) => {
  const { call, db, sendSms } = await startApp(t);

  assert.equal((await call("POST", "/orders", { item: "tea" })).status, 400);
  assert.equal(db.prepare("SELECT count(*) AS n FROM orders").get().n, 0);
  assert.equal(sendSms.mock.callCount(), 0);
});
```

```bash
node --test orders.test.js | grep '✔'
```

```text [আউটপুট]
✔ an order is saved and an sms is sent (55.345104ms)
✔ a broken sms service does not lose the order (9.09135ms)
✔ bad input changes nothing (5.384208ms)
```

দ্বিতীয় test-টি হাতে পরীক্ষা করা প্রায় অসম্ভব: SMS সেবা কখন নষ্ট হবে? এখানে এক লাইন। **ব্যর্থতার রাস্তাগুলোই test-এর সবচেয়ে দামি অংশ।**

## PostgreSQL থাকলে

SQLite দিয়ে PostgreSQL app test করবেন না: SQL এক নয়। আসলটিই নিন, তিন উপায়ে আলাদা রাখুন:

| উপায় | কেমন |
| --- | --- |
| প্রতি test-এর আগে `TRUNCATE orders, users RESTART IDENTITY` | সরল; একসাথে একটি ফাইল (`--test-concurrency=1`) |
| প্রতি ফাইলের নিজের database বা schema | একসাথে অনেক ফাইল চলে |
| `testcontainers` | Test নিজেই Docker-এ PostgreSQL চালু করে ও মোছে |

```js [চালাবেন না]
import { PostgreSqlContainer } from "@testcontainers/postgresql";
const box = await new PostgreSqlContainer("postgres:18-alpine").start();
const pool = new Pool({ connectionString: box.getConnectionUri() });
```

**বাইরের HTTP API** function হিসেবে না এলে `msw` দিয়ে `fetch`-এর নিচে নকল উত্তর বসান, আর মাসে একবার আসল sandbox-এর সাথে মিলিয়ে নিন।

## বলুন তো, কেন মাঝে মাঝে ব্যর্থ?

```js [চালাবেন না]
test("list", async () => {
  await call("POST", "/orders", { phone: "01711", item: "tea" });
  const { body } = await call("GET", "/orders");
  assert.equal(body.length, 1);
});
```
সব test একই `test.db` ফাইল ব্যবহার করে।

::: details উত্তর দেখুন
অন্য test-এর order-ও থাকে, আর ফাইলগুলো একসাথে চলে বলে ক্রম প্রতিবার আলাদা। প্রতি test-এর নিজের database দিন, বা নিজের বানানো id দিয়ে খুঁজুন।
:::

## সাধারণ ভুল

**১. `app.listen(3000)` সোজা `app.js`-এ।** Import করলেই server চালু। আলাদা `server.js`।

**২. শুধু ২০০ যাচাই।** Body আর database-এর অবস্থাও দেখুন।

**৩. Test শেষ, তবু process ঝুলে আছে।** Server, pool বা Redis খোলা। `t.after`-এ বন্ধ।

**৪. Snapshot-এ পুরো উত্তর।** সময় আর id প্রতিবার বদলায়, আর কেউ তফাত না পড়েই update দেয়।

## পাঁচ লাইনে সারাংশ

1. App বানানো আর চালু করা আলাদা।
2. listen(0), নতুন database, after-এ বন্ধ।
3. Database আসল, বাইরের সেবা নকল।
4. ব্যর্থতার রাস্তা আগে test করুন।
5. Status, body আর database, তিনটিই দেখুন।

## নিজেকে যাচাই করুন

**১. `supertest` লাগে?**

::: details উত্তর
না, `fetch` আছে। তবে অনেক project-এ আছে, `request(app).get("/")` চিনে রাখুন।
:::

**২. Fastify-তে?**

::: details উত্তর
`app.inject()`, port ছাড়াই। ([Fastify](./fastify))
:::

**৩. Login লাগে এমন route?**

::: details উত্তর
Helper-এ একজন user বানিয়ে তার cookie বা token সাথে দিন।
:::

## হাতে-কলমে

"একই phone থেকে এক মিনিটে দ্বিতীয় order ৪২৯" নিয়মটি যোগ করুন, আর test-এ সত্যিই এক মিনিট অপেক্ষা না করে পরীক্ষা করুন।

::: details সমাধান
```js [limit.test.js]
import assert from "node:assert/strict";
import { test } from "node:test";

function makeGate({ now = Date.now, wait = 60_000 } = {}) {
  const last = new Map();
  return (phone) => {
    if (now() - (last.get(phone) ?? -Infinity) < wait) return false;
    last.set(phone, now());
    return true;
  };
}

test("one order a minute for each phone", () => {
  let clock = 1_000_000;
  const mayOrder = makeGate({ now: () => clock });

  assert.equal(mayOrder("01711"), true);
  assert.equal(mayOrder("01711"), false);
  assert.equal(mayOrder("01811"), true);
  clock += 60_000;
  assert.equal(mayOrder("01711"), true);
});
```

```bash
node --test limit.test.js | grep '✔'
```

```text [আউটপুট]
✔ one order a minute for each phone (0.659903ms)
```

ঘড়িটিও বাইরে থেকে দেওয়া। Route-এ: `if (!mayOrder(phone)) return res.sendStatus(429)`।
:::

## রিভিশন

- `makeApp` আর `server.js` আলাদা কেন?
- `listen(0)` কী দেয়?
- কোনটি আসল রাখবেন, কোনটি নকল?
