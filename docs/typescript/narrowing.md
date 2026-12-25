# ১০. Narrowing: প্রশ্ন করে নিশ্চিত হওয়া

> **এই অধ্যায় শেষে পারবেন:** "এটি বা ওটি"-কে প্রশ্ন করে একটিতে নামিয়ে আনতে, আর লাল দাগ ছাড়াই নিরাপদ কোড লিখতে।
>
> **আগে জানা দরকার:** [Union](./unions)

## গল্প দিয়ে শুরু

দরজায় টোকা। কে? বন্ধু হতে পারে, delivery হতে পারে। দরজার ফুটো দিয়ে **একবার দেখলেন**: হাতে বাক্স। এখন আপনি নিশ্চিত, টাকা বের করলেন। না দেখে টাকা হাতে দরজা খুললে বন্ধু হাসত। Narrowing হলো সেই ফুটোয় চোখ রাখা।

## সহজ করে ভাবুন: ছাঁকনি

প্রতিটি `if` একটি ছাঁকনি। TypeScript আপনার সাথে সাথে পড়ে, আর হিসাব রাখে এই লাইনে আর কী কী বাকি থাকতে পারে।

```mermaid
graph TD
    A["id: string | number"] --> B{"typeof id === 'string'"}
    B -- "হ্যাঁ" --> C["id: string"]
    B -- "না" --> D["id: number"]
```

## কোডে দেখি

### ১. `typeof`

```ts
function show(id: string | number) {
  if (typeof id === "string") {
    return id.toUpperCase();
    //     ^? string
  }
  return id.toFixed(1);
  //     ^? number
}
console.log(show("a-12"), show(7));
```

```text [আউটপুট]
A-12 7.0
```

নতুন কোনো syntax নয়, সাধারণ JavaScript-এর `if`। TypeScript সেটি **বুঝে** নেয়।

### ২. আছে কি নেই

```ts
type User = { name: string; phone?: string };

function call(user: User | undefined) {
  if (!user) return "nobody";
  if (!user.phone) return `${user.name} has no phone`;
  return `calling ${user.phone}`;
}
console.log(call(undefined), "|", call({ name: "Rina" }), "|", call({ name: "Mitu", phone: "017" }));
```

```text [আউটপুট]
nobody | Rina has no phone | calling 017
```

এই ধরনটির নাম **early return**: সমস্যাগুলো আগে বিদায় করুন, নিচে শুধু আনন্দের পথ।

### ৩. `in`, `instanceof`, `Array.isArray`

```ts
type Cash = { amount: number };
type Card = { amount: number; last4: string };

function receipt(pay: Cash | Card) {
  return "last4" in pay ? `card ${pay.last4}` : `cash ${pay.amount}`;
}
function count(x: string | string[]) {
  return Array.isArray(x) ? x.length : 1;
}
function when(x: Date | string) {
  return x instanceof Date ? x.getFullYear() : x.slice(0, 4);
}
console.log(receipt({ amount: 50, last4: "1234" }), count(["a", "b"]), when("2026-12-25"));
```

```text [আউটপুট]
card 1234 2 2026
```

`instanceof` শুধু class-এর জিনিসে (`Date`, `Error`, নিজের class)। `type` দিয়ে লেখা জিনিসে চলে না, কারণ চলার সময় `type` নেই।

### ৪. নিজের প্রশ্ন: `x is Type`

```ts
type Item = { name: string; price: number };

function isItem(x: unknown): x is Item {
  return typeof x === "object" && x !== null
    && "name" in x && typeof x.name === "string"
    && "price" in x && typeof x.price === "number";
}

const raw: unknown[] = [{ name: "tea", price: 15 }, { name: "cake" }, null, 5];
const items = raw.filter(isItem);
//    ^? Item[]
console.log(items);
```

```text [আউটপুট]
[ { name: 'tea', price: 15 } ]
```

`x is Item` মানে "`true` ফেরত দিলে ধরে নাও এটি `Item`"। **এখানে TypeScript আপনার কথা বিশ্বাস করে**, তাই ভেতরের পরীক্ষায় ফাঁকি দেবেন না।

ছোট পরীক্ষায় সেটি লিখতেও হয় না, সে নিজে বোঝে:

```ts
const isLong = (s: string | null) => s !== null && s.length > 3;
const words = ["tea", null, "coffee"];
const found = words.filter((w) => w !== null);
//    ^? string[]
console.log(found, words.map(isLong));
```

```text [আউটপুট]
[ 'tea', 'coffee' ] [ false, false, true ]
```

### ৫. কোথায় হারিয়ে যায়

```ts
let name: string | undefined = "Rina" as string | undefined;
if (name) {
  setTimeout(() => {
    name.toUpperCase();
  }, 10);
}
name = undefined;
```

```text [tsc]
main.ts(4,5): error TS18048: 'name' is possibly 'undefined'.
```

`if` পাশ করেছিল, কিন্তু callback চলে **পরে**, ততক্ষণে `name` বদলে গেছে। TypeScript ঠিক ধরেছে। `const` হলে এই ভয় নেই:

```ts
const name = "Rina" as string | undefined;
if (name) {
  setTimeout(() => console.log(name.toUpperCase()), 10);
}
```

```text [আউটপুট]
RINA
```

## বলুন তো, আউটপুট কী?

```ts
function half(n: number | undefined) {
  if (!n) return "no number";
  return n / 2;
}
console.log(half(10), half(undefined), half(0));
```

::: details উত্তর দেখুন
```text [আউটপুট]
5 no number no number
```

`half(0)` বলল "no number"! `!n` শূন্য আর `""`-কেও "নেই" ভাবে। Type ঠিক, তাই TypeScript চুপ। সংখ্যা ও লেখায় লিখুন `n === undefined`।
:::

## সাধারণ ভুল

**১. `typeof x === "object"`-এ থেমে যাওয়া।** `typeof null`-ও `"object"`! সাথে `x !== null`।

**২. `typeof x === "array"`।** এমন কিছু নেই, `"object"` আসে। `Array.isArray(x)`।

**৩. `if` না লিখে `as`।** `if` চলার সময় সত্যিই পরীক্ষা করে, `as` শুধু মুখের কথা।

## পাঁচ লাইনে সারাংশ

1. `if` লিখলে TypeScript সাথে পড়ে।
2. `typeof`, `in`, `instanceof`, `===`।
3. সমস্যা আগে বিদায়: early return।
4. `x is T` মানে আপনার প্রতিশ্রুতি।
5. শূন্য আর `""`-এ `!x` ফাঁদ।

## নিজেকে যাচাই করুন

**১. `switch`-ও কি narrowing করে?**

::: details উত্তর
করে। [পরের অধ্যায়ে](./discriminated-unions) সেটিই আসল অস্ত্র।
:::

**২. একই পরীক্ষা অনেক জায়গায়?**

::: details উত্তর
একটি `isItem` function বানান, বা যাচাই করে ঠিক type ফেরত দিন।
:::

**৩. `asserts x is T` কী?**

::: details উত্তর
`if`-এর বদলে: পরীক্ষায় না মিললে function error ছোড়ে, আর পরের লাইন থেকে type নিশ্চিত।
:::

## হাতে-কলমে

`total(x: number | string | number[])` লিখুন: সংখ্যা হলে সেটিই, লেখা হলে সংখ্যা বানিয়ে, array হলে যোগফল।

::: details সমাধান
```ts
function total(x: number | string | number[]): number {
  if (typeof x === "number") return x;
  if (typeof x === "string") return Number(x);
  return x.reduce((a, b) => a + b, 0);
}
console.log(total(5), total("12"), total([1, 2, 3]));
```

```text [আউটপুট]
5 12 6
```
শেষ লাইনে কোনো `if` লাগেনি: দুটি বাদ গেলে বাকি থাকে শুধু array।
:::

## রিভিশন

- পাঁচ রকম প্রশ্ন (narrowing) কী কী?
- `x is Item`-এ ঝুঁকি কোথায়?
- Callback-এর ভেতরে narrowing হারায় কেন?
