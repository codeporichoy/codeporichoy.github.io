# ২৯. PostgreSQL ও Connection Pool

> **এই অধ্যায় শেষে পারবেন:** Node থেকে PostgreSQL-এ যুক্ত হতে, pool ঠিকভাবে ব্যবহার করতে, আর API-র সাথে জুড়তে।
>
> **আগে জানা দরকার:** [Database ও SQL](./database), [Config ও env](./process-env)

## গল্প দিয়ে শুরু

গুদামে মাল আনতে প্রতিবার নতুন ভ্যান কিনলে? কেনা, কাগজ করা, চালক ঠিক করা, তারপর এক বস্তা চিনি আনা, শেষে ভ্যান বেচে দেওয়া! রিনা রাখলেন দশটি ভ্যানের একটি **গ্যারেজ**: দরকারে একটি নাও, কাজ শেষে ফেরত। সব ভ্যান বাইরে থাকলে একটু দাঁড়াও। এই গ্যারেজই connection pool।

## সহজ করে ভাবুন: গ্যারেজের নিয়ম

```mermaid
flowchart LR
  R1[Request ১] --> P{Pool: max ১০}
  R2[Request ২] --> P
  R3[Request ৩] --> P
  P --> C1[connection] --> D[(PostgreSQL)]
  P --> C2[connection] --> D
```

Connection খোলা দামি (TCP, TLS, login), query সস্তা। তাই খোলা connection বারবার ব্যবহার।

## কোডে দেখি

### ১. PostgreSQL চালু

```bash [চালাবেন না]
docker run --name shop-db -e POSTGRES_PASSWORD=secret -p 5432:5432 -d postgres:18-alpine
```

```bash
npm install pg
```

### ২. একটিই pool, পুরো app-এ

```js [db.js]
import { Pool } from "pg";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? "postgres://postgres:secret@localhost:5432/postgres",
  max: 10,
  connectionTimeoutMillis: 3000,
  statement_timeout: 5000,
});

pool.on("error", (error) => console.error("idle connection died:", error.message));
```

`pool.on("error")` না থাকলে অলস connection কাটা পড়লে পুরো process পড়ে যায় ([error event](./events))।

```js [setup.js]
import { pool } from "./db.js";

await pool.query(`
  CREATE TABLE IF NOT EXISTS items (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       text NOT NULL UNIQUE,
    taka       integer NOT NULL CHECK (taka > 0),
    tags       text[] NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
  )
`);
const { rows, rowCount } = await pool.query(
  "INSERT INTO items (name, taka, tags) VALUES ($1, $2, $3), ($4, $5, $6) RETURNING id, name, taka, tags",
  ["tea", 15, ["hot"], "cake", 40, []],
);
console.log(rowCount, rows);
await pool.end();
```

```text [আউটপুট]
2 [
  { id: '1', name: 'tea', taka: 15, tags: [ 'hot' ] },
  { id: '2', name: 'cake', taka: 40, tags: [] }
]
```

`id` এল `'1'`, লেখা হয়ে! `bigint` JavaScript-এর নিরাপদ সীমার বাইরে যেতে পারে বলে `pg` লেখা দেয়। এটি ভালো: id দিয়ে অঙ্ক করার কথা নয়।

### ৩. API-র সাথে

```bash
npm install express
```

```js [app.js]
import express from "express";
import { pool } from "./db.js";

const app = express();
app.use(express.json());

app.get("/items", async (req, res) => {
  const { rows } = await pool.query(
    "SELECT id, name, taka FROM items WHERE $1::text IS NULL OR name ILIKE '%' || $1 || '%' ORDER BY id LIMIT 50",
    [req.query.search ?? null],
  );
  res.json({ data: rows });
});

app.post("/items", async (req, res) => {
  const { name, taka } = req.body;
  const { rows } = await pool.query("INSERT INTO items (name, taka) VALUES ($1, $2) RETURNING *", [name, taka]);
  res.status(201).json(rows[0]);
});

const STATUS = {
  23505: [409, "already exists"],
  23503: [409, "points to something that does not exist"],
  23502: [400, "something is missing"],
  23514: [400, "value not allowed"],
};
app.use((error, req, res, next) => {
  const [status, message] = STATUS[error.code] ?? [500, "something went wrong"];
  if (status === 500) console.error(error);
  res.status(status).json({ error: message, rule: status === 500 ? undefined : error.constraint });
});

const server = app.listen(3000);
process.on("SIGTERM", () => server.close(() => pool.end()));
```

```bash [Terminal ১]
node app.js
```

```bash
api() { curl -w ' [%{http_code}]\n' -H 'content-type: application/json' "$@"; }
api 'localhost:3000/items?search=TE'
api localhost:3000/items -d '{"name":"tea","taka":20}'
api localhost:3000/items -d '{"name":"bad","taka":-1}'
api localhost:3000/items -d '{"name":"juice"}'
api -G localhost:3000/items --data-urlencode "search=x' OR 1=1 --"
```

```text [আউটপুট]
{"data":[{"id":"1","name":"tea","taka":15}]} [200]
{"error":"already exists","rule":"items_name_key"} [409]
{"error":"value not allowed","rule":"items_taka_check"} [400]
{"error":"something is missing"} [400]
{"data":[]} [200]
```

PostgreSQL-এর **error code** (`23505`) ধরুন, লেখা নয়: লেখা ভাষা ও version-এ বদলায়।

## ধীর query খোঁজা

```js [explain.js]
import { pool } from "./db.js";
await pool.query("INSERT INTO items (name, taka) SELECT 'item ' || n, 10 FROM generate_series(1, 20000) n");

const plan = async () => {
  await pool.query("ANALYZE items");
  const { rows } = await pool.query("EXPLAIN SELECT * FROM items WHERE lower(name) = 'item 5'");
  console.log(rows[0]["QUERY PLAN"].split("(")[0]);
};
await plan();
await pool.query("CREATE INDEX items_lower_name ON items (lower(name))");
await plan();
await pool.end();
```

```text [আউটপুট]
Seq Scan on items
Index Scan using items_lower_name on items
```

`Seq Scan` মানে পুরো table পড়া। `EXPLAIN ANALYZE` দিলে query সত্যিই চলে, আর আসল সময়ও দেখায়। বড় table-এ একটি row খুঁজতে এটি দেখলে index ভাবুন। চলতি table-এ `CREATE INDEX CONCURRENTLY`, নইলে লেখা আটকে থাকে।

## বলুন তো, Pool-এ কী হবে?

```js [leak.js]
import { Pool } from "pg";
const pool = new Pool({
  connectionString: "postgres://postgres:secret@localhost:5432/postgres",
  max: 2,
  connectionTimeoutMillis: 300,
});
for (let i = 1; i <= 3; i++) {
  try {
    const client = await pool.connect();
    await client.query("SELECT 1");
    console.log(i, "ok, busy:", pool.totalCount - pool.idleCount);
  } catch (error) {
    console.log(i, error.message);
  }
}
process.exit();
```

::: details উত্তর দেখুন
```text [আউটপুট]
1 ok, busy: 1
2 ok, busy: 2
3 timeout exceeded when trying to connect
```

`client.release()` নেই! দুটি ভ্যান আর ফেরেনি, তৃতীয়জন দাঁড়িয়েই থাকল। এক লাইনের query-তে `pool.query()` নিজেই ফেরত দেয়। `connect()` লাগলে (যেমন [transaction](./transactions)) `finally`-তে `release()`।
:::

## সাধারণ ভুল

**১. প্রতি request-এ `new Pool()` বা `new Client()`।** Pool একটিই, module-এর ওপরে।

**২. `max: 500`।** PostgreSQL-এর সাধারণ সীমা ১০০ connection, **সব** app মিলিয়ে। ৪টি copy × ১০ = ৪০ হলে যথেষ্ট। বেশি copy হলে PgBouncer।

**৩. `WHERE id IN ($1)`-এ array দেওয়া।** `WHERE id = ANY($1)`।

**৪. `numeric` column লেখা হয়ে আসে দেখে অবাক।** ইচ্ছা করেই, দশমিক হারাতে না দিতে। টাকা `integer`-এ রাখলে সমস্যাই নেই।

## পাঁচ লাইনে সারাংশ

1. পুরো app-এ একটি pool।
2. মান `$1`, `$2` দিয়ে।
3. Error-এর code দেখে ৪০৯ বা ৪০০।
4. connect() নিলে finally-তে release()।
5. ধীর হলে EXPLAIN ANALYZE।

## নিজেকে যাচাই করুন

**১. `timestamptz` না `timestamp`?**

::: details উত্তর
`timestamptz`, সবসময়। সেটি সঠিক মুহূর্ত রাখে।
:::

**২. `statement_timeout` কেন?**

::: details উত্তর
একটি খারাপ query যেন সব connection আটকে না রাখে।
:::

**৩. Password কোথায়?**

::: details উত্তর
`DATABASE_URL`-এ, [env](./process-env) থেকে; code-এ নয়।
:::

## হাতে-কলমে

`GET /items/:id` যোগ করুন। `abc` দিলে যেন ৪০০ আসে, ৫০০ নয়।

::: details সমাধান
```js [item.js]
import { pool } from "./db.js";

export async function findItem(id) {
  if (!/^\d{1,18}$/.test(id)) return [400, { error: "id is a number" }];
  const { rows } = await pool.query("SELECT id, name, taka FROM items WHERE id = $1", [id]);
  return rows[0] ? [200, rows[0]] : [404, { error: "no such item" }];
}

for (const id of ["1", "abc", "99999999"]) console.log(id, await findItem(id));
await pool.end();
```

```text [আউটপুট]
1 [ 200, { id: '1', name: 'tea', taka: 15 } ]
abc [ 400, { error: 'id is a number' } ]
99999999 [ 404, { error: 'no such item' } ]
```

Route-এ: `const [status, body] = await findItem(req.params.id); res.status(status).json(body)`।
:::

## রিভিশন

- Pool কেন? গ্যারেজের গল্পে বলুন
- Pool leak কীভাবে হয়, কীভাবে ধরবেন?
- ২৩৫০৫ দেখলে client-কে কী দেবেন?
