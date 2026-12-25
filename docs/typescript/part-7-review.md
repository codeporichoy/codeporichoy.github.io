# 🛠 Part 7: Project ও Revision

Type এখন browser থেকে server পর্যন্ত পৌঁছায়।

## প্রজেক্ট: দোকানের order form

একটি form (নাম, আইটেম, সংখ্যা), একটি server, একটি চুক্তি:

1. `NewOrder` schema: নাম ২+ অক্ষর, আইটেম `"tea" | "cake"`, সংখ্যা ১ থেকে ২০
2. `handleOrder(body: unknown)`: `{ status, body }` দেবে; ভুলে ৪০০ আর ঘর ধরে ধরে message, ঠিক হলে ২০১ আর মোট দাম
3. Form-এর component: ভুলের message ঘরের পাশে

::: details একটি সমাধান
```ts [order.ts]
import { z } from "zod";

const prices = { tea: 15, cake: 40 } as const;

export const NewOrder = z.object({
  name: z.string().trim().min(2, "name is too short"),
  item: z.enum(["tea", "cake"], "pick tea or cake"),
  count: z.coerce.number("not a number").int().min(1, "at least 1").max(20, "at most 20"),
});
export type NewOrder = z.infer<typeof NewOrder>;
export type FieldErrors = Partial<Record<keyof NewOrder, string[]>>;

export type Reply =
  | { status: 201; body: { total: number } }
  | { status: 400; body: { errors: FieldErrors } };

export function handleOrder(body: unknown): Reply {
  const result = NewOrder.safeParse(body);
  if (!result.success) {
    return { status: 400, body: { errors: z.flattenError(result.error).fieldErrors } };
  }
  const { item, count } = result.data;
  return { status: 201, body: { total: prices[item] * count } };
}
```

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import { handleOrder, type FieldErrors, type NewOrder } from "./order.ts";

function Field({ name, errors }: { name: keyof NewOrder; errors: FieldErrors }) {
  const message = errors[name]?.[0];
  return (
    <label>
      {name} <input name={name} aria-invalid={message !== undefined} />
      {message && <em>{message}</em>}
    </label>
  );
}

const good = handleOrder({ name: "Rina", item: "tea", count: "3" });
console.log(good);

const bad = handleOrder({ name: "R", item: "tea", count: "99" });
if (bad.status === 400) {
  const fields = ["name", "count"] as const;
  for (const f of fields) console.log(renderToStaticMarkup(<Field name={f} errors={bad.body.errors} />));
}
```

```text [আউটপুট]
{ status: 201, body: { total: 45 } }
<label>name <input aria-invalid="true" name="name"/><em>name is too short</em></label>
<label>count <input aria-invalid="true" name="count"/><em>at most 20</em></label>
```

`handleOrder`-এ `req`, `res` নেই, তাই server ছাড়াই পরীক্ষা হলো। Express-এ বসাতে এক লাইন: `const r = handleOrder(req.body); res.status(r.status).json(r.body);`।
:::

## মিশ্র প্রশ্ন

**১. `JSON.parse(text) as User` কেন যথেষ্ট নয়?**

::: details উত্তর
`as` কিছু দেখে না। বাইরের ডেটা schema দিয়ে যাচাই। ([Zod](./runtime-validation))
:::

**২. `document.querySelector("#x")`-এ কোন দুটি অনিশ্চয়তা?**

::: details উত্তর
আছে কি না, আর কোন ধরনের element। `instanceof` দুটিই মেটায়। ([DOM](./dom))
:::

**৩. `useState([])`-এ সমস্যা কী?**

::: details উত্তর
Type `never[]`। `useState<Item[]>([])`। ([React](./react))
:::

**৪. Express-এ `req.body`-র type কী?**

::: details উত্তর
`any`। Schema দিয়ে যাচাই না করলে পাহারা নেই। ([Backend](./node-backend))
:::

**৫. Backend FastAPI। Frontend type পাবে কীভাবে?**

::: details উত্তর
`openapi.json` থেকে `openapi-typescript`। ([Fullstack](./fullstack-types))
:::
