# ৪৬. Project: API, Database ও Cache

> **এই অধ্যায় শেষে পারবেন:** একটি সত্যিকার backend দাঁড় করাতে: Flask API, Postgres, Redis, test আর migration-সহ।
>
> **আগে জানা দরকার:** [Health check](./healthchecks), [Secret](./secrets), [Compose-এর service](./docker-compose-services)

## গল্প দিয়ে শুরু

রিনার ছোট link-এর সেবা: লম্বা ঠিকানা দিলে ছোট একটি দেয়। প্রতিবার খাতা (database) খুলে খোঁজা ধীর, তাই বেশি চাওয়া link-গুলো টেবিলের উপর চিরকুটে (cache) লেখা থাকে। চিরকুট হারালে ক্ষতি নেই, খাতা হারালে সর্বনাশ। **কোনটির volume লাগবে বুঝে গেলেন?**

## সহজ করে ভাবুন: তিনটি বাক্স

```mermaid
graph LR
    U["browser"] --> A["api (Flask)"]
    A -- "১. আগে এখানে" --> R["redis: চিরকুট"]
    A -- "২. না পেলে" --> D["db: খাতা"]
    D --- V[("volume")]
```

## টার্মিনালে দেখি

### ১. App

```bash
mkdir links && cd links
cat > app.py <<'END'
import os, secrets
from pathlib import Path
import psycopg, redis
from flask import Flask, abort, jsonify, redirect, request

app = Flask(__name__)
password = Path("/run/secrets/db_password").read_text().strip()
cache = redis.Redis(host="cache", socket_timeout=1, decode_responses=True)


def db():
    return psycopg.connect(host="db", user="postgres", password=password, connect_timeout=3)


@app.post("/links")
def create():
    url = (request.get_json(silent=True) or {}).get("url", "")
    if not url.startswith(("http://", "https://")):
        return jsonify(error="url must start with http"), 400
    code = secrets.token_urlsafe(5)
    with db() as c:
        c.execute("INSERT INTO links (code, url) VALUES (%s, %s)", (code, url))
    return jsonify(code=code), 201


@app.get("/<code>")
def go(code):
    try:
        url, source = cache.get(code), "cache"
    except redis.RedisError:
        url = None
    if not url:
        with db() as c:
            row = c.execute("SELECT url FROM links WHERE code = %s", (code,)).fetchone()
        if not row:
            abort(404)
        url, source = row[0], "database"
        try:
            cache.set(code, url, ex=60)
        except redis.RedisError:
            pass
    answer = redirect(url)
    answer.headers["X-Source"] = source
    return answer


@app.get("/healthz")
def health():
    with db() as c:
        c.execute("SELECT 1")
    return "ok"
END
mkdir migrations
echo "CREATE TABLE IF NOT EXISTS links (code text PRIMARY KEY, url text NOT NULL, made timestamptz DEFAULT now());" > migrations/001_links.sql
printf 'flask==3.1.3\ngunicorn==27.0.1\npsycopg[binary]==3.3.11\nredis==8.2.1\n' > requirements.txt
```

খেয়াল করুন: **cache মরলেও app চলে**, একটু ধীরে। Database মরলে `healthz` সত্যি কথা বলে।

### ২. Image: production আর test আলাদা

```bash
cat > test_app.py <<'END'
import requests_like as http

code = http.post("/links", {"url": "https://example.com/tea"})[1]["code"]
assert http.get(f"/{code}") == (302, "database")
assert http.get(f"/{code}") == (302, "cache")
assert http.get("/nothing")[0] == 404
assert http.post("/links", {"url": "ftp://x"})[0] == 400
print("5 checks passed")
END
cat > requests_like.py <<'END'
import http.client, json

def call(method, path, body=None):
    c = http.client.HTTPConnection("api", 8000, timeout=5)
    c.request(method, path, body and json.dumps(body), {"Content-Type": "application/json"})
    r = c.getresponse()
    return r, r.read()

def post(path, body):
    r, data = call("POST", path, body)
    return r.status, json.loads(data)

def get(path):
    r, _ = call("GET", path)
    return r.status, r.getheader("X-Source")
END
cat > Dockerfile <<'END'
# syntax=docker/dockerfile:1
FROM python:3.14-slim AS base
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip pip install -q --root-user-action=ignore -r requirements.txt
RUN useradd --system --uid 10001 app

FROM base AS test
COPY test_app.py requests_like.py ./
CMD ["python", "test_app.py"]

FROM base AS production
COPY app.py .
USER app
EXPOSE 8000
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "--workers", "2", "--worker-tmp-dir", "/dev/shm", "app:app"]
END
printf '.git\n.env\ndb_password.txt\n__pycache__\n' | tee .dockerignore > .gitignore
```

### ৩. Compose: সবাইকে জোড়া

```bash
printf "demo-password" > db_password.txt
cat > compose.yaml <<'END'
name: links
services:
  db:
    image: postgres:18-alpine
    environment: { POSTGRES_PASSWORD_FILE: /run/secrets/db_password }
    secrets: [db_password]
    volumes: ["data:/var/lib/postgresql"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -U postgres"]
      interval: 5s
      start_period: 30s
      start_interval: 1s
    restart: unless-stopped
  cache:
    image: redis:8.4-alpine
    command: ["redis-server", "--save", "", "--maxmemory", "50mb", "--maxmemory-policy", "allkeys-lru"]
    restart: unless-stopped
  migrate:
    image: postgres:18-alpine
    command: ["sh", "-c", "export PGPASSWORD=$$(cat /run/secrets/db_password); for f in /m/*.sql; do psql -q -h db -U postgres -v ON_ERROR_STOP=1 -f $$f || exit 1; done"]
    secrets: [db_password]
    volumes: ["./migrations:/m:ro"]
    depends_on: { db: { condition: service_healthy } }
  api:
    build: { context: ., target: production }
    ports: ["127.0.0.1:8000:8000"]
    secrets: [db_password]
    depends_on:
      migrate: { condition: service_completed_successfully }
      cache: { condition: service_started }
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/healthz', timeout=3)"]
      interval: 10s
      start_period: 20s
      start_interval: 1s
    restart: unless-stopped
  test:
    build: { context: ., target: test }
    profiles: [test]
    depends_on: { api: { condition: service_healthy } }
volumes:
  data:
secrets:
  db_password: { file: ./db_password.txt }
END
docker compose --profile test build
docker compose run --rm test
```

```text [আউটপুট]
5 checks passed
```

`run test` নিজেই সবাইকে ক্রমে চালু করেছে: db সুস্থ → migration শেষ → api সুস্থ → test।

### ৪. হাতে দেখা

```bash
code=$(curl -s localhost:8000/links --json '{"url":"https://example.com/"}' | jq -r .code)
curl -sI localhost:8000/$code | grep -iE "^(HTTP|location|x-source)" | tr -d '\r'
docker compose stop cache
curl -sI localhost:8000/$code | grep -i "^x-source" | tr -d '\r'
docker compose start cache
```

```text [আউটপুট]
HTTP/1.1 302 FOUND
Location: https://example.com/
X-Source: database
X-Source: database
```

Redis বন্ধ, তবু link চলছে।

### ৫. সব মুছে আবার

```bash
docker compose down && docker compose up -d --wait api
curl -sI localhost:8000/$code | grep -i "^x-source" | tr -d '\r'
```

```text [আউটপুট]
X-Source: database
```

Container সব নতুন, খাতা অক্ষত।

## বলুন তো, Redis-এর volume নেই কেন?

উপরের Compose-এ `cache`-এর volume নেই, `--save ""` দেওয়া। ভুল?

::: details উত্তর দেখুন
না। Cache হারালে database থেকে আবার ভরে। Redis-এ যদি **session বা queue** রাখেন, তখন সেটি আর cache নয়, volume (`--appendonly yes`-সহ) লাগবে।
:::

## সাধারণ ভুল

**১. `flask run` দিয়ে production।** সেটি development-এর। Gunicorn।

**২. App চালু হওয়ার সময় প্রতিটি worker-এ migration।** একসাথে দুজনে চালায়। আলাদা এক-বারের service।

**৩. SQL-এ f-string দিয়ে মান বসানো।** SQL injection। `%s` আর tuple।

## পাঁচ লাইনে সারাংশ

1. Cache হারালে চলে, database নয়।
2. Migration আলাদা, একবার।
3. Test image production থেকে আলাদা।
4. `run test` নিজে ক্রম মানে।
5. Password ফাইলে, code-এ নয়।

## নিজেকে যাচাই করুন

**১. Node.js দিয়ে হলে কী বদলায়?**

::: details উত্তর
শুধু `Dockerfile` আর health check-এর লাইন। Compose-এর বাকিটা একই। পরের দুই project-এ Node আছে।
:::

**২. Connection pool লাগবে?**

::: details উত্তর
চাপ বাড়লে হ্যাঁ: `psycopg_pool`। এখানে প্রতি অনুরোধে নতুন সংযোগ, সহজ রাখতে।
:::

## হাতে-কলমে

`002` নামে একটি migration যোগ করুন: প্রতি link-এ কতবার click (`hits`)। আগের ডেটা থাকা চাই।

::: details সমাধান
```bash
echo "ALTER TABLE links ADD COLUMN IF NOT EXISTS hits int NOT NULL DEFAULT 0;" > migrations/002_hits.sql
docker compose run --rm migrate 2> /dev/null
docker compose exec -T db psql -U postgres -Atc "SELECT url, hits FROM links ORDER BY made"
```

```text [আউটপুট]
https://example.com/tea|0
https://example.com/|0
```

`IF NOT EXISTS` আছে বলে বারবার চালালেও সমস্যা নেই। App-এ `go()`-তে একটি `UPDATE` যোগ করা আপনার কাজ। বড় project-এ Alembic-এর মতো হাতিয়ার নিন।
:::

## রিভিশন

- Cache-এ না পেলে কী হয়?
- Migration আলাদা service কেন?
- Test কীভাবে সবাইকে নিজে চালু করল?
