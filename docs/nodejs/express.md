# ২০. Express: প্রথম আসল API

> **এই অধ্যায় শেষে পারবেন:** Express 5 দিয়ে route, parameter আর JSON নিয়ে একটি পূর্ণ ছোট API বানাতে।
>
> **আগে জানা দরকার:** [HTTP server](./http-server), যেখানে একই কাজ হাতে করেছিলাম

## গল্প দিয়ে শুরু

নিজের হাতে চিঠি খুলে, ঠিকানা মিলিয়ে, উত্তর খামে ভরে পাঠাচ্ছিলেন। হাজার চিঠিতে হাত ব্যথা। একজন **কেরানি** রাখলেন: সে খাম খোলে, ঠিকানা দেখে ঠিক টেবিলে দেয়, উত্তরে ঠিক সিল মারে। আপনি শুধু ভেতরের কথাটি লেখেন। Express সেই কেরানি।

## সহজ করে ভাবুন: ঠিকানা → টেবিল

| যা লেখেন | যা আসে |
| --- | --- |
| `app.get("/items/:id", fn)` | `GET /items/7`, `req.params.id` হলো `"7"` |
| `/items?max=20` | `req.query.max` হলো `"20"` |
| JSON body | `req.body` |
| `res.json(x)` | JSON, সাথে ঠিক header |

## কোডে দেখি

### ১. শুরু

```bash
npm install express
```

```js [app.js]
import express from "express";

const app = express();
app.get("/", (req, res) => {
  res.send("Rina Tea");
});

app.listen(3000, (error) => {
  if (error) throw error;
  console.log("http://localhost:3000");
});
```

```bash [Terminal ১]
node app.js
```

```text [আউটপুট]
http://localhost:3000
```

```bash
curl -i localhost:3000 | head -4
```

```text [আউটপুট]
HTTP/1.1 200 OK
X-Powered-By: Express
Content-Type: text/html; charset=utf-8
Content-Length: 8
```

`X-Powered-By: Express` বাইরের লোককে বলে দেওয়ার দরকার নেই: `app.disable("x-powered-by")`।

### ২. একটি পূর্ণ API

```js [items.js]
import express from "express";

const app = express();
app.disable("x-powered-by");
app.use(express.json());

const items = new Map([[1, { id: 1, name: "tea", price: 15 }]]);
let nextId = 2;

app.get("/items", (req, res) => {
  const max = Number(req.query.max ?? Infinity);
  res.json([...items.values()].filter((item) => item.price <= max));
});

app.get("/items/:id", (req, res) => {
  const item = items.get(Number(req.params.id));
  if (!item) return res.status(404).json({ error: "no such item" });
  res.json(item);
});

app.post("/items", (req, res) => {
  const { name, price } = req.body ?? {};
  if (typeof name !== "string" || typeof price !== "number") {
    return res.status(400).json({ error: "name and price are needed" });
  }
  const item = { id: nextId++, name, price };
  items.set(item.id, item);
  res.status(201).location(`/items/${item.id}`).json(item);
});

app.delete("/items/:id", (req, res) => {
  const gone = items.delete(Number(req.params.id));
  res.sendStatus(gone ? 204 : 404);
});

app.listen(3000);
```

```bash [Terminal ১]
node items.js
```

```bash
api() { curl -w ' [%{http_code}]\n' -H 'content-type: application/json' "$@"; }
api localhost:3000/items -d '{"name":"cake","price":40}'
api localhost:3000/items
api 'localhost:3000/items?max=20'
api localhost:3000/items/9
api localhost:3000/items -d '{"name":"free tea"}'
api -X DELETE localhost:3000/items/1
```

```text [আউটপুট]
{"id":2,"name":"cake","price":40} [201]
[{"id":1,"name":"tea","price":15},{"id":2,"name":"cake","price":40}] [200]
[{"id":1,"name":"tea","price":15}] [200]
{"error":"no such item"} [404]
{"error":"name and price are needed"} [400]
 [204]
```

`return res.status(...)`-এর `return` ভুলবেন না, নইলে নিচের কোডও চলে আর দুবার উত্তর যায়।

### ৩. যা কেরানি আপনাকে বলে না

- `req.params` আর `req.query` **সবসময় লেখা**, সংখ্যা চাইলে নিজে বদলান
- `express.json()` না দিলে, বা header `content-type: application/json` না থাকলে `req.body` হলো `undefined`
- `res.json()` মানে উত্তর **পাঠানো শেষ**, কিন্তু function থেকে বেরোনো নয়

### ৪. Route ভাগ করা

```js [tea.routes.js]
import { Router } from "express";

export const tea = Router();
tea.get("/", (req, res) => res.json(["milk tea", "lemon tea"]));
tea.get("/:kind", (req, res) => res.json({ kind: req.params.kind, base: req.baseUrl }));
```

```js [main-app.js]
import express from "express";
import { tea } from "./tea.routes.js";

const app = express();
app.use("/tea", tea);
app.get("/files/*path", (req, res) => res.json(req.params.path));
app.use((req, res) => res.status(404).json({ error: `no route for ${req.method} ${req.path}` }));
app.listen(3000);
```

```bash [Terminal ১]
node main-app.js
```

```bash
curl localhost:3000/tea; echo
curl localhost:3000/tea/lemon; echo
curl localhost:3000/files/2026/12/bill.pdf; echo
curl localhost:3000/coffee; echo
```

```text [আউটপুট]
["milk tea","lemon tea"]
{"kind":"lemon","base":"/tea"}
["2026","12","bill.pdf"]
{"error":"no route for GET /coffee"}
```

৪০৪-এর handler সবার **শেষে**, কারণ Express ওপর থেকে নিচে মেলায়।

## Express 4-এর লেখা পড়লে

| Express 4 | Express 5 |
| --- | --- |
| `app.get("*", ...)` | `app.get("/*path", ...)`, নাম লাগবেই |
| `/:id?` | `/items{/:id}` |
| `async` handler-এ নিজে `try/catch` | নিজে থেকেই error handler-এ যায় |
| `req.body` শুরুতে `{}` | `undefined` |
| `body-parser` package | `express.json()` |

## বলুন তো, কোনটি চলবে?

```js [quiz.js]
import express from "express";
const app = express();
app.get("/items/:id", (req, res) => res.send(`item ${req.params.id}`));
app.get("/items/popular", (req, res) => res.send("popular items"));
app.listen(3006);
```
```bash [Terminal ২]
node quiz.js
```
```bash
curl localhost:3006/items/popular; echo
```

::: details উত্তর দেখুন
```text [আউটপুট]
item popular
```

প্রথম যেটি মেলে সেটিই জেতে, `popular` হয়ে গেছে একটি id। নির্দিষ্ট পথ **আগে** লিখুন।
:::

## সাধারণ ভুল

**১. `Cannot destructure property of 'req.body' as it is undefined`।** `app.use(express.json())` নেই, বা route-এর **নিচে** লেখা।

**২. ৪০৪-এ `{ ok: false }` আর status ২০০।** Status-ই সবাই দেখে।

**৩. ডেটা `Map`-এ রেখে খুশি।** Restart দিলেই শেষ। [Part 5](./database)-এ database।

## পাঁচ লাইনে সারাংশ

1. `app.method(path, handler)`।
2. `express.json()` ছাড়া body নেই।
3. Params ও query সবসময় লেখা।
4. ওপর থেকে নিচে মেলে, ৪০৪ সবার শেষে।
5. উত্তর একবার, `return` দিয়ে।

## নিজেকে যাচাই করুন

**১. `res.send` আর `res.json`?**

::: details উত্তর
Object দিলে দুটিই JSON। স্পষ্ট করতে `json`।
:::

**২. HTML পাতা দেখাতে?**

::: details উত্তর
`express.static("public")` ফাইলের জন্য, আর EJS জাতীয় template। বড় UI হলে React/Vue আলাদা।
:::

**৩. `app.listen` ৩০০০-ই কেন?**

::: details উত্তর
রীতি মাত্র। আসল কোডে [config](./process-env) থেকে।
:::

## হাতে-কলমে

`PATCH /items/:id` যোগ করুন: শুধু পাঠানো ঘর বদলাবে, `id` কখনো নয়।

::: details সমাধান
```js [patch.js]
import express from "express";
const app = express();
app.use(express.json());
const items = new Map([[1, { id: 1, name: "tea", price: 15 }]]);

app.patch("/items/:id", (req, res) => {
  const item = items.get(Number(req.params.id));
  if (!item) return res.sendStatus(404);
  const { name = item.name, price = item.price } = req.body ?? {};
  Object.assign(item, { name, price });
  res.json(item);
});
app.listen(3007);
```
```bash [Terminal ২]
node patch.js
```
```bash
curl -X PATCH localhost:3007/items/1 -H 'content-type: application/json' -d '{"price":20,"id":99}'; echo
```

```text [আউটপুট]
{"id":1,"name":"tea","price":20}
```
`Object.assign(item, req.body)` লিখলে `id`-ও বদলে যেত! চেনা ঘরগুলোই নিন।
:::

## রিভিশন

- `req.params`, `req.query`, `req.body`: কোনটি কোথা থেকে?
- ৪০৪ handler কেন সবার শেষে?
- Express 5-এ `async` route-এর কী সুবিধা?
