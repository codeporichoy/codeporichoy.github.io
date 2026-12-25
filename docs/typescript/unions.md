# ৯. Union ও Literal: "এটি অথবা ওটি"

> **এই অধ্যায় শেষে পারবেন:** "শুধু এই কয়টি মানই চলবে" কথাটি type দিয়ে বলতে, আর বানান-ভুল অসম্ভব করতে।
>
> **আগে জানা দরকার:** [মূল Type](./basic-types), [Object](./objects-and-interfaces)

## গল্প দিয়ে শুরু

দোকানের app-এ order-এর অবস্থা রাখা হয় `status: string`। একজন লিখল `"done"`, আরেকজন `"Done"`, তৃতীয়জন `"finished"`। Report-এ তিন রকম "শেষ"। কারও দোষ নেই, কারণ `string` বলেছিল **যা খুশি লেখো**।

## সহজ করে ভাবুন: রেস্তোরাঁর menu

"কী খাবেন?" জিজ্ঞেস করলে যে কেউ যা খুশি বলবে। Menu হাতে দিলে শুধু যা আছে তাই বলবে। `string` হলো খোলা প্রশ্ন। `"small" | "large"` হলো menu। `|` পড়ুন **"অথবা"**।

## কোডে দেখি

### ১. Menu বানানো

```ts
type Status = "waiting" | "cooking" | "done";

let status: Status = "waiting";
status = "done";
status = "finished";
status = "Done";
```

```text [tsc]
main.ts(5,1): error TS2322: Type '"finished"' is not assignable to type 'Status'.
main.ts(6,1): error TS2820: Type '"Done"' is not assignable to type 'Status'. Did you mean '"done"'?
```

দ্বিতীয় সুবিধা: editor-এ `status = "` লিখলেই তিনটি নাম সাজেশনে চলে আসে।

### ২. সংখ্যা, boolean, মিশ্র

```ts
type Dice = 1 | 2 | 3 | 4 | 5 | 6;
type Id = string | number;
type Discount = number | "none";

const roll: Dice = 4;
const ids: Id[] = [7, "A-12"];
const off: Discount = "none";
console.log(roll, ids, off);
```

```text [আউটপুট]
4 [ 7, 'A-12' ] none
```

### ৩. Union-এ শুধু যা **সবার** আছে

```ts
function show(id: string | number) {
  id.toString();
  id.toUpperCase();
}
```

```text [tsc]
main.ts(3,6): error TS2339: Property 'toUpperCase' does not exist on type 'string | number'.
  Property 'toUpperCase' does not exist on type 'number'.
```

`toString` দুজনেরই আছে। `toUpperCase` শুধু string-এর, তাই মানা: number এলে ভেঙে পড়বে। আগে জেনে নিতে হবে কোনটি, পরের অধ্যায়ের ([Narrowing](./narrowing)) পুরো কাজ এটিই।

### ৪. `as const`: তালিকা থেকেই type

একই নাম দুবার লিখতে না চাইলে:

```ts
const sizes = ["small", "medium", "large"] as const;
//    ^? readonly ["small", "medium", "large"]
type Size = (typeof sizes)[number];
//   ^? "large" | "medium" | "small"

function price(size: Size) {
  return { small: 15, medium: 20, large: 25 }[size];
}
for (const size of sizes) console.log(size, price(size));
```

```text [আউটপুট]
small 15
medium 20
large 25
```

`as const` বলে "এর কিছুই বদলাবে না", তাই TypeScript ঠিক মানগুলোই মনে রাখে। `(typeof sizes)[number]` পড়ুন: "`sizes`-এর যেকোনো একটি ঘরে যা থাকে"। তালিকায় একটি যোগ করলে type-ও নিজে বদলায়।

### ৫. একটি ফাঁদ: `string` হয়ে যাওয়া

```ts
type Size = "small" | "large";
const order = (size: Size) => size;

const setting = { size: "small" };
order(setting.size);
```

```text [tsc]
main.ts(5,7): error TS2345: Argument of type 'string' is not assignable to parameter of type 'Size'.
```

`setting.size` পরে বদলাতে পারে, তাই তার type `string`। তিনটি সমাধান: `{ size: "small" } as const`, বা `const setting: { size: Size } = ...`, বা [`satisfies`](./assertions)।

## বলুন তো, আউটপুট কী?

```ts
type Level = "low" | "high";
const levels: Record<Level, number> = { low: 1 };
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(2,7): error TS2741: Property 'high' is missing in type '{ low: number; }' but required in type 'Record<Level, number>'.
```

`Record<Level, number>` মানে menu-র **প্রতিটি** নাম থাকতেই হবে। `high` বাদ, তাই ভুল। নতুন একটি level যোগ করলে TypeScript নিজেই দেখিয়ে দেবে কোন কোন জায়গায় বসাতে বাকি।
:::

## সাধারণ ভুল

**১. `boolean` দিয়ে তিন অবস্থা।** `isDone`, `isCooking` দুটিই `true` হলে? একটি `status` union রাখুন।

**২. `"small" | string`।** পুরোটাই `string` হয়ে যায়, menu-র লাভ শেষ।

**৩. `(string | number)[]` আর `string[] | number[]` এক ভাবা।** প্রথমটিতে মেশানো চলে, দ্বিতীয়টিতে সব এক ধরনের।

## পাঁচ লাইনে সারাংশ

1. `|` মানে অথবা।
2. Literal union হলো menu।
3. Union-এ সবার যা আছে শুধু তা।
4. `as const` মানগুলো ধরে রাখে।
5. তিন অবস্থায় boolean নয়, union।

## নিজেকে যাচাই করুন

**১. Union-এ কতগুলো রাখা যায়?**

::: details উত্তর
হাজারও চলে, তবে মানুষের পড়ার জন্য ৫-১০টি আরামের।
:::

**২. `|` আর `&`?**

::: details উত্তর
`|`: এটি অথবা ওটি। `&`: এটিও, ওটিও। ([type ও interface](./type-vs-interface))
:::

**৩. API থেকে `"Done"` এলে?**

::: details উত্তর
Type ধরবে না, সেটি চলার সময়ের ব্যাপার। ঢোকার দরজায় [যাচাই](./runtime-validation)।
:::

## হাতে-কলমে

সপ্তাহের দিনের তালিকা `as const` দিয়ে লিখে `Day` type বানান। `isWeekend(day: Day)` লিখুন (শুক্র ও শনি)।

::: details সমাধান
```ts
const days = ["sat", "sun", "mon", "tue", "wed", "thu", "fri"] as const;
type Day = (typeof days)[number];

const isWeekend = (day: Day) => day === "fri" || day === "sat";
console.log(days.filter(isWeekend));
```

```text [আউটপুট]
[ 'sat', 'fri' ]
```
:::

## রিভিশন

- `string`-এর বদলে literal union কেন?
- `(typeof sizes)[number]` পড়ুন বাংলায়?
- `Record<Status, ...>`-এর লাভ কী?
