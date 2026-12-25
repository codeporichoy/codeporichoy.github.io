# ৫. Array ও Tuple

> **এই অধ্যায় শেষে পারবেন:** একই ধরনের অনেক জিনিস, আর নির্দিষ্ট ঘরের তালিকা, দুটির type ঠিকভাবে লিখতে।
>
> **আগে জানা দরকার:** [মূল Type](./basic-types)

## গল্প দিয়ে শুরু

ডিমের খাঁচা আর টিফিন ক্যারিয়ার। খাঁচায় ৩০টি ঘর, সব ঘরে **ডিম**। টিফিন ক্যারিয়ারে তিনটি বাটি: উপরে ভাত, মাঝে ডাল, নিচে তরকারি। ঘর নির্দিষ্ট, জিনিসও নির্দিষ্ট। প্রথমটি array, দ্বিতীয়টি **tuple**।

## সহজ করে ভাবুন: খাঁচা ও টিফিন ক্যারিয়ার

| | লেখা | মানে |
| --- | --- | --- |
| Array | `string[]` বা `Array<string>` | যত খুশি, সব এক ধরনের |
| Tuple | `[string, number]` | ঠিক দুটি ঘর, ক্রমসহ |
| বদলাবে না | `readonly string[]` | শুধু পড়া |

## কোডে দেখি

### ১. Array

```ts
const items: string[] = ["tea", "biscuit"];
const prices = [15, 10];
//    ^? number[]
const mixed = ["tea", 15];
//    ^? (string | number)[]
items.push("cake");
console.log(items, prices, mixed.length);
```

```text [আউটপুট]
[ 'tea', 'biscuit', 'cake' ] [ 15, 10 ] 2
```

`(string | number)[]` মানে প্রতিটি ঘরে string **অথবা** number।

### ২. ভুল জিনিস ঢোকে না

```ts
const items = ["tea", "biscuit"];
items.push(15);
items.map((item) => item.toFixed());
```

```text [tsc]
main.ts(2,12): error TS2345: Argument of type 'number' is not assignable to parameter of type 'string'.
main.ts(3,26): error TS2551: Property 'toFixed' does not exist on type 'string'. Did you mean 'fixed'?
```

`map`-এর ভেতরে `item`-এর type লিখিনি। TypeScript array দেখেই জানে সে `string`।

### ৩. ঘরটি কি সত্যিই আছে?

```ts
const items = ["tea", "biscuit"];
const third = items[2];
//    ^? string | undefined
console.log(third);
console.log(third.toUpperCase());
```

```text [tsc]
main.ts(5,13): error TS18048: 'third' is possibly 'undefined'.
```

```text [আউটপুট]
undefined
TypeError: Cannot read properties of undefined (reading 'toUpperCase')
```

`noUncheckedIndexedAccess` চালু থাকায় TypeScript বলছে: "ঘরটি নাও থাকতে পারে।" আর সত্যিই ছিল না, program ভেঙে গেল। ঠিক উপায়, আগে দেখে নিন:

```ts
const items = ["tea", "biscuit"];
const third = items[2];
if (third !== undefined) {
  console.log(third.toUpperCase());
} else {
  console.log("no third item");
}
for (const item of items) console.log(item.toUpperCase());
```

```text [আউটপুট]
no third item
TEA
BISCUIT
```

`for...of`, `map`, `filter`-এ এই ঝামেলা নেই, তারা শুধু যা আছে তাই দেয়। তাই `for (let i...)`-এর চেয়ে এগুলোই ভালো।

### ৪. Tuple: নির্দিষ্ট ঘর

```ts
const order: [string, number] = ["tea", 3];
const [name, count] = order;
//           ^? number
console.log(`${count} x ${name}`);

function minMax(numbers: number[]): [min: number, max: number] {
  return [Math.min(...numbers), Math.max(...numbers)];
}
const [low, high] = minMax([15, 10, 40]);
console.log(low, high);
```

```text [আউটপুট]
3 x tea
10 40
```

`min:` আর `max:` শুধু পড়ার সুবিধার নাম, editor-এ দেখায়। React-এর `useState` ঠিক এভাবেই দুটি জিনিস ফেরত দেয়।

### ৫. `readonly`: হাত দেবেন না

```ts
function total(prices: readonly number[]) {
  prices.push(5);
  return prices.reduce((a, b) => a + b, 0);
}
```

```text [tsc]
main.ts(2,10): error TS2339: Property 'push' does not exist on type 'readonly number[]'.
```

Function-টি কথা দিল, "আপনার array-তে হাত দেব না", আর TypeScript কথাটি রাখাল। মূল না বদলে সাজাতে: `toSorted()`।

```ts
const prices: readonly number[] = [15, 10, 40];
console.log(prices.toSorted((a, b) => a - b), prices);
```

```text [আউটপুট]
[ 10, 15, 40 ] [ 15, 10, 40 ]
```

### ৬. ছাঁকলে type-ও ছাঁকা হয়

```ts
const raw = ["15", "tea", "10"];
const numbers = raw.map(Number).filter((n) => !Number.isNaN(n));
//    ^? number[]
const maybe = [15, undefined, 10];
const sure = maybe.filter((n) => n !== undefined);
//    ^? number[]
console.log(numbers, sure);
```

```text [আউটপুট]
[ 15, 10 ] [ 15, 10 ]
```

দ্বিতীয়টি দেখুন: `filter`-এর পর `undefined`-এর সম্ভাবনা TypeScript নিজেই বাদ দিয়েছে।

## বলুন তো, আউটপুট কী?

```ts
const numbers = [10, 9, 1];
console.log(numbers.toSorted());
```

::: details উত্তর দেখুন
```text [আউটপুট]
[ 1, 10, 9 ]
```

`sort` ডিফল্টে সব কিছুকে **লেখা** ভেবে সাজায়, `"10"` আসে `"9"`-এর আগে। TypeScript এটি ধরে না, কারণ type-এ ভুল নেই। সংখ্যায় সবসময় `(a, b) => a - b`।
:::

## সাধারণ ভুল

**১. `[string]` আর `string[]` গুলিয়ে ফেলা।** প্রথমটি ঠিক **একটি** ঘরের tuple, দ্বিতীয়টি যত খুশি।

**২. `items[0]!` লিখে লাল দাগ মোছা।** খালি array এলে ভেঙে পড়বে। আগে দেখে নিন।

**৩. পাঁচ ঘরের tuple।** কোন ঘরে কী কেউ মনে রাখে না। তিনের বেশি হলে [object](./objects-and-interfaces)।

## পাঁচ লাইনে সারাংশ

1. `string[]`: যত খুশি, এক ধরনের।
2. `[string, number]`: নির্দিষ্ট ঘর।
3. `items[i]` নাও থাকতে পারে।
4. `for...of` আর `map` নিরাপদ।
5. `readonly` মানে হাত দেব না।

## নিজেকে যাচাই করুন

**১. `Array<string>` আর `string[]`?**

::: details উত্তর
একই। ছোটটিই চলে। জটিল হলে (`Array<string | number>`) প্রথমটি পড়তে সহজ।
:::

**২. Array-র array?**

::: details উত্তর
`number[][]`, যেমন দাবার ছক।
:::

**৩. `items.at(-1)`-এর type?**

::: details উত্তর
`string | undefined`, কারণ array খালি হতে পারে।
:::

## হাতে-কলমে

`parseLine("tea,3,15")` লিখুন, যা `[string, number, number]` ফেরত দেয়। ঘর কম থাকলে error ছুড়বে।

::: details সমাধান
```ts
function parseLine(line: string): [name: string, count: number, price: number] {
  const [name, count, price] = line.split(",");
  if (!name || !count || !price) throw new Error(`bad line: ${line}`);
  return [name, Number(count), Number(price)];
}
const [name, count, price] = parseLine("tea,3,15");
console.log(name, count * price);
```

```text [আউটপুট]
tea 45
```
`if`-এর পরে TypeScript জানে তিনটিই আছে।
:::

## রিভিশন

- Array আর tuple-এর পার্থক্য?
- `items[2]`-এর type-এ `undefined` কেন?
- সংখ্যা সাজানোর নিয়ম কী?
