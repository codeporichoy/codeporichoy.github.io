# ২৫. Compose-এর উন্নত কৌশল

> **এই অধ্যায় শেষে পারবেন:** এক project থেকে development, test ও production চালাতে, আর `watch` দিয়ে দ্রুত কোড লিখতে।
>
> **আগে জানা দরকার:** [Health Check](./healthchecks), [Compose-এর অংশ](./docker-compose-services)

## গল্প দিয়ে শুরু

একই নাটক, তিন মঞ্চ: মহড়াঘরে জিনস পরে, পরীক্ষায় দর্শক ছাড়া, আর আসল রাতে পুরো সাজে। প্রতিটির জন্য কি আলাদা চিত্রনাট্য? না, **মূল একটিই**, সাথে ছোট একটি চিরকুট: "আজকের পার্থক্য এই"।

## সহজ করে ভাবুন: মূল ফাইল আর চিরকুট

| ফাইল | কী থাকে |
| --- | --- |
| `compose.yaml` | সবখানে যা একই |
| `compose.override.yaml` | development-এর পার্থক্য, **নিজে থেকেই মেশে** |
| `compose.prod.yaml` | production-এর পার্থক্য, `-f` দিয়ে বলতে হয় |

## টার্মিনালে দেখি

### ১. একটির উপরে আরেকটি

```bash
mkdir stage && cd stage
cat > compose.yaml <<'END'
services:
  web:
    image: nginx:1.30-alpine
    environment: { LEVEL: base }
END
cat > compose.override.yaml <<'END'
services:
  web:
    ports: ["8080:80"]
    environment: { LEVEL: debug }
END
cat > compose.prod.yaml <<'END'
services:
  web:
    ports: ["80:80"]
    restart: always
    environment: { LEVEL: info }
END
docker compose config | grep -E "LEVEL|published|restart"
echo "--- production"
docker compose -f compose.yaml -f compose.prod.yaml config | grep -E "LEVEL|published|restart"
```

```text [আউটপুট]
      LEVEL: debug
        published: "8080"
--- production
    restart: always
      LEVEL: info
        published: "80"
```

`-f` দিলে override আর নিজে মেশে না। প্রতিবার লম্বা না লিখতে server-এর `.env`-এ রাখুন: `COMPOSE_FILE=compose.yaml:compose.prod.yaml`।

তালিকা (ports) মেশার সময় **যোগ হয়**, মুছে যায় না। পুরোটা বদলাতে `ports: !override [...]`।

### ২. Profile: দরকারে চালু

```bash
cat > compose.yaml <<'END'
services:
  app:
    image: nginx:1.30-alpine
  admin:
    image: nginx:1.30-alpine
    profiles: [tools]
  seed:
    image: alpine:3.24
    command: ["echo", "sample data loaded"]
    profiles: [setup]
END
rm compose.override.yaml
docker compose config --services
docker compose --profile tools config --services | sort
docker compose run --rm seed
docker compose down
```

```text [আউটপুট]
app
admin
app
sample data loaded
```

Database-এর admin panel, নমুনা ডেটা, test: রোজ লাগে না এমন সব profile-এ।

### ৩. `watch`: লিখলেই চলে

[Bind mount](./bind-mounts)-এর বদলে Compose নিজে ফাইল পাহারা দেয়:

```bash
cat > app.py <<'END'
from flask import Flask
app = Flask(__name__)

@app.get("/")
def home():
    return "first\n"
END
echo "flask==3.1.2" > requirements.txt
cat > Dockerfile <<'END'
FROM python:3.14-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -q --no-cache-dir -r requirements.txt
COPY . .
CMD ["flask", "run", "--host", "0.0.0.0", "--debug"]
END
cat > compose.yaml <<'END'
services:
  web:
    build: .
    ports: ["8080:5000"]
    develop:
      watch:
        - action: sync
          path: .
          target: /app
          ignore: [requirements.txt]
        - action: rebuild
          path: requirements.txt
END
docker compose up -d
docker compose watch --no-up > /dev/null 2>&1 &
until curl -sf localhost:8080; do sleep 0.5; done
sleep 2; sed -i 's/first/second/' app.py; sleep 5
curl -s localhost:8080
kill %1; docker compose down
```

```text [আউটপুট]
first
second
```

| `action` | কাজ | কখন |
| --- | --- | --- |
| `sync` | ফাইলটি ভেতরে কপি | কোড, app নিজে reload করে |
| `sync+restart` | কপি + restart | config ফাইল |
| `rebuild` | নতুন image | dependency বদলালে |

macOS ও Windows-এ এটি bind mount-এর চেয়ে দ্রুত, আর `node_modules` চাপা পড়ার ঝামেলা নেই। সাধারণত শুধু `docker compose up --watch`।

### ৪. Secret

```bash
echo "demo-password" > db_password.txt
cat > compose.yaml <<'END'
services:
  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
secrets:
  db_password:
    file: ./db_password.txt
END
docker compose up -d
docker compose exec db cat /run/secrets/db_password
docker inspect stage-db-1 | grep -c "demo-password"
docker compose down -v
```

```text [আউটপুট]
demo-password
0
```

Password এখন `inspect`-এ নেই। অনেক official image `..._FILE` রূপ বোঝে। বিস্তারিত [Secrets](./secrets)।

### ৫. `include`: বড় project ভাগ করা

```bash
mkdir -p monitoring
printf 'services:\n  prometheus:\n    image: prom/prometheus:v3.17.0\n' > monitoring/compose.yaml
printf 'include:\n  - monitoring/compose.yaml\nservices:\n  app:\n    image: nginx:1.30-alpine\n' > compose.yaml
docker compose config --services | sort
```

```text [আউটপুট]
app
prometheus
```

প্রতি দল নিজের ফাইল রাখে, মূল ফাইলটি শুধু জোড়ে।

## বলুন তো, কয়টি port খুলবে?

`compose.yaml`-এ `ports: ["8080:80"]`, `compose.override.yaml`-এ `ports: ["9090:80"]`।

::: details উত্তর দেখুন
দুটিই, কারণ তালিকা যোগ হয়। তাই মূল ফাইলে port না রেখে শুধু override আর prod-এ রাখা পরিষ্কার।
:::

## সাধারণ ভুল

**১. Server-এ override ফাইল চলে যাওয়া।** Debug mode production-এ! `-f` দিয়ে স্পষ্ট বলুন, বা `COMPOSE_FILE`।

**২. `depends_on`-এ profile-ওয়ালা service।** Profile চালু না থাকলে error। সম্পর্কিতদের একই profile দিন।

**৩. তিন পরিবেশে তিনটি পুরো ফাইল।** কিছুদিন পরে তিনটি তিন রকম। মূল + পার্থক্য।

## পাঁচ লাইনে সারাংশ

1. মূল ফাইল + ছোট চিরকুট।
2. `override` নিজে মেশে, `-f` দিলে নয়।
3. Profile দিয়ে কম-লাগা service লুকান।
4. `watch` কোড লেখার সেরা উপায়।
5. `secrets` আর `_FILE` দিয়ে password।

## নিজেকে যাচাই করুন

**১. কোন কোন service চলবে, না চালিয়ে দেখব?**

::: details উত্তর
`docker compose config --services`, বা `docker compose up --dry-run`।
:::

**২. Compose কি production-এ ঠিক?**

::: details উত্তর
একটি server-এ, ছোট-মাঝারি app-এ দিব্যি। অনেক server বা শূন্য-বিরতির update লাগলে [Swarm](./swarm-basics) বা [Kubernetes](./docker-vs-k8s)।
:::

## হাতে-কলমে

`compose.test.yaml` লিখুন, যেখানে `tests` service `api` সুস্থ হলে তাকে ডাকে, আর পুরো কাজের exit code-ই CI পায়।

::: details সমাধান
```bash
cat > compose.yaml <<'END'
services:
  api:
    image: nginx:1.30-alpine
    healthcheck:
      test: ["CMD-SHELL", "wget -q --spider http://127.0.0.1/ || exit 1"]
      interval: 1s
      retries: 10
END
cat > compose.test.yaml <<'END'
services:
  tests:
    image: alpine:3.24
    command: ["sh", "-c", "wget -qO- http://api | grep -q nginx && echo 'test passed'"]
    depends_on:
      api: { condition: service_healthy }
END
docker compose -f compose.yaml -f compose.test.yaml run --rm tests; echo "exit code $?"
docker compose -f compose.yaml -f compose.test.yaml down
```

```text [আউটপুট]
test passed
exit code 0
```
:::

## রিভিশন

- কোন ফাইল নিজে মেশে, কোনটি বলতে হয়?
- তিনটি `watch` action কী?
- Profile কোন জিনিসের জন্য?
