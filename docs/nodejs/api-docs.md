# ২৬. API Documentation: OpenAPI

> **এই অধ্যায় শেষে পারবেন:** এমন documentation দিতে যা কোড থেকেই আসে, তাই কখনো পুরোনো হয় না।
>
> **আগে জানা দরকার:** [Validation](./validation), [REST](./rest-api)

## গল্প দিয়ে শুরু

ফ্রিজের সাথে আসা manual-এ লেখা "পেছনের লাল বোতাম চাপুন"। এই মডেলে লাল বোতামই নেই, manual গত বছরের। API-র documentation-ও তাই হয়: কোড বদলায়, Word ফাইল বদলায় না। যদি manual ফ্রিজ **নিজেই** ছাপত?

## সহজ করে ভাবুন: একটি ফাইল, অনেক কাজ

**OpenAPI** হলো API-র বর্ণনা লেখার মান, একটি JSON ফাইল। তা থেকে:

```mermaid
flowchart LR
  Z[Zod schema] --> O[openapi.json]
  Z --> V[যাচাই]
  O --> D[সুন্দর পাতা]
  O --> C[client কোড, type]
  O --> T[Postman, test]
```

## কোডে দেখি

### ১. Schema থেকেই বর্ণনা

```bash
npm install express zod
```

Zod নিজেই JSON Schema দেয়, আর OpenAPI 3.1 সেটিই বোঝে:

```js
import { z } from "zod";
const Item = z.object({
  name: z.string().min(1).meta({ examples: ["tea"] }),
  price: z.int().positive().describe("in taka"),
});
console.log(JSON.stringify(z.toJSONSchema(Item), null, 1));
```

```text [আউটপুট]
{
 "$schema": "https://json-schema.org/draft/2020-12/schema",
 "type": "object",
 "properties": {
  "name": {
   "type": "string",
   "minLength": 1,
   "examples": [
    "tea"
   ]
  },
  "price": {
   "type": "integer",
   "exclusiveMinimum": 0,
   "maximum": 9007199254740991,
   "description": "in taka"
  }
 },
 "required": [
  "name",
  "price"
 ],
 "additionalProperties": false
}
```

### ২. Route আর বর্ণনা একসাথে

```js [api.js]
import express from "express";
import { z } from "zod";

const jsonSchema = (schema, io) => {
  const { $schema, ...rest } = z.toJSONSchema(schema, { io });
  return rest;
};

export function makeApi(info) {
  const app = express();
  app.use(express.json());
  const paths = {};

  function route(method, path, { summary, params = {}, body, response, status = 200 }, handler) {
    const openPath = path.replace(/:(\w+)/g, "{$1}");
    (paths[openPath] ??= {})[method] = {
      summary,
      parameters: Object.entries(params).map(([name, schema]) => ({
        name,
        in: "path",
        required: true,
        schema: jsonSchema(schema, "output"),
      })),
      ...(body && {
        requestBody: { required: true, content: { "application/json": { schema: jsonSchema(body, "input") } } },
      }),
      responses: {
        [status]: { description: "ok", content: { "application/json": { schema: jsonSchema(response, "output") } } },
        ...((body || Object.keys(params).length) && { 400: { description: "invalid input" } }),
      },
    };
    app[method](path, async (req, res) => {
      const input = z.object({ params: z.object(params), body: body ?? z.any() }).safeParse(req);
      if (!input.success) return res.status(400).json({ error: z.prettifyError(input.error) });
      res.status(status).json(response.parse(await handler(input.data)));
    });
  }

  app.get("/openapi.json", (req, res) => res.json({ openapi: "3.1.0", info, paths }));
  return { app, route };
}
```

```js [app.js]
import { z } from "zod";
import { makeApi } from "./api.js";

const { app, route } = makeApi({ title: "Rina Tea", version: "1.0.0" });
const NewItem = z.object({ name: z.string().min(1), price: z.int().positive() });
const Item = NewItem.extend({ id: z.int() });
const items = [{ id: 1, name: "tea", price: 15, secretCost: 4 }];

route("get", "/items", { summary: "All items", response: z.array(Item) }, () => items);
route("post", "/items", { summary: "Add an item", body: NewItem, response: Item, status: 201 }, ({ body }) => {
  const item = { id: items.length + 1, ...body };
  items.push(item);
  return item;
});
route(
  "get",
  "/items/:id",
  { summary: "One item", params: { id: z.coerce.number().int() }, response: Item },
  ({ params }) => items.find((i) => i.id === params.id),
);

app.get("/docs", (req, res) => {
  res.type("html").send(`<!doctype html><title>Rina Tea API</title>
<div id="app"></div>
<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>
<script>Scalar.createApiReference("#app", { url: "/openapi.json" })</script>`);
});
app.listen(3000);
```

```bash [Terminal ১]
node app.js
```

```bash
curl localhost:3000/openapi.json | jq -c '.paths | map_values(keys)'
curl localhost:3000/openapi.json | jq -c '.paths["/items/{id}"].get.parameters'
curl localhost:3000/items; echo
curl localhost:3000/items -H 'content-type: application/json' -d '{"name":""}' | jq -r .error
```

```text [আউটপুট]
{"/items":["get","post"],"/items/{id}":["get"]}
[{"name":"id","in":"path","required":true,"schema":{"type":"integer","minimum":-9007199254740991,"maximum":9007199254740991}}]
[{"name":"tea","price":15,"id":1}]
✖ Too small: expected string to have >=1 characters
  → at body.name
✖ Invalid input: expected number, received undefined
  → at body.price
```

এখন browser-এ `http://localhost:3000/docs` খুলুন: সব route, উদাহরণ, আর "Try it" বোতাম। Route যোগ করলে পাতাও বদলায়। আর `secretCost` কোথাও গেল না, কারণ উত্তরও schema দিয়ে ছাঁকা।

বড় project-এ নিজে না বানিয়ে তৈরি নিন: Fastify-এর `@fastify/swagger`, NestJS-এর `@nestjs/swagger`, বা `@hono/zod-openapi`।

### ৩. পাতার বাইরে যা মানুষ খোঁজে

তালিকা যথেষ্ট নয়। প্রথম পাতায় চারটি জিনিস:

1. **দুই মিনিটে প্রথম সফল ডাক**: কপি করার মতো একটি `curl`
2. **Login কীভাবে**: token কোথায় পাব
3. **ভুলের তালিকা**: কোন `code` মানে কী, কী করব
4. **সীমা**: মিনিটে কতবার, পাতায় কতটি

### ৪. পুরোনো হয়ে গেলে CI ধরুক

```bash
curl localhost:3000/openapi.json | jq -S . > openapi.json
```

```bash [চালাবেন না]
git diff --exit-code openapi.json || echo "API changed: commit the new openapi.json"
```

ফাইলটি Git-এ থাকলে review-তে চোখে পড়ে: "একটি ঘর **মুছে** গেল, mobile app ভাঙবে না তো?" `oasdiff` এমন ভাঙন নিজে ধরে।

## বলুন তো, কোন schema পাতায় দেখাবে?

`price: z.coerce.number()`। `io: "input"` আর `"output"` দিলে কী আসবে?

::: details উত্তর দেখুন
```js
import { z } from "zod";
const Price = z.object({ price: z.coerce.number(), size: z.string().default("small") });
for (const io of ["input", "output"]) {
  const { properties, required } = z.toJSONSchema(Price, { io });
  console.log(io, properties.price, required);
}
```

```text [আউটপুট]
input { type: 'number' } [ 'price' ]
output { type: 'number' } [ 'price', 'size' ]
```
ঢোকার সময় `size` না দিলেও চলে, বেরোনোর সময় সবসময় থাকে। তাই request-এ `input`, response-এ `output`।
:::

## সাধারণ ভুল

**১. Swagger-এর বর্ণনা comment-এ আলাদা লেখা।** দ্বিতীয় manual, পুরোনো হবেই।

**২. `/docs` production-এ খোলা, ভেতরের admin route-সহ।** ভেতরেরগুলো আলাদা, বা login-এর পেছনে।

**৩. শুধু সফল উত্তর লেখা।** Client-এর অর্ধেক কোড ভুল নিয়ে।

## পাঁচ লাইনে সারাংশ

1. OpenAPI হলো API-র মানচিত্র।
2. Schema থেকে আসুক, হাতে নয়।
3. যাচাই আর documentation এক উৎস।
4. প্রথম পাতায় চলার মতো `curl`।
5. মানচিত্র Git-এ, বদল চোখে পড়ে।

## নিজেকে যাচাই করুন

**১. Swagger আর OpenAPI?**

::: details উত্তর
Swagger ছিল পুরোনো নাম, এখন যন্ত্রগুলোর নাম (Swagger UI)। মানটির নাম OpenAPI।
:::

**২. Postman?**

::: details উত্তর
`openapi.json` import করলেই সব request তৈরি।
:::

**৩. Frontend-এর type?**

::: details উত্তর
`npx openapi-typescript` ([TypeScript বইয়ে](/typescript/fullstack-types))।
:::

## হাতে-কলমে

`DELETE /items/:id` যোগ করুন। `openapi.json`-এ কী বদলাল?

::: details সমাধান
```js [চালাবেন না]
route(
  "delete",
  "/items/:id",
  { summary: "Remove an item", params: { id: z.coerce.number().int() }, response: z.object({ ok: z.literal(true) }) },
  ({ params }) => {
    items.splice(items.findIndex((i) => i.id === params.id), 1);
    return { ok: true };
  },
);
```
`/items/{id}`-এর নিচে `get`-এর পাশে `delete` এসে গেছে, পাতা আর client দুজনেই জেনে গেল। (আসল কোডে না পেলে ৪০৪ দিন: `findIndex` `-1` দিলে `splice` **শেষেরটি** মুছে ফেলে!)
:::

## রিভিশন

- OpenAPI ফাইল থেকে কী কী পাওয়া যায়?
- কেন হাতে লেখা documentation টেকে না?
- প্রথম পাতার চারটি জিনিস কী?
