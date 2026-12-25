# ৬. Port: বাইরে থেকে দরজা খোলা

> **এই অধ্যায় শেষে পারবেন:** Container-এর service browser-এ খুলতে, আর কে কোথা থেকে ঢুকতে পারবে তা ঠিক করতে।
>
> **আগে জানা দরকার:** [docker run](./containers)

## গল্প দিয়ে শুরু

দালানের ফ্ল্যাটে দোকান খুলেছেন, ভেতরে সব সাজানো। কিন্তু রাস্তা থেকে কেউ ঢুকতে পারে না, কারণ **রাস্তার দিকে দরজাই নেই**। `-p` সেই দরজা। তবে সাবধান: দরজা খুললে রাস্তার সবাই ঢুকতে পারে, শুধু চেনা মানুষ নয়।

## সহজ করে ভাবুন: `বাইরে:ভেতরে`

```text
-p 8080:80
   │    └── container-এর ভেতরে app যে port-এ শোনে
   └─────── আপনার computer-এ যে port খুলবে
```

মনে রাখার উপায়: **বাম দিক আমার, ডান দিক container-এর**। Volume-এও একই ক্রম।

## টার্মিনালে দেখি

### ১. দরজা ছাড়া, দরজাসহ

```bash
docker run -d --name closed nginx:1.30-alpine > /dev/null
docker run -d --name open -p 8080:80 nginx:1.30-alpine > /dev/null
sleep 1
docker ps --format '{{.Names}}: {{.Ports}}'
curl -s localhost:80 > /dev/null || echo "port 80: nobody is there"
curl -s -o /dev/null -w 'port 8080: %{http_code}\n' localhost:8080
```

```text [আউটপুট]
open: 0.0.0.0:8080->80/tcp, [::]:8080->80/tcp
closed: 80/tcp
port 80: nobody is there
port 8080: 200
```

`closed`-এ লেখা `80/tcp`, তীর নেই: ভেতরে শুনছে, বাইরে দরজা নেই। `0.0.0.0:8080->80/tcp` মানে দরজা আছে।

### ২. একই image, দশ দরজা

```bash
for n in 1 2 3; do docker run -d --name shop$n -p 900$n:80 nginx:1.30-alpine > /dev/null; done
sleep 1
for n in 1 2 3; do curl -s -o /dev/null -w "900$n: %{http_code}\n" localhost:900$n; done
```

```text [আউটপুট]
9001: 200
9002: 200
9003: 200
```

ভেতরে সবাই ৮০-তে, ঝগড়া নেই, কারণ প্রতিটির নিজের network। ঝগড়া হয় শুধু **বাম দিকে**:

```bash
docker run -d --name clash -p 9001:80 nginx:1.30-alpine 2>&1 | grep -o "port is already allocated"
docker rm -f clash > /dev/null
```

```text [আউটপুট]
port is already allocated
```

### ৩. কে ঢুকতে পারবে?

| লেখা | কে ঢোকে |
| --- | --- |
| `-p 8080:80` | **সবাই**, একই WiFi বা internet থেকেও |
| `-p 127.0.0.1:8080:80` | শুধু এই computer |

```bash
docker run -d --name private -p 127.0.0.1:8081:80 nginx:1.30-alpine > /dev/null
docker port open
docker port private
```

```text [আউটপুট]
80/tcp -> 0.0.0.0:8080
80/tcp -> [::]:8080
80/tcp -> 127.0.0.1:8081
```

::: danger Firewall-কে পাশ কাটায়
Linux-এ Docker নিজে network-এর নিয়ম লেখে, তাই `ufw`-তে port বন্ধ থাকলেও `-p` দিয়ে খোলা port **বাইরে থেকে খোলা**। Database কখনো `-p 5432:5432` দিয়ে server-এ নয়। দরকার হলে `127.0.0.1:5432:5432`, আর সবচেয়ে ভালো দরজাই না খোলা, container-রা নিজেদের মধ্যে [network](./networking)-এ কথা বলুক।
:::

### ৪. আরও কিছু রূপ

```bash
docker run -d --name lucky -p 80 nginx:1.30-alpine > /dev/null
docker port lucky | head -1 | grep -qE "0.0.0.0:[0-9]{5}" && echo "Docker picked a free port"
docker run -d --name many -p 8443:443 -p 8053:53/udp nginx:1.30-alpine > /dev/null
docker port many | grep 0.0.0.0
```

```text [আউটপুট]
Docker picked a free port
53/udp -> 0.0.0.0:8053
443/tcp -> 0.0.0.0:8443
```

শুধু ভেতরের port দিলে (`-p 80`) বাইরেরটি Docker নিজে বাছে। Test-এ কাজের, port মারামারি হয় না।

### ৫. `EXPOSE` কিন্তু দরজা খোলে না

Dockerfile-এর `EXPOSE 80` শুধু একটি **নোট**: "এই image ৮০-তে শোনে"। দরজা খোলে `-p`।

## বলুন তো, Browser-এ খুলবে?

```bash
cat > app.py <<'END'
from http.server import HTTPServer, SimpleHTTPRequestHandler
HTTPServer(("127.0.0.1", 8000), SimpleHTTPRequestHandler).serve_forever()
END
docker run -d --name inner -p 8000:8000 -v "$PWD":/app -w /app python:3.14-slim python app.py > /dev/null
sleep 2
curl -s -m 3 localhost:8000 > /dev/null && echo "works" || echo "no answer"
```

::: details উত্তর দেখুন
```text [আউটপুট]
no answer
```

উত্তর নেই! App শুনছে `127.0.0.1`-এ, যা container-এর **ভেতরের** নিজের ঠিকানা। দরজা দিয়ে আসা অতিথি আসে বাইরের দিক থেকে। App-কে `0.0.0.0`-তে শোনান। "Port দিলাম, তবু খুলছে না"-র সবচেয়ে চেনা কারণ এটি।
:::

## সাধারণ ভুল

**১. `80:8080` উল্টো লেখা।** বাম আমার, ডান container-এর।

**২. App `localhost`-এ শোনা।** ভেতরে `0.0.0.0` চাই: Flask-এ `--host 0.0.0.0`, Vite-এ `--host`।

**৩. `port is already allocated`।** অন্য কিছু ওই port-এ আছে। `docker ps`-এ দেখুন, বা বাম দিকের সংখ্যা বদলান।

## পাঁচ লাইনে সারাংশ

1. `-p বাইরে:ভেতরে`।
2. একই ভেতরের port হাজার container-এ চলে।
3. `127.0.0.1:` দিলে শুধু এই computer।
4. Docker `ufw`-কে পাশ কাটায়।
5. App-কে `0.0.0.0`-তে শুনতে হবে।

## নিজেকে যাচাই করুন

**১. চলন্ত container-এ নতুন port যোগ করা যায়?**

::: details উত্তর
না। মুছে নতুন `-p` দিয়ে আবার চালাতে হয়। [Compose](./docker-compose-intro)-এ এটি এক লাইনের কাজ।
:::

**২. দুই container-এর মধ্যে কথা বলতে কি `-p` লাগে?**

::: details উত্তর
না। একই network-এ থাকলে নাম ধরে ভেতরের port-এই কথা হয়।
:::

## হাতে-কলমে

প্রশ্নের app-টি ঠিক করে চালান, শুধু আপনার computer থেকে, port 8001-এ।

::: details সমাধান
```bash
sed -i 's/127.0.0.1/0.0.0.0/' app.py
docker rm -f inner > /dev/null
docker run -d --name inner -p 127.0.0.1:8001:8000 -v "$PWD":/app -w /app python:3.14-slim python app.py > /dev/null
sleep 2
curl -s localhost:8001 | grep -o "app.py" | head -1
```

```text [আউটপুট]
app.py
```
:::

## রিভিশন

- `-p`-র কোন দিক কার?
- Database-এ `-p` দেওয়া কেন বিপদ?
- Port ঠিক, তবু খোলে না: প্রথম সন্দেহ কী?
