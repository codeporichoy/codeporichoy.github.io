# ২৮. Database ও SQL: Restart-এর পরেও মনে রাখা

> **এই অধ্যায় শেষে পারবেন:** SQL দিয়ে টেবিল বানাতে, খুঁজতে, জোড়া লাগাতে, আর SQL injection ও ধীর query ঠেকাতে।
>
> **আগে জানা দরকার:** [Express](./express), [Pagination](./pagination)

## গল্প দিয়ে শুরু

রিনার দোকানে ভোলা হিসাব রাখত মাথায়। খুব দ্রুত! কিন্তু ভোলা ঘুমালে সব ভুলে যায়। আমাদের `Map` ঠিক সেই ভোলা: প্রতি restart-এ খালি। রিনা কিনলেন একটি **বাঁধানো খাতা**, সাথে একজন হিসাবরক্ষক, যে বলে দেয় "একই ফোন নম্বর দুবার লেখা যাবে না" আর "নেই এমন ক্রেতার নামে order হয় না"। সেটিই database।

## সহজ করে ভাবুন: খাতার নিয়ম

| খাতা | SQL |
| --- | --- |
| একটি খাতা | Table |
| একটি লাইন | Row |
| একটি ঘর | Column, যার ধরন ঠিক করা |
| লাইনের নম্বর | `PRIMARY KEY` |
| "দুবার নয়" | `UNIQUE` |
| "ওই খাতায় থাকতেই হবে" | `FOREIGN KEY` (`REFERENCES`) |
| পেছনের সূচি | `INDEX` |

## কোডে দেখি

### ১. কিছু install না করেই

Node-এর ভেতরেই SQLite আছে: একটি ফাইলই পুরো database। শেখার জন্য আর ছোট app-এর জন্য চমৎকার।

```js [db.js]
import { DatabaseSync } from "node:sqlite";

export const db = new DatabaseSync("shop.db");
db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS customers (
    id    INTEGER PRIMARY KEY,
    phone TEXT NOT NULL UNIQUE,
    name  TEXT NOT NULL
  ) STRICT;

  CREATE TABLE IF NOT EXISTS orders (
    id          INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers (id),
    item        TEXT NOT NULL,
    taka        INTEGER NOT NULL CHECK (taka > 0)
  ) STRICT;
`);
```

টাকা **পূর্ণসংখ্যায়** রাখুন (টাকা বা পয়সা)। দশমিকে `0.1 + 0.2`-এর গোলমাল টাকাতেও হয়।

### ২. লেখা ও পড়া

```js [fill.js]
import { db } from "./db.js";

const addCustomer = db.prepare("INSERT INTO customers (phone, name) VALUES (?, ?) RETURNING *");
const addOrder = db.prepare("INSERT INTO orders (customer_id, item, taka) VALUES (?, ?, ?)");

const rina = addCustomer.get("01711", "Rina");
const mitu = addCustomer.get("01811", "Mitu");
addCustomer.get("01911", "Karim");
addOrder.run(rina.id, "tea", 15);
addOrder.run(rina.id, "cake", 40);
addOrder.run(mitu.id, "tea", 15);

console.log(rina.id, rina.name);
console.log(db.prepare("SELECT count(*) AS n FROM orders").get().n);
```

```text [আউটপুট]
1 Rina
3
```

- `.run()`: শুধু কাজটি করো
- `.get()`: প্রথম row, না থাকলে `undefined`
- `.all()`: সব row-এর array

### ৩. প্রশ্ন করা

```js [ask.js]
import { db } from "./db.js";
const show = (sql, ...values) => console.table(db.prepare(sql).all(...values));

show("SELECT item, taka FROM orders WHERE taka < ? ORDER BY id", 20);

show(`
  SELECT c.name, count(o.id) AS orders, coalesce(sum(o.taka), 0) AS total
  FROM customers c
  LEFT JOIN orders o ON o.customer_id = c.id
  GROUP BY c.id
  ORDER BY total DESC
`);
```

```text [আউটপুট]
┌─────────┬───────┬──────┐
│ (index) │ item  │ taka │
├─────────┼───────┼──────┤
│ 0       │ 'tea' │ 15   │
│ 1       │ 'tea' │ 15   │
└─────────┴───────┴──────┘
┌─────────┬─────────┬────────┬───────┐
│ (index) │ name    │ orders │ total │
├─────────┼─────────┼────────┼───────┤
│ 0       │ 'Rina'  │ 2      │ 55    │
│ 1       │ 'Mitu'  │ 1      │ 15    │
│ 2       │ 'Karim' │ 0      │ 0     │
└─────────┴─────────┴────────┴───────┘
```

`JOIN` দিলে Karim বাদ পড়ত, কারণ তাঁর order নেই। `LEFT JOIN` বাম দিকের সবাইকে রাখে।

### ৪. খাতাই পাহারা দেয়

```js [guard.js]
import { db } from "./db.js";
const attempt = (sql) => {
  try {
    db.exec(sql);
  } catch (error) {
    console.log(error.message);
  }
};
attempt("INSERT INTO customers (phone, name) VALUES ('01711', 'Fake Rina')");
attempt("INSERT INTO orders (customer_id, item, taka) VALUES (99, 'tea', 15)");
attempt("INSERT INTO orders (customer_id, item, taka) VALUES (1, 'tea', -5)");
```

```text [আউটপুট]
UNIQUE constraint failed: customers.phone
FOREIGN KEY constraint failed
CHECK constraint failed: taka > 0
```

আগে "এই ফোন আছে?" খুঁজে তারপর লেখা যথেষ্ট নয়: দুই request একসাথে খুঁজে দুজনেই "নেই" পেতে পারে। শেষ কথা `UNIQUE`-এর। Error ধরে [৪০৯](./rest-api) দিন।

### ৫. SQL injection: নিজের চোখে

```js [injection.js]
import { db } from "./db.js";
const typed = "x' OR '1'='1";

const bad = db.prepare(`SELECT name FROM customers WHERE phone = '${typed}'`).all();
console.log("glued:", bad.length, "customers");

const good = db.prepare("SELECT name FROM customers WHERE phone = ?").all(typed);
console.log("placeholder:", good.length, "customers");
```

```text [আউটপুট]
glued: 3 customers
placeholder: 0 customers
```

`?` (বা PostgreSQL-এর `$1`) দিলে মানটি কখনো SQL-এর অংশ হয় না, শুধু মান হয়েই যায়। **Template string দিয়ে SQL-এ মান বসাবেন না, কখনো না।** Column-এর নামে `?` বসে না; সেখানে [অনুমতির তালিকা](./pagination)।

## Index: পেছনের সূচি

```js
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
db.exec(`
  CREATE TABLE orders (id INTEGER PRIMARY KEY, phone TEXT, taka INTEGER);
  WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300000)
  INSERT INTO orders (phone, taka) SELECT 'p' || (i % 50000), i % 90 FROM n;
`);
const find = "SELECT sum(taka) FROM orders WHERE phone = 'p777'";
const plan = () => db.prepare(`EXPLAIN QUERY PLAN ${find}`).get().detail;
const time = () => {
  const start = performance.now();
  for (let i = 0; i < 10; i++) db.prepare(find).get();
  return performance.now() - start;
};

console.log(plan());
const before = time();
db.exec("CREATE INDEX orders_phone ON orders (phone)");
console.log(plan());
console.log("at least 20 times faster:", before / time() > 20);
```

```text [আউটপুট]
SCAN orders
SEARCH orders USING INDEX orders_phone (phone=?)
at least 20 times faster: true
```

`SCAN` মানে পুরো খাতা পড়া, `SEARCH ... USING INDEX` মানে সূচি দেখে সোজা পাতায়। `WHERE`, `JOIN` আর `ORDER BY`-তে যা বারবার আসে, সেখানে index দিন। সবখানে নয়: প্রতি index-এ লেখা একটু ধীর হয়।

| | SQLite | PostgreSQL |
| --- | --- | --- |
| থাকে | একটি ফাইলে, app-এর ভেতরে | আলাদা server |
| একসাথে লেখে | একজন | অনেকে |
| ভালো | শেখা, desktop, এক server-এর ছোট site | প্রায় সব web app |

## বলুন তো, আউটপুট কী?

```js
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE t (note TEXT); INSERT INTO t VALUES ('a'), (NULL), ('b')");
console.log(db.prepare("SELECT count(*) AS n FROM t WHERE note <> 'a'").get().n);
console.log(db.prepare("SELECT count(*) AS n FROM t WHERE note = NULL").get().n);
console.log(db.prepare("SELECT count(*) AS n FROM t WHERE note IS NULL").get().n);
```

::: details উত্তর দেখুন
```text [আউটপুট]
1
0
1
```

`NULL` মানে "জানি না"। জানি-না কারও সমানও নয়, অসমানও নয়। তাই `<> 'a'`-ও `NULL` row বাদ দেয়। সবসময় `IS NULL`।
:::

## সাধারণ ভুল

**১. `` `WHERE id = ${id}` `` লেখা।** Injection। `?` বা `$1`।

**২. Loop-এর ভেতরে প্রতি order-এর জন্য ক্রেতা খোঁজা (**N+1**)।** ১০০ order মানে ১০১ query। একটি `JOIN`।

**৩. `UPDATE orders SET taka = 0` লিখে `WHERE` ভোলা।** সব row বদলে গেল। আগে একই `WHERE` দিয়ে `SELECT` চালান।

**৪. ফোন নম্বর `INTEGER`।** শুরুর শূন্য হারায়। যা যোগ-বিয়োগ হয় না তা `TEXT`।

## পাঁচ লাইনে সারাংশ

1. Map restart-এ ভোলে, database নয়।
2. নিয়ম table-এই বসান: NOT NULL, UNIQUE, REFERENCES, CHECK।
3. মান সবসময় placeholder দিয়ে।
4. যা দিয়ে খোঁজেন তাতে index।
5. NULL-এর জন্য IS NULL।

## নিজেকে যাচাই করুন

**১. `INNER JOIN` আর `LEFT JOIN`?**

::: details উত্তর
প্রথমটি শুধু মিলেছে এমন row, দ্বিতীয়টি বাম দিকের সব।
:::

**২. `DatabaseSync` কি event loop আটকায়?**

::: details উত্তর
হ্যাঁ, তবে নিজের ফাইল থেকে ছোট query মাইক্রোসেকেন্ডের। ভারী query হলে [worker](./workers-cluster)।
:::

**৩. Prepared statement-এর দুই লাভ?**

::: details উত্তর
নিরাপত্তা, আর একই query বারবার হলে গতি।
:::

## হাতে-কলমে

`db.js` ব্যবহার করে `customerByPhone(phone)` লিখুন, যা ক্রেতা ও তাঁর order-এর তালিকা একটি object-এ দেয়; না থাকলে `null`।

::: details সমাধান
```js [by-phone.js]
import { db } from "./db.js";

function customerByPhone(phone) {
  const rows = db
    .prepare(
      `SELECT c.id, c.name, o.item, o.taka
       FROM customers c LEFT JOIN orders o ON o.customer_id = c.id
       WHERE c.phone = ? ORDER BY o.id`,
    )
    .all(phone);
  if (rows.length === 0) return null;
  const orders = rows.filter((row) => row.item !== null).map(({ item, taka }) => ({ item, taka }));
  return { id: rows[0].id, name: rows[0].name, orders };
}

console.log(customerByPhone("01711"));
console.log(customerByPhone("01911"));
console.log(customerByPhone("0"));
```

```text [আউটপুট]
{
  id: 1,
  name: 'Rina',
  orders: [ { item: 'tea', taka: 15 }, { item: 'cake', taka: 40 } ]
}
{ id: 3, name: 'Karim', orders: [] }
null
```
:::

## রিভিশন

- চারটি constraint বলুন, কোনটি কী ঠেকায়
- SQL injection কীভাবে হয় আর কীভাবে বন্ধ হয়?
- `SCAN` থেকে `SEARCH`-এ যেতে কী করেন?
