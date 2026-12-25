# ৫৮. কোথায় চালাবেন: VPS, Platform, Serverless

> **এই অধ্যায় শেষে পারবেন:** নিজের project-এর জন্য জায়গা বাছতে, একটি VPS-এ ঠিকভাবে বসাতে, আর serverless-এর ফাঁদ চিনতে।
>
> **আগে জানা দরকার:** [Docker](./docker), [CI/CD](./cicd)

## গল্প দিয়ে শুরু

রিনা নতুন শাখা খুলবেন। **জমি কিনে বাড়ি** (নিজের server): সব নিজের, ছাদ ফুটো হলে নিজেই সারান। **ভাড়া দোকান** (platform): চাবি নিয়ে বসলেই হয়, ভাড়া একটু বেশি। **মেলার স্টল** (serverless): ক্রেতা থাকলে খোলে, না থাকলে ভাড়াই নেই, কিন্তু প্রতিবার সাজাতে একটু সময়। কোনটি ভালো? কত ক্রেতা, কত সময়, কত ধৈর্য।

## সহজ করে ভাবুন: চারটি পথ

| | আপনি সামলান | খরচের ধরন | মানায় |
| --- | --- | --- | --- |
| VPS (Hetzner, DigitalOcean) | OS, backup, সব | নির্দিষ্ট, কম | শেখা, ছোট-মাঝারি, খরচ বাঁচানো |
| Platform (Render, Railway, Fly.io) | শুধু code | মাঝারি | প্রথম product |
| Container সেবা (Cloud Run, ECS Fargate) | Image | ব্যবহার অনুযায়ী | বেড়ে ওঠা দল |
| Serverless function (Lambda, Workers) | Function | প্রতি ডাকে | হঠাৎ চাপ, মাঝে মাঝে কাজ |

দাম ও free tier ঘন ঘন বদলায়, বাছার দিন তাদের পাতাটি পড়ুন।

## কোডে দেখি

### ১. যেখানেই যান, app-টি তৈরি তো?

```bash
npm install express
```

```js [app.js]
import express from "express";

const { PORT = "3000", DATABASE_URL } = process.env;
if (!DATABASE_URL) {
  console.error("DATABASE_URL is missing");
  process.exit(1);
}
const app = express();
app.set("trust proxy", 1);
app.get("/health", (req, res) => res.send("ok"));
app.get("/", (req, res) => res.json({ secure: req.secure, ip: req.ip }));
app.listen(Number(PORT), () => console.log(`listening on ${PORT}`));
```

```bash
node app.js
```

```text [আউটপুট]
DATABASE_URL is missing
```

```bash [Terminal ১]
DATABASE_URL=postgres://x PORT=8080 node app.js
```

```bash
curl -H 'X-Forwarded-Proto: https' -H 'X-Forwarded-For: 203.0.113.7' localhost:8080; echo
```

```text [আউটপুট]
{"secure":true,"ip":"203.0.113.7"}
```

- [ ] `PORT` env থেকে, platform-ই ঠিক করে
- [ ] দরকারি setting না থাকলে **শুরুতেই** থামে
- [ ] কিছু লেখা হয় না নিজের disk-এ: নতুন copy এলে সব মুছে যায়। ফাইল [object storage](./file-handling)-এ
- [ ] `SIGTERM`-এ [গুছিয়ে থামে](./reliability)
- [ ] Log stdout-এ
- [ ] HTTPS শেষ হয় সামনের proxy-তে, তাই `trust proxy`

এই তালিকার নাম **twelve-factor app**-এর সারকথা।

### ২. VPS-এ, হাতে

```bash [চালাবেন না]
ssh root@SERVER_IP
adduser deploy && usermod -aG sudo,docker deploy     # root দিয়ে নয়
ufw allow OpenSSH && ufw allow 80,443/tcp && ufw enable
# /etc/ssh/sshd_config: PasswordAuthentication no
```

`compose.yaml`-এ সামনে **Caddy**, যে নিজে থেকে HTTPS certificate আনে ও নতুন করে:

```yaml [compose.yaml]
services:
  app:
    image: ghcr.io/you/rina-tea:${VERSION:?which version}
    env_file: .env
    restart: unless-stopped
  caddy:
    image: caddy:2-alpine
    ports: ["80:80", "443:443"]
    volumes: ["./Caddyfile:/etc/caddy/Caddyfile:ro", "caddy:/data"]
    restart: unless-stopped
volumes:
  caddy:
```

```text [Caddyfile]
shop.example {
  encode zstd gzip
  reverse_proxy app:3000
}
```

```bash [চালাবেন না]
VERSION=3f2c1ab docker compose pull && VERSION=3f2c1ab docker compose up -d
```

`app`-এর `ports` নেই: বাইরে থেকে শুধু Caddy দিয়ে। মনে রাখুন, Docker-এর `ports:` `ufw`-কে **পাশ কাটিয়ে** যায়; database-এ কখনো `ports: ["5432:5432"]` দেবেন না।

Docker ছাড়া হলে systemd-ই যথেষ্ট:

```ini [shop.service]
[Service]
User=deploy
WorkingDirectory=/srv/shop
ExecStart=/usr/bin/node server.js
EnvironmentFile=/srv/shop/.env
Restart=always
[Install]
WantedBy=multi-user.target
```

## Serverless-এর তিন ফাঁদ

```js [handler.js]
let started = false;

export async function handler(event) {
  const cold = !started;
  started = true;
  const { name = "guest" } = event.queryStringParameters ?? {};
  return { statusCode: 200, body: JSON.stringify({ tea: `for ${name}`, cold }) };
}

if (import.meta.main) {
  console.log((await handler({ queryStringParameters: { name: "Rina" } })).body);
  console.log((await handler({})).body);
}
```

```text [আউটপুট]
{"tea":"for Rina","cold":true}
{"tea":"for guest","cold":false}
```

**১. Cold start।** প্রথম ডাকে process চালু হয়। Bundle ছোট রাখুন, ভারী জিনিস handler-এর **বাইরে** একবার বানান (ওপরের `started`-এর মতো তা টিকে থাকে)।

**২. Database connection।** ৫০০টি function একসাথে = ৫০০ connection, PostgreSQL ১০০-তেই শেষ। মাঝে pooler লাগবে (RDS Proxy, PgBouncer, Neon/Supabase-এর pooled ঠিকানা)।

**৩. উত্তরের পরে কাজ।** `return`-এর পরে process জমে যায়। "পরে email পাঠাব" হারায়; queue-তে দিন।

WebSocket, লম্বা কাজ আর সারাদিন সমান চাপ: serverless নয়।

## বলুন তো, ছবি কোথায় গেল?

Render-এ app। ব্যবহারকারীর ছবি `./uploads`-এ। নতুন deploy-এর পরে সব ছবি নেই।

::: details উত্তর দেখুন
প্রতি deploy নতুন container, নতুন disk। ছবি object storage-এ (S3, R2) [presigned URL](./file-handling) দিয়ে, database-এ শুধু তার key।
:::

## সাধারণ ভুল

**১. এক server-এ app, database, backup, সব।** Disk নষ্ট মানে তিনটিই শেষ। Backup অন্য জায়গায়, আর মাসে একবার ফিরিয়ে দেখুন।

**২. Budget alert নেই।** একটি ভুল loop, বিশাল বিল। প্রথম দিনেই alert।

**৩. শুরুতেই Kubernetes।** তিনজনের দলে সেটি চালানোই একজনের পূর্ণ কাজ।

## পাঁচ লাইনে সারাংশ

1. App stateless: disk-এ কিছু নয়।
2. Setting env থেকে, না থাকলে শুরুতেই থামা।
3. প্রথম product-এ platform, শিখতে VPS।
4. Serverless-এ connection আর cold start ভাবুন।
5. Backup অন্য জায়গায়, আর budget alert।

## নিজেকে যাচাই করুন

**১. Domain আর HTTPS?**

::: details উত্তর
Domain-এর A record server-এর IP-তে, HTTPS Caddy বা platform দেয়।
:::

**২. Bangladesh থেকে কোন region?**

::: details উত্তর
Singapore বা Mumbai সাধারণত কাছে। App আর database **একই** region-এ, এটিই বেশি জরুরি।
:::

**৩. Cloudflare Workers-এ Express?**

::: details উত্তর
Workers Node নয়, তবে অনেক Node API চেনে। Hono সেখানে স্বাভাবিক। ([Fastify ও Hono](./fastify))
:::

## হাতে-কলমে

App-এর region Singapore, database ভুলে Frankfurt-এ: প্রতি query-তে ১৬০ ms যাওয়া-আসা। একটি পাতা পরপর ৫টি query করে। কত সময়? দুই উপায়ে কমান।

::: details সমাধান
```js
const trip = 160;
console.log("one by one:", 5 * trip, "ms");
console.log("one JOIN or Promise.all:", trip, "ms");
console.log("same region:", 5 * 1, "ms");
```

```text [আউটপুট]
one by one: 800 ms
one JOIN or Promise.all: 160 ms
same region: 5 ms
```

Query-র গতি নয়, **দূরত্ব**। একই region-এ আনাই আসল সারাই।
:::

## রিভিশন

- জমি, ভাড়া দোকান, স্টল: কোনটি কখন?
- Stateless মানে কী, কেন লাগে?
- Serverless-এর তিন ফাঁদ
