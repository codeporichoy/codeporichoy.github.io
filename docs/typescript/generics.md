# ২৩. Generics: খালি ঘরওয়ালা নকশা

> **এই অধ্যায় শেষে পারবেন:** একবার লিখে সব type-এর জন্য চলে এমন function ও type বানাতে, type না হারিয়ে।
>
> **আগে জানা দরকার:** [Function](./functions), [any ও unknown](./any-unknown-never)

## গল্প দিয়ে শুরু

কাচের বয়াম। তাতে আচার রাখলে আচারের বয়াম, বিস্কুট রাখলে বিস্কুটের। কারখানা আলাদা আলাদা বয়াম বানায় না, বানায় একটি নকশা: **"যা রাখবে তার বয়াম"**। আর কাচ বলে বাইরে থেকেই দেখা যায় ভেতরে কী। `any` হলো টিনের কৌটা: সব ঢোকে, কিন্তু বাইরে থেকে কিছুই বোঝা যায় না।

## সহজ করে ভাবুন: লেবেলের খালি ঘর

`Jar<T>`: এখানে `T` হলো লেবেলে ছাপা **খালি ঘর**। `Jar<string>` লিখলে ঘরটি পূরণ হলো।

## কোডে দেখি

### ১. সমস্যা

```ts
function firstAny(list: any[]): any {
  return list[0];
}
const a = firstAny(["tea"]);
//    ^? any

function first<T>(list: T[]): T | undefined {
  return list[0];
}
const b = first(["tea"]);
//    ^? string | undefined
const c = first([15, 10]);
//    ^? number | undefined
console.log(a, b, c);
```

```text [আউটপুট]
tea tea 15
```

`<T>` পড়ুন: "একটি type আসবে, নাম দিলাম T"। `T[]` ঢুকবে, `T` বেরোবে। ডাকার সময় TypeScript **নিজেই** T পূরণ করে, হাতে লিখতে হয় না।

### ২. T হলো সম্পর্কের সুতা

```ts
function pair<A, B>(a: A, b: B): [A, B] {
  return [a, b];
}
function groupBy<T, K extends string>(list: T[], key: (item: T) => K): Partial<Record<K, T[]>> {
  const groups: Partial<Record<K, T[]>> = {};
  for (const item of list) (groups[key(item)] ??= []).push(item);
  return groups;
}
const orders = [
  { item: "tea", paid: true },
  { item: "cake", paid: false },
  { item: "toast", paid: true },
];
const groups = groupBy(orders, (o) => (o.paid ? "paid" : "due"));
//    ^? { due?: { item: string; paid: boolean; }[]; paid?: { item: string; paid: boolean; }[]; }
console.log(pair("tea", 15), groups.paid?.length, groups.due);
```

```text [আউটপুট]
[ 'tea', 15 ] 2 [ { item: 'cake', paid: false } ]
```

`(o)`-র type লিখিনি, তবু সে জানে, কারণ `T` আগের parameter থেকে এসে গেছে। `K`-ও ঠিক `"paid" | "due"`। আর `groups.piad` লিখলে লাল দাগ।

### ৩. Generic type

```ts
type Page<T> = { items: T[]; total: number; next?: number };
type Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };

type Item = { name: string; price: number };
const page: Page<Item> = { items: [{ name: "tea", price: 15 }], total: 1 };
const result: Result<Page<Item>> = { ok: true, value: page };
if (result.ok) console.log(result.value.items[0]?.name);
```

```text [আউটপুট]
tea
```

`E = string` মানে না দিলে `string`। আপনি এতদিন এগুলোই ব্যবহার করছেন: `Promise<number>`, `Map<string, number>`, `Array<string>`।

### ৪. কখন হাতে লিখতে হয়

মান দেখে T বোঝার উপায় না থাকলে:

```ts
const empty = new Map();
//    ^? Map<any, any>
const stock = new Map<string, number>();
//    ^? Map<string, number>
stock.set("tea", 40);
const names = new Set<string>();
names.add("Rina");
console.log(stock, names, empty.size);
```

```text [আউটপুট]
Map(1) { 'tea' => 40 } Set(1) { 'Rina' } 0
```

### ৫. কখন generic **নয়**

```ts
function show<T>(value: T): void {
  console.log(value.name);
}
```

```text [tsc]
main.ts(2,21): error TS2339: Property 'name' does not exist on type 'T'.
```

ভেতরে TypeScript জানে না T কী, তাই `.name` মানা ([শর্ত দিতে হবে](./generic-constraints))। আর এখানে `T` মাত্র **একবার** এসেছে, মানে সে কিছুই জুড়ছে না।

> নিয়ম: `T` অন্তত দুই জায়গায় না এলে তার দরকার নেই। এখানে `(value: unknown)`-ই যথেষ্ট।

## বলুন তো, type কী হবে?

```ts
function wrap<T>(value: T) {
  return { value };
}
const a = wrap("tea");
const b = wrap<"tea">("tea");
a.value = "cake";
console.log(a, b);
```

::: details উত্তর দেখুন
```text [আউটপুট]
{ value: 'cake' } { value: 'tea' }
```

`a` হলো `{ value: string }`: TypeScript ধরে নেয় আপনি বদলাবেন, তাই ঢিলা রাখে। `b`-তে হাতে লিখেছি, তাই শুধু `"tea"`। ঠিক মানটিই চাইলে `function wrap<const T>(value: T)`।
:::

## সাধারণ ভুল

**১. সবখানে `<T>` বসানো।** পড়তে কষ্ট, লাভ নেই। আগে সাধারণ type, একই কোড দ্বিতীয়বার লিখলে generic।

**২. ভেতরে `as T` লিখে ফেরত।** যে ডাকছে তাকে মিথ্যা বলা। `function get<T>(url): Promise<T>`: কেউ যাচাই করেনি!

**৩. `T`, `U`, `V`, `W`।** দুটির বেশি হলে নাম দিন: `TItem`, `TKey`।

## পাঁচ লাইনে সারাংশ

1. `<T>` মানে type-এর খালি ঘর।
2. ডাকার সময় নিজে পূরণ হয়।
3. T ঢোকা আর বেরোনোর সুতা।
4. `any` ভোলে, generic মনে রাখে।
5. T একবার এলে T-র দরকার নেই।

## নিজেকে যাচাই করুন

**১. `<T>` arrow-তে?**

::: details উত্তর
`const first = <T>(list: T[]) => list[0]`। `.tsx` ফাইলে `<T,>` লিখতে হয়, নইলে HTML ভাবে।
:::

**২. `function f<T>` না `type F<T>`?**

::: details উত্তর
প্রথমটিতে T বসে ডাকার সময়। দ্বিতীয়টিতে type-টি ব্যবহারের সময়।
:::

**৩. চলার সময় T কী তা জানা যায়?**

::: details উত্তর
না, type মুছে যায়। লাগলে মান হিসেবে কিছু দিন (যেমন যাচাইয়ের schema)।
:::

## হাতে-কলমে

`unique<T>(list: T[], key: (item: T) => unknown): T[]` লিখুন: একই key-র প্রথমটি রাখবে।

::: details সমাধান
```ts
function unique<T>(list: readonly T[], key: (item: T) => unknown = (x) => x): T[] {
  const seen = new Set<unknown>();
  return list.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
console.log(unique([1, 2, 1]));
console.log(unique([{ id: 1, n: "a" }, { id: 1, n: "b" }], (x) => x.id));
```

```text [আউটপুট]
[ 1, 2 ]
[ { id: 1, n: 'a' } ]
```
:::

## রিভিশন

- `any` আর `T`-র পার্থক্য?
- কখন হাতে `<string>` লিখতে হয়?
- T-র দরকার নেই বুঝবেন কীভাবে?
