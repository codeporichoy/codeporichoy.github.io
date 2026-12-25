# ৩০. Transaction ও Migration: সব, নয়তো কিছুই না

> **এই অধ্যায় শেষে পারবেন:** একসাথে হওয়ার কাজ transaction-এ রাখতে, শেষ পণ্যটি দুজনকে বেচা ঠেকাতে, আর table-এর বদল migration দিয়ে করতে।
>
> **আগে জানা দরকার:** [PostgreSQL](./postgres), [Async](./async-programming)

## গল্প দিয়ে শুরু

রিনা মিতুকে ৫০০ টাকা পাঠালেন। App প্রথমে রিনার খাতা থেকে ৫০০ কাটল, তারপর... বিদ্যুৎ গেল। মিতুর খাতায় কিছু যোগ হয়নি। ৫০০ টাকা কোথায়? কোথাও না! ব্যাংক তাই বলে: **দুটি লেখা একসাথে হবে, নয়তো একটিও না।** এটিই transaction।

## সহজ করে ভাবুন: তিনটি শব্দ

| শব্দ | মানে |
| --- | --- |
| `BEGIN` | এখন থেকে যা লিখি, পেন্সিলে |
| `COMMIT` | সব কালিতে পাকা |
| `ROLLBACK` | সব মুছে আগের মতো |

## কোডে দেখি

### ১. এক জায়গায় লেখা helper

```bash
npm install pg
```

```js [db.js]
import { Pool } from "pg";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? "postgres://postgres:secret@localhost:5432/postgres",
});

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
```

ভেতরে সব query **`client` দিয়ে**, `pool` দিয়ে নয়। `pool.query()` অন্য ভ্যানে চলে যেতে পারে, সেটি transaction-এর বাইরে!

### ২. টাকা পাঠানো

```js [transfer.js]
import { pool, transaction } from "./db.js";

await pool.query(`
  DROP TABLE IF EXISTS wallets;
  CREATE TABLE wallets (name text PRIMARY KEY, taka integer NOT NULL CHECK (taka >= 0));
  INSERT INTO wallets VALUES ('rina', 800), ('mitu', 0);
`);

const send = (from, to, taka) =>
  transaction(async (tx) => {
    await tx.query("UPDATE wallets SET taka = taka + $1 WHERE name = $2", [taka, to]);
    await tx.query("UPDATE wallets SET taka = taka - $1 WHERE name = $2", [taka, from]);
  });
const show = async () => console.log((await pool.query("SELECT * FROM wallets ORDER BY name DESC")).rows);

await send("rina", "mitu", 500);
await show();
await send("rina", "mitu", 500).catch((error) => console.log(error.message));
await show();
await pool.end();
```

```text [আউটপুট]
[ { name: 'rina', taka: 300 }, { name: 'mitu', taka: 500 } ]
new row for relation "wallets" violates check constraint "wallets_taka_check"
[ { name: 'rina', taka: 300 }, { name: 'mitu', taka: 500 } ]
```

দ্বিতীয়বার মিতুর টাকা আগে **বেড়েছিল**, তারপর `CHECK` আটকাল, আর `ROLLBACK` সেই বাড়াটিও ফেরত নিল।

### ৩. শেষ কেকটি দুজনকে!

Transaction থাকলেই সব ঠিক নয়। দুজন একই মুহূর্তে কিনলে:

```js [race.js]
import { setTimeout as sleep } from "node:timers/promises";
import { pool, transaction } from "./db.js";

const reset = () =>
  pool.query("DROP TABLE IF EXISTS stock; CREATE TABLE stock (item text PRIMARY KEY, left_over integer); INSERT INTO stock VALUES ('cake', 1)");

const buyBad = () =>
  transaction(async (tx) => {
    const { rows } = await tx.query("SELECT left_over FROM stock WHERE item = 'cake'");
    if (rows[0].left_over < 1) return "sold out";
    await sleep(50);
    await tx.query("UPDATE stock SET left_over = $1 WHERE item = 'cake'", [rows[0].left_over - 1]);
    return "bought";
  });

const buyGood = () =>
  transaction(async (tx) => {
    const { rowCount } = await tx.query("UPDATE stock SET left_over = left_over - 1 WHERE item = 'cake' AND left_over > 0");
    return rowCount === 1 ? "bought" : "sold out";
  });

await reset();
console.log("bad ", await Promise.all([buyBad(), buyBad()]));
await reset();
console.log("good", (await Promise.all([buyGood(), buyGood()])).sort());
await pool.end();
```

```text [আউটপুট]
bad  [ 'bought', 'bought' ]
good [ 'bought', 'sold out' ]
```

এক কেক, দুই ক্রেতা! `SELECT` করে JavaScript-এ হিসাব করে `UPDATE` করলে মাঝের ফাঁকে অন্য কেউ ঢুকে পড়ে।

| উপায় | কখন |
| --- | --- |
| **শর্ত `UPDATE`-এর ভেতরেই** | পারলে এটিই, সবচেয়ে সরল |
| `SELECT ... FOR UPDATE` | মাঝে JavaScript-এ জটিল হিসাব লাগলে; row-টি তালা |
| `version` column মেলানো | মানুষ form খুলে ১০ মিনিট পরে save করলে |
| `ISOLATION LEVEL SERIALIZABLE` | জটিল নিয়ম; `40001` error এলে পুরোটা আবার |

### ৪. বাইরের কাজ transaction-এ নয়

Email পাঠানো বা payment API ডাকা `BEGIN` আর `COMMIT`-এর মাঝে রাখবেন না। ধীর API-র পুরো সময় row তালা থাকে, আর `ROLLBACK` পাঠানো email ফেরাতে পারে না। Commit-এর পরে করুন, বা একই transaction-এ একটি "পাঠাতে হবে" row লিখে রাখুন ([outbox](./message-queues))।

## Migration: table-এর বদলও git-এ

নিজের computer-এ `ALTER TABLE` করলেন, server-এ ভুলে গেলেন: app ভাঙল। তাই প্রতি বদল একটি **নম্বর দেওয়া ফাইল**, আর database মনে রাখে কোনগুলো হয়ে গেছে।

```bash
mkdir -p migrations
echo 'CREATE TABLE customers (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL);' > migrations/001-customers.sql
echo 'ALTER TABLE customers ADD COLUMN phone text;' > migrations/002-phone.sql
```

```js [migrate.js]
import { readdir, readFile } from "node:fs/promises";
import { pool, transaction } from "./db.js";

await transaction(async (tx) => {
  await tx.query("SELECT pg_advisory_xact_lock(4242)");
  await tx.query("CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, done_at timestamptz DEFAULT now())");
  const { rows } = await tx.query("SELECT name FROM migrations");
  const done = new Set(rows.map((row) => row.name));

  for (const name of (await readdir("migrations")).sort()) {
    if (done.has(name)) continue;
    await tx.query(await readFile(`migrations/${name}`, "utf8"));
    await tx.query("INSERT INTO migrations (name) VALUES ($1)", [name]);
    console.log("applied", name);
  }
});
console.log("up to date");
await pool.end();
```

```bash
node migrate.js
node migrate.js
```

```text [আউটপুট]
applied 001-customers.sql
applied 002-phone.sql
up to date
up to date
```

`pg_advisory_xact_lock` থাকায় তিনটি copy একসাথে চালু হলেও একজনই migration চালায়। আসল project-এ [Prisma বা Drizzle](./prisma)-এর migration, বা `node-pg-migrate`, একই ধারণা।

**পুরোনো code চলতে চলতে table বদলাতে** ধাপে ধাপে: (১) নতুন column যোগ (খালি থাকতে পারে) → (২) নতুন code দুটিতেই লেখে → (৩) পুরোনো row ভরুন → (৪) শুধু নতুনটি পড়ুন → (৫) পুরোনোটি মুছুন। এক ধাপে নাম বদলালে চলতি code সাথে সাথে ভাঙে।

## বলুন তো, কত থাকবে?

```js [quiz.js]
import { pool, transaction } from "./db.js";
await pool.query("DROP TABLE IF EXISTS t; CREATE TABLE t (n integer)");
await transaction(async (tx) => {
  await tx.query("INSERT INTO t VALUES (1)");
  await pool.query("INSERT INTO t VALUES (2)");
  throw new Error("stop");
}).catch(() => {});
console.log((await pool.query("SELECT n FROM t")).rows);
await pool.end();
```

::: details উত্তর দেখুন
```text [আউটপুট]
[ { n: 2 } ]
```

`2` গেছে `pool` দিয়ে, মানে অন্য connection-এ, transaction-এর বাইরে। তাই `ROLLBACK` তাকে ছোঁয়নি। এই ভুল চোখে পড়ে না, test-এও না।
:::

## সাধারণ ভুল

**১. `BEGIN`-এর পরে `Promise.all([tx.query(..), tx.query(..)])`।** এক connection-এ query একটার পর একটাই চলে, লাভ নেই; পরপর `await`।

**২. পুরোনো migration ফাইল সম্পাদনা।** যেখানে চলে গেছে সেখানে আর চলবে না। নতুন ফাইল লিখুন।

**৩. `40P01 deadlock detected`।** দুই transaction উল্টো ক্রমে তালা নিয়েছে। সবখানে একই ক্রমে (যেমন id অনুযায়ী) update, আর এই error-এ আবার চেষ্টা।

## পাঁচ লাইনে সারাংশ

1. একসাথে সত্য হওয়ার লেখা এক transaction-এ।
2. ভেতরে সব query একই client দিয়ে।
3. পড়ে-হিসাব-করে-লেখা নয়, শর্তসহ UPDATE।
4. বাইরের API commit-এর পরে।
5. Table বদলায় migration ফাইল, হাতে নয়।

## নিজেকে যাচাই করুন

**১. ACID এক লাইনে?**

::: details উত্তর
সব-নয়তো-কিছুই-না, নিয়ম না ভাঙা, একে অন্যকে না দেখা, আর commit হলে হারায় না।
:::

**২. একটি মাত্র `INSERT`-এ transaction লাগে?**

::: details উত্তর
না, একটি statement নিজেই একটি transaction।
:::

**৩. Migration কখন চলে?**

::: details উত্তর
Deploy-এ, নতুন code চালুর ঠিক আগে। ([CI/CD](./cicd))
:::

## হাতে-কলমে

`buy(item)`-এ `FOR UPDATE` ব্যবহার করুন: একই ক্রেতা দুটির বেশি পাবেন না, stock-ও শূন্যের নিচে নামবে না। পাঁচটি একসাথে চেষ্টা করুন।

::: details সমাধান
```js [limit.js]
import { pool, transaction } from "./db.js";
await pool.query(`
  DROP TABLE IF EXISTS sales, stock;
  CREATE TABLE stock (item text PRIMARY KEY, left_over integer);
  CREATE TABLE sales (buyer text, item text);
  INSERT INTO stock VALUES ('cake', 10);
`);

const buy = (buyer) =>
  transaction(async (tx) => {
    const { rows: [cake] } = await tx.query("SELECT left_over FROM stock WHERE item = 'cake' FOR UPDATE");
    const { rows: [mine] } = await tx.query("SELECT count(*)::int AS n FROM sales WHERE buyer = $1", [buyer]);
    if (cake.left_over < 1 || mine.n >= 2) return false;
    await tx.query("UPDATE stock SET left_over = left_over - 1 WHERE item = 'cake'");
    await tx.query("INSERT INTO sales VALUES ($1, 'cake')", [buyer]);
    return true;
  });

const results = await Promise.all(Array.from({ length: 5 }, () => buy("rina")));
console.log(results.filter(Boolean).length, "of", results.length);
console.log((await pool.query("SELECT left_over FROM stock")).rows[0]);
await pool.end();
```

```text [আউটপুট]
2 of 5
{ left_over: 8 }
```
:::

## রিভিশন

- টাকা পাঠানোর গল্পে `ROLLBACK` কোথায়?
- শেষ কেক দুজনকে বেচা: কেন হয়, তিন উপায়ে ঠেকান
- চলতি app-এ column-এর নাম বদলানোর পাঁচ ধাপ?
