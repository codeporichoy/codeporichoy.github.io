# ৬১. Project ২: Blog API, TypeScript-এ

> **এই অধ্যায় শেষে পারবেন:** Login, মালিকানা, খোঁজা, pagination আর docs-সহ একটি API, TypeScript ও Drizzle দিয়ে, module ধরে সাজিয়ে বানাতে।
>
> **আগে জানা দরকার:** [ORM](./prisma), [Authorization](./authorization), [কাঠামো](./code-structure)

## গল্প দিয়ে শুরু

মিতু রান্নার গল্প লেখেন, পাঠক মন্তব্য করেন। দেখতে সাধারণ CRUD। কিন্তু প্রশ্নগুলো সাধারণ নয়: খসড়া কে দেখবে? অন্যের লেখা কে বদলাবে? হাজার লেখায় খোঁজা কত দ্রুত? বেশির ভাগ চাকরির প্রথম কাজ ঠিক এমন একটি API, তাই এটি **চাকরির মতো করেই** বানাই।

## সহজ করে ভাবুন: কে কী পারে

| | পাঠক | লেখক, নিজের | লেখক, অন্যের |
| --- | --- | --- | --- |
| প্রকাশিত লেখা পড়া | হ্যাঁ | হ্যাঁ | হ্যাঁ |
| খসড়া পড়া | ৪০৪ | হ্যাঁ | ৪০৪ |
| বদলানো, প্রকাশ | ৪০১ | হ্যাঁ | ৪০৪ বা ৪০৩ |
| মন্তব্য | ৪০১ | হ্যাঁ | হ্যাঁ |

Code-এর আগে এই table। এটিই পরে test হবে।

## কোডে দেখি

### ধাপ ১: Schema

```bash
npm install express drizzle-orm pg zod argon2
npm install -D drizzle-kit typescript @types/node @types/express @types/pg
mkdir -p src
```

```ts [src/schema.ts]
import { sql } from "drizzle-orm";
import { boolean, index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

const id = () => integer().primaryKey().generatedAlwaysAsIdentity();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: id(),
  email: text().notNull().unique(),
  password: text().notNull(),
});
export const sessions = pgTable("sessions", {
  idHash: text("id_hash").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp({ withTimezone: true }).notNull(),
});
export const posts = pgTable(
  "posts",
  {
    id: id(),
    authorId: integer("author_id").notNull().references(() => users.id),
    title: text().notNull(),
    body: text().notNull(),
    published: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("posts_public").on(t.id.desc()).where(sql`${t.published}`),
    index("posts_search").using("gin", sql`to_tsvector('simple', ${t.title} || ' ' || ${t.body})`),
  ],
);
export const comments = pgTable(
  "comments",
  {
    id: id(),
    postId: integer("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    authorId: integer("author_id").notNull().references(() => users.id),
    text: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_post").on(t.postId)],
);
```

```ts [drizzle.config.ts]
import { defineConfig } from "drizzle-kit";
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://postgres:secret@localhost:5432/postgres" },
});
```

```json [tsconfig.json]
{
  "compilerOptions": {
    "target": "esnext",
    "module": "nodenext",
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true
  },
  "include": ["src", "*.ts"]
}
```

`posts_public` একটি **partial index**: শুধু প্রকাশিতগুলো, তাই ছোট। `gin` index শব্দ দিয়ে খোঁজার জন্য; `simple` মানে বাংলাতেও চলে, তবে শব্দের রূপ (খাই, খেয়েছি) মেলায় না।

### ধাপ ২: লগইন, ছোট করে

```ts [src/auth.ts]
import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { and, eq, gt } from "drizzle-orm";
import { type RequestHandler, Router } from "express";
import { z } from "zod";
import type { Db } from "./db.ts";
import { sessions, users } from "./schema.ts";

declare global {
  namespace Express {
    interface Request {
      userId?: number;
    }
  }
}

const DAY = 24 * 60 * 60 * 1000;
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const Form = z.strictObject({ email: z.string().trim().toLowerCase().pipe(z.email()), password: z.string().min(10).max(200) });
const nobody = await argon2.hash(randomBytes(16).toString("hex"));

export const loadUser = (db: Db): RequestHandler => async (req, res, next) => {
  const id = /(?:^|; )__Host-session=([^;]+)/.exec(req.headers.cookie ?? "")?.[1];
  if (id) {
    const [row] = await db
      .select({ userId: sessions.userId })
      .from(sessions)
      .where(and(eq(sessions.idHash, sha(id)), gt(sessions.expires, new Date())));
    if (row) req.userId = row.userId;
  }
  next();
};

export const mustLogin: RequestHandler = (req, res, next) => {
  if (req.userId === undefined) return void res.status(401).json({ error: "log in first" });
  next();
};

export function authRoutes(db: Db) {
  const router = Router();

  router.post("/register", async (req, res) => {
    const { email, password } = Form.parse(req.body);
    const [user] = await db.insert(users).values({ email, password: await argon2.hash(password) }).onConflictDoNothing().returning({ id: users.id });
    if (!user) return void res.status(409).json({ error: "email already used" });
    res.status(201).json(user);
  });

  router.post("/login", async (req, res) => {
    const { email, password } = Form.parse(req.body);
    const [user] = await db.select().from(users).where(eq(users.email, email));
    const right = await argon2.verify(user?.password ?? nobody, password);
    if (!user || !right) return void res.status(401).json({ error: "wrong email or password" });
    const id = randomBytes(32).toString("base64url");
    await db.insert(sessions).values({ idHash: sha(id), userId: user.id, expires: new Date(Date.now() + 7 * DAY) });
    res.cookie("__Host-session", id, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 7 * DAY });
    res.json({ id: user.id });
  });
  return router;
}
```

```ts [src/db.ts]
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema.ts";

export const openDb = (url = process.env.DATABASE_URL ?? "postgres://postgres:secret@localhost:5432/postgres") => drizzle(url, { schema });
export type Db = ReturnType<typeof openDb>;
```

### ধাপ ৩: লেখা ও মন্তব্য

```ts [src/posts.ts]
import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { mustLogin } from "./auth.ts";
import type { Db } from "./db.ts";
import { comments, posts, users } from "./schema.ts";

const Id = z.coerce.number().int().positive();
const Post = z.strictObject({ title: z.string().trim().min(1).max(200), body: z.string().max(50_000) });
const Patch = Post.partial().extend({ published: z.boolean().optional() });
const List = z.object({
  before: Id.optional(),
  limit: Id.max(50).default(10),
  search: z.string().trim().max(100).optional(),
});

export function postRoutes(db: Db) {
  const router = Router();
  const visibleTo = (userId = 0) => or(posts.published, eq(posts.authorId, userId));

  router.get("/", async (req, res) => {
    const { before, limit, search } = List.parse(req.query);
    const rows = await db
      .select({ id: posts.id, title: posts.title, author: users.email, comments: db.$count(comments, eq(comments.postId, posts.id)) })
      .from(posts)
      .innerJoin(users, eq(users.id, posts.authorId))
      .where(
        and(
          posts.published,
          before ? lt(posts.id, before) : undefined,
          search ? sql`to_tsvector('simple', ${posts.title} || ' ' || ${posts.body}) @@ websearch_to_tsquery('simple', ${search})` : undefined,
        ),
      )
      .orderBy(desc(posts.id))
      .limit(limit + 1);
    const data = rows.slice(0, limit).map((row) => ({ ...row, author: row.author.split("@")[0] }));
    res.json({ data, next: rows.length > limit ? data.at(-1)?.id : null });
  });

  router.get("/:id", async (req, res) => {
    const post = await db.query.posts.findFirst({ where: and(eq(posts.id, Id.parse(req.params.id)), visibleTo(req.userId)) });
    if (!post) return void res.status(404).json({ error: "no such post" });
    res.json(post);
  });

  router.post("/", mustLogin, async (req, res) => {
    const [post] = await db.insert(posts).values({ ...Post.parse(req.body), authorId: req.userId! }).returning();
    res.status(201).json(post);
  });

  router.patch("/:id", mustLogin, async (req, res) => {
    const change = Patch.parse(req.body);
    if (Object.keys(change).length === 0) return void res.status(400).json({ error: "nothing to change" });
    const [post] = await db
      .update(posts)
      .set(change)
      .where(and(eq(posts.id, Id.parse(req.params.id)), eq(posts.authorId, req.userId!)))
      .returning();
    if (!post) return void res.status(404).json({ error: "no such post of yours" });
    res.json(post);
  });

  router.post("/:id/comments", mustLogin, async (req, res) => {
    const { text } = z.strictObject({ text: z.string().trim().min(1).max(2000) }).parse(req.body);
    const postId = Id.parse(req.params.id);
    const [post] = await db.select({ id: posts.id }).from(posts).where(and(eq(posts.id, postId), visibleTo(req.userId)));
    if (!post) return void res.status(404).json({ error: "no such post" });
    const [comment] = await db.insert(comments).values({ postId, authorId: req.userId!, text }).returning({ id: comments.id, text: comments.text });
    res.status(201).json(comment);
  });
  return router;
}
```

মালিকানা **query-র ভেতরে** (`eq(posts.authorId, req.userId!)`), আলাদা `if`-এ নয়। `req.userId!`-এর `!` ঠিক আছে শুধু `mustLogin`-এর পরে; অন্য কোথাও লিখলে সেটি মিথ্যা।

### ধাপ ৪: জোড়া ও চালানো

```ts [src/app.ts]
import express, { type ErrorRequestHandler } from "express";
import { z } from "zod";
import { authRoutes, loadUser } from "./auth.ts";
import type { Db } from "./db.ts";
import { postRoutes } from "./posts.ts";

export function makeApp(db: Db) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }), loadUser(db));
  app.use("/auth", authRoutes(db));
  app.use("/posts", postRoutes(db));
  app.use((req, res) => void res.status(404).json({ error: "no such page" }));

  const onError: ErrorRequestHandler = (error, req, res, next) => {
    if (error instanceof z.ZodError) return void res.status(400).json({ error: z.prettifyError(error) });
    if (typeof error?.status === "number" && error.status < 500) return void res.status(error.status).json({ error: error.message });
    console.error(error);
    res.status(500).json({ error: "something went wrong" });
  };
  app.use(onError);
  return app;
}
```

```bash
npx drizzle-kit generate --name start >/dev/null && npx drizzle-kit migrate >/dev/null 2>&1
ls drizzle/*.sql
npx tsc && echo "types are fine"
```

```text [আউটপুট]
drizzle/0000_start.sql
types are fine
```

### ধাপ ৫: Table থেকে test

```ts [src/app.test.ts]
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { sql } from "drizzle-orm";
import { makeApp } from "./app.ts";
import { openDb } from "./db.ts";

const db = openDb();
const server = makeApp(db).listen(0);
let base: string;

before(async () => {
  if (!server.listening) await once(server, "listening");
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
  await db.execute(sql`TRUNCATE users, sessions, posts, comments RESTART IDENTITY`);
});
after(async () => {
  server.close();
  server.closeAllConnections();
  await db.$client.end();
});

async function person(name?: string) {
  let cookie = "";
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(base + path, { method, headers: { "content-type": "application/json", cookie }, ...(body ? { body: JSON.stringify(body) } : {}) });
    cookie = res.headers.getSetCookie()[0]?.split(";")[0] ?? cookie;
    return { status: res.status, body: (await res.json()) as any };
  };
  if (name) {
    const form = { email: `${name}@example.com`, password: "milk-tea-with-ginger" };
    await call("POST", "/auth/register", form);
    await call("POST", "/auth/login", form);
  }
  return call;
}

test("who may do what", async () => {
  const [reader, mitu, rina] = await Promise.all([person(), person("mitu"), person("rina")]);
  assert.equal((await reader("POST", "/posts", { title: "x", body: "" })).status, 401);

  const { id } = (await mitu("POST", "/posts", { title: "আদা চা", body: "পানি ফুটান, আদা দিন" })).body;
  assert.equal((await mitu("GET", `/posts/${id}`)).status, 200);
  for (const other of [reader, rina]) assert.equal((await other("GET", `/posts/${id}`)).status, 404);
  assert.equal((await rina("POST", `/posts/${id}/comments`, { text: "hi" })).status, 404);

  assert.equal((await rina("PATCH", `/posts/${id}`, { published: true })).status, 404);
  assert.equal((await mitu("PATCH", `/posts/${id}`, { published: true })).body.title, "আদা চা");
  assert.equal((await reader("GET", `/posts/${id}`)).status, 200);
  assert.equal((await rina("POST", `/posts/${id}/comments`, { text: "দারুণ!" })).status, 201);
});

test("list, search and pages", async () => {
  const [reader, mitu] = await Promise.all([person(), person("mitu")]);
  for (const title of ["লেবু চা", "কেক", "দুধ চা"]) {
    const { id } = (await mitu("POST", "/posts", { title, body: "" })).body;
    await mitu("PATCH", `/posts/${id}`, { published: true });
  }
  const titles = (answer: any) => answer.body.data.map((post: any) => post.title);

  const first = await reader("GET", "/posts?limit=2");
  assert.deepEqual(titles(first), ["দুধ চা", "কেক"]);
  assert.deepEqual(titles(await reader("GET", `/posts?limit=2&before=${first.body.next}`)), ["লেবু চা", "আদা চা"]);
  assert.deepEqual(titles(await reader("GET", `/posts?search=${encodeURIComponent("চা -লেবু")}`)), ["দুধ চা", "আদা চা"]);
  assert.equal((await reader("GET", "/posts?limit=5000")).status, 400);
});

test("nobody becomes the author of another post", async () => {
  const rina = await person("rina");
  assert.equal((await rina("POST", "/posts", { title: "x", body: "", authorId: 1 })).status, 400);
  assert.equal((await rina("POST", "/auth/login", { email: "mitu@example.com", password: "wrong-password" })).status, 401);
});
```

```bash
node --test src/app.test.ts | grep -E '^(✔|✖)'
```

```text [আউটপুট]
✔ who may do what (289.97515ms)
✔ list, search and pages (152.171006ms)
✔ nobody becomes the author of another post (177.306193ms)
```

## বলুন তো, কেন ৪০৪, ৪০৩ নয়?

রিনা মিতুর **প্রকাশিত** লেখা বদলাতে গেলেও আমরা ৪০৪ দিই। ৪০৩ কি বেশি সৎ হতো?

::: details উত্তর দেখুন
প্রকাশিত লেখায় ৪০৩ ঠিকই হতো, লেখাটি তো সবাই দেখে। কিন্তু খসড়ায় ৪০৩ বলে দিত "এই id-তে কিছু আছে"। আলাদা করতে দ্বিতীয় query লাগত। আমরা সরলটি নিলাম, আর বার্তায় লিখলাম "no such post **of yours**"। দুটিই মানা যায়, একটিতে স্থির থাকুন।
:::

## সাধারণ ভুল

**১. `returning()` দিয়ে পুরো user পাঠানো।** Password hash-ও যায়। `returning({ id: users.id })`।

**২. `ILIKE '%চা%'` দিয়ে খোঁজা।** Index কাজে লাগে না, আর "চাবি"-ও মেলে।

**৩. Test-এ শুধু মালিকের পথ।** Table-এর প্রতিটি "না" আলাদা করে test করুন।

## পাঁচ লাইনে সারাংশ

1. কে-কী-পারে table আগে, code পরে।
2. মালিকানা query-র ভেতরে।
3. Zod থেকে type, Drizzle থেকে type।
4. খোঁজা full-text index দিয়ে।
5. প্রতিটি "না"-র test আছে।

## হাতে-কলমে

যোগ করুন: (১) মন্তব্যের তালিকা, cursor-সহ, (২) `DELETE /posts/:id`, (৩) [OpenAPI docs](./api-docs), (৪) [helmet ও rate limit](./security), (৫) [Dockerfile ও CI](./docker)।

::: details সমাধান
ইঙ্গিত: (২) `onDelete: "cascade"` থাকায় মন্তব্য নিজেই যাবে; মোছার আগে ভাবুন সত্যিই মুছবেন, নাকি `deleted_at` দেবেন। (৪) `/auth`-এ কড়া সীমা, বাকিতে ঢিলা। (৫) `CMD ["node", "src/server.ts"]`, build ছাড়াই।
:::

## রিভিশন

- Partial index এখানে কী বাঁচায়?
- `req.userId!` কোথায় নিরাপদ, কোথায় মিথ্যা?
- নিজের পরের API-তে কোন ধাপটি আগে করবেন?
