# ২২. REST: এমন ঠিকানা যা আন্দাজ করা যায়

> **এই অধ্যায় শেষে পারবেন:** এমন API সাজাতে যার একটি অংশ দেখলে বাকিটা আন্দাজ করা যায়, আর ভুলের উত্তরও কাজে লাগে।
>
> **আগে জানা দরকার:** [Express](./express)

## গল্প দিয়ে শুরু

সরকারি অফিসে গেলেন। এক কাউন্টারে লেখা "আবেদন", আরেকটিতে "দরখাস্ত গ্রহণ শাখা", তৃতীয়টিতে "ফরম-৭"। তিনটিই একই কাজ! পাশের ব্যাংকে সব কাউন্টারে একই ধাঁচ: জমা, তোলা, হিসাব। প্রথমবার গিয়েই বোঝা যায়। ভালো API হলো সেই ব্যাংক।

## সহজ করে ভাবুন: জিনিস আর কাজ

**ঠিকানা হলো জিনিসের নাম (বিশেষ্য), method হলো কাজ (ক্রিয়া)।**

| কাজ | ভালো | খারাপ |
| --- | --- | --- |
| তালিকা | `GET /orders` | `GET /getAllOrders` |
| একটি | `GET /orders/7` | `GET /order?id=7` |
| নতুন | `POST /orders` | `POST /createOrder` |
| কিছু বদল | `PATCH /orders/7` | `POST /updateOrder` |
| পুরো বদল | `PUT /orders/7` | |
| মোছা | `DELETE /orders/7` | `GET /delete/7` |
| ভেতরের জিনিস | `GET /orders/7/items` | |

## কোডে দেখি

### ১. Status: ছোট একটি তালিকাই যথেষ্ট

| | কখন |
| --- | --- |
| `200` | ঠিক আছে, এই নাও |
| `201` | নতুন তৈরি হলো (`Location` header-সহ) |
| `204` | হয়েছে, বলার কিছু নেই |
| `400` | লেখাতেই ভুল |
| `401` | আপনি কে? login করুন |
| `403` | চিনি, কিন্তু অনুমতি নেই |
| `404` | নেই |
| `409` | এখনকার অবস্থার সাথে মেলে না |
| `422` | লেখা ঠিক, মানে ভুল (অনেকে ৪০০-ই দেয়, একটি বেছে নিন) |
| `429` | আস্তে! |
| `500` / `503` | আমার ভুল / এখন পারছি না |

### ২. ভুলের একটিই চেহারা

```bash
npm install express
```

```js [problem.js]
export class Problem extends Error {
  constructor(status, title, extra = {}) {
    super(title);
    this.status = status;
    this.extra = extra;
  }
}
export function onError(error, req, res, next) {
  const known = error instanceof Problem;
  if (!known) console.error(error);
  const status = known ? error.status : 500;
  res
    .status(status)
    .type("application/problem+json")
    .send(JSON.stringify({ status, title: known ? error.message : "Something went wrong", ...error.extra }));
}
```

এই চেহারাটির একটি মান আছে (RFC 9457, Problem Details)। যা-ই বাছুন, **সব ভুলে একই** রাখুন, যাতে client একবারই লেখে।

### ৩. নিরাপদে আবার চেষ্টা: idempotency

| | কিছু বদলায়? | দশবার দিলে? |
| --- | --- | --- |
| `GET` | না | একই |
| `PUT`, `DELETE` | হ্যাঁ | একবারের সমান |
| `POST` | হ্যাঁ | **দশটি তৈরি!** |

Network মাঝপথে গেলে client জানে না order হলো কি না। আবার পাঠালে দুটি order, দুবার টাকা। সমাধান: client একটি চাবি পাঠায়, server চাবি মনে রাখে।

```js [orders.js]
import express from "express";
import { onError, Problem } from "./problem.js";

const app = express();
app.use(express.json());
const orders = [];
const answered = new Map();

app.post("/orders", (req, res) => {
  const key = req.get("idempotency-key");
  if (!key) throw new Problem(400, "Idempotency-Key header is needed");
  if (answered.has(key)) return res.status(201).json(answered.get(key));

  const order = { id: orders.length + 1, item: req.body.item, status: "new" };
  orders.push(order);
  answered.set(key, order);
  res.status(201).location(`/orders/${order.id}`).json(order);
});

app.post("/orders/:id/cancellation", (req, res) => {
  const order = orders.find((o) => o.id === Number(req.params.id));
  if (!order) throw new Problem(404, "No such order");
  if (order.status !== "new") {
    throw new Problem(409, "Order cannot be cancelled", { orderStatus: order.status });
  }
  order.status = "cancelled";
  res.json(order);
});
app.get("/orders", (req, res) => res.json({ data: orders }));
app.use(onError);
app.listen(3000);
```

```bash [Terminal ১]
node orders.js
```

```bash
api() { curl -w ' [%{http_code}]\n' -H 'content-type: application/json' "$@"; }
api localhost:3000/orders -H 'idempotency-key: abc' -d '{"item":"tea"}'
api localhost:3000/orders -H 'idempotency-key: abc' -d '{"item":"tea"}'
api localhost:3000/orders
api -X POST localhost:3000/orders/1/cancellation
api -X POST localhost:3000/orders/1/cancellation
```

```text [আউটপুট]
{"id":1,"item":"tea","status":"new"} [201]
{"id":1,"item":"tea","status":"new"} [201]
{"data":[{"id":1,"item":"tea","status":"new"}]} [200]
{"id":1,"item":"tea","status":"cancelled"} [200]
{"status":409,"title":"Order cannot be cancelled","orderStatus":"cancelled"} [409]
```

দুবার পাঠানো, একটিই order। (আসল কোডে চাবি database-এ, unique, আর ২৪ ঘণ্টা পর মোছা।)

### ৪. যে কাজ বিশেষ্য নয়

বাতিল, publish, টাকা ফেরত? দুটি পথ:

- **কাজটিকেই জিনিস বানান**: `POST /orders/7/cancellation`, `POST /payments/3/refunds`
- **অবস্থা বদল**: `PATCH /orders/7` আর `{ "status": "cancelled" }`

প্রথমটি ভালো, কারণ বাতিলের কারণ, সময়, কে করল, সব রাখা যায়।

### ৫. ছোট ছোট সিদ্ধান্ত, একবার নিয়ে সব জায়গায়

- বহুবচন: `/orders`, `/order` নয়
- একাধিক শব্দ: `/order-items`
- ঘরের নাম `camelCase` বা `snake_case`, মিশিয়ে নয়
- তারিখ: ISO ৮৬০১, UTC: `2026-12-25T10:00:00Z`
- টাকা: পয়সায় পূর্ণ সংখ্যা, সাথে `currency`
- তালিকা সবসময় মোড়ানো: `{ "data": [...] }`, পরে `nextCursor` বসবে
- তিন স্তরের বেশি নয়: `/shops/1/orders/7/items/3`-এর বদলে `/order-items/3`

### ৬. Version

কোনো ঘর **যোগ** করা নিরাপদ। **মোছা বা অর্থ বদলানো** পুরোনো mobile app ভেঙে দেয়। তখন `/v2/orders`, আর v1 কতদিন চলবে আগে জানিয়ে দেওয়া।

## বলুন তো, কোন status?

(ক) password ভুল (খ) সাধারণ user admin পাতায় (গ) ইতিমধ্যে নেওয়া email দিয়ে নিবন্ধন (ঘ) মুছে ফেলা জিনিস আবার মোছা

::: details উত্তর দেখুন
(ক) ৪০১ (খ) ৪০৩ (গ) ৪০৯ (ঘ) ৪০৪, বা ২০৪-ও ঠিক: "নেই" তো সেটিই চেয়েছিলেন। একটি বেছে সব জায়গায় একই রাখুন।
:::

## সাধারণ ভুল

**১. সব ভুলে `200 { success: false }`।** Monitoring, cache, client কেউ টের পায় না।

**২. `GET /orders/7/delete`।** Google-এর robot link ধরে হেঁটে সব মুছে দেবে! `GET` কখনো কিছু বদলায় না।

**৩. Database-এর row যেমন আছে তেমন পাঠানো।** `password_hash`-সহ। কোন ঘর যাবে নিজে বাছুন।

## পাঁচ লাইনে সারাংশ

1. ঠিকানা বিশেষ্য, method ক্রিয়া।
2. Status সত্যি বলে।
3. ভুলের একটিই চেহারা।
4. `POST`-এ idempotency key।
5. ঘর যোগ নিরাপদ, মোছা নয়।

## নিজেকে যাচাই করুন

**১. PUT না PATCH?**

::: details উত্তর
PUT পুরোটা বদলায়, না পাঠানো ঘর মুছে যায়। PATCH শুধু পাঠানোগুলো। বেশির ভাগ সময় PATCH।
:::

**২. REST না GraphQL?**

::: details উত্তর
শুরুতে REST। নানা রকম client একেক রকম ডেটা চাইলে [GraphQL](./graphql)।
:::

**৩. `401` নাম তো "Unauthorized"?**

::: details উত্তর
নামটি ভুল হয়ে গেছে। মানে "পরিচয় দিন"। অনুমতি নেই হলো ৪০৩।
:::

## হাতে-কলমে

লাইব্রেরির API-র ঠিকানা সাজান: বই দেখা, খোঁজা, ধার নেওয়া, ফেরত, আর একজনের ধারের তালিকা।

::: details সমাধান
| কাজ | ঠিকানা |
| --- | --- |
| খোঁজা | `GET /books?q=গীতাঞ্জলি` |
| একটি বই | `GET /books/7` |
| ধার নেওয়া | `POST /loans` `{ "bookId": 7 }` → ২০১, কেউ নিয়ে থাকলে ৪০৯ |
| ফেরত | `POST /loans/12/return` |
| আমার ধার | `GET /me/loans?status=open` |

"ধার" নিজেই একটি জিনিস (`loan`), এটিই মূল আবিষ্কার।
:::

## রিভিশন

- ৪০১ আর ৪০৩-এর পার্থক্য?
- Idempotent কাকে বলে, `POST` কেন নয়?
- `GET` দিয়ে কিছু মুছলে কী বিপদ?
