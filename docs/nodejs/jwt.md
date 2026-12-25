# ৩৫. JWT: স্বাক্ষর করা Token

> **এই অধ্যায় শেষে পারবেন:** JWT-এর ভেতর কী থাকে দেখতে, নিরাপদে বানাতে ও যাচাই করতে, আর কখন session-ই ভালো তা ঠিক করতে।
>
> **আগে জানা দরকার:** [Login ও Session](./auth)

## গল্প দিয়ে শুরু

মেলার আরেক গেটে খাতা নেই। তারা দেয় একটি **সিল মারা চিঠি**: "এই ব্যক্তি রিনা, রাত ১০টা পর্যন্ত ঢুকতে পারবেন।" যেকোনো দোকানদার সিল দেখে নিজেই যাচাই করে, গেটে ফোন করতে হয় না। দারুণ! কিন্তু রিনার চিঠি চুরি হলে? কেটে দেওয়ার খাতাই নেই, রাত ১০টা পর্যন্ত চোরও রিনা। এই চিঠি JWT।

## সহজ করে ভাবুন: চিঠির তিন অংশ

| অংশ | ভেতরে | গোপন? |
| --- | --- | --- |
| Header | কোন নিয়মে সিল (`alg`) | না |
| Payload | কে, কার জন্য, কখন শেষ | **না!** যে কেউ পড়তে পারে |
| Signature | প্রথম দুটির সিল | নকল করা যায় না |

## কোডে দেখি

### ১. বানানো ও খোলা

```bash
npm install jose
```

```js [tokens.js]
import { jwtVerify, SignJWT } from "jose";

const secret = new TextEncoder().encode(process.env.JWT_SECRET ?? "only-for-learning-use-32-random-bytes");
const RULES = { issuer: "rina-tea", audience: "rina-tea-api", algorithms: ["HS256"] };

export const makeAccess = (user, life = "10m") =>
  new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuer(RULES.issuer)
    .setAudience(RULES.audience)
    .setIssuedAt()
    .setExpirationTime(life)
    .sign(secret);

export const readAccess = async (token) => (await jwtVerify(token, secret, RULES)).payload;
```

```js [look.js]
import { makeAccess, readAccess } from "./tokens.js";

const token = await makeAccess({ id: 7, role: "owner" });
const [header, payload] = token.split(".");
console.log(Buffer.from(header, "base64url").toString());
console.log(Object.keys(JSON.parse(Buffer.from(payload, "base64url"))));
console.log((await readAccess(token)).sub);
```

```text [আউটপুট]
{"alg":"HS256"}
[ 'role', 'sub', 'iss', 'aud', 'iat', 'exp' ]
7
```

Secret ছাড়াই payload পড়া গেল! **JWT লুকায় না, শুধু বদল ধরায়।** ফোন নম্বর বা password ভেতরে নয়।

আসল secret: `openssl rand -base64 32`, আর থাকবে [env](./process-env)-এ।

### ২. নকল ধরা

```js [attack.js]
import { SignJWT } from "jose";
import { makeAccess, readAccess } from "./tokens.js";
const attempt = async (name, token) => {
  try {
    console.log(name, "->", (await readAccess(token)).role);
  } catch (error) {
    console.log(name, "->", error.code);
  }
};
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const good = await makeAccess({ id: 7, role: "customer" });
const [h, p, s] = good.split(".");

await attempt("real", good);
await attempt("changed role", [h, encode({ ...JSON.parse(Buffer.from(p, "base64url")), role: "owner" }), s].join("."));
await attempt("alg none", [encode({ alg: "none" }), encode({ sub: "7", role: "owner" }), ""].join("."));
await attempt("expired", await makeAccess({ id: 7, role: "customer" }, "0s"));
await attempt("other app", await new SignJWT({ role: "owner" }).setProtectedHeader({ alg: "HS256" }).setAudience("other").setIssuer("rina-tea").sign(new TextEncoder().encode("only-for-learning-use-32-random-bytes")));
```

```text [আউটপুট]
real -> customer
changed role -> ERR_JWS_SIGNATURE_VERIFICATION_FAILED
alg none -> ERR_JOSE_ALG_NOT_ALLOWED
expired -> ERR_JWT_EXPIRED
other app -> ERR_JWT_CLAIM_VALIDATION_FAILED
```

`algorithms` লিখে দেওয়া জরুরি: token নিজে বলবে "আমাকে যাচাই লাগবে না", আর আপনি মেনে নেবেন, তা হয় না।

### ৩. দুই token: ছোট আর বড়

Access token ১০ মিনিটের, তাই চুরি হলে ক্ষতি ছোট। কিন্তু ১০ মিনিট পরপর login? না, একটি **refresh token** থাকে: এলোমেলো, database-এ লেখা, একবারই চলে।

```js [refresh.js]
import { createHash, randomBytes } from "node:crypto";
const hash = (text) => createHash("sha256").update(text).digest("hex");
const table = new Map();

export function newRefresh(userId, family = randomBytes(8).toString("hex")) {
  const token = randomBytes(32).toString("base64url");
  table.set(hash(token), { userId, family, used: false });
  return token;
}

export function rotate(token) {
  const row = table.get(hash(token));
  if (!row) return "unknown token";
  if (row.used) {
    for (const [key, other] of table) if (other.family === row.family) table.delete(key);
    return "stolen? everyone in this family is out";
  }
  row.used = true;
  return { userId: row.userId, refresh: newRefresh(row.userId, row.family) };
}

const first = newRefresh(7);
const second = rotate(first).refresh;
console.log(typeof second);
console.log(rotate(first));
console.log(rotate(second));
```

```text [আউটপুট]
string
stolen? everyone in this family is out
unknown token
```

পুরোনো token আবার এলে বুঝি দুজনের কাছে একই token: একজন চোর। কে চোর জানি না, তাই পুরো পরিবার বাতিল। আসল app-এ `Map`-এর জায়গায় [table](./database), আর দুই লেখা এক [transaction](./transactions)-এ।

## Session না JWT?

| পরিস্থিতি | বাছুন |
| --- | --- |
| নিজের website, নিজের server | **Session cookie**। সরল, সাথে সাথে বাতিল করা যায় |
| অনেক আলাদা service, একজনই login দেয় | JWT, ছোট মেয়াদ |
| Mobile app | ছোট access token + refresh token, ফোনের নিরাপদ জায়গায় |
| অন্যের server আপনার API ডাকে | API key বা OAuth client credentials |

অনেক service হলে `HS256`-এর বদলে `ES256` বা `EdDSA`: বানায় একজন (private key), যাচাই করে সবাই (public key, `/.well-known/jwks.json`-এ)।

"JWT stateless, তাই ভালো", এই কথায় সাবধান: logout, নিষিদ্ধ user আর password বদল সামলাতে শেষ পর্যন্ত একটি খাতা লাগেই।

## বলুন তো, Logout-এর পরে?

```js
import { makeAccess, readAccess } from "./tokens.js";
let cookie = await makeAccess({ id: 7, role: "owner" });
const thief = cookie;
cookie = undefined;
console.log("user:", cookie);
console.log("thief:", (await readAccess(thief)).role);
```

::: details উত্তর দেখুন
```text [আউটপুট]
user: undefined
thief: owner
```

Browser থেকে মুছলেই token মরে না। যার কাছে copy আছে, মেয়াদ পর্যন্ত চলবে। তাই মেয়াদ ছোট, আর জরুরি ক্ষেত্রে বাতিলের তালিকা (Redis-এ, token-এর মেয়াদ পর্যন্ত)।
:::

## সাধারণ ভুল

**১. মেয়াদ ৩০ দিন, refresh নেই।** চুরি মানে ৩০ দিন। ৫ থেকে ১৫ মিনিট।

**২. `jwt.decode()` দিয়ে "যাচাই"।** `decode` সিল দেখে না। `verify`।

**৩. Secret `"secret"`।** অফলাইনে মিনিটেই ভাঙে। ৩২ এলোমেলো byte।

**৪. Role token-এ রেখে ভরসা।** Role কেড়ে নিলেও মেয়াদ পর্যন্ত থাকে। বিপজ্জনক কাজে database দেখুন।

## পাঁচ লাইনে সারাংশ

1. JWT সিল মারা, লুকানো নয়।
2. Verify-এ algorithm, issuer, audience বলে দিন।
3. Access ছোট, refresh একবারের।
4. পুরোনো refresh আবার এলে সবাই বাতিল।
5. নিজের website হলে session-ই যথেষ্ট।

## নিজেকে যাচাই করুন

**১. `jsonwebtoken` না `jose`?**

::: details উত্তর
দুটিই চলে। `jose` নতুন algorithm, JWKS আর browser/edge-ও ধরে।
:::

**২. Token কোথায় রাখবে browser?**

::: details উত্তর
`HttpOnly` cookie-তে। `localStorage` নয়।
:::

**৩. `sub` কী?**

::: details উত্তর
Subject: কার token, সাধারণত user id, লেখা হিসেবে।
:::

## হাতে-কলমে

Express middleware `needToken` লিখুন: `Authorization: Bearer ...` পড়ে `req.user` বসায়, নইলে ৪০১।

::: details সমাধান
```js [need-token.js]
import { makeAccess, readAccess } from "./tokens.js";

export async function needToken(req, res, next) {
  const [kind, token] = (req.headers.authorization ?? "").split(" ");
  const payload = kind === "Bearer" && token ? await readAccess(token).catch(() => null) : null;
  if (!payload) return res.status(401).json({ error: "log in first" });
  req.user = { id: Number(payload.sub), role: payload.role };
  next();
}

const res = { status: (code) => ({ json: (body) => console.log(code, body) }) };
const req = { headers: { authorization: `Bearer ${await makeAccess({ id: 7, role: "owner" })}` } };
await needToken(req, res, () => console.log(req.user));
await needToken({ headers: {} }, res, () => console.log("never"));
```

```text [আউটপুট]
{ id: 7, role: 'owner' }
401 { error: 'log in first' }
```
:::

## রিভিশন

- JWT-এর তিন অংশ, আর কোনটি কে পড়তে পারে?
- Refresh rotation-এ চুরি ধরা পড়ে কীভাবে?
- নিজের website-এ session কেন এগিয়ে?
