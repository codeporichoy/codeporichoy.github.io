# ২০. Module: ফাইল ভাগ, import ও export

> **এই অধ্যায় শেষে পারবেন:** বড় কোড ফাইলে ভাগ করে গুছিয়ে জুড়তে, আর import-এর রহস্যময় error-গুলো চিনতে।
>
> **আগে জানা দরকার:** [Setup](./setup)

## গল্প দিয়ে শুরু

একটি আলমারি, তাতে জামা, ওষুধ, দলিল, মসলা সব একসাথে। খুঁজতে গেলে সব উল্টাতে হয়। ভাগ করলেন: ওষুধ এক drawer-এ, দলিল আরেকটিতে, আর প্রতি drawer-এর **বাইরে শুধু যেটুকু লাগবে তার হাতল**। Module ঠিক সেই drawer।

## সহজ করে ভাবুন: Drawer ও হাতল

- ফাইল: drawer
- `export`: বাইরে বের করা হাতল
- যা export নয়: ভেতরের জিনিস, বাইরে থেকে দেখা যায় না
- `import`: হাতল ধরে টানা

## কোডে দেখি

### ১. দেওয়া ও নেওয়া

```ts [menu.ts]
export type Item = { name: string; price: number };

const items: Item[] = [
  { name: "tea", price: 15 },
  { name: "cake", price: 40 },
];
export function findItem(name: string): Item | undefined {
  return items.find((i) => i.name === name);
}
export const itemCount = items.length;
```

```ts
import { findItem, itemCount, type Item } from "./menu.ts";
import * as menu from "./menu.ts";

const tea: Item | undefined = findItem("tea");
console.log(tea?.price, itemCount);
console.log(Object.keys(menu));
```

```text [আউটপুট]
15 2
[ 'findItem', 'itemCount' ]
```

`items` বাইরে আসেনি, আর type তো চলার সময় নেই-ই, তাই শেষ তালিকায় শুধু দুটি নাম।

### ২. `default` export

```ts [greet.ts]
export default function greet(name: string) {
  return `Hello ${name}`;
}
```

```ts
import hello from "./greet.ts";
console.log(hello("Rina"));
```

```text [আউটপুট]
Hello Rina
```

Import-এর সময় যে যার মতো নাম দেয় (`hello`, `greet`, `g`), খুঁজতে কষ্ট। তাই নিজের কোডে **নামসহ export** ভালো। Default রাখুন যেখানে framework চায়।

### ৩. `import type`: কেন লিখতে হয়

```ts
import { Item, findItem } from "./menu.ts";
const x: Item | undefined = findItem("tea");
```

```text [tsc]
main.ts(1,10): error TS1484: 'Item' is a type and must be imported using a type-only import when 'verbatimModuleSyntax' is enabled.
```

Node প্রতিটি ফাইল আলাদা করে দেখে, আর শুধু type মোছে। `Item` যে type, এই ফাইল পড়ে তা বোঝার উপায় নেই। তাই বলে দিতে হয়: `type Item`, বা পুরো লাইনে `import type { Item } from ...`।

### ৪. "Cannot find module": চারটি কারণ

```ts
import { a } from "./menu";
import { findItem } from "./Menu.ts";
import { price } from "./menu.ts";
import { format } from "date-fns";
import { readFileSync } from "node:fs";
```

```text [tsc]
main.ts(1,19): error TS2835: Relative import paths need explicit file extensions in ECMAScript imports when '--moduleResolution' is 'node16' or 'nodenext'. Did you mean './menu.js'?
main.ts(2,26): error TS2307: Cannot find module './Menu.ts' or its corresponding type declarations.
main.ts(3,10): error TS2305: Module '"./menu.ts"' has no exported member 'price'.
main.ts(4,24): error TS2307: Cannot find module 'date-fns' or its corresponding type declarations.
```

| লেখা | কারণ | উপায় |
| --- | --- | --- |
| `"./menu"` | extension নেই | `"./menu.ts"` |
| `"./Menu.ts"` | বড়-ছোট হাতের | হুবহু নাম। Windows-এ চলে, server-এ ভাঙে! |
| `price` নেই | নামটি export হয়নি | ওই ফাইলে `export` |
| `"date-fns"` | install হয়নি | `npm install date-fns` |

(প্রথম error `./menu.js` লিখতে বলছে। ওটি যারা JavaScript ফাইল বানিয়ে চালায় তাদের জন্য, আমরা `.ts` লিখি।) `node:fs`-এ ভুল নেই। Node-এর নিজের module-এর আগে `node:` লিখুন।

### ৫. এক দরজা দিয়ে সব: barrel

```ts [shop.ts]
export { findItem, type Item } from "./menu.ts";
export { default as greet } from "./greet.ts";
```

```ts
import { findItem, greet } from "./shop.ts";
console.log(greet("Mitu"), findItem("cake")?.price);
```

```text [আউটপুট]
Hello Mitu 40
```

Library-র বাইরের দরজায় ভালো। Project-এর ভেতরে প্রতি folder-এ `index.ts` বানালে চক্কর লাগে (A চায় B, B চায় A), আর সব ধীর হয়।

### ৬. ছোট পথ: `#`

`../../../db/user.ts` লিখতে কষ্ট? `package.json`-এ:

```json
{
  "imports": {
    "#db/*": "./src/db/*",
    "#lib/*": "./src/lib/*"
  }
}
```

তারপর `import { findUser } from "#db/user.ts"`। Node আর TypeScript দুজনেই বোঝে। পুরোনো লেখায় `baseUrl` দেখবেন, TypeScript 7-এ সেটি আর নেই।

### ৭. `namespace`: পুরোনো দিনের drawer

```ts
namespace Shop {
  export const name = "Rina Tea";
}
```

```text [tsc]
main.ts(1,11): error TS1294: This syntax is not allowed when 'erasableSyntaxOnly' is enabled.
```

ES module আসার আগের জিনিস। এখন library-র type ফাইলে (`declare namespace`) দেখবেন, নিজে লিখবেন না।

## বলুন তো, কতবার ছাপবে?

`a.ts`-এ আছে `console.log("loading a")`। `main.ts` আর `b.ts` দুজনেই `a.ts` import করে।

::: details উত্তর দেখুন
একবার। Module প্রথমবার চলে, তারপর সবাই একই তৈরি জিনিস পায়। তাই module-এর উপরে রাখা একটি `Map` বা সংযোগ সবার মাঝে ভাগ হয়।
:::

## সাধারণ ভুল

**১. দুই ফাইল একে অন্যকে import।** কখনো `undefined`, কখনো "before initialization"। ভাগ করা জিনিসটি তৃতীয় ফাইলে নিন।

**২. `require("./x")`।** পুরোনো CommonJS। `"type": "module"` থাকলে `import`।

**৩. Export করা জিনিস বাইরে থেকে বদলানো।** `import`-করা নাম বদলানো যায় না। ওই ফাইলে `setX()` দিন।

## পাঁচ লাইনে সারাংশ

1. ফাইল মানে module, `export` হাতল।
2. নামসহ export আগে।
3. Type-এ `type` লিখুন।
4. `.ts` আর হুবহু নাম।
5. Barrel শুধু বাইরের দরজায়।

## নিজেকে যাচাই করুন

**১. `import "./setup.ts"` (নাম ছাড়া)?**

::: details উত্তর
শুধু চালানোর জন্য। ফাইল না থাকলে TypeScript এখন এটিও ধরে।
:::

**২. দরকার হলে তবেই import?**

::: details উত্তর
`const { big } = await import("./big.ts")`: ঠিক তখনই নামে।
:::

**৩. JSON import?**

::: details উত্তর
`import data from "./x.json" with { type: "json" }`, আর tsconfig-এ `resolveJsonModule`।
:::

## হাতে-কলমে

`math.ts`-এ `add`, `mul` ও type `Op` রাখুন। `main.ts`-এ একটি `run(op, a, b)` লিখুন, type আলাদা করে import করে।

::: details সমাধান
```ts [math.ts]
export type Op = (a: number, b: number) => number;
export const add: Op = (a, b) => a + b;
export const mul: Op = (a, b) => a * b;
```

```ts
import { add, mul, type Op } from "./math.ts";
const run = (op: Op, a: number, b: number) => op(a, b);
console.log(run(add, 2, 3), run(mul, 2, 3));
```

```text [আউটপুট]
5 6
```
:::

## রিভিশন

- নামসহ export কেন default-এর চেয়ে ভালো?
- `type` শব্দটি import-এ কেন লাগে?
- "Cannot find module"-এর চার কারণ?
