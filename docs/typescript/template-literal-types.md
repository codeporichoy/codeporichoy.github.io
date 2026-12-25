# ৩০. Template Literal Type: লেখারও ছাঁচ

> **এই অধ্যায় শেষে পারবেন:** "`/users/` দিয়ে শুরু", "`px` দিয়ে শেষ" জাতীয় নিয়ম type-এ লিখতে, আর লেখা থেকে টুকরো তুলতে।
>
> **আগে জানা দরকার:** [Conditional type](./conditional-types), [Union](./unions)

## গল্প দিয়ে শুরু

গাড়ির নম্বর: "ঢাকা মেট্রো-গ ১২-৩৪৫৬"। যে কেউ দেখে বলবে "ঢাকা ১২" কোনো নম্বর নয়, কারণ **ছাঁচ** জানা: শহর, শ্রেণি, দুটি সংখ্যা। `string` বলে যেকোনো লেখা। Template literal type বলে এই ছাঁচের লেখা।

## সহজ করে ভাবুন: শূন্যস্থান পূরণ

`` `${City}-${number}` ``: ঠিক JavaScript-এর template-এর মতো, শুধু ফাঁকা জায়গায় মান নয়, **type**।

## কোডে দেখি

### ১. ছাঁচ

```ts
type Px = `${number}px`;
type Path = `/${string}`;

const a: Px = "12px";
const b: Px = "12";
const c: Path = "/users/7";
const d: Path = "users/7";
```

```text [tsc]
main.ts(5,7): error TS2322: Type '"12"' is not assignable to type '`${number}px`'.
main.ts(7,7): error TS2322: Type '"users/7"' is not assignable to type '`/${string}`'.
```

### ২. Union দিলে সব মিশ্রণ

```ts
type Size = "sm" | "lg";
type Color = "green" | "red";
type ButtonClass = `btn-${Size}-${Color}`;
//   ^? "btn-lg-green" | "btn-lg-red" | "btn-sm-green" | "btn-sm-red"
const cls: ButtonClass = "btn-lg-green";
console.log(cls);
```

```text [আউটপুট]
btn-lg-green
```

২ × ২ = ৪টি নাম, নিজে তৈরি, editor-এ সাজেশনসহ। সাবধান: ৫০ × ৫০ × ৫০ দিলে compiler হাঁপিয়ে যাবে।

### ৩. লেখা বদলানোর চার হাতিয়ার

```ts
type A = Uppercase<"tea">;
//   ^? "TEA"
type B = Capitalize<"paid">;
//   ^? "Paid"
type EventName<T extends string> = `on${Capitalize<T>}`;
type C = EventName<"paid" | "sent">;
//   ^? "onPaid" | "onSent"
```

### ৪. লেখা থেকে টুকরো তোলা

`infer` এখানেও চলে:

```ts
type Params<P extends string> = P extends `${string}:${infer Name}/${infer Rest}`
  ? Name | Params<`/${Rest}`>
  : P extends `${string}:${infer Name}` ? Name : never;

type A = Params<"/shops/:shopId/items/:itemId">;
//   ^? "itemId" | "shopId"

function link<const P extends string>(path: P, params: Record<Params<P>, string | number>): string {
  return path.replace(/:(\w+)/g, (_, name: string) => String((params as Record<string, unknown>)[name]));
}
console.log(link("/shops/:shopId/items/:itemId", { shopId: 7, itemId: "tea" }));
```

```text [আউটপুট]
/shops/7/items/tea
```

ঠিকানার ভেতরের `:shopId` থেকে TypeScript নিজেই জেনেছে কী কী দিতে হবে। একটি ভুললে:

```ts
type Params<P extends string> = P extends `${string}:${infer Name}/${infer Rest}`
  ? Name | Params<`/${Rest}`>
  : P extends `${string}:${infer Name}` ? Name : never;
declare function link<const P extends string>(path: P, params: Record<Params<P>, string | number>): string;

link("/shops/:shopId/items/:itemId", { shopId: 7 });
```

```text [tsc]
main.ts(6,38): error TS2741: Property 'itemId' is missing in type '{ shopId: number; }' but required in type 'Record<"itemId" | "shopId", string | number>'.
```

Router library-গুলো (Hono, TanStack Router) ঠিক এই কৌশলে চলে।

### ৫. কিছু নাম সাজেশনে, বাকিও চলে

```ts
type Color = "green" | "red" | (string & {});
const a: Color = "green";
const b: Color = "#07382c";
console.log(a, b);
```

```text [আউটপুট]
green #07382c
```

শুধু `"green" | "red" | string` লিখলে পুরোটা `string` হয়ে সাজেশন হারায়। `(string & {})` একটি পরিচিত কৌশল যা দুটিই রাখে।

## বলুন তো, কয়টি চলবে?

```ts
type Time = `${number}:${number}`;
const a: Time = "10:30";
const b: Time = "99:99";
const c: Time = "10-30";
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(4,7): error TS2322: Type '"10-30"' is not assignable to type '`${number}:${number}`'.
```

`"99:99"`-ও চলে গেল! ছাঁচ শুধু **গঠন** দেখে, মানে বোঝে না। ঘণ্টা ২৪-এর কম কি না, তা চলার সময় যাচাই।
:::

## সাধারণ ভুল

**১. Regex-এর বদলি ভাবা।** Email যাচাই type দিয়ে হয় না। [Zod](./runtime-validation)।

**২. সাধারণ `string` দিয়ে ডাকা।** `` const p: Path = "/" + x `` লাল, কারণ `+`-এর ফল `string`। `` `/${x}` as const `` লিখুন।

**৩. বিশাল union-এর গুণ।** "too complex to represent"। ছাঁচ ঢিলা করুন।

## পাঁচ লাইনে সারাংশ

1. Backtick-এ type দিলে লেখার ছাঁচ।
2. Union দিলে সব মিশ্রণ।
3. `infer` লেখার টুকরো তোলে।
4. গঠন দেখে, অর্থ নয়।
5. Router-এর জাদু এটুকুই।

## নিজেকে যাচাই করুন

**১. JSON বা SQL-ও কি type দিয়ে পড়া যায়?**

::: details উত্তর
মানুষ করেছে! মজার, কিন্তু project-এ নয়: ধীর, আর error দুর্বোধ্য।
:::

**২. `` `${boolean}` `` কী?**

::: details উত্তর
`"true" | "false"`।
:::

**৩. Emoji-তে কী হয়?**

::: details উত্তর
TypeScript 7 থেকে 😀 একটি অক্ষর হিসেবেই ভাঙে, আগে দুই টুকরো হতো।
:::

## হাতে-কলমে

`Split<"a.b.c", ".">` লিখুন, যা `["a", "b", "c"]` দেয়।

::: details সমাধান
```ts
type Split<S extends string, D extends string> =
  S extends `${infer Head}${D}${infer Tail}` ? [Head, ...Split<Tail, D>] : [S];

type A = Split<"a.b.c", ".">;
//   ^? ["a", "b", "c"]
type B = Split<"tea", ".">;
//   ^? ["tea"]
const parts: A = ["a", "b", "c"];
console.log(parts);
```

```text [আউটপুট]
[ 'a', 'b', 'c' ]
```
:::

## রিভিশন

- `Px` type কোন ভুল ধরে, কোনটি ধরে না?
- `:shopId` কীভাবে বের হলো?
- `(string & {})` কেন লেখে?
