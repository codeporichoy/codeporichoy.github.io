# ৩৯. Security: Package, গোপন তথ্য ও Webhook

> **এই অধ্যায় শেষে পারবেন:** অন্যের package-এর ঝুঁকি কমাতে, secret সামলাতে, webhook যাচাই করতে, SSRF ঠেকাতে, আর process-কে খাঁচায় রাখতে।
>
> **আগে জানা দরকার:** [Web Security](./security), [npm](./npm)

## গল্প দিয়ে শুরু

রিনার দোকানের তালা, পাহারা সব ঠিক। তবু চুরি হলো! চোর এসেছিল **চিনির বস্তার ভেতরে**: সরবরাহকারীর গুদামে কেউ বস্তা বদলে দিয়েছিল। আপনার app-এ নিজের লেখা ২ হাজার লাইন, আর `node_modules`-এ অন্যের ২ লাখ। দরজা পাহারা দিলেই হয় না, বস্তাও দেখতে হয়।

## সহজ করে ভাবুন: বিশ্বাসের মানচিত্র

| কাকে বিশ্বাস করছেন | পাহারা |
| --- | --- |
| Package-এর লেখক | কম package, lock file, install script বন্ধ |
| যে webhook পাঠাচ্ছে | HMAC সিল |
| যে URL ব্যবহারকারী দিল | কোথায় যায় দেখা (SSRF) |
| নিজের process | কম অনুমতি (`--permission`) |
| যার হাতে secret | কম মেয়াদ, বদলানোর উপায় |

## কোডে দেখি

### ১. Package-এর বস্তা

```bash [চালাবেন না]
npm ci                          # lock file-এ যা আছে হুবহু তাই
npm audit --omit=dev            # চেনা দুর্বলতা, production-এর গুলো
npm install-scripts ls          # কোন package install-এর সময় code চালাতে চায়
npm ls lodash                   # এই package-টি কে টেনে আনল?
npm config set min-release-age 7   # ৭ দিনের কম বয়সী version নয়
```

চুরি হওয়া account থেকে ছাড়া বিষাক্ত version সাধারণত কয়েক ঘণ্টা থেকে কয়েক দিনে ধরা পড়ে। এক সপ্তাহ অপেক্ষা করলে বেশির ভাগ বিপদ আপনার কাছে আসার আগেই শেষ।

- নাম দুবার পড়ুন: `expres`, `loadsh` ইচ্ছে করে বানানো ফাঁদ (**typosquatting**)। AI-এর বলা package-ও আগে npm-এ দেখুন, কখনো নামটিই বানানো
- ২০ লাইনের কাজে package নয়
- Renovate বা Dependabot ছোট ছোট update PR দেয়; বছরে একবার বড় ঝাঁপের চেয়ে নিরাপদ

### ২. Process-এর খাঁচা

```js [report.js]
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

console.log(readFileSync("sales.txt", "utf8").trim());
for (const [name, work] of [
  ["read /etc/passwd", () => readFileSync("/etc/passwd")],
  ["run a program", () => spawnSync("ls")],
]) {
  try {
    work();
    console.log(name, "-> done!");
  } catch (error) {
    console.log(name, "->", error.code);
  }
}
```

```bash
echo "tea 15" > sales.txt
node report.js
node --permission --allow-fs-read="$PWD" report.js
```

```text [আউটপুট]
tea 15
read /etc/passwd -> done!
run a program -> done!
tea 15
read /etc/passwd -> ERR_ACCESS_DENIED
run a program -> ERR_ACCESS_DENIED
```

বিষাক্ত package ঢুকলেও `~/.ssh` পড়তে বা program চালাতে পারল না। Network-ও বন্ধ থাকে, `--allow-net` না দিলে। এটি নিখুঁত দেয়াল নয়, একটি বাড়তি স্তর; আসল দেয়াল [container](./docker) আর কম অনুমতির user।

### ৩. Webhook: চিঠির সিল

Payment সেবা আপনার `/webhook`-এ জানায় "টাকা এসেছে"। ওই ঠিকানা তো যে কেউ ডাকতে পারে!

```bash
npm install express
```

```js [webhook.js]
import { createHmac, timingSafeEqual } from "node:crypto";
import express from "express";

const SECRET = process.env.WEBHOOK_SECRET ?? "learning-secret";
export const seal = (time, body) => createHmac("sha256", SECRET).update(`${time}.${body}`).digest("hex");

function genuine(req) {
  const time = req.headers["x-time"] ?? "";
  const given = Buffer.from(req.headers["x-seal"] ?? "", "hex");
  const right = Buffer.from(seal(time, req.body), "hex");
  const fresh = Math.abs(Date.now() / 1000 - Number(time)) < 300;
  return fresh && given.length === right.length && timingSafeEqual(given, right);
}

const seen = new Set();
const app = express();
app.post("/webhook", express.raw({ type: "application/json" }), (req, res) => {
  if (!genuine(req)) return res.status(401).json({ error: "bad seal" });
  const event = JSON.parse(req.body);
  if (seen.has(event.id)) return res.json({ already: event.id });
  seen.add(event.id);
  res.json({ accepted: event.id });
});
app.listen(3000);
```

```bash [Terminal ১]
node webhook.js
```

```bash
body='{"id":"evt_1","taka":500}'
now=$(date +%s)
sign() { printf '%s.%s' "$1" "$2" | openssl dgst -sha256 -hmac learning-secret -r | cut -d' ' -f1; }
hook() { curl -w ' [%{http_code}]\n' -H 'content-type: application/json' -H "x-time: $1" -H "x-seal: $2" -d "$3" localhost:3000/webhook; }
hook $now "$(sign $now "$body")" "$body"
hook $now "$(sign $now "$body")" "$body"
hook $now "$(sign $now "$body")" '{"id":"evt_2","taka":99999}'
hook 1000 "$(sign 1000 "$body")" "$body"
```

```text [আউটপুট]
{"accepted":"evt_1"} [200]
{"already":"evt_1"} [200]
{"error":"bad seal"} [401]
{"error":"bad seal"} [401]
```

চারটি খুঁটিনাটি, চারটিই লাগে: **কাঁচা body** (`express.raw`; JSON খুলে আবার বানালে সিল মেলে না), **`timingSafeEqual`** (`===` কতটা মিলল তা সময়ে ফাঁস করে), **সময়** (পুরোনো চিঠি আবার নয়), আর **একবারই** ([idempotency](./rest-api))।

### ৪. SSRF: আপনার server দিয়ে ভেতরে ঢোকা

"ছবির URL দিন, আমরা নামিয়ে নেব।" ব্যবহারকারী দিলেন `http://169.254.169.254/`, cloud-এর ভেতরের ঠিকানা, যেখানে চাবি থাকে।

```js [ssrf.js]
import { lookup } from "node:dns/promises";
import { BlockList, isIPv6 } from "node:net";

const inside = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16]]) {
  inside.addSubnet(net, bits);
}
for (const [net, bits] of [["::1", 128], ["::", 128], ["fc00::", 7], ["fe80::", 10]]) inside.addSubnet(net, bits, "ipv6");

export async function mayFetch(text) {
  const url = URL.parse(text);
  if (url?.protocol !== "https:") return false;
  const found = await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true }).catch(() => []);
  return found.length > 0 && found.every(({ address }) => !inside.check(address, isIPv6(address) ? "ipv6" : "ipv4"));
}

for (const url of ["https://1.1.1.1/a.png", "https://127.0.0.1/", "https://169.254.169.254/", "https://[::1]/", "https://localhost/", "file:///etc/passwd"]) {
  console.log(url.padEnd(26), await mayFetch(url));
}
```

```text [আউটপুট]
https://1.1.1.1/a.png      true
https://127.0.0.1/         false
https://169.254.169.254/   false
https://[::1]/             false
https://localhost/         false
file:///etc/passwd         false
```

এটিও পুরো নয়: redirect আর "যাচাইয়ের পরে DNS বদল" বাকি থাকে। `redirect: "error"` দিন, আর সবচেয়ে ভালো **অনুমতির তালিকা** (শুধু চেনা domain), বা network-এই ভেতরের রাস্তা বন্ধ।

## গোপন তথ্য

| করুন | করবেন না |
| --- | --- |
| Env বা secret manager থেকে | Code-এ, git-এ, Docker image-এ |
| আলাদা dev ও production | এক চাবি সবখানে |
| ফাঁস হলে **বদলান** | শুধু commit মুছে ভাবা শেষ |
| Log-এ `[hidden]` ([pino redact](./logging-monitoring)) | `console.log(process.env)` |
| gitleaks বা GitHub-এর secret scanning | চোখের ভরসা |

Database-এ গোপন কিছু **ফেরত পড়তে** হলে (যেমন অন্যের API key) hash চলে না, encrypt:

```js [seal.js]
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
const key = randomBytes(32);

export function lock(text) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}
export function open(sealed) {
  const all = Buffer.from(sealed, "base64url");
  const plain = createDecipheriv("aes-256-gcm", key, all.subarray(0, 12), { authTagLength: 16 });
  plain.setAuthTag(all.subarray(12, 28));
  return Buffer.concat([plain.update(all.subarray(28)), plain.final()]).toString("utf8");
}

const box = lock("api-key-of-rina");
console.log(open(box), lock("x") === lock("x"));
const broken = Buffer.from(box, "base64url");
broken[30] ^= 1;
try {
  open(broken.toString("base64url"));
} catch (error) {
  console.log(error.message);
}
```

```text [আউটপুট]
api-key-of-rina false
Unsupported state or unable to authenticate data
```

GCM শুধু লুকায় না, এক bit বদলালেও ধরে।

## বলুন তো, Secret কি গেল?

কেউ `.env` commit করে push করেছেন। দশ মিনিট পরে `git rm .env` করে আবার push। এখন নিরাপদ?

::: details উত্তর দেখুন
না। ফাইলটি আগের commit-এ আছেই, আর bot public repo-র push মিনিটের মধ্যে পড়ে। একটিই ওষুধ: **চাবি বদলান**। তারপর `.gitignore`।
:::

## সাধারণ ভুল

**১. `npm audit fix --force` না দেখে।** Major version লাফ দেয়। কী বদলাল পড়ুন।

**২. `npm audit`-এ শূন্য মানে নিরাপদ।** শুধু চেনা দুর্বলতা দেখে, নতুন বিষ নয়।

**৩. নিজের encryption algorithm।** কখনো না। `aes-256-gcm`, ব্যস।

**৪. `iv` একই রাখা।** GCM পুরো ভেঙে পড়ে। প্রতিবার নতুন।

## পাঁচ লাইনে সারাংশ

1. কম package, lock file, এক সপ্তাহ অপেক্ষা।
2. Webhook-এ সিল, সময়, আর একবারই।
3. ব্যবহারকারীর URL-এ সরাসরি fetch নয়।
4. ফাঁস হলে মোছা নয়, বদলানো।
5. Process-কে দরকারের বেশি অনুমতি নয়।

## নিজেকে যাচাই করুন

**১. Lock file git-এ রাখব?**

::: details উত্তর
অবশ্যই। না থাকলে প্রতি install আলাদা।
:::

**২. Hash আর encryption?**

::: details উত্তর
Hash ফেরে না (password), encryption চাবি থাকলে ফেরে (API key)।
:::

**৩. ২FA কীভাবে?**

::: details উত্তর
Passkey সেরা, নয়তো নিচের কাজটির মতো TOTP। SMS দুর্বল, তবু কিছু না থাকার চেয়ে ভালো।
:::

## হাতে-কলমে

Google Authenticator-এর ৬ অঙ্ক কীভাবে হয়? `totp(secret, time)` লিখুন: ৩০ সেকেন্ডের ঘরের নম্বরের HMAC-SHA1, তার শেষ অর্ধ-byte বলে কোথা থেকে ৪ byte নিতে হবে। RFC 6238 বলে `"12345678901234567890"` secret-এ ৫৯তম সেকেন্ডে উত্তর `287082`।

::: details সমাধান
```js [totp.js]
import { createHmac } from "node:crypto";

export function totp(secret, seconds = Date.now() / 1000) {
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(seconds / 30)));
  const mac = createHmac("sha1", secret).update(step).digest();
  const at = mac[19] & 15;
  const number = mac.readUInt32BE(at) & 0x7fffffff;
  return String(number % 1_000_000).padStart(6, "0");
}
console.log(totp("12345678901234567890", 59));
```

```text [আউটপুট]
287082
```

আসল app-এ আগের ও পরের ঘরও মানুন (ঘড়ি একটু এদিক-ওদিক), একই code দুবার নয়, আর হারালে ঢোকার জন্য backup code।
:::

## রিভিশন

- Webhook-এর চার পাহারা বলুন
- SSRF কী, `169.254.169.254` কেন ভয়ের?
- Secret ফাঁস হলে প্রথম কাজ?
