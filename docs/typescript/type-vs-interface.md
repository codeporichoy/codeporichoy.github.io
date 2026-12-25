# ১৪. type, interface ও জোড়া লাগানো

> **এই অধ্যায় শেষে পারবেন:** `type` আর `interface`-এর মধ্যে নিশ্চিন্তে একটি বেছে নিতে, আর ছোট type জুড়ে বড় type বানাতে।
>
> **আগে জানা দরকার:** [Object](./objects-and-interfaces), [Union](./unions)

## গল্প দিয়ে শুরু

নতুন team। প্রথম review-তেই তর্ক: "`interface` লেখো!" "না, `type`!" আধা ঘণ্টা গেল। Lego-র লাল আর নীল block নিয়ে ঝগড়া, অথচ দুটিই একইভাবে জোড়া লাগে। পার্থক্য আছে, তবে মাত্র **তিনটি** জায়গায়।

## সহজ করে ভাবুন: ছাপানো form ও আঠা

`interface` হলো ছাপানো form, পরে **নতুন ঘর জোড়া যায়**। `type` হলো যেকোনো জিনিসের **ডাকনাম**: form, union, tuple, function, সব।

## কোডে দেখি

### ১. একই কাজ, দুই লেখা

```ts
interface A { name: string }
interface A2 extends A { price: number }

type B = { name: string };
type B2 = B & { price: number };

const a: A2 = { name: "tea", price: 15 };
const b: B2 = a;
console.log(b);
```

```text [আউটপুট]
{ name: 'tea', price: 15 }
```

`&` পড়ুন **"এবং"**: দুটির সব ঘরই থাকতে হবে।

### ২. তিনটি পার্থক্য

**`type` যা পারে, `interface` পারে না:** object ছাড়া বাকি সব।

```ts
type Size = "small" | "large";
type Pair = [string, number];
type Rule = (x: number) => number;
type Id = string | number;
const pair: Pair = ["tea", 3];
console.log(pair);
```

```text [আউটপুট]
[ 'tea', 3 ]
```

**`interface` যা পারে:** একই নামে দুবার লিখলে **মিশে যায়**।

```ts
interface Theme { color: string }
interface Theme { font: string }
const t: Theme = { color: "green", font: "Hind" };
console.log(t);
```

```text [আউটপুট]
{ color: 'green', font: 'Hind' }
```

Library-র type বাড়াতে এটিই ভরসা ([Declaration](./declaration-files))। কিন্তু নিজের কোডে ভুল করে একই নাম দিলে চুপচাপ মিশবে। `type`-এ সাথে সাথে ধরা পড়ে:

```ts
type Theme = { color: string };
type Theme = { font: string };
```

```text [tsc]
main.ts(1,6): error TS2300: Duplicate identifier 'Theme'.
main.ts(2,6): error TS2300: Duplicate identifier 'Theme'.
```

**সংঘর্ষ হলে:** `extends` চেঁচায়, `&` চুপ করে `never` বানায়।

```ts
interface Base { id: number }
interface User extends Base { id: string }

type Mixed = { id: number } & { id: string };
type Id = Mixed["id"];
//   ^? never
```

```text [tsc]
main.ts(2,11): error TS2430: Interface 'User' incorrectly extends interface 'Base'.
  Types of property 'id' are incompatible.
    Type 'string' is not assignable to type 'number'.
```

### ৩. তাহলে কোনটি?

| কাজ | নিন |
| --- | --- |
| Union, tuple, function | `type` (উপায়ও নেই) |
| Library-র বাইরে দেওয়া object | `interface` (অন্যরা বাড়াতে পারে) |
| Class যা মানবে ([`implements`](./oop)) | `interface` |
| বাকি সব object | team যা ঠিক করেছে |

**একটি বেছে নিয়ে সবখানে তাই।** এই বই `type` লেখে।

### ৪. ছোট থেকে বড়

```ts
type Timestamps = { createdAt: Date; updatedAt: Date };
type WithId<T> = T & { id: number };

type Item = { name: string; price: number };
type SavedItem = WithId<Item> & Timestamps;

const now = new Date("2026-12-25T10:00:00Z");
const tea: SavedItem = { id: 1, name: "tea", price: 15, createdAt: now, updatedAt: now };
console.log(tea.id, tea.name, tea.createdAt.toISOString());
```

```text [আউটপুট]
1 tea 2026-12-25T10:00:00.000Z
```

যা বারবার আসে (`id`, সময়) একবার লিখে জুড়ে দিন।

### ৫. Union-এর সাথে `&`

```ts
type Payment = { amount: number } & (
  | { method: "cash" }
  | { method: "card"; last4: string }
);
const p: Payment = { amount: 50, method: "card", last4: "1234" };
if (p.method === "card") console.log(p.amount, p.last4);
```

```text [আউটপুট]
50 1234
```

সবার যা এক (`amount`) বাইরে, যা আলাদা ভেতরে।

## বলুন তো, কোনটি বাদ পড়ল?

```ts
type A = { a: number };
type B = { b: number };
const both: A & B = { a: 1 };
const either: A | B = { a: 1 };
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(3,7): error TS2322: Type '{ a: number; }' is not assignable to type 'A & B'.
  Property 'b' is missing in type '{ a: number; }' but required in type 'B'.
```

`&` মানে দুটিই চাই, তাই `b` ছাড়া চলে না। `|`-তে একটি হলেই হয়। মনে রাখুন: object-এ `&` ঘর **বাড়ায়**, `|` সম্ভাবনা বাড়ায়।
:::

## সাধারণ ভুল

**১. `interface IUser` নাম।** পুরোনো অভ্যাস। শুধু `User`।

**২. দশটি `&` পরপর।** Error পড়া যায় না, compiler-ও ধীর। `interface ... extends` বা একটি পুরো type।

**৩. `type`-কে চলার সময় খোঁজা।** `type`, `interface` দুটিই মুছে যায়। `instanceof User` চলবে শুধু class-এ।

## পাঁচ লাইনে সারাংশ

1. Object-এ দুটি প্রায় সমান।
2. Union, tuple, function: `type`।
3. একই নামে `interface` মিশে যায়।
4. `&` সব চাই, `|` একটি হলেই।
5. একটি বেছে সবখানে তাই।

## নিজেকে যাচাই করুন

**১. গতিতে পার্থক্য?**

::: details উত্তর
বড় project-এ `interface extends` compiler-এর জন্য `&`-এর চেয়ে একটু হালকা।
:::

**২. `interface` কি `type`-কে `extends` করতে পারে?**

::: details উত্তর
পারে, object হলে। উল্টো দিকেও `&` দিয়ে।
:::

**৩. পুরোনো project-এ দুটিই মিশে আছে, বদলাব?**

::: details উত্তর
না। নতুন যা লিখবেন তা একভাবে, বা lint-এর `consistent-type-definitions`।
:::

## হাতে-কলমে

`Animal` (নাম), `CanFly` (কত উঁচু), `CanSwim` (কত গভীর) তিনটি type লিখে `Duck` বানান জুড়ে, নতুন ঘর না লিখে।

::: details সমাধান
```ts
type Animal = { name: string };
type CanFly = { maxHeight: number };
type CanSwim = { maxDepth: number };
type Duck = Animal & CanFly & CanSwim;

const duck: Duck = { name: "Hashi", maxHeight: 1200, maxDepth: 2 };
console.log(duck);
```

```text [আউটপুট]
{ name: 'Hashi', maxHeight: 1200, maxDepth: 2 }
```
:::

## রিভিশন

- তিনটি পার্থক্য কী কী?
- `&` আর `extends`-এ সংঘর্ষ হলে কী হয়?
- `interface` মিশে যাওয়া কোথায় কাজে লাগে?
