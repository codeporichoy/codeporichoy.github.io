# ৫১. Microservice: ভাগ করব, নাকি করব না?

> **এই অধ্যায় শেষে পারবেন:** Modular monolith আর microservice-এর দাম বুঝতে, দুটি service নিরাপদে জুড়তে, আর ভাগ করার সঠিক সময় চিনতে।
>
> **আগে জানা দরকার:** [কাঠামো](./code-structure), [Message queue](./message-queues)

## গল্প দিয়ে শুরু

রিনার এক রান্নাঘরে চা, কেক আর বিরিয়ানি। কেউ বলল "বড় কোম্পানিরা আলাদা রান্নাঘর রাখে", রিনা তিন পাড়ায় তিনটি বানালেন। এবার এক order-এ তিন জায়গায় ফোন, একটি বন্ধ থাকলে order আটকে, আর চিনি কোথায় কত, কেউ জানে না! দোষ আলাদা রান্নাঘরের নয়, **সময়ের আগে** আলাদা করার।

## সহজ করে ভাবুন: মাঝের পথটি প্রায়ই সেরা

| | Monolith (এলোমেলো) | **Modular monolith** | Microservice |
| --- | --- | --- | --- |
| Deploy | একসাথে | একসাথে | আলাদা |
| ভেতরের দেয়াল | নেই | আছে, code-এ | আছে, network-এ |
| এক transaction | হয় | হয় | **হয় না** |
| ভুলের ধরন | Function | Function | Timeout, দুবার, আধা-হওয়া |
| মানায় | ১-৩ জন | বেশির ভাগ দল | অনেক দল, আলাদা গতিতে |

## কোডে দেখি

### ১. Modular monolith: দেয়াল, কিন্তু এক বাড়ি

```js [stock.js]
const shelf = new Map([["tea", 2]]);
export const stock = {
  take(item, count = 1) {
    const left = (shelf.get(item) ?? 0) - count;
    if (left < 0) return { ok: false, why: `not enough ${item}` };
    shelf.set(item, left);
    return { ok: true, left };
  },
  giveBack: (item, count = 1) => void shelf.set(item, shelf.get(item) + count),
};
```

```js [orders.js]
import { stock } from "./stock.js";
export const makeOrders = ({ stock }) => ({
  async place(item) {
    const taken = await stock.take(item);
    return taken.ok ? { status: "accepted", item } : { status: "refused", why: taken.why };
  },
});
if (import.meta.main) {
  const orders = makeOrders({ stock });
  for (let i = 0; i < 3; i++) console.log(await orders.place("tea"));
}
```

```text [আউটপুট]
{ status: 'accepted', item: 'tea' }
{ status: 'accepted', item: 'tea' }
{ status: 'refused', why: 'not enough tea' }
```

`orders` জানে শুধু `stock.take()`। `shelf`-এ হাত দিতে পারে না: export-ই নেই। প্রতি module-এর নিজের table, অন্য কেউ সোজা `JOIN` করে না।

### ২. দরকার হলে: একই দেয়াল, এবার network

```bash
npm install express
```

```js [stock-service.js]
import express from "express";
import { stock } from "./stock.js";

const app = express();
app.use(express.json());
const answers = new Map();
app.post("/take", (req, res) => {
  const key = req.headers["idempotency-key"];
  if (!answers.has(key)) answers.set(key, stock.take(req.body.item));
  setTimeout(() => res.json(answers.get(key)), req.body.item === "slow" ? 5000 : 0);
});
app.listen(3001);
```

```js [stock-client.js]
export const stockOverHttp = (url) => ({
  async take(item) {
    const key = crypto.randomUUID();
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await fetch(`${url}/take`, {
          method: "POST",
          headers: { "content-type": "application/json", "idempotency-key": key },
          body: JSON.stringify({ item }),
          signal: AbortSignal.timeout(500),
        });
        if (res.status >= 500) throw new Error(`stock answered ${res.status}`);
        return await res.json();
      } catch (error) {
        if (attempt === 2) return { ok: false, why: "stock is not answering, try again later" };
      }
    }
  },
});
```

```bash [Terminal ১]
node stock-service.js
```

```js [split.js]
import { makeOrders } from "./orders.js";
import { stockOverHttp } from "./stock-client.js";

const orders = makeOrders({ stock: stockOverHttp("http://localhost:3001") });
console.log(await orders.place("tea"));
console.log(await orders.place("slow"));
console.log(await makeOrders({ stock: stockOverHttp("http://localhost:3999") }).place("tea"));
```

```text [আউটপুট]
{ status: 'accepted', item: 'tea' }
{ status: 'refused', why: 'stock is not answering, try again later' }
{ status: 'refused', why: 'stock is not answering, try again later' }
```

`orders.js` **এক লাইনও বদলায়নি**, কারণ দেয়াল আগেই ছিল। কিন্তু `stock-client.js` দেখুন: এক লাইনের function ডাক হয়ে গেছে timeout, retry, idempotency আর ব্যর্থতার উত্তর। এটিই network-এর দাম, প্রতি ডাকে।

### ৩. এক transaction নেই: Saga

Order-এ তিন ধাপ: stock, payment, delivery। তৃতীয়টি ব্যর্থ হলে আগের দুটি **উল্টো কাজ** দিয়ে ফেরাতে হয়।

```js [saga.js]
async function saga(steps) {
  const undo = [];
  for (const { name, run, back } of steps) {
    try {
      await run();
      undo.unshift({ name, back });
      console.log("done", name);
    } catch (error) {
      console.log("failed", name, "-", error.message);
      for (const step of undo) {
        await step.back();
        console.log("undone", step.name);
      }
      return "cancelled";
    }
  }
  return "completed";
}
const ok = async () => {};
console.log(
  await saga([
    { name: "take stock", run: ok, back: ok },
    { name: "charge card", run: ok, back: ok },
    { name: "book rider", run: async () => { throw new Error("no rider"); }, back: ok },
  ]),
);
```

```text [আউটপুট]
done take stock
done charge card
failed book rider - no rider
undone charge card
undone take stock
cancelled
```

আসল saga-র অবস্থা database-এ থাকে, কারণ মাঝপথে process মরতে পারে। Temporal বা Restate এই কাজটিই করে।

## ভাগ করার সময় হয়েছে?

**হ্যাঁ, যদি:**

- দুটি দল একে অন্যের deploy-এর জন্য দাঁড়িয়ে থাকে
- এক অংশের চাপ ৫০ গুণ (ছবি বানানো), বাকিটা শান্ত
- এক অংশ অন্য ভাষায় ভালো (Python-এ ML)
- এক অংশ পড়লেও বাকিটা চলতেই হবে

**না, যদি:** "code এলোমেলো"। এলোমেলো monolith ভাগ করলে হয় এলোমেলো **network**। আগে module।

ভাগ করার পরে যা লাগবেই: প্রতিটির নিজের database, [request id ও trace](./logging-monitoring), [timeout ও circuit breaker](./reliability), আলাদা [CI/CD](./cicd), আর সামনে একটি gateway। একবারে নয়: চলতি app-এর পাশে একটি অংশ সরান, রাস্তা ঘোরান, তারপর পরেরটি (**strangler fig**)।

## বলুন তো, কত শতাংশ সময় চালু?

প্রতিটি service ৯৯.৯% সময় চালু। এক request-এ পরপর ১০টি লাগে।
```js
console.log((0.999 ** 10 * 100).toFixed(1) + "%");
console.log(Math.round((1 - 0.999 ** 10) * 30 * 24 * 60), "minutes down in a month");
```

::: details উত্তর দেখুন
```text [আউটপুট]
99.0%
430 minutes down in a month
```

প্রতিটি "তিন নয়", তবু সব মিলে ৯৯%। মাসে ৪৩ মিনিটের জায়গায় সাত ঘণ্টার বেশি। তাই লম্বা সারি নয়: [event](./message-queues) দিয়ে পরে জানান, বা copy রাখুন।
:::

## সাধারণ ভুল

**১. দুই service, এক database।** একটির table বদলালে অন্যটি ভাঙে। এটি "distributed monolith": দুই দিকের দাম, কোনো লাভ নেই।

**২. প্রতি table-এর জন্য এক service।** এক কাজে দশটি ডাক। ব্যবসার অংশ ধরে ভাগ: order, payment।

**৩. ভেতরের network নিরাপদ ভেবে login ছাড়া।** একজন ঢুকলে সব খোলা। service-এর মধ্যেও পরিচয় (mTLS বা token)।

## পাঁচ লাইনে সারাংশ

1. আগে module, পরে (হয়তো) service।
2. প্রতি service-এর নিজের database।
3. প্রতি ডাকে timeout, retry, idempotency।
4. Transaction নেই, saga আছে।
5. ভাগের কারণ দল ও চাপ, ফ্যাশন নয়।

## নিজেকে যাচাই করুন

**১. কত বড় হবে একটি service?**

::: details উত্তর
এক দল যতটা পুরো বোঝে ও নিজে deploy করতে পারে।
:::

**২. Service-রা একে অন্যকে পাবে কীভাবে?**

::: details উত্তর
Docker Compose বা Kubernetes-এ নাম দিয়ে: `http://stock:3001`।
:::

**৩. Serverless কি microservice?**

::: details উত্তর
আলাদা প্রশ্ন। Function ছোট হয়, কিন্তু ভাগের নিয়ম একই।
:::

## হাতে-কলমে

ওপরের `saga`-তে `back()` নিজেই ব্যর্থ হলে কী করবেন? তিনবার চেষ্টা, তারপরও না হলে "মানুষ লাগবে" তালিকায় রাখুন।

::: details সমাধান
```js [undo.js]
const needsHuman = [];
async function undoSafely({ name, back }) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await back(attempt);
      return console.log(`undone ${name}, try ${attempt}`);
    } catch {}
  }
  needsHuman.push(name);
}
await undoSafely({ name: "give back stock", back: async (n) => { if (n < 2) throw new Error("busy"); } });
await undoSafely({ name: "refund card", back: async () => { throw new Error("bank is closed"); } });
console.log("needs a human:", needsHuman);
```

```text [আউটপুট]
undone give back stock, try 2
needs a human: [ 'refund card' ]
```

টাকার কাজে শেষ ভরসা মানুষ, আর তার জন্য তালিকাটি থাকতেই হবে।
:::

## রিভিশন

- Modular monolith-এ দেয়াল কীসের?
- Function ডাক network-এ গেলে কী কী যোগ হয়?
- "Distributed monolith" চেনার লক্ষণ?
