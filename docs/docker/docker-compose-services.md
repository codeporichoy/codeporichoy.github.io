# ২২. Compose ফাইলের সব অংশ

> **এই অধ্যায় শেষে পারবেন:** একটি service-এর build, env, command, restart, limit ঠিকভাবে লিখতে, আর YAML-এর ফাঁদ এড়াতে।
>
> **আগে জানা দরকার:** [Compose](./docker-compose-intro)

## গল্প দিয়ে শুরু

নতুন বাড়ির ফরম পূরণ করছেন: কতজন, কোন ঘর, চাবি কার কাছে, বিল কোথায় যাবে। প্রতিটি ঘর একবার বুঝে নিলে পরের সব ফরম সহজ। Compose-এর প্রতিটি service-ও এমন একটি ফরম, আর ঘরগুলো আপনার চেনা `docker run`-এর flag।

## সহজ করে ভাবুন: Flag থেকে ফরম

| `docker run` | `compose.yaml` |
| --- | --- |
| `--name web` | service-এর নাম |
| `-p 8080:80` | `ports: ["8080:80"]` |
| `-e A=1` | `environment: { A: "1" }` |
| `--env-file x.env` | `env_file: x.env` |
| `-v data:/d` | `volumes: ["data:/d"]` |
| `--restart unless-stopped` | `restart: unless-stopped` |
| `-m 512m --cpus 1` | `mem_limit: 512m`, `cpus: 1` |
| `--user 1000` | `user: "1000"` |
| image-এর পরে লেখা কমান্ড | `command: [...]` |

## টার্মিনালে দেখি

### ১. একটি পূর্ণ ফরম

```bash
mkdir shop && cd shop
cat > Dockerfile <<'END'
FROM python:3.14-slim
ARG RELEASE=dev
ENV RELEASE=$RELEASE
WORKDIR /app
CMD ["python", "-m", "http.server", "8000"]
END
cat > compose.yaml <<'END'
name: shop

services:
  web:
    build:
      context: .
      args:
        RELEASE: "2.0"
    image: shop-web:2.0
    ports:
      - "127.0.0.1:8080:8000"
    environment:
      CURRENCY: BDT
    restart: unless-stopped
    init: true
    mem_limit: 256m
    cpus: 0.5
END
docker compose up -d && sleep 1
docker compose exec web sh -c 'echo "$RELEASE $CURRENCY"'
docker inspect -f '{{.HostConfig.RestartPolicy.Name}}, {{.HostConfig.Memory}} bytes' shop-web-1
```

```text [আউটপুট]
2.0 BDT
unless-stopped, 268435456 bytes
```

`build` আর `image` দুটিই দিলে: build করো, আর এই নাম দাও। Container-এর নাম হয় `project-service-সংখ্যা`।

### ২. Compose কী বুঝল?

```bash
docker compose config | head -12
docker compose config --services
docker compose down
```

```text [আউটপুট]
name: shop
services:
  web:
    restart: unless-stopped
    cpus: 0.5
    environment:
      CURRENCY: BDT
    image: shop-web:2.0
    init: true
    mem_limit: "268435456"
    networks:
      default: null
web
```

`config` সব মিশিয়ে, পরিবর্তন বসিয়ে **শেষ রূপটি** দেখায়, আর ভুল থাকলে ধরে। কিছু না মিললে আগে এটি চালান।

### ৩. `.env` আর `${...}`

```bash
cat > .env <<'END'
WEB_PORT=9000
TAG=1.30-alpine
END
cat > compose.yaml <<'END'
services:
  site:
    image: nginx:${TAG}
    ports:
      - "${WEB_PORT:-8080}:80"
    environment:
      MODE: ${MODE:-development}
END
docker compose config | grep -E "image|published|MODE"
WEB_PORT=9500 docker compose config | grep published
```

```text [আউটপুট]
      MODE: development
    image: nginx:1.30-alpine
        published: "9000"
        published: "9500"
```

- `${X:-default}`: না থাকলে default
- `${X:?message}`: না থাকলে থামো ও message দাও, password-এর জন্য দারুণ
- Shell-এর মান `.env`-এর উপরে জেতে

::: warning দুটি আলাদা জিনিস
`.env` ফাইলটি **compose.yaml-এর ভেতরের `${...}`** ভরাট করে। Container-এর ভেতরে নিজে থেকে যায় না। ভেতরে পাঠাতে `environment:` বা `env_file:`।
:::

### ৪. `command` ও `entrypoint`

```bash
cat > compose.yaml <<'END'
services:
  once:
    image: alpine:3.24
    command: ["sh", "-c", "echo \"price is $$PRICE\""]
    environment:
      PRICE: "15"
END
docker compose run --rm once
```

```text [আউটপুট]
price is 15
```

`$$` মানে "Compose, এটি তুমি ছুঁয়ো না, ভেতরের shell-এর জন্য রাখো"।

### ৫. একই service, কয়েকটি

```bash
cat > compose.yaml <<'END'
services:
  worker:
    image: alpine:3.24
    command: ["sleep", "300"]
    init: true
END
docker compose up -d --scale worker=3 --remove-orphans
docker compose ps --format '{{.Name}}' | sort
docker compose down
```

```text [আউটপুট]
shop-worker-1
shop-worker-2
shop-worker-3
```

Port বাঁধা থাকলে একাধিক চলে না, বাইরের port তো একটাই। সামনে [proxy](./project-static-website) বসান।

### ৬. একই লেখা বারবার নয়

```bash
cat > compose.yaml <<'END'
x-common: &common
  image: alpine:3.24
  restart: unless-stopped
  environment: &env
    TZ: Asia/Dhaka

services:
  one:
    <<: *common
    command: ["sleep", "1"]
  two:
    <<: *common
    environment:
      <<: *env
      EXTRA: "yes"
END
docker compose config --format json | jq -c '.services | map_values(.environment)'
```

```text [আউটপুট]
{"one":{"TZ":"Asia/Dhaka"},"two":{"EXTRA":"yes","TZ":"Asia/Dhaka"}}
```

`x-` দিয়ে শুরু অংশ Compose নিজে পড়ে না, `&` নাম দেয়, `*` ডাকে।

## বলুন তো, Container-এর ভেতরে `$DB_PASS` কী?

`.env`-এ `DB_PASS=demo`। `compose.yaml`-এ শুধু `image: alpine:3.24` আর `command: env`।

::: details উত্তর দেখুন
নেই। `.env` শুধু compose ফাইলের `${...}`-এর জন্য। ভেতরে চাইলে `environment: { DB_PASS: "${DB_PASS}" }` বা `env_file: .env`।
:::

## সাধারণ ভুল

**১. Tab দিয়ে YAML।** YAML-এ tab চলে না, দুই space।

**২. `DEBUG: true` (quote ছাড়া)।** Compose boolean মানে আপত্তি করে বা মান বদলে যায়। `"true"`।

**৩. `container_name` সবখানে।** Scale করা যায় না, দুই project ধাক্কা খায়। Service-এর নামই যথেষ্ট।

## পাঁচ লাইনে সারাংশ

1. প্রতিটি `docker run` flag-এর একটি ঘর আছে।
2. `docker compose config` শেষ রূপ দেখায়।
3. `.env` শুধু `${...}` ভরে।
4. `$$` ভেতরের shell-এর জন্য।
5. `x-`, `&`, `*` দিয়ে পুনরাবৃত্তি কমান।

## নিজেকে যাচাই করুন

**১. `expose` আর `ports`?**

::: details উত্তর
`ports` host-এ দরজা খোলে। `expose` শুধু নোট, একই network-এ এমনিতেই সব port পাওয়া যায়।
:::

**২. `environment` আর `env_file` দুটিতেই থাকলে?**

::: details উত্তর
`environment` জেতে।
:::

## হাতে-কলমে

Postgres-এর একটি compose ফাইল লিখুন যেখানে `DB_PASSWORD` না দিলে চালুই হবে না, পরিষ্কার message-সহ।

::: details সমাধান
```bash
cat > compose.yaml <<'END'
services:
  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_PASSWORD: ${DB_PASSWORD:?put it in the .env file}
    volumes:
      - pgdata:/var/lib/postgresql
volumes:
  pgdata:
END
docker compose config -q 2>&1 | grep -o "required variable.*"
DB_PASSWORD=demo docker compose config -q && echo "fine now"
```

```text [আউটপুট]
required variable DB_PASSWORD is missing a value: put it in the .env file
fine now
```
:::

## রিভিশন

- `.env` কোথায় কাজ করে, কোথায় করে না?
- `docker compose config` কখন চালাবেন?
- `$$` কেন লাগে?
