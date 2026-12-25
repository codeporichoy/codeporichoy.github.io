# 🛠 Part 5: Project ও Revision

এই Part-এ `Map`-এর জায়গায় এল আসল database: SQL, pool, transaction, migration, ORM, document আর cache। এবার সব মিলিয়ে একটি জিনিস বানান।

## Project: ধারের খাতা

রিনার দোকানে অনেকে বাকিতে খান। একটি module লিখুন:

- `credit(name, taka)`: বাকি যোগ, `pay(name, taka)`: শোধ
- কারও বাকি ৫০০-র বেশি হবে না, শূন্যের নিচেও নয়, একসাথে দশটি request এলেও
- প্রতি বদলের একটি লাইন `entries`-এ, আর মোট সবসময় তার যোগফলের সমান
- `balance(name)` Redis-এ ৬০ সেকেন্ড, বদলালেই মুছবে

```bash
npm install pg ioredis
```

::: details একটি সমাধান
```js [ledger.js]
import { Redis } from "ioredis";
import { Pool } from "pg";

export const pool = new Pool({ connectionString: "postgres://postgres:secret@localhost:5432/postgres" });
export const redis = new Redis("redis://localhost:6379");

export const setup = () =>
  pool.query(`
    DROP TABLE IF EXISTS entries, accounts;
    CREATE TABLE accounts (name text PRIMARY KEY, due integer NOT NULL CHECK (due BETWEEN 0 AND 500));
    CREATE TABLE entries (
      id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      name text NOT NULL REFERENCES accounts (name),
      taka integer NOT NULL CHECK (taka <> 0),
      at   timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX entries_name ON entries (name);
  `);

async function change(name, taka) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO accounts VALUES ($1, 0) ON CONFLICT DO NOTHING", [name]);
    const { rows } = await client.query("UPDATE accounts SET due = due + $2 WHERE name = $1 RETURNING due", [name, taka]);
    await client.query("INSERT INTO entries (name, taka) VALUES ($1, $2)", [name, taka]);
    await client.query("COMMIT");
    await redis.del(`due:${name}`);
    return rows[0].due;
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23514") throw new Error("due must stay between 0 and 500");
    throw error;
  } finally {
    client.release();
  }
}

export const credit = (name, taka) => change(name, taka);
export const pay = (name, taka) => change(name, -taka);

export async function balance(name) {
  const hit = await redis.get(`due:${name}`);
  if (hit !== null) return Number(hit);
  const { rows } = await pool.query("SELECT due FROM accounts WHERE name = $1", [name]);
  const due = rows[0]?.due ?? 0;
  await redis.set(`due:${name}`, due, "EX", 60);
  return due;
}
```

```js [try.js]
import { balance, credit, pay, pool, redis, setup } from "./ledger.js";
await setup();
await redis.flushall();

const tries = await Promise.allSettled(Array.from({ length: 10 }, () => credit("karim", 80)));
console.log("accepted", tries.filter((t) => t.status === "fulfilled").length, "of", tries.length);
console.log(await balance("karim"));
await pay("karim", 100);
console.log(await balance("karim"));
await pay("karim", 9999).catch((error) => console.log(error.message));

const { rows } = await pool.query("SELECT sum(taka)::int AS from_entries, count(*)::int AS entries FROM entries");
console.log(rows[0]);
await pool.end();
await redis.quit();
```

```text [আউটপুট]
accepted 6 of 10
480
380
due must stay between 0 and 500
{ from_entries: 380, entries: 7 }
```

দশটি একসাথে, পার হলো ছয়টি (৪৮০), বাকিগুলো `CHECK` ফিরিয়ে দিল, আর তাদের `entries`-ও থাকল না। হিসাবের নিয়ম JavaScript-এ নয়, **table-এ**: তাই কোনো ফাঁক নেই।
:::

## মিশ্র প্রশ্ন

**১. একই email দিয়ে দুটি account হয়ে গেছে, অথচ code-এ আগে খোঁজা হয়। কেন?**

::: details উত্তর
দুই request একসাথে খুঁজে দুজনেই "নেই" পেয়েছে। `UNIQUE` দিন, ২৩৫০৫ ধরুন। ([Database](./database))
:::

**২. কিছুক্ষণ চলার পর সব request ঝুলে থাকে, restart দিলে ঠিক।**

::: details উত্তর
Pool leak: কোথাও `release()` নেই। ([PostgreSQL](./postgres))
:::

**৩. Transaction-এর ভেতরে `pool.query()`?**

::: details উত্তর
অন্য connection, তাই rollback-এ ফেরে না। `client` ব্যবহার করুন। ([Transaction](./transactions))
:::

**৪. একটি পাতা খুলতে ১০১টি query।**

::: details উত্তর
N+1। `JOIN`, `with`, `include` বা `populate`। ([ORM](./prisma))
:::

**৫. Post-এর comment কি post-এর ভেতরেই রাখবেন?**

::: details উত্তর
না, সীমাহীন বাড়ে। আলাদা collection বা table। ([MongoDB](./mongodb))
:::

**৬. দাম বদলালেন, তবু পুরোনো দাম দেখায়।**

::: details উত্তর
Cache মোছা হয়নি, বা browser/CDN-এর `max-age`। ([Cache](./caching))
:::

**৭. `ORDER BY created_at DESC LIMIT 20` ধীর।**

::: details উত্তর
`created_at`-এ index নেই। `EXPLAIN ANALYZE` দিয়ে নিশ্চিত হোন।
:::

## নিজেকে টিক দিন

- [ ] না দেখে `CREATE TABLE`, `JOIN`, `GROUP BY` লিখতে পারি
- [ ] মান কখনো SQL-এ জোড়া দিই না
- [ ] শেষ পণ্য দুজনকে বেচা ঠেকাতে পারি
- [ ] Migration ফাইল ছাড়া table বদলাই না
- [ ] Cache-এর key, মেয়াদ আর মোছা, তিনটিই ভাবি
