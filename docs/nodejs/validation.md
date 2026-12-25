# ২৩. Validation: দরজায় পাহারাদার

> **এই অধ্যায় শেষে পারবেন:** বাইরে থেকে আসা সব ডেটা দরজায় যাচাই করে, ভেতরের কোডকে নিশ্চিন্ত রাখতে।
>
> **আগে জানা দরকার:** [Middleware](./advanced-express)

## গল্প দিয়ে শুরু

কারখানার দরজায় দারোয়ান ব্যাগ দেখে। ভেতরের কোনো শ্রমিক আর ব্যাগ দেখে না, দরজায় দেখা হয়েছে জানে। দারোয়ান না থাকলে? প্রতিটি শ্রমিক, প্রতিটি টেবিলে, প্রতিবার ব্যাগ খোলে, আর একজন ভুললেই বিপদ।

## সহজ করে ভাবুন: Schema হলো দারোয়ানের তালিকা

"নাম লেখা, খালি নয়। বয়স সংখ্যা, ১৮+। আর কিছু ঢুকবে না।" একবার লিখলে তা দিয়ে যাচাই, ভুলের বার্তা আর [documentation](./api-docs), তিনটিই হয়।

## কোডে দেখি

### ১. Zod দিয়ে তালিকা

```bash
npm install express zod
```

```js [schema.js]
import { z } from "zod";

export const NewOrder = z.strictObject({
  customer: z.string().trim().min(2, "name is too short"),
  phone: z.string().regex(/^01\d{9}$/, "phone looks like 01XXXXXXXXX"),
  lines: z
    .array(z.object({ item: z.enum(["tea", "cake"]), count: z.int().min(1).max(50) }))
    .min(1, "order something"),
  note: z.string().max(200).optional(),
});

export const Id = z.coerce.number().int().positive();

export const ListQuery = z.object({
  status: z.enum(["new", "paid"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
```

```js
import { ListQuery, NewOrder } from "./schema.js";

console.log(ListQuery.parse({ limit: "5" }), ListQuery.parse({}));
const result = NewOrder.safeParse({
  customer: " R ",
  phone: "12345",
  lines: [{ item: "tea", count: 0 }],
  role: "admin",
});
for (const issue of result.error.issues) console.log(issue.path.join(".") || "(whole)", "|", issue.message);
```

```text [আউটপুট]
{ limit: 5 } { limit: 20 }
customer | name is too short
phone | phone looks like 01XXXXXXXXX
lines.0.count | Too small: expected number to be >=1
(whole) | Unrecognized key: "role"
```

- `strictObject`: অচেনা ঘর (`role`) ধরা পড়ে। এই চালাকিটির নাম **mass assignment**: কেউ `isAdmin: true` গুঁজে দেয়
- `trim()`: যাচাইয়ের সাথে পরিষ্কারও
- Query-তে `coerce`, কারণ ওগুলো সবসময় লেখা

### ২. একবার লেখা, সব route-এ

```js [validate.js]
import { z } from "zod";

export function read(schema, value, where) {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const error = new Error("invalid input");
  error.status = 400;
  error.details = result.error.issues.map((i) => ({
    in: where,
    field: i.path.join("."),
    message: i.message,
  }));
  throw error;
}

export function onError(error, req, res, next) {
  const status = error.status ?? 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status < 500 ? error.message : "server error", details: error.details });
}
```

```js [app.js]
import express from "express";
import { Id, ListQuery, NewOrder } from "./schema.js";
import { onError, read } from "./validate.js";

const app = express();
app.use(express.json());

app.get("/orders", (req, res) => {
  const { limit, status } = read(ListQuery, req.query, "query");
  res.json({ limit, status });
});
app.get("/orders/:id", (req, res) => {
  res.json({ id: read(Id, req.params.id, "path") });
});
app.post("/orders", (req, res) => {
  const order = read(NewOrder, req.body, "body");
  const cups = order.lines.reduce((sum, line) => sum + line.count, 0);
  res.status(201).json({ customer: order.customer, cups });
});
app.use(onError);
app.listen(3000);
```

```bash [Terminal ১]
node app.js
```

```bash
api() { curl -H 'content-type: application/json' "$@" | jq -c .; }
api localhost:3000/orders -d '{"customer":"Rina","phone":"01712345678","lines":[{"item":"tea","count":3}]}'
api localhost:3000/orders -d '{"customer":"Rina","phone":"01712345678","lines":[]}'
api 'localhost:3000/orders?limit=9999'
api localhost:3000/orders/abc
```

```text [আউটপুট]
{"customer":"Rina","cups":3}
{"error":"invalid input","details":[{"in":"body","field":"lines","message":"order something"}]}
{"error":"invalid input","details":[{"in":"query","field":"limit","message":"Too big: expected number to be <=100"}]}
{"error":"invalid input","details":[{"in":"path","field":"","message":"Invalid input: expected number, received NaN"}]}
```

সব ভুল একসাথে, ঘরের নামসহ। Frontend সোজা ঘরের পাশে দেখাতে পারে।

### ৩. যাচাই দুই স্তরের

| | কোথায় | উদাহরণ |
| --- | --- | --- |
| **চেহারা** | দরজায়, schema | phone ১১ সংখ্যার |
| **নিয়ম** | ভেতরে, database দেখে | এই phone কি আগে থেকেই আছে? stock আছে? |

দ্বিতীয়টি schema-তে গুঁজবেন না। আর "আগে দেখি আছে কি না, তারপর লিখি" race-এ হারে, তাই database-এ [unique](./database) রাখুন।

### ৪. উত্তরও যাচাই

```js
import { z } from "zod";

const PublicUser = z.object({ id: z.number(), name: z.string() });
const row = { id: 7, name: "Rina", password_hash: "$argon2id$...", role: "admin" };
console.log(PublicUser.parse(row));
```

```text [আউটপুট]
{ id: 7, name: 'Rina' }
```

`z.object` অচেনা ঘর ফেলে দেয়। `res.json(PublicUser.parse(row))` লিখলে গোপন ঘর বাইরে যাওয়ার পথ নেই, পরে কেউ table-এ নতুন ঘর যোগ করলেও না।

## বলুন তো, কী পাবেন?

```js
import { z } from "zod";
const Age = z.coerce.number().min(0);
console.log(Age.safeParse("").data, Age.safeParse(null).data, z.coerce.boolean().parse("false"));
```

::: details উত্তর দেখুন
```text [আউটপুট]
0 0 true
```

তিনটি ফাঁদ! `Number("")` আর `Number(null)` দুটিই `0`, আর `Boolean("false")` সত্যি। খালি আটকাতে `z.string().min(1).pipe(z.coerce.number())`, আর হ্যাঁ/না-র জন্য `z.stringbool()`।
:::

## সাধারণ ভুল

**১. শুধু frontend-এ যাচাই।** `curl` দিয়ে যে কেউ সরাসরি পাঠায়। Frontend-এরটি সুবিধা, server-এরটি নিরাপত্তা।

**২. `<script>` খুঁজে মোছা।** ঢোকার সময় নয়, **দেখানোর সময়** escape। [Security](./security)-তে।

**৩. Email-এর জন্য ২০০ অক্ষরের regex।** `z.email()`, আর আসল পরীক্ষা হলো চিঠি পাঠিয়ে।

## পাঁচ লাইনে সারাংশ

1. দরজায় একবার, ভেতরে নিশ্চিন্ত।
2. Body, params, query: তিনটিই।
3. `strictObject` বাড়তি ঘর ধরে।
4. চেহারা দরজায়, নিয়ম ভেতরে।
5. উত্তরও ছেঁকে পাঠান।

## নিজেকে যাচাই করুন

**১. Joi, express-validator?**

::: details উত্তর
পুরোনো project-এ দেখবেন, কাজ একই। নতুনে Zod (বা Valibot), type-ও পাওয়া যায় বলে।
:::

**২. ৪০০ না ৪২২?**

::: details উত্তর
দুটিই চলে, একটি বেছে নিন।
:::

**৩. বড় body?**

::: details উত্তর
`express.json({ limit: "20kb" })`, পেরোলে নিজেই ৪১৩।
:::

## হাতে-কলমে

নিবন্ধনের schema: email, password ৮+, `confirm` মিলতে হবে, আর ফলাফলে `confirm` থাকবে না।

::: details সমাধান
```js
import { z } from "zod";

const SignUp = z
  .object({ email: z.email().toLowerCase(), password: z.string().min(8), confirm: z.string() })
  .refine((f) => f.password === f.confirm, { message: "does not match", path: ["confirm"] })
  .transform(({ confirm, ...rest }) => rest);

console.log(SignUp.parse({ email: "Rina@Example.com", password: "tea-and-cake", confirm: "tea-and-cake" }));
console.log(SignUp.safeParse({ email: "a@b.co", password: "tea-and-cake", confirm: "x" }).error.issues[0].message);
```

```text [আউটপুট]
{ email: 'rina@example.com', password: 'tea-and-cake' }
does not match
```
:::

## রিভিশন

- Mass assignment কী?
- চেহারা আর নিয়ম, কোনটি কোথায় যাচাই?
- `z.coerce`-এর দুটি ফাঁদ?
