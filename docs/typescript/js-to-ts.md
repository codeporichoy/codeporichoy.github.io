# ৩৪. JavaScript থেকে TypeScript: চলন্ত গাড়ির চাকা বদল

> **এই অধ্যায় শেষে পারবেন:** চালু JavaScript project না থামিয়ে, একটু একটু করে TypeScript-এ নিতে।
>
> **আগে জানা দরকার:** [tsconfig](./tsconfig), [any, unknown, never](./any-unknown-never)

## গল্প দিয়ে শুরু

দোকান চালু, এর মধ্যে মেঝে বদলাতে হবে। সব খুঁড়ে এক মাস বন্ধ রাখলে খদ্দের পালাবে। মিস্ত্রি বলল: "রোজ রাতে **এক সারি টাইলস**। সকালে দোকান খুলবে।" দুই মাস পর পুরো মেঝে নতুন, একদিনও বন্ধ ছিল না।

## সহজ করে ভাবুন: তিন ধাপ

```mermaid
flowchart LR
  A[".js, কিছু দেখে না"] --> B[".js + JSDoc, tsc দেখে"] --> C[".ts, ঢিলা"] --> D[".ts, পুরো কড়া"]
```

প্রতিটি ধাপেই app চলে, যেকোনো জায়গায় থেমে যাওয়া যায়।

## কোডে দেখি

### ১. এক লাইনেই পরীক্ষা: `// @ts-check`

```js
// @ts-check
const shop = { name: "Rina Tea", tables: 8 };
shop.tabels = 10;
shop.name.toUppercase();
```

```text [tsc]
main.js(3,6): error TS2551: Property 'tabels' does not exist on type '{ name: string; tables: number; }'. Did you mean 'tables'?
main.js(4,11): error TS2551: Property 'toUppercase' does not exist on type 'string'. Did you mean 'toUpperCase'?
```

ফাইলটি এখনো সাধারণ JavaScript! শুধু প্রথম লাইনটি যোগ হয়েছে, আর দুটি বানান ভুল ধরা পড়েছে।

### ২. JSDoc দিয়ে type

```js
// @ts-check

/** @typedef {{ name: string, price: number, note?: string }} Item */

/**
 * @param {Item[]} items
 * @param {number} [discount]
 * @returns {number}
 */
export function total(items, discount = 0) {
  return items.reduce((sum, item) => sum + item.price, 0) - discount;
}
console.log(total([{ name: "tea", price: 15 }, { name: "cake", price: 40 }], 5));
```

```text [আউটপুট]
50
```

Comment-এর ভেতরেই পুরো TypeScript। Build ধাপ লাগে না, `.js` ফাইল সরাসরি চলে। কিছু বড় library (যেমন Svelte-এর নিজের কোড) এভাবেই লেখা। অন্য ফাইলের type আনতে `/** @import { Item } from "./types.ts" */`, আর `as const`-এর মতো `/** @type {const} */`।

### ৩. পুরো project একসাথে

```json
{
  "compilerOptions": {
    "allowJs": true,
    "checkJs": true,
    "noEmit": true,
    "module": "nodenext",
    "types": ["node"]
  },
  "include": ["src"]
}
```

৫০০ error দেখে ঘাবড়াবেন না। হয় `checkJs: false` রেখে একটি একটি ফাইলে `// @ts-check`, নয়তো `checkJs: true` রেখে খারাপগুলোয় `// @ts-nocheck`।

### ৪. নাম বদলানো: `.js` → `.ts`

**পাতা থেকে গোড়ায়**: যে ফাইল আর কাউকে import করে না, সেটি আগে।

```mermaid
flowchart BT
  U["utils.js (১ম)"] --> P["price.js (২য়)"]
  U --> O["order.js (২য়)"]
  P --> M["main.js (শেষে)"]
  O --> M
```

```bash [চালাবেন না]
git mv src/utils.js src/utils.ts     # git mv, যাতে ইতিহাস থাকে
npx tsc
```

**নাম বদল আর কোড বদল আলাদা commit-এ।** নইলে Git ভাববে পুরোনোটি মুছে নতুন লেখা।

বদলানোর পর সাধারণ তিনটি error আর উত্তর:

```ts
// @strict: true
function find(items, name) {
  return items.find((i) => i.name === name);
}
const cart = {};
cart.tea = 2;
```

```text [tsc]
main.ts(2,15): error TS7006: Parameter 'items' implicitly has an 'any' type.
main.ts(2,22): error TS7006: Parameter 'name' implicitly has an 'any' type.
main.ts(3,22): error TS7006: Parameter 'i' implicitly has an 'any' type.
main.ts(6,6): error TS2339: Property 'tea' does not exist on type '{}'.
```

- Parameter-এ type দিন
- খালি object-এ: `const cart: Record<string, number> = {}`

### ৫. এখন পারছি না, পরে করব

```ts
// @ts-expect-error TODO: price comes as text from the old form, fix in the form
const price: number = "15";
console.log(typeof price);
```

```text [আউটপুট]
string
```

`@ts-ignore` নয়, `@ts-expect-error`: ভুলটি যেদিন সত্যিই সারবে, সেদিন TypeScript বলবে "এটি আর লাগে না, মুছুন"। তাই TODO হারায় না।

ভেতরে তাকাতে পারছেন না এমন জিনিসে `any` নয় `unknown`। আর `any` দিতেই হলে গুনে রাখুন: `npx type-coverage` শতাংশ বলে।

## বলুন তো, চলার সময় কী হবে?

```js
// @ts-check
/** @param {number} n */
function double(n) {
  return n * 2;
}
// @ts-ignore
console.log(double("5"), double("tea"));
```

::: details উত্তর দেখুন
```text [আউটপুট]
10 NaN
```

JSDoc-ও TypeScript-এর মতোই শুধু **লেখার সময়** পাহারা দেয়। চুপ করিয়ে দিলে চলার সময় JavaScript নিজের মতোই চলে।
:::

## সাধারণ ভুল

**১. এক PR-এ ২০০ ফাইল।** কেউ পড়বে না, আর বাকিদের সাথে conflict। দিনে ২-৩টি।

**২. সরাতে সরাতে কোড "সুন্দর"-ও করা।** কী ভাঙল বোঝা যাবে না। আগে সরান, পরে সাজান।

**৩. সব জায়গায় `any` দিয়ে "শেষ!"।** নামে TypeScript। ওটি শুরু, শেষ নয়।

**৪. Test ছাড়া শুরু।** অন্তত প্রধান পথগুলোর test আগে।

## পাঁচ লাইনে সারাংশ

1. `// @ts-check`: এক লাইনে শুরু।
2. JSDoc: `.js`-এই type।
3. পাতা থেকে গোড়ায় সরান।
4. নাম বদল আলাদা commit।
5. `@ts-expect-error`-এ TODO হারায় না।

## নিজেকে যাচাই করুন

**১. চিরকাল JSDoc-এ থাকা যায়?**

::: details উত্তর
যায়, ছোট script বা library-তে ভালো। বড় হলে `.ts` পড়তে সহজ।
:::

**২. নতুন ফাইল কোনটিতে?**

::: details উত্তর
প্রথম দিন থেকে `.ts`। পুরোনোটি অপেক্ষা করতে পারে।
:::

**৩. কোনো ফাইল কখনো না সরালে?**

::: details উত্তর
চলে। যে কোডে কেউ হাত দেয় না, তাকে ঘুমাতে দিন।
:::

**৪. AI বা codemod দিয়ে করানো?**

::: details উত্তর
প্রথম খসড়ার জন্য দারুণ, কিন্তু `any` আর `as` গুনে দেখুন, আর test চালান।
:::

## হাতে-কলমে

এই JavaScript-টি TypeScript করুন, একটিও `any` ছাড়া: `function group(list, key) { const out = {}; for (const x of list) (out[x[key]] ??= []).push(x); return out; }`

::: details সমাধান
```ts
function group<T, K extends keyof T>(list: readonly T[], key: K): Map<T[K], T[]> {
  const out = new Map<T[K], T[]>();
  for (const x of list) {
    const row = out.get(x[key]) ?? [];
    row.push(x);
    out.set(x[key], row);
  }
  return out;
}
const items = [
  { name: "tea", kind: "drink" },
  { name: "cake", kind: "food" },
  { name: "coffee", kind: "drink" },
];
console.log(group(items, "kind").get("drink"));
```

```text [আউটপুট]
[ { name: 'tea', kind: 'drink' }, { name: 'coffee', kind: 'drink' } ]
```
Type দিতে গিয়ে বোঝা গেল চাবি যেকোনো কিছু হতে পারে, তাই `Map`। নতুন কোডে তৈরি `Map.groupBy` আছে।
:::

## রিভিশন

- চার ধাপের পথটি বলুন?
- কোন ফাইল আগে সরাবেন, কেন?
- `@ts-ignore` নয় কেন?
