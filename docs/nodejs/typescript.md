# ৪২. Node.js-এ TypeScript

> **এই অধ্যায় শেষে পারবেন:** Build ছাড়াই `.ts` চালাতে, Express ও Zod-এ type লাগাতে, আর কখন build লাগে জানতে।
>
> **আগে জানা দরকার:** [TypeScript বই](../typescript/), [Express](./express), [Validation](./validation)

## গল্প দিয়ে শুরু

রিনার গুদামে সব বস্তা সাদা। ভোলা চিনির বদলে লবণ আনল। এবার প্রতি বস্তায় **লেবেল**: চিনি, লবণ, চা। ভুল বস্তা তুললেই চোখে পড়ে, রান্নার আগেই। কিন্তু লেবেল বস্তার ভেতরটা বদলায় না; সরবরাহকারী ভুল লেবেল লাগালে? দরজায় একবার খুলে দেখতেই হয়। Type হলো লেবেল, [Zod](./validation) হলো দরজার পরীক্ষা।

## সহজ করে ভাবুন: Node কী করে, কী করে না

| | Node 26 | `tsc` |
| --- | --- | --- |
| `.ts` চালায় | হ্যাঁ, type **মুছে** | না |
| Type-এর ভুল ধরে | **না** | হ্যাঁ |
| `enum`, `namespace`, constructor-এ `private x` | না (error) | হ্যাঁ, code বানায় |

## কোডে দেখি

### ১. সোজা চালানো

```ts [tea.ts]
type Tea = { name: string; taka: number };
const label = ({ name, taka }: Tea): string => `${name}: ${taka} taka`;
console.log(label({ name: "milk tea", taka: 15 }));
console.log(label({ name: "wrong", taka: "free" }));
```

```text [আউটপুট]
milk tea: 15 taka
wrong: free taka
```

ভুল type, তবু চলল! Node শুধু মোছে, দেখে না। দেখার জন্য:

```bash
npm install -D typescript @types/node
npm install express zod
npm install -D @types/express
```

```json [tsconfig.json]
{
  "compilerOptions": {
    "target": "esnext",
    "module": "nodenext",
    "types": ["node"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true
  }
}
```

```bash
npx tsc || true
```

```text [আউটপুট]
tea.ts(4,36): error TS2322: Type 'string' is not assignable to type 'number'.
```

- `erasableSyntaxOnly`: Node যা চালাতে পারে না, তা লিখলেই error
- `verbatimModuleSyntax`: type আনতে `import type` লিখতে বাধ্য করে, নইলে Node চলার সময় খুঁজে পায় না
- Import-এ **`.ts`** লিখুন: `import { db } from "./db.ts"`

```bash
rm tea.ts
npm pkg set scripts.dev="node --watch --env-file-if-exists=.env app.ts"
npm pkg set scripts.check="tsc"
npm pkg set scripts.test="node --test"
```

### ২. Express-এ type

```ts [validate.ts]
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";

export const NewOrder = z.strictObject({
  item: z.string().min(1),
  count: z.int().min(1).max(20).default(1),
});
export type NewOrder = z.infer<typeof NewOrder>;

export const bodyOf =
  <S extends z.ZodType>(schema: S) =>
  (req: Request, res: Response<unknown, { body: z.infer<S> }>, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return void res.status(400).json({ error: z.prettifyError(result.error) });
    res.locals.body = result.data;
    next();
  };
```

```ts [app.ts]
import express, { type NextFunction, type Request, type Response } from "express";
import { bodyOf, NewOrder } from "./validate.ts";

type Order = NewOrder & { id: number };
const orders = new Map<number, Order>();

const app = express();
app.use(express.json());

app.post("/orders", bodyOf(NewOrder), (req, res) => {
  const { item, count } = res.locals.body;
  const order: Order = { id: orders.size + 1, item, count };
  orders.set(order.id, order);
  res.status(201).json(order);
});

app.get("/orders/:id", (req, res) => {
  const order = orders.get(Number(req.params.id));
  if (!order) return void res.status(404).json({ error: "no such order" });
  res.json(order);
});

app.use((error: unknown, req: Request, res: Response, next: NextFunction) => {
  console.error(error);
  res.status(500).json({ error: "something went wrong" });
});

app.listen(3000);
```

```bash
npx tsc && echo "types are fine"
```

```text [আউটপুট]
types are fine
```

```bash [Terminal ১]
node app.ts
```

```bash
api() { curl -w ' [%{http_code}]\n' -H 'content-type: application/json' "$@"; }
api localhost:3000/orders -d '{"item":"tea"}'
api localhost:3000/orders -d '{"item":"tea","count":"two"}'
api localhost:3000/orders/1
```

```text [আউটপুট]
{"id":1,"item":"tea","count":1} [201]
{"error":"✖ Invalid input: expected number, received string\n  → at count"} [400]
{"id":1,"item":"tea","count":1} [200]
```

একটি schema থেকেই যাচাই আর type, দুটিই। আলাদা `interface` লিখলে একদিন দুটি আলাদা হয়ে যাবেই।

### ৩. `req.user`-এর type

```ts [user.ts]
declare global {
  namespace Express {
    interface Request {
      user?: { id: number; role: "customer" | "owner" };
    }
  }
}
export {};
```

এখন সব handler-এ `req.user?.id` চেনা। `?` রাখুন: middleware না চললে সত্যিই থাকে না।

## Build কখন লাগে?

| কাজ | Build? |
| --- | --- |
| নিজের server, Node 26 | না, `node app.ts` |
| npm-এ package | হ্যাঁ, `.js` + `.d.ts`; Node `node_modules`-এর ভেতরে `.ts` চালায় না |
| `enum` বা decorator (NestJS) | হ্যাঁ |
| Path alias `@/db` | Node চেনে না; `package.json`-এর `"imports": { "#db": "./db.ts" }` |

Build চাইলে `noEmit` সরিয়ে `outDir` আর `rewriteRelativeImportExtensions: true`, তাতে `./db.ts` হয়ে যায় `./db.js`।

## বলুন তো, কোথায় ধরা পড়বে?

```ts
const answer = JSON.parse('{"taka":"15"}') as { taka: number };
console.log(answer.taka + 5);
```

::: details উত্তর দেখুন
```text [আউটপুট]
155
```

কোথাও না! `as` মানে "আমার কথা বিশ্বাস করো", আর `tsc` বিশ্বাস করল। বাইরের ডেটায় `as` নয়, `Schema.parse(...)`।
:::

## সাধারণ ভুল

**১. `node app.ts` চলে, তাই type ঠিক।** Node দেখে না। CI-তে `tsc`।

**২. `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`।** `enum`-এর বদলে `const Status = { New: "new" } as const`।

**৩. `does not provide an export named 'Order'`।** Type আনতে `import type`।

**৪. `any` দিয়ে error চুপ করানো।** `unknown`, তারপর যাচাই।

## পাঁচ লাইনে সারাংশ

1. Node type মোছে, দেখে না।
2. `tsc` দেখে, CI-তে রাখুন।
3. Import-এ `.ts`, type-এ `import type`।
4. Zod schema থেকেই type।
5. বাইরের ডেটায় `as` নয়।

## নিজেকে যাচাই করুন

**১. `tsx` বা `ts-node` লাগে?**

::: details উত্তর
Node 26-এ সাধারণত না। পুরোনো project-এ দেখবেন।
:::

**২. Stack trace-এর লাইন নম্বর ঠিক থাকে?**

::: details উত্তর
হ্যাঁ। Node type-এর জায়গায় ফাঁকা space বসায়, তাই লাইন নড়ে না।
:::

**৩. পুরোনো JavaScript project-এ শুরু?**

::: details উত্তর
`checkJs` আর JSDoc, তারপর এক এক ফাইল `.ts`।
:::

## হাতে-কলমে

`enum`-ওয়ালা এই code-টি Node-এ চলার মতো করুন: `enum Size { Small = 1, Large = 2 }`।

::: details সমাধান
```ts [size.ts]
const Size = { Small: 1, Large: 2 } as const;
type Size = (typeof Size)[keyof typeof Size];

const price = (size: Size): number => (size === Size.Large ? 25 : 15);
console.log(price(Size.Large), price(1));
```

```text [আউটপুট]
25 15
```

একই নামে মান আর type, দুটিই। ব্যবহার আগের মতোই।
:::

## রিভিশন

- `node app.ts` আর `tsc`, কার কী কাজ?
- `erasableSyntaxOnly` কেন?
- Schema আর type আলাদা লিখলে কী বিপদ?
