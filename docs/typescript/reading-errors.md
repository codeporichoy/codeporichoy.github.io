# ৮. লম্বা Error পড়ার কৌশল

> **এই অধ্যায় শেষে পারবেন:** দশ লাইনের লাল লেখা দেখে না ঘাবড়ে, ঠিক কোথায় কী বদলাতে হবে তা বের করতে।
>
> **আগে জানা দরকার:** [Object](./objects-and-interfaces), [Function](./functions)

## গল্প দিয়ে শুরু

ডাক্তারের prescription প্রথম দেখায় আঁকিবুঁকি। কিন্তু pharmacist এক নজরে পড়েন, কারণ তিনি জানেন **কোথায় তাকাতে হয়**: ওষুধের নাম, মাত্রা, কতদিন। TypeScript-এর error-ও তাই। পুরোটা পড়তে হয় না।

## সহজ করে ভাবুন: ঠিকানা লেখা খাম

জেলা → থানা → রাস্তা → বাড়ি। Error-ও বাইরে থেকে ভেতরে যায়, আর **আসল বাড়ি একদম শেষ লাইনে**।

## কোডে দেখি

### ১. শেষ লাইন আগে

```ts
type Address = { city: string; zip: number };
type Customer = { name: string; address: Address };
type Order = { id: number; customer: Customer };

const customer = { name: "Rina", address: { city: "Dhaka", zip: "1205" } };
const order: Order = { id: 1, customer };
```

```text [tsc]
main.ts(6,31): error TS2322: Type '{ name: string; address: { city: string; zip: string; }; }' is not assignable to type 'Customer'.
  The types of 'address.zip' are incompatible between these types.
    Type 'string' is not assignable to type 'number'.
```

পড়ুন **নিচ থেকে উপরে**:

1. শেষ লাইন: `string` এসেছে, লাগবে `number`। এটিই আসল ভুল।
2. তার উপরে: `zip`-এ, যেটি `address`-এর ভেতরে।
3. প্রথম লাইন: কোথায় জিনিসটি বসাতে গিয়ে ধরা পড়ল।

### ২. "Type 'A' is not assignable to type 'B'"

সবচেয়ে বেশি দেখবেন। বাংলায়: **যা দিলেন (A), তা এখানে চলে না, লাগবে B।** দুটির পার্থক্য খুঁজুন।

```ts
const count: number = null;
const names: string[] = "Rina";
const size: "small" | "large" = "medium";
```

```text [tsc]
main.ts(1,7): error TS2322: Type 'null' is not assignable to type 'number'.
main.ts(2,7): error TS2322: Type 'string' is not assignable to type 'string[]'.
main.ts(3,7): error TS2322: Type '"medium"' is not assignable to type '"large" | "small"'.
```

### ৩. চেনা মুখগুলো

```ts
const user = { name: "Rina", tags: ["a"] };
user.nmae;
user.age;
console.lgo("hi");
total(5);
const first = user.tags[0];
first.length;
function save(x: number, y: number) {}
save(1);
import { price } from "./nowhere.ts";
```

```text [tsc]
main.ts(2,6): error TS2339: Property 'nmae' does not exist on type '{ name: string; tags: string[]; }'.
main.ts(3,6): error TS2339: Property 'age' does not exist on type '{ name: string; tags: string[]; }'.
main.ts(4,9): error TS2339: Property 'lgo' does not exist on type 'Console'.
main.ts(5,1): error TS2304: Cannot find name 'total'.
main.ts(7,1): error TS18048: 'first' is possibly 'undefined'.
main.ts(9,1): error TS2554: Expected 2 arguments, but got 1.
main.ts(10,23): error TS2307: Cannot find module './nowhere.ts' or its corresponding type declarations.
```

| নম্বর | মানে | আগে দেখুন |
| --- | --- | --- |
| TS2322 | যা দিলেন তা বসে না | দুই type-এর পার্থক্য |
| TS2345 | function-এ ভুল জিনিস | একই |
| TS2339, TS2551 | এই নামের ঘর নেই | বানান, বা type-এ ঘরটি নেই |
| TS2304, TS2552 | নামটিই চিনি না | import ভুলেছেন? |
| TS18048, TS2532 | `undefined` হতে পারে | আগে `if` দিয়ে দেখুন |
| TS2554 | সংখ্যায় মেলে না | কয়টি parameter |
| TS7006 | parameter-এ type নেই | লিখে দিন |
| TS2307 | ফাইল বা package নেই | নাম, `.ts`, `npm install` |

### ৪. একটি ভুল, দশটি লাল দাগ

```ts
type Item = { name: string; price: string };
const items: Item[] = [{ name: "tea", price: 15 }, { name: "cake", price: 40 }];
const total = items.reduce((sum, item) => sum + item.price, 0);
```

```text [tsc]
main.ts(2,39): error TS2322: Type 'number' is not assignable to type 'string'.
main.ts(2,68): error TS2322: Type 'number' is not assignable to type 'string'.
main.ts(3,43): error TS2769: No overload matches this call.
  The last overload gave the following error.
    Type 'string' is not assignable to type 'number'.
```

তিনটি দাগ, ভুল **একটি**: `price: string` হওয়ার কথা `number`। নিয়ম: **উপরেরটি আগে ঠিক করুন**, আবার চালান, প্রায়ই বাকিগুলো নিজে উধাও হয়।

### ৫. না বুঝলে টুকরো করুন

বড় লাইন ভেঙে মাঝে নাম দিন, আর type দেখুন:

```ts
const text = "tea:15,cake:40";
const parts = text.split(",").map((p) => p.split(":"));
//    ^? string[][]
const first = parts[0];
//    ^? string[] | undefined
const price = first?.[1];
//    ^? string | undefined
console.log(price);
```

```text [আউটপুট]
15
```

Editor-এ mouse রাখাই এই কাজ করে। যেখানে type আপনার ধারণার সাথে মিলল না, **ভুল ঠিক সেখানেই**।

## বলুন তো, কোনটি বদলাবেন?

```ts
type User = { id: number; name: string };
const find = (id: number): User => ({ id, name: "Rina" });
find("7");
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(3,6): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
```

যে ডাকছে সে `"7"` (লেখা) দিয়েছে। `find`-কে `string` নিতে শেখানো নয়, **ডাকার জায়গায়** `Number("7")` বা শুরুতেই সংখ্যা। Type বদলানোর আগে ভাবুন: ডেটা ভুল, না form ভুল?
:::

## সাধারণ ভুল

**১. লাল দাগ মুছতে `as any`।** ধোঁয়া দেখে alarm-এর battery খোলা।

**২. প্রথমেই internet-এ পুরো error পেস্ট করা।** আগে শেষ লাইন পড়ুন। তারপর নম্বরটি (`TS2345`) দিয়ে খুঁজুন।

**৩. দশটি error একসাথে ঠিক করতে যাওয়া।** একটি, উপরেরটি, আবার চালান।

## পাঁচ লাইনে সারাংশ

1. শেষ লাইনে আসল কারণ।
2. A দিলেন, B লাগবে।
3. উপরের error আগে।
4. টুকরো করে type দেখুন।
5. ভাবুন: ডেটা ভুল, না type ভুল?

## নিজেকে যাচাই করুন

**১. `// @ts-ignore` দেব?**

::: details উত্তর
শেষ উপায়। বদলে `// @ts-expect-error কারণ`: ভুলটি ঠিক হয়ে গেলে সে নিজেই জানায় যে এটি আর লাগছে না।
:::

**২. Error-এ "... 5 more ..." থাকলে?**

::: details উত্তর
লেখা ছোট করা। tsconfig-এ `noErrorTruncation: true` দিলে পুরোটা দেখায়।
:::

**৩. Editor-এ লাল, `tsc`-তে নেই?**

::: details উত্তর
Editor পুরোনো তথ্য ধরে আছে: "TypeScript: Restart TS Server"।
:::

## হাতে-কলমে

নিচের কোডে লাল দাগ একটি নয়। একটিমাত্র জায়গা বদলে সব দূর করুন।

```ts
type Shop = { name: string; items: { name: string; price: number } };
const shop: Shop = { name: "Rina Tea", items: [{ name: "tea", price: 15 }] };
for (const item of shop.items) console.log(item.price);
```

```text [tsc]
main.ts(2,40): error TS2739: Type '{ name: string; price: number; }[]' is missing the following properties from type '{ name: string; price: number; }': name, price
main.ts(3,20): error TS2488: Type '{ name: string; price: number; }' must have a '[Symbol.iterator]()' method that returns an iterator.
```

::: details সমাধান
`items` একটি জিনিস নয়, তালিকা। শেষে `[]` বাদ পড়েছে:

```ts
type Shop = { name: string; items: { name: string; price: number }[] };
const shop: Shop = { name: "Rina Tea", items: [{ name: "tea", price: 15 }] };
for (const item of shop.items) console.log(item.price);
```

```text [আউটপুট]
15
```
:::

## রিভিশন

- লম্বা error-এর কোন লাইন আগে?
- TS2339 মানে কী?
- এক ভুলে দশটি দাগ এলে কী করবেন?
