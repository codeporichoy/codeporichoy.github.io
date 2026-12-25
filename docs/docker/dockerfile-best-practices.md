# ১৬. ভালো Dockerfile: তৈরি ছক ও Checklist

> **এই অধ্যায় শেষে পারবেন:** Python, Node ও Java-র জন্য production-যোগ্য Dockerfile লিখতে, আর ভুল নিজে থেকে ধরাতে।
>
> **আগে জানা দরকার:** [Cache](./cache-optimization), [Multi-stage](./multi-stage-builds)

## গল্প দিয়ে শুরু

রেসিপি জানা এক কথা, রোজ একই মানের রান্না আরেক কথা। হোটেলে তাই রান্নাঘরের দেয়ালে একটি তালিকা ঝোলে: হাত ধোয়া, তারিখ লেখা, ঢাকনা দেওয়া। ভালো রাঁধুনিও প্রতিদিন তা মেলান। এই অধ্যায় সেই দেয়ালের তালিকা।

## সহজ করে ভাবুন: দশটি প্রশ্ন

| # | নিজেকে জিজ্ঞেস করুন | অধ্যায় |
| --- | --- | --- |
| ১ | Version লেখা, `latest` নয়? | [Image](./images) |
| ২ | `-slim` বা ছোট base? | [ছোট Image](./image-optimization) |
| ৩ | Dependency আগে, কোড পরে? | [Cache](./cache-optimization) |
| ৪ | `.dockerignore` আছে? | [.dockerignore](./dockerignore) |
| ৫ | Build-এর হাতিয়ার বাদ পড়েছে? | [Multi-stage](./multi-stage-builds) |
| ৬ | **root নয়** এমন user? | [Security](./security-basics) |
| ৭ | কোনো password ভেতরে নেই? | [Secrets](./secrets) |
| ৮ | `CMD ["...", "..."]` বন্ধনীতে? | [নির্দেশ](./dockerfile-instructions) |
| ৯ | App stdout-এ লেখে? | [Logs](./container-logs) |
| ১০ | একটি container, একটি কাজ? | [Compose](./docker-compose-intro) |

## টার্মিনালে দেখি

### ১. Python (Flask, Django, FastAPI)

```bash
mkdir py && cd py && printf 'flask==3.1.2\ngunicorn==23.0.0\n' > requirements.txt
printf 'from flask import Flask\napp = Flask(__name__)\n\n@app.get("/")\ndef home():\n    return "ok\\n"\n' > app.py
printf '.git\n.env\n__pycache__\n' > .dockerignore
cat > Dockerfile <<'END'
# syntax=docker/dockerfile:1
FROM python:3.14-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
RUN useradd --system --uid 10001 app
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip pip install -q -r requirements.txt
COPY . .
USER app
EXPOSE 8000
CMD ["gunicorn", "--bind", "0.0.0.0:8000", "--workers", "2", "app:app"]
END
docker build -q -t py . > /dev/null && docker run -d --name py -p 8000:8000 py > /dev/null
until curl -sf localhost:8000; do sleep 0.5; done
docker exec py id -un
start=$(date +%s); docker stop py > /dev/null; [ $(($(date +%s) - start)) -lt 5 ] && echo "stops cleanly"
```

```text [আউটপুট]
ok
app
stops cleanly
```

`PYTHONUNBUFFERED=1` না দিলে `print`-এর লেখা `docker logs`-এ দেরিতে আসে। আর Flask-এর নিজের `flask run` শুধু development-এর জন্য, আসল কাজে `gunicorn`-এর মতো server।

### ২. Node.js

```dockerfile
# syntax=docker/dockerfile:1
FROM node:26-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev
COPY . .
USER node
EXPOSE 3000
CMD ["node", "server.js"]
```

`node` নামের user image-এই আছে। `CMD ["npm", "start"]` নয়, `npm` মাঝে বসে থামার সংকেতে ঝামেলা করতে পারে।

### ৩. Java (Spring Boot)

```dockerfile
# syntax=docker/dockerfile:1
FROM eclipse-temurin:25-jdk-noble AS build
WORKDIR /src
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN --mount=type=cache,target=/root/.m2 ./mvnw -q dependency:go-offline
COPY src src
RUN --mount=type=cache,target=/root/.m2 ./mvnw -q package -DskipTests

FROM eclipse-temurin:25-jre-noble
WORKDIR /app
RUN useradd --system --uid 10001 app
COPY --from=build /src/target/*.jar app.jar
USER app
CMD ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
```

`MaxRAMPercentage` Java-কে বলে container-এর [memory-সীমার](./resource-management) কত ভাগ নেবে।

### ৪. ভুল নিজে ধরানো

Docker-এর নিজের পরীক্ষক, image না বানিয়েই:

```bash
cd ~ && mkdir messy && cd messy && echo x > app.py
cat > Dockerfile <<'END'
FROM python:3.14-slim as base
MAINTAINER rina
ENV API_KEY=demo
WORKDIR app
CMD python app.py
END
docker build --check . 2>&1 | grep -oE "^WARNING: [A-Za-z]+" | sort
```

```text [আউটপুট]
WARNING: FromAsCasing
WARNING: JSONArgsRecommended
WARNING: MaintainerDeprecated
WARNING: SecretsUsedInArgOrEnv
WARNING: WorkdirRelativePath
```

আরও কড়া চাইলে [`hadolint`](https://github.com/hadolint/hadolint), `RUN`-এর ভেতরের shell-ও দেখে:

```bash
printf 'FROM debian:latest\nRUN apt-get install curl\n' > Dockerfile
docker run --rm -i hadolint/hadolint:v2.17.0-alpine hadolint --no-color - < Dockerfile | cut -c1-90
```

```text [আউটপুট]
-:1 DL3007 warning: Using latest is prone to errors if the image will ever update. Pin the
-:2 DL3008 warning: Pin versions in apt get install. Instead of `apt-get install <package>
-:2 DL3015 info: Avoid additional packages by specifying `--no-install-recommends`
-:2 DL3014 warning: Use the `-y` switch to avoid manual input `apt-get -y install <package
```

দুটিই [CI](./cicd)-তে বসান, মানুষকে আর মনে করাতে হবে না।

### ৫. চালু হওয়ার আগে কিছু করতে হলে

Database migration-এর মতো কাজে একটি entrypoint script। শেষ লাইনটি জরুরি:

```bash
cd ~ && mkdir entry && cd entry
cat > entrypoint.sh <<'END'
#!/bin/sh
set -e
echo "preparing..."
exec "$@"
END
printf 'FROM alpine:3.24\nCOPY --chmod=755 entrypoint.sh /\nENTRYPOINT ["/entrypoint.sh"]\nCMD ["sleep", "60"]\n' > Dockerfile
docker build -q -t entry . > /dev/null && docker run -d --name entry entry > /dev/null && sleep 1
docker logs entry
docker exec entry ps -o pid,args | head -2
```

```text [আউটপুট]
preparing...
PID   COMMAND
    1 sleep 60
```

`exec "$@"` shell-কে সরিয়ে app-কে ১ নম্বর process বানায়, তাই থামার সংকেত সরাসরি পায়।

## বলুন তো, এই Dockerfile-এ কয়টি সমস্যা?

```dockerfile
FROM node
COPY . .
RUN npm install
CMD npm start
```

::: details উত্তর দেখুন
অন্তত ছয়টি: version নেই, `WORKDIR` নেই, কোড আগে কপি (cache নষ্ট), `npm ci`-র বদলে `npm install`, `USER` নেই (root), আর `CMD` বন্ধনী ছাড়া। চার লাইনে ছয় ভুল!
:::

## সাধারণ ভুল

**১. সব checklist প্রথম দিনেই।** আগে চলুক, তারপর একটি একটি করে। ১, ৪, ৬, ৭ সবার আগে।

**২. Container-এর ভেতরে `cron` + web + database।** একটি ভাঙলে সব। আলাদা container, [Compose](./docker-compose-intro) দিয়ে জোড়া।

**৩. Version একবার লিখে আর না দেখা।** পুরোনো হতে হতে নিরাপত্তার ফাঁক জমে। Dependabot বা Renovate নিজে PR দেয়।

## পাঁচ লাইনে সারাংশ

1. Version, slim, ক্রম, ignore, non-root।
2. `flask run` নয়, gunicorn; `npm start` নয়, `node`।
3. `docker build --check` ভুল ধরে।
4. Entrypoint-এর শেষে `exec "$@"`।
5. এক container, এক কাজ।

## নিজেকে যাচাই করুন

**১. `USER app`-এর পরে `apt-get install` চলে না কেন?**

::: details উত্তর
তখন আর root নেই। বসানোর কাজ `USER`-এর আগে।
:::

**২. `useradd`-এ `--uid` কেন দিলাম?**

::: details উত্তর
সংখ্যাটি স্থির থাকলে volume-এর ফাইলের মালিকানা মেলে, আর Kubernetes-ও নিশ্চিত হতে পারে যে root নয়।
:::

## হাতে-কলমে

উপরের `messy` Dockerfile-টি ঠিক করুন, যতক্ষণ না `--check` চুপ হয়।

::: details সমাধান
```bash
cd ~/messy
cat > Dockerfile <<'END'
FROM python:3.14-slim
LABEL org.opencontainers.image.authors="rina"
WORKDIR /app
COPY app.py .
USER nobody
CMD ["python", "app.py"]
END
docker build --check . 2>&1 | tail -1
```

```text [আউটপুট]
Check complete, no warnings found.
```
:::

## রিভিশন

- দশটি প্রশ্নের কতটি মনে আছে?
- `exec "$@"` কেন?
- কোন চারটি আগে ঠিক করবেন?
