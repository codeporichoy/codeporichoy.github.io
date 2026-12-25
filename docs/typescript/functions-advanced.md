# ১৭. Function আরও গভীরে: overload, callback, this

> **এই অধ্যায় শেষে পারবেন:** যে function নানাভাবে ডাকা যায় তার type লিখতে, আর callback-নেওয়া function নিরাপদ করতে।
>
> **আগে জানা দরকার:** [Function](./functions), [Union](./unions)

## গল্প দিয়ে শুরু

হোটেলের receptionist। "একটি ঘর" বললে চাবি দেন একটি, "তিনটি ঘর" বললে চাবির **গোছা**। আপনি কী চাইলেন তার উপর নির্ভর করে কী পাবেন। শুধু "চাবি বা গোছা পাবেন" বললে প্রতিবার হাত খুলে দেখতে হতো।

## সহজ করে ভাবুন: একটি দরজা, কয়েকটি সাইনবোর্ড

Overload মানে একই দরজায় কয়েকটি সাইনবোর্ড: "এভাবে এলে এটি পাবেন, ওভাবে এলে ওটি।" ভেতরের কাজ একটাই।

## কোডে দেখি

### ১. সমস্যা, আর overload

```ts
function find(id: number | number[]): string | string[] {
  return Array.isArray(id) ? id.map((n) => `room ${n}`) : `room ${id}`;
}
find(5).toUpperCase();
```

```text [tsc]
main.ts(4,9): error TS2339: Property 'toUpperCase' does not exist on type 'string | string[]'.
  Property 'toUpperCase' does not exist on type 'string[]'.
```

একটি সংখ্যা দিলে একটি লেখাই আসবে, কিন্তু type তা বলছে না। সাইনবোর্ড লাগাই:

```ts
function find(id: number): string;
function find(ids: number[]): string[];
function find(id: number | number[]): string | string[] {
  return Array.isArray(id) ? id.map((n) => `room ${n}`) : `room ${id}`;
}
console.log(find(5).toUpperCase());
console.log(find([1, 2]).length);
```

```text [আউটপুট]
ROOM 5
2
```

প্রথম দুটি সাইনবোর্ড, তৃতীয়টি আসল কাজ (বাইরে থেকে দেখা যায় না)।

### ২. বেশিরভাগ সময় overload লাগে না

ফেরত যদি একই থাকে, union-ই যথেষ্ট:

```ts
const len = (x: string | unknown[]) => x.length;
console.log(len("tea"), len([1, 2, 3]));
```

```text [আউটপুট]
3 3
```

দুটি function-ও (`findOne`, `findMany`) প্রায়ই সবচেয়ে পরিষ্কার।

### ৩. যেকোনো parameter পেরিয়ে দেওয়া

একটি function-কে মুড়ে দিতে চাই, সে কী নেয় না জেনেই:

```ts
function timed<Args extends unknown[], R>(name: string, fn: (...args: Args) => R) {
  return (...args: Args): R => {
    const result = fn(...args);
    console.log(`${name}(${args.join(", ")}) = ${result}`);
    return result;
  };
}
const bill = timed("bill", (price: number, count: number) => price * count);
//    ^? (price: number, count: number) => number
bill(15, 3);
```

```text [আউটপুট]
bill(15, 3) = 45
```

`Args` আর `R` হলো খালি ঘর, আসল function দেখে নিজে পূরণ হয়। [Generics](./generics)-এ বিস্তারিত। দেখুন, `bill` ঠিক আগের মতোই কড়া:

```ts
const wrap = <A extends unknown[], R>(fn: (...args: A) => R) => (...args: A) => fn(...args);
const bill = wrap((price: number, count: number) => price * count);
bill(15);
bill("15", 3);
```

```text [tsc]
main.ts(3,1): error TS2554: Expected 2 arguments, but got 1.
main.ts(4,6): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
```

### ৪. `this`: কে ডাকছে?

```ts
const shop = {
  name: "Rina Tea",
  hello() {
    return `welcome to ${this.name}`;
  },
};
console.log(shop.hello());

function hello(this: { name: string }) {
  return `welcome to ${this.name}`;
}
console.log(hello.call(shop));
hello();
```

```text [tsc]
main.ts(13,1): error TS2684: The 'this' context of type 'void' is not assignable to method's 'this' of type '{ name: string; }'.
```

```text [আউটপুট]
welcome to Rina Tea
welcome to Rina Tea
TypeError: Cannot read properties of undefined (reading 'name')
```

`this` লেখা parameter-টি আসল নয়, শুধু type। "আমাকে একা ডেকো না" কথাটি এভাবে বলা যায়।

ফাঁদ: method আলাদা করে তুলে নিলে `this` হারায়। Arrow দিয়ে মুড়ে দিন:

```ts
const shop = {
  name: "Rina Tea",
  hello() {
    return `welcome to ${this.name}`;
  },
};
const run = (fn: () => string) => console.log(fn());
run(() => shop.hello());
```

```text [আউটপুট]
welcome to Rina Tea
```

### ৫. Callback-এর type: ভদ্র নিয়ম

```ts
type OnSave = (id: number, name: string) => void;

function save(name: string, onSave: OnSave) {
  onSave(7, name);
}
save("tea", (id) => console.log("saved", id));
save("cake", (id, name) => console.log("saved", id, name));
```

```text [আউটপুট]
saved 7
saved 7 cake
```

Callback-এর parameter **ঐচ্ছিক (`?`) লিখবেন না**। কম নেওয়া এমনিই চলে। `name?` লিখলে মানে দাঁড়ায় "আমি মাঝে মাঝে দেব না", আর সবাইকে অযথা `undefined` দেখতে হয়।

## বলুন তো, আউটপুট কী?

```ts
const shop = {
  name: "Rina Tea",
  hello: () => typeof this,
};
console.log(shop.hello());
```

::: details উত্তর দেখুন
```text [আউটপুট]
undefined
```

Arrow function-এর নিজের `this` নেই, বাইরেরটি নেয়, আর module-এর বাইরে `this` হলো `undefined`। তাই object-এর method-এ `hello() {...}`, আর callback-এ arrow।
:::

## সাধারণ ভুল

**১. Overload-এ বড়টি আগে লেখা।** উপর থেকে মেলায়, প্রথম যেটি মেলে সেটিই। নির্দিষ্টগুলো আগে।

**২. `(...args: any)` দিয়ে মোড়ানো।** Type হারায়। `Args extends unknown[]`।

**৩. `setTimeout(shop.hello, 100)`।** `this` হারাবে। `() => shop.hello()`।

## পাঁচ লাইনে সারাংশ

1. চাওয়া অনুযায়ী ফেরত: overload।
2. ফেরত একই হলে union।
3. `...args: Args` দিয়ে মুড়ে দিন।
4. Method-এ `this`, callback-এ arrow।
5. Callback-এ অযথা `?` নয়।

## নিজেকে যাচাই করুন

**১. Function-এর গায়ে property?**

::: details উত্তর
`{ (x: number): string; version: string }`, অথবা function বানিয়ে `f.version = "1"` লিখলে TypeScript নিজে বোঝে।
:::

**২. `Parameters<typeof f>` কী?**

::: details উত্তর
`f`-এর parameter-গুলোর tuple। [Utility type](./utility-types)-এ দেখব।
:::

**৩. Overload arrow function-এ?**

::: details উত্তর
সরাসরি নয়, `type F = { (a: number): string; (a: string): number }` লিখে করা যায়, পড়তে কষ্ট।
:::

## হাতে-কলমে

`once(fn)` লিখুন: যত খুশি ডাকুন, ভেতরের কাজ একবারই হবে, পরে জমানো উত্তর ফেরত দেবে। Parameter-এর type অটুট থাকা চাই।

::: details সমাধান
```ts
function once<Args extends unknown[], R>(fn: (...args: Args) => R) {
  let saved: { value: R } | undefined;
  return (...args: Args): R => (saved ??= { value: fn(...args) }).value;
}
const open = once((name: string) => {
  console.log("opening", name);
  return name.length;
});
console.log(open("shop"), open("again"));
```

```text [আউটপুট]
opening shop
4 4
```
`{ value: R }` বাক্সে রাখার কারণ: উত্তর নিজেই `undefined` হলেও যেন বোঝা যায় একবার হয়ে গেছে।
:::

## রিভিশন

- Overload কখন, union কখন?
- `Args extends unknown[]` কী ধরে রাখে?
- Callback-এ `?` কেন নয়?
