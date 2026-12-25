# ২৯. Conditional Type ও infer: type-এর if

> **এই অধ্যায় শেষে পারবেন:** "এমন হলে এটি, নইলে ওটি" type-এ লিখতে, আর একটি type-এর ভেতর থেকে টুকরো বের করতে।
>
> **আগে জানা দরকার:** [Mapped type](./mapped-types)

## গল্প দিয়ে শুরু

ডাকঘরের বাছাই যন্ত্র। খাম এলে "চিঠি" বাক্সে, পার্সেল এলে "পার্সেল" বাক্সে। আর একটি বিশেষ হাত আছে, যেটি পার্সেল **খুলে ভেতরের জিনিসটি** দেয়। `extends ? :` হলো বাছাই, `infer` হলো সেই হাত।

## সহজ করে ভাবুন: প্রশ্ন, আর খোলা

`T extends string ? "text" : "other"` পড়ুন: "T কি string-এর মধ্যে পড়ে? পড়লে `"text"`, নইলে `"other"`।" ঠিক JavaScript-এর `? :`, শুধু type-এর জগতে।

## কোডে দেখি

### ১. type-এর `if`

```ts
type Kind<T> = T extends string ? "text" : T extends number ? "number" : "other";
type A = Kind<"tea">;
//   ^? "text"
type B = Kind<15>;
//   ^? "number"
type C = Kind<boolean[]>;
//   ^? "other"
```

### ২. `infer`: ভেতরেরটি বের করা

```ts
type ItemOf<T> = T extends readonly (infer U)[] ? U : never;
type A = ItemOf<string[]>;
//   ^? string
type Unwrap<T> = T extends Promise<infer U> ? Unwrap<U> : T;
type B = Unwrap<Promise<Promise<number>>>;
//   ^? number
type FirstArg<F> = F extends (first: infer A, ...rest: never[]) => unknown ? A : never;
type C = FirstArg<(id: number, name: string) => void>;
//   ^? number
```

`infer U` পড়ুন: "এখানে যা-ই থাকুক, নাম দাও U"। `ReturnType`, `Awaited`, `Parameters` ভেতরে ঠিক এটুকুই।

### ৩. Union-এ সবার জন্য আলাদা আলাদা

```ts
type ToArray<T> = T extends unknown ? T[] : never;
type A = ToArray<string | number>;
//   ^? string[] | number[]
type Together<T> = [T] extends [unknown] ? T[] : never;
type B = Together<string | number>;
//   ^? (string | number)[]
type MyExclude<T, U> = T extends U ? never : T;
type C = MyExclude<"a" | "b" | "c", "b">;
//   ^? "a" | "c"
```

Union দিলে প্রশ্নটি **প্রতিটি সদস্যকে আলাদা** করা হয়, তারপর উত্তরগুলো জোড়া। এর নাম distribution। না চাইলে `[T]` দিয়ে মুড়ে দিন। `Exclude` এই নিয়মেই চলে: `"b"` হয়ে যায় `never`, আর union থেকে `never` ঝরে পড়ে।

### ৪. কাজের উদাহরণ: Tag দেওয়া union-এ `Omit`

```ts
type Event =
  | { id: number; type: "paid"; amount: number }
  | { id: number; type: "sent"; courier: string };

type Broken = Omit<Event, "id">;
//   ^? { type: "paid" | "sent"; }
type EachOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type NewEvent = EachOmit<Event, "id">;

const ok: NewEvent = { type: "paid", amount: 50 };
const bad: NewEvent = { type: "paid", courier: "Karim" };
const oops: Broken = { type: "paid" };
```

```text [tsc]
main.ts(11,39): error TS2353: Object literal may only specify known properties, and 'courier' does not exist in type 'Omit<{ id: number; type: "paid"; amount: number; }, "id">'.
```

সাধারণ `Omit` union-টি চেপে শুধু common ঘর (`type`) রেখেছে, তাই `amount` ছাড়াও `oops` পাশ! `T extends unknown ?` সেই "আলাদা আলাদা করো" কৌশল।

### ৫. Function-এর ফেরত শর্তে

```ts
type Options = { full?: boolean };
type User = { id: number; name: string };
type Loaded<O extends Options> = O extends { full: true } ? User & { orders: string[] } : User;

function load<const O extends Options>(id: number, options?: O): Loaded<O>;
function load(id: number, options: Options = {}): User | (User & { orders: string[] }) {
  const user = { id, name: "Rina" };
  return options.full ? { ...user, orders: ["tea"] } : user;
}
console.log(load(1, { full: true }).orders, load(2).name);
```

```text [আউটপুট]
[ 'tea' ] Rina
```

ভেতরে TypeScript এই শর্ত মেলাতে পারে না, তাই বাইরে overload, ভেতরে সাধারণ type। এমন কোড কম লিখুন, `loadUser` আর `loadFullUser` দুটি function প্রায়ই ভালো।

## বলুন তো, কী আসবে?

```ts
type Is<T> = T extends string ? "yes" : "no";
type A = Is<string | number>;
type B = Is<never>;
const a: A[] = ["yes", "no"];
console.log(a.length);
```

::: details উত্তর দেখুন
```text [আউটপুট]
2
```

`A` হলো `"yes" | "no"` (দুজনকে আলাদা জিজ্ঞেস করা হয়েছে)। আর `B` হলো `never`: `never` মানে খালি union, জিজ্ঞেস করার **কেউ নেই**, তাই উত্তরও নেই। `never` ধরতে `[T] extends [never]`।
:::

## সাধারণ ভুল

**১. `extends`-কে `===` ভাবা।** মানে "এর মধ্যে পড়ে"। `"a" extends string` সত্যি, উল্টোটি নয়।

**২. `any` দিলে কী হয় ভুলে যাওয়া।** `Is<any>` হলো `"yes" | "no"`: `any` দুদিকেই যায়।

**৩. সাধারণ কাজে conditional।** Overload বা union যথেষ্ট হলে সেটিই। এগুলো মূলত library লেখার হাতিয়ার।

## পাঁচ লাইনে সারাংশ

1. `T extends X ? A : B`: type-এর if।
2. `infer U`: ভেতরেরটির নাম দাও।
3. Union-এ একে একে জিজ্ঞাসা।
4. `[T]` মুড়লে একসাথে।
5. `never` মানে জিজ্ঞাসার কেউ নেই।

## নিজেকে যাচাই করুন

**১. `infer U extends string` কী?**

::: details উত্তর
বের করো, আর সেটি string হলে তবেই মিলল ধরো।
:::

**২. নিজেকে কতবার ডাকা যায়?**

::: details উত্তর
সীমা আছে। পেরোলে error: "Type instantiation is excessively deep and possibly infinite"।
:::

**৩. বোঝা যাচ্ছে না কী হচ্ছে, debug?**

::: details উত্তর
মাঝের প্রতিটি ধাপে `type Step1 = ...` লিখে mouse রাখুন।
:::

## হাতে-কলমে

`EventOf<H>` লিখুন: `{ onPaid: (e: { amount: number }) => void }` থেকে `{ amount: number }` বের করবে।

::: details সমাধান
```ts
type EventOf<H> = H extends (event: infer E) => void ? E : never;
type Handlers = {
  onPaid: (e: { amount: number }) => void;
  onSent: (e: { courier: string }) => void;
};
type Paid = EventOf<Handlers["onPaid"]>;
//   ^? { amount: number; }
type Any = EventOf<Handlers[keyof Handlers]>;
//   ^? { amount: number; } | { courier: string; }
const paid: Paid = { amount: 50 };
console.log(paid);
```

```text [আউটপুট]
{ amount: 50 }
```
:::

## রিভিশন

- `infer` কী করে, এক লাইনে?
- Distribution কী, আর থামাবেন কীভাবে?
- `Is<never>` কেন `never`?
