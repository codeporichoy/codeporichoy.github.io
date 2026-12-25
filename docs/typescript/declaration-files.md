# ৩৫. .d.ts ফাইল: কোড ছাড়া শুধু পরিচয়

> **এই অধ্যায় শেষে পারবেন:** Library-র type কোথা থেকে আসে তা জানতে, না থাকলে লিখতে, আর থাকলে বাড়াতে।
>
> **আগে জানা দরকার:** [Module](./modules-and-namespaces), [Type না Interface](./type-vs-interface)

## গল্প দিয়ে শুরু

Restaurant-এর **menu card**। রান্না কীভাবে হয় লেখা নেই, শুধু কী কী আছে আর কত দাম। খদ্দেরের এটুকুই লাগে। `.d.ts` হলো কোডের menu card: ভেতরে কোনো রান্না (চলার কোড) নেই, শুধু কী পাওয়া যায়।

## সহজ করে ভাবুন: Type কোথা থেকে আসে

```mermaid
flowchart TD
  I["import x from 'lib'"] --> A{"package-এ .d.ts আছে?"}
  A -- হ্যাঁ --> OK[সরাসরি পেয়ে গেলেন]
  A -- না --> B{"@types/lib আছে?"}
  B -- হ্যাঁ --> INS["npm install -D @types/lib"]
  B -- না --> W[নিজে ছোট একটি .d.ts লিখুন]
```

## কোডে দেখি

### ১. পড়তে শেখা

`tsc`-এ `declaration` চালু থাকলে প্রতিটি `.ts` থেকে একটি `.d.ts` বের হয়:

```ts [taka.ts]
/** 1200 -> "1,200 taka" */
export function taka(amount: number): string {
  return `${amount.toLocaleString("en-US")} taka`;
}
export type Item = { name: string; price: number };
```

বের হওয়া `taka.d.ts`:

```ts [চালাবেন না]
/** 1200 -> "1,200 taka" */
export declare function taka(amount: number): string;
export type Item = {
    name: string;
    price: number;
};
```

`declare` মানে "বিশ্বাস করো, এটি কোথাও আছে"। Library-র কোনো function না বুঝলে editor-এ **Ctrl+Click**: এই ফাইলেই পৌঁছাবেন, documentation-এর চেয়ে দ্রুত।

### ২. Type ছাড়া JavaScript-এর পরিচয় লেখা

পুরোনো একটি ফাইল, হাত দেওয়া মানা:

```js [old-bill.js]
export function makeBill(items) {
  return { total: items.reduce((s, i) => s + i.price, 0), lines: items.length };
}
export const VAT = 0.05;
```

পাশে `old-bill.d.ts`:

```ts [old-bill.d.ts]
export interface Bill {
  total: number;
  lines: number;
}
export function makeBill(items: readonly { price: number }[]): Bill;
export const VAT: number;
```

এখন ব্যবহার:

```ts
import { makeBill, VAT } from "./old-bill.js";

const bill = makeBill([{ price: 15 }, { price: 40 }]);
//    ^? Bill
console.log(bill.total * (1 + VAT));
```

```text [আউটপুট]
57.75
```

npm package-এর জন্য হলে `types/old-lib.d.ts`:

```ts [চালাবেন না]
declare module "old-lib" {
  export function makeBill(items: readonly { price: number }[]): number;
}
```

পুরো library লিখতে হবে না, **যে দুটি function লাগছে** শুধু সে দুটি।

### ৩. ছবি, CSS ইত্যাদি import

```ts [types/assets.d.ts]
declare module "*.svg" {
  const url: string;
  export default url;
}
```

Vite-এ `"types": ["vite/client"]` দিলে এগুলো তৈরি থাকে।

### ৪. অন্যের type-এ ঘর যোগ (augmentation)

`interface` একই নামে আবার লিখলে জোড়া লাগে। তাই অন্যের interface-ও বাড়ানো যায়:

```ts
declare global {
  interface Array<T> {
    last(): T | undefined;
  }
  namespace NodeJS {
    interface ProcessEnv {
      SHOP_NAME?: string;
    }
  }
}
Array.prototype.last = function () {
  return this.at(-1);
};
const item = ["tea", "cake"].last();
//    ^? string | undefined
console.log(item, process.env.SHOP_NAME ?? "no name");
```

```text [আউটপুট]
cake no name
```

`Array`-তে হাত দেওয়া শুধু উদাহরণ, আসল কাজে নয় (`.at(-1)` তো আছেই)। আসল ব্যবহার: Express-এর `req.user`:

```ts
import express from "express";

declare global {
  namespace Express {
    interface Request {
      user?: { id: number; name: string };
    }
  }
}

const app = express();
app.use((req, _res, next) => {
  req.user = { id: 7, name: "Rina" };
  next();
});
app.get("/me", (req, res) => {
  res.json(req.user);
});
```

`?` কেন? Middleware না চললে `user` থাকবে না। Type যেন মিথ্যা না বলে।

### ৫. নিজের library ছাড়লে

```json
{
  "name": "taka-format",
  "type": "module",
  "files": ["dist"],
  "exports": {
    ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" }
  }
}
```

`types` **সবার আগে** লিখুন, ক্রম মানে। ছাড়ার আগে `npx @arethetypeswrong/cli --pack` চালালে ভুল ধরে।

## বলুন তো, কী হবে?

```ts
declare const taxRate: number;
try {
  console.log(100 * taxRate);
} catch (error) {
  console.log(String(error));
}
```

::: details উত্তর দেখুন
```text [আউটপুট]
ReferenceError: taxRate is not defined
```

`tsc` খুশি, চলতে গিয়ে ধাক্কা। `declare` কিছু **বানায় না**, শুধু কথা দেয়। কথা মিথ্যা হলে দায় আপনার।
:::

## সাধারণ ভুল

**১. `.d.ts`-এ কোড লেখা।** Menu card-এ রান্না হয় না। শুধু type।

**২. `declare module "x";` (খালি)।** সব `any` হয়ে যায়। অন্তত ব্যবহার করা function-গুলো লিখুন।

**৩. `import`/`export` ছাড়া ফাইলে `declare global`।** ফাইলটি module হতে হবে। `export {}` যোগ করুন।

**৪. `@types/x` আর `x`-এর version আলাদা।** প্রধান সংখ্যা (major) মেলান।

## পাঁচ লাইনে সারাংশ

1. `.d.ts` হলো কোডের menu card।
2. আগে package, তারপর `@types`, তারপর নিজে।
3. `declare` কথা দেয়, বানায় না।
4. `interface` জোড়া লাগে, তাই বাড়ানো যায়।
5. Library-তে `types` সবার আগে।

## নিজেকে যাচাই করুন

**১. নিজের app-এর type কি `.d.ts`-এ রাখব?**

::: details উত্তর
না, সাধারণ `.ts`-এ। `skipLibCheck` থাকলে `.d.ts`-এর ভুল ধরাও পড়ে না!
:::

**২. `@types/...` কোথায় লেখা হয়?**

::: details উত্তর
DefinitelyTyped নামের GitHub repo-তে, সবাই মিলে।
:::

**৩. `@types/express` কি `devDependencies`-এ?**

::: details উত্তর
App হলে হ্যাঁ। Library-র `.d.ts` যদি সেটি ব্যবহার করে, তবে `dependencies`।
:::

## হাতে-কলমে

`color.js` আছে: `export default function color(text, name) {...}`, যেখানে name শুধু `"green"` বা `"red"`, না দিলে `"green"`। এর `.d.ts` লিখুন।

::: details সমাধান
```js [color.js]
export default function color(text, name = "green") {
  return `[${name}]${text}[/${name}]`;
}
```
```ts [color.d.ts]
export type ColorName = "green" | "red";
export default function color(text: string, name?: ColorName): string;
```
```ts
import color from "./color.js";
console.log(color("paid"), color("late", "red"));
```

```text [আউটপুট]
[green]paid[/green] [red]late[/red]
```
:::

## রিভিশন

- Type খোঁজার তিন ধাপ কী?
- `declare`-এর বিপদ কী?
- `req.user`-এ `?` কেন?
