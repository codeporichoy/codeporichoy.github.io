# ৩৪. Login: Password ও Session

> **এই অধ্যায় শেষে পারবেন:** Password ঠিকভাবে রাখতে, নিজের হাতে session login বানাতে, আর cookie-র তিন পাহারাদার চিনতে।
>
> **আগে জানা দরকার:** [Express](./express), [Database ও SQL](./database)

## গল্প দিয়ে শুরু

মেলার গেটে টিকিট দেখিয়ে ঢুকলেন, হাতে একটি **ব্যান্ড** পরিয়ে দিল। এরপর প্রতি দোকানে টিকিট নয়, ব্যান্ড দেখালেই হয়। গেটের খাতায় লেখা আছে ব্যান্ড ৭৩১ কার। ব্যান্ড হারালে খাতা থেকে নম্বরটি কেটে দিলেই সেটি অচল। টিকিট হলো password, ব্যান্ড হলো session cookie।

## সহজ করে ভাবুন: দুটি আলাদা প্রশ্ন

| প্রশ্ন | নাম | কোথায় |
| --- | --- | --- |
| আপনি কে? | Authentication | এই অধ্যায় |
| আপনি কি এটি পারেন? | Authorization | [পরে](./authorization) |

## কোডে দেখি

### ১. Password কখনো রাখবেন না, রাখবেন তার hash

Hash একমুখী: password থেকে hash হয়, hash থেকে password ফেরে না। তবে SHA-256 নয়! সেটি এত **দ্রুত** যে চোর সেকেন্ডে কোটি কোটি অনুমান করতে পারে। চাই ইচ্ছে করে ধীর ও memory-খেকো একটি: **argon2id**।

```bash
npm install express argon2
```

```js [hash.js]
import argon2 from "argon2";

const a = await argon2.hash("milk-tea-with-ginger");
const b = await argon2.hash("milk-tea-with-ginger");
console.log(a.slice(0, 30));
console.log("same password, same hash?", a === b);
console.log(await argon2.verify(a, "milk-tea-with-ginger"), await argon2.verify(a, "milk-tea"));
```

```text [আউটপুট]
$argon2id$v=19$m=65536,t=3,p=4
same password, same hash? false
true false
```

প্রতিবার আলাদা, কারণ ভেতরে একটি এলোমেলো **salt** থাকে। তাই দুজনের একই password হলেও বোঝা যায় না, আর আগে থেকে বানানো তালিকাও কাজে আসে না। Salt আর সেটিং hash-এর লেখার ভেতরেই থাকে, আলাদা রাখতে হয় না।

### ২. Session: খাতা আর ব্যান্ড

```js [db.js]
import { DatabaseSync } from "node:sqlite";

export const db = new DatabaseSync("login.db");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id       INTEGER PRIMARY KEY,
    email    TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS sessions (
    id_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
  ) STRICT;
`);
```

```js [sessions.js]
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db.js";

const WEEK = 7 * 24 * 60 * 60 * 1000;
const NAME = "__Host-session";
const OPTIONS = { httpOnly: true, secure: true, sameSite: "lax", path: "/" };
const hash = (id) => createHash("sha256").update(id).digest("hex");
const readCookie = (req) =>
  req.headers.cookie?.split("; ").find((part) => part.startsWith(`${NAME}=`))?.slice(NAME.length + 1);

export function startSession(res, userId) {
  const id = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(hash(id), userId, Date.now() + WEEK);
  res.cookie(NAME, id, { ...OPTIONS, maxAge: WEEK });
}

export function endSession(req, res) {
  const id = readCookie(req);
  if (id) db.prepare("DELETE FROM sessions WHERE id_hash = ?").run(hash(id));
  res.clearCookie(NAME, OPTIONS);
}

export function loadUser(req, res, next) {
  const id = readCookie(req);
  req.user = id
    ? db
        .prepare("SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id_hash = ? AND s.expires > ?")
        .get(hash(id), Date.now())
    : undefined;
  next();
}

export function mustLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "log in first" });
  next();
}
```

- Session id **এলোমেলো ৩২ byte**, গুনতি নয়; অনুমান করা যায় না
- Database-এ id নয়, তার hash। খাতা চুরি হলেও ব্যান্ড বানানো যাবে না। (এখানে SHA-256 ঠিক আছে: id আগে থেকেই এলোমেলো, অনুমানের তালিকা নেই)

| Cookie-র পাহারাদার | কী ঠেকায় |
| --- | --- |
| `HttpOnly` | পাতার JavaScript cookie পড়তে পারে না ([XSS](./security)) |
| `Secure` | শুধু HTTPS-এ যায় (`localhost` ছাড়) |
| `SameSite=Lax` | অন্য site-এর form দিয়ে পাঠালে যায় না ([CSRF](./security)) |
| নামে `__Host-` | Browser নিজে দেখে `Secure` আছে, আর subdomain বসাতে পারে না |

### ৩. Register, login, logout

```js [app.js]
import argon2 from "argon2";
import express from "express";
import { db } from "./db.js";
import { endSession, loadUser, mustLogin, startSession } from "./sessions.js";

const app = express();
app.use(express.json(), loadUser);

function readForm(req) {
  const { email, password } = req.body ?? {};
  if (typeof email !== "string" || !email.includes("@")) return { problem: "email is needed" };
  if (typeof password !== "string" || password.length < 10 || password.length > 200) {
    return { problem: "password must have 10 to 200 characters" };
  }
  return { email: email.trim().toLowerCase(), password };
}

app.post("/register", async (req, res) => {
  const { email, password, problem } = readForm(req);
  if (problem) return res.status(400).json({ error: problem });
  const row = db
    .prepare("INSERT INTO users (email, password) VALUES (?, ?) ON CONFLICT DO NOTHING RETURNING id")
    .get(email, await argon2.hash(password));
  if (!row) return res.status(409).json({ error: "email already used" });
  startSession(res, row.id);
  res.status(201).json({ id: row.id, email });
});

const nobody = await argon2.hash("nobody has this password");

app.post("/login", async (req, res) => {
  const { email, password, problem } = readForm(req);
  if (problem) return res.status(400).json({ error: problem });
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  const right = await argon2.verify(user?.password ?? nobody, password);
  if (!user || !right) return res.status(401).json({ error: "wrong email or password" });
  startSession(res, user.id);
  res.json({ id: user.id, email });
});

app.post("/logout", (req, res) => {
  endSession(req, res);
  res.sendStatus(204);
});

app.get("/me", mustLogin, (req, res) => res.json(req.user));
app.listen(3000);
```

```bash [Terminal ১]
node app.js
```

```bash
api() { curl -b jar -c jar -w ' [%{http_code}]\n' -H 'content-type: application/json' "$@"; }
api localhost:3000/me
api localhost:3000/register -d '{"email":"Rina@Example.com","password":"milk-tea-with-ginger"}'
api localhost:3000/me
api -X POST localhost:3000/logout
api localhost:3000/me
api localhost:3000/login -d '{"email":"rina@example.com","password":"wrong-password"}'
api localhost:3000/login -d '{"email":"mitu@example.com","password":"wrong-password"}'
```

```text [আউটপুট]
{"error":"log in first"} [401]
{"id":1,"email":"rina@example.com"} [201]
{"id":1,"email":"rina@example.com"} [200]
 [204]
{"error":"log in first"} [401]
{"error":"wrong email or password"} [401]
{"error":"wrong email or password"} [401]
```

শেষ দুটি উত্তর **হুবহু এক**: "email নেই" বললে চোর জেনে যেত কার account আছে। `nobody`-র hash মেলানো হয় যাতে **সময়ও** এক লাগে।

## আসল site-এ আরও যা লাগে

- **চেষ্টার সীমা**: প্রতি email ও IP-তে, যেমন ১৫ মিনিটে ১০ বার ([rate limit](./security))
- **Password বদলালে** সেই user-এর সব session মুছুন
- **ভুলে গেলে**: এলোমেলো token email করুন, database-এ তার hash, মেয়াদ ৩০ মিনিট, একবারই চলবে। Email না থাকলেও একই উত্তর
- **Password-এর নিয়ম**: লম্বা হোক, ফাঁস হওয়া তালিকায় না থাকুক। "একটি বড় হাতের, একটি চিহ্ন" আর প্রতি মাসে বদলানোর নিয়ম এখন আর পরামর্শ নয়
- **Passkey**: password-ই নয়, ফোনের আঙুলের ছাপ। `@simplewebauthn/server` দেখুন। Phishing-এ কাজ করে না বলে সবচেয়ে নিরাপদ
- নিজে না বানাতে চাইলে Better Auth-এর মতো library, বা পুরো সেবা

## বলুন তো, কোনটি দ্রুত, আর সেটি ভালো না খারাপ?

```js
import { createHash } from "node:crypto";
import argon2 from "argon2";
const time = async (work) => {
  const start = performance.now();
  await work();
  return performance.now() - start;
};
const sha = await time(() => { for (let i = 0; i < 1000; i++) createHash("sha256").update("milk-tea").digest(); });
const slow = await time(() => argon2.hash("milk-tea"));
console.log("one argon2 costs more than 1000 sha256:", slow > sha);
```

::: details উত্তর দেখুন
```text [আউটপুট]
one argon2 costs more than 1000 sha256: true
```

ধীর হওয়াটাই গুণ। আপনার login-এ কয়েক দশ মিলিসেকেন্ড কেউ টের পায় না, কিন্তু চোরের কোটি অনুমান বছরের পর বছর লাগে।
:::

## সাধারণ ভুল

**১. Session id `localStorage`-এ।** যেকোনো XSS পড়ে নেবে। `HttpOnly` cookie।

**২. `SELECT *` দিয়ে user পাঠানো।** Password hash browser-এ চলে গেল। দরকারি column-ই নিন।

**৩. Login-এর পরে পুরোনো session id রেখে দেওয়া।** Session fixation। Login হলেই নতুন id।

**৪. Error-এ বা log-এ password ছাপা।** `req.body` পুরো log করবেন না।

## পাঁচ লাইনে সারাংশ

1. Password নয়, argon2id hash রাখুন।
2. Session id এলোমেলো, database-এ তার hash।
3. Cookie: HttpOnly, Secure, SameSite।
4. ভুল email আর ভুল password, উত্তর একই।
5. Logout মানে server-এর খাতা থেকেও মোছা।

## নিজেকে যাচাই করুন

**১. bcrypt দিয়ে লেখা project বদলাতে হবে?**

::: details উত্তর
না, bcrypt এখনো চলনসই। তবে তা ৭২ byte-এর পরের অংশ পড়ে না। নতুন হলে argon2id।
:::

**২. Node-এর ভেতরেই argon2 আছে?**

::: details উত্তর
হ্যাঁ, `crypto.argon2()`, তবে salt আর সেটিং জোড়ার কাজ নিজের। Package-টি সহজ।
:::

**৩. Session কোথায় রাখবেন?**

::: details উত্তর
Database বা [Redis](./caching)। Process-এর `Map`-এ নয়: restart-এ সবাই logout।
:::

## হাতে-কলমে

"সব device থেকে logout" লিখুন: `endAllSessions(userId)`, আর কতগুলো মুছল তা ফেরত দিক।

::: details সমাধান
```js [everywhere.js]
import { db } from "./db.js";

export function endAllSessions(userId) {
  return db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId).changes;
}

for (const id of ["phone", "laptop"]) db.prepare("INSERT INTO sessions VALUES (?, 1, ?)").run(id, Date.now() + 1000);
console.log(endAllSessions(1), endAllSessions(1));
```

```text [আউটপুট]
2 0
```
:::

## রিভিশন

- SHA-256 password-এর জন্য খারাপ, session id-র জন্য ঠিক: কেন?
- Cookie-র চারটি পাহারাদার বলুন
- Login-এ সময়ও এক রাখতে হয় কেন?
