# ৩. Install, tsconfig ও প্রথম Project

> **এই অধ্যায় শেষে পারবেন:** নিজের computer-এ একটি TypeScript project দাঁড় করাতে, আর যাচাই ও চালানোর কমান্ড দুটি আলাদা করে চিনতে।
>
> **আগে জানা দরকার:** [TypeScript কী](./getting-started)

## গল্প দিয়ে শুরু

নতুন রান্নাঘর। চুলা এলো, কিন্তু কেউ বলেনি regulator কোথায়। TypeScript শুরুতে ঠিক এমন: একটি `tsconfig.json`, তাতে একশো setting, আর internet-এর দশ রকম পরামর্শ (অর্ধেকই পুরোনো)। এই অধ্যায়ে একবার গুছিয়ে নেব, বাকি বই জুড়ে আর ছুঁতে হবে না।

## সহজ করে ভাবুন: পরীক্ষক আর চালক

দুজন আলাদা মানুষ:

| | কে | কমান্ড |
| --- | --- | --- |
| **পরীক্ষক** | `tsc` | `npx tsc` : type মেলায় |
| **চালক** | Node.js | `node main.ts` : type মুছে চালায় |

Node **type পরীক্ষা করে না**। শুধু মুছে দেয়। তাই দুটিই লাগে।

## কোডে দেখি

### ১. যা লাগবে

- **Node.js 24 বা নতুন** ([nodejs.org](https://nodejs.org))
- **VS Code** বা যেকোনো editor

```bash [চালাবেন না]
node --version
mkdir tea-shop && cd tea-shop
npm init -y
npm pkg set type=module
npm install -D typescript @types/node
npx tsc --version
```

`-D` মানে শুধু development-এ লাগে, চলার সময় নয়। `npm install -g typescript` **নয়**: প্রতিটি project-এর নিজের version থাকা ভালো, team-এ সবার ফল এক হয়।

`@types/node` হলো `process`, `node:fs` এসবের type। না থাকলে TypeScript এদের চেনে না।

### ২. `tsconfig.json`

`npx tsc --init` একটি ফাইল বানিয়ে দেয়। এই বইয়ের সব কোড এই ছোট রূপটি দিয়ে মেলানো:

```json
{
  "compilerOptions": {
    "target": "esnext",
    "module": "nodenext",
    "types": ["node"],

    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,

    "noEmit": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "skipLibCheck": true
  }
}
```

- **প্রথম দল:** কোথায় চলবে (নতুন Node)
- **দ্বিতীয় দল:** কতটা কড়া। কড়াই ভালো।
- **তৃতীয় দল:** JavaScript ফাইল বানাবে না (`noEmit`), Node নিজেই `.ts` চালাবে

প্রতিটির মানে [Part 6-এ](./tsconfig)। এখন শুধু কপি করুন।

### ৩. লেখা, যাচাই, চালানো

`main.ts`:

```ts
const menu = { tea: 15, biscuit: 10 };

function price(item: keyof typeof menu) {
  return menu[item];
}

console.log("tea costs", price("tea"));
```

```text [আউটপুট]
tea costs 15
```

```bash [চালাবেন না]
npx tsc          # যাচাই: চুপ থাকলে সব ঠিক
node main.ts     # চালানো
```

(`keyof typeof menu` মানে "menu-তে যে নামগুলো আছে শুধু সেগুলো"। [Part 5-এ](./keyof-typeof) পুরো গল্প।)

`package.json`-এ লিখে রাখলে আর মনে রাখতে হয় না:

```json
{
  "scripts": {
    "check": "tsc",
    "check:watch": "tsc --watch",
    "start": "node main.ts",
    "dev": "node --watch main.ts"
  }
}
```

### ৪. অন্য ফাইল থেকে আনা

```ts [price.ts]
export const price = 15;
export type Item = { name: string; count: number };
```

```ts
import { price, type Item } from "./price.ts";

const order: Item = { name: "tea", count: 3 };
console.log(order.name, price * order.count);
```

```text [আউটপুট]
tea 45
```

দুটি নিয়ম: ফাইলের নাম **`.ts`-সহ**, আর type আনলে সামনে `type`। Node কোড না বুঝে শুধু type মোছে, তাই তাকে বলে দিতে হয় কোনটি type।

### ৫. কোন লেখা Node চালাতে পারে না

যা মুছলেই JavaScript হয়ে যায় না, তা Node চালায় না। যেমন `enum`:

```ts
enum Size { Small, Large }
console.log(Size.Large);
```

```text [tsc]
main.ts(1,6): error TS1294: This syntax is not allowed when 'erasableSyntaxOnly' is enabled.
```

```text [আউটপুট]
SyntaxError [ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX]: TypeScript enum is not supported in strip-only mode
```

`erasableSyntaxOnly` আগেই সাবধান করে দিয়েছে। `enum`-এর বদলে কী, তা [অধ্যায় ১৫-এ](./enums)।

## বলুন তো, কোনটি ভুল ধরবে?

`main.ts`-এ `const n: number = "x"` আছে। `node main.ts` চালালেন, `tsc` চালাননি। ভুলটি কি ধরা পড়বে?

::: details উত্তর দেখুন
না। Node type মুছে চালায়, দেখে না। ধরবে `npx tsc`, বা editor-এর লাল দাগ। তাই CI-তে `tsc` রাখতেই হয়।
:::

## সাধারণ ভুল

**১. পুরোনো লেখা দেখে `ts-node` বসানো।** এখন দরকার নেই, Node নিজেই পারে। `enum` বা `.tsx` চালাতে হলে `npx tsx main.tsx`।

**২. `import { price } from "./price"`।** Node ফাইলের পুরো নাম চায়: `"./price.ts"`।

**৩. `process` বা `node:fs`-এ লাল দাগ।** `@types/node` install করুন, আর tsconfig-এ `"types": ["node"]`। TypeScript 6 থেকে এটি নিজে নিজে ধরে না।

**৪. `tsc main.ts` দেওয়া।** পাশে `tsconfig.json` থাকলে এখন এটি error। শুধু `npx tsc`, সে নিজেই সব ফাইল পায়।

## পাঁচ লাইনে সারাংশ

1. `tsc` পরীক্ষক, `node` চালক।
2. TypeScript প্রতি project-এ `-D` দিয়ে।
3. `strict: true` সবসময়।
4. Import-এ `.ts` আর `type`।
5. চুপ থাকা মানে পাশ।

## নিজেকে যাচাই করুন

**১. VS Code-এ কি TypeScript আলাদা install লাগে?**

::: details উত্তর
Editor-এর নিজেরটি আছে। তবে project-এর version-ই ব্যবহার করতে বলুন: "TypeScript: Select TypeScript Version"।
:::

**২. Browser-এর app হলে?**

::: details উত্তর
Vite নিন: `npm create vite@latest`, আর template-এ TypeScript বাছুন। সেখানে tsconfig একটু আলাদা, সে নিজেই বানিয়ে দেয়।
:::

**৩. JavaScript ফাইল বানাতে চাইলে?**

::: details উত্তর
`noEmit` সরিয়ে `outDir` ও `rootDir` দিন। [Tooling](./tooling)-এ দেখব।
:::

## হাতে-কলমে

উপরের project-টি সত্যি বানান। তারপর `price("coffee")` লিখে `npx tsc` চালান। কী লেখা আসে?

::: details সমাধান
```ts
const menu = { tea: 15, biscuit: 10 };

function price(item: keyof typeof menu) {
  return menu[item];
}
price("coffee");
```

```text [tsc]
main.ts(6,7): error TS2345: Argument of type '"coffee"' is not assignable to parameter of type '"biscuit" | "tea"'.
```
কোন কোন নাম চলবে, তাও বলে দিয়েছে।
:::

## রিভিশন

- `tsc` আর `node`-এর কাজের পার্থক্য?
- `npm install -g typescript` কেন নয়?
- Type import করতে কী লিখতে হয়?
