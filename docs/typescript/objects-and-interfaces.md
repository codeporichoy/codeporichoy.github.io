# ৬. Object-এর গঠন: type ও interface

> **এই অধ্যায় শেষে পারবেন:** নিজের ডেটার আকৃতি একবার লিখে সবখানে ব্যবহার করতে, আর বানান-ভুল ধরাতে।
>
> **আগে জানা দরকার:** [Array ও Tuple](./arrays-tuples)

## গল্প দিয়ে শুরু

ভর্তির form। নাম আছে, জন্মতারিখ আছে, "মাঝের নাম (যদি থাকে)" আছে। প্রতিবার সাদা কাগজে লিখতে দিলে কেউ জন্মতারিখ ভুলত, কেউ "মোবইল" লিখত। **একবার form ছাপালে** সবাই একই ঘর পূরণ করে। Object-এর type হলো সেই ছাপানো form।

## সহজ করে ভাবুন: ছাপানো form

| Form-এ | TypeScript-এ |
| --- | --- |
| ঘরের নাম | property |
| "শুধু সংখ্যা" | `price: number` |
| "যদি থাকে" | `note?: string` |
| "অফিস পূরণ করবে, বদলাবেন না" | `readonly id: number` |

## কোডে দেখি

### ১. একটি type বানানো

```ts
type Item = {
  readonly id: number;
  name: string;
  price: number;
  note?: string;
};

const tea: Item = { id: 1, name: "tea", price: 15 };
const cake: Item = { id: 2, name: "cake", price: 40, note: "no egg" };

function label(item: Item) {
  return `${item.name}: ${item.price} taka`;
}
console.log([tea, cake].map(label));
```

```text [আউটপুট]
[ 'tea: 15 taka', 'cake: 40 taka' ]
```

### ২. কী কী ধরে

```ts
type Item = { readonly id: number; name: string; price: number; note?: string };

const a: Item = { id: 1, name: "tea" };
const b: Item = { id: 1, name: "tea", pirce: 15 };
const c: Item = { id: 1, name: "tea", price: 15 };
c.id = 9;
c.note.toUpperCase();
```

```text [tsc]
main.ts(3,7): error TS2741: Property 'price' is missing in type '{ id: number; name: string; }' but required in type 'Item'.
main.ts(4,39): error TS2561: Object literal may only specify known properties, but 'pirce' does not exist in type 'Item'. Did you mean to write 'price'?
main.ts(6,3): error TS2540: Cannot assign to 'id' because it is a read-only property.
main.ts(7,1): error TS18048: 'c.note' is possibly 'undefined'.
```

চারটি ভুল, চারটিই ধরা:

1. `price` দিতে ভুলেছি
2. বানান ভুল, ঠিকটি কী হতে পারে তাও বলেছে
3. `readonly` বদলাতে গেছি
4. `note` নাও থাকতে পারে

### ৩. `interface`: আরেকভাবে একই কথা

```ts
interface Customer {
  name: string;
  phone?: string;
}
interface Member extends Customer {
  points: number;
}
const rina: Member = { name: "Rina", points: 120 };
console.log(rina);
```

```text [আউটপুট]
{ name: 'Rina', points: 120 }
```

`type` না `interface`? দুটিই চলে। এই বইয়ে `type` লিখব, library-র মতো বাড়ানোর জিনিসে `interface`। তুলনা [অধ্যায় ১৪-এ](./type-vs-interface)।

### ৪. ভেতরে ভেতরে

```ts
type Order = {
  customer: { name: string; phone?: string };
  items: { name: string; count: number }[];
};
const order: Order = {
  customer: { name: "Mitu" },
  items: [{ name: "tea", count: 2 }],
};
console.log(order.customer.phone?.length ?? "no phone");
console.log(order.items[0]?.count);
```

```text [আউটপুট]
no phone
2
```

ভেতরের টুকরোগুলোর আলাদা নাম দিলে (`type Line = ...`) পড়া আর আবার ব্যবহার, দুটিই সহজ হয়।

### ৫. আকৃতিই সব, নাম নয়

```ts
type Item = { name: string; price: number };

const book = { name: "Git", price: 300, pages: 120 };
const show = (item: Item) => `${item.name} ${item.price}`;
console.log(show(book));
```

```text [আউটপুট]
Git 300
```

`book`-কে কোথাও `Item` বলিনি, তবু চলল: দরকারি ঘরগুলো আছে, এটুকুই যথেষ্ট। একে বলে **structural typing** ("হাঁসের মতো ডাকলে হাঁস")।

কিন্তু সরাসরি লিখলে বাড়তি ঘরে লাল দাগ, কারণ তখন সেটি প্রায় নিশ্চিত বানান ভুল:

```ts
type Item = { name: string; price: number };
const show = (item: Item) => `${item.name} ${item.price}`;
show({ name: "Git", price: 300, pages: 120 });
```

```text [tsc]
main.ts(3,33): error TS2353: Object literal may only specify known properties, and 'pages' does not exist in type 'Item'.
```

### ৬. ঘরের নাম আগে জানা নেই: `Record`

```ts
const stock: Record<string, number> = { tea: 40, cake: 3 };
stock["biscuit"] = 12;
const left = stock["coffee"];
//    ^? number | undefined
console.log(left ?? 0, Object.keys(stock));
```

```text [আউটপুট]
0 [ 'tea', 'cake', 'biscuit' ]
```

## বলুন তো, চলবে?

```ts
type Point = { x: number; y: number };
const p: Point = { x: 1, y: 2 };
const q = { ...p, z: 3 };
const r: Point = q;
r.z;
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(5,3): error TS2339: Property 'z' does not exist on type 'Point'.
```

`const r: Point = q` চলে (দরকারি ঘর আছে)। কিন্তু এরপর `r`-কে TypeScript শুধু `Point` হিসেবে চেনে, তাই `r.z`-এ লাল দাগ। ঘরটি চলার সময় সত্যিই আছে, তবু **type যা বলে তার বাইরে যাওয়া যায় না**।
:::

## সাধারণ ভুল

**১. `object` বা `{}` type হিসেবে।** প্রায় কিছুই বলে না, `{}`-এ সংখ্যাও ঢোকে। ঘরগুলো লিখুন।

**২. `note: string | undefined` আর `note?: string` এক ভাবা।** প্রথমটিতে ঘরটি লিখতেই হবে (মান `undefined` হলেও), দ্বিতীয়টিতে বাদ দেওয়া যায়।

**৩. `readonly`-কে চলার সময়ের তালা ভাবা।** শুধু `tsc` আটকায়। সত্যিকার তালা: `Object.freeze`।

## পাঁচ লাইনে সারাংশ

1. Object-এর type একটি ছাপানো form।
2. `?` মানে নাও থাকতে পারে।
3. `readonly` মানে বদলাব না।
4. আকৃতি মিললেই চলে, নাম নয়।
5. অজানা চাবিতে `Record`।

## নিজেকে যাচাই করুন

**১. `Record<string, number>` না `Map`?**

::: details উত্তর
চাবি বারবার যোগ-বাদ হলে `Map`। JSON-এ পাঠাতে হলে object।
:::

**২. Object-এর ভেতরে function?**

::: details উত্তর
`greet(name: string): string` বা `greet: (name: string) => string`।
:::

**৩. একটি বিশাল type ভালো, না কয়েকটি ছোট?**

::: details উত্তর
ছোট। `Customer`, `Line`, তারপর `Order`।
:::

## হাতে-কলমে

একটি `Student` type লিখুন: roll (বদলাবে না), নাম, বিষয়ের তালিকা, আর ঐচ্ছিক ফোন। তারপর `summary(student)` লিখুন: `"Rina (7): 2 subjects, no phone"`।

::: details সমাধান
```ts
type Student = {
  readonly roll: number;
  name: string;
  subjects: string[];
  phone?: string;
};
const summary = (s: Student) =>
  `${s.name} (${s.roll}): ${s.subjects.length} subjects, ${s.phone ?? "no phone"}`;

console.log(summary({ roll: 7, name: "Rina", subjects: ["Math", "ICT"] }));
```

```text [আউটপুট]
Rina (7): 2 subjects, no phone
```
:::

## রিভিশন

- `?` আর `| undefined`-এর পার্থক্য?
- Structural typing কী?
- বাড়তি ঘরে কখন লাল দাগ আসে, কখন আসে না?
