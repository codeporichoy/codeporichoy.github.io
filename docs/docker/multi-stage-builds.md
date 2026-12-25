# ১৪. Multi-stage Build: রান্নাঘর আলাদা, পরিবেশন আলাদা

> **এই অধ্যায় শেষে পারবেন:** Build-এর হাতিয়ার বাদ দিয়ে শুধু তৈরি জিনিসটুকু নিয়ে ছোট, নিরাপদ image বানাতে।
>
> **আগে জানা দরকার:** [Dockerfile](./dockerfile-basics), [Image-এর ভেতরে](./images)

## গল্প দিয়ে শুরু

রেস্তোরাঁয় বিরিয়ানি এলো, সাথে টেবিলে তুলে দিল হাঁড়ি, চুলা, পেঁয়াজের খোসা আর বটি। কেউ চায়? না, শুধু প্লেটটি চাই। অথচ অনেক image-এ ঠিক এই হয়: compiler, source code, test, সব সাথে যায়। খেতে লাগে না, জায়গা নেয়, আর **চোরের হাতে বটি তুলে দেয়**।

## সহজ করে ভাবুন: দুই ঘর, একটি জানালা

- **Builder stage:** রান্নাঘর, সব হাতিয়ার আছে
- **Final stage:** খাবার টেবিল, শুধু প্লেট
- `COPY --from=builder`: মাঝের জানালা, দিয়ে শুধু প্লেটটি যায়

রান্নাঘরটি শেষ image-এ **থাকেই না**।

## টার্মিনালে দেখি

### ১. Go: চমকে দেওয়ার মতো পার্থক্য

```bash
mkdir hello && cd hello
cat > main.go <<'END'
package main

import "fmt"

func main() { fmt.Println("hello from a tiny image") }
END
printf 'module hello\n\ngo 1.27\n' > go.mod

cat > one.Dockerfile <<'END'
FROM golang:1.27-alpine
WORKDIR /src
COPY . .
RUN go build -o /hello .
CMD ["/hello"]
END
cat > two.Dockerfile <<'END'
FROM golang:1.27-alpine AS builder
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /hello .

FROM scratch
COPY --from=builder /hello /hello
ENTRYPOINT ["/hello"]
END
docker build -q -f one.Dockerfile -t hello:one . > /dev/null
docker build -q -f two.Dockerfile -t hello:two . > /dev/null
docker run --rm hello:two
docker images hello --format '{{.Tag}}: {{.Size}}'
```

```text [আউটপুট]
hello from a tiny image
two: 2.22MB
one: 428MB
```

`scratch` মানে একদম খালি, কোনো OS-ও নেই। Go একটি একক ফাইল বানায়, তার আর কিছু লাগে না।

### ২. Node: build করে শুধু ফল নেওয়া

React, Vue, VitePress-এর মতো project-এ শেষ ফল কিছু HTML/JS ফাইল। চালাতে Node-ই লাগে না:

```bash
cd ~ && mkdir site && cd site
echo '{"name":"site","version":"1.0.0","scripts":{"build":"node build.js"}}' > package.json
echo 'const fs=require("fs"); fs.mkdirSync("dist",{recursive:true}); fs.writeFileSync("dist/index.html","<h1>Built by Node, served by nginx</h1>\n")' > build.js
cat > Dockerfile <<'END'
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install --silent
COPY . .
RUN npm run build

FROM nginx:1.30-alpine
COPY --from=build /app/dist /usr/share/nginx/html
END
docker build -q -t site . > /dev/null
docker run -d --name site -p 8080:80 site > /dev/null && sleep 1
curl -s localhost:8080
docker exec site sh -c 'which node || echo "no node in here"'
```

```text [আউটপুট]
<h1>Built by Node, served by nginx</h1>
no node in here
```

### ৩. Python: virtual environment তুলে আনা

```bash
cd ~ && mkdir api && cd api
echo "flask==3.1.2" > requirements.txt && echo 'import flask; print("flask is here")' > app.py
cat > Dockerfile <<'END'
FROM python:3.14 AS build
RUN python -m venv /venv
COPY requirements.txt .
RUN /venv/bin/pip install -q --no-cache-dir -r requirements.txt

FROM python:3.14-slim
COPY --from=build /venv /venv
ENV PATH=/venv/bin:$PATH
WORKDIR /app
COPY app.py .
CMD ["python", "app.py"]
END
docker build -q -t api . > /dev/null && docker run --rm api
docker run --rm api sh -c 'which gcc || echo "no compiler in here"'
```

```text [আউটপুট]
flask is here
no compiler in here
```

পুরো `python:3.14`-এ `gcc` আছে, তাই যে library compile করতে হয় তাও বসে। শেষ image-এ শুধু তৈরি `/venv`। দুই stage-এর Python **version একই** হতে হবে।

### ৪. মাঝের stage-এ থামা

এক Dockerfile-এ development, test আর production:

```bash
cat > Dockerfile <<'END'
FROM python:3.14-slim AS base
WORKDIR /app
COPY app.py .

FROM base AS test
RUN echo "assert 1 + 1 == 2; print('tests passed')" > test.py
CMD ["python", "test.py"]

FROM base AS production
CMD ["python", "-c", "print('production')"]
END
docker build -q --target test -t api:test . > /dev/null && docker run --rm api:test
docker build -q -t api:prod . > /dev/null && docker run --rm api:prod
docker run --rm api:prod ls
```

```text [আউটপুট]
tests passed
production
app.py
```

`--target` না দিলে শেষ stage। Test-এর জিনিস production-এ নেই।

### ৫. অন্য image থেকেও আনা যায়

```bash
printf 'FROM alpine:3.24\nCOPY --from=nginx:1.30-alpine /usr/share/nginx/html/index.html /page.html\nCMD ["grep", "<title>", "/page.html"]\n' | docker build -q -t borrow - > /dev/null
docker run --rm borrow
```

```text [আউটপুট]
<title>Welcome to nginx!</title>
```

## বলুন তো, শেষ image-এ কি password আছে?

```dockerfile
FROM alpine AS build
COPY secret.txt /
RUN ./make-app --key /secret.txt
FROM alpine
COPY --from=build /app /app
```

::: details উত্তর দেখুন
শেষ image-এ `secret.txt` নেই, শুধু `/app` এসেছে। তবু নিরাপদ নয়: build cache-এ রয়ে যায়, আর `/app`-এর ভেতরে ঢুকেও থাকতে পারে। [`--mount=type=secret`](./cache-optimization) নিন।
:::

## সাধারণ ভুল

**১. `COPY --from=build / /`।** পুরো রান্নাঘর চলে এলো। শুধু দরকারি folder আনুন।

**২. Alpine-এ build, Debian-এ চালানো।** দুটির মূল library আলাদা (musl ও glibc)। "not found" আসে, অথচ ফাইল আছে। একই পরিবারের image নিন।

**৩. Stage-এর নাম না দেওয়া (`--from=0`)।** মাঝে একটি stage যোগ হলে সংখ্যা সরে যায়। `AS build` লিখুন।

## পাঁচ লাইনে সারাংশ

1. রান্নাঘর এক stage, টেবিল আরেক stage।
2. `COPY --from=নাম` শুধু ফলটুকু আনে।
3. শেষ `FROM`-টিই image।
4. `--target` দিয়ে মাঝে থামা।
5. ছোট image: দ্রুত, আর চোরের হাতিয়ার কম।

## নিজেকে যাচাই করুন

**১. আগের stage-গুলো কি disk-এ জায়গা নেয়?**

::: details উত্তর
Build cache-এ থাকে, image-এ নয়। Registry-তে যায় না।
:::

**২. কখন এক stage-ই যথেষ্ট?**

::: details উত্তর
Compile নেই, বাড়তি হাতিয়ারও নেই, যেমন ছোট Python app `slim`-এ।
:::

## হাতে-কলমে

Java-র একটি ছোট program: `eclipse-temurin:25-jdk-noble`-এ compile, `25-jre-noble`-এ চালানো। Dockerfile-টি লিখুন।

::: details সমাধান
```dockerfile
FROM eclipse-temurin:25-jdk-noble AS build
WORKDIR /src
COPY Main.java .
RUN javac Main.java

FROM eclipse-temurin:25-jre-noble
WORKDIR /app
COPY --from=build /src/Main.class .
CMD ["java", "Main"]
```
JDK-তে compiler আছে, JRE-তে শুধু চালানোর অংশ।
:::

## রিভিশন

- দুই ঘর আর জানালার উপমাটি বলুন।
- `scratch` কী, কখন চলে?
- `--target` কোন কাজে লাগে?
