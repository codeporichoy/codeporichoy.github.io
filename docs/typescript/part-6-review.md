# 🛠 Part 6: Project ও Revision

এখন শুধু কোড নয়, কোডের চারপাশের কারখানাটিও আপনার।

## প্রজেক্ট: একটি ছোট library, শুরু থেকে শেষ

`taka-format` নামে একটি package বানান:

1. `src/index.ts`-এ `taka(1200)` → `"1,200 taka"`, আর উল্টো `parseTaka("1,200 taka")` → `1200` (ভুল হলে `undefined`)
2. Test: শূন্য, হাজার, দশমিক, ভুল লেখা
3. `tsc` দিয়ে `dist/`-এ JavaScript ও `.d.ts`
4. `npm pack --dry-run` দিয়ে দেখুন কী কী যাচ্ছে

::: details একটি সমাধান
`src/index.ts`:

```ts [index.ts]
/** 1200 -> "1,200 taka" */
export function taka(amount: number): string {
  return `${amount.toLocaleString("en-US")} taka`;
}

/** "1,200 taka" -> 1200, or undefined if the text is not an amount */
export function parseTaka(text: string): number | undefined {
  const match = /^(-?[\d,]+(?:\.\d+)?) taka$/.exec(text.trim());
  if (!match?.[1]) return undefined;
  return Number(match[1].replaceAll(",", ""));
}
```

Test-এর মূল অংশ:

```ts
import assert from "node:assert/strict";
import { parseTaka, taka } from "./index.ts";

for (const amount of [0, 15, 1200, 1234567, 99.5, -40]) {
  assert.equal(parseTaka(taka(amount)), amount);
}
for (const bad of ["", "taka", "12 dollar", "x12 taka"]) assert.equal(parseTaka(bad), undefined);
console.log(taka(1234567), "| all ok");
```

```text [আউটপুট]
1,234,567 taka | all ok
```

`package.json`:

```json
{
  "name": "taka-format",
  "version": "1.0.0",
  "type": "module",
  "files": ["dist"],
  "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "test": "node --test",
    "prepack": "npm test && npm run build"
  },
  "devDependencies": { "@types/node": "^26.6.12", "typescript": "^7.1.2" }
}
```

`tsconfig.build.json`:

```json
{
  "compilerOptions": {
    "module": "nodenext",
    "target": "es2024",
    "types": [],
    "rootDir": "src",
    "outDir": "dist",
    "declaration": true,
    "rewriteRelativeImportExtensions": true
  },
  "include": ["src"],
  "exclude": ["src/**/*.test.ts"]
}
```

"গিয়ে আবার ফিরে আসা" (`parseTaka(taka(x)) === x`) এক লাইনে অনেক test-এর কাজ করে।
:::

## মিশ্র প্রশ্ন

**১. `@types/node` আছে, তবু `process` চেনে না। কেন?**

::: details উত্তর
`"types": ["node"]` নেই। ([tsconfig](./tsconfig))
:::

**২. ২০০ ফাইলের JavaScript project। প্রথম দিন কী করবেন?**

::: details উত্তর
`allowJs`, দু-একটি ফাইলে `// @ts-check`, আর নতুন ফাইল `.ts`। ([JS থেকে TS](./js-to-ts))
:::

**৩. `declare const x: number` লিখলে `x` তৈরি হয়?**

::: details উত্তর
না, শুধু কথা দেওয়া হয়। ([.d.ts](./declaration-files))
:::

**৪. Vite build সবুজ। Type কি ঠিক?**

::: details উত্তর
জানা যায় না, Vite type দেখে না। `tsc` চালান। ([Tooling](./tooling))
:::

**৫. NestJS-এর decorator নতুন, না পুরোনো ধরনের?**

::: details উত্তর
পুরোনো, `experimentalDecorators` লাগে। ([Decorator](./decorators))
:::
