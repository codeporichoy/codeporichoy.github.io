# ১৫. Enum, আর তার ভালো বিকল্প

> **এই অধ্যায় শেষে পারবেন:** পুরোনো কোডের `enum` পড়তে, আর নতুন কোডে তার চেয়ে হালকা কিছু লিখতে।
>
> **আগে জানা দরকার:** [Union ও `as const`](./unions)

## গল্প দিয়ে শুরু

পুরোনো দিনের বোতামওয়ালা ফোন। কাজ করে, দাদু এখনো চালান, নষ্টও নয়। কিন্তু আজ দোকানে গেলে আপনি সেটি কিনবেন না। `enum` ঠিক তাই: ২০১২ সালে দারুণ ছিল, এখন হালকা উপায় আছে। তবু **চিনতে** হবে, কারণ দাদুর ফোন সবখানে।

## সহজ করে ভাবুন: নামের তালিকা, দুই রকম

| | `enum` | `as const` object |
| --- | --- | --- |
| JavaScript-এ আছে? | না, TypeScript নিজের কোড বানায় | হ্যাঁ, সাধারণ object |
| Node সরাসরি চালায়? | না | হ্যাঁ |
| `"done"` লিখলে চলে? | না, `Status.Done` লিখতেই হবে | চলে |

## কোডে দেখি

### ১. `enum` দেখতে কেমন

```ts [enum.ts]
// @erasableSyntaxOnly: false
export enum Status {
  Waiting = "waiting",
  Done = "done",
}
export enum Size { Small, Medium, Large }
```

প্রথমটি string enum, দ্বিতীয়টিতে মান নেই, তাই ০, ১, ২। (উপরের `// @...` লাইনটি বলছে, শুধু এই ব্লকে tsconfig-এর ওই setting-টি বন্ধ। Playground-ও এই লেখা বোঝে।)

```ts
// @erasableSyntaxOnly: false
import { Size, Status } from "./enum.ts";

const a: Status = Status.Done;
const b: Status = "done";
const c: Size = Size.Large;
const d: Size = 9;
```

```text [tsc]
main.ts(5,7): error TS2322: Type '"done"' is not assignable to type 'Status'.
main.ts(7,7): error TS2322: Type '9' is not assignable to type 'Size'.
```

`"done"` মান হুবহু এক, তবু মানা। এই কড়াকড়ি কারও ভালো লাগে, কারও বিরক্ত।

### ২. কেন এখন কম লেখে

- Type মুছলেই JavaScript হয় না, `enum`-এর জন্য **আসল কোড বানাতে** হয়। তাই Node সরাসরি চালায় না।
- সংখ্যার enum ছাপালে `2`, log পড়ে কিছু বোঝা যায় না। মাঝে একটি যোগ করলে পুরোনো জমা ডেটার মানে বদলে যায়!
- TypeScript-এর নিজের `erasableSyntaxOnly` setting `enum` বন্ধ রাখে।

### ৩. বিকল্প ১: শুধু union

বেশিরভাগ সময় এটুকুই যথেষ্ট:

```ts
type Status = "waiting" | "cooking" | "done";
const status: Status = "done";
console.log(status);
```

```text [আউটপুট]
done
```

### ৪. বিকল্প ২: `as const` object

নামের তালিকাও চাই, ঘুরে দেখতেও চাই:

```ts
const Status = {
  Waiting: "waiting",
  Cooking: "cooking",
  Done: "done",
} as const;
type Status = (typeof Status)[keyof typeof Status];
//   ^? "cooking" | "done" | "waiting"

function show(status: Status) {
  return status === Status.Done ? "ready!" : `still ${status}`;
}
console.log(show(Status.Done), show("cooking"));
console.log(Object.values(Status));
```

```text [আউটপুট]
ready! still cooking
[ 'waiting', 'cooking', 'done' ]
```

একই নামে একটি মান ও একটি type, দুজন আলাদা জগতে থাকে বলে ঝগড়া নেই। `Status.Done` লিখুন বা `"done"`, দুটিই চলে।

### ৫. প্রতিটির সাথে বাড়তি তথ্য

```ts
const statusInfo = {
  waiting: { label: "অপেক্ষায়", color: "gray" },
  cooking: { label: "রান্না হচ্ছে", color: "orange" },
  done: { label: "তৈরি", color: "green" },
} as const;
type Status = keyof typeof statusInfo;
//   ^? "cooking" | "done" | "waiting"
const label = (s: Status) => statusInfo[s].label;
console.log(label("cooking"));
```

```text [আউটপুট]
রান্না হচ্ছে
```

এক জায়গায় লেখা, সেখান থেকেই type। নতুন অবস্থা যোগ মানে একটি লাইন।

## বলুন তো, কী ছাপবে?

Database-এ পুরোনো order-এ `size: 1` জমা (`Medium`)। কেউ enum-টি বদলে `{ Small, Regular, Medium, Large }` করল। এখন পুরোনো order-টি কী দেখাবে?

::: details উত্তর দেখুন
`Regular`! সংখ্যা ১ এখন অন্যজনের। TypeScript কিছুই বলবে না, কারণ জমা ডেটা সে দেখে না। তাই জমা রাখার জিনিসে সবসময় **লেখা** (`"medium"`)।
:::

## সাধারণ ভুল

**১. `const enum`।** কোড থেকে উধাও হয়ে যায় ঠিকই, কিন্তু ফাইল আলাদা আলাদা বানানো হাতিয়ারে (Vite, esbuild) ঝামেলা করে।

**২. `Object.values(Size)` সংখ্যার enum-এ।** নাম আর সংখ্যা দুটিই আসে, ৬টি! String enum বা `as const`-এ এই সমস্যা নেই।

**৩. পুরোনো project-এর সব `enum` একদিনে বদলানো।** কাজ করলে থাক। নতুনগুলোতে `as const`।

## পাঁচ লাইনে সারাংশ

1. `enum` চিনুন, নতুন কোডে কম লিখুন।
2. বেশিরভাগে শুধু union।
3. তালিকাও চাইলে `as const` object।
4. জমা ডেটায় লেখা, সংখ্যা নয়।
5. একই নামে মান ও type চলে।

## নিজেকে যাচাই করুন

**১. Angular বা NestJS-এ `enum` দেখি?**

::: details উত্তর
হ্যাঁ, সেখানে চলতি রীতি, আর তাদের build `enum` সামলায়। Team-এর নিয়ম মানুন।
:::

**২. `enum` কি উঠে যাবে?**

::: details উত্তর
ঘোষণা নেই। তবে নতুন JavaScript-এর সাথে মেলা (type মুছলেই চলে) দিকটিই TypeScript এগোচ্ছে।
:::

**৩. Union-এ autocomplete পাব?**

::: details উত্তর
পাবেন, `"` লিখলেই।
:::

## হাতে-কলমে

`Role` বানান `as const` দিয়ে: admin, editor, viewer; সাথে প্রত্যেকের `canEdit`। `canEdit(role)` লিখুন।

::: details সমাধান
```ts
const roles = {
  admin: { canEdit: true },
  editor: { canEdit: true },
  viewer: { canEdit: false },
} as const;
type Role = keyof typeof roles;

const canEdit = (role: Role) => roles[role].canEdit;
console.log(canEdit("editor"), canEdit("viewer"));
```

```text [আউটপুট]
true false
```
:::

## রিভিশন

- Node `enum` সরাসরি চালায় না কেন?
- `(typeof Status)[keyof typeof Status]` ভেঙে বলুন?
- সংখ্যার enum জমা রাখার বিপদ?
