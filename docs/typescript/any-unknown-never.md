# ১৩. any, unknown ও never

> **এই অধ্যায় শেষে পারবেন:** "জানি না"-কে নিরাপদে সামলাতে, আর `any` দেখলে কেন ভ্রু কুঁচকাতে হয় তা বোঝাতে।
>
> **আগে জানা দরকার:** [Narrowing](./narrowing)

## গল্প দিয়ে শুরু

Customs-এ তিনটি বাক্স। প্রথমটির গায়ে লেখা **"যা খুশি, খুলবেন না"**, দারোয়ান হাত নেড়ে ছেড়ে দিল। দ্বিতীয়টিতে **"কী আছে জানি না"**, দারোয়ান বলল আগে খুলে দেখান। তৃতীয়টি **"এখানে কখনো কিছু আসে না"** লেখা একটি বন্ধ গেট। তিনটির নাম `any`, `unknown`, `never`।

## সহজ করে ভাবুন: তিনটি বাক্স

| Type | কী ঢোকে | কী করা যায় |
| --- | --- | --- |
| `any` | সব | **সব**, কেউ দেখে না |
| `unknown` | সব | কিছুই না, আগে দেখতে হবে |
| `never` | কিছুই না | এখানে পৌঁছানোই অসম্ভব |

## কোডে দেখি

### ১. `any`: পাহারা তুলে নেওয়া

```ts
const data: any = JSON.parse('{"name":"Rina"}');
const length = data.nmae;
//    ^? any
console.log(length);
data.address.city;
```

```text [আউটপুট]
undefined
TypeError: Cannot read properties of undefined (reading 'city')
```

`tsc` একটিও শব্দ করেনি। `nmae` বানান ভুল, তারপর `address` নেই, তবু চুপ। আর `any` **ছড়ায়**: `data` থেকে যা নেবেন সেটিও `any`।

### ২. `unknown`: আগে দেখাও

```ts
const data: unknown = JSON.parse('{"name":"Rina"}');
data.name;
const s: string = data;
```

```text [tsc]
main.ts(2,1): error TS18046: 'data' is of type 'unknown'.
main.ts(3,7): error TS2322: Type 'unknown' is not assignable to type 'string'.
```

একই জিনিস, এবার সাবধান। দেখে নিলেই দরজা খোলে:

```ts
const data: unknown = JSON.parse('{"name":"Rina"}');
if (typeof data === "object" && data !== null && "name" in data) {
  console.log(data.name);
  //               ^? unknown
}
```

```text [আউটপুট]
Rina
```

বাইরের জিনিসে (JSON, `catch`, অন্যের library) `unknown` লিখুন। নিয়মিত কাজে হাতে না লিখে [Zod](./runtime-validation)।

### ৩. যেখানে `any` চুপিচুপি ঢোকে

```ts
const parsed = JSON.parse("5");
//    ^? any
const res = await new Response("{}").json();
//    ^? any
const anyList: any[] = [];
const x = anyList[0];
//    ^? any
console.log(parsed, res, x);
```

```text [আউটপুট]
5 {} undefined
```

`JSON.parse` আর `any[]` চুপচাপ `any` দেয়। প্রথম লাইনেই `: unknown` লিখে আটকে দিন। (`Response`-এর উত্তর কী type, তা নির্ভর করে কোন type package আছে তার উপর।)

### ৪. `never`: পৌঁছানো অসম্ভব

```ts
function fail(message: string): never {
  throw new Error(message);
}
function price(item: "tea" | "cake"): number {
  if (item === "tea") return 15;
  if (item === "cake") return 40;
  return fail(`unknown item: ${item}`);
  //                           ^? never
}
console.log(price("cake"));

type Nothing = string & number;
//   ^? never
```

```text [আউটপুট]
40
```

`fail` কখনো ফেরে না। দুটি সম্ভাবনাই শেষ, তাই তৃতীয় লাইনে `item` হলো `never`। আবার "একই সাথে string ও number" কিছু হয় না, সেটিও `never`।

### ৫. `any` ধীরে ধীরে সরানো

পুরোনো কোডে একবারে হয় না। এই ক্রমে:

1. `any` → `unknown` করুন, লাল দাগগুলোই আপনার কাজের তালিকা
2. ঢোকার জায়গায় একবার যাচাই, তারপর আসল type
3. Lint-এর `no-explicit-any` চালু ([Tooling](./tooling)), নতুনটি আর ঢুকবে না

## বলুন তো, আউটপুট কী?

```ts
function show(x: unknown) {
  if (x) return x.length;
  return "nothing";
}
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(2,19): error TS2339: Property 'length' does not exist on type '{}'.
```

`if (x)` শুধু বলে "`null` বা `undefined` নয়" (error-এ যার নাম `{}`), **কী** তা বলে না। `unknown`-কে নামাতে লাগে `typeof`, `Array.isArray`, `instanceof` বা `in`। শুধু ছাপাতে চাইলে `String(x)`, সেটি সব নেয়।
:::

## সাধারণ ভুল

**১. "এখন `any`, পরে ঠিক করব"।** পরে আসে না। `unknown` লিখতে একই সময় লাগে।

**২. `Record<string, any>`।** `Record<string, unknown>`।

**৩. `never[]` দেখে ঘাবড়ানো।** খালি array-র type জানা না গেলে আসে। শুরুতেই `const list: string[] = []`।

## পাঁচ লাইনে সারাংশ

1. `any`: পাহারা নেই, আর ছড়ায়।
2. `unknown`: আগে দেখাও।
3. `never`: এখানে কিছু আসে না।
4. বাইরের জিনিস মানেই `unknown`।
5. `JSON.parse` চুপিচুপি `any` দেয়।

## নিজেকে যাচাই করুন

**১. কখনো কি `any` ঠিক?**

::: details উত্তর
খুব কম: কিছু generic type-এর শর্তে (`(...args: any[]) => unknown`)। সাথে comment-এ কারণ।
:::

**২. `object` আর `unknown`?**

::: details উত্তর
`object` মানে "সংখ্যা বা লেখা নয় এমন কিছু"। `unknown` মানে একদম যেকোনো কিছু।
:::

**৩. `void` আর `never`?**

::: details উত্তর
`void` ফেরে, কিছু না নিয়ে। `never` ফেরেই না।
:::

## হাতে-কলমে

`safeLength(x: unknown): number` লিখুন: string বা array হলে length, নইলে 0।

::: details সমাধান
```ts
function safeLength(x: unknown): number {
  if (typeof x === "string" || Array.isArray(x)) return x.length;
  return 0;
}
console.log(safeLength("tea"), safeLength([1, 2]), safeLength(null));
```

```text [আউটপুট]
3 2 0
```
:::

## রিভিশন

- `any` আর `unknown` দুটিই সব নেয়, পার্থক্য কোথায়?
- `never` কোথায় কোথায় দেখলেন?
- `any` সরানোর তিন ধাপ?
