# ৩৭. OAuth ও "Google দিয়ে Login"

> **এই অধ্যায় শেষে পারবেন:** Authorization Code + PKCE-এর প্রতিটি ধাপ বুঝতে, আর নিজের computer-এ নকল Google দিয়ে পুরো login চালাতে।
>
> **আগে জানা দরকার:** [JWT](./jwt), [Session](./auth)

## গল্প দিয়ে শুরু

নতুন ব্যাংক রিনার পরিচয় চায়। রিনা নিজের আলমারির চাবি দেন না! তিনি যান **নির্বাচন অফিসে**, তারা রিনাকে চেনে, একটি সিল করা কাগজ দেয়: "ইনি রিনা।" ব্যাংক কাগজের সিল দেখে মেনে নেয়। রিনার আসল password ব্যাংক কখনো জানল না। Google এখানে নির্বাচন অফিস, আপনার app ব্যাংক।

## সহজ করে ভাবুন: চার চরিত্র, এক নাচ

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as আপনার app
  participant G as Google
  B->>A: GET /login
  A-->>B: যান Google-এ (state, code_challenge)
  B->>G: Login ও অনুমতি
  G-->>B: ফিরুন app-এ, সাথে code
  B->>A: GET /callback?code&state
  A->>G: code + code_verifier + client_secret
  G-->>A: id_token
  A-->>B: নিজের session cookie
```

**OAuth 2** মানে "এই app আমার calendar পড়ুক"। তার ওপরে **OpenID Connect (OIDC)** যোগ করে "আমি কে", মানে `id_token`। Login-এর জন্য OIDC।

## কোডে দেখি

### ১. তিনটি এলোমেলো মান, তিনটি পাহারা

| মান | কী ঠেকায় |
| --- | --- |
| `state` | অন্যের শুরু করা login আপনার browser-এ শেষ হওয়া (CSRF) |
| PKCE (`code_verifier`) | মাঝপথে চুরি হওয়া `code` কাজে লাগানো |
| `nonce` | পুরোনো `id_token` আবার চালানো |

### ২. নকল Google

আসল Google-এ যেতে account আর HTTPS লাগে। তাই শেখার জন্য নিজেরটি:

```bash
npm install express jose
```

```js [fake-google.js]
import { createHash, randomUUID } from "node:crypto";
import express from "express";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const { publicKey, privateKey } = await generateKeyPair("ES256");
const codes = new Map();
const app = express();
app.use(express.urlencoded());

app.get("/authorize", (req, res) => {
  const { redirect_uri, state, nonce, code_challenge } = req.query;
  if (redirect_uri !== "http://localhost:3000/callback") return res.status(400).send("unknown redirect_uri");
  const code = randomUUID();
  codes.set(code, { nonce, code_challenge });
  res.redirect(`${redirect_uri}?${new URLSearchParams({ code, state })}`);
});

app.post("/token", async (req, res) => {
  const { code, code_verifier, client_secret } = req.body;
  const saved = codes.get(code);
  codes.delete(code);
  const challenge = createHash("sha256").update(code_verifier ?? "").digest("base64url");
  if (!saved || client_secret !== "tea-secret" || challenge !== saved.code_challenge) {
    return res.status(400).json({ error: "invalid_grant" });
  }
  const id_token = await new SignJWT({ email: "rina@example.com", email_verified: true, nonce: saved.nonce })
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setSubject("google-user-1001")
    .setIssuer("http://localhost:4000")
    .setAudience("rina-tea")
    .setExpirationTime("5m")
    .sign(privateKey);
  res.json({ id_token, token_type: "Bearer" });
});

app.get("/jwks", async (req, res) => res.json({ keys: [{ ...(await exportJWK(publicKey)), kid: "k1", alg: "ES256" }] }));
app.listen(4000);
```

### ৩. আপনার app

```js [app.js]
import { createHash, randomBytes } from "node:crypto";
import express from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";

const google = "http://localhost:4000";
const client = { id: "rina-tea", secret: process.env.GOOGLE_SECRET ?? "tea-secret", back: "http://localhost:3000/callback" };
const keys = createRemoteJWKSet(new URL(`${google}/jwks`));
const random = () => randomBytes(32).toString("base64url");
const waiting = new Map();
const users = new Map();

const app = express();

app.get("/login", (req, res) => {
  const state = random();
  const flow = { verifier: random(), nonce: random(), browser: random() };
  waiting.set(state, flow);
  setTimeout(() => waiting.delete(state), 10 * 60_000).unref();
  res.cookie("login", flow.browser, { httpOnly: true, sameSite: "lax", secure: true });
  res.redirect(
    `${google}/authorize?${new URLSearchParams({
      response_type: "code",
      client_id: client.id,
      redirect_uri: client.back,
      scope: "openid email",
      state,
      nonce: flow.nonce,
      code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"),
      code_challenge_method: "S256",
    })}`,
  );
});

app.get("/callback", async (req, res) => {
  const flow = waiting.get(req.query.state);
  waiting.delete(req.query.state);
  if (!flow || !req.headers.cookie?.includes(`login=${flow.browser}`)) return res.status(400).json({ error: "start the login again" });

  const answer = await fetch(`${google}/token`, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: req.query.code,
      redirect_uri: client.back,
      client_id: client.id,
      client_secret: client.secret,
      code_verifier: flow.verifier,
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!answer.ok) return res.status(502).json({ error: "login failed" });

  const { id_token } = await answer.json();
  const { payload } = await jwtVerify(id_token, keys, { issuer: google, audience: client.id, algorithms: ["ES256"] });
  if (payload.nonce !== flow.nonce) return res.status(400).json({ error: "start the login again" });

  const key = `google:${payload.sub}`;
  if (!users.has(key)) users.set(key, { id: users.size + 1, email: payload.email });
  res.json({ welcome: users.get(key) }); // আসল app-এ এখানে startSession(res, user.id)
});

app.listen(3000);
```

```bash [Terminal ১]
node fake-google.js
```

```bash [Terminal ২]
node app.js
```

```bash
curl -L -c jar -b jar localhost:3000/login; echo
curl -L -c jar -b jar localhost:3000/login; echo
curl 'localhost:3000/callback?code=stolen&state=guess'; echo
curl 'localhost:4000/authorize?redirect_uri=http://evil.example/'; echo
```

```text [আউটপুট]
{"welcome":{"id":1,"email":"rina@example.com"}}
{"welcome":{"id":1,"email":"rina@example.com"}}
{"error":"start the login again"}
unknown redirect_uri
```

দ্বিতীয়বার একই user ফিরলেন, নতুন হলো না: চাবি `sub`, email নয়। Email বদলাতে পারে, `sub` কখনো না।

## আসল Google-এ যেতে

1. Google Cloud Console-এ OAuth client বানান, `redirect_uri` **হুবহু** লিখুন
2. ঠিকানাগুলো নিজে লিখবেন না: `https://accounts.google.com/.well-known/openid-configuration` সব বলে দেয়
3. `openid-client` package ওপরের পুরো নাচটি করে, যাচাইসহ। হাতে লেখাটি বোঝার জন্য, production-এ library
4. Session বানান নিজের। Google-এর token browser-এ দেবেন না

**দুই account জোড়া লাগানো:** একই email-এ আগে password দিয়ে account থাকলে, `email_verified` সত্য না হলে কখনো জুড়বেন না। আর সবচেয়ে নিরাপদ হলো আগে password দিয়ে login করিয়ে, তারপর জোড়া।

## বলুন তো, কোনটি `client_secret` রাখতে পারে?

Server, mobile app, browser-এর React app: কোনটির ভেতর secret নিরাপদ?

::: details উত্তর দেখুন
শুধু server। বাকি দুটি ব্যবহারকারীর হাতে থাকে, খুলে পড়া যায়। তারা **public client**: secret ছাড়া, PKCE-ই ভরসা। Browser app হলে ভালো পথ: নিজের একটি ছোট server (BFF) যা token রাখে আর browser-কে দেয় শুধু cookie।
:::

## সাধারণ ভুল

**১. `state` না মেলানো।** Login CSRF।

**২. `redirect_uri` যেকোনো ঠিকানা মানা (নিজে provider হলে)।** `code` চোরের কাছে যায়। হুবহু মিল।

**৩. `id_token` না যাচাই করে `decode`।** সিল, issuer, audience, nonce, চারটিই।

**৪. Access token দিয়ে "কে" ঠিক করা।** সেটি অনুমতির কাগজ, পরিচয়ের নয়।

## পাঁচ লাইনে সারাংশ

1. OAuth অনুমতি, OIDC পরিচয়।
2. Code + PKCE, সবসময়।
3. state, nonce, verifier: তিনটি এলোমেলো।
4. User-এর চাবি provider + sub।
5. শেষে নিজের session।

## নিজেকে যাচাই করুন

**১. Implicit flow কই?**

::: details উত্তর
বাতিল। Token URL-এ যেত। এখন সবার জন্য code + PKCE।
:::

**২. Server থেকে server?**

::: details উত্তর
Client credentials: `client_id` আর secret দিয়ে সোজা `/token`, মানুষ নেই।
:::

**৩. শুধু Google login রাখলে সমস্যা?**

::: details উত্তর
Google account হারালে user-ও হারায়। আরেকটি উপায় রাখুন (passkey বা email)।
:::

## হাতে-কলমে

`fake-google.js` চালু রেখে দেখান: ঠিক `code` কিন্তু ভুল `code_verifier` দিলে token আসে না।

::: details সমাধান
```bash
challenge=$(printf right | openssl dgst -sha256 -binary | base64 | tr '+/' '-_' | tr -d '=')
back=http://localhost:3000/callback
get() { curl -o /dev/null -w '%{redirect_url}' "localhost:4000/authorize?redirect_uri=$back&state=x&nonce=n&code_challenge=$challenge" | sed 's/.*code=\([^&]*\).*/\1/'; }
for verifier in wrong right; do
  curl localhost:4000/token -d "client_secret=tea-secret&code_verifier=$verifier&code=$(get)" | jq -c 'keys'
done
```

```text [আউটপুট]
["error"]
["id_token","token_type"]
```
:::

## রিভিশন

- ছবিটি না দেখে আটটি ধাপ বলুন
- `state`, `nonce`, PKCE কে কী ঠেকায়?
- User-এর চাবি email নয় কেন?
