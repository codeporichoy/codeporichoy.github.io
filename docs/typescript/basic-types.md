# ৪. মূল Type: string, number, boolean

> **এই অধ্যায় শেষে পারবেন:** সাধারণ মানগুলোর type লিখতে, আর কখন **না লিখলেও চলে** তা বুঝতে।
>
> **আগে জানা দরকার:** [Setup](./setup)

## গল্প দিয়ে শুরু

রান্নাঘরে তিনটি একই রকম কৌটা। একটিতে লবণ, একটিতে চিনি, একটিতে সোডা। গায়ে নাম নেই। একদিন চায়ে সোডা পড়বেই। নাম লিখতে লাগে তিন সেকেন্ড। **Type হলো কৌটার গায়ের নাম।**

## সহজ করে ভাবুন: নাম লেখা কৌটা

| JavaScript-এর মান | Type |
| --- | --- |
| `"Rina"`, `` `hi` `` | `string` |
| `15`, `3.5`, `-2`, `NaN` | `number` |
| `true`, `false` | `boolean` |
| `10n` (বিশাল পূর্ণসংখ্যা) | `bigint` |
| `null`, `undefined` | `null`, `undefined` |

সব **ছোট হাতের**। পূর্ণসংখ্যা আর দশমিক আলাদা নয়, দুটিই `number`।

## কোডে দেখি

### ১. লেখা ও না-লেখা

```ts
let cups: number = 2;
let owner = "Rina";
//  ^? string
let open = true;
//  ^? boolean
cups = 5;
console.log(owner, cups, open);
```

```text [আউটপুট]
Rina 5 true
```

`owner`-এ কিছু লিখিনি, তবু TypeScript জানে। একে বলে **inference**: ডান দিক দেখে বুঝে নেওয়া। মান সাথে সাথেই দিলে type না লেখাই রীতি।

### ২. একবার যা, পরেও তা

```ts
let owner = "Rina";
owner = 5;
owner.toFixed(2);
const shout = owner.toUpperCase();
```

```text [tsc]
main.ts(2,1): error TS2322: Type 'number' is not assignable to type 'string'.
main.ts(3,7): error TS2551: Property 'toFixed' does not exist on type 'string'. Did you mean 'fixed'?
```

JavaScript-এ `owner = 5` চলত। TypeScript বলে: কৌটায় চিনি লেখা, লবণ ঢালা যাবে না। আর `string`-এ কী কী করা যায় তা সে জানে, তাই `toFixed`-ও ধরেছে।

### ৩. `const` আরও নির্দিষ্ট

```ts
let size = "small";
//  ^? string
const fixed = "small";
//    ^? "small"
const price = 15;
//    ^? 15
```

`let` পরে অন্য কিছু হতে পারে, তাই `string`। `const` কখনো বদলাবে না, তাই type হলো **ঠিক ওই মানটিই**: `"small"`। একে বলে literal type। আজ শুধু চিনে রাখুন, [অধ্যায় ৯-এ](./unions) এটিই সবচেয়ে কাজের জিনিস হবে।

### ৪. কখন লিখতেই হয়

```ts
function greet(name) {
  return "Hi " + name;
}
let later;
later = 5;
const list = [];
list.push("tea");
```

```text [tsc]
main.ts(1,16): error TS7006: Parameter 'name' implicitly has an 'any' type.
```

মান দেখে বোঝার উপায় না থাকলে লিখতে হয়। **Function-এর parameter-এ সবসময়।** (বাকি দুটি সে পরের লাইন দেখে বুঝে নিয়েছে।)

### ৫. বদলানো (convert) আর type দেওয়া আলাদা

```ts
const typed = "42";
const real = Number(typed);
console.log(typeof typed, typeof real, real + 1);
console.log(Number("tea"), Number(""), Number.parseInt("15 taka", 10));
```

```text [আউটপুট]
string number 43
NaN 0 15
```

`: number` লিখলে লেখা সংখ্যা **হয়ে যায় না**। বদলাতে `Number()`। আর `Number("")` হলো ০, `Number("tea")` হলো `NaN`, যার type-ও `number`! তাই বাইরের লেখা থেকে সংখ্যা নিলে `Number.isNaN` দেখে নিন।

## বলুন তো, আউটপুট কী?

```ts
const a = 0.1 + 0.2;
console.log(a === 0.3, a.toFixed(2) === "0.30", typeof a.toFixed(2));
```

::: details উত্তর দেখুন
```text [আউটপুট]
false true string
```

দশমিক সংখ্যা computer-এ একটু এদিক-ওদিক জমা থাকে, এটি TypeScript-এর হাতে নেই। টাকার হিসাব **পয়সায়**, পূর্ণসংখ্যা দিয়ে করুন। আর `toFixed` ফেরত দেয় `string`, সংখ্যা নয়।
:::

## সাধারণ ভুল

**১. `String`, `Number`, `Boolean` (বড় হাতের) type হিসেবে।** এগুলো অন্য জিনিস (wrapper object)। সবসময় ছোট হাতের।

**২. `const name: string = "Rina"` সবখানে।** বাড়তি শব্দ। উপরন্তু `"Rina"`-র জায়গায় ঢিলা `string` পেলেন।

**৩. `let id: any`।** কৌটার নাম মুছে ফেলা। বদলে [`unknown`](./any-unknown-never)।

## পাঁচ লাইনে সারাংশ

1. তিনটি রোজকার: string, number, boolean।
2. মান দিলে type সে নিজে বোঝে।
3. `const`-এ ঠিক মানটিই type।
4. Parameter-এ type লিখতেই হয়।
5. `: number` লেখা সংখ্যা বানায় না।

## নিজেকে যাচাই করুন

**১. `int` বা `float` নেই?**

::: details উত্তর
না, সব `number`। ৯০০৭১৯৯২৫৪৭৪০৯৯১-এর চেয়ে বড় পূর্ণসংখ্যায় `bigint`।
:::

**২. `let x;` লিখলে x-এর type কী?**

::: details উত্তর
যেখানে যা বসে, সেখানে তা। তবে পড়তে কষ্ট, শুরুতেই মান বা type দিন।
:::

**৩. `symbol` কী?**

::: details উত্তর
একদম অনন্য একটি চাবি। সাধারণ কাজে প্রায় লাগে না।
:::

## হাতে-কলমে

`let discount = 10` লিখুন। এমন তিনটি লাইন লিখুন যার দুটিতে লাল দাগ আসবে, একটিতে না। আগে অনুমান করুন, পরে মেলান।

::: details সমাধান
```ts
let discount = 10;
discount = 12.5;
discount = "12";
discount.trim();
```

```text [tsc]
main.ts(3,1): error TS2322: Type 'string' is not assignable to type 'number'.
main.ts(4,10): error TS2339: Property 'trim' does not exist on type 'number'.
```
`12.5`-এ সমস্যা নেই, দশমিকও `number`।
:::

## রিভিশন

- Inference কী?
- `let` আর `const`-এ type আলাদা কেন?
- `Number("")` কত?
