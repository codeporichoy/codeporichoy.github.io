# 🛠 Part 6: Project ও Revision

Login, token, অনুমতি, OAuth আর আক্রমণ, সব পেরিয়ে এলেন। এবার এক জায়গায় আনুন।

## Project: নিরাপদ নোট

API বানান, যেখানে:

- `POST /register`, `POST /login` cookie দেয় (session-এর hash রাখা)
- `POST /notes`, `GET /notes`, `GET /notes/:id` শুধু login থাকলে
- অন্যের নোট চাইলে **৪০৪**
- অন্য site থেকে আসা `POST` ৪০৩, আর login-এ ৫ বারের বেশি নয়

```bash
npm install express argon2 helmet express-rate-limit zod
```

::: details একটি সমাধান
```js [app.js]
import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import argon2 from "argon2";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { z } from "zod";

const db = new DatabaseSync(":memory:");
db.exec(`
  CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL) STRICT;
  CREATE TABLE sessions (id_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users (id), expires INTEGER NOT NULL) STRICT;
  CREATE TABLE notes (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users (id), text TEXT NOT NULL) STRICT;
`);
const HOUR = 60 * 60 * 1000;
const sha = (text) => createHash("sha256").update(text).digest("hex");
const Login = z.strictObject({ email: z.string().trim().toLowerCase().pipe(z.email()), password: z.string().min(10).max(200) });
const Note = z.strictObject({ text: z.string().min(1).max(1000) });
const nobody = await argon2.hash(randomBytes(16).toString("hex"));

function startSession(res, userId) {
  const id = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(sha(id), userId, Date.now() + HOUR);
  res.cookie("__Host-session", id, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: HOUR });
}

const app = express();
app.use(helmet(), express.json({ limit: "10kb" }));
app.use((req, res, next) => {
  const from = req.headers["sec-fetch-site"];
  if (req.method === "GET" || !from || from === "same-origin") return next();
  res.status(403).json({ error: "request from another site" });
});
app.use("/login", rateLimit({ windowMs: 15 * 60_000, limit: 5, message: { error: "too many tries" } }));

app.post("/register", async (req, res) => {
  const { email, password } = Login.parse(req.body);
  const row = db.prepare("INSERT INTO users (email, password) VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING id").get(email, await argon2.hash(password));
  if (!row) return res.status(409).json({ error: "email already used" });
  startSession(res, row.id);
  res.status(201).json({ id: row.id });
});

app.post("/login", async (req, res) => {
  const { email, password } = Login.parse(req.body);
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  const right = await argon2.verify(user?.password ?? nobody, password);
  if (!user || !right) return res.status(401).json({ error: "wrong email or password" });
  startSession(res, user.id);
  res.json({ id: user.id });
});

app.use("/notes", (req, res, next) => {
  const id = /(?:^|; )__Host-session=([^;]+)/.exec(req.headers.cookie ?? "")?.[1];
  const row = id && db.prepare("SELECT user_id FROM sessions WHERE id_hash = ? AND expires > ?").get(sha(id), Date.now());
  if (!row) return res.status(401).json({ error: "log in first" });
  req.userId = row.user_id;
  next();
});
app.post("/notes", (req, res) => {
  const { text } = Note.parse(req.body);
  res.status(201).json(db.prepare("INSERT INTO notes (user_id, text) VALUES (?, ?) RETURNING id, text").get(req.userId, text));
});
app.get("/notes", (req, res) => res.json(db.prepare("SELECT id, text FROM notes WHERE user_id = ?").all(req.userId)));
app.get("/notes/:id", (req, res) => {
  const note = db.prepare("SELECT id, text FROM notes WHERE id = ? AND user_id = ?").get(req.params.id, req.userId);
  if (!note) return res.status(404).json({ error: "no such note" });
  res.json(note);
});

app.use((error, req, res, next) => {
  if (error instanceof z.ZodError) return res.status(400).json({ error: z.prettifyError(error) });
  console.error(error);
  res.status(error.status ?? 500).json({ error: "something went wrong" });
});
app.listen(3000);
```

```bash [Terminal ১]
node app.js
```

```bash
as() { curl -b "$1.jar" -c "$1.jar" -w ' [%{http_code}]\n' -H 'content-type: application/json' "${@:2}"; }
as rina localhost:3000/register -d '{"email":"rina@example.com","password":"milk-tea-with-ginger"}'
as mitu localhost:3000/register -d '{"email":"mitu@example.com","password":"lemon-tea-no-sugar"}'
as rina localhost:3000/notes -d '{"text":"the secret recipe"}'
as rina localhost:3000/notes/1
as mitu localhost:3000/notes/1
as mitu localhost:3000/notes
as rina localhost:3000/notes -H 'Sec-Fetch-Site: cross-site' -d '{"text":"from evil"}'
as karim localhost:3000/notes
```

```text [আউটপুট]
{"id":1} [201]
{"id":2} [201]
{"id":1,"text":"the secret recipe"} [201]
{"id":1,"text":"the secret recipe"} [200]
{"error":"no such note"} [404]
[] [200]
{"error":"request from another site"} [403]
{"error":"log in first"} [401]
```
:::

## মিশ্র প্রশ্ন

**১. Database চুরি হলো। argon2 থাকলে কী বাঁচল, কী গেল?**

::: details উত্তর
Password-গুলো (দুর্বলগুলো ছাড়া) বাঁচল। Email, নোট, সব গেল। Session-এর hash থাকায় কেউ login করা অবস্থায় ঢুকতে পারবে না। ([Login](./auth))
:::

**২. JWT-তে `role: "owner"` নিজে লিখে দিলে?**

::: details উত্তর
সিল মিলবে না। তবে payload সবাই পড়তে পারে। ([JWT](./jwt))
:::

**৩. `/invoices/1001` বদলে `/invoices/1002` দিলেন, অন্যের বিল এল।**

::: details উত্তর
IDOR। Query-তে `AND user_id = ?`। ([Authorization](./authorization))
:::

**৪. CORS error, অথচ `curl`-এ চলে।**

::: details উত্তর
CORS browser-এর নিয়ম। Server-এ আপনার frontend-এর origin যোগ করুন। ([Security](./security))
:::

**৫. Google login-এ `redirect_uri_mismatch`।**

::: details উত্তর
Console-এ লেখা ঠিকানা আর পাঠানোটি হুবহু এক নয় (http/https, port, শেষের `/`)। ([OAuth](./oauth))
:::

**৬. Webhook-এর সিল মেলে না, যদিও secret ঠিক।**

::: details উত্তর
`express.json()` আগে body খুলে ফেলেছে। কাঁচা body-র ওপর সিল। ([Webhook](./advanced-security))
:::

**৭. সব user-এর জন্য rate limit একসাথে শেষ হয়।**

::: details উত্তর
Proxy-র পেছনে সবার IP এক। `trust proxy`। ([Security](./security))
:::

## নিজেকে টিক দিন

- [ ] Password hash আর session cookie নিজের হাতে লিখতে পারি
- [ ] প্রতি query-তে মালিকানা দেখি
- [ ] নতুন API-তে helmet, size limit আর rate limit প্রথমেই দিই
- [ ] OAuth-এর ছবিটি আঁকতে পারি
- [ ] Secret ফাঁস হলে কী করব জানি
