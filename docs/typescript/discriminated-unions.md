# ১১. Tag দেওয়া Union: অসম্ভব অবস্থা অসম্ভব

> **এই অধ্যায় শেষে পারবেন:** এমন type লিখতে যাতে ভুল অবস্থা **লেখাই যায় না**, আর নতুন ধরন যোগ করলে compiler নিজে মনে করায়।
>
> **আগে জানা দরকার:** [Union](./unions), [Narrowing](./narrowing)

## গল্প দিয়ে শুরু

Page-এ একই সাথে loading-এর চাকা ঘুরছে, আবার নিচে লেখা "সফল!", আবার লাল error। কীভাবে? কোডে তিনটি আলাদা ঘর: `loading: true`, `data: ...`, `error: ...`। কেউ একটি বন্ধ করতে ভুলেছে। আট রকম মিশ্রণ সম্ভব, অথচ বাস্তবে অবস্থা মাত্র তিনটি।

## সহজ করে ভাবুন: রঙিন ফাইল

অফিসে লাল ফাইল মানে অভিযোগ, সবুজ মানে অনুমোদন। **রং দেখেই** জানেন ভেতরে কোন কাগজ আছে। প্রতিটি জিনিসে একটি রং (tag) লাগিয়ে দিন, বাকিটা TypeScript বুঝে নেবে।

## কোডে দেখি

### ১. রং লাগানো

```ts
type State =
  | { status: "loading" }
  | { status: "success"; items: string[] }
  | { status: "error"; message: string };

function view(state: State): string {
  switch (state.status) {
    case "loading":
      return "please wait";
    case "success":
      return `found ${state.items.length}`;
    case "error":
      return `sorry: ${state.message}`;
  }
}
console.log(view({ status: "loading" }));
console.log(view({ status: "success", items: ["tea", "cake"] }));
console.log(view({ status: "error", message: "no internet" }));
```

```text [আউটপুট]
please wait
found 2
sorry: no internet
```

`status` হলো রং। `case "success"`-এর ভেতরে TypeScript জানে `items` আছেই, `?` বা `undefined`-এর ঝামেলা নেই।

### ২. অসম্ভব অবস্থা লেখাই যায় না

```ts
type State =
  | { status: "loading" }
  | { status: "success"; items: string[] }
  | { status: "error"; message: string };

const a: State = { status: "success" };
const b: State = { status: "loading", message: "oops" };
const show = (s: State) => s.items.length;
```

```text [tsc]
main.ts(6,7): error TS2322: Type '{ status: "success"; }' is not assignable to type 'State'.
  Property 'items' is missing in type '{ status: "success"; }' but required in type '{ status: "success"; items: string[]; }'.
main.ts(7,39): error TS2353: Object literal may only specify known properties, and 'message' does not exist in type '{ status: "loading"; }'.
main.ts(8,30): error TS2339: Property 'items' does not exist on type 'State'.
  Property 'items' does not exist on type '{ status: "loading"; }'.
```

### ৩. কেউ বাদ পড়লে জানান দাও

নতুন একটি অবস্থা যোগ হলো। কোন কোন `switch`-এ বসাতে হবে? একটি ছোট পাহারাদার রাখুন:

```ts
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number }
  | { kind: "triangle"; base: number; height: number };

function area(shape: Shape): number {
  switch (shape.kind) {
    case "circle":
      return Math.PI * shape.radius ** 2;
    case "square":
      return shape.side ** 2;
    default: {
      const forgotten: never = shape;
      throw new Error(`unknown shape: ${forgotten}`);
    }
  }
}
```

```text [tsc]
main.ts(13,13): error TS2322: Type '{ kind: "triangle"; base: number; height: number; }' is not assignable to type 'never'.
```

[`never`](./any-unknown-never) মানে "এখানে কিছু আসতেই পারে না"। কিন্তু `triangle` আসতে পারে, তাই লাল দাগ, আর **কোনটি বাদ তার নামও** লেখা। এই এক কৌশল বড় project-এ শত ভুল বাঁচায়।

### ৪. কাজ (action) বোঝাতে

```ts
type Action =
  | { type: "add"; item: string }
  | { type: "remove"; index: number }
  | { type: "clear" };

function update(cart: readonly string[], action: Action): readonly string[] {
  switch (action.type) {
    case "add":
      return [...cart, action.item];
    case "remove":
      return cart.toSpliced(action.index, 1);
    case "clear":
      return [];
  }
}
let cart: readonly string[] = [];
for (const action of [
  { type: "add", item: "tea" },
  { type: "add", item: "cake" },
  { type: "remove", index: 0 },
] satisfies Action[]) {
  cart = update(cart, action);
}
console.log(cart);
```

```text [আউটপুট]
[ 'cake' ]
```

React-এর `useReducer`, Redux, message queue: সবখানে এই একই ছাঁদ।

### ৫. রং ফাইলের ভেতর থেকে তোলা

```ts
type Event =
  | { type: "paid"; amount: number }
  | { type: "sent"; courier: string };

type Kind = Event["type"];
//   ^? "paid" | "sent"
type Paid = Extract<Event, { type: "paid" }>;
//   ^? { type: "paid"; amount: number; }
const paid: Paid = { type: "paid", amount: 50 };
console.log(paid);
```

```text [আউটপুট]
{ type: 'paid', amount: 50 }
```

## বলুন তো, কোথায় সমস্যা?

```ts
type Pay = { method: string; last4?: string; phone?: string };
function show(pay: Pay) {
  if (pay.method === "card") return pay.last4.slice(-4);
  return pay.phone;
}
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(3,37): error TS18048: 'pay.last4' is possibly 'undefined'.
```

`method: string`, তাই "card হলে last4 আছেই" কথাটি type জানে না। রং লাগান: `{ method: "card"; last4: string } | { method: "bkash"; phone: string }`। তখন `if`-এর ভেতরে `last4` নিশ্চিত, আর `"crad"` লেখাও যায় না।
:::

## সাধারণ ভুল

**১. Tag হিসেবে `string`।** রং কাজ করে শুধু literal-এ (`"card"`), বা `true`/`false`-এ।

**২. সবার ভেতরে সব ঘর `?` দিয়ে।** আবার সেই আট মিশ্রণ। আলাদা আলাদা আকৃতি লিখুন।

**৩. `default: return null`।** নতুন ধরন চুপচাপ গিলে ফেলে। `never` পাহারাদার রাখুন।

## পাঁচ লাইনে সারাংশ

1. প্রতিটি আকৃতিতে একটি literal tag।
2. Tag দেখলে বাকি ঘর নিশ্চিত।
3. ভুল অবস্থা লেখাই যায় না।
4. `default`-এ `never` পাহারাদার।
5. React, Redux, queue: একই ছাঁদ।

## নিজেকে যাচাই করুন

**১. Tag-এর নাম কী হবে?**

::: details উত্তর
`type`, `kind`, `status`: যা খুশি, তবে project জুড়ে একটিই।
:::

**২. `if` দিয়েও হয়?**

::: details উত্তর
হয়। তিনটির বেশি হলে `switch` পড়তে সহজ।
:::

**৩. ফেরতের type লেখা কেন জরুরি এখানে?**

::: details উত্তর
`: string` থাকলে একটি `case` বাদ পড়লেই "ফেরত নেই" error আসে, পাহারাদার ছাড়াই।
:::

## হাতে-কলমে

টাকা দেওয়ার তিন উপায়: cash (কত দিল), card (শেষ ৪ সংখ্যা), bKash (ফোন)। Type আর `describe(payment)` লিখুন।

::: details সমাধান
```ts
type Payment =
  | { method: "cash"; given: number }
  | { method: "card"; last4: string }
  | { method: "bkash"; phone: string };

function describe(p: Payment): string {
  switch (p.method) {
    case "cash":
      return `cash, given ${p.given}`;
    case "card":
      return `card ending ${p.last4}`;
    case "bkash":
      return `bKash from ${p.phone}`;
  }
}
console.log(describe({ method: "cash", given: 100 }));
console.log(describe({ method: "bkash", phone: "017..." }));
```

```text [আউটপুট]
cash, given 100
bKash from 017...
```
:::

## রিভিশন

- তিনটি boolean-এর বদলে কী?
- `never` পাহারাদার কী ধরে?
- Tag হওয়ার শর্ত কী?
