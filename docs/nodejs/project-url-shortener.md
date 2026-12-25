# ৬০. Project ১: Link ছোট করার সেবা

> **এই অধ্যায় শেষে পারবেন:** PostgreSQL আর Redis দিয়ে একটি পূর্ণ link shortener বানাতে, click গুনতে, আর পুরোটা test করতে।
>
> **আগে জানা দরকার:** [PostgreSQL](./postgres), [Cache](./caching), [System design](./system-design)

## গল্প দিয়ে শুরু

রিনার দোকানের offer-এর link ১৪০ অক্ষর। Poster-এ ছাপা যায় না, ফোনে লেখা যায় না। তিনি চান `tea.link/eid`, আর জানতে চান কতজন খুলল। ছোট জিনিস, কিন্তু ভেতরে আছে database, cache, race condition আর নিরাপত্তা, চারটিই। তাই interview-তেও এটি এত প্রিয়।

## সহজ করে ভাবুন: আগে ছবি

```mermaid
flowchart LR
  N[POST /links] --> P[(PostgreSQL)]
  O[GET /eid] --> R{Redis?}
  R -->|আছে| G[302]
  R -->|নেই| P --> G
  O -.->|INCR| R
  R -.->|প্রতি কয়েক সেকেন্ডে| P
```

| সিদ্ধান্ত | কেন |
| --- | --- |
| ৩০২, ৩০১ নয় | ৩০১ browser মনে রাখে, পরের click আর গোনা যায় না |
| এলোমেলো ৭ অক্ষরের code | গুনতি (১, ২, ৩) হলে সবাই অন্যের link অনুমান করে |
| Click আগে Redis-এ | প্রতি click-এ database-এ লেখা = একই row-তে লাইন |

## কোডে দেখি

### ধাপ ১: ডেটা

```bash
npm install express pg ioredis zod
```

```js [db.js]
import { Redis } from "ioredis";
import { Pool } from "pg";

export const pool = new Pool({ connectionString: process.env.DATABASE_URL ?? "postgres://postgres:secret@localhost:5432/postgres" });
export const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379");

export const migrate = () =>
  pool.query(`
    CREATE TABLE IF NOT EXISTS links (
      code       text PRIMARY KEY CHECK (code ~ '^[a-zA-Z0-9-]{3,30}$'),
      url        text NOT NULL,
      clicks     bigint NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `);
```

### ধাপ ২: নিয়ম

```js [links.js]
import { randomInt } from "node:crypto";

const LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const randomCode = (length = 7) => Array.from({ length }, () => LETTERS[randomInt(LETTERS.length)]).join("");

export const makeLinks = ({ pool, redis, newCode = randomCode }) => ({
  async create({ url, code }) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { rows } = await pool.query(
        "INSERT INTO links (code, url) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING code, url",
        [code ?? newCode(), url],
      );
      if (rows[0]) {
        await redis.del(`link:${rows[0].code}`);
        return rows[0];
      }
      if (code) return null;
    }
    throw new Error("could not find a free code");
  },

  async open(code) {
    const key = `link:${code}`;
    let url = await redis.get(key).catch(() => null);
    if (url === null) {
      const { rows } = await pool.query("SELECT url FROM links WHERE code = $1", [code]);
      url = rows[0]?.url ?? "";
      await redis.set(key, url, "EX", url ? 3600 : 30).catch(() => {});
    }
    if (url) await redis.hincrby("clicks", code, 1).catch(() => {});
    return url || null;
  },

  async saveClicks() {
    await redis.renamenx("clicks", "clicks:saving").catch(() => {}); // নতুন click নেই
    const waiting = await redis.hgetall("clicks:saving");
    const codes = Object.keys(waiting);
    if (codes.length === 0) return 0;
    await pool.query(
      `UPDATE links SET clicks = clicks + new.n
       FROM unnest($1::text[], $2::bigint[]) AS new (code, n) WHERE links.code = new.code`,
      [codes, Object.values(waiting)],
    );
    await redis.del("clicks:saving");
    return codes.length;
  },
});
```

তিনটি সূক্ষ্ম জায়গা:

- **`ON CONFLICT DO NOTHING`**: "আছে কি না দেখে তারপর লেখা" নয়, তাই [ফাঁক](./transactions) নেই। এলোমেলো code মিলে গেলে আবার চেষ্টা
- **নেই-ও cache হয়** (`""`, ৩০ সেকেন্ড), তবে কেউ সেই code বানালে সাথে সাথে মোছা হয়
- **`renamenx`**: পুরোনো গুনতি আলাদা নামে সরিয়ে তারপর save, তাই মাঝের click হারায় না। মাঝপথে মরলে `clicks:saving` থেকে যায়, পরের বার সেটিই আগে save হয়। (Save হয়ে মোছার আগে মরলে দুবার গোনা সম্ভব; click-এর জন্য মেনে নিলাম, টাকার জন্য নিতাম না। আর server কয়েক copy হলে save-এর কাজটি একজনই করুক, [scheduler](./jobs-queues) দিয়ে।)

### ধাপ ৩: API

```js [app.js]
import express from "express";
import { z } from "zod";

const RESERVED = ["links", "health", "admin"];
const NewLink = z.strictObject({
  url: z.url({ protocol: /^https?$/ }).max(2000),
  code: z.string().regex(/^[a-zA-Z0-9-]{3,30}$/, "3 to 30 letters, digits or -").refine((code) => !RESERVED.includes(code), "this name is taken").optional(),
});

export function makeApp({ links, base }) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "10kb" }));

  app.post("/links", async (req, res) => {
    const input = NewLink.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: z.prettifyError(input.error) });
    if (URL.parse(input.data.url).host === new URL(base).host) return res.status(400).json({ error: "this is already a short link" });
    const link = await links.create(input.data);
    if (!link) return res.status(409).json({ error: "this name is taken" });
    res.status(201).json({ short: `${base}/${link.code}` });
  });

  app.get("/:code", async (req, res) => {
    const url = await links.open(req.params.code);
    if (!url) return res.status(404).send("no such link");
    res.set("Cache-Control", "no-store").redirect(302, url);
  });
  return app;
}
```

```js [server.js]
import { makeApp } from "./app.js";
import { migrate, pool, redis } from "./db.js";
import { makeLinks } from "./links.js";

await migrate();
const links = makeLinks({ pool, redis });
const server = makeApp({ links, base: process.env.BASE_URL ?? "http://localhost:3000" }).listen(3000);

const timer = setInterval(() => links.saveClicks().catch((error) => console.error(error.message)), 500);
process.on("SIGTERM", () => {
  clearInterval(timer);
  server.close(async () => {
    await links.saveClicks();
    await Promise.all([pool.end(), redis.quit()]);
  });
});
```

### ধাপ ৪: চালিয়ে দেখি

```bash [Terminal ১]
node server.js
```

```bash
api() { curl -w ' [%{http_code}]\n' -H 'content-type: application/json' "$@"; }
api localhost:3000/links -d '{"url":"https://example.com/offers?month=eid","code":"eid"}'
api localhost:3000/links -d '{"url":"https://example.com/other","code":"eid"}'
api localhost:3000/links -d '{"url":"javascript:alert(1)"}' | head -1
api localhost:3000/links -d '{"url":"https://example.com/a"}' | sed 's#3000/[^"]*#3000/.......#'
for i in 1 2 3; do curl -o /dev/null -w '%{http_code} %{redirect_url}\n' localhost:3000/eid; done
api localhost:3000/nothing
sleep 1
node -e 'import("./db.js").then(async ({ pool, redis }) => { console.log((await pool.query("SELECT code, clicks FROM links WHERE code = $1", ["eid"])).rows); await pool.end(); redis.disconnect(); })'
```

```text [আউটপুট]
{"short":"http://localhost:3000/eid"} [201]
{"error":"this name is taken"} [409]
{"error":"✖ Invalid URL\n  → at url"} [400]
{"short":"http://localhost:3000/......."} [201]
302 https://example.com/offers?month=eid
302 https://example.com/offers?month=eid
302 https://example.com/offers?month=eid
no such link [404]
[ { code: 'eid', clicks: '3' } ]
```

### ধাপ ৫: Test

```js [links.test.js]
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { migrate, pool, redis } from "./db.js";
import { makeLinks } from "./links.js";

before(async () => {
  await migrate();
  await pool.query("TRUNCATE links");
  await redis.flushall();
});
after(() => Promise.all([pool.end(), redis.quit()]));

test("a used random code is tried again", async () => {
  const codes = ["aaaa", "aaaa", "bbbb"];
  const links = makeLinks({ pool, redis, newCode: () => codes.shift() });
  assert.equal((await links.create({ url: "https://example.com/1" })).code, "aaaa");
  assert.equal((await links.create({ url: "https://example.com/2" })).code, "bbbb");
});

test("ten people want the same name, one gets it", async () => {
  const links = makeLinks({ pool, redis });
  const all = await Promise.all(Array.from({ length: 10 }, () => links.create({ url: "https://example.com", code: "boishakh" })));
  assert.equal(all.filter(Boolean).length, 1);
});

test("a remembered 'nothing here' goes away when the link is made", async () => {
  const links = makeLinks({ pool, redis });
  assert.equal(await links.open("later"), null);
  await links.create({ url: "https://example.com/late", code: "later" });
  assert.equal(await links.open("later"), "https://example.com/late");
});

test("no click is lost", async () => {
  const links = makeLinks({ pool, redis });
  await Promise.all([...Array.from({ length: 50 }, () => links.open("later")), links.saveClicks()]);
  await links.saveClicks();
  const { rows } = await pool.query("SELECT clicks FROM links WHERE code = 'later'");
  assert.equal(rows[0].clicks, "51");
});
```

```bash
pkill -TERM -f 'node server.js'; sleep 0.5
node --test links.test.js | grep -E '^(✔|✖)'
```

```text [আউটপুট]
✔ a used random code is tried again (22.915611ms)
✔ ten people want the same name, one gets it (11.966071ms)
✔ a remembered 'nothing here' goes away when the link is made (4.656034ms)
✔ no click is lost (8.913873ms)
```

## বলুন তো, Redis পড়ে গেলে?

`links.open()`-এর প্রতিটি Redis ডাকে `.catch()` আছে। Redis বন্ধ হলে link কি খুলবে? কী হারাবে?

::: details উত্তর দেখুন
Link খুলবে, database থেকে, একটু ধীরে। Click গোনা বন্ধ থাকবে। **মূল কাজ বাঁচল, পাশের কাজ গেল**, ঠিক যেমন চাই ([Reliability](./reliability))। তবে ioredis default-এ ২০ বার চেষ্টা করে তবে error দেয়; দ্রুত হার মানতে `maxRetriesPerRequest: 1` দিন।
:::

## সাধারণ ভুল

**১. `Math.random()` দিয়ে code।** অনুমান করা যায়। `crypto.randomInt`।

**২. যেকোনো URL মেনে নেওয়া।** `javascript:` link-এ XSS। শুধু http ও https।

**৩. ছোট link দিয়ে phishing।** আসল সেবায় Google Safe Browsing-এ যাচাই, report করার পথ, আর তৈরিতে login ও rate limit লাগবেই।

## পাঁচ লাইনে সারাংশ

1. ৩০২ দিলে প্রতিটি click গোনা যায়।
2. ON CONFLICT দিয়ে নামের লড়াই মেটে।
3. পড়া cache থেকে, গোনা Redis-এ জমিয়ে।
4. নেই-ও মনে রাখুন, অল্প সময়।
5. Redis গেলেও link খোলে।

## হাতে-কলমে

নিজে যোগ করুন: (১) `expiresAt`, (২) `GET /links/:code/stats`, (৩) প্রতিদিনের আলাদা গুনতি, (৪) login, যাতে নিজের link মোছা যায়।

::: details সমাধান
ইঙ্গিত: (১) cache-এর `EX` যেন মেয়াদের চেয়ে বেশি না হয়, `Math.min(3600, secondsLeft)`। (২) Redis-এর না-save-হওয়া অংশও যোগ করুন। (৩) Hash-এর ঘর `code|2026-12-26`, table `clicks_daily(code, day, n)`, `ON CONFLICT (code, day) DO UPDATE SET n = clicks_daily.n + excluded.n`। (৪) মুছলে cache-ও মুছুন।
:::

## রিভিশন

- ৩০১ আর ৩০২: কোনটিতে কী হারান?
- `renamenx` না থাকলে কোন click হারাত?
- কোন ভুলটি মেনে নিয়েছি, কেন?
