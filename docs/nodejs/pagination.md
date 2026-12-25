# ২৪. Pagination, Filter ও Sort

> **এই অধ্যায় শেষে পারবেন:** লাখ লাখ row থেকে একটু একটু করে, দ্রুত আর ঠিক ক্রমে দিতে।
>
> **আগে জানা দরকার:** [REST](./rest-api), [Validation](./validation)

## গল্প দিয়ে শুরু

মোটা উপন্যাস পড়ছেন। বন্ধু জিজ্ঞেস করল, "কোথায় আছো?" "২০০ পাতা পেরিয়ে" বললে তাকে গুনে গুনে ২০০ পাতা উল্টাতে হয়। আর **bookmark** দিলে? সোজা সেখানে। আবার কেউ মাঝখানে নতুন পাতা গুঁজলে "২০০" ভুল হয়ে যায়, bookmark হয় না।

## সহজ করে ভাবুন: পাতা গোনা, না bookmark

| | **Offset** (`?page=3`) | **Cursor** (`?after=xyz`) |
| --- | --- | --- |
| লাফ দিয়ে ৫০ নম্বর পাতা | পারে | পারে না |
| লাখ row-এর পরে | ধীর, সব গুনে যায় | একই গতি |
| মাঝে নতুন row এলে | একই জিনিস দুবার, বা বাদ | ঠিক থাকে |
| কোথায় | admin table | feed, app, API |

## কোডে দেখি

### ১. ডেটা

```js [seed.js]
import { DatabaseSync } from "node:sqlite";

export const db = new DatabaseSync("shop.db");
db.exec(`
  DROP TABLE IF EXISTS orders;
  CREATE TABLE orders (id INTEGER PRIMARY KEY, status TEXT, total INTEGER, created_at TEXT);
  CREATE INDEX orders_by_time ON orders (created_at DESC, id DESC);
`);
const insert = db.prepare("INSERT INTO orders (status, total, created_at) VALUES (?, ?, ?)");
db.exec("BEGIN");
for (let i = 0; i < 200_000; i++) {
  const time = new Date(Date.UTC(2026, 0, 1) + Math.floor(i / 3) * 60_000).toISOString();
  insert.run(i % 4 ? "paid" : "new", (i * 37) % 500, time);
}
db.exec("COMMIT");
console.log(db.prepare("SELECT count(*) AS n FROM orders").get().n, "orders");
```

```bash
node seed.js
```

```text [আউটপুট]
200000 orders
```

ইচ্ছা করে প্রতি তিনটি order-এর **একই সময়** রাখা, কেন তা একটু পরে।

### ২. Offset কেন ধীর হয়

```js
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("shop.db");

const time = (sql, ...values) => {
  const query = db.prepare(sql);
  const start = performance.now();
  for (let i = 0; i < 50; i++) query.all(...values);
  return performance.now() - start;
};
const first = time("SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 0");
const late = time("SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET 190000");
const cursor = time(
  "SELECT * FROM orders WHERE (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT 20",
  "2026-01-03T00:00:00.000Z", 9000,
);
console.log("far page, offset:", late > first * 20 ? "much slower" : "same");
console.log("far page, cursor:", cursor > first * 20 ? "much slower" : "same speed");
```

```text [আউটপুট]
far page, offset: much slower
far page, cursor: same speed
```

`OFFSET 190000` মানে "১ লাখ ৯০ হাজার গোনো, ফেলে দাও, তারপর ২০টি দাও"।

### ৩. Cursor দিয়ে API

```bash
npm install express zod
```

```js [app.js]
import { DatabaseSync } from "node:sqlite";
import express from "express";
import { z } from "zod";

const db = new DatabaseSync("shop.db");
const encode = (row) => Buffer.from(JSON.stringify([row.created_at, row.id])).toString("base64url");
const Cursor = z
  .string()
  .transform((text) => JSON.parse(Buffer.from(text, "base64url").toString()))
  .pipe(z.tuple([z.string(), z.number()]));

const Query = z.object({
  status: z.enum(["new", "paid"]).optional(),
  minTotal: z.coerce.number().int().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  after: Cursor.optional(),
});

const app = express();
app.get("/orders", (req, res) => {
  const { status, minTotal, limit, after } = Query.parse(req.query);
  const where = [];
  const values = [];
  const add = (sql, ...v) => {
    where.push(sql);
    values.push(...v);
  };
  if (status) add("status = ?", status);
  if (minTotal !== undefined) add("total >= ?", minTotal);
  if (after) add("(created_at, id) < (?, ?)", ...after);

  const rows = db
    .prepare(
      `SELECT * FROM orders ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY created_at DESC, id DESC LIMIT ?`,
    )
    .all(...values, limit + 1);

  const data = rows.slice(0, limit);
  res.json({ data, nextCursor: rows.length > limit ? encode(data.at(-1)) : null });
});
app.listen(3000);
```

```bash [Terminal ১]
node app.js
```

```bash
page() { curl "localhost:3000/orders?limit=2&$1" | tee last.json | jq -c '.data[] | [.id, .created_at]'; }
page
page "after=$(jq -r .nextCursor last.json)"
page "status=new&minTotal=490"
```

```text [আউটপুট]
[200000,"2026-02-16T07:06:00.000Z"]
[199999,"2026-02-16T07:06:00.000Z"]
[199998,"2026-02-16T07:05:00.000Z"]
[199997,"2026-02-16T07:05:00.000Z"]
[199717,"2026-02-16T05:32:00.000Z"]
[199609,"2026-02-16T04:56:00.000Z"]
```

তিনটি কৌশল:

- **`(created_at, id)` জোড়া।** শুধু সময় দিলে একই সময়ের order বাদ পড়ত। `id` সমান ভাঙে।
- **`limit + 1`** এনে বুঝি আরও আছে কি না। আলাদা `count(*)` লাগে না।
- **Base64 মোড়ক।** Client এর ভেতরে তাকাবে না, তাই পরে বদলানো যায়।

### ৪. Sort: user-কে column-এর নাম লিখতে দেবেন না

```js
const SORTS = {
  newest: "created_at DESC, id DESC",
  biggest: "total DESC, id DESC",
};
const orderBy = (name = "newest") => {
  if (!Object.hasOwn(SORTS, name)) throw new Error(`sort is one of ${Object.keys(SORTS)}`);
  return SORTS[name];
};
console.log(orderBy("biggest"));
try {
  orderBy("id; DROP TABLE orders");
} catch (error) {
  console.log(error.message);
}
```

```text [আউটপুট]
total DESC, id DESC
sort is one of newest,biggest
```

মান `?` দিয়ে যায়, কিন্তু column-এর নাম যায় না। তাই নিজের তালিকা।

## বলুন তো, কী সমস্যা?

Feed-এ `?page=1` দেখলেন (১০টি post)। এর মধ্যে ৩টি নতুন post এলো। `?page=2` চাইলে?

::: details উত্তর দেখুন
আগের পাতার শেষ ৩টি আবার আসবে, কারণ সব তিন ঘর নেমে গেছে। আর কেউ post মুছলে উল্টো: কয়েকটি **কখনো দেখাই হবে না**। Cursor-এ দুটির একটিও হয় না।
:::

## সাধারণ ভুল

**১. `limit`-এর সীমা নেই।** `?limit=10000000` এক request-এই server শেষ।

**২. মোট সংখ্যা প্রতিবার গোনা।** বড় table-এ `count(*)` ধীর। সত্যিই দরকার? "১০০০+" লিখলেও চলে।

**৩. Sort-এ শেষে `id` নেই।** সমান মানের row-র ক্রম প্রতিবার বদলাতে পারে।

## পাঁচ লাইনে সারাংশ

1. Cursor হলো bookmark, offset হলো পাতা গোনা।
2. Sort-এর শেষে সবসময় `id`।
3. `limit + 1` এনে "আরও আছে?"
4. Limit-এর সীমা রাখুন।
5. Sort-এর নাম নিজের তালিকা থেকে।

## নিজেকে যাচাই করুন

**১. পেছনের পাতায় যেতে?**

::: details উত্তর
`before` cursor: উল্টো ক্রমে এনে ঘুরিয়ে দিন। না হয় client আগের cursor-গুলো মনে রাখুক।
:::

**২. লেখা দিয়ে খোঁজা?**

::: details উত্তর
`LIKE '%tea%'` index পায় না। PostgreSQL-এর full-text search, বড় হলে আলাদা search engine।
:::

**৩. কোন index?**

::: details উত্তর
`WHERE`-এর সমান ঘর আগে, তারপর sort-এর ঘর: `(status, created_at DESC, id DESC)`।
:::

## হাতে-কলমে

সব পাতা একে একে আনার client লিখুন, `for await` দিয়ে, যাতে ব্যবহারকারী cursor-এর কথা না জানে।

::: details সমাধান
```js
async function* allOrders(query) {
  let after;
  do {
    const url = new URL("http://localhost:3000/orders");
    url.search = new URLSearchParams({ ...query, limit: 100, ...(after && { after }) });
    const { data, nextCursor } = await (await fetch(url)).json();
    yield* data;
    after = nextCursor;
  } while (after);
}
let count = 0;
for await (const order of allOrders({ status: "new", minTotal: "495" })) count++;
console.log(count, "big new orders");
```

```text [আউটপুট]
400 big new orders
```
:::

## রিভিশন

- Offset কেন ধীর হয়?
- Cursor-এ `id` কেন লাগে?
- `limit + 1`-এর কৌশল কী?
