# ১৮. ভুল সামলানো: ধরা, বলা, মরা

> **এই অধ্যায় শেষে পারবেন:** কোন ভুল সামলাবেন আর কোনটিতে process-কে মরতে দেবেন তা ঠিক করতে, আর ভুলের আসল কারণ হারাতে না দিতে।
>
> **আগে জানা দরকার:** [Callback থেকে async/await](./async-programming)

## গল্প দিয়ে শুরু

রেস্তোরাঁয় দুই রকম বিপদ। এক: দুধ শেষ। রিনা বলে, "দুধ চা হবে না, লাল চা দিই?" দোকান চলে। দুই: **গ্যাসের গন্ধ**। এখন আর চা বানানোর কথা নয়, সবাই বাইরে, দোকান বন্ধ, মিস্ত্রি ডাকো। দ্বিতীয়টিকে প্রথমটির মতো সামলালে দোকান উড়ে যায়।

## সহজ করে ভাবুন: দুই জাতের ভুল

| | **জানা বিপদ** (operational) | **কোডের ভুল** (bug) |
| --- | --- | --- |
| যেমন | ফাইল নেই, network গেছে, ভুল input | `undefined.name`, ভুল যুক্তি |
| কী করবেন | ধরুন, উত্তর দিন, চলুন | log করুন, **মরতে দিন**, নতুন করে চালু |

## কোডে দেখি

### ১. নিজের ভুলের ধরন

```js [errors.js]
export class AppError extends Error {
  constructor(message, { status = 500, code = "INTERNAL", ...options } = {}) {
    super(message, options);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
  }
}
export class NotFound extends AppError {
  constructor(what) {
    super(`${what} not found`, { status: 404, code: "NOT_FOUND" });
  }
}
export class BadInput extends AppError {
  constructor(message) {
    super(message, { status: 400, code: "BAD_INPUT" });
  }
}
```

`AppError` মানে "এটি আমরা জেনেশুনে ছুড়েছি"। এর বাইরের সব হলো চমক।

### ২. কারণ হারাবেন না: `cause`

```js
import { readFile } from "node:fs/promises";
import { AppError } from "./errors.js";

async function loadMenu() {
  try {
    return JSON.parse(await readFile("menu.json", "utf8"));
  } catch (error) {
    throw new AppError("menu is not available", { code: "MENU", cause: error });
  }
}
try {
  await loadMenu();
} catch (error) {
  console.log(error.message, "<-", error.cause.code);
}
```

```text [আউটপুট]
menu is not available <- ENOENT
```

`console.error(error)` দিলে Node পুরো শিকল দেখায়। `throw new Error("failed")` লিখে `cause` বাদ দেওয়া মানে প্রমাণ নষ্ট করা।

### ৩. যা পারেন তা-ই ধরুন

```js
import { BadInput } from "./errors.js";

function parseAge(text) {
  const age = Number(text);
  if (!Number.isInteger(age) || age < 0) throw new BadInput(`"${text}" is not an age`);
  return age;
}
for (const input of ["25", "abc"]) {
  try {
    console.log(parseAge(input));
  } catch (error) {
    if (!(error instanceof BadInput)) throw error;
    console.log("please try again:", error.message);
  }
}
```

```text [আউটপুট]
25
please try again: "abc" is not an age
```

`if (!চেনা) throw error;`: এই এক লাইনই সবচেয়ে জরুরি অভ্যাস। খালি `catch {}` মানে গ্যাসের গন্ধে নাক চেপে রাখা।

### ৪. যা কেউ ধরেনি

```js [boom.js]
process.on("uncaughtException", (error, origin) => {
  console.error("fatal:", origin, "|", error.message);
  process.exit(1);
});
setTimeout(() => {
  undefined.name;
}, 10);
setInterval(() => console.log("still serving?"), 50);
```

```bash
node boom.js; echo "exit code $?"
```

```text [আউটপুট]
fatal: uncaughtException | Cannot read properties of undefined (reading 'name')
exit code 1
```

`uncaughtException`-এ শুধু **log আর বিদায়**। চালিয়ে গেলে app আধমরা অবস্থায় ভুল উত্তর দিতে থাকে। আবার চালু করার কাজ Docker, systemd বা Kubernetes-এর।

`await` ছাড়া Promise ব্যর্থ হলে Node নিজেই process থামায়:

```js
async function saveOrder() {
  throw new Error("disk is full");
}
saveOrder();
setTimeout(() => console.log("we never get here"), 100);
```

```text [আউটপুট]
file:///home/rina/app/main.js:2
  throw new Error("disk is full");
        ^

Error: disk is full
    at saveOrder (file:///home/rina/app/main.js:2:9)
    at file:///home/rina/app/main.js:4:1

Node.js v26.15.1
```

### ৫. পরিষ্কার করা, ভুল হলেও

```js
import { open } from "node:fs/promises";

async function firstLine(path) {
  await using file = await open(path);
  for await (const line of file.readLines({ autoClose: false })) return line;
}
console.log(await firstLine(import.meta.filename));

class Lamp {
  constructor() { console.log("on"); }
  [Symbol.dispose]() { console.log("off"); }
}
try {
  using lamp = new Lamp();
  throw new Error("fell asleep");
} catch (error) {
  console.log(error.message);
}
```

```text [আউটপুট]
import { open } from "node:fs/promises";
on
off
fell asleep
```

`using` মানে "এই `{ }` থেকে যেভাবেই বেরোই, বন্ধ করে যেও"। আগে এর জন্য `try/finally` লিখতে হতো, ভুলেও যেত।

### ৬. একসাথে কয়েকটি ভুল

```js
try {
  await Promise.any([Promise.reject(new Error("no tea")), Promise.reject(new Error("no milk"))]);
} catch (error) {
  console.log(error.name, error.errors.map((e) => e.message));
}
```

```text [আউটপুট]
AggregateError [ 'no tea', 'no milk' ]
```

## বলুন তো, কী ছাপবে?

```js
async function risky() {
  throw new Error("oops");
}
async function wrong() {
  try {
    return risky();
  } catch {
    return "handled";
  }
}
console.log(await wrong().catch((e) => `escaped: ${e.message}`));
```

::: details উত্তর দেখুন
```text [আউটপুট]
escaped: oops
```

`await` ছাড়া `return risky()` মানে টোকেনটি হাতে ধরিয়ে `try` থেকে বেরিয়ে যাওয়া। ভুল হয় **পরে**, তখন `catch` আর নেই। `return await risky()`।
:::

## সাধারণ ভুল

**১. `throw "failed"`।** লেখা ছুড়লে stack নেই। সবসময় `new Error`।

**২. `console.log(error.message)` শুধু।** কোথায় হলো জানা যায় না। পুরো `error`।

**৩. একই ভুল পাঁচ স্তরে পাঁচবার log।** একবার, সবচেয়ে বাইরে।

**৪. User-কে stack দেখানো।** ভেতরের পথ ফাঁস। "Something went wrong" আর একটি id।

## পাঁচ লাইনে সারাংশ

1. জানা বিপদ সামলান, bug-এ মরতে দিন।
2. `cause` দিয়ে আসল কারণ রাখুন।
3. চেনা না হলে আবার `throw`।
4. `uncaughtException`: log আর বিদায়।
5. `using` নিজে পরিষ্কার করে।

## নিজেকে যাচাই করুন

**১. `error.code` না `instanceof`?**

::: details উত্তর
Node-এর ভুলে `code`, নিজের ভুলে দুটির যেকোনোটি।
:::

**২. `try/catch` কি ধীর?**

::: details উত্তর
না। ভুল **ছোড়া** একটু খরচের, তাই সাধারণ পথ চলার জন্য throw নয়।
:::

**৩. Express-এ?**

::: details উত্তর
একটি error handler-এ সব ([অধ্যায় ২১](./advanced-express))।
:::

## হাতে-কলমে

`withTimeout(work, ms, name)`: সময়ে না হলে `AppError` (`status: 504`), যার `message`-এ কাজের নাম।

::: details সমাধান
```js
import { setTimeout as sleep } from "node:timers/promises";
import { AppError } from "./errors.js";

async function withTimeout(work, ms, name) {
  const signal = AbortSignal.timeout(ms);
  try {
    return await work(signal);
  } catch (error) {
    if (!signal.aborted) throw error;
    throw new AppError(`${name} took too long`, { status: 504, code: "TIMEOUT", cause: error });
  }
}
console.log(await withTimeout((signal) => sleep(5, "tea", { signal }), 100, "kitchen"));
await withTimeout((signal) => sleep(500, "cake", { signal }), 20, "bakery").catch((e) =>
  console.log(e.status, e.message),
);
```

```text [আউটপুট]
tea
504 bakery took too long
```
:::

## রিভিশন

- দুই জাতের ভুলের একটি করে উদাহরণ?
- `cause` না দিলে কী হারায়?
- `return await` কোথায় বাধ্যতামূলক?
