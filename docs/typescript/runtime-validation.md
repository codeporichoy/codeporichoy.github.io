# ৪০. চলার সময়ের পাহারা: Zod

> **এই অধ্যায় শেষে পারবেন:** বাইরে থেকে আসা ডেটা (form, API, ফাইল) দরজায় যাচাই করতে, আর একটি schema থেকেই type পেতে।
>
> **আগে জানা দরকার:** [any, unknown, never](./any-unknown-never), [Type Assertion](./assertions)

## গল্প দিয়ে শুরু

বিমানবন্দরে ticket-এ নাম লেখা "রিনা"। কিন্তু গেটে কেউ জিজ্ঞেস করে না, "আপনি রিনা তো?" ভেতরে ঢুকলেন অন্য কেউ। Ticket-এ লেখা থাকা আর **সত্যিই** সেই মানুষ হওয়া এক কথা নয়। TypeScript-এর type হলো ticket। গেটের পুলিশটি হলো runtime validation।

## সহজ করে ভাবুন: একবার, দরজায়

```mermaid
flowchart LR
  F[Form] --> G{"Schema: ঠিক আছে?"}
  A[অন্য API] --> G
  J[JSON ফাইল] --> G
  G -- হ্যাঁ --> C["ভেতরের কোড, type সত্যি"]
  G -- না --> E["স্পষ্ট error"]
```

ভেতরের কোডে আর কোথাও `if (typeof x === ...)` লাগে না।

## কোডে দেখি

### ১. সমস্যাটি

```ts
type Item = { name: string; price: number };
const item = JSON.parse('{ "name": "tea", "price": "15" }') as Item;
console.log(item.price + 5);
```

```text [আউটপুট]
155
```

`tsc` খুশি, আর ১৫ + ৫ হলো ১৫৫। `as` শুধু ticket-এ নাম লিখে দিয়েছে।

### ২. Schema: একটিই উৎস

```bash [চালাবেন না]
npm install zod
```

```ts
import { z } from "zod";

const Item = z.object({
  name: z.string().min(1),
  price: z.number().positive(),
  note: z.string().optional(),
});
type Item = z.infer<typeof Item>;
//   ^? { name: string; price: number; note?: string | undefined; }

const item = Item.parse({ name: "tea", price: 15, hacker: true });
console.log(item);
```

```text [আউটপুট]
{ name: 'tea', price: 15 }
```

- `Item` **মান** চলার সময় পাহারা দেয়, `Item` **type** লেখার সময়। একই নাম চলে, কারণ দুটি আলাদা জগৎ।
- অচেনা ঘর (`hacker`) ফেলে দেওয়া হলো। Error চাইলে `z.strictObject`।

### ৩. ভুল হলে

`parse` ছুড়ে মারে, `safeParse` ফল ফেরত দেয়:

```ts
import { z } from "zod";

const Item = z.object({ name: z.string().min(1), price: z.number() });

const result = Item.safeParse({ name: "", price: "15" });
if (result.success) {
  console.log(result.data.name);
} else {
  console.log(z.prettifyError(result.error));
}
```

```text [আউটপুট]
✖ Too small: expected string to have >=1 characters
  → at name
✖ Invalid input: expected number, received string
  → at price
```

`result` একটি [tag দেওয়া union](./discriminated-unions), তাই `success` না দেখে `data` ছোঁয়াই যায় না। Form-এর জন্য `z.flattenError(error).fieldErrors` ঘর ধরে ধরে ভুল দেয়।

### ৪. যাচাই আর রূপান্তর একসাথে

Form থেকে সব আসে লেখা হয়ে:

```ts
import { z } from "zod";

const Order = z.object({
  item: z.string().trim().toLowerCase(),
  count: z.coerce.number().int().min(1).max(20),
  date: z.iso.date(),
  gift: z.stringbool().default(false),
});
type Before = z.input<typeof Order>;
type After = z.infer<typeof Order>;
//   ^? { item: string; count: number; date: string; gift: boolean; }
console.log(Order.parse({ item: " TEA ", count: "3", date: "2026-12-25", gift: "yes" }));
```

```text [আউটপুট]
{ item: 'tea', count: 3, date: '2026-12-25', gift: true }
```

ঢোকে এক চেহারায় (`z.input`), বের হয় আরেক চেহারায় (`z.infer`)।

সাবধান: `z.coerce.number()` খালি লেখাকে (`""`) বানায় `0`, কারণ `Number("")` তাই। `min(1)` এখানে সেটিও আটকায়।

### ৫. Union, নিজের নিয়ম

```ts
import { z } from "zod";

const Event = z.discriminatedUnion("type", [
  z.object({ type: z.literal("paid"), amount: z.number() }),
  z.object({ type: z.literal("sent"), courier: z.string() }),
]);
console.log(Event.parse({ type: "sent", courier: "Karim" }));

const Booking = z
  .object({ from: z.iso.date(), to: z.iso.date() })
  .refine((b) => b.from <= b.to, { message: "end is before start", path: ["to"] });
const bad = Booking.safeParse({ from: "2026-12-25", to: "2026-12-20" });
console.log(bad.error?.issues.map((i) => `${i.path}: ${i.message}`));
```

```text [আউটপুট]
{ type: 'sent', courier: 'Karim' }
[ 'to: end is before start' ]
```

### ৬. কোথায় কোথায় দরজা

- `fetch`-এর উত্তর
- Request-এর body, params, query
- `process.env` (চালুর সময়ই, একবার)
- `localStorage`, ফাইল
- AI model-এর দেওয়া JSON

```ts
import { z } from "zod";

const Env = z.object({
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.url(),
});
const result = Env.safeParse({ DATABASE_URL: "not a link" });
console.log(result.success ? result.data : z.prettifyError(result.error));
```

```text [আউটপুট]
✖ Invalid URL
  → at DATABASE_URL
```

App চালুর দুই সেকেন্ডের মধ্যে ভুল জানা, রাত তিনটায় নয়।

## বলুন তো, `Item.parse`-এর পরে `price`-এর type কী?

```ts
import { z } from "zod";
const Price = z.string().transform((s) => Number(s));
const p = Price.parse("15");
console.log(p + 5, Price.safeParse(15).success);
```

::: details উত্তর দেখুন
```text [আউটপুট]
20 false
```

`p` হলো `number`। ঢোকার সময় string চাই (তাই `15` সংখ্যা দিলে `false`), বেরোয় সংখ্যা।
:::

## সাধারণ ভুল

**১. Type আলাদা, schema আলাদা লেখা।** দুদিন পর মিলবে না। Schema থেকে `z.infer`।

**২. প্রতিটি function-এ `parse`।** শুধু দরজায়। ভেতরে type-কে বিশ্বাস করুন।

**৩. Error সরাসরি user-কে।** নিজের ভাষায় message দিন: `z.string().min(1, "নাম লিখুন")`।

**৪. Database থেকে আসা ডেটাও প্রতিবার।** নিজের লেখা ডেটা, ORM-এর type যথেষ্ট।

## পাঁচ লাইনে সারাংশ

1. Type মুছে যায়, schema থাকে।
2. বাইরের ডেটা দরজায় একবার যাচাই।
3. `z.infer` দিয়ে type, দুবার লেখা নয়।
4. `safeParse` ফল দেয়, `parse` ছোড়ে।
5. `process.env`-ও একটি দরজা।

## নিজেকে যাচাই করুন

**১. Zod ছাড়া আর কী?**

::: details উত্তর
Valibot (browser-এ ছোট), ArkType (দ্রুত)। তিনটিই "Standard Schema" মানে, তাই অনেক framework যেকোনোটি নেয়।
:::

**২. ছোট script-এ library লাগবে?**

::: details উত্তর
না, নিজের একটি [type guard](./narrowing) যথেষ্ট।
:::

**৩. Schema থেকে JSON Schema?**

::: details উত্তর
`z.toJSONSchema(Item)`। API documentation আর AI tool-এ লাগে।
:::

## হাতে-কলমে

User-এর নিবন্ধন form: নাম ২+ অক্ষর, email, বয়স ১৮+ (লেখা হয়ে আসে), password ৮+ আর `confirm` মিলতে হবে। একটি ভুল উদাহরণ চালান।

::: details সমাধান
```ts
import { z } from "zod";

const SignUp = z
  .object({
    name: z.string().trim().min(2, "name is too short"),
    email: z.email("not an email"),
    age: z.coerce.number().int().min(18, "must be 18 or older"),
    password: z.string().min(8, "at least 8 letters"),
    confirm: z.string(),
  })
  .refine((f) => f.password === f.confirm, { message: "does not match", path: ["confirm"] });

const form = { name: "Rina", email: "rina@", age: "17", password: "abc", confirm: "abc" };
const result = SignUp.safeParse(form);
if (!result.success) console.log(z.flattenError(result.error).fieldErrors);
```

```text [আউটপুট]
{
  email: [ 'not an email' ],
  age: [ 'must be 18 or older' ],
  password: [ 'at least 8 letters' ]
}
```
:::

## রিভিশন

- `as` আর `parse`-এর পার্থক্য কী?
- কোন কোন জায়গা "দরজা"?
- `z.input` আর `z.infer` কখন আলাদা?
