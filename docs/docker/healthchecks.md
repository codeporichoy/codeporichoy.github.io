# ২৪. Health Check: চলছে, নাকি সত্যিই ভালো আছে

> **এই অধ্যায় শেষে পারবেন:** Service সত্যিই তৈরি কি না পরীক্ষা করাতে, আর সেই অনুযায়ী অন্যদের অপেক্ষা করাতে।
>
> **আগে জানা দরকার:** [Compose-এর অংশ](./docker-compose-services)

## গল্প দিয়ে শুরু

দোকানের আলো জ্বলছে, দরজা খোলা, দূর থেকে মনে হয় সব ঠিক। ভেতরে গিয়ে দেখেন দোকানি ঘুমাচ্ছে, ডাকলেও সাড়া নেই। Docker-ও শুধু আলো দেখে: process চলছে মানে "Up"। App আটকে আছে কি না জানতে **ডাক দিয়ে সাড়া শুনতে** হয়।

আরেক সমস্যা: `web` চালু হলো এক সেকেন্ডে, database-এর লাগে পাঁচ সেকেন্ড। `web` এসে দেখে দরজা বন্ধ, রাগ করে মরে গেল।

## সহজ করে ভাবুন: নার্সের রাউন্ড

নার্স প্রতি ৩০ মিনিটে (`interval`) আসেন, ৫ সেকেন্ড (`timeout`) সাড়ার অপেক্ষা করেন, পরপর তিনবার (`retries`) সাড়া না পেলে খাতায় লেখেন "**অসুস্থ**"। সদ্য অপারেশন হলে প্রথম কিছুক্ষণ (`start_period`) ছাড় দেন।

## টার্মিনালে দেখি

### ১. Dockerfile-এ

```bash
mkdir sick && cd sick
cat > app.py <<'END'
import os
from http.server import BaseHTTPRequestHandler, HTTPServer

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(503 if os.path.exists("/tmp/broken") else 200)
        self.end_headers()

HTTPServer(("", 8000), Handler).serve_forever()
END
cat > Dockerfile <<'END'
FROM python:3.14-slim
COPY app.py /app.py
HEALTHCHECK --interval=1s --timeout=2s --retries=2 --start-period=5s --start-interval=1s \
  CMD ["python", "-c", "import urllib.request as r; r.urlopen('http://127.0.0.1:8000')"]
CMD ["python", "/app.py"]
END
docker build -q -t sick . > /dev/null && docker run -d --name app sick > /dev/null
health() { docker inspect -f '{{.State.Status}}, {{.State.Health.Status}}' app; }
health; sleep 4; health
docker exec app touch /tmp/broken; sleep 5; health
```

```text [আউটপুট]
running, starting
running, healthy
running, unhealthy
```

দেখুন: **running, unhealthy**। Process চলছে, কিন্তু কাজ করছে না। Exit code `0` মানে সুস্থ, `1` মানে অসুস্থ। (এত ঘন `interval` শুধু দেখানোর জন্য, আসলে ১০ থেকে ৩০ সেকেন্ড। `start_interval` হলো ছাড়ের সময়ে কত ঘন ঘন দেখা হবে, না দিলে ৫ সেকেন্ড।)

::: warning অসুস্থ হলেও Docker নিজে restart করে না
শুধু চিহ্ন দেয়। `--restart` কাজ করে process **থামলে**। চিহ্ন দেখে ব্যবস্থা নেয় Compose-এর `depends_on`, [Swarm](./swarm-basics), বা আপনার [monitoring](./monitoring)।
:::

### ২. কী দিয়ে পরীক্ষা

| Service | পরীক্ষা |
| --- | --- |
| Web (alpine) | `wget -q --spider http://127.0.0.1/ \|\| exit 1` |
| PostgreSQL | `pg_isready -U postgres` |
| MySQL | `mysqladmin ping -h localhost` |
| Redis | `redis-cli ping \| grep PONG` |
| Python, Node | নিজের ভাষাতেই, যেমন উপরে |

`-slim` image-এ `curl` থাকে না, "healthcheck সবসময় unhealthy"-র বড় কারণ এটিই।

### ৩. Compose-এ: তৈরি হওয়া পর্যন্ত অপেক্ষা

```bash
cd ~ && mkdir wait && cd wait
cat > compose.yaml <<'END'
services:
  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_PASSWORD: demo
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h localhost -U postgres"]
      interval: 1s
      timeout: 3s
      retries: 30

  migrate:
    image: postgres:18-alpine
    environment: { PGPASSWORD: demo }
    command: ["psql", "-h", "db", "-U", "postgres", "-qc", "create table tea (name text)"]
    depends_on:
      db:
        condition: service_healthy

  app:
    image: postgres:18-alpine
    environment: { PGPASSWORD: demo }
    command: ["psql", "-h", "db", "-U", "postgres", "-Atc", "select 'app sees ' || count(*) || ' teas' from tea"]
    depends_on:
      migrate:
        condition: service_completed_successfully
END
docker compose up -d
docker compose wait app > /dev/null 2>&1; docker compose logs app --no-log-prefix
docker compose ps -a --format '{{.Service}}: {{.State}} {{.Health}}' | sort
```

```text [আউটপুট]
app sees 0 teas
app: exited
db: running healthy
migrate: exited
```

| `condition` | অপেক্ষা |
| --- | --- |
| `service_started` (নিজে থেকে) | container চালু হওয়া পর্যন্ত, **তৈরি** হওয়া নয় |
| `service_healthy` | health check পাস করা পর্যন্ত |
| `service_completed_successfully` | কাজ শেষ করে exit 0 হওয়া পর্যন্ত |

### ৪. Script-এ `--wait`

```bash
docker compose down -v
docker compose up -d --wait db && echo "database is ready"
docker compose down -v
```

```text [আউটপুট]
database is ready
```

CI-তে `sleep 10`-এর বদলে এটি নিন। তৈরি হলেই এগোয়, না হলে error দেয়।

### ৫. ভালো `/health` কেমন

- **হালকা:** প্রতি কয়েক সেকেন্ডে চলে
- **সত্যি:** শুধু "আমি বেঁচে আছি" (liveness), আর আলাদা "অনুরোধ নিতে তৈরি" (readiness, database পর্যন্ত)
- **বাইরের জিনিসে সাবধান:** payment service বন্ধ হলে আপনার app-কেও "অসুস্থ" বললে সব একসাথে পড়ে

## বলুন তো, ঠিক হবে?

`depends_on: [db]` (শুধু তালিকা) দিয়েছেন। App শুরুতেই database-এ যোগ দেয়। প্রথমবার চালালে?

::: details উত্তর দেখুন
প্রায়ই ভাঙবে। তালিকা রূপে শুধু **চালু হওয়ার ক্রম** মেলে, database তখনও তৈরি হচ্ছে। `condition: service_healthy` দিন। আর app-এ আবার-চেষ্টা (retry) রাখুন, কারণ database মাঝপথেও restart হতে পারে।
:::

## সাধারণ ভুল

**১. `localhost` দিয়ে পরীক্ষা যেখানে app শুধু IPv4-এ।** `localhost` IPv6-এ (`::1`) যেতে পারে। `127.0.0.1` লিখুন।

**২. `start_period` ছাড়া ধীর app।** Java app উঠতে ৪০ সেকেন্ড নেয়, তার আগেই "unhealthy"।

**৩. পরীক্ষায় ভারী query।** নার্স এসে রোগীকেই ক্লান্ত করে।

## পাঁচ লাইনে সারাংশ

1. Running মানেই সুস্থ নয়।
2. `interval`, `timeout`, `retries`, `start_period`।
3. Unhealthy হলেও Docker নিজে restart করে না।
4. `condition: service_healthy` দিয়ে অপেক্ষা।
5. Script-এ `up --wait`।

## নিজেকে যাচাই করুন

**১. কেন unhealthy, কোথায় দেখব?**

::: details উত্তর
<code v-pre>docker inspect -f '{{json .State.Health.Log}}' app</code>, শেষ কয়েকবারের output থাকে।
:::

**২. Image-এর নিজের health check বন্ধ করা যায়?**

::: details উত্তর
Compose-এ `healthcheck: { disable: true }`, `docker run`-এ `--no-healthcheck`।
:::

## হাতে-কলমে

Redis-এর health check লিখুন, আর `--wait` দিয়ে প্রমাণ করুন যে সেটি কাজ করে। তারপর `docker pause` দিয়ে অসুস্থ করুন (ইঙ্গিত: pause-এ পরীক্ষা চলে না, তাই অন্য উপায় ভাবুন)।

::: details সমাধান
```bash
cat > compose.yaml <<'END'
services:
  cache:
    image: redis:8.4-alpine
    healthcheck:
      test: ["CMD-SHELL", "redis-cli ping | grep -q PONG"]
      interval: 1s
      timeout: 1s
      retries: 2
END
docker compose up -d --wait && docker compose ps --format '{{.Health}}'
docker compose exec cache redis-cli config set requirepass secret
sleep 4; docker compose ps --format '{{.Health}}'
docker compose down
```

```text [আউটপুট]
healthy
OK
unhealthy
```
Password বসাতেই `PONG` আসা বন্ধ, তাই unhealthy।
:::

## রিভিশন

- নার্সের চারটি সংখ্যা কী কী?
- তিনটি `condition`-এর পার্থক্য?
- Unhealthy হলে কে ব্যবস্থা নেয়?
