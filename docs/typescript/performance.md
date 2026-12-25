# ৩৯. বড় Project: Compiler-কে দ্রুত রাখা

> **এই অধ্যায় শেষে পারবেন:** `tsc` বা editor ধীর হলে আন্দাজ না করে মেপে কারণ বের করতে, আর compiler দিয়ে নিজের ছোট যন্ত্র বানাতে।
>
> **আগে জানা দরকার:** [tsconfig](./tsconfig), [Conditional Type](./conditional-types)

## গল্প দিয়ে শুরু

রান্নাঘরে খাবার দেরিতে আসছে। মালিক বলল, "আরও রাঁধুনি রাখো।" নতুন রাঁধুনি এলো, দেরি একই। পরে কেউ ঘড়ি ধরে দেখল: রান্না ৫ মিনিট, কিন্তু প্রতিবার **ভাঁড়ার থেকে আলু আনতে** ১৫ মিনিট। আগে মাপুন।

## সহজ করে ভাবুন: কোথায় সময় যায়

১. ফাইল পড়া ও ভাঙা (parse) ২. type মেলানো (check) ৩. লেখা (emit)। TypeScript 7 এগুলো একসাথে, কয়েকটি হাতে করে। তাই একই কোড আগের চেয়ে প্রায় ৮ থেকে ১২ গুণ দ্রুত। **প্রথম কাজ: 7-এ উঠুন।**

## কোডে দেখি

### ১. মাপা

```bash [চালাবেন না]
npx tsc --extendedDiagnostics
```

```text
Files:             219
Lines:          119523
Types:           78749
Instantiations: 101357
Memory used:    83604K
Config time:    0.001s
Parse time:     0.052s
Bind time:      0.021s
Check time:     0.282s
Total time:     0.359s
```

এটি **ছয় লাইনের** একটি ফাইলের ফল! এক লাখ লাইনের প্রায় সবই `lib` আর `@types/node`। তাই:

- **`Files` অবাক করা বেশি?** `--explainFiles` দিয়ে দেখুন কে টেনে আনছে
- **`Check time` বেশি?** ভারী type আছে
- **`Instantiations` লাখ থেকে কোটিতে?** কোনো generic ঘুরছে

### ২. সহজ জয়

| করুন | কেন |
| --- | --- |
| `"skipLibCheck": true` | অন্যের `.d.ts` বারবার পরীক্ষা নয় |
| `"types": ["node"]` | শুধু যা লাগে |
| `"incremental": true` | আগেরবারের হিসাব মনে রাখে |
| Import-এ বিশাল "সব একসাথে" ফাইল নয় | একটি নামের জন্য হাজার ফাইল আসে |
| `npx tsc --watch` | শুধু বদলটুকু |

Core বেশি থাকলে `--checkers 8` (বেশি memory লাগে)। CI-র মেশিন ছোট হলে `--checkers 1` বা `2`।

### ৩. ভারী type চেনা ও হালকা করা

**ফেরতের type লিখুন**, বিশেষ করে `export` করা function-এ। TypeScript-কে আর ভেতর খুঁড়তে হয় না, আর error-ও ঠিক জায়গায় আসে।

**`&`-এর চেয়ে `interface extends`**: নাম দিয়ে মনে রাখে, বারবার জোড়ে না।

```ts
interface Person {
  name: string;
}
interface Staff extends Person {
  salary: number;
}
const rina: Staff = { name: "Rina", salary: 900 };
console.log(rina.name);
```

```text [আউটপুট]
Rina
```

**বড় union-এর গুণ নয়।** ২০০ × ২০০ নামের template literal মানে চল্লিশ হাজার type।

কোন type দায়ী বের করতে:

```bash [চালাবেন না]
npx tsc --generateTrace trace
```

ফলটি Chrome-এর `about:tracing` বা Perfetto-তে খুললে কোন ফাইলে কত সময় দেখা যায়।

### ৪. ভাগ করা: project references

একটি repo-তে `shared`, `api`, `web`? প্রতিটির নিজের tsconfig, আর কে কার ওপর নির্ভর করে তা লেখা:

```json
{
  "compilerOptions": { "composite": true, "outDir": "../dist/api", "module": "nodenext" },
  "references": [{ "path": "../shared" }],
  "include": ["."]
}
```

```bash [চালাবেন না]
npx tsc --build
```

`shared` আগে, তারপর `api`। দ্বিতীয়বার কিছু না বদলালে "up to date" বলে ছেড়ে দেয়। একাধিক project একসাথে করতে `--builders 4`। তবে TypeScript 7-এ অনেকের আর এই ভাগ **লাগেই না**, আগে মেপে দেখুন।

### ৫. Compiler দিয়ে নিজের যন্ত্র

TypeScript 7.1-এ নতুন API এসেছে। কোডে কত জায়গায় `any` আছে গুনি:

```ts [sample.ts]
export function read(text: string): any {
  return JSON.parse(text);
}
export const list: any[] = [];
```

```ts
import { API } from "typescript/sync";
import { SyntaxKind, type Node } from "typescript/ast";

using api = new API();
const { fileNames, options } = api.parseCommandLine(["--noEmit", "sample.ts"]);
using program = api.createProgram(fileNames, options);

let count = 0;
function visit(node: Node): void {
  if (node.kind === SyntaxKind.AnyKeyword) count++;
  node.forEachChild(visit);
}
const file = program.getSourceFile("sample.ts");
if (file) visit(file);
console.log(`any: ${count}, errors: ${program.getSemanticDiagnostics().length}`);
```

```text [আউটপুট]
any: 2, errors: 0
```

`using` মানে কাজ শেষে নিজে বন্ধ হবে ([Error Handling](./error-handling))। পুরোনো লেখার `import ts from "typescript"` ও `ts.createProgram` আলাদা, পুরোনো API, 7-এ নেই।

এই বইয়ের প্রতিটি কোড ঠিক এই API দিয়েই পরীক্ষা করা।

## বলুন তো, কোনটি আগে করবেন?

Editor ধীর। `Files: 9,400`, `Check time: 1.1s`, `Parse time: 6.8s`। (ক) generic সহজ করা (খ) কোন ফাইল আসছে দেখা?

::: details উত্তর দেখুন
**(খ)**। Check তো দ্রুতই, সময় যাচ্ছে ফাইল পড়ায়। `--explainFiles` দিন: হয়তো `include`-এ `dist` ঢুকে গেছে, বা একটি icon library পুরোটা আসছে।
:::

## সাধারণ ভুল

**১. না মেপে `noCheck: true`।** Type দেখাই বন্ধ! তাহলে TypeScript কেন?

**২. গতির জন্য type মোছা।** আগে মাপুন, একটি-দুটি type-ই সাধারণত দায়ী।

**৩. App ধীর হলে type-কে দোষ।** চলার সময় type নেই। Type শুধু **build** ধীর করে।

## পাঁচ লাইনে সারাংশ

1. আগে `--extendedDiagnostics`।
2. Files বেশি, না Check বেশি?
3. `skipLibCheck`, `types`, `incremental`।
4. `export`-এ ফেরতের type লিখুন।
5. 7.1-এর API দিয়ে নিজের যন্ত্র।

## নিজেকে যাচাই করুন

**১. Type লিখলে app কি দ্রুত হয়?**

::: details উত্তর
না, ধীরও না। চলার আগেই সব মুছে যায়।
:::

**২. `isolatedDeclarations` কী?**

::: details উত্তর
`export`-এর type নিজে লিখতে বাধ্য করে, তাই অন্য যন্ত্র `tsc` ছাড়াই `.d.ts` বানাতে পারে।
:::

**৩. Editor-এর TypeScript আর project-এর আলাদা হলে?**

::: details উত্তর
VS Code-এ "TypeScript: Select TypeScript Version" থেকে workspace-এরটি নিন।
:::

## হাতে-কলমে

ওপরের যন্ত্রটি বদলে `as` কতবার আছে গুনুন (`as const` বাদে)।

::: details সমাধান
```ts [casts.ts]
const a = "15" as unknown;
const b = ["tea"] as const;
export const c = a as string;
export { b };
```
```ts
import { API } from "typescript/sync";
import { isAsExpression, isConstTypeReference } from "typescript/ast/is";
import type { Node } from "typescript/ast";

using api = new API();
const { fileNames, options } = api.parseCommandLine(["--noEmit", "casts.ts"]);
using program = api.createProgram(fileNames, options);
let count = 0;
function visit(node: Node): void {
  if (isAsExpression(node) && !isConstTypeReference(node.type)) count++;
  node.forEachChild(visit);
}
const file = program.getSourceFile("casts.ts");
if (file) visit(file);
console.log(`as: ${count}`);
```

```text [আউটপুট]
as: 2
```
:::

## রিভিশন

- কোন flag দিয়ে মাপা শুরু?
- Files বেশি হলে কী, Check বেশি হলে কী?
- Type কি app-এর গতি বদলায়?
