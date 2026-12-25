# 🛠 Part 3: Project ও Revision

ডেটা টিকে থাকে, container-রা কথা বলে। এখন আসল app-এর সব অংশ আপনার হাতে।

## প্রজেক্ট: তিন container-এর দোকান, শুধু `docker run` দিয়ে

- `web` (Flask): দর্শক গোনে, শুধু এটির দরজা খোলা
- `cache` (Redis): গোনা রাখে, ডেটা volume-এ
- দুটি network: `front`, আর internet-হীন `back`
- Redis মুছে আবার চালালেও গোনা যেন ১ থেকে শুরু না হয়

::: details একটি সমাধান
```bash
mkdir counter && cd counter
cat > app.py <<'END'
import os
import redis
from flask import Flask

app = Flask(__name__)
store = redis.Redis(host=os.environ["REDIS_HOST"], socket_connect_timeout=2)

@app.get("/")
def home():
    return f"visitor number {store.incr('visits')}\n"
END
printf 'FROM python:3.14-slim\nRUN pip install -q --no-cache-dir flask==3.1.2 redis==7.0.1\nWORKDIR /app\nCOPY app.py .\nUSER nobody\nCMD ["flask", "run", "--host", "0.0.0.0"]\n' > Dockerfile
docker build -q -t counter . > /dev/null

docker network create front > /dev/null; docker network create --internal back > /dev/null
start_cache() { docker run -d --name cache --network back -v visits:/data redis:8.4-alpine redis-server --appendonly yes > /dev/null; }
start_cache
docker create --name web --network front -p 8080:5000 -e REDIS_HOST=cache counter > /dev/null
docker network connect back web && docker start web > /dev/null

until curl -sf localhost:8080; do sleep 0.5; done
curl -s localhost:8080
docker stop cache > /dev/null && docker rm cache > /dev/null && start_cache; sleep 2
curl -s localhost:8080
```

```text [আউটপুট]
visitor number 1
visitor number 2
visitor number 3
```
:::

এত কমান্ড মনে রাখা কষ্ট? পরের Part-এর [Compose](./docker-compose-intro) পুরোটাকে একটি ফাইল বানিয়ে দেয়।

## মিশ্র প্রশ্ন

**১. App থেকে `localhost:5432`, connection refused।**

::: details উত্তর
`localhost` মানে app-এর container নিজে। Database-এর নাম লিখুন। ([Network](./networking))
:::

**২. `-v data:/app` আর `-v ./data:/app`: পার্থক্য?**

::: details উত্তর
প্রথমটি `data` নামের volume, দ্বিতীয়টি আপনার folder-এর জানালা। ([Bind Mount](./bind-mounts))
:::

**৩. নতুন container-এ database খালি। কেন?**

::: details উত্তর
Volume দেওয়া হয়নি, বা ভুল folder-এ (Postgres 18-এ `/var/lib/postgresql`)। ([Volume](./volumes))
:::

**৪. Database-এর backup কি volume কপি করে?**

::: details উত্তর
চলন্ত অবস্থায় নয়, `pg_dump`। ([Volume](./volumes))
:::

**৫. App port 80-তে, `-p 8080:80`। পাশের container কোন port-এ ডাকবে?**

::: details উত্তর
৮০, ভেতরেরটি। ([Network](./networking))
:::
