# ৩৭. Lint, Format, Build ও CI

> **এই অধ্যায় শেষে পারবেন:** এমন project সাজাতে যেখানে সাধারণ ভুল **যন্ত্র** ধরে, আর মানুষ শুধু আসল কথা বলে।
>
> **আগে জানা দরকার:** [tsconfig](./tsconfig), [Async](./async)

## গল্প দিয়ে শুরু

চালের দোকানে তিনটি চালুনি। প্রথমটি পাথর আটকায়, দ্বিতীয়টি তুষ, তৃতীয়টি ভাঙা দানা। একটি চালুনি দিয়ে সব হয় না, আবার একই জিনিস দুবার চাললেও সময় নষ্ট। TypeScript প্রথম চালুনি। বাকি দুটি আজ।

## সহজ করে ভাবুন: কে কী করে

| যন্ত্র | প্রশ্ন |
| --- | --- |
| `tsc` | Type মেলে? |
| Linter (ESLint, Oxlint) | অভ্যাসটি কি বিপজ্জনক? |
| Formatter (Prettier) | দেখতে একরকম? |
| Bundler (Vite, tsdown) | পাঠানোর মতো ছোট প্যাকেট? |

## কোডে দেখি

### ১. যে ভুল `tsc` ধরে না

```ts [চালাবেন না]
async function save() { return 1; }
save();
```

`tsc` খুশি। কিন্তু `await` নেই: save ব্যর্থ হলে কেউ জানবে না, এমনকি process-ও পড়ে যেতে পারে। Linter বলে:

```text
main.ts
  2:1  error  Promises must be awaited, end with a call to .catch, end with a
              call to .then with a rejection handler or be explicitly marked as
              ignored with the `void` operator  @typescript-eslint/no-floating-promises
```

**এই একটি নিয়মের জন্যই** TypeScript project-এ linter রাখা উচিত।

### ২. ESLint বসানো

typescript-eslint এখনো TypeScript 6-এর ভেতরের API ব্যবহার করে, 7 দিলে npm install-ই আটকে যায় (`ERESOLVE`)। TypeScript দলের নিজের পরামর্শ: দুটিই রাখুন, নাম ভাগ করে:

```json
{
  "devDependencies": {
    "@typescript/native": "npm:typescript@^7.1.2",
    "typescript": "npm:@typescript/typescript6@^6.0.2",
    "@eslint/js": "^10.0.0",
    "eslint": "^10.17.0",
    "typescript-eslint": "^8.77.0"
  }
}
```

এতে `npx tsc` হলো দ্রুত 7, আর ESLint চুপচাপ 6 ব্যবহার করে। typescript-eslint যেদিন 7 মানবে, সেদিন সাধারণ `typescript`-এ ফিরবেন।

`eslint.config.js`:

```js [চালাবেন না]
import eslint from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["dist", "eslint.config.js"] },
  eslint.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  { languageOptions: { parserOptions: { projectService: true } } },
);
```

`TypeChecked` অংশটিই জরুরি: ওটি ছাড়া `no-floating-promises` চলে না। এটি `any` ছড়িয়ে পড়াও ধরে (`no-unsafe-assignment`, `no-unsafe-member-access`)।

### ৩. বিকল্প: Oxlint

ESLint-এর চেয়ে বহুগুণ দ্রুত, আর type-সহ নিয়মে TypeScript 7-ই ব্যবহার করে, তাই alias লাগে না:

```bash [চালাবেন না]
npm install -D oxlint oxlint-tsgolint
npx oxlint --type-aware
```

```text
main.ts:2:1: warning typescript(no-floating-promises): Promises must be awaited, add void operator to ignore.
```

নতুন ছোট project-এ এটি দিয়ে শুরু করুন। Framework-এর বিশেষ plugin লাগলে ESLint।

### ৪. Format নিয়ে তর্ক শেষ

```bash [চালাবেন না]
npm install -D prettier
npx prettier --write .
```

Tab না space, এই আলোচনায় জীবনের এক মিনিটও দেবেন না। Biome (`npx @biomejs/biome check --write`) format আর সাধারণ lint একসাথে করে।

### ৫. চালানো আর build

| কাজ | যন্ত্র |
| --- | --- |
| Node script বা server | `node main.ts`, কিছু লাগে না |
| `enum`, decorator, JSX আছে | `npx tsx main.ts` |
| Website | Vite |
| npm library | `tsc` বা `tsdown` |

```bash [চালাবেন না]
npx tsdown src/index.ts --dts
```

**এরা কেউ type দেখে না।** Vite, tsx, tsdown, Node: সবাই type ছেঁটে ফেলে। তাই `tsc` আলাদা করে চালাতেই হয়।

### ৬. সব এক সুতোয়

`package.json`:

```json
{
  "scripts": {
    "dev": "node --watch src/main.ts",
    "check": "tsc",
    "lint": "eslint .",
    "format": "prettier --write .",
    "test": "node --test"
  }
}
```

`.github/workflows/ci.yml`:

```yaml
name: ci
on: [push, pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm run check
      - run: npm run lint
      - run: npx prettier --check .
      - run: npm test
```

CI-র বিস্তারিত [Git বইয়ে](/git/)।

## বলুন তো, কোনটি ধরবে: `tsc`, linter, না test?

১. `if (user = null)`
২. `price.toFixd(2)`
৩. ছাড় ১০% হওয়ার কথা, হচ্ছে ১%

::: details উত্তর দেখুন
১. Linter (`no-cond-assign`); `user`-এর type-এ `null` না থাকলে `tsc`-ও। ২. `tsc`। ৩. শুধু test। তিন চালুনি, তিন রকম পাথর।
:::

## সাধারণ ভুল

**১. "Vite build হলো, মানে type ঠিক"।** Vite type দেখেই না।

**২. প্রতিটি নিয়ম চালু করে ৩০০ সতর্কতা।** কেউ পড়ে না। `recommendedTypeChecked` দিয়ে শুরু।

**৩. `// eslint-disable` কারণ ছাড়া।** পাশে `-- কেন` লিখুন।

**৪. Linter দিয়ে format।** আলাদা কাজ, আলাদা যন্ত্র।

## পাঁচ লাইনে সারাংশ

1. `tsc` type, linter অভ্যাস, test মান।
2. `no-floating-promises` চাই-ই।
3. Format যন্ত্রের হাতে।
4. Build যন্ত্র type দেখে না।
5. CI-তে সবগুলো।

## নিজেকে যাচাই করুন

**১. Commit-এর আগেই চালাতে?**

::: details উত্তর
Git hook ([Git বইয়ে](/git/)), শুধু বদলানো ফাইলে, যাতে দুই সেকেন্ডে শেষ হয়।
:::

**২. Promise ইচ্ছা করেই না অপেক্ষা করলে?**

::: details উত্তর
`void save()`, আর ভেতরে `.catch`।
:::

**৩. Bundler কি server-এ লাগে?**

::: details উত্তর
সাধারণত না। Node সরাসরি চালান।
:::

## হাতে-কলমে

নতুন একটি folder-এ `tsc`, Oxlint আর Prettier বসান। ওপরের `save()`-এর কোড রেখে তিনটি আলাদা চালান: কে কী বলে?

::: details সমাধান
```bash [চালাবেন না]
npm init -y && npm pkg set type=module
npm install -D typescript @types/node oxlint oxlint-tsgolint prettier
npx tsc                    # চুপ
npx oxlint --type-aware    # no-floating-promises
npx prettier --check .     # Code style issues found
```
(`tsconfig.json` লাগবে, [setup](./setup) থেকে নিন।)
:::

## রিভিশন

- কোন linter নিয়মটি সবচেয়ে জরুরি, কেন?
- `TypeChecked` ছাড়া কী হারান?
- কোন কোন যন্ত্র type না দেখেই কোড চালায়?
