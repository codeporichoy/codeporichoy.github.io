# ২৬. Utility Type: তৈরি হাতিয়ারের বাক্স

> **এই অধ্যায় শেষে পারবেন:** একটি type থেকে বাকিগুলো বানাতে (`Partial`, `Pick`, `Omit`...), একই ঘর বারবার না লিখে।
>
> **আগে জানা দরকার:** [Generic-এ শর্ত](./generic-constraints)

## গল্প দিয়ে শুরু

একটি passport ছবি তুলেছেন। Visa-র জন্য ছোট কপি, ID card-এর জন্য আরও ছোট, একটিতে মুখটুকু। প্রতিবার studio-তে যান না, **একই ছবি কেটে নেন**। `User` type-ও একবার লিখুন। Form-এর জন্য, update-এর জন্য, বাইরে দেখানোর জন্য সেটিই কেটে নিন।

## সহজ করে ভাবুন: কাঁচি, আঠা, ছাঁকনি

| হাতিয়ার | কাজ |
| --- | --- |
| `Partial<T>` / `Required<T>` | সব ঘর ঐচ্ছিক / বাধ্যতামূলক |
| `Readonly<T>` | সব ঘর শুধু পড়ার |
| `Pick<T, K>` / `Omit<T, K>` | এই ঘরগুলো রাখো / বাদ দাও |
| `Record<K, V>` | এই নামগুলো, প্রতিটিতে V |
| `Extract<U, X>` / `Exclude<U, X>` | Union থেকে রাখো / বাদ দাও |
| `NonNullable<T>` | `null`, `undefined` বাদ |
| `ReturnType<F>` / `Parameters<F>` | Function থেকে ফেরত / parameter |
| `Awaited<T>` | Promise খুলে |

## কোডে দেখি

### ১. একটি `User`, চারটি রূপ

```ts
type User = {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  phone?: string;
};

type NewUser = Omit<User, "id" | "passwordHash"> & { password: string };
type UserPatch = Partial<Pick<User, "name" | "email" | "phone">>;
//   ^? { name?: string; email?: string; phone?: string; }
type PublicUser = Pick<User, "id" | "name">;
//   ^? { id: number; name: string; }

function toPublic({ id, name }: User): PublicUser {
  return { id, name };
}
const rina: User = { id: 1, name: "Rina", email: "r@example.com", passwordHash: "x9" };
const patch: UserPatch = { name: "Rina Khan" };
const form: NewUser = { name: "Mitu", email: "m@example.com", password: "secret" };
console.log(toPublic({ ...rina, ...patch }), form.name);
```

```text [আউটপুট]
{ id: 1, name: 'Rina Khan' } Mitu
```

`User`-এ ঘর যোগ বা নাম বদলালে বাকিগুলো নিজে বদলায়, বা লাল হয়ে জানায়।

::: warning Type কাটলেও ডেটা কাটে না
`const p: PublicUser = rina` লিখলে লাল দাগ নেই, কিন্তু `passwordHash` **ভেতরে রয়ে যায়** আর JSON-এ চলে যেতে পারে। `toPublic`-এর মতো সত্যি সত্যি বেছে নিন।
:::

### ২. Union ছাঁকা

```ts
type Status = "waiting" | "cooking" | "done" | "cancelled";
type Active = Exclude<Status, "done" | "cancelled">;
//   ^? "cooking" | "waiting"
type Ended = Extract<Status, "done" | "cancelled" | "lost">;
//   ^? "cancelled" | "done"
type City = NonNullable<string | null | undefined>;
//   ^? string
const active: Active[] = ["waiting", "cooking"];
console.log(active);
```

```text [আউটপুট]
[ 'waiting', 'cooking' ]
```

### ৩. `Record`: কিছু যেন বাদ না পড়ে

```ts
type Status = "waiting" | "cooking" | "done";
const color: Record<Status, string> = {
  waiting: "gray",
  cooking: "orange",
};
const some: Partial<Record<Status, string>> = { done: "green" };
some.done.length;
```

```text [tsc]
main.ts(2,7): error TS2741: Property 'done' is missing in type '{ waiting: string; cooking: string; }' but required in type 'Record<Status, string>'.
main.ts(7,1): error TS18048: 'some.done' is possibly 'undefined'.
```

### ৪. Function থেকে type

অন্যের library type export করেনি? Function-টি থেকেই তুলে নিন:

```ts
async function loadShop(id: number, full = false) {
  return { id, name: "Rina Tea", items: full ? ["tea"] : [] };
}
type Shop = Awaited<ReturnType<typeof loadShop>>;
//   ^? { id: number; name: string; items: string[]; }
type Args = Parameters<typeof loadShop>;
//   ^? [id: number, full?: boolean | undefined]
const args: Args = [7, true];
const shop: Shop = await loadShop(...args);
console.log(shop);
```

```text [আউটপুট]
{ id: 7, name: 'Rina Tea', items: [ 'tea' ] }
```

### ৫. ভেতর পর্যন্ত নয়

```ts
type Settings = { theme: { color: string; size: number } };

const patch: Partial<Settings> = { theme: { color: "green" } };
const fixed: Readonly<Settings> = { theme: { color: "red", size: 1 } };
fixed.theme.color = "blue";
```

```text [tsc]
main.ts(3,36): error TS2741: Property 'size' is missing in type '{ color: string; }' but required in type '{ color: string; size: number; }'.
```

`Partial` আর `Readonly` শুধু **উপরের স্তরে**। তাই প্রথমটি লাল (ভেতরে `size` লাগবেই), আর শেষ লাইনে কোনো আপত্তি নেই! ভেতর পর্যন্ত চাইলে নিজে বানাতে হয় ([Mapped type](./mapped-types))।

## বলুন তো, কোনটিতে লাল দাগ?

```ts
type User = { id: number; name: string };
type A = Omit<User, "nmae">;
type B = Pick<User, "nmae">;
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(3,21): error TS2344: Type '"nmae"' does not satisfy the constraint 'keyof User'.
```

শুধু `Pick`-এ! `Omit` যেকোনো নাম নেয়, বানান ভুল হলেও চুপ, তাই কিছুই বাদ পড়ে না। গোপন ঘর বাদ দিতে `Omit`-এর চেয়ে যা দেখাবেন তা `Pick` করাই নিরাপদ: নতুন গোপন ঘর যোগ হলেও ফাঁস হবে না।
:::

## সাধারণ ভুল

**১. `Partial<User>` দিয়ে সব function।** তখন ভেতরে সব ঘরে `undefined` দেখতে হয়। শুধু update-এ।

**২. Tag দেওয়া union-এ `Omit`।** পুরো union চেপে এক হয়ে যায়, tag-এর লাভ শেষ। আলাদা আলাদা করুন ([Conditional](./conditional-types)-এ উপায়)।

**৩. `Pick<Omit<Partial<...>>>` তিন স্তর।** পড়া যায় না। মাঝে নাম দিন।

## পাঁচ লাইনে সারাংশ

1. একটি মূল type, বাকি কাটা।
2. `Pick` রাখে, `Omit` ফেলে।
3. `Record` সব নাম চায়।
4. `Awaited<ReturnType<...>>` দিয়ে তুলে নিন।
5. Type কাটলে ডেটা কাটে না।

## নিজেকে যাচাই করুন

**১. `Omit` না `Exclude`?**

::: details উত্তর
`Omit` object-এর ঘর বাদ দেয়। `Exclude` union-এর সদস্য।
:::

**২. লেখার হাতিয়ার আছে?**

::: details উত্তর
আছে: `Uppercase`, `Lowercase`, `Capitalize`, `Uncapitalize`। [Template literal](./template-literal-types)-এ।
:::

**৩. আরও চাই?**

::: details উত্তর
`type-fest` package-এ শতাধিক তৈরি আছে।
:::

## হাতে-কলমে

`Product` (`id`, `name`, `price`, `cost`, `createdAt`) থেকে তিনটি type কাটুন: দোকানে দেখানোর (`cost` ছাড়া, `createdAt` ছাড়া), নতুন বানানোর (`id` ও `createdAt` ছাড়া), বদলানোর (`id` লাগবেই, বাকি ঐচ্ছিক)।

::: details সমাধান
```ts
type Product = { id: number; name: string; price: number; cost: number; createdAt: Date };

type ShopProduct = Pick<Product, "id" | "name" | "price">;
type NewProduct = Omit<Product, "id" | "createdAt">;
type ProductPatch = Pick<Product, "id"> & Partial<NewProduct>;

const patch: ProductPatch = { id: 7, price: 20 };
const fresh: NewProduct = { name: "tea", price: 15, cost: 6 };
const shown: ShopProduct = { id: 7, name: fresh.name, price: patch.price ?? fresh.price };
console.log(shown);
```

```text [আউটপুট]
{ id: 7, name: 'tea', price: 20 }
```
:::

## রিভিশন

- `Pick` কেন `Omit`-এর চেয়ে নিরাপদ?
- Function থেকে ফেরতের type তোলার লাইনটি?
- `Partial` ভেতরের স্তরে কী করে?
