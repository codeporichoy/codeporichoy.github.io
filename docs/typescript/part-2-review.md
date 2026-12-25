# 🛠 Part 2: Project ও Revision

Type দিয়ে ভাবা শিখেছেন: সম্ভাবনাগুলো লেখা, প্রশ্ন করে নামানো, অসম্ভবকে অসম্ভব রাখা।

## প্রজেক্ট: Order-এর জীবন

একটি order-এর অবস্থা: `placed` → `cooking` → `delivered`, অথবা যেকোনো সময় `cancelled` (কারণসহ)।

1. Tag দেওয়া union: `cooking`-এ রাঁধুনির নাম, `delivered`-এ সময়, `cancelled`-এ কারণ
2. `next(order, action)`: নিয়ম ভাঙলে (যেমন delivered-কে cancel) error-এর কথা ফেরত
3. `describe(order)`: `never` পাহারাদারসহ
4. বাইরে থেকে আসা `unknown` action যাচাই

::: details একটি সমাধান
```ts
type Order =
  | { status: "placed" }
  | { status: "cooking"; cook: string }
  | { status: "delivered"; at: string }
  | { status: "cancelled"; reason: string };

type Action =
  | { type: "cook"; cook: string }
  | { type: "deliver"; at: string }
  | { type: "cancel"; reason: string };

type Result = { ok: true; order: Order } | { ok: false; error: string };

function next(order: Order, action: Action): Result {
  if (action.type === "cook" && order.status === "placed") {
    return { ok: true, order: { status: "cooking", cook: action.cook } };
  }
  if (action.type === "deliver" && order.status === "cooking") {
    return { ok: true, order: { status: "delivered", at: action.at } };
  }
  if (action.type === "cancel" && (order.status === "placed" || order.status === "cooking")) {
    return { ok: true, order: { status: "cancelled", reason: action.reason } };
  }
  return { ok: false, error: `cannot ${action.type} a ${order.status} order` };
}

function describe(order: Order): string {
  switch (order.status) {
    case "placed": return "waiting for a cook";
    case "cooking": return `${order.cook} is cooking`;
    case "delivered": return `delivered at ${order.at}`;
    case "cancelled": return `cancelled: ${order.reason}`;
    default: {
      const forgotten: never = order;
      throw new Error(`forgot ${forgotten}`);
    }
  }
}

function isAction(x: unknown): x is Action {
  if (typeof x !== "object" || x === null || !("type" in x)) return false;
  if (x.type === "cook") return "cook" in x && typeof x.cook === "string";
  if (x.type === "deliver") return "at" in x && typeof x.at === "string";
  return x.type === "cancel" && "reason" in x && typeof x.reason === "string";
}

let order: Order = { status: "placed" };
const inputs: unknown[] = [
  { type: "deliver", at: "10:05" },
  { type: "cook", cook: "Karim" },
  { type: "burn" },
  { type: "deliver", at: "10:20" },
  { type: "cancel", reason: "too late" },
];
for (const input of inputs) {
  if (!isAction(input)) {
    console.log("ignored", input);
    continue;
  }
  const result = next(order, input);
  if (result.ok) order = result.order;
  console.log(result.ok ? describe(order) : `no: ${result.error}`);
}
```

```text [আউটপুট]
no: cannot deliver a placed order
Karim is cooking
ignored { type: 'burn' }
delivered at 10:20
no: cannot cancel a delivered order
```
:::

## মিশ্র প্রশ্ন

**১. `isLoading`, `isError`, `isDone`: তিনটি boolean। সমস্যা?**

::: details উত্তর
আট রকম মিশ্রণ, পাঁচটিই অর্থহীন। একটি `status` union। ([Tag দেওয়া union](./discriminated-unions))
:::

**২. `if (!count)` দিয়ে `undefined` দেখা ঠিক?**

::: details উত্তর
শূন্যও ধরা পড়ে যায়। `count === undefined`। ([Narrowing](./narrowing))
:::

**৩. API-র উত্তরের type কী দেবেন?**

::: details উত্তর
আগে `unknown`, যাচাইয়ের পরে আসল type। ([any ও unknown](./any-unknown-never))
:::

**৪. রঙের তালিকায় `: Record<string, Color>` না `satisfies`?**

::: details উত্তর
`satisfies`: মেলায়ও, প্রতিটির নিজের type-ও মনে রাখে। ([Assertion](./assertions))
:::

**৫. নতুন কোডে `enum`?**

::: details উত্তর
সাধারণত না: union বা `as const` object। ([Enum](./enums))
:::
