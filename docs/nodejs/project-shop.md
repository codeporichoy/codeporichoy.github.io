# ৬৩. Project ৪: দোকান, টাকা ও Stock-সহ

> **এই অধ্যায় শেষে পারবেন:** Stock, order, payment webhook আর রসিদ-সহ একটি দোকানের backend বানাতে, যেখানে টাকা বা পণ্য কোনোটিই গরমিল হয় না।
>
> **আগে জানা দরকার:** [Transaction](./transactions), [Webhook](./advanced-security), [Job](./jobs-queues)

## গল্প দিয়ে শুরু

Blog-এ ভুল হলে একটি লেখা দেরিতে দেখা যায়। দোকানে ভুল হলে **টাকা যায়**। একই কেক দুজনকে বিক্রি, টাকা কাটা কিন্তু order নেই, একই webhook দুবার এসে দুবার মাল পাঠানো, দাম ক্রেতা নিজে বসিয়ে দেওয়া: চারটিই বাস্তবে রোজ হয়। এই project-এ প্রতিটির দরজা আগে বন্ধ করব, তারপর চা বেচব।

## সহজ করে ভাবুন: Order-এর জীবন

```mermaid
stateDiagram-v2
  [*] --> pending: stock ধরে রাখা
  pending --> paid: webhook, টাকা মিলেছে
  pending --> expired: সময় শেষ, stock ফেরত
  paid --> sent
  paid --> refunded
```

| বিপদ | দরজা |
| --- | --- |
| শেষ কেক দুজনকে | শর্তসহ `UPDATE`, transaction-এ |
| দাম বদলে পাঠানো | দাম **সবসময় database থেকে** |
| দুবার click | `Idempotency-Key` + `UNIQUE` |
| Webhook দুবার বা নকল | সিল + `status = 'pending'` শর্ত |
| টাকা না দিয়ে stock আটকে রাখা | মেয়াদ, তারপর ফেরত |

## কোডে দেখি

### ধাপ ১: Table, নিয়মসহ

```bash
npm install express pg
```

```js [db.js]
import { Pool } from "pg";

export const pool = new Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:secret@localhost:5432/postgres" });

export async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export const reset = () =>
  pool.query(`
    DROP TABLE IF EXISTS outbox, order_lines, orders, items;
    CREATE TABLE items (
      id    integer PRIMARY KEY,
      name  text NOT NULL,
      taka  integer NOT NULL CHECK (taka > 0),
      stock integer NOT NULL CHECK (stock >= 0)
    );
    CREATE TABLE orders (
      id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      customer_id integer NOT NULL,
      request_key text NOT NULL,
      status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'sent', 'expired', 'refunded')),
      taka        integer NOT NULL,
      expires_at  timestamptz NOT NULL,
      UNIQUE (customer_id, request_key)
    );
    CREATE TABLE order_lines (
      order_id integer NOT NULL REFERENCES orders (id),
      item_id  integer NOT NULL REFERENCES items (id),
      count    integer NOT NULL CHECK (count > 0),
      taka     integer NOT NULL,
      PRIMARY KEY (order_id, item_id)
    );
    CREATE TABLE outbox (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, kind text NOT NULL, body jsonb NOT NULL, sent boolean NOT NULL DEFAULT false);
    INSERT INTO items VALUES (1, 'tea', 15, 100), (2, 'cake', 40, 3);
  `);
```

`order_lines.taka` হলো **তখনকার** দাম। কাল চায়ের দাম বাড়লেও পুরোনো রসিদ বদলাবে না।

### ধাপ ২: নিয়ম

```js [shop.js]
import { transaction } from "./db.js";

export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function placeOrder({ customerId, key, lines, minutes = 15 }) {
  const sorted = lines.toSorted((a, b) => a.itemId - b.itemId);
  return transaction(async (tx) => {
    const { rows: [order] } = await tx.query(
      `INSERT INTO orders (customer_id, request_key, taka, expires_at) VALUES ($1, $2, 0, now() + $3 * interval '1 minute')
       ON CONFLICT (customer_id, request_key) DO NOTHING RETURNING id`,
      [customerId, key, minutes],
    );
    if (!order) {
      const { rows: [old] } = await tx.query("SELECT id, status, taka FROM orders WHERE customer_id = $1 AND request_key = $2", [customerId, key]);
      return old;
    }
    let total = 0;
    for (const { itemId, count } of sorted) {
      const { rows: [item] } = await tx.query("UPDATE items SET stock = stock - $2 WHERE id = $1 AND stock >= $2 RETURNING taka", [itemId, count]);
      if (!item) throw new Problem(409, `item ${itemId} is not available`);
      await tx.query("INSERT INTO order_lines VALUES ($1, $2, $3, $4)", [order.id, itemId, count, item.taka]);
      total += item.taka * count;
    }
    const { rows: [saved] } = await tx.query("UPDATE orders SET taka = $2 WHERE id = $1 RETURNING id, status, taka", [order.id, total]);
    return saved;
  });
}

export async function markPaid({ orderId, taka }) {
  return transaction(async (tx) => {
    const { rows: [order] } = await tx.query("SELECT * FROM orders WHERE id = $1 FOR UPDATE", [orderId]);
    if (!order) throw new Problem(404, "no such order");
    if (order.status === "paid" || order.status === "sent") return "already paid";
    const say = (kind) => tx.query("INSERT INTO outbox (kind, body) VALUES ($1, $2)", [kind, { orderId, taka }]);
    if (order.status !== "pending" || order.taka !== taka) {
      await say("needs-human");
      return "a human will look";
    }
    await tx.query("UPDATE orders SET status = 'paid' WHERE id = $1", [orderId]);
    await say("receipt");
    return "paid";
  });
}

export async function expireOld() {
  return transaction(async (tx) => {
    const { rows } = await tx.query(
      `UPDATE orders SET status = 'expired' WHERE id IN (
         SELECT id FROM orders WHERE status = 'pending' AND expires_at < now() ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED
       ) RETURNING id`,
    );
    const ids = rows.map((row) => row.id);
    await tx.query(
      `UPDATE items SET stock = stock + back.count
       FROM (SELECT item_id, sum(count)::int AS count FROM order_lines WHERE order_id = ANY($1) GROUP BY item_id) back
       WHERE items.id = back.item_id`,
      [ids],
    );
    return ids.length;
  });
}
```

একটু থেমে পড়ুন:

- **`sorted`**: সবাই একই ক্রমে item-এ তালা দেয়, নইলে দুই order একে অন্যের জন্য দাঁড়িয়ে থাকে ([deadlock](./transactions))
- **Order আগে লেখা, `ON CONFLICT`-সহ**: একই key নিয়ে দ্বিতীয় request এলে সে প্রথমটির শেষ হওয়া পর্যন্ত দাঁড়ায়, তারপর তার উত্তরই পায়
- **`needs-human`**: মেয়াদ শেষের পরে টাকা এলে, বা টাকার অঙ্ক না মিললে চুপ করে থাকা যাবে না। টাকা **সত্যিই** এসেছে
- **রসিদ outbox-এ**, একই transaction-এ। Email পাঠাবে [worker](./jobs-queues)

### ধাপ ৩: API ও webhook

```js [app.js]
import { createHmac, timingSafeEqual } from "node:crypto";
import express from "express";
import { placeOrder, Problem, markPaid } from "./shop.js";

const SECRET = process.env.WEBHOOK_SECRET ?? "learning-secret";
export const seal = (body) => createHmac("sha256", SECRET).update(body).digest("hex");

export function makeApp() {
  const app = express();

  app.post("/webhooks/payment", express.raw({ type: "application/json" }), async (req, res) => {
    const given = Buffer.from(req.headers["x-seal"] ?? "", "hex");
    const right = Buffer.from(seal(req.body), "hex");
    if (given.length !== right.length || !timingSafeEqual(given, right)) throw new Problem(401, "bad seal");
    const { orderId, taka } = JSON.parse(req.body);
    res.json({ result: await markPaid({ orderId, taka }) });
  });

  app.use(express.json());
  app.post("/orders", async (req, res) => {
    const customerId = Number(req.headers["x-customer"]); // আসল app-এ session
    const key = req.headers["idempotency-key"];
    const lines = req.body?.lines;
    if (!key || key.length > 100) throw new Problem(400, "Idempotency-Key header is needed");
    const ok = Array.isArray(lines) && lines.length > 0 && lines.length <= 20;
    if (!ok || lines.some((l) => !Number.isInteger(l.itemId) || !Number.isInteger(l.count) || l.count < 1 || l.count > 20)) {
      throw new Problem(400, "lines must be [{ itemId, count }]");
    }
    if (new Set(lines.map((l) => l.itemId)).size !== lines.length) throw new Problem(400, "one line for each item");
    res.status(201).json(await placeOrder({ customerId, key, lines }));
  });

  app.use((error, req, res, next) => {
    if (error.status < 500) return res.status(error.status).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "something went wrong" });
  });
  return app;
}
```

```js [server.js]
import { makeApp } from "./app.js";
import { reset } from "./db.js";
await reset(); // শুধু শেখার জন্য!
makeApp().listen(3000);
```

```bash [Terminal ১]
node server.js
```

```bash
sleep 0.5
order() { curl -w ' [%{http_code}]\n' localhost:3000/orders -H 'content-type: application/json' -H "x-customer: $1" -H "idempotency-key: $2" -d "$3"; }
order 7 click-1 '{"lines":[{"itemId":2,"count":2},{"itemId":1,"count":1}]}'
order 7 click-1 '{"lines":[{"itemId":2,"count":2},{"itemId":1,"count":1}]}'
order 8 click-1 '{"lines":[{"itemId":2,"count":2}]}'
order 8 click-2 '{"lines":[{"itemId":1,"count":1,"taka":1}]}'

pay() { curl -w ' [%{http_code}]\n' localhost:3000/webhooks/payment -H 'content-type: application/json' -H "x-seal: $2" -d "$1"; }
sign() { printf '%s' "$1" | openssl dgst -sha256 -hmac learning-secret -r | cut -d' ' -f1; }
body='{"orderId":1,"taka":95}'
pay "$body" "$(sign "$body")"
pay "$body" "$(sign "$body")"
pay '{"orderId":3,"taka":15}' "$(sign "$body")"
```

```text [আউটপুট]
{"id":1,"status":"pending","taka":95} [201]
{"id":1,"status":"pending","taka":95} [201]
{"error":"item 2 is not available"} [409]
{"id":4,"status":"pending","taka":15} [201]
{"result":"paid"} [200]
{"result":"already paid"} [200]
{"error":"bad seal"} [401]
```

ক্রেতা `"taka": 1` পাঠিয়েছিলেন, কেউ শোনেনি: দাম আসে `items` থেকে। শেষ order-এর id ৪, ২ নয়: বাতিল হওয়া চেষ্টাও নম্বর খরচ করে। তাই id দেখে "কয়টি order" বলা যায় না।

### ধাপ ৪: ভিড় আর হিসাব

```js [shop.test.js]
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { pool, reset } from "./db.js";
import { expireOld, markPaid, placeOrder } from "./shop.js";

beforeEach(reset);
after(() => pool.end());
const stock = async (id) => (await pool.query("SELECT stock FROM items WHERE id = $1", [id])).rows[0].stock;
const outbox = async () => (await pool.query("SELECT kind FROM outbox ORDER BY id")).rows.map((row) => row.kind);
const cake = (customerId, more = {}) => placeOrder({ customerId, key: "k", lines: [{ itemId: 2, count: 1 }], ...more });

test("20 people, 3 cakes", async () => {
  const all = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => cake(i)));
  assert.equal(all.filter((a) => a.status === "fulfilled").length, 3);
  assert.equal(await stock(2), 0);
});

test("five fast clicks make one order", async () => {
  const all = await Promise.all(Array.from({ length: 5 }, () => cake(7)));
  assert.equal(new Set(all.map((order) => order.id)).size, 1);
  assert.equal(await stock(2), 2);
});

test("opposite baskets do not wait for each other forever", async () => {
  const baskets = Array.from({ length: 20 }, (_, i) => (i % 2 ? [1, 2] : [2, 1]).map((itemId) => ({ itemId, count: 1 })));
  const all = await Promise.allSettled(baskets.map((lines, i) => placeOrder({ customerId: i, key: "k", lines })));
  assert.deepEqual([...new Set(all.filter((a) => a.reason).map((a) => a.reason.message))], ["item 2 is not available"]);
  assert.equal(await stock(1), 97);
});

test("the same payment twice gives one receipt", async () => {
  const { id, taka } = await cake(7);
  const answers = await Promise.all([1, 2, 3].map(() => markPaid({ orderId: id, taka })));
  assert.deepEqual(answers.toSorted(), ["already paid", "already paid", "paid"]);
  assert.deepEqual(await outbox(), ["receipt"]);
});

test("unpaid orders give the stock back, once", async () => {
  const { id, taka } = await cake(7, { minutes: -1 });
  assert.equal(await stock(2), 2);
  assert.deepEqual((await Promise.all([expireOld(), expireOld()])).toSorted(), [0, 1]);
  assert.equal(await stock(2), 3);
  assert.equal(await markPaid({ orderId: id, taka }), "a human will look");
  assert.deepEqual(await outbox(), ["needs-human"]);
});
```

```bash
node --test shop.test.js | grep -E '^(✔|✖)'
```

```text [আউটপুট]
✔ 20 people, 3 cakes (74.130209ms)
✔ five fast clicks make one order (39.798281ms)
✔ opposite baskets do not wait for each other forever (65.239039ms)
✔ the same payment twice gives one receipt (46.679273ms)
✔ unpaid orders give the stock back, once (49.534036ms)
```

এই পাঁচটি test-ই project-টির আসল মূল্য। হাতে click করে একটিও ধরা পড়ত না।

## বলুন তো, টাকা কাটা হলো, webhook এল না

Payment সেবা webhook পাঠাতে পারল না, আমাদের server তখন বন্ধ ছিল। ক্রেতার টাকা গেছে, order `pending`। কী করবেন?

::: details উত্তর দেখুন
তিন স্তর: (১) ভালো সেবা কয়েক ঘণ্টা ধরে আবার পাঠায়, আমাদের `markPaid` দুবার সইতে পারে। (২) `expireOld()`-এর আগে সেবার API-তে **জিজ্ঞেস করুন** "এই order-এর টাকা এসেছে?" (৩) প্রতি রাতে দুই পাশের তালিকা মেলান (**reconciliation**), গরমিল গেলে মানুষের কাছে। Webhook দ্রুত খবর, শেষ সত্য নয়।
:::

## সাধারণ ভুল

**১. Payment সফল পাতায় এলেই `paid` ধরা।** ওই URL যে কেউ খুলতে পারে। শুধু যাচাই করা webhook বা API।

**২. টাকা `float`-এ।** পয়সা হারায়। পূর্ণসংখ্যা।

**৩. Card number নিজে রাখা।** কখনো না। সেবার পাতায় card দিক, আপনি পাবেন শুধু token।

## পাঁচ লাইনে সারাংশ

1. দাম database থেকে, ক্রেতা থেকে নয়।
2. Stock কমে শর্তসহ UPDATE-এ।
3. একই key মানে একই order।
4. Webhook: সিল, আর দুবার সইবার ক্ষমতা।
5. গরমিল লুকাবেন না, মানুষকে জানান।

## হাতে-কলমে

যোগ করুন: (১) outbox পড়ে email পাঠানো worker, (২) `refund`, stock ফেরতসহ, (৩) আসল sandbox (Stripe, SSLCommerz বা bKash), (৪) `/metrics`-এ order ও ব্যর্থ payment, (৫) একটি ছোট frontend।

::: details সমাধান
ইঙ্গিত: (১) `SELECT ... WHERE NOT sent ORDER BY id LIMIT 10 FOR UPDATE SKIP LOCKED`, পাঠিয়ে `sent = true`। (২) `paid` থেকেই শুধু; আগে সেবাকে refund বলুন `Idempotency-Key: refund-<id>` দিয়ে, উত্তর পেলে status। (৩) Webhook নিজের computer-এ আনতে তাদের CLI বা একটি tunnel। (৪) হঠাৎ `needs-human` বাড়লে alert।
:::

## রিভিশন

- চারটি বাস্তব বিপদ, চারটি দরজা
- `toSorted` না থাকলে কী হতো?
- Webhook না এলে তিন স্তর কী কী?
