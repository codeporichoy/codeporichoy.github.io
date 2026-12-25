# ১৫. Callback থেকে async/await

> **এই অধ্যায় শেষে পারবেন:** পুরোনো callback, Promise আর `async/await`, তিন যুগের কোডই পড়তে ও একটিকে আরেকটিতে বদলাতে।
>
> **আগে জানা দরকার:** [Node ভেতরে কীভাবে চলে](./core-concepts)

## গল্প দিয়ে শুরু

তিন প্রজন্মের খাবার order। দাদু ফোনে বলতেন, "হয়ে গেলে **এই নম্বরে ফোন দিও**" (callback)। বাবা পেতেন একটি **টোকেন**: "এটি দেখিয়ে নেবেন" (Promise)। আপনি শুধু বলেন, "**বসলাম, এলে খাব**" (await)। রান্নাঘর একই, শুধু অপেক্ষার ধরন বদলেছে।

## সহজ করে ভাবুন: টোকেনের তিন অবস্থা

```mermaid
stateDiagram-v2
  [*] --> pending: order দিলাম
  pending --> fulfilled: খাবার এলো
  pending --> rejected: চুলা নষ্ট
```

একবার পূর্ণ বা বাতিল হলে টোকেন আর বদলায় না।

## কোডে দেখি

### ১. Callback: দাদুর যুগ

```js
import { readFile, writeFile } from "node:fs";

writeFile("menu.txt", "tea", (error) => {
  if (error) return console.error(error);
  readFile("menu.txt", "utf8", (error, text) => {
    if (error) return console.error(error);
    console.log("read:", text);
  });
});
console.log("this line comes first");
```

```text [আউটপুট]
this line comes first
read: tea
```

নিয়ম: প্রথম parameter সবসময় `error`। সমস্যা: প্রতিটি ধাপ আরও ডানে সরে যায়, আর প্রতি ধাপে ভুল দেখতে হয়।

### ২. Promise: টোকেন

```js
import { readFile, writeFile } from "node:fs/promises";

writeFile("menu.txt", "tea")
  .then(() => readFile("menu.txt", "utf8"))
  .then((text) => console.log("read:", text))
  .catch((error) => console.error("any step failed:", error.message))
  .finally(() => console.log("done"));
```

```text [আউটপুট]
read: tea
done
```

একটিই `catch`, সব ধাপের জন্য।

### ৩. `async/await`: বসলাম

```js
import { readFile, writeFile } from "node:fs/promises";

async function saveAndRead(text) {
  await writeFile("menu.txt", text);
  return readFile("menu.txt", "utf8");
}
try {
  console.log("read:", await saveAndRead("cake"));
  await readFile("nothing.txt");
} catch (error) {
  console.log("caught:", error.code);
}
```

```text [আউটপুট]
read: cake
caught: ENOENT
```

পড়তে সাধারণ কোডের মতো, আর `try/catch` আগের মতোই চলে। মনে রাখুন: `async` function **সবসময়** Promise দেয়।

### ৪. একের পর এক, না একসাথে?

```js
import { setTimeout as sleep } from "node:timers/promises";
const cook = async (name, ms) => {
  await sleep(ms);
  return name;
};
const time = async (label, work) => {
  const start = performance.now();
  await work();
  console.log(label, Math.round((performance.now() - start) / 100) / 10, "s");
};

await time("one by one:", async () => {
  await cook("tea", 300);
  await cook("cake", 300);
});
await time("together:  ", () => Promise.all([cook("tea", 300), cook("cake", 300)]));
```

```text [আউটপুট]
one by one: 0.6 s
together:   0.3 s
```

**প্রশ্ন করুন: দ্বিতীয়টির কি প্রথমটির উত্তর লাগে?** লাগলে একের পর এক, না লাগলে একসাথে।

### ৫. Promise-এর চার ভাই

```js
import { setTimeout as sleep } from "node:timers/promises";
const good = (v, ms) => sleep(ms).then(() => v);
const bad = (m, ms) => sleep(ms).then(() => { throw new Error(m); });

const settled = await Promise.allSettled([good("tea", 20), bad("no milk", 10)]);
console.log(settled.map((r) => r.value ?? r.reason.message));
console.log(await Promise.any([bad("no milk", 5), good("cake", 20)]));
console.log(await Promise.race([good("slow", 50), good("fast", 5)]));
await Promise.all([good("tea", 20), bad("gas is out", 5)]).catch((e) => console.log(e.message));
```

```text [আউটপুট]
[ 'tea', 'no milk' ]
cake
fast
gas is out
```

| | কখন থামে |
| --- | --- |
| `all` | সবাই সফল, বা **প্রথম ব্যর্থতায়** |
| `allSettled` | সবাই শেষ, সফল-ব্যর্থ যা-ই হোক |
| `any` | প্রথম **সফল** |
| `race` | প্রথম যে শেষ করে |

### ৬. পুরোনোকে নতুন করা

```js
import { promisify } from "node:util";

function oldKettle(cups, callback) {
  setTimeout(() => (cups > 0 ? callback(null, `${cups} cups hot`) : callback(new Error("empty"))), 10);
}
const kettle = promisify(oldKettle);
console.log(await kettle(2));
console.log(await kettle(0).catch((e) => e.message));
```

```text [আউটপুট]
2 cups hot
empty
```

যেখানে নিয়মটি (`error` আগে) মানা হয় না, সেখানে হাতে:

```js
const { promise, resolve } = Promise.withResolvers();
setTimeout(resolve, 10, "bell rang");
console.log(await promise);
```

```text [আউটপুট]
bell rang
```

## বলুন তো, কী ছাপবে?

```js
const prices = [15, 40].map(async (p) => p * 2);
console.log(prices);
console.log(await Promise.all(prices));
```

::: details উত্তর দেখুন
```text [আউটপুট]
[ Promise { 30 }, Promise { 80 } ]
[ 30, 80 ]
```

`async` function-এর `map` দেয় **টোকেনের** তালিকা, দামের নয়। `Promise.all` দিয়ে মুড়ে নিতে হয়।
:::

## সাধারণ ভুল

**১. `await` ভুলে যাওয়া।** `if (isAdmin(user))`: Promise সবসময় সত্যি, সবাই admin! Linter-এর `no-floating-promises` চালু রাখুন।

**২. `forEach(async ...)`।** কেউ অপেক্ষা করে না। `for...of`, বা `Promise.all(list.map(...))`।

**৩. `new Promise(async (resolve) => ...)`।** ভেতরের ভুল হারিয়ে যায়। সরাসরি `async` function।

**৪. `return await` নিয়ে দ্বিধা।** `try`-এর ভেতরে `return await` **লাগবেই**, নইলে `catch` ধরবে না।

## পাঁচ লাইনে সারাংশ

1. Callback → Promise → `await`।
2. `async` মানে ফেরতে Promise।
3. উত্তর লাগলে ক্রমে, না লাগলে `all`।
4. `map(async)` দেয় Promise-এর তালিকা।
5. `forEach` অপেক্ষা করে না।

## নিজেকে যাচাই করুন

**১. সবচেয়ে বাইরে `await`?**

::: details উত্তর
ESM-এ চলে। চলার সময় ফাইলটি যারা import করে তারাও অপেক্ষা করে।
:::

**২. Promise বাতিল করা যায়?**

::: details উত্তর
নিজে থেকে না। `AbortSignal` দিয়ে ([অধ্যায় ১৭](./concurrency))।
:::

**৩. `await` কি thread আটকায়?**

::: details উত্তর
না, শুধু **ওই function** থেমে থাকে, বাকি সবাই চলে।
:::

## হাতে-কলমে

`getAll(ids, load)`: সব id একসাথে আনে, কোনোটি না পেলে সেটি বাদ দিয়ে বাকিগুলো দেয়, আর শেষে কোনগুলো পায়নি বলে।

::: details সমাধান
```js
const load = async (id) => {
  if (id === 2) throw new Error("not found");
  return { id };
};
async function getAll(ids, load) {
  const results = await Promise.allSettled(ids.map(load));
  return {
    found: results.filter((r) => r.status === "fulfilled").map((r) => r.value),
    missing: ids.filter((_, i) => results[i].status === "rejected"),
  };
}
console.log(await getAll([1, 2, 3], load));
```

```text [আউটপুট]
{ found: [ { id: 1 }, { id: 3 } ], missing: [ 2 ] }
```
:::

## রিভিশন

- Promise-এর তিন অবস্থা কী?
- `all` আর `allSettled` কখন কোনটি?
- `forEach`-এ `async` দিলে কী হয়?
