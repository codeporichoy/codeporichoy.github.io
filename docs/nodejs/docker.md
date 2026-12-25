# ৫৬. Node App-এর Docker Image

> **এই অধ্যায় শেষে পারবেন:** ছোট, নিরাপদ আর ঠিকভাবে থামে এমন Node image বানাতে, আর Compose দিয়ে app + PostgreSQL + Redis একসাথে চালাতে।
>
> **আগে জানা দরকার:** [Docker বই](../docker/)-এর প্রথম দুই Part, [Reliability](./reliability)

## গল্প দিয়ে শুরু

"আমার computer-এ তো চলে!" রিনা এবার চা নয়, **পুরো রান্নাঘর বাক্সে ভরে** পাঠান: চুলা, পাতিল, চা-পাতা, নিয়ম লেখা কাগজ। যেখানেই খুলুক, একই চা। তবে বাক্সে পুরোনো খবরের কাগজ আর আলমারির চাবি ভরে দিলে বাক্স ভারী হয়, আর চাবিও চুরি হয়।

## সহজ করে ভাবুন: ভালো বাক্সের পাঁচ চিহ্ন

1. নির্দিষ্ট version: `node:26-alpine`, `latest` নয়
2. দুই ধাপ: বানানোর হাতিয়ার শেষ বাক্সে থাকে না
3. Package আগে, code পরে, যাতে cache কাজে লাগে
4. `USER node`, root নয়
5. `CMD ["node", ...]`, যাতে `SIGTERM` পৌঁছায়

## কোডে দেখি

### ১. Dockerfile

```js [server.js]
import { createServer } from "node:http";

const server = createServer((req, res) => {
  if (req.url === "/health") return res.end("ok");
  res.end(`tea from ${process.version}, user ${process.getuid()}\n`);
}).listen(3000, () => console.log("open"));
process.on("SIGTERM", () => server.close(() => console.log("bye")));
```

```bash
npm install express
printf 'node_modules\n.git\n.env*\n*.log\ncoverage\nDockerfile\ncompose.yaml\n' > .dockerignore
```

```dockerfile [Dockerfile]
FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=2s CMD ["node", "-e", "fetch('http://localhost:3000/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
```

```bash [চালাবেন না]
docker build -t rina-tea .
docker run --rm -d --name tea -p 3000:3000 rina-tea
curl localhost:3000
docker stop tea     # SIGTERM, তাই সাথে সাথে "bye"
```

`.dockerignore` ছাড়া আপনার `.env` আর নিজের computer-এর `node_modules` image-এ ঢুকে যেত। দ্বিতীয়টি অন্য OS-এর জন্য বানানো, তাই `invalid ELF header`।

**TypeScript?** Node 26 `.ts` সোজা চালায়: `CMD ["node", "server.ts"]`, আর কোনো বদল নেই। Build লাগলে (NestJS) মাঝে আরেকটি ধাপ:

```dockerfile [চালাবেন না]
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
# শেষ ধাপে: COPY --from=build /app/dist ./dist
```

### ২. Alpine না slim?

| | `alpine` | `slim` (Debian) | Distroless |
| --- | --- | --- | --- |
| আকার | সবচেয়ে ছোট | মাঝারি | ছোট |
| Shell | আছে | আছে | নেই, চোরেরও নয় |
| C-তে লেখা package | কখনো ঝামেলা (musl) | নির্ঝঞ্ঝাট | নির্ঝঞ্ঝাট |

`argon2`, `sharp`-এর মতো package দুটিতেই চলে। অদ্ভুত error পেলে `slim`-এ দেখুন।

### ৩. সব একসাথে: Compose

```yaml [compose.yaml]
services:
  app:
    build: .
    ports: ["3000:3000"]
    environment:
      DATABASE_URL: postgres://postgres:secret@db:5432/postgres
      REDIS_URL: redis://cache:6379
    depends_on:
      db: { condition: service_healthy }
      cache: { condition: service_started }
    restart: unless-stopped
    stop_grace_period: 15s

  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_PASSWORD: secret
    volumes: ["db:/var/lib/postgresql"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 2s
      retries: 20

  cache:
    image: redis:8-alpine

volumes:
  db:
```

```bash [চালাবেন না]
docker compose up --build -d
docker compose logs -f app
docker compose down          # volume থাকে; মুছতে: down -v
```

Container-এর ভেতরে `localhost` মানে **সেই container নিজেই**। Database-এর ঠিকানা তার service-এর নাম: `db`।

## Development-এ

```yaml [চালাবেন না]
  app:
    command: node --watch server.js
    volumes:
      - .:/app
      - /app/node_modules
```

দ্বিতীয় volume-টি জরুরি: নইলে আপনার folder-এর `node_modules` container-এরটিকে ঢেকে দেয়। অনেকে আরও সরল পথ নেন: **database Docker-এ, app সোজা computer-এ**।

Memory: `--memory 512m` দিলে Node সীমাটি দেখে নিজের heap ঠিক করে। তবু `OOMKilled` (exit code 137) দেখলে leak খুঁজুন, বা `--max-old-space-size-percentage`।

## বলুন তো, Build প্রতিবার ধীর কেন?

```dockerfile [চালাবেন না]
FROM node:26-alpine
WORKDIR /app
COPY . .
RUN npm ci
CMD ["node", "server.js"]
```

::: details উত্তর দেখুন
`COPY . .` আগে, তাই একটি অক্ষর বদলালেই তার নিচের সব ধাপ, মানে `npm ci`-ও, আবার চলে। আগে `package*.json`, তারপর `npm ci`, তারপর বাকিটা।
:::

## সাধারণ ভুল

**১. `.env` image-এর ভেতরে।** যে image পায় সে secret-ও পায়, `docker history` দিয়েও। চালানোর সময় দিন।

**২. `npm install` Dockerfile-এ।** প্রতি build আলাদা হতে পারে। `npm ci`।

**৩. `RUN npm prune` আলাদা ধাপে।** আগের layer-এ সব রয়েই গেছে। দুই ধাপের build।

**৪. App চালু, কিন্তু বাইরে থেকে পাওয়া যায় না।** `listen(3000, "localhost")` লিখেছেন। Host বাদ দিন।

## পাঁচ লাইনে সারাংশ

1. নির্দিষ্ট version, দুই ধাপ।
2. package.json আগে, code পরে।
3. `.dockerignore`-এ .env আর node_modules।
4. USER node, CMD সরাসরি node।
5. Container থেকে container: service-এর নাম।

## নিজেকে যাচাই করুন

**১. Production-এ database-ও কি Compose-এ?**

::: details উত্তর
ছোট হলে চলে, backup-সহ। বড় হলে managed database। ([Cloud](./cloud))
:::

**২. PM2 container-এ?**

::: details উত্তর
সাধারণত না। এক process, restart করবে Docker।
:::

**৩. আকার কত হওয়া উচিত?**

::: details উত্তর
Alpine-এ ছোট API ২০০-৩০০ MB। ১ GB হলে devDependencies বা `.git` ঢুকেছে।
:::

## হাতে-কলমে

Compose-এ একটি `migrate` service যোগ করুন, যা `app`-এর আগে একবার চলে শেষ হয়।

::: details সমাধান
```yaml [চালাবেন না]
  migrate:
    build: .
    command: node migrate.js
    environment:
      DATABASE_URL: postgres://postgres:secret@db:5432/postgres
    depends_on:
      db: { condition: service_healthy }

  app:
    depends_on:
      migrate: { condition: service_completed_successfully }
```

`service_completed_successfully`: migration ব্যর্থ হলে নতুন app চালুই হবে না। ([Migration](./transactions))
:::

## রিভিশন

- ভালো image-এর পাঁচ চিহ্ন
- `COPY` দুবার কেন?
- Container-এর `localhost` কে?
