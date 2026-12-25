# ৪৫. Project: একটি Site, সামনে Proxy, পেছনে তিন কপি

> **এই অধ্যায় শেষে পারবেন:** নিজের site-এর image বানিয়ে, সামনে reverse proxy বসিয়ে, চাপ ভাগ করতে।
>
> **আগে জানা দরকার:** [Dockerfile](./dockerfile-basics), [Compose](./docker-compose-intro)

## গল্প দিয়ে শুরু

ব্যাংকে ঢুকলে দরজায় একজন জিজ্ঞেস করেন, "কী কাজ?" তারপর ফাঁকা counter-টি দেখিয়ে দেন। আপনি জানেনও না ভেতরে কয়টি counter। একটি বন্ধ হলেও লাইন থামে না। দরজার সেই মানুষটিই **reverse proxy**।

## সহজ করে ভাবুন: যা বানাব

```mermaid
graph LR
    B["browser"] -- ":8080" --> P["Caddy (proxy)"]
    P --> S1["site 1"]
    P --> S2["site 2"]
    P --> S3["site 3"]
```

শুধু proxy-র port খোলা। Site-গুলো ভেতরের network-এ।

## টার্মিনালে দেখি

### ১. Site ও তার image

```bash
mkdir portfolio && cd portfolio && mkdir site
cat > site/index.html <<'END'
<!doctype html>
<html lang="bn">
<head><meta charset="utf-8"><title>Rina</title><link rel="stylesheet" href="style.css"></head>
<body><h1>আমি রিনা</h1><p>আমি container ভালোবাসি।</p></body>
</html>
END
echo 'body { font-family: sans-serif; max-width: 40rem; margin: 3rem auto; }' > site/style.css
echo '<h1>পাতাটি নেই</h1>' > site/404.html

cat > nginx.conf <<'END'
server {
    listen 8080;
    root /usr/share/nginx/html;
    add_header X-Served-By $hostname always;
    error_page 404 /404.html;
    location ~* \.(css|js|png|webp)$ {
        expires 7d;
        add_header X-Served-By $hostname always;
    }
    location = /healthz { access_log off; return 200 "ok\n"; }
}
END

cat > Dockerfile <<'END'
FROM nginxinc/nginx-unprivileged:1.30-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY site/ /usr/share/nginx/html/
HEALTHCHECK --interval=5s --timeout=2s --start-interval=1s --start-period=10s \
  CMD wget -q --spider http://127.0.0.1:8080/healthz || exit 1
END
printf '.git\n*.md\n' > .dockerignore
docker build -q -t portfolio:1.0 . > /dev/null && docker run --rm portfolio:1.0 id -u
```

```text [আউটপুট]
101
```

`nginx-unprivileged` শুরু থেকেই [root নয়](./security-basics), তাই port ৮০৮০।

### ২. Proxy ও তিন কপি

```bash
cat > Caddyfile <<'END'
:80 {
    encode gzip
    reverse_proxy {
        dynamic a site 8080 {
            refresh 2s
        }
        lb_policy round_robin
        lb_try_duration 3s
        fail_duration 5s
    }
}
END
cat > compose.yaml <<'END'
services:
  proxy:
    image: caddy:2.11-alpine
    ports: ["8080:80"]
    volumes: ["./Caddyfile:/etc/caddy/Caddyfile:ro"]
    depends_on:
      site: { condition: service_healthy }
    restart: unless-stopped
  site:
    build: .
    image: portfolio:1.0
    read_only: true
    tmpfs: [/tmp]
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    deploy:
      replicas: 3
    restart: unless-stopped
END
docker compose up -d --wait
curl -s localhost:8080 | grep -o "<h1>.*</h1>"
curl -s localhost:8080/nothing
for i in $(seq 12); do curl -sI localhost:8080 | grep -i x-served-by; done | sort -u | wc -l
```

```text [আউটপুট]
<h1>আমি রিনা</h1>
<h1>পাতাটি নেই</h1>
3
```

১২টি অনুরোধে ৩টি আলাদা container উত্তর দিল। `dynamic a` প্রতি ২ সেকেন্ডে Docker-এর DNS-কে জিজ্ঞেস করে `site` নামে কে কে আছে।

### ৩. চলতে চলতে একটি থামানো

```bash
(for i in $(seq 60); do curl -s -o /dev/null -w "%{http_code}\n" localhost:8080; sleep 0.05; done) > codes.txt &
sleep 0.5; docker stop portfolio-site-2 > /dev/null; wait
sort codes.txt | uniq -c | awk '{print $2": "$1}'
```

```text [আউটপুট]
200: 60
```

দর্শক কিছুই টের পায়নি: nginx হাতের কাজ শেষ করে তবেই থামে, আর Caddy বাকি দুজনের কাছে পাঠায়। `docker kill` দিলে ঠিক সেই মুহূর্তের একটি-দুটি অনুরোধ `502` পেতে পারে, কারণ সে কাউকে কাজ শেষ করতে দেয় না।

### ৪. বাড়ানো, আর নতুন version

```bash
docker compose up -d --wait --scale site=5 && sleep 3
for i in $(seq 25); do curl -sI localhost:8080 | grep -i x-served-by; done | sort -u | wc -l
sed -i 's/ভালোবাসি/খুব ভালোবাসি/' site/index.html
docker compose up -d --build --wait && sleep 3
curl -s localhost:8080 | grep -o "<p>.*</p>"
```

```text [আউটপুট]
5
<p>আমি container খুব ভালোবাসি।</p>
```

### ৫. আসল server-এ

`Caddyfile`-এর `:80`-র জায়গায় `rina.example.com`, port `80:80` ও `443:443`, আর `/data`-র জন্য একটি volume। HTTPS certificate Caddy নিজে আনে। বাকিটা [Production](./production)-এ।

## বলুন তো, ভাগ হচ্ছে না কেন?

`site`-এ `ports: ["8081:8080"]` যোগ করে `replicas: 3` দিলেন। কী হবে?

::: details উত্তর দেখুন
প্রথমটি চলবে, দ্বিতীয়টি "port is already allocated"। এক port এক জনের। কপি বাড়াতে হলে port শুধু proxy-র, বাকিরা ভেতরে।
:::

## সাধারণ ভুল

**১. Session বা upload একটি কপির ভেতরে রাখা।** পরের অনুরোধ অন্য কপিতে যায়, সেখানে নেই। Session Redis-এ, ফাইল আলাদা জায়গায়।

**২. App-এ দর্শকের IP হিসেবে proxy-র IP লেখা।** `X-Forwarded-For` header পড়ুন, তবে শুধু নিজের proxy থেকে এলে।

**৩. `location`-এর ভেতরে `add_header` দিলে বাইরেরটি থাকে ভাবা।** nginx-এ থাকে না, আবার লিখতে হয়। উপরে তাই দুবার।

## পাঁচ লাইনে সারাংশ

1. Proxy একা বাইরে, বাকিরা ভেতরে।
2. Compose নিজে কপি বাড়ায়, proxy ভাগ করে।
3. Health check ছাড়া ভাগাভাগি অন্ধ।
4. কপির ভেতরে কিছু জমা নয়।
5. Domain লিখলে Caddy HTTPS আনে।

## নিজেকে যাচাই করুন

**১. nginx, Caddy, Traefik কোনটি proxy?**

::: details উত্তর
তিনটিই পারে। Caddy সবচেয়ে সহজ, Traefik Docker-এর label পড়ে নিজে জোড়ে, nginx সবচেয়ে চেনা।
:::

**২. Static site-এ সত্যিই Docker লাগে?**

::: details উত্তর
একা হলে না, GitHub Pages বা CDN সহজ ও সস্তা। অন্য service-এর সাথে থাকলে লাগে।
:::

## হাতে-কলমে

একই proxy-তে দ্বিতীয় একটি site যোগ করুন: `/blog/`-এ গেলে অন্য container।

::: details সমাধান
```bash
cat > Caddyfile <<'END'
:80 {
    handle_path /blog/* {
        reverse_proxy blog:80
    }
    handle {
        reverse_proxy site:8080
    }
}
END
mkdir blog && echo "<h1>Blog</h1>" > blog/index.html
cat > compose.override.yaml <<'END'
services:
  blog:
    image: nginx:1.30-alpine
    volumes: ["./blog:/usr/share/nginx/html:ro"]
END
docker compose up -d --wait && docker compose restart proxy && sleep 1
curl -s localhost:8080/blog/
curl -s localhost:8080/ | grep -o "<h1>.*</h1>"
```

```text [আউটপুট]
<h1>Blog</h1>
<h1>আমি রিনা</h1>
```
:::

## রিভিশন

- Reverse proxy কী কী কাজ করে?
- Port কেন শুধু proxy-র?
- কপি বাড়ালে session কোথায় রাখবেন?
