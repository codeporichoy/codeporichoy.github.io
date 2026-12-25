# 🛠 Part 7: Project ও Revision

এখন শুধু চালাতে নয়, **চালিয়ে রাখতে** পারেন।

## প্রজেক্ট: দুর্যোগের মহড়া

[Production](./production) অধ্যায়ের stack-টি (বা নিজের কোনো project) চালিয়ে ইচ্ছা করে পাঁচটি দুর্যোগ ঘটান, আর সময় মাপুন কত দ্রুত টের পান ও সারান:

1. App-কে ভেতর থেকে মেরে ফেলুন: নিজে ওঠে?
2. Database-এর container মুছুন: ডেটা থাকে?
3. ভাঙা version deploy করুন: আগেরটিতে ফেরে?
4. Memory-খেকো একটি container চালান: অন্যরা বাঁচে?
5. পুরো folder ও volume মুছে শুধু backup থেকে দাঁড় করান

::: details ১, ২ ও ৪-এর একটি ছোট মহড়া
```bash
mkdir drill && cd drill
cat > compose.yaml <<'END'
services:
  app:
    image: python:3.14-slim
    command: ["sh", "-c", "[ -e /tmp/die ] && rm /tmp/die; while [ ! -e /tmp/die ]; do sleep 0.2; done; exit 1"]
    restart: unless-stopped
    mem_limit: 64m
    memswap_limit: 64m
  cache:
    image: redis:8.4-alpine
    command: ["redis-server", "--appendonly", "yes"]
    restart: unless-stopped
    volumes: ["data:/data"]
volumes:
  data:
END
docker compose up -d && sleep 2
app() { docker inspect -f '{{.State.Status}}, restarts {{.RestartCount}}' drill-app-1; }

echo "1. crash";  docker compose exec app touch /tmp/die; sleep 3; app
echo "2. lost container"; docker compose exec cache redis-cli set order 17 > /dev/null
docker rm -f drill-cache-1 > /dev/null; docker compose up -d; sleep 2; docker compose exec cache redis-cli get order
echo "4. memory hog"; docker compose exec app python -c "bytearray(200_000_000)"; echo "hog exit $?"
docker compose exec cache redis-cli ping
docker compose down -v
```

```text [আউটপুট]
1. crash
running, restarts 1
2. lost container
17
4. memory hog
hog exit 137
PONG
```
:::

## মিশ্র প্রশ্ন

**১. Exit 137, `OOMKilled: true`।**

::: details উত্তর
Memory সীমা কম, বা app-এ memory leak। আগে মেপে দেখুন, তারপর বাড়ান। ([CPU ও Memory](./resource-management))
:::

**২. নতুন VPS পেলেন। Docker-এর প্রথম setting?**

::: details উত্তর
Log-এর সীমা (`daemon.json`), তারপর firewall ও SSH। ([Logs](./container-logs), [Production](./production))
:::

**৩. রাতে ৩০টি alert আসে, সবাই mute করে রেখেছে।**

::: details উত্তর
শুধু এখনই কিছু করতে হবে এমনগুলো রাখুন, `for:` বাড়ান। ([Monitoring](./monitoring))
:::

**৪. দূর থেকে Docker চালাতে ২৩৭৫ খুলব?**

::: details উত্তর
কখনো না, SSH context। ([দূরের Docker](./context))
:::

**৫. "no space left on device"।**

::: details উত্তর
`docker system df`, `docker builder prune`, আর log-এর ফাইল। Volume নয়। ([সমস্যা খোঁজা](./troubleshooting))
:::
