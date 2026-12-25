# ২৮. Mapped Type: ঘরে ঘরে বদল

> **এই অধ্যায় শেষে পারবেন:** একটি type-এর প্রতিটি ঘরে একই নিয়ম চালিয়ে নতুন type বানাতে।
>
> **আগে জানা দরকার:** [keyof ও typeof](./keyof-typeof)

## গল্প দিয়ে শুরু

পাড়ার সব বাড়ির গেট সবুজ রং হবে। একে একে প্রতিটি বাড়িতে গিয়ে আলাদা কাগজে লেখা যায়: "১ নম্বর: সবুজ, ২ নম্বর: সবুজ..."। অথবা এক লাইনের নোটিশ: **"প্রতিটি বাড়ির জন্য: গেট সবুজ"**। Mapped type সেই এক লাইন।

## সহজ করে ভাবুন: type-এর `map`

Array-তে `list.map(x => ...)`। Type-এ:

`{ [K in keyof T]: ... }` পড়ুন: "T-র প্রতিটি ঘর K-র জন্য, ... বসাও"।

## কোডে দেখি

### ১. নিজে `Partial` বানানো

```ts
type MyPartial<T> = { [K in keyof T]?: T[K] };
type MyReadonly<T> = { readonly [K in keyof T]: T[K] };

type Item = { name: string; price: number };
type A = MyPartial<Item>;
//   ^? { name?: string; price?: number; }
type B = MyReadonly<Item>;
//   ^? { readonly name: string; readonly price: number; }
```

জাদুর `Partial` আসলে এক লাইন! `?` বসানো যায়, `-?` দিয়ে তুলে নেওয়াও যায়:

```ts
type Editable<T> = { -readonly [K in keyof T]-?: T[K] };
type Locked = { readonly id: number; readonly note?: string };
type Open = Editable<Locked>;
//   ^? { id: number; note: string; }
```

### ২. ভেতরের type বদলানো

```ts
type Flags<T> = { [K in keyof T]: boolean };
type Errors<T> = { [K in keyof T]?: string };

type Form = { name: string; age: number };
type Touched = Flags<Form>;
//   ^? { name: boolean; age: boolean; }

function validate(form: Form): Errors<Form> {
  const errors: Errors<Form> = {};
  if (!form.name) errors.name = "name is needed";
  if (form.age < 18) errors.age = "must be 18+";
  return errors;
}
console.log(validate({ name: "", age: 15 }));
```

```text [আউটপুট]
{ name: 'name is needed', age: 'must be 18+' }
```

Form-এ ঘর যোগ করলে `errors`-এও নিজে আসে, আর `errors.nmae` লেখা যায় না।

### ৩. ঘরের নাম বদলানো: `as`

```ts
type Getters<T> = {
  [K in keyof T & string as `get${Capitalize<K>}`]: () => T[K];
};
type Item = { name: string; price: number };
type ItemGetters = Getters<Item>;
//   ^? { getName: () => string; getPrice: () => number; }
const tea: ItemGetters = { getName: () => "tea", getPrice: () => 15 };
console.log(tea.getName(), tea.getPrice());
```

```text [আউটপুট]
tea 15
```

### ৪. কিছু ঘর ফেলে দেওয়া

নামের জায়গায় `never` দিলে ঘরটি উধাও:

```ts
type OnlyData<T> = {
  [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: T[K];
};
class User {
  id = 1;
  name = "Rina";
  greet() {
    return `hi ${this.name}`;
  }
}
type UserData = OnlyData<User>;
//   ^? { id: number; name: string; }
const data: UserData = { id: 1, name: "Rina" };
console.log(data);
```

```text [আউটপুট]
{ id: 1, name: 'Rina' }
```

(`X extends Y ? A : B` হলো type-এর `if`, [পরের অধ্যায়](./conditional-types)।)

### ৫. ভেতর পর্যন্ত: নিজেকে ডাকা

```ts
type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : { readonly [K in keyof T]: DeepReadonly<T[K]> };

type Shop = { name: string; owner: { name: string }; items: { price: number }[] };
declare const shop: DeepReadonly<Shop>;
shop.owner.name = "Mitu";
shop.items[0] = { price: 5 };
shop.items.push({ price: 5 });
```

```text [tsc]
main.ts(7,12): error TS2540: Cannot assign to 'name' because it is a read-only property.
main.ts(8,1): error TS2542: Index signature in type 'readonly { readonly price: number; }[]' only permits reading.
main.ts(9,12): error TS2339: Property 'push' does not exist on type 'readonly { readonly price: number; }[]'.
```

`Readonly` যা পারেনি ([আগের Part](./utility-types)), এটি পারে।

### ৬. ঘটনার নাম থেকে handler

```ts
type Events = { paid: { amount: number }; sent: { courier: string } };
type Handlers = {
  [K in keyof Events as `on${Capitalize<K>}`]?: (event: Events[K]) => void;
};
const handlers: Handlers = {
  onPaid: (event) => console.log("got", event.amount),
};
handlers.onPaid?.({ amount: 50 });
```

```text [আউটপুট]
got 50
```

React-এর `onClick`, `onChange` এভাবেই ভাবা।

## বলুন তো, কী তৈরি হবে?

```ts
type Pair<T> = { [K in keyof T]: [old: T[K], now: T[K]] };
type Change = Pair<{ price: number }>;
const c: Change = { price: [15, "20"] };
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(3,33): error TS2322: Type 'string' is not assignable to type 'number'.
```

`Change` হলো `{ price: [old: number, now: number] }`। প্রতিটি ঘর একটি জোড়া হয়ে গেছে, তাই `"20"` চলে না।
:::

## সাধারণ ভুল

**১. `interface`-এর ভেতরে `[K in ...]`।** শুধু `type`-এ চলে।

**২. `[key: string]: T`-এর সাথে গুলিয়ে ফেলা।** ওটি index signature: "যেকোনো নাম"। `in` মানে "এই তালিকার প্রতিটি নাম"।

**৩. পাঁচ স্তরের মধ্যে mapped type।** দেড় বছর পর নিজেই বুঝবেন না। নাম দিয়ে ভাঙুন, বা `type-fest`।

## পাঁচ লাইনে সারাংশ

1. `[K in keyof T]`: ঘরে ঘরে।
2. `?` ও `readonly` বসে, `-` দিয়ে ওঠে।
3. `as` দিয়ে নাম বদল।
4. `never` নাম মানে ঘর উধাও।
5. নিজেকে ডাকলে ভেতর পর্যন্ত।

## নিজেকে যাচাই করুন

**১. Union-এর উপর?**

::: details উত্তর
চলে: `{ [K in "a" | "b"]: number }`, এটিই `Record<"a" | "b", number>`।
:::

**২. Array-তে mapped type দিলে?**

::: details উত্তর
Array-ই থাকে, প্রতিটি ঘর বদলায়।
:::

**৩. `keyof T & string` কেন?**

::: details উত্তর
চাবি number বা symbol-ও হতে পারে, লেখার সাথে জুড়তে শুধু string দরকার।
:::

## হাতে-কলমে

`Nullable<T>` (প্রতিটি ঘর `| null`) আর `Stringify<T>` (প্রতিটি ঘর `string`, form-এর input-এর মতো) লিখুন।

::: details সমাধান
```ts
type Nullable<T> = { [K in keyof T]: T[K] | null };
type Stringify<T> = { [K in keyof T]: string };

type Item = { name: string; price: number };
type A = Nullable<Item>;
//   ^? { name: string | null; price: number | null; }
type B = Stringify<Item>;
//   ^? { name: string; price: string; }
const input: B = { name: "tea", price: "15" };
console.log(Number(input.price) + 1);
```

```text [আউটপুট]
16
```
:::

## রিভিশন

- `Partial` নিজে লিখুন, না দেখে?
- `-?` কী করে?
- একটি ঘর উধাও করবেন কীভাবে?
