# ৩. প্রথম Container: docker run

> **এই অধ্যায় শেষে পারবেন:** `docker run`-এর দরকারি flag দিয়ে website, shell আর এককালীন কাজ চালাতে।
>
> **আগে জানা দরকার:** [Docker বসানো](./installation)

## গল্প দিয়ে শুরু

রেস্তোরাঁয় তিনভাবে খাবার নেন। কখনো বসে, রাঁধুনির সাথে কথা বলতে বলতে। কখনো order দিয়ে নিজের কাজে চলে যান, খাবার হতে থাকে। কখনো এক কাপ চা, খেয়েই কাপটি ফেলে দেন। `docker run`-ও ঠিক এই তিনভাবে চলে।

## সহজ করে ভাবুন: তিন ভঙ্গি

| ভঙ্গি | Flag | কখন |
| --- | --- | --- |
| পেছনে চলুক | `-d` | website, database |
| সামনে বসে কথা | `-it` | shell, Python-এর `>>>` |
| কাজ শেষে মুছে যাক | `--rm` | এককালীন কাজ, পরীক্ষা |

## টার্মিনালে দেখি

### ১. পেছনে: একটি web server

```bash
docker run -d --name web -p 8080:80 nginx:1.30-alpine
docker ps
sleep 1
curl -s localhost:8080 | grep title
```

```text [আউটপুট]
a8dd2f49cd85fe191dbb7ccc6f9e7cb6651c6febcc9365dc7b07f0da985128a9
CONTAINER ID   IMAGE               COMMAND                  CREATED                  STATUS                  PORTS                                     NAMES
a8dd2f49cd85   nginx:1.30-alpine   "/docker-entrypoint.…"   Less than a second ago   Up Less than a second   0.0.0.0:8080->80/tcp, [::]:8080->80/tcp   web
<title>Welcome to nginx!</title>
```

Browser-এ `http://localhost:8080` খুললেই পাতা। অংশগুলো:

- `-d`: detached, টার্মিনাল ফেরত
- `--name web`: নিজের দেওয়া নাম, না দিলে মজার নাম হয় (`happy_turing`)
- `-p 8080:80`: [বাইরের port : ভেতরের port](./ports)
- `nginx:1.30-alpine`: image ও তার version (tag)

### ২. সামনে: ভেতরে ঢুকে দেখা

```bash [চালাবেন না]
docker run -it --rm alpine:3.24 sh
```

```text
/ # whoami
root
/ # ls
bin    dev    etc    home   lib    media  mnt    opt    proc   root ...
/ # exit
```

`-i` = আমার লেখা শোনো, `-t` = টার্মিনালের মতো দেখাও। দুটি প্রায় সবসময় একসাথে। `exit` দিলে shell শেষ, তাই container-ও শেষ।

### ৩. এককালীন কাজ

কিছু install না করেই অন্য কারও হাতিয়ার ব্যবহার:

```bash
docker run --rm python:3.14-slim python -c "print(2 ** 64)"
docker run --rm alpine:3.24 date -u -d @0 +%Y
echo "hello docker" | docker run -i --rm alpine:3.24 tr a-z A-Z
```

```text [আউটপুট]
18446744073709551616
1970
HELLO DOCKER
```

শেষটিতে শুধু `-i`, কারণ লেখা আসছে pipe থেকে, মানুষের হাত থেকে নয়।

### ৪. প্রধান কাজ শেষ, container শেষ

```bash
docker run -d --name quick alpine:3.24 echo "done" > /dev/null
sleep 1
docker ps --filter name=quick
docker ps -a --filter name=quick --format '{{.Names}}: {{.Status}}'
docker logs quick
```

```text [আউটপুট]
CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES
quick: Exited (0) 1 second ago
done
```

`docker ps`-এ নেই, কারণ সেটি শুধু **চলমান**গুলো দেখায়। `-a` দিলে থামাগুলোও। Container ততক্ষণই বাঁচে, যতক্ষণ তার প্রধান process বাঁচে। তাই `docker run -d alpine` দিলে সাথে সাথে থেমে যায়: করার মতো কিছু নেই।

### ৫. দেখা, থামানো, মোছা

```bash
docker stop web
docker start web
docker rm web
docker rm -f web quick
docker ps -aq | wc -l
```

```text [আউটপুট]
web
web
Error response from daemon: cannot remove container "web": container is running: stop the container before removing or force remove
web
quick
0
```

চলন্ত container মুছতে দেয় না, আগে `stop` বা জোর করে `rm -f`। পুরো জীবনচক্র [পরের অধ্যায়ে](./lifecycle)।

### ৬. Flag-এর ছোট খাতা

| Flag | কাজ | অধ্যায় |
| --- | --- | --- |
| `-p 8080:80` | port খোলা | [Port](./ports) |
| `-e NAME=x` | setting দেওয়া | [Env](./env-vars) |
| `-v data:/path` | ডেটা রাখা | [Volume](./volumes) |
| `--network net` | অন্যদের সাথে কথা | [Network](./networking) |
| `--restart unless-stopped` | পড়ে গেলে নিজে ওঠা | [জীবনচক্র](./lifecycle) |
| `-m 512m --cpus 1` | সীমা | [Resource](./resource-management) |
| `-w /app` | কোন folder-এ দাঁড়িয়ে | |

## বলুন তো, দ্বিতীয়টি কি চলবে?

```bash
docker run -d --name app nginx:1.30-alpine > /dev/null
docker stop app > /dev/null
docker run -d --name app nginx:1.30-alpine 2>&1 | grep -o "The container name.*in use"
```

::: details উত্তর দেখুন
```text [আউটপুট]
The container name "/app" is already in use
```

না। থামানো container-ও নাম ধরে রাখে। হয় `docker start app` (একই container আবার), নয় `docker rm app` দিয়ে নতুন।
:::

## সাধারণ ভুল

**১. প্রতিবার `docker run`।** প্রতিবার **নতুন** container হয়, পুরোনোগুলো জমে। আগেরটি চালাতে `docker start`।

**২. `--rm` ভুলে যাওয়া।** পরীক্ষার শত শত থামা container জমে যায়।

**৩. Tag না লেখা।** `nginx` মানে `nginx:latest`, আজ এক রকম, ছয় মাস পরে অন্য।

## পাঁচ লাইনে সারাংশ

1. `-d` পেছনে, `-it` সামনে, `--rm` কাজ শেষে মোছা।
2. Flag, তারপর image, তারপর কমান্ড।
3. প্রধান process শেষ মানে container শেষ।
4. `docker ps` চলমান, `-a` সব।
5. `run` নতুন বানায়, `start` পুরোনোটি চালায়।

## নিজেকে যাচাই করুন

**১. `Ctrl+C` দিলে সামনে চলা container-এর কী হয়?**

::: details উত্তর
থামার সংকেত যায়, সাধারণত থামে। না থামিয়ে বেরোতে `Ctrl+P`, `Ctrl+Q` (`-it` দিয়ে চালালে)।
:::

**২. `-d` দিয়ে চালানো container-এর লেখা দেখব কীভাবে?**

::: details উত্তর
`docker logs -f নাম`।
:::

## হাতে-কলমে

আপনার বর্তমান folder-এ Python না থাকলেও একটি `hello.py` চালান, container দিয়ে, কাজ শেষে যেন কিছু পড়ে না থাকে।

::: details সমাধান
```bash
docker rm -f app > /dev/null
echo 'import sys; print("hello from", sys.version.split()[0])' > hello.py
docker run --rm -v "$PWD":/app -w /app python:3.14-slim python hello.py
docker ps -aq | wc -l
```

```text [আউটপুট]
hello from 3.14.11
0
```
`-v` আপনার folder-টি ভেতরে দেখায়, [Bind Mount](./bind-mounts) অধ্যায়ে বিস্তারিত।
:::

## রিভিশন

- তিন ভঙ্গির তিন flag কী?
- `docker run -d alpine` সাথে সাথে থামে কেন?
- `run` আর `start`-এর পার্থক্য?
