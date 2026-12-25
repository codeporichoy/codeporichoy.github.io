# ৩৬. Authorization: কে কী পারবে

> **এই অধ্যায় শেষে পারবেন:** Role আর মালিকানা দুটিই যাচাই করতে, নিয়মগুলো এক জায়গায় রাখতে, আর সবচেয়ে সাধারণ API-দুর্বলতাটি (IDOR) ধরতে।
>
> **আগে জানা দরকার:** [Login ও Session](./auth), [REST API](./rest-api)

## গল্প দিয়ে শুরু

হোটেলের চাবি দিয়ে ৩০২ নম্বর ঘর খোলে, রিসেপশনের মানুষ জানে আপনি অতিথি। কিন্তু ৩০২-এর চাবি দিয়ে যদি ৩০৩-ও খোলে? বেশির ভাগ data ফাঁস ঠিক এভাবেই: login ঠিক ছিল, শুধু কেউ দেখেনি **ঘরটি তার কি না**। URL-এ `/orders/41` বদলে `/orders/42` লেখাই যথেষ্ট।

## সহজ করে ভাবুন: দুই প্রশ্ন, দুটিই লাগবে

| প্রশ্ন | উদাহরণ | ভুললে |
| --- | --- | --- |
| **Role**: এ ধরনের কাজ পারে? | শুধু মালিক দাম বদলায় | Customer দাম বদলে দেবে |
| **মালিকানা**: এই জিনিসটি তার? | নিজের order দেখে | অন্যের order দেখবে (**IDOR**) |

## কোডে দেখি

### ১. নিয়ম এক জায়গায়

```js [policy.js]
const rules = {
  "order:read": (user, order) => user.role !== "customer" || order.userId === user.id,
  "order:cancel": (user, order) => order.status === "new" && (user.role === "owner" || order.userId === user.id),
  "price:change": (user) => user.role === "owner",
};

export function can(user, action, thing) {
  const rule = rules[action];
  if (!rule) throw new Error(`no rule for ${action}`);
  return Boolean(user) && rule(user, thing);
}
```

অজানা কাজে `false` নয়, **error**: বানান ভুল হলে যেন সাথে সাথে ধরা পড়ে। Route-এ route-এ `if (user.role === ...)` ছড়ালে একদিন একটি বাদ পড়বেই।

### ২. API-তে

```bash
npm install express
```

```js [app.js]
import express from "express";
import { can } from "./policy.js";

const users = { rina: { id: 1, role: "customer" }, karim: { id: 2, role: "customer" }, mitu: { id: 9, role: "owner" } };
const orders = new Map([
  [41, { id: 41, userId: 1, item: "tea", status: "new" }],
  [42, { id: 42, userId: 2, item: "cake", status: "sent" }],
]);

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.user = users[req.headers["x-user"]]; // শুধু শেখার জন্য! আসলে session থেকে
  if (!req.user) return res.status(401).json({ error: "log in first" });
  next();
});

app.param("orderId", (req, res, next, id) => {
  req.order = orders.get(Number(id));
  if (!req.order || !can(req.user, "order:read", req.order)) return res.status(404).json({ error: "no such order" });
  next();
});

app.get("/orders", (req, res) => res.json([...orders.values()].filter((order) => can(req.user, "order:read", order))));
app.get("/orders/:orderId", (req, res) => res.json(req.order));
app.post("/orders/:orderId/cancel", (req, res) => {
  if (!can(req.user, "order:cancel", req.order)) return res.status(403).json({ error: "cannot cancel this order" });
  req.order.status = "cancelled";
  res.json(req.order);
});
app.listen(3000);
```

```bash [Terminal ১]
node app.js
```

```bash
as() { curl -w ' [%{http_code}]\n' -H "x-user: $1" "${@:2}"; }
as rina localhost:3000/orders/41
as rina localhost:3000/orders/42
curl -H 'x-user: rina' localhost:3000/orders | jq -c 'map(.id)'
as karim -X POST localhost:3000/orders/42/cancel
as mitu localhost:3000/orders/42
curl -w ' [%{http_code}]\n' localhost:3000/orders/41
```

```text [আউটপুট]
{"id":41,"userId":1,"item":"tea","status":"new"} [200]
{"error":"no such order"} [404]
[41]
{"error":"cannot cancel this order"} [403]
{"id":42,"userId":2,"item":"cake","status":"sent"} [200]
{"error":"log in first"} [401]
```

- **৪০১**: চিনি না, login করুন
- **৪০৩**: চিনি, কিন্তু পারবেন না
- **৪০৪**: অন্যের জিনিস। "আছে, কিন্তু আপনার নয়" বলাও তথ্য ফাঁস

### ৩. ছাঁকনি SQL-এর ভেতরেই

হাজার order এনে JavaScript-এ ছাঁকা ধীর, আর ভুলে ছাঁকা বাদ গেলে সব ফাঁস।

```js [scope.js]
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE orders (id INTEGER PRIMARY KEY, user_id INTEGER, item TEXT); INSERT INTO orders VALUES (41, 1, 'tea'), (42, 2, 'cake')");

const ordersFor = (user) => ({
  all: () => db.prepare("SELECT * FROM orders WHERE user_id = ?").all(user.id),
  one: (id) => db.prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?").get(id, user.id),
  rename: (id, item) => db.prepare("UPDATE orders SET item = ? WHERE id = ? AND user_id = ?").run(item, id, user.id).changes,
});

const mine = ordersFor({ id: 1 });
console.log(mine.one(41)?.item, mine.one(42)?.item);
console.log(mine.rename(42, "stolen"), "rows changed");
```

```text [আউটপুট]
tea undefined
0 rows changed
```

`ordersFor(user)` ছাড়া order ছোঁয়ার রাস্তাই নেই, তাই ভোলার সুযোগও নেই। অনেক প্রতিষ্ঠানের ডেটা এক database-এ থাকলে PostgreSQL-এর **Row-Level Security** একই পাহারা database-এর ভেতরে বসায়।

## RBAC, ABAC, আরও

| নাম | নিয়ম কীসের ওপর | কখন |
| --- | --- | --- |
| RBAC | Role | ছোট-মাঝারি app-এর প্রায় সব |
| ABAC | Role + জিনিসের গুণ (মালিক, অবস্থা, সময়) | ওপরের `can()` আসলে এটিই |
| ReBAC | সম্পর্ক ("folder-এর সদস্য") | Google Docs-এর মতো ভাগাভাগি; OpenFGA |

Library চাইলে CASL। কিন্তু আগে নিজের `can()`-এর একটি test table লিখুন, সেটিই সবচেয়ে কাজের।

## বলুন তো, রিনা কী করতে পারলেন?

```js
const me = { id: 1, name: "Rina", role: "customer" };
const body = JSON.parse('{"name":"Rina B.","role":"owner"}');
Object.assign(me, body);
console.log(me);
```

::: details উত্তর দেখুন
```text [আউটপুট]
{ id: 1, name: 'Rina B.', role: 'owner' }
```

নিজেকে মালিক বানিয়ে ফেললেন! একে **mass assignment** বলে। Body থেকে শুধু অনুমতির ঘরগুলো নিন: `z.strictObject({ name: z.string() })` ([Validation](./validation))।
:::

## সাধারণ ভুল

**১. Button লুকিয়ে ভাবা কাজ শেষ।** `curl` button দেখে না। পাহারা server-এ।

**২. `GET`-এ পাহারা আছে, `PATCH`-এ নেই।** ওপরের `app.param` বা `ordersFor`-এর মতো এক দরজা।

**৩. এলোমেলো UUID দিয়ে id, তাই নিশ্চিন্ত।** UUID link, log আর screenshot-এ ফাঁস হয়। পাহারা তবু লাগে।

## পাঁচ লাইনে সারাংশ

1. Role আর মালিকানা, দুটিই দেখুন।
2. নিয়ম এক ফাইলে, can() দিয়ে।
3. অন্যের জিনিস মানে ৪০৪।
4. ছাঁকনি query-র ভেতরে।
5. Body থেকে চেনা ঘরই নিন।

## নিজেকে যাচাই করুন

**১. ৪০১ আর ৪০৩?**

::: details উত্তর
৪০১: কে, জানি না। ৪০৩: জানি, তবু না।
:::

**২. Default কী হবে?**

::: details উত্তর
না। নিয়ম না থাকলে বন্ধ।
:::

**৩. Admin সব পারবে?**

::: details উত্তর
পারুক, কিন্তু প্রতিটি কাজ লেখা থাকুক: কে, কী, কখন (audit log)।
:::

## হাতে-কলমে

`can()`-এর জন্য একটি ছোট test table লিখুন, প্রতি লাইনে: কে, কাজ, কোন order, আশা।

::: details সমাধান
```js [policy.test.js]
import assert from "node:assert/strict";
import { test } from "node:test";
import { can } from "./policy.js";

const rina = { id: 1, role: "customer" };
const owner = { id: 9, role: "owner" };
const mine = { userId: 1, status: "new" };
const other = { userId: 2, status: "new" };

for (const [who, action, thing, expected] of [
  [rina, "order:read", mine, true],
  [rina, "order:read", other, false],
  [rina, "order:cancel", { ...mine, status: "sent" }, false],
  [owner, "order:cancel", other, true],
  [rina, "price:change", undefined, false],
  [undefined, "price:change", undefined, false],
]) {
  test(`${who?.role ?? "nobody"} ${action} -> ${expected}`, () => assert.equal(can(who, action, thing), expected));
}
test("unknown action", () => assert.throws(() => can(owner, "order:raed", mine), /no rule/));
```

```bash
node --test --test-reporter=tap policy.test.js | grep -E '^# (pass|fail)'
```

```text [আউটপুট]
# pass 7
# fail 0
```
:::

## রিভিশন

- IDOR কী? হোটেলের চাবি দিয়ে বলুন
- ৪০১, ৪০৩, ৪০৪ কোনটি কখন?
- Mass assignment কীভাবে হয়, সারাই কী?
