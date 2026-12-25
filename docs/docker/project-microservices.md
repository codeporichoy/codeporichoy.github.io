# ৪৭. Project: ছোট ছোট Service, একটি দরজা

> **এই অধ্যায় শেষে পারবেন:** দুটি আলাদা service, একটি gateway ও একটি queue জুড়তে, আর শুধু বদলানোটি deploy করতে।
>
> **আগে জানা দরকার:** [API ও Database](./project-flask-app), [Network](./networking), [CI/CD](./cicd)

## গল্প দিয়ে শুরু

বিয়েবাড়িতে একজনই রান্না, পরিবেশন, আর ছবি তোলা করলে তিনটিই খারাপ হয়। ভাগ করলে ভালো, কিন্তু তখন **কথা বলা** লাগে: "ভাত শেষ!", "ছবি এখন!"। Microservice ঠিক তাই: কাজ ভাগ হয়, কথাবার্তার ঝামেলা বাড়ে।

## সহজ করে ভাবুন: নকশা

```mermaid
graph LR
    U["browser"] --> G["gateway (Caddy)"]
    G -- "/catalog" --> C["catalog (Node)"]
    G -- "/orders" --> O["orders (Python)"]
    O -- "দাম কত?" --> C
    O -- "রসিদ পাঠাও" --> Q["queue (Redis)"]
    Q --> W["worker (Python)"]
```

- **Gateway:** একমাত্র দরজা
- **সরাসরি কথা:** উত্তর এখনই লাগবে (দাম)
- **Queue:** পরে হলেও চলে (রসিদ), যে নেবে সে বন্ধ থাকলেও হারায় না

::: tip আগে ভাবুন
ছোট team-এ একটি app-ই (monolith) ভালো। ভাগ করুন যখন আলাদা team বা আলাদা চাপ আছে।
:::

## টার্মিনালে দেখি

### ১. Service-গুলো

```bash
mkdir market && cd market && mkdir catalog orders
cat > catalog/server.js <<'END'
import http from "node:http";
const prices = { tea: 15, biscuit: 10 };
const server = http.createServer((req, res) => {
  const name = req.url.split("/").pop();
  const found = name === "healthz" || name in prices;
  res.writeHead(found ? 200 : 404, { "Content-Type": "application/json" });
  res.end(JSON.stringify(found ? { name, price: prices[name] } : { error: "no such thing" }));
});
server.listen(8000);
process.on("SIGTERM", () => server.close(() => process.exit(0)));
END
echo '{ "name": "catalog", "type": "module", "private": true }' > catalog/package.json
cat > catalog/Dockerfile <<'END'
FROM node:26-alpine
WORKDIR /app
COPY package.json server.js ./
USER node
CMD ["node", "server.js"]
END

cat > orders/app.py <<'END'
import json, urllib.error, urllib.request
import redis
from flask import Flask, jsonify, request

app = Flask(__name__)
queue = redis.Redis(host="queue", decode_responses=True)


@app.post("/")
def order():
    item = request.get_json()["item"]
    try:
        with urllib.request.urlopen(f"http://catalog:8000/{item}", timeout=2) as answer:
            price = json.load(answer)["price"]
    except urllib.error.HTTPError:
        return jsonify(error="we do not sell that"), 404
    except OSError:
        return jsonify(error="catalog is resting, try again"), 503
    number = queue.incr("order-number")
    queue.rpush("receipts", json.dumps({"order": number, "item": item, "price": price}))
    return jsonify(order=number, price=price), 201


@app.get("/healthz")
def health():
    return "ok"
END
cat > orders/worker.py <<'END'
import json
import redis

queue = redis.Redis(host="queue", decode_responses=True)
while True:
    _, job = queue.blpop("receipts")
    job = json.loads(job)
    print(f"receipt: order {job['order']}, {job['item']}, {job['price']} taka", flush=True)
END
printf 'flask==3.1.3\ngunicorn==27.0.1\nredis==8.2.1\n' > orders/requirements.txt
cat > orders/Dockerfile <<'END'
FROM python:3.14-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -q --no-cache-dir --root-user-action=ignore -r requirements.txt
COPY *.py .
USER nobody
CMD ["gunicorn", "-b", "0.0.0.0:8000", "--worker-tmp-dir", "/dev/shm", "app:app"]
END
```

`orders` আর `worker` একই image, শুধু কমান্ড আলাদা।

### ২. Gateway ও network

```bash
cat > Caddyfile <<'END'
:80 {
    handle_path /catalog/* {
        reverse_proxy catalog:8000
    }
    handle_path /orders/* {
        reverse_proxy orders:8000
    }
    handle {
        respond "market" 200
    }
}
END
cat > compose.yaml <<'END'
x-small: &small
  restart: unless-stopped
  mem_limit: 128m
services:
  gateway:
    <<: *small
    image: caddy:2.11-alpine
    ports: ["8080:80"]
    volumes: ["./Caddyfile:/etc/caddy/Caddyfile:ro"]
    networks: [front]
  catalog:
    <<: *small
    build: ./catalog
    image: market/catalog:${CATALOG_TAG:-dev}
    networks: [front, back]
    healthcheck: { test: ["CMD", "wget", "-q", "--spider", "http://127.0.0.1:8000/healthz"], interval: 5s, start_period: 15s, start_interval: 1s }
  orders:
    <<: *small
    build: ./orders
    image: market/orders:${ORDERS_TAG:-dev}
    networks: [front, back]
    depends_on: [queue]
    healthcheck: { test: ["CMD", "python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/healthz')"], interval: 5s, start_period: 15s, start_interval: 1s }
  worker:
    <<: *small
    image: market/orders:${ORDERS_TAG:-dev}
    command: ["python", "worker.py"]
    networks: [back]
    depends_on: [orders]
  queue:
    <<: *small
    image: redis:8.4-alpine
    command: ["redis-server", "--appendonly", "yes"]
    volumes: ["queue:/data"]
    networks: [back]
networks:
  front:
  back: { internal: true }
volumes:
  queue:
END
docker compose build && docker compose up -d --wait
curl -s localhost:8080/catalog/tea; echo
curl -s localhost:8080/orders/ --json '{"item":"tea"}'
curl -s localhost:8080/orders/ --json '{"item":"gold"}'
sleep 1; docker compose logs worker --no-log-prefix
```

```text [আউটপুট]
{"name":"tea","price":15}
{"order":1,"price":15}
{"error":"we do not sell that"}
receipt: order 1, tea, 15 taka
```

### ৩. একজন অসুস্থ হলে

```bash
docker compose stop worker
curl -s localhost:8080/orders/ --json '{"item":"biscuit"}'
docker compose start worker; sleep 2; docker compose logs worker --no-log-prefix | tail -1

docker compose stop catalog
curl -s localhost:8080/orders/ --json '{"item":"tea"}'
docker compose start catalog
```

```text [আউটপুট]
{"order":2,"price":10}
receipt: order 2, biscuit, 10 taka
{"error":"catalog is resting, try again"}
```

Worker বন্ধ থাকলেও order নেওয়া গেছে, রসিদ queue-তে অপেক্ষা করেছে। Catalog বন্ধে orders ভেঙে পড়েনি, ভদ্রভাবে জানিয়েছে। `timeout=2` না থাকলে সবাই মিলে আটকে যেত।

### ৪. শুধু একটি বদলানো

```bash
before=$(docker compose ps -q orders)
sed -i 's/tea: 15/tea: 18/' catalog/server.js
CATALOG_TAG=v2 docker compose build catalog
CATALOG_TAG=v2 docker compose up -d --wait --no-deps catalog
curl -s localhost:8080/catalog/tea; echo
[ "$before" = "$(docker compose ps -q orders)" ] && echo "orders was not touched"
```

```text [আউটপুট]
{"name":"tea","price":18}
orders was not touched
```

এটিই microservice-এর আসল লাভ।

### ৫. CI: যা বদলেছে, শুধু তা

`.github/workflows/release.yml`:

```yaml
name: release
on:
  push:
    branches: [main]
permissions:
  contents: read
  packages: write
jobs:
  image:
    strategy:
      matrix:
        service: [catalog, orders]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with: { fetch-depth: 2 }
      - id: changed
        run: git diff --quiet HEAD^ HEAD -- ${{ matrix.service }} || echo "yes=true" >> "$GITHUB_OUTPUT"
      - if: steps.changed.outputs.yes
        uses: docker/setup-buildx-action@v4
      - if: steps.changed.outputs.yes
        uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - if: steps.changed.outputs.yes
        uses: docker/build-push-action@v7
        with:
          context: ${{ matrix.service }}
          push: true
          tags: ghcr.io/${{ github.repository }}/${{ matrix.service }}:sha-${{ github.sha }}
          cache-from: type=gha,scope=${{ matrix.service }}
          cache-to: type=gha,mode=max,scope=${{ matrix.service }}
```

`HEAD^` শুধু শেষ commit দেখে, তাই PR **squash merge** করলে ঠিক কাজ করে। Deploy-এর ধাপ [CI/CD অধ্যায়ের](./cicd) মতোই, শুধু ওই service-এর tag বদলায়।

## বলুন তো, Timeout না দিলে?

`catalog` মরেনি, কিন্তু উত্তর দিতে ৬০ সেকেন্ড নিচ্ছে। `orders`-এ timeout নেই, worker ২টি। কী হবে?

::: details উত্তর দেখুন
দুটি order এলেই দুই worker-ই অপেক্ষায় আটকে। তৃতীয় জন, এমনকি `/healthz`-ও উত্তর পায় না। একজনের অসুখ সবার হয়। তাই প্রতিটি বাইরের কথায় timeout।
:::

## সাধারণ ভুল

**১. দুই service-এর এক database, একই table।** একজন table বদলালে অন্যজন ভাঙে। প্রত্যেকের নিজের ডেটা, কথা API দিয়ে।

**২. শুরুতেই ১২টি service।** আগে একটি। সীমানা পরিষ্কার হলে ভাগ।

**৩. Queue-র কাজ একবারই চলবে ভাবা।** মাঝে মরলে হারাতে বা দুবার চলতে পারে। কাজ এমন হোক যে দুবার করলেও ক্ষতি নেই, আর হারানো না চললে Redis Streams বা RabbitMQ।

## পাঁচ লাইনে সারাংশ

1. Gateway একমাত্র দরজা।
2. এখনই লাগলে HTTP, পরে চললে queue।
3. প্রতিটি কথায় timeout।
4. একটি বদলালে একটিই deploy।
5. ছোট team-এ monolith আগে।

## নিজেকে যাচাই করুন

**১. Service-দের মাঝে কে কী ডাকল বুঝব কীভাবে?**

::: details উত্তর
Gateway-তে একটি request id দিন, সবাই সেটি log-এ লিখুক ও পরের জনকে দিক। পরের ধাপ OpenTelemetry।
:::

**২. এক repository, না প্রতি service-এ একটি?**

::: details উত্তর
ছোট team-এ একটিতেই সহজ (monorepo), উপরের মতো।
:::

## হাতে-কলমে

`worker`-এর তিন কপি চালিয়ে প্রমাণ করুন ২০টি রসিদ একবার করেই হয়েছে।

::: details সমাধান
```bash
docker compose up -d --wait --scale worker=3
for i in $(seq 20); do curl -s -o /dev/null localhost:8080/orders/ --json '{"item":"biscuit"}'; done; sleep 2
docker compose logs worker --no-log-prefix | grep -o "order [0-9]*" | sort | uniq -d | wc -l
docker compose logs worker --no-log-prefix | grep -c "biscuit"
```

```text [আউটপুট]
0
21
```
শূন্যটি দুবার-হওয়া রসিদ। Biscuit-এর ২১টি: এই ২০টি, আর আগের ১টি।
:::

## রিভিশন

- কখন HTTP, কখন queue?
- একটি service অসুস্থ হলে বাকিদের বাঁচায় কী?
- কখন microservice করবেন **না**?
