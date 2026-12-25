# ১৬. as, satisfies ও !: কখন TypeScript-কে থামাবেন

> **এই অধ্যায় শেষে পারবেন:** `as`-এর বদলে `satisfies` চিনতে, আর যেখানে সত্যিই `as` লাগে সেখানে নিরাপদে লিখতে।
>
> **আগে জানা দরকার:** [any ও unknown](./any-unknown-never)

## গল্প দিয়ে শুরু

পরীক্ষার হলে গার্ড বললেন, "ব্যাগ দেখাও।" একজন ব্যাগ **খুলে দেখাল**। আরেকজন বলল, "স্যার, আমি জানি ব্যাগে কিছু নেই, বিশ্বাস করুন।" গার্ড দুজনকেই ঢুকতে দিলেন। দ্বিতীয়জন সত্যি বলছে কি না, জানা যাবে বিপদ হলে। `satisfies` ব্যাগ খোলে। `as` বলে, "বিশ্বাস করুন"।

## সহজ করে ভাবুন: তিনটি কথা

| লেখা | মানে |
| --- | --- |
| `x satisfies T` | মিলিয়ে দেখো, আমার খুঁটিনাটি রেখো |
| `const x: T` | মিলিয়ে দেখো, এখন থেকে এটি শুধু `T` |
| `x as T` | দেখতে হবে না, আমি বলছি এটি `T` |

## কোডে দেখি

### ১. `as` কী লুকায়

```ts
type Item = { name: string; price: number };

const item = {} as Item;
console.log(item.price);
console.log(item.name.toUpperCase());
```

```text [আউটপুট]
undefined
TypeError: Cannot read properties of undefined (reading 'toUpperCase')
```

`tsc` চুপ, program শেষ লাইনে ভেঙে পড়ল। `{}`-কে `Item` বললেই সে `Item` হয় না।

একেবারে অসম্ভব হলে সে আটকায়, কিন্তু জোর করলে তাও মানে:

```ts
const a = "15" as number;
const b = "15" as unknown as number;
//    ^? number
```

```text [tsc]
main.ts(1,11): error TS2352: Conversion of type 'string' to type 'number' may be a mistake because neither type sufficiently overlaps with the other. If this was intentional, convert the expression to 'unknown' first.
```

`as unknown as` দেখলেই থামুন। প্রায় সবসময় অন্য উপায় আছে।

### ২. `satisfies`: দুটিই পাওয়া

```ts
type Color = string | [number, number, number];

const plain: Record<string, Color> = { red: "#f00", green: [0, 255, 0] };
plain["red"].toUpperCase();

const smart = { red: "#f00", green: [0, 255, 0] } satisfies Record<string, Color>;
smart.red.toUpperCase();
smart.green.map((n) => n / 255);
smart.blue;
```

```text [tsc]
main.ts(4,1): error TS2532: Object is possibly 'undefined'.
main.ts(4,14): error TS2339: Property 'toUpperCase' does not exist on type 'Color'.
  Property 'toUpperCase' does not exist on type '[number, number, number]'.
main.ts(9,7): error TS2339: Property 'blue' does not exist on type '{ red: string; green: [number, number, number]; }'.
```

- `plain`-কে `Color` বলায় TypeScript ভুলে গেছে কোনটি লেখা, কোনটি তালিকা।
- `smart`-এ মেলানোও হলো, আবার `red` যে লেখা তাও মনে আছে। আর `blue` নেই, সেটিও ধরল।

Setting, রঙের তালিকা, route-এর তালিকা: এসবে `satisfies` সেরা।

```ts
type Route = { path: string; auth?: boolean };
const routes = {
  home: { path: "/" },
  admin: { path: "/admin", auht: true },
} satisfies Record<string, Route>;
```

```text [tsc]
main.ts(4,28): error TS2353: Object literal may only specify known properties, and 'auht' does not exist in type 'Route'.
```

### ৩. `as const` আলাদা জিনিস

```ts
const config = { port: 3000, mode: "dev" } as const;
//    ^? { readonly port: 3000; readonly mode: "dev"; }
const list = ["a", "b"] as const satisfies readonly string[];
//    ^? readonly ["a", "b"]
console.log(config.port, list.length);
```

```text [আউটপুট]
3000 2
```

নামে `as`, কিন্তু এতে মিথ্যা নেই: শুধু বলে "এর কিছু বদলাবে না"। শেষ লাইনে দুটি একসাথে: ঠিক মানগুলো মনে রাখো, আর মিলিয়েও দেখো।

### ৪. যেখানে `as` ঠিক আছে

যখন আপনি সত্যিই compiler-এর চেয়ে বেশি জানেন, আর **পরীক্ষা ঠিক পাশেই**:

```ts
type Status = "open" | "closed";
const statuses: readonly string[] = ["open", "closed"];

function parseStatus(text: string): Status {
  if (!statuses.includes(text)) throw new Error(`bad status: ${text}`);
  return text as Status;
}
console.log(parseStatus("open"));
```

```text [আউটপুট]
open
```

`includes`-এর পরে আমরা জানি, TypeScript জানে না। `as` থাকল **একটি** জায়গায়, পাহারা-সহ। বাকি কোড নিশ্চিন্ত।

Browser-এ `document.querySelector("#name") as HTMLInputElement`-ও চলতি, তবে [ভালো উপায় আছে](./dom)।

### ৫. `@ts-expect-error`

```ts
// @ts-expect-error: the library type is wrong, fixed in the next release
const n: number = "5";
console.log(n);
```

```text [আউটপুট]
5
```

`as any`-র চেয়ে ভালো: কারণ লেখা থাকে, আর ভুলটি ঠিক হলে TypeScript নিজেই বলে "এটি আর লাগছে না"।

## বলুন তো, আউটপুট কী?

```ts
const user = { name: "Rina", age: "20" } as { name: string; age: number };
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(1,14): error TS2352: Conversion of type '{ name: string; age: string; }' to type '{ name: string; age: number; }' may be a mistake because neither type sufficiently overlaps with the other. If this was intentional, convert the expression to 'unknown' first.
  Types of property 'age' are incompatible.
    Type 'string' is not comparable to type 'number'.
```

`as` সব মানে না: `string` আর `number`-এ একটুও মিল নেই বলে আটকাল। কিন্তু `{ name: "Rina" } as { name: string; age: number }` **মেনে নিত**, ঘর কম থাকলেও। ওটিই সবচেয়ে বেশি লুকানো ভুল।
:::

## সাধারণ ভুল

**১. `fetch(...).json() as User[]`।** Server বদলালে টেরও পাবেন না। [যাচাই করুন](./runtime-validation)।

**২. `<number>x` লেখা।** `as`-এর পুরোনো রূপ, `.tsx`-এ চলে না।

**৩. `satisfies` দিলে type নির্দিষ্ট হয়ে গেল ভাবা।** সে শুধু মেলায়। Export-এ অন্যদের জন্য `: T` লেখাই ভালো।

## পাঁচ লাইনে সারাংশ

1. `satisfies` ব্যাগ খুলে দেখে।
2. `as` বলে বিশ্বাস করুন।
3. Setting আর তালিকায় `satisfies`।
4. `as` থাকলে পাশে পরীক্ষা।
5. `as unknown as` মানে থামুন।

## নিজেকে যাচাই করুন

**১. `: T` আর `satisfies T` একসাথে?**

::: details উত্তর
পারেন, তবে লাভ নেই, `: T`-ই জেতে।
:::

**২. Test-এ `as` লিখি, সমস্যা?**

::: details উত্তর
কম। নকল ডেটায় দরকার হয়, তবু আগে একটি `makeUser({ ... })` helper ভাবুন।
:::

**৩. `!` আর `as` কি এক জাতের?**

::: details উত্তর
হ্যাঁ, `x!` মানে "`undefined` নয়, বিশ্বাস করুন"। ([null](./null-safety))
:::

## হাতে-কলমে

তিনটি plan-এর তালিকা লিখুন (`free`, `pro`, `team`; প্রতিটিতে `price: number`, `users: number | "unlimited"`) যাতে বানান ভুল ধরা পড়ে, আবার `plans.pro.users.toFixed()`-ও চলে।

::: details সমাধান
```ts
type Plan = { price: number; users: number | "unlimited" };
const plans = {
  free: { price: 0, users: 1 },
  pro: { price: 500, users: 5 },
  team: { price: 2000, users: "unlimited" },
} satisfies Record<string, Plan>;

type PlanName = keyof typeof plans;
//   ^? "free" | "pro" | "team"
console.log(plans.pro.users.toFixed(), plans.team.users.toUpperCase());
```

```text [আউটপুট]
5 UNLIMITED
```
:::

## রিভিশন

- `: T`, `satisfies T`, `as T`: তিনটির পার্থক্য?
- `as` কখন মেনে নেওয়া যায়?
- `@ts-expect-error` কেন `as any`-র চেয়ে ভালো?
