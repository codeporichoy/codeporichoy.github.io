# ১৩. Build দ্রুত করা: Cache ও BuildKit

> **এই অধ্যায় শেষে পারবেন:** ৫ মিনিটের build-কে ৫ সেকেন্ডে নামাতে, আর build-এ নিরাপদে গোপন তথ্য দিতে।
>
> **আগে জানা দরকার:** [Dockerfile](./dockerfile-basics), [.dockerignore](./dockerignore)

## গল্প দিয়ে শুরু

একটি লেখা বদলালেন, আর `npm install` আবার শুরু থেকে, চার মিনিট। দিনে ২০ বার। মাসে প্রায় ২৭ ঘণ্টা শুধু তাকিয়ে থাকা! অথচ Dockerfile-এর **দুটি লাইনের জায়গা বদলালেই** তা প্রায় শূন্য।

## সহজ করে ভাবুন: তাসের ঘর

Layer-গুলো তাসের ঘরের মতো, নিচ থেকে উপরে। মাঝের একটি তাস বদলালে **তার উপরের সব** আবার বসাতে হয়, নিচেরগুলো থাকে। তাই যা কম বদলায় তা নিচে (আগে), যা রোজ বদলায় তা উপরে (শেষে)।

```mermaid
graph BT
    A["FROM: মাসে একবার"] --> B["dependency: সপ্তাহে একবার"]
    B --> C["কোড: দিনে ৫০ বার"]
```

## টার্মিনালে দেখি

### ১. ক্রমের জাদু

```bash
mkdir app && cd app && echo "print('v1')" > app.py && echo "requests==2.32.5" > requirements.txt
cat > bad.Dockerfile <<'END'
FROM python:3.14-slim
WORKDIR /app
COPY . .
RUN pip install -q --no-cache-dir -r requirements.txt
END
cat > good.Dockerfile <<'END'
FROM python:3.14-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -q --no-cache-dir -r requirements.txt
COPY . .
END
docker build -q -f bad.Dockerfile -t bad . > /dev/null; docker build -q -f good.Dockerfile -t good . > /dev/null

echo "print('v2')" > app.py
pip_step() { docker build --progress plain -f $1 . 2>&1 | grep -A1 "RUN pip" | grep -q CACHED && echo "$1: pip skipped" || echo "$1: pip ran again"; }
pip_step bad.Dockerfile
pip_step good.Dockerfile
```

```text [আউটপুট]
bad.Dockerfile: pip ran again
good.Dockerfile: pip skipped
```

### ২. কখন cache ভাঙে

| নির্দেশ | ভাঙে যখন |
| --- | --- |
| `COPY`, `ADD` | ফাইলের **ভেতরের লেখা** বদলালে (শুধু তারিখ বদলালে নয়) |
| `RUN` | লাইনটির লেখা বদলালে। **ভেতরে কী হয় তা দেখে না!** |
| সব | আগের কোনো ধাপ ভাঙলে |

তাই `RUN apt-get update` একা থাকলে মাসখানেক পুরোনো তালিকাই cache-এ থেকে যায়।

### ৩. Cache mount: নামানো জিনিসের তাক

`requirements.txt`-এ একটি লাইন যোগ করলে পুরো `pip install` আবার নামায়। উপায়: নামানো ফাইলের একটি তাক, যা build-এর পরেও থাকে, কিন্তু **image-এ যায় না**:

```bash
cat > Dockerfile <<'END'
# syntax=docker/dockerfile:1
FROM python:3.14-slim
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip pip install -r requirements.txt
COPY . .
END
docker build -q -t cached . > /dev/null
echo "idna==3.10" >> requirements.txt
docker build --progress plain -t cached . 2>&1 | grep -oE "Using cached requests[^ ]*" | head -1
docker run --rm cached sh -c 'ls /root/.cache/pip 2> /dev/null | wc -l'
```

```text [আউটপুট]
Using cached requests-2.32.5-py3-none-any.whl.metadata
0
```

| হাতিয়ার | `target` |
| --- | --- |
| pip | `/root/.cache/pip` |
| npm | `/root/.npm` |
| Go | `/go/pkg/mod` ও `/root/.cache/go-build` |
| apt | `/var/cache/apt` ও `/var/lib/apt` (`sharing=locked`) |

### ৪. Build-এ গোপন তথ্য

Private package নামাতে token লাগে। `ARG` বা `COPY`-তে দিলে image-এ থেকে যায়। BuildKit-এর secret শুধু **ওই একটি `RUN`-এর সময়** একটি ফাইল হয়ে আসে:

```bash
printf "token-demo-123" > ~/token.txt
cat > Dockerfile <<'END'
# syntax=docker/dockerfile:1
FROM alpine:3.24
RUN --mount=type=secret,id=token sh -c 'echo "token has $(wc -c < /run/secrets/token) letters" > /used.txt'
CMD ["sh", "-c", "cat /used.txt; ls /run/secrets 2>/dev/null | wc -l"]
END
docker build -q --secret id=token,src=$HOME/token.txt -t private . > /dev/null
docker run --rm private
docker history --no-trunc private | grep -c "token-demo-123"
```

```text [আউটপুট]
token has 14 letters
0
0
```

SSH দিয়ে private Git repository আনতে একইভাবে `RUN --mount=type=ssh git clone ...`, আর `docker build --ssh default .`।

### ৫. একসাথে কয়েক ধাপ

BuildKit (এখনকার default builder) একে অন্যের উপর নির্ভর না করা [stage](./multi-stage-builds) পাশাপাশি চালায়, আর যেগুলো লাগবে না সেগুলো বাদ দেয়:

```bash
cat > Dockerfile <<'END'
FROM alpine:3.24 AS one
RUN sleep 3 && echo 1 > /1
FROM alpine:3.24 AS two
RUN sleep 3 && echo 2 > /2
FROM alpine:3.24 AS unused
RUN sleep 60
FROM alpine:3.24
COPY --from=one /1 /
COPY --from=two /2 /
END
start=$(date +%s); docker build -q . > /dev/null; took=$(($(date +%s) - start))
[ $took -lt 6 ] && echo "3 + 3 + 60 seconds of work took under 6"
```

```text [আউটপুট]
3 + 3 + 60 seconds of work took under 6
```

### ৬. CI-তে cache

CI প্রতিবার নতুন computer, cache নেই। তাই বাইরে রাখতে হয়:

```bash [চালাবেন না]
docker buildx build \
  --cache-from type=registry,ref=ghcr.io/nam/app:cache \
  --cache-to   type=registry,ref=ghcr.io/nam/app:cache,mode=max \
  -t ghcr.io/nam/app:1.0 --push .
```

GitHub Actions-এ `type=gha`, দেখুন [CI/CD](./cicd)।

## বলুন তো, `pip install` কি আবার চলবে?

`good.Dockerfile` দিয়ে build করা আছে। `requirements.txt`-এ শুধু একটি মন্তব্য (`# web`) যোগ করলেন।

::: details উত্তর দেখুন
হ্যাঁ। Docker মন্তব্য বোঝে না, দেখে ফাইলের লেখা বদলেছে। তাই `COPY requirements.txt` ভাঙে, তার উপরের সবও।
:::

## সাধারণ ভুল

**১. `COPY . .` সবার আগে।** একটি অক্ষর বদলালেও সব dependency আবার।

**২. `ARG VERSION` উপরে রাখা।** প্রতি build-এ মান বদলালে নিচের সব `RUN` আবার চলে। যত দেরিতে সম্ভব লিখুন।

**৩. `--no-cache` অভ্যাসে।** পুরো লাভ শেষ। শুধু সন্দেহ হলে, বা নিরাপত্তার update আনতে `--pull --no-cache`।

## পাঁচ লাইনে সারাংশ

1. তাসের ঘর: নিচেরটি বদলালে উপরের সব আবার।
2. কম বদলানো জিনিস আগে।
3. `--mount=type=cache` নামানো ফাইল ধরে রাখে।
4. `--mount=type=secret` গোপন তথ্য image-এ রাখে না।
5. CI-তে cache registry-তে রাখুন।

## নিজেকে যাচাই করুন

**১. `# syntax=docker/dockerfile:1` লাইনটি কী?**

::: details উত্তর
কোন Dockerfile-ভাষার version, নতুন সুবিধা পেতে। প্রথম লাইনে থাকতে হয়।
:::

**২. Build cache কোথায় জমে, কীভাবে মুছব?**

::: details উত্তর
`docker system df`-এ "Build Cache", মুছতে `docker builder prune`।
:::

## হাতে-কলমে

একটি Node app-এর Dockerfile লিখুন যেখানে কোড বদলালে `npm ci` আর চলবে না। প্রমাণও দিন।

::: details সমাধান
```bash
cd ~ && mkdir node-app && cd node-app
echo '{"name":"a","version":"1.0.0","dependencies":{"ms":"2.1.3"}}' > package.json
docker run --rm -v "$PWD":/a -w /a node:26-alpine npm install --package-lock-only --silent
echo 'console.log(require("ms")("2 days"))' > index.js && echo node_modules > .dockerignore
cat > Dockerfile <<'END'
FROM node:26-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --silent
COPY . .
CMD ["node", "index.js"]
END
docker build -q -t node-app . > /dev/null && docker run --rm node-app
echo 'console.log(require("ms")("1 week"))' > index.js
docker build --progress plain -t node-app . 2>&1 | grep -A1 "npm ci" | grep -o CACHED
docker run --rm node-app
```

```text [আউটপুট]
172800000
CACHED
604800000
```
:::

## রিভিশন

- তাসের ঘরের নিয়মটি কী?
- `RUN`-এর cache কখন ভাঙে, কখন ভাঙে না?
- Build-এ token কীভাবে দেবেন?
