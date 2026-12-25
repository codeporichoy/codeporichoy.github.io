# 🛠 Part 4: Project ও Revision

এখন যেকোনো কিছুর API সাজাতে পারবেন।

## প্রজেক্ট: Notes API

কেবল memory-তে, কিন্তু বাকি সব আসল project-এর মতো:

1. `GET /notes?tag=home&limit=2&after=...`, `POST`, `GET /:id`, `PATCH /:id`, `DELETE /:id`
2. সব input Zod দিয়ে, অচেনা ঘর বাতিল
3. সব ভুল এক চেহারায়
4. `makeApp()` আলাদা, যাতে port না খুলে পরীক্ষা করা যায়

::: details একটি সমাধান
```bash
npm install express zod
```

```js [app.js]
import express from "express";
import { z } from "zod";

const NewNote = z.strictObject({
  text: z.string().trim().min(1).max(500),
  tags: z.array(z.string().toLowerCase()).max(5).default([]),
});
const Change = NewNote.partial().refine((c) => Object.keys(c).length > 0, "nothing to change");
const Id = z.coerce.number().int().positive();
const List = z.object({
  tag: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  after: z.coerce.number().int().optional(),
});

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const read = (schema, value) => {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError(400, result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return result.data;
};

export function makeApp() {
  const notes = new Map();
  let nextId = 1;
  const find = (req) => {
    const note = notes.get(read(Id, req.params.id));
    if (!note) throw new HttpError(404, "no such note");
    return note;
  };

  const app = express();
  app.use(express.json({ limit: "10kb" }));

  app.get("/notes", (req, res) => {
    const { tag, limit, after = Infinity } = read(List, req.query);
    const found = [...notes.values()]
      .filter((n) => n.id < after && (!tag || n.tags.includes(tag)))
      .toSorted((a, b) => b.id - a.id);
    const data = found.slice(0, limit);
    res.json({ data, next: found.length > limit ? data.at(-1).id : null });
  });
  app.post("/notes", (req, res) => {
    const note = { id: nextId++, ...read(NewNote, req.body) };
    notes.set(note.id, note);
    res.status(201).location(`/notes/${note.id}`).json(note);
  });
  app.get("/notes/:id", (req, res) => res.json(find(req)));
  app.patch("/notes/:id", (req, res) => res.json(Object.assign(find(req), read(Change, req.body))));
  app.delete("/notes/:id", (req, res) => {
    notes.delete(find(req).id);
    res.sendStatus(204);
  });

  app.use((req, res) => res.status(404).json({ error: "no such route" }));
  app.use((error, req, res, next) => {
    const status = error.status ?? 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ error: status < 500 ? error.message : "something went wrong" });
  });
  return app;
}
```

```js [try.js]
import { makeApp } from "./app.js";

const server = makeApp().listen(0);
const base = `http://localhost:${server.address().port}`;
async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  console.log(method, path, res.status, await res.text());
}
for (const text of ["buy milk", "call mum", "pay rent"]) await call("POST", "/notes", { text, tags: ["Home"] });
await call("GET", "/notes?tag=home&limit=2");
await call("GET", "/notes?tag=home&limit=2&after=2");
await call("PATCH", "/notes/1", { text: "buy 2 milk" });
await call("PATCH", "/notes/1", { id: 9 });
await call("DELETE", "/notes/2");
await call("GET", "/notes/2");
server.close();
```

```bash
node try.js
```

```text [আউটপুট]
POST /notes 201 {"id":1,"text":"buy milk","tags":["home"]}
POST /notes 201 {"id":2,"text":"call mum","tags":["home"]}
POST /notes 201 {"id":3,"text":"pay rent","tags":["home"]}
GET /notes?tag=home&limit=2 200 {"data":[{"id":3,"text":"pay rent","tags":["home"]},{"id":2,"text":"call mum","tags":["home"]}],"next":2}
GET /notes?tag=home&limit=2&after=2 200 {"data":[{"id":1,"text":"buy milk","tags":["home"]}],"next":null}
PATCH /notes/1 200 {"id":1,"text":"buy 2 milk","tags":[]}
PATCH /notes/1 400 {"error":": Unrecognized key: \"id\""}
DELETE /notes/2 204
GET /notes/2 404 {"error":"no such note"}
```

`PATCH`-এর উত্তরটি ভালো করে দেখুন। `tags` কি হারিয়ে গেল? Zod-এ `.partial()` দিলেও ভেতরের `.default([])` থেকে যায়, তাই না পাঠানো `tags` খালি তালিকা হয়ে আসে আর আসলটি মুছে দেয়! সারাই: `NewNote`-এ default না রেখে, তৈরির সময় বসান।
:::

## মিশ্র প্রশ্ন

**১. Error handler চলছেই না। কোন দুটি জায়গা দেখবেন?**

::: details উত্তর
সবার শেষে আছে তো? চার parameter আছে তো? ([Middleware](./advanced-express))
:::

**২. ৪০৯ আর ৪০০-এর পার্থক্য?**

::: details উত্তর
৪০০: লেখায় ভুল। ৪০৯: লেখা ঠিক, এখনকার অবস্থার সাথে মেলে না। ([REST](./rest-api))
:::

**৩. `?limit=5` দিলেন, `limit + 1` যোগ করে `"51"`। কেন?**

::: details উত্তর
Query সবসময় লেখা। `z.coerce.number()`। ([Validation](./validation))
:::

**৪. Feed-এ একই post দুবার আসছে।**

::: details উত্তর
Offset pagination। Cursor নিন। ([Pagination](./pagination))
:::

**৫. `photo.png` নামের ফাইল কি ছবি?**

::: details উত্তর
জানা নেই। প্রথম কয়েক byte দেখুন। ([Upload](./file-handling))
:::
