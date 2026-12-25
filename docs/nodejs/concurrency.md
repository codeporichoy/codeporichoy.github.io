# ১৭. একসাথে কতজন: সীমা, বাতিল, তালা

> **এই অধ্যায় শেষে পারবেন:** হাজার কাজ সীমা রেখে চালাতে, অপ্রয়োজনীয় কাজ বাতিল করতে, আর এক thread-এও race condition এড়াতে।
>
> **আগে জানা দরকার:** [Event Loop](./event-loop)

## গল্প দিয়ে শুরু

বিয়েবাড়ি, ১০০০ অতিথি, বাবুর্চি একসাথে ১০০০ প্লেট সাজাতে গেলেন: রান্নাঘরে নড়ার জায়গা নেই, সব ঠান্ডা। পরের বিয়েতে নিয়ম হলো, **একসাথে ২০টি**। একটি বেরোলে আরেকটি ঢোকে। মোট সময় কমে গেল।

## সহজ করে ভাবুন: Promise.all-এর বিপদ

`Promise.all(thousandUrls.map(fetch))` মানে এক মুহূর্তে হাজারটি ডাক। অন্য server আপনাকে আক্রমণকারী ভাবে, ফাইল হলে "too many open files", database হলে connection শেষ।

## কোডে দেখি

### ১. সীমা রেখে চালানো

```js [limit.js]
export async function mapLimit(list, limit, work) {
  const results = new Array(list.length);
  const queue = list.entries();
  async function worker() {
    for (const [index, item] of queue) results[index] = await work(item, index);
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  return results;
}
```

```js
import { setTimeout as sleep } from "node:timers/promises";
import { mapLimit } from "./limit.js";

let now = 0;
let most = 0;
const plates = Array.from({ length: 30 }, (_, i) => i);
const done = await mapLimit(plates, 5, async (n) => {
  most = Math.max(most, ++now);
  await sleep(Math.random() * 20);
  now--;
  return n * 2;
});
console.log({ most, count: done.length, inOrder: done[29] });
```

```text [আউটপুট]
{ most: 5, count: 30, inOrder: 58 }
```

কৌশলটি সুন্দর: পাঁচজন কর্মী **একই** সারি (`queue`) থেকে টেনে নিচ্ছে। যে আগে শেষ করে সে পরেরটি নেয়। তৈরি চাইলে `p-limit`।

### ২. বাতিল করা: `AbortSignal`

```js
import { setTimeout as sleep } from "node:timers/promises";

async function bake(name, signal) {
  for (let minute = 1; minute <= 5; minute++) {
    await sleep(20, undefined, { signal });
    console.log(name, "minute", minute);
  }
}
const order = new AbortController();
setTimeout(() => order.abort(new Error("customer left")), 50);
try {
  await bake("cake", order.signal);
} catch (error) {
  console.log(error.name, "|", order.signal.reason.message);
}
```

```text [আউটপুট]
cake minute 1
cake minute 2
AbortError | customer left
```

একই `signal` `fetch`, ফাইল পড়া, timer, নিজের loop, সবাইকে দেওয়া যায়। একটি সুইচে সব বন্ধ।

```js
import { setTimeout as sleep } from "node:timers/promises";

const customer = new AbortController();
const signal = AbortSignal.any([customer.signal, AbortSignal.timeout(30)]);
await sleep(1000, "cake", { signal }).catch(() => console.log("stopped by", signal.reason.name));
```

```text [আউটপুট]
stopped by TimeoutError
```

"সময় শেষ, **বা** খদ্দের চলে গেছে": `any`।

### ৩. এক thread-এও race condition!

```js
import { setTimeout as sleep } from "node:timers/promises";

let balance = 100;
async function pay(amount) {
  const before = balance;
  await sleep(10);
  if (before < amount) return "not enough";
  balance = before - amount;
  return "paid";
}
console.log(await Promise.all([pay(80), pay(80)]), balance);
```

```text [আউটপুট]
[ 'paid', 'paid' ] 20
```

১০০ টাকায় দুবার ৮০ টাকা খরচ হলো! দুজনেই `await`-এর **আগে** ১০০ দেখেছে। নিয়ম: **`await`-এর আগে পড়া জিনিস, পরে বাসি**।

সারাই এক process-এ: লাইনে দাঁড় করানো।

```js
import { setTimeout as sleep } from "node:timers/promises";

class Lock {
  #last = Promise.resolve();
  run(work) {
    const result = this.#last.then(work);
    this.#last = result.catch(() => {});
    return result;
  }
}
let balance = 100;
const lock = new Lock();
const pay = (amount) =>
  lock.run(async () => {
    const before = balance;
    await sleep(10);
    if (before < amount) return "not enough";
    balance = before - amount;
    return "paid";
  });
console.log(await Promise.all([pay(80), pay(80)]), balance);
```

```text [আউটপুট]
[ 'paid', 'not enough' ] 20
```

একাধিক server হলে এই তালা কাজ করবে না, তখন database-এর [transaction](./transactions)।

### ৪. একই কাজ দুবার নয়

```js
import { setTimeout as sleep } from "node:timers/promises";

const running = new Map();
function once(key, work) {
  if (!running.has(key)) {
    running.set(key, work().finally(() => running.delete(key)));
  }
  return running.get(key);
}
let loads = 0;
const loadMenu = async () => {
  loads++;
  await sleep(20);
  return ["tea", "cake"];
};
await Promise.all(Array.from({ length: 50 }, () => once("menu", loadMenu)));
console.log("50 customers,", loads, "load");
```

```text [আউটপুট]
50 customers, 1 load
```

Promise-টিই জমা রাখা হয়েছে, ফল নয়। তাই অপেক্ষমাণ সবাই একই টোকেন পায়।

### ৫. আসতেই থাকে এমন জিনিস: `for await`

```js
import { setTimeout as sleep } from "node:timers/promises";

async function* pages() {
  for (let page = 1; page <= 3; page++) {
    await sleep(5);
    yield { page, items: [`item-${page}a`, `item-${page}b`] };
  }
}
for await (const { page, items } of pages()) {
  console.log(page, items);
  if (page === 2) break;
}
```

```text [আউটপুট]
1 [ 'item-1a', 'item-1b' ]
2 [ 'item-2a', 'item-2b' ]
```

`break` দিলে তৃতীয় পাতা আর **আনাই হয় না**।

## বলুন তো, কত?

```js
let count = 0;
const add = async () => {
  count = count + (await 1);
};
await Promise.all([add(), add(), add()]);
console.log(count);
```

::: details উত্তর দেখুন
```text [আউটপুট]
1
```

`1`! `count + (await 1)`-এ বাঁ দিকের `count` আগে পড়া হয় (০), তারপর অপেক্ষা। তিনজনই ০ দেখে ১ লেখে। ঠিক: `const n = await 1; count += n;`।
:::

## সাধারণ ভুল

**১. `Promise.all`-এ একটি ব্যর্থ হলে বাকিরা থামে ভাবা।** চলতেই থাকে! `signal` দিয়ে থামান।

**২. সীমা ১০০০।** ৫ থেকে ২০ দিয়ে শুরু, মেপে বাড়ান।

**৩. Lock ধরে `fetch`।** সবাই দাঁড়িয়ে থাকবে। তালার ভেতরে যত কম তত ভালো।

## পাঁচ লাইনে সারাংশ

1. হাজার কাজ মানে সীমা চাই।
2. কর্মীরা এক সারি থেকে টানে।
3. `AbortSignal` এক সুইচে সব থামায়।
4. `await`-এর আগে পড়া জিনিস বাসি।
5. একই কাজ চললে Promise ভাগ করুন।

## নিজেকে যাচাই করুন

**১. Node-এ তাহলে thread-এর race নেই?**

::: details উত্তর
একটি লাইন মাঝপথে কেউ কাটে না। কিন্তু `await`-এর ফাঁকে যেকোনো কিছু হতে পারে।
:::

**২. `Array.fromAsync`-এ সীমা?**

::: details উত্তর
এটি একটি একটি করে করে, অর্থাৎ সীমা ১।
:::

**৩. কাজ কখনো শেষ না হলে?**

::: details উত্তর
প্রতিটিতে timeout দিন।
:::

## হাতে-কলমে

`mapLimit`-এ একটি কাজ ব্যর্থ হলে বাকি নতুন কাজ যেন আর শুরু না হয়, পরীক্ষা করে দেখান।

::: details সমাধান
```js
import { mapLimit } from "./limit.js";

let started = 0;
let failed = false;
const work = async (n) => {
  if (failed) throw new Error("stopped");
  started++;
  await null;
  if (n === 3) {
    failed = true;
    throw new Error("plate 3 broke");
  }
};
await mapLimit([1, 2, 3, 4, 5, 6, 7, 8], 2, work).catch((e) => console.log(e.message));
await new Promise((r) => setTimeout(r, 10));
console.log("started", started, "of 8");
```

```text [আউটপুট]
plate 3 broke
started 4 of 8
```
:::

## রিভিশন

- সীমা ছাড়া `Promise.all` কেন বিপদ?
- এক thread-এ race কীভাবে হয়?
- `AbortSignal.any` কী করে?
