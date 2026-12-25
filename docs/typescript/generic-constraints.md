# ২৪. Generic-এ শর্ত: extends ও keyof

> **এই অধ্যায় শেষে পারবেন:** "যেকোনো type, **তবে** এটুকু থাকতে হবে" কথাটি লিখতে, আর object-এর ঘরের নাম নিরাপদে নিতে।
>
> **আগে জানা দরকার:** [Generics](./generics)

## গল্প দিয়ে শুরু

Lift-এ লেখা: "যে কেউ উঠতে পারেন, **ওজন ৫০০ কেজির মধ্যে**"। কে উঠছেন, নাম কী, তাতে কিছু যায় আসে না। একটিই শর্ত। Generic-এর `extends` হলো সেই সাইনবোর্ড।

## সহজ করে ভাবুন: সাইনবোর্ড

`<T extends { length: number }>` পড়ুন: "যেকোনো T, শুধু তার `length` থাকতে হবে"। এখানে `extends` মানে উত্তরাধিকার নয়, মানে **"অন্তত এটুকু"**।

## কোডে দেখি

### ১. শর্ত দেওয়া

```ts
function longest<T extends { length: number }>(a: T, b: T): T {
  return a.length >= b.length ? a : b;
}
const word = longest("tea", "biscuit");
//    ^? "biscuit" | "tea"
const list = longest([1, 2], [3]);
//    ^? number[]
longest(5, 10);
```

```text [tsc]
main.ts(8,9): error TS2345: Argument of type 'number' is not assignable to parameter of type '{ length: number; }'.
```

`string`, array, নিজের বানানো কিছু: `length` থাকলেই চলে। আর ফেরতে **আসল type** থাকে, শুধু `{ length: number }` নয়।

### ২. `keyof`: শুধু যে ঘরগুলো আছে

```ts
function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {
  return items.map((item) => item[key]);
}
const menu = [
  { name: "tea", price: 15 },
  { name: "cake", price: 40 },
];
const prices = pluck(menu, "price");
//    ^? number[]
const names = pluck(menu, "name");
//    ^? string[]
pluck(menu, "pirce");
```

```text [tsc]
main.ts(12,13): error TS2345: Argument of type '"pirce"' is not assignable to parameter of type '"name" | "price"'.
```

- `keyof T`: T-র ঘরগুলোর নাম (`"name" | "price"`)
- `K extends keyof T`: K তাদেরই একটি
- `T[K]`: সেই ঘরের type

এই তিনটি একসাথে TypeScript-এর সবচেয়ে বেশি দেখা ছাঁদ। মুখস্থ নয়, পড়তে শিখুন।

### ৩. শুধু নির্দিষ্ট ধরনের ঘর

```ts
type KeysOf<T, V> = { [K in keyof T]: T[K] extends V ? K : never }[keyof T];

function sumBy<T>(items: T[], key: KeysOf<T, number>): number {
  return items.reduce((sum, item) => sum + Number(item[key]), 0);
}
const menu = [{ name: "tea", price: 15, count: 2 }];
sumBy(menu, "price");
sumBy(menu, "count");
sumBy(menu, "name");
```

```text [tsc]
main.ts(9,13): error TS2345: Argument of type '"name"' is not assignable to parameter of type 'KeysOf<{ name: string; price: number; count: number; }, number>'.
```

`name` যোগ করা যায় না, তাই মানা। `KeysOf`-এর ভেতরটা [Part 5-এ](./mapped-types) খুলব।

### ৪. Default ও একাধিক শর্ত

```ts
type Entity = { id: number };

class Store<T extends Entity = Entity & { name: string }> {
  #items = new Map<number, T>();
  save(item: T): T {
    this.#items.set(item.id, item);
    return item;
  }
  update(id: number, change: Partial<Omit<T, "id">>): T | undefined {
    const old = this.#items.get(id);
    return old && this.save({ ...old, ...change });
  }
}
const users = new Store();
users.save({ id: 1, name: "Rina" });
console.log(users.update(1, { name: "Rina Khan" }), users.update(9, {}));
```

```text [আউটপুট]
{ id: 1, name: 'Rina Khan' } undefined
```

`Partial<Omit<T, "id">>`: "id বাদে যেকোনো ঘর, যতগুলো খুশি"। এসব [Utility type](./utility-types) পরের পরের অধ্যায়ে।

### ৫. `const T`: ঠিক মানগুলো ধরে রাখা

```ts
function makeMenu<const T extends readonly string[]>(items: T) {
  return { items, has: (x: string): x is T[number] => items.includes(x) };
}
const menu = makeMenu(["tea", "cake"]);
type Name = (typeof menu.items)[number];
//   ^? "cake" | "tea"
const input: string = "cake";
if (menu.has(input)) {
  console.log(input);
  //          ^? "cake" | "tea"
}
```

```text [আউটপুট]
cake
```

যে ডাকছে তাকে `as const` লিখতে হলো না।

## বলুন তো, কেন লাল?

```ts
function make<T extends { name: string }>(): T {
  return { name: "Rina" };
}
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(2,3): error TS2322: Type '{ name: string; }' is not assignable to type 'T'.
  '{ name: string; }' is assignable to the constraint of type 'T', but 'T' could be instantiated with a different subtype of constraint '{ name: string; }'.
```

`T` হতে পারে `{ name: string; age: number }`। তখন আপনার ফেরত দেওয়া জিনিসে `age` নেই। T **ঠিক করে যে ডাকছে সে**, আপনি নন। এখানে generic-ই ভুল, সোজা `: { name: string }` লিখুন।
:::

## সাধারণ ভুল

**১. `<T extends any>`।** কোনো শর্তই না। বাদ দিন।

**২. `<T extends string>(x: T): void`।** T একবারই এসেছে, `(x: string)` যথেষ্ট।

**৩. `obj[key]`-তে `key: string`।** `key: keyof typeof obj`, তবেই TypeScript জানে কী বেরোবে।

## পাঁচ লাইনে সারাংশ

1. `extends` মানে অন্তত এটুকু।
2. `keyof T` ঘরের নামগুলো।
3. `T[K]` সেই ঘরের type।
4. Default: `<T = string>`।
5. T ঠিক করে যে ডাকে সে।

## নিজেকে যাচাই করুন

**১. `Object.keys(obj)` কেন `string[]`, `(keyof T)[]` নয়?**

::: details উত্তর
Object-এ type-এর বাইরে বাড়তি ঘরও থাকতে পারে, তাই সৎ উত্তর `string[]`।
:::

**২. `T extends object` কখন?**

::: details উত্তর
সংখ্যা-লেখা বাদ দিতে, যেমন `WeakMap`-এর চাবি বা `{ ...x }`।
:::

**৩. শর্ত ও default একসাথে?**

::: details উত্তর
`<T extends object = {}>`: আগে শর্ত, পরে default।
:::

## হাতে-কলমে

`sortBy(items, key)` লিখুন: মূল array অক্ষত রেখে যেকোনো ঘর দিয়ে সাজাবে, ভুল নাম দিলে লাল দাগ।

::: details সমাধান
```ts
function sortBy<T, K extends keyof T>(items: readonly T[], key: K): T[] {
  return items.toSorted((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0));
}
const menu = [{ name: "tea", price: 15 }, { name: "cake", price: 40 }, { name: "bun", price: 10 }];
console.log(sortBy(menu, "price").map((m) => m.name));
console.log(sortBy(menu, "name").map((m) => m.name));
```

```text [আউটপুট]
[ 'bun', 'tea', 'cake' ]
[ 'bun', 'cake', 'tea' ]
```
:::

## রিভিশন

- এখানে `extends` মানে কী?
- `K extends keyof T` আর `T[K]` কী কী বলে?
- Generic function নিজে T বানাতে পারে না কেন?
