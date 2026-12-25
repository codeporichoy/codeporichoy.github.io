# ২৭. keyof, typeof ও Indexed Access: তিন চাবি

> **এই অধ্যায় শেষে পারবেন:** চালু কোড থেকে type তুলে নিতে, যাতে একই জিনিস দুবার লিখতে না হয়।
>
> **আগে জানা দরকার:** [Utility type](./utility-types), [`as const`](./unions)

## গল্প দিয়ে শুরু

বিয়ের দাওয়াতের তালিকা দুই জায়গায়: মায়ের খাতায়, আর বাবার phone-এ। দুদিন পর দুটি আর মেলে না। কোনটি ঠিক? কেউ জানে না। **একটি তালিকাই আসল**, অন্যটি তার ছবি হোক, এই অধ্যায়ের সবটুকু এটিই।

## সহজ করে ভাবুন: ছবি তোলা, ড্রয়ার গোনা, ড্রয়ার খোলা

| লেখা | কাজ |
| --- | --- |
| `typeof x` | মান `x`-এর type-এর **ছবি** |
| `keyof T` | T-র ড্রয়ারের **নামগুলো** |
| `T["name"]` | ওই ড্রয়ারে **কী থাকে** |

## কোডে দেখি

### ১. `typeof`: মান থেকে type

```ts
const settings = { shop: "Rina Tea", tables: 8, open: true };
type Settings = typeof settings;
//   ^? { shop: string; tables: number; open: boolean; }

function save(s: Settings) {
  return Object.keys(s).length;
}
console.log(save({ ...settings, tables: 10 }));
console.log(typeof settings);
```

```text [আউটপুট]
3
object
```

একই শব্দ, দুই জগৎ! Type-এর জায়গায় (`type X = typeof ...`) পুরো গঠন, আর সাধারণ কোডে (শেষ লাইন) শুধু `"object"`।

### ২. `keyof`: নামগুলো

```ts
const prices = { tea: 15, cake: 40, bun: 10 };
type Item = keyof typeof prices;
//   ^? "bun" | "cake" | "tea"

const priceOf = (item: Item) => prices[item];
priceOf("tea");
priceOf("coffee");
```

```text [tsc]
main.ts(7,9): error TS2345: Argument of type '"coffee"' is not assignable to parameter of type '"bun" | "cake" | "tea"'.
```

`keyof typeof prices` পড়ুন ডান থেকে: `prices`-এর ছবি তোলো, তার নামগুলো দাও। `prices`-এ `coffee` যোগ করলেই লাল দাগ উধাও, আর কোথাও হাত দিতে হয় না।

### ৩. `T["name"]`: ভেতরে কী

```ts
type Order = {
  id: number;
  customer: { name: string; phone?: string };
  lines: { item: string; count: number }[];
};
type Customer = Order["customer"];
//   ^? { name: string; phone?: string; }
type Line = Order["lines"][number];
//   ^? { item: string; count: number; }
type IdOrLines = Order["id" | "lines"];
//   ^? number | { item: string; count: number; }[]
const line: Line = { item: "tea", count: 2 };
console.log(line);
```

```text [আউটপুট]
{ item: 'tea', count: 2 }
```

`[number]` মানে "তালিকার যেকোনো একটি"। Library যদি শুধু বড় type-টি দেয়, ভেতরের টুকরো এভাবেই পাবেন।

### ৪. তিনটি একসাথে

```ts
const roles = {
  admin: ["read", "write", "delete"],
  editor: ["read", "write"],
  viewer: ["read"],
} as const;

type Role = keyof typeof roles;
//   ^? "admin" | "editor" | "viewer"
type Permission = (typeof roles)[Role][number];
//   ^? "delete" | "read" | "write"

function can(role: Role, permission: Permission): boolean {
  const allowed: readonly Permission[] = roles[role];
  return allowed.includes(permission);
}
console.log(can("editor", "write"), can("viewer", "delete"));
```

```text [আউটপুট]
true false
```

একটিমাত্র object, তা থেকে দুটি type আর একটি নিরাপদ function। নতুন role মানে এক লাইন।

### ৫. `Object.keys` কেন `string[]`

```ts
const prices = { tea: 15, cake: 40 };
const keys = Object.keys(prices);
//    ^? string[]

for (const [item, price] of Object.entries(prices)) console.log(item, price);

const names = ["tea", "cake"] as const;
for (const name of names) console.log(prices[name]);
```

```text [আউটপুট]
tea 15
cake 40
15
40
```

Type-এর বাইরে বাড়তি ঘর থাকতে পারে, তাই TypeScript সৎ থাকে। ঘুরতে `Object.entries`, আর নামের নিশ্চিত তালিকা চাইলে নিজেই `as const` তালিকা রাখুন।

## বলুন তো, `K` কী কী?

```ts
type Box = { a: string; b: number };
type K = keyof Box;
const k: K = "c";
type V = Box[K];
const v: V = true;
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(3,7): error TS2322: Type '"c"' is not assignable to type 'keyof Box'.
main.ts(5,7): error TS2322: Type 'boolean' is not assignable to type 'V'.
```

`K` হলো `"a" | "b"`, তাই `"c"` চলে না। `Box[K]` মানে **সব** ঘরের type মিলিয়ে `string | number`, তাই `true`-ও নয়।
:::

## সাধারণ ভুল

**১. `keyof prices`।** `prices` মান, type নয়। `keyof typeof prices`।

**২. `as const` ভুলে `(typeof list)[number]`।** পাবেন ঢিলা `string`।

**৩. `Order.customer`।** Type-এ ফোঁটা নয়, `Order["customer"]`।

## পাঁচ লাইনে সারাংশ

1. `typeof` মানের ছবি।
2. `keyof` ঘরের নাম।
3. `T["x"]` ঘরের ভেতর।
4. `[number]` তালিকার একটি।
5. একটি আসল, বাকি তার ছবি।

## নিজেকে যাচাই করুন

**১. `T["x"]`-এর `"x"` কি variable হতে পারে?**

::: details উত্তর
Type হতে হবে: `T[K]`, বা `T[typeof key]` (`key` যদি `const` হয়)।
:::

**২. `keyof any` কী?**

::: details উত্তর
চাবি হতে পারে এমন সবকিছু: `string | number | symbol`। নাম দিয়ে লিখলে `PropertyKey`।
:::

**৩. Class-এ `typeof`?**

::: details উত্তর
`typeof Account` হলো ছাঁচটির (constructor) type, `Account` হলো তৈরি জিনিসের।
:::

## হাতে-কলমে

`messages = { en: { hi: "Hello", bye: "Bye" }, bn: { hi: "হ্যালো", bye: "বিদায়" } }` থেকে `Lang` ও `Key` type তুলে `t(lang, key)` লিখুন।

::: details সমাধান
```ts
const messages = {
  en: { hi: "Hello", bye: "Bye" },
  bn: { hi: "হ্যালো", bye: "বিদায়" },
} as const;

type Lang = keyof typeof messages;
type Key = keyof (typeof messages)[Lang];
//   ^? "bye" | "hi"
const t = (lang: Lang, key: Key) => messages[lang][key];
console.log(t("bn", "hi"), t("en", "bye"));
```

```text [আউটপুট]
হ্যালো Bye
```
:::

## রিভিশন

- `typeof`-এর দুই জগৎ কী কী?
- `Order["lines"][number]` পড়ুন?
- `Object.keys` কেন সৎভাবে `string[]`?
