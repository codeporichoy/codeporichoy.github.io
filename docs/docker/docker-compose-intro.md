# ২১. Docker Compose: এক ফাইলে পুরো app

> **এই অধ্যায় শেষে পারবেন:** কয়েকটি container-এর app একটি `compose.yaml`-এ লিখে এক কমান্ডে চালাতে।
>
> **আগে জানা দরকার:** [Network](./networking), [Volume](./volumes)

## গল্প দিয়ে শুরু

আগের Part-এর প্রজেক্টে দশটির মতো কমান্ড ছিল: network, volume, ক্রম, port, env। নতুন সহকর্মী এলে তাঁকে কি সেই তালিকা পাঠাবেন? একটি বাদ পড়লেই চলে না। বাজনার দলে প্রত্যেককে আলাদা করে "এবার তুমি" বলতে হয় না, সামনে থাকে **স্বরলিপি** আর একজন পরিচালক। Compose সেই পরিচালক।

## সহজ করে ভাবুন: স্বরলিপি

`compose.yaml` ফাইলে লেখেন **কী চাই** (কোন কোন service, কোন port, কোন volume), কীভাবে করতে হবে তা নয়। `docker compose up` ফাইলের সাথে বাস্তব মেলায়: যা নেই তা বানায়, যা বদলেছে তা নতুন করে, বাকিটা ছোঁয় না।

## টার্মিনালে দেখি

### ১. প্রথম ফাইল

```bash
mkdir counter && cd counter
cat > app.py <<'END'
import os
import redis
from flask import Flask

app = Flask(__name__)
store = redis.Redis(host=os.environ["REDIS_HOST"])

@app.get("/")
def home():
    return f"visitor number {store.incr('visits')}\n"
END
printf 'flask==3.1.2\nredis==7.0.1\n' > requirements.txt
cat > Dockerfile <<'END'
FROM python:3.14-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -q --no-cache-dir -r requirements.txt
COPY . .
CMD ["flask", "run", "--host", "0.0.0.0"]
END

cat > compose.yaml <<'END'
services:
  web:
    build: .
    ports:
      - "8080:5000"
    environment:
      REDIS_HOST: cache
    depends_on:
      - cache

  cache:
    image: redis:8.4-alpine
    volumes:
      - visits:/data

volumes:
  visits:
END

docker compose up -d
until curl -sf localhost:8080; do sleep 0.5; done
curl -s localhost:8080
```

```text [আউটপুট]
visitor number 1
visitor number 2
```

Network-এর নাম কোথাও লিখিনি! Compose নিজেই একটি বানায়, আর **service-এর নামই ঠিকানা** (`cache`)।

### ২. কী কী তৈরি হলো

```bash
docker compose ps --format '{{.Service}}: {{.State}}'
docker network ls --filter name=counter --format '{{.Name}}'
docker volume ls --filter name=counter --format '{{.Name}}'
```

```text [আউটপুট]
cache: running
web: running
counter_default
counter_visits
```

সবার সামনে folder-এর নাম (`counter`), একে বলে **project name**। তাই একই computer-এ দশটি project ধাক্কা খায় না।

### ৩. রোজকার কমান্ড

```bash
docker compose logs web --no-log-prefix | grep -c "GET /"
docker compose exec cache redis-cli get visits
docker compose stop
docker compose ps -a --format '{{.Service}}: {{.State}}'
docker compose start
```

```text [আউটপুট]
2
2
cache: exited
web: exited
```

| কমান্ড | কাজ |
| --- | --- |
| `up -d` | চালাও, বা বদল মেলাও |
| `up -d --build` | কোড বদলেছে, আগে build |
| `ps`, `logs -f`, `top` | দেখা |
| `exec web sh` | চলন্ত service-এ ঢোকা |
| `run --rm web python x.py` | নতুন container-এ এককালীন কাজ |
| `restart web` | একটি service আবার |
| `down` | container ও network মোছো, **volume থাকে** |

### ৪. বদল মেলানো

```bash
sleep 2; docker compose ps -q cache > before.txt
sed -i 's/8080:5000/8090:5000/' compose.yaml
docker compose up -d
until curl -sf localhost:8090; do sleep 0.5; done
docker compose ps -q cache | diff -q - before.txt > /dev/null && echo "cache was not touched"
```

```text [আউটপুট]
visitor number 3
cache was not touched
```

শুধু `web` নতুন হলো, কারণ শুধু তার লেখা বদলেছে।

### ৫. মোছা, আর ডেটার পরীক্ষা

```bash
docker compose down
docker compose up -d
until curl -sf localhost:8090; do sleep 0.5; done
docker compose down -v
docker compose up -d
until curl -sf localhost:8090; do sleep 0.5; done
```

```text [আউটপুট]
visitor number 4
visitor number 1
```

`down`-এর পরে গোনা চলতে থাকল, `down -v`-এর পরে **আবার ১**। `-v` মানে ডেটাও শেষ।

## বলুন তো, ব্রাউজারে কী দেখবেন?

`app.py`-তে লেখা বদলে `docker compose up -d` দিলেন। নতুন লেখা আসবে?

::: details উত্তর দেখুন
না। ফাইলে `build: .` থাকলেও image আগে থেকে থাকলে Compose আর build করে না। `docker compose up -d --build` দিন। কোড লেখার সময় [`watch`](./docker-compose-advanced) আরও ভালো।
:::

## সাধারণ ভুল

**১. উপরে `version: "3.8"` লেখা।** পুরোনো নিয়ম, এখন উপেক্ষা হয় আর সতর্কবার্তা আসে। লাইনটি মুছুন।

**২. `docker-compose` (hyphen)।** পুরোনো v1, আর হালনাগাদ হয় না। `docker compose` লিখুন।

**৩. Port-এ quote না দেওয়া।** YAML কিছু সংখ্যা (`22:22`) অদ্ভুতভাবে পড়তে পারে। `"22:22"`।

## পাঁচ লাইনে সারাংশ

1. `compose.yaml`-এ লিখুন কী চাই।
2. `up -d` মেলায়, `down` গোটায়।
3. Service-এর নামই ঠিকানা।
4. কোড বদলালে `--build`।
5. `down -v` ডেটাও মোছে।

## নিজেকে যাচাই করুন

**১. `compose.yaml` আর `docker-compose.yml`-এর পার্থক্য?**

::: details উত্তর
একই জিনিস। প্রথমটি নতুন পছন্দের নাম, দ্বিতীয়টিও চলে।
:::

**২. `exec` আর `run`?**

::: details উত্তর
`exec` চলন্ত container-এ ঢোকে, `run` নতুন একটি বানায় (port খোলে না)।
:::

## হাতে-কলমে

উপরের app-এ আরেকটি service যোগ করুন, `mirror` নামে, একই image কিন্তু ৮০৯১ port-এ। দুটির গোনা কি এক হবে?

::: details সমাধান
```bash
cat > compose.override.yaml <<'END'
services:
  mirror:
    build: .
    ports: ["8091:5000"]
    environment: { REDIS_HOST: cache }
END
docker compose up -d
until curl -sf localhost:8091; do sleep 0.5; done
curl -s localhost:8090
```

```text [আউটপুট]
visitor number 2
visitor number 3
```
এক গোনা, কারণ দুটিই একই `cache`-এ লেখে। `compose.override.yaml` নিজে থেকেই মিশে যায়, [পরে](./docker-compose-advanced) বিস্তারিত।
:::

## রিভিশন

- Compose ফাইলে কী লেখেন, কী লেখেন না?
- Network না লিখেও নাম চলে কেন?
- `down` আর `down -v`-এর পার্থক্য?
