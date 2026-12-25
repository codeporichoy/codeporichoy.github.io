# ৭. Function-এর Type

> **এই অধ্যায় শেষে পারবেন:** Function কী নেয় আর কী দেয় তা লিখে, ভুলভাবে ডাকা অসম্ভব করতে।
>
> **আগে জানা দরকার:** [Object](./objects-and-interfaces)

## গল্প দিয়ে শুরু

ATM-এর মুখে লেখা: "card এই দিকে, ৫০০-র গুণিতক"। ভেতরে কী হয় আপনি জানেন না, জানার দরকারও নেই। **কী দিতে হবে, কী পাবেন**, এটুকু জানলেই হয়। Function-এর type ঠিক সেই লেখাটুকু।

## সহজ করে ভাবুন: ভেন্ডিং মেশিন

`(coin: number) => string`

- বাঁ দিকে: কোন ফুটোয় কী ঢোকে
- ডান দিকে: কী বেরোয়

## কোডে দেখি

### ১. নেওয়া ও দেওয়া

```ts
function bill(price: number, count: number): number {
  return price * count;
}
const tax = (amount: number) => amount * 0.05;
//    ^? (amount: number) => number
console.log(bill(15, 3), tax(100));
```

```text [আউটপুট]
45 5
```

ফেরতের type (`: number`) না লিখলেও সে বোঝে। তবু **বাইরে দেওয়া (export করা) function-এ লিখুন**: ভেতরে ভুল করলে সেখানেই ধরা পড়ে, যে ডাকছে তার ঘরে নয়।

```ts
function bill(price: number, count: number): number {
  return `${price * count} taka`;
}
bill(15);
bill(15, 2, 1);
```

```text [tsc]
main.ts(2,3): error TS2322: Type 'string' is not assignable to type 'number'.
main.ts(4,1): error TS2554: Expected 2 arguments, but got 1.
main.ts(5,13): error TS2554: Expected 2 arguments, but got 3.
```

সংখ্যাও মেলাতে হয়। JavaScript-এ `bill(15)` দিলে চুপচাপ `NaN` আসত।

### ২. ঐচ্ছিক, default, যত খুশি

```ts
function greet(name: string, title?: string) {
  return title ? `Hello ${title} ${name}` : `Hello ${name}`;
}
function serve(item: string, cups = 1) {
  return `${cups} x ${item}`;
}
function total(...prices: number[]) {
  return prices.reduce((a, b) => a + b, 0);
}
console.log(greet("Rina"), "|", greet("Rina", "Dr."));
console.log(serve("tea"), "|", serve("tea", 3));
console.log(total(15, 10, 40));
```

```text [আউটপুট]
Hello Rina | Hello Dr. Rina
1 x tea | 3 x tea
65
```

Default দিলে type লেখা লাগে না। ঐচ্ছিকগুলো **শেষে** থাকে।

### ৩. দুটির বেশি হলে object

```ts
type Options = { sugar?: number; milk?: boolean };

function makeTea(cups: number, { sugar = 1, milk = false }: Options = {}) {
  return `${cups} cups, sugar ${sugar}, milk ${milk}`;
}
console.log(makeTea(2));
console.log(makeTea(2, { milk: true }));
```

```text [আউটপুট]
2 cups, sugar 1, milk false
2 cups, sugar 1, milk true
```

`makeTea(2, 1, true)` পড়ে বোঝা যায় না কোনটি কী। নামসহ দিলে বোঝা যায়।

### ৪. Function-কে function দেওয়া

```ts
type Rule = (price: number) => number;

const halfPrice: Rule = (p) => p / 2;
const tenOff: Rule = (p) => Math.max(0, p - 10);

function sell(price: number, rule: Rule) {
  return rule(price);
}
console.log(sell(40, halfPrice), sell(40, tenOff), sell(40, (p) => p));
```

```text [আউটপুট]
20 30 40
```

`Rule` লেখা থাকায় ভেতরে `(p)`-র type আর লিখতে হয়নি।

### ৫. কিছুই না দেওয়া: `void`

```ts
function log(message: string): void {
  console.log(message);
}
const result = log("hi");
result.length;
```

```text [tsc]
main.ts(5,8): error TS2339: Property 'length' does not exist on type 'void'.
```

`void` মানে "ফেরতের দিকে তাকিও না"।

### ৬. কম নিলে সমস্যা নেই

```ts
const names = ["Rina", "Mitu"];
names.forEach((name) => console.log(name));
names.forEach((name, index) => console.log(index, name));
```

```text [আউটপুট]
Rina
Mitu
0 Rina
1 Mitu
```

`forEach` তিনটি জিনিস দেয়, আপনি একটি নিলেও চলে। TypeScript-ও তাই মানে: কম parameter-এর function বেশি-র জায়গায় বসে।

## বলুন তো, আউটপুট কী?

```ts
function price(item: string, discount?: number) {
  return `${item}: ${100 - (discount || 10)}`;
}
console.log(price("cake"));
console.log(price("cake", 0));
```

::: details উত্তর দেখুন
```text [আউটপুট]
cake: 90
cake: 90
```

`0`-কে `||` "নেই" ভেবেছে, তাই ছাড় না চেয়েও ১০ টাকা ছাড়! Type-এ ভুল নেই, তাই TypeScript চুপ। ঠিক লেখা: `discount ?? 10`, বা সরাসরি `discount = 10`।
:::

## সাধারণ ভুল

**১. `Function` type হিসেবে।** কী নেয় কী দেয় কিছুই বলে না। `(x: number) => string` লিখুন।

**২. `(name?: string, age: number)`।** ঐচ্ছিকের পরে বাধ্যতামূলক চলে না। ক্রম বদলান, বা object নিন।

**৩. `async` function-এর ফেরত `: string` লেখা।** সেটি `Promise<string>`। ([Async](./async))

## পাঁচ লাইনে সারাংশ

1. Parameter-এ type, সবসময়।
2. Export-এ ফেরতের type-ও।
3. `?` ঐচ্ছিক, `=` default।
4. দুটির বেশি হলে object।
5. `(a: A) => B`: function-এর type।

## নিজেকে যাচাই করুন

**১. Arrow না `function`?**

::: details উত্তর
ছোট ও callback-এ arrow। বড়, নামওয়ালা কাজে `function`। Type-এর দিক থেকে এক।
:::

**২. `void` আর `undefined`-এর পার্থক্য?**

::: details উত্তর
`undefined` মানে ঠিক ওই মানটি। `void` মানে যা-ই আসুক, কাজে লাগাব না।
:::

**৩. Callback কিছু ফেরত দিলেও `void`-এর জায়গায় চলে?**

::: details উত্তর
চলে। তাই `items.forEach((x) => list.push(x))` লেখা যায়, যদিও `push` সংখ্যা ফেরত দেয়।
:::

## হাতে-কলমে

`applyAll(price, rules)` লিখুন: একটি দাম আর নিয়মের তালিকা নিয়ে একে একে সব নিয়ম চালায়।

::: details সমাধান
```ts
type Rule = (price: number) => number;
const applyAll = (price: number, rules: readonly Rule[]) =>
  rules.reduce((p, rule) => rule(p), price);

console.log(applyAll(100, [(p) => p * 0.9, (p) => p - 15]));
console.log(applyAll(100, []));
```

```text [আউটপুট]
75
100
```
:::

## রিভিশন

- কখন ফেরতের type লিখবেন?
- তিনটি boolean parameter-এর বদলে কী?
- `(price: number) => number` পড়ুন বাংলায়?
