# ৩৩. tsconfig: কোন Setting কী করে

> **এই অধ্যায় শেষে পারবেন:** নিজের project-এর `tsconfig.json`-এর প্রতিটি লাইন কেন আছে তা বলতে, আর internet থেকে পুরোনো setting কপি করা থামাতে।
>
> **আগে জানা দরকার:** [Install ও প্রথম Project](./setup), [Module](./modules-and-namespaces)

## গল্প দিয়ে শুরু

নতুন বাসায় switchboard-এ ১২টি switch, কোনোটিতে নাম নেই। আগের ভাড়াটে বলে গেছে, "সব এমনই থাক, হাত দিও না।" এক বছর ধরে বারান্দার বাতি দিনরাত জ্বলছে। আজ একটি একটি করে টিপে **নাম লিখে** ফেলব।

## সহজ করে ভাবুন: চারটি প্রশ্ন

সব setting চারটি প্রশ্নের উত্তর:

| প্রশ্ন | Setting |
| --- | --- |
| কোথায় চলবে? | `target`, `lib`, `module`, `types` |
| কতটা কড়া? | `strict`, `noUnchecked...`, `exact...` |
| কী বের হবে? | `noEmit`, `outDir`, `rootDir`, `declaration`, `sourceMap` |
| কোন ফাইল? | `include`, `exclude`, `files`, `extends` |

## কোডে দেখি

### ১. কোথায় চলবে

- **`target`**: কোন যুগের JavaScript বের হবে। কোনো library-ছাড়া `noEmit` project-এও কাজে লাগে, কারণ এটিই ঠিক করে কোন built-in-গুলো চেনা।
- **`lib`**: চেনা built-in-এর তালিকা নিজে দিলে। Browser হলে `["esnext", "dom"]`, শুধু server হলে `["esnext"]`।
- **`module`**: Node হলে `nodenext`, Vite জাতীয় bundler হলে `esnext`-এর সাথে `"moduleResolution": "bundler"`।
- **`types`**: কোন `@types/...` সবখানে চেনা থাকবে। এখন শুরুতে **খালি**, তাই Node-এ `["node"]` লিখতে হয়।

`lib` ভুল হলে:

```ts
// @lib: es2022
const cups = [3, 1, 2];
console.log(cups.toSorted());
```

```text [tsc]
main.ts(3,18): error TS2550: Property 'toSorted' does not exist on type 'number[]'. Do you need to change your target library? Try changing the 'lib' compiler option to 'es2023' or later.
```

Method আছে (২০২৩-এ এসেছে), কিন্তু TypeScript-কে বলেছি ২০২২-এর জগতে আছি।

### ২. কতটা কড়া: `strict` আর তার বাইরে

`strict` এখন **শুরু থেকেই চালু**, লিখতেও হয় না। এর ভেতরে আছে `noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictPropertyInitialization`, `useUnknownInCatchVariables` ইত্যাদি। কিছু ভালো switch এর বাইরে, নিজে দিতে হয়:

**`noUncheckedIndexedAccess`**: তালিকা থেকে তোলা জিনিস নাও থাকতে পারে।

```ts
const items = ["tea", "cake"];
const third = items[2];
third.toUpperCase();
```

```text [tsc]
main.ts(3,1): error TS18048: 'third' is possibly 'undefined'.
```

**`noImplicitReturns`**: এক পথে কিছু ফেরত দিতে ভুলে গেছেন।

```ts
// @noImplicitReturns: true
function price(item: string): number | undefined {
  if (item === "tea") return 15;
  console.log("unknown item");
}
```

```text [tsc]
main.ts(2,31): error TS7030: Not all code paths return a value.
```

**`noFallthroughCasesInSwitch`**: `break` ভুলেছেন।

```ts
// @noFallthroughCasesInSwitch: true
function open(day: string) {
  switch (day) {
    case "fri":
      console.log("closed");
    default:
      console.log("open");
  }
}
```

```text [tsc]
main.ts(4,5): error TS7029: Fallthrough case in switch.
```

**`noImplicitOverride`**: ওপরের method বদলাচ্ছেন, না নতুন বানাচ্ছেন?

```ts
// @noImplicitOverride: true
class Shop {
  greet() {}
}
class TeaShop extends Shop {
  greet() {}
}
```

```text [tsc]
main.ts(6,3): error TS4114: This member must have an 'override' modifier because it overrides a member in the base class 'Shop'.
```

অব্যবহৃত variable ধরা (`noUnusedLocals`) editor আর [lint](./tooling)-এর হাতে ছাড়ুন, নইলে লেখার মাঝপথেই লাল দাগ।

### ৩. কী বের হবে

দুই রকম project:

- **কেউ একজন আগেই `.ts` চালায়** (Node, tsx, Vite): `"noEmit": true`। TypeScript শুধু পরীক্ষক।
- **`tsc` নিজেই JavaScript বানায়** (library, পুরোনো Node):

```json
{
  "compilerOptions": {
    "module": "nodenext",
    "target": "es2024",
    "types": ["node"],
    "rootDir": "src",
    "outDir": "dist",
    "declaration": true,
    "sourceMap": true,
    "rewriteRelativeImportExtensions": true
  },
  "include": ["src"]
}
```

- `rewriteRelativeImportExtensions`: কোডে `"./price.ts"` লেখেন, বের হওয়া ফাইলে হয় `"./price.js"`
- `declaration`: অন্যের জন্য `.d.ts` ([পরে](./declaration-files))
- `sourceMap`: error-এর লাইন নম্বর আসল `.ts`-এর

`rootDir`-এর default এখন tsconfig-এর folder। তাই `src`-এর কথা না বললে ফাইল যায় `dist/src/index.js`-এ!

### ৪. কোন ফাইল, আর ভাগাভাগি

```json
{
  "extends": "./tsconfig.base.json",
  "compilerOptions": { "types": ["node"] },
  "include": ["src"],
  "exclude": ["src/**/*.old.ts"]
}
```

`extends` মানে "ওটি নাও, তার ওপর এই বদল"। তৈরি ভিত্তিও আছে: `@tsconfig/node24`, `@tsconfig/strictest`।

`"@/price"` জাতীয় ছোট import চাইলে TypeScript-এর `paths` নয়, `package.json`-এর `imports`, কারণ সেটি **Node নিজেও** বোঝে:

```json
{
  "imports": { "#lib/*": "./src/lib/*" }
}
```

```ts [চালাবেন না]
import { bill } from "#lib/price.ts";
```

### ৫. কিছু অদ্ভুত হলে

```bash [চালাবেন না]
npx tsc --showConfig      # সব মিলিয়ে শেষমেশ কী দাঁড়াল
npx tsc --listFilesOnly   # কোন কোন ফাইল দেখছে
npx tsc --explainFiles    # আর কেন দেখছে
```

## পুরোনো লেখায় যা দেখবেন, এখন যা নেই

| পুরোনো | এখন |
| --- | --- |
| `"target": "es5"` | নেই। সবচেয়ে পুরোনো `es2015` |
| `"moduleResolution": "node"` | নেই। `nodenext` বা `bundler` |
| `"module": "amd"`, `"umd"`, `"system"` | নেই |
| `"baseUrl": "."` | নেই। `paths`-এ `./` দিয়ে পুরো পথ, বা `imports` |
| `"outFile"` | নেই। Bundler-এর কাজ |
| `"esModuleInterop": true` | লিখতে হয় না, সবসময় চালু |
| `"strict": true` | লিখতে হয় না, লিখলে ক্ষতিও নেই |

## বলুন তো, কোন setting নেই?

Node project। `import fs from "node:fs"` লিখতেই লাল: "Cannot find name 'node:fs'..."। `@types/node` install করা **আছে**। কী বাদ?

::: details উত্তর দেখুন
`"types": ["node"]`। TypeScript 6 থেকে `types` শুরুতে খালি, install থাকলেই আর নিজে নিজে ধরে না।
:::

## সাধারণ ভুল

**১. Blog থেকে ৪০ লাইনের tsconfig কপি।** অর্ধেক default, কিছু মুছে গেছে। `npx tsc --init` দিয়ে শুরু করুন।

**২. Error কমাতে `strict: false`।** ধোঁয়া দেখে alarm খোলা। এক এক ফাইল ধরে সারান ([JS থেকে TS](./js-to-ts))।

**৩. `skipLibCheck: false`।** অন্যের `.d.ts`-এর ভুল আপনার ঘাড়ে, আর build ধীর। `true` রাখুন।

## পাঁচ লাইনে সারাংশ

1. চার প্রশ্ন: কোথায়, কত কড়া, কী বের, কোন ফাইল।
2. `strict` এখন নিজে থেকেই চালু।
3. তার বাইরের চারটি switch-ও দিন।
4. Node চালালে `noEmit`, library হলে `outDir`।
5. সন্দেহে `--showConfig`।

## নিজেকে যাচাই করুন

**১. `target` আর `lib`-এর পার্থক্য?**

::: details উত্তর
`target` লেখার ধরন (syntax), `lib` চেনা জিনিসের তালিকা। `lib` না দিলে `target` থেকে আসে।
:::

**২. `isolatedModules` কেন?**

::: details উত্তর
Node, esbuild প্রতিটি ফাইল একা একা বদলায়। একা বদলানো যায় না এমন কোড আগেই ধরে।
:::

**৩. `include` না দিলে?**

::: details উত্তর
পাশের ও ভেতরের সব `.ts` ফাইল, `node_modules` আর `outDir` বাদে।
:::

## হাতে-কলমে

তিনটি tsconfig-এর নকশা দিন: সবার জন্য একটি ভিত্তি, একটি Node API-র, একটি browser-এর।

::: details সমাধান
```json
{
  "compilerOptions": {
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "verbatimModuleSyntax": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "noEmit": true
  }
}
```
ওপরেরটি `tsconfig.base.json`। API:
```json
{
  "extends": "../tsconfig.base.json",
  "compilerOptions": {
    "module": "nodenext",
    "lib": ["esnext"],
    "types": ["node"],
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true
  }
}
```
Browser:
```json
{
  "extends": "../tsconfig.base.json",
  "compilerOptions": {
    "module": "esnext",
    "moduleResolution": "bundler",
    "lib": ["esnext", "dom"],
    "types": ["vite/client"],
    "jsx": "react-jsx"
  }
}
```
API-তে `dom` নেই, তাই ভুলে `document` লিখলেই ধরা।
:::

## রিভিশন

- চারটি প্রশ্ন কী কী?
- `strict`-এর বাইরের কোন চারটি switch ভালো?
- `rootDir` না দিলে কী হয়?
