# ৪. Module: কোড ভাগ করা, ESM ও CommonJS

> **এই অধ্যায় শেষে পারবেন:** কোড একাধিক ফাইলে ভাগ করতে, আর `import` ও `require`-এর গোলমাল দেখলে কারণ বুঝতে।
>
> **আগে জানা দরকার:** [আধুনিক JavaScript](./es6-advanced)

## গল্প দিয়ে শুরু

রান্নাঘরে সব মশলা এক কৌটায় ঢালা। হলুদ চাই, উঠল মরিচ। মা বললেন, "আলাদা কৌটা, গায়ে নাম, আর যা লাগে সেটুকুই নামাও।" Module হলো কৌটা। `export` হলো ঢাকনার ফুটো, যা বেরোতে দেবেন ঠিক সেটুকুই।

## সহজ করে ভাবুন: দুই যুগের কৌটা

| | **ESM** (নিন) | **CommonJS** (পুরোনো) |
| --- | --- | --- |
| আনা | `import x from "./x.js"` | `const x = require("./x")` |
| দেওয়া | `export` | `module.exports` |
| কোথায় | নতুন সব কোড, browser-ও | ২০২০-এর আগের বেশির ভাগ কোড |
| চেনার উপায় | `"type": "module"` বা `.mjs` | `"type": "commonjs"` বা `.cjs` |

## কোডে দেখি

### ১. নতুন project-এর প্রথম কাজ

```bash [চালাবেন না]
npm init -y
npm pkg set type=module
```

`npm init` এখনো `"type": "commonjs"` লিখে দেয়, তাই দ্বিতীয় লাইনটি। এই বইয়ের সব কোড ধরে নেয় আপনি এটি করেছেন।

### ২. নাম দিয়ে দেওয়া-নেওয়া

```js [price.js]
const VAT = 0.05;

export const menu = { tea: 15, cake: 40 };

export function total(items) {
  const sum = items.reduce((s, item) => s + menu[item], 0);
  return sum * (1 + VAT);
}
```

```js
import { menu, total as bill } from "./price.js";
import * as price from "./price.js";

console.log(bill(["tea", "cake"]));
console.log(Object.keys(price), menu.tea);
```

```text [আউটপুট]
57.75
[ 'menu', 'total' ] 15
```

`VAT` বাইরে নেই, কারণ export করা হয়নি। আর **`.js` লিখতেই হবে**: Node অনুমান করে না।

### ৩. `default`

```js [logger.js]
export default function log(message) {
  console.log(`[log] ${message}`);
}
```

```js
import writeLog from "./logger.js";
writeLog("ready");
```

`default`-এ আনার সময় যেকোনো নাম চলে, তাই project-এ একেক জন একেক নাম দেয়। নিজের কোডে নামসহ export ভালো।

### ৪. একবারই চলে

```js [counter.js]
console.log("counter.js runs");
let count = 0;
export const add = () => ++count;
```

```js [other.js]
import { add } from "./counter.js";
add();
```

```js
import "./other.js";
import { add } from "./counter.js";
console.log(add());
```

```text [আউটপুট]
counter.js runs
2
```

দুজন আনলেও ফাইলটি **একবারই** চলেছে, আর `count` দুজনের এক। তাই database-এর connection একটি ফাইলে বানিয়ে সবাই import করে।

### ৫. পুরোনো ধরন, আর মিশ্রণ

```js [old.cjs]
const secret = 42;
module.exports = { secret, dir: __dirname.length > 0 };
```

```js
import old from "./old.cjs";
import { createRequire } from "node:module";

console.log(old);
const require = createRequire(import.meta.url);
console.log(require("./price.js").menu);
```

```text [আউটপুট]
{ secret: 42, dir: true }
{ tea: 15, cake: 40 }
```

দুদিকেই আনা যায়। এখন `require` দিয়েও ESM আনা চলে (শর্ত: তার ভেতরে সবচেয়ে বাইরের স্তরে `await` থাকবে না)।

`__dirname` ESM-এ নেই, আছে `import.meta`:

```js
console.log(import.meta.dirname, import.meta.filename);
console.log(import.meta.main);
```

```text [আউটপুট]
/home/rina/app /home/rina/app/main.js
true
```

`import.meta.main` সত্যি হয় যখন ফাইলটি **সরাসরি** চালানো হয়, কেউ import করলে নয়।

### ৬. দরকারের সময় আনা

```js
const wantReport = process.argv.includes("--report");
if (wantReport) {
  const { total } = await import("./price.js");
  console.log(total(["tea"]));
}
console.log("fast start, report:", wantReport);
```

```text [আউটপুট]
fast start, report: false
```

### ৭. JSON আর ছোট পথ

```json [menu.json]
{ "tea": 15 }
```

```js
import menu from "./menu.json" with { type: "json" };
console.log(menu);
```

```text [আউটপুট]
{ tea: 15 }
```

`../../../lib/price.js` জাতীয় পথের বদলে `package.json`-এ:

```json
{ "imports": { "#lib/*": "./src/lib/*" } }
```

তারপর যেকোনো জায়গা থেকে `import { total } from "#lib/price.js"`।

## বলুন তো, কোন ক্রমে?

```js [a.js]
console.log("a");
```
```js
console.log("main");
import "./a.js";
```

::: details উত্তর দেখুন
```text [আউটপুট]
a
main
```

`import` লাইন যেখানেই লিখুন, **আগে** চলে। তাই `a` আগে।
:::

## সাধারণ ভুল

**১. `import { x } from "./price"`।** `ERR_MODULE_NOT_FOUND`। `.js` লিখুন।

**২. `require is not defined in ES module scope`।** ফাইলটি ESM। `import` লিখুন।

**৩. দুটি ফাইল একে অপরকে import করে।** "Cannot access before initialization"। যা দুজনেরই লাগে তা তৃতীয় ফাইলে।

## পাঁচ লাইনে সারাংশ

1. `"type": "module"`, তারপর `import`/`export`।
2. স্থানীয় ফাইলে `.js` লিখতেই হয়।
3. Module একবারই চলে, সবাই ভাগ পায়।
4. `__dirname`-এর বদলে `import.meta.dirname`।
5. `await import()` দরকারের সময়।

## নিজেকে যাচাই করুন

**১. `"type"` না লিখলে?**

::: details উত্তর
Node ফাইলের লেখা দেখে অনুমান করে। চলে, কিন্তু ধীর আর বিভ্রান্তিকর। লিখে দিন।
:::

**২. `import fs from "fs"` আর `"node:fs"`?**

::: details উত্তর
একই জিনিস। `node:` দিলে স্পষ্ট যে এটি কোনো npm package নয়।
:::

**৩. পুরোনো project-ও কি বদলাতে হবে?**

::: details উত্তর
না, CommonJS চলতেই থাকবে। নতুনটি ESM-এ।
:::

## হাতে-কলমে

`math.js` বানান যাতে `add` ও `mul` আছে, আর ফাইলটি সরাসরি চালালে নিজেই একটি নমুনা দেখায়, import করলে চুপ থাকে।

::: details সমাধান
```js [math.js]
export const add = (a, b) => a + b;
export const mul = (a, b) => a * b;

if (import.meta.main) {
  console.log("2 + 3 =", add(2, 3));
}
```

```text [আউটপুট]
2 + 3 = 5
```
```js
import { mul } from "./math.js";
console.log(mul(4, 5));
```

```text [আউটপুট]
20
```
:::

## রিভিশন

- ESM চেনার দুটি উপায়?
- একই module তিনবার import করলে কতবার চলে?
- `import.meta.main` কী কাজে লাগে?
