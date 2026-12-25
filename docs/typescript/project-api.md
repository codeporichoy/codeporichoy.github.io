# ৪৬. Project ২: দোকানের Order API

> **এই অধ্যায় শেষে পারবেন:** Login, নিয়ম, database আর test-সহ একটি ছোট API বানাতে, যার প্রতিটি স্তরে type কথা বলে।
>
> **আগে জানা দরকার:** [Node ও Express](./node-backend), [Brand](./advanced-patterns), [Testing](./testing)

## গল্প দিয়ে শুরু

রিনার চায়ের দোকান বড় হয়েছে। Waiter order নেয়, রান্নাঘর বানায়, cashier টাকা নেয়। একদিন এক waiter **বাতিল হওয়া** order-এর টাকা নিয়ে ফেলল। নিয়ম সবার জানা ছিল, শুধু কোথাও **লেখা ছিল না**। এবার লিখব।

## সহজ করে ভাবুন: একটি order-এর জীবন

```mermaid
stateDiagram-v2
  [*] --> new
  new --> cooking
  new --> cancelled
  cooking --> served
  served --> paid
  paid --> [*]
  cancelled --> [*]
```

তীর নেই মানে যাওয়া যায় না। এই ছবিটিই কোড হবে।

## কোডে দেখি

### ধাপ ১: নিয়ম (কোনো Express নেই)

```ts [order.ts]
import { z } from "zod";

export const menu = { tea: 15, cake: 40, bun: 10 } as const;
export type Dish = keyof typeof menu;

export const OrderId = z.coerce.number().int().positive().brand<"OrderId">();
export type OrderId = z.infer<typeof OrderId>;

export const NewOrder = z.object({
  table: z.number().int().min(1).max(20),
  lines: z
    .array(z.object({ dish: z.enum(["tea", "cake", "bun"] satisfies Dish[]), count: z.number().int().min(1).max(50) }))
    .min(1),
});
export type NewOrder = z.infer<typeof NewOrder>;

const next = {
  new: ["cooking", "cancelled"],
  cooking: ["served"],
  served: ["paid"],
  paid: [],
  cancelled: [],
} as const satisfies Record<string, readonly string[]>;

export type Status = keyof typeof next;
export const Status = z.enum(Object.keys(next) as [Status, ...Status[]]);

export function canMove(from: Status, to: Status): boolean {
  const allowed: readonly Status[] = next[from];
  return allowed.includes(to);
}

export type Order = NewOrder & { id: OrderId; status: Status; total: number };

export const totalOf = (lines: NewOrder["lines"]): number =>
  lines.reduce((sum, line) => sum + menu[line.dish] * line.count, 0);
```

- দাম **client পাঠায় না**, server হিসাব করে। নইলে কেউ ১ টাকায় cake কিনবে।
- ছবির তীরগুলোই `next`। `Status` সেখান থেকে আসে।

### ধাপ ২: ডেটা রাখা

আগে **কী চাই** তা interface-এ, তারপর কীভাবে:

```ts [store.ts]
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { NewOrder, OrderId, Status, type Order } from "./order.ts";

export interface OrderStore {
  add(order: Omit<Order, "id">): Order;
  find(id: OrderId): Order | undefined;
  /** Changes the status only if it is still `from`. */
  move(id: OrderId, from: Status, to: Status): boolean;
}

const Row = z.object({
  id: OrderId,
  table_no: z.number(),
  lines: z.string().transform((s) => NewOrder.shape.lines.parse(JSON.parse(s))),
  status: Status,
  total: z.number(),
});

export function sqliteStore(path: string): OrderStore {
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY, table_no INTEGER NOT NULL, lines TEXT NOT NULL,
    status TEXT NOT NULL, total INTEGER NOT NULL
  )`);
  const insert = db.prepare("INSERT INTO orders (table_no, lines, status, total) VALUES (?, ?, ?, ?)");
  const select = db.prepare("SELECT * FROM orders WHERE id = ?");
  const update = db.prepare("UPDATE orders SET status = ? WHERE id = ? AND status = ?");

  return {
    add(order) {
      const { lastInsertRowid } = insert.run(order.table, JSON.stringify(order.lines), order.status, order.total);
      return { ...order, id: OrderId.parse(lastInsertRowid) };
    },
    find(id) {
      const found = select.get(id);
      if (!found) return undefined;
      const { table_no, ...row } = Row.parse(found);
      return { ...row, table: table_no };
    },
    move: (id, from, to) => update.run(to, id, from).changes === 1,
  };
}
```

`?` দিয়ে মান পাঠানোয় SQL injection হয় না। আর `AND status = ?` কেন? দুই cashier একসাথে চাপলে **একজনই** জিতবে।

`node:sqlite` Node-এর ভেতরেই আছে, install লাগে না। PostgreSQL-এ গেলে শুধু এই ফাইলটি বদলাবে।

### ধাপ ৩: API

```ts [app.ts]
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { canMove, NewOrder, OrderId, Status, totalOf } from "./order.ts";
import type { OrderStore } from "./store.ts";

type Role = "waiter" | "kitchen" | "cashier";
export type Staff = { name: string; role: Role };

const mayMoveTo: Record<Status, readonly Role[]> = {
  new: [],
  cooking: ["kitchen"],
  served: ["waiter"],
  paid: ["cashier"],
  cancelled: ["waiter", "cashier"],
};

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
function read<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError(400, z.prettifyError(result.error));
  return result.data;
}

export function makeApp(store: OrderStore, staff: ReadonlyMap<string, Staff>) {
  const login = (req: Request): Staff => {
    const person = staff.get(req.get("authorization")?.replace("Bearer ", "") ?? "");
    if (!person) throw new HttpError(401, "please log in");
    return person;
  };
  const findOrder = (req: Request) => {
    const order = store.find(read(OrderId, req.params.id));
    if (!order) throw new HttpError(404, "no such order");
    return order;
  };

  const app = express();
  app.use(express.json());

  app.post("/orders", (req, res) => {
    login(req);
    const order = read(NewOrder, req.body);
    res.status(201).json(store.add({ ...order, status: "new", total: totalOf(order.lines) }));
  });

  app.get("/orders/:id", (req, res) => {
    login(req);
    res.json(findOrder(req));
  });

  app.put("/orders/:id/status", (req, res) => {
    const person = login(req);
    const { status } = read(z.object({ status: Status }), req.body);
    const order = findOrder(req);
    if (!mayMoveTo[status].includes(person.role)) throw new HttpError(403, `${person.role} cannot set ${status}`);
    if (!canMove(order.status, status) || !store.move(order.id, order.status, status)) {
      throw new HttpError(409, `cannot go from ${order.status} to ${status}`);
    }
    res.json({ ...order, status });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof HttpError) return void res.status(error.status).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "something went wrong" });
  });
  return app;
}
```

`Record<Status, readonly Role[]>`: নতুন status যোগ করলে এই তালিকাও লাল হবে। "কে পারবে?" ভুলে যাওয়ার উপায় নেই।

### ধাপ ৪: পুরো পথ চালানো

```ts
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { z } from "zod";
import { makeApp, type Staff } from "./app.ts";
import { sqliteStore } from "./store.ts";

const staff = new Map<string, Staff>([
  ["w1", { name: "Karim", role: "waiter" }],
  ["k1", { name: "Mitu", role: "kitchen" }],
  ["c1", { name: "Rina", role: "cashier" }],
]);
const server = makeApp(sqliteStore(":memory:"), staff).listen(0);
await once(server, "listening");
const base = `http://localhost:${(server.address() as AddressInfo).port}`;

async function call(token: string, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  const data = z.looseObject({}).parse(await res.json());
  console.log(res.status, data.error ?? `${data.status}, ${data.total} taka`);
}
const move = (token: string, status: string) => call(token, "PUT", "/orders/1/status", { status });

await call("w1", "POST", "/orders", { table: 4, lines: [{ dish: "tea", count: 2 }, { dish: "cake", count: 1 }], total: 1 });
await call("nobody", "GET", "/orders/1");
await move("c1", "paid");
await move("k1", "cooking");
await move("w1", "cancelled");
await move("w1", "served");
await move("k1", "paid");
await move("c1", "paid");
await call("w1", "POST", "/orders", { table: 4, lines: [] });
server.close();
```

```text [আউটপুট]
201 new, 70 taka
401 please log in
409 cannot go from new to paid
200 cooking, 70 taka
409 cannot go from cooking to cancelled
200 served, 70 taka
403 kitchen cannot set paid
200 paid, 70 taka
400 ✖ Too small: expected array to have >=1 items
  → at lines
```

`total: 1` পাঠিয়ে সস্তায় কেনার চেষ্টা বৃথা, আর রান্না শুরু হওয়ার পর বাতিলও করা গেল না।

### ধাপ ৫: নিয়মের test

```ts
import assert from "node:assert/strict";
import { canMove, Status } from "./order.ts";

const allowed = Status.options.flatMap((from) =>
  Status.options.filter((to) => canMove(from, to)).map((to) => `${from}>${to}`),
);
assert.deepEqual(allowed.toSorted(), ["cooking>served", "new>cancelled", "new>cooking", "served>paid"]);
console.log(`${Status.options.length ** 2} moves tried, ${allowed.length} allowed`);
```

```text [আউটপুট]
25 moves tried, 4 allowed
```

২৫টি সম্ভাবনার সব দেখা হলো, শুধু ভালো চারটি নয়।

## বলুন তো, ৪০৯ কেন, ৪০০ নয়?

রান্না শুরু হওয়া order বাতিল করতে গেলে `409` দেওয়া হলো। কেন?

::: details উত্তর দেখুন
Request-টির **লেখায়** কোনো ভুল নেই (তাহলে ৪০০ হতো)। একই request দুই মিনিট আগে চলত। এটি বর্তমান **অবস্থার** সাথে দ্বন্দ্ব, conflict: ৪০৯।
:::

## সাধারণ ভুল

**১. Route-এর ভেতরে নিয়ম লেখা।** তিন মাস পর আরেক route একই নিয়ম ভুলে যাবে। `order.ts`-এ।

**২. দাম client থেকে নেওয়া।** Schema-তে `total` নেই, তাই নিজেই ঝরে গেছে।

**৩. আগে পড়ে, পরে শর্ত ছাড়া লেখা।** মাঝখানে অন্য কেউ বদলালে? `WHERE status = ?`।

## পাঁচ লাইনে সারাংশ

1. নিয়ম আগে, Express পরে।
2. অবস্থার তীরগুলো একটি object-এ।
3. Interface বলে কী, SQLite বলে কীভাবে।
4. দাম আর অনুমতি server-এর।
5. সব সম্ভাবনা ঘুরে test।

## হাতে-কলমে

`GET /orders?status=new` যোগ করুন, যাতে রান্নাঘর নতুন order দেখে। কোন কোন ফাইলে কী বদলাবে, ক্রমে বলুন।

::: details সমাধান
১. `store.ts`-এর `OrderStore`-এ `list(status: Status): Order[];`। সাথে সাথে `sqliteStore` লাল।

২. `sqliteStore`-এ `SELECT * FROM orders WHERE status = ? ORDER BY id`, আর `find`-এর row বদলানোর অংশটি আলাদা `toOrder(row: unknown)` function-এ, দুজনেই নেবে।

৩. `app.ts`-এ:
```ts [চালাবেন না]
app.get("/orders", (req, res) => {
  login(req);
  const { status } = read(z.object({ status: Status.default("new") }), req.query);
  res.json(store.list(status));
});
```
৪. পুরো পথের test-এ দুটি order, একটি `cooking`, দেখুন একটিই আসে।

আসল দোকানে token-ও এভাবে `Map`-এ থাকবে না: password hash, আর মেয়াদওয়ালা session।
:::

## রিভিশন

- `next` object থেকে কী কী এলো?
- `AND status = ?` কোন বিপদ ঠেকায়?
- ৪০১, ৪০৩, ৪০৪, ৪০৯: কোনটি কখন?
