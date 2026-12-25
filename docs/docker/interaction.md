# ৫. ভেতরে উঁকি: exec, logs, cp, inspect

> **এই অধ্যায় শেষে পারবেন:** চলন্ত container-এর ভেতরে কী হচ্ছে তা দেখতে, ফাইল আনা-নেওয়া করতে।
>
> **আগে জানা দরকার:** [জীবনচক্র](./lifecycle)

## গল্প দিয়ে শুরু

ডাক্তার রোগীকে কেটে দেখেন না প্রথমেই। আগে জিজ্ঞেস করেন কী হয়েছে, নাড়ি দেখেন, রিপোর্ট পড়েন। Container অসুস্থ হলেও তাই। চারটি যন্ত্র আছে, আর কোনটি আগে, সেটাই অভিজ্ঞতা।

## সহজ করে ভাবুন: ডাক্তারের ব্যাগ

| যন্ত্র | প্রশ্ন |
| --- | --- |
| `docker logs` | "কী হয়েছে বলুন তো?" **সবসময় আগে এটি** |
| `docker inspect` | রিপোর্ট: setting, IP, exit code |
| `docker stats`, `top` | নাড়ি: CPU, memory |
| `docker exec` | ভেতরে ঢুকে দেখা |

## টার্মিনালে দেখি

### ১. `logs`: যা বলছে

```bash
docker run -d --name web -p 8080:80 nginx:1.30-alpine > /dev/null
sleep 1
curl -s localhost:8080 > /dev/null; curl -s localhost:8080/missing > /dev/null
docker logs --tail 3 web 2> /dev/null
docker logs web 2>&1 | grep -c "error"
```

```text [আউটপুট]
172.18.0.1 - - [25/Dec/2026:16:05:41 +0000] "GET / HTTP/1.1" 200 896 "-" "curl/8.24.0" "-"
172.18.0.1 - - [25/Dec/2026:16:05:41 +0000] "GET /missing HTTP/1.1" 404 153 "-" "curl/8.24.0" "-"
1
```

| Flag | কাজ |
| --- | --- |
| `-f` | চলতে থাকা, `Ctrl+C`-তে বেরোন (container থামে না) |
| `--tail 50` | শেষ ৫০ লাইন |
| `--since 10m` | শেষ ১০ মিনিট |
| `-t` | সময়সহ |

Docker ধরে রাখে যা **stdout ও stderr**-এ যায়। App নিজের ফাইলে লিখলে এখানে কিছু আসবে না।

### ২. `exec`: ভেতরে একটি কমান্ড

```bash
docker exec web nginx -v
docker exec web cat /etc/hostname | wc -c
docker exec -u nginx web whoami
docker exec -w /etc/nginx web ls
```

```text [আউটপুট]
nginx version: nginx/1.30.9
13
nginx
conf.d
fastcgi.conf
fastcgi_params
mime.types
modules
nginx.conf
scgi_params
uwsgi_params
```

ঢুকে ঘুরে দেখতে `docker exec -it web sh` (`bash` অনেক ছোট image-এ নেই)। এখান থেকে `exit` দিলে container থামে না, কারণ এটি **বাড়তি** একটি process।

### ৩. `cp`: ফাইল আনা-নেওয়া

```bash
docker cp -q web:/usr/share/nginx/html/index.html page.html
sed -i 's/Welcome to nginx!/Hello from Rina/' page.html
docker cp -q page.html web:/usr/share/nginx/html/index.html
curl -s localhost:8080 | grep "<title>"
docker diff web | grep html
```

```text [আউটপুট]
<title>Hello from Rina</title>
C /usr/share/nginx/html
C /usr/share/nginx/html/index.html
```

`docker diff` বলে image-এর তুলনায় কী বদলেছে (`C` বদল, `A` নতুন, `D` মোছা)। মনে রাখুন এই বদল **অস্থায়ী**, container মুছলে শেষ।

### ৪. `inspect`: পুরো রিপোর্ট

`docker inspect web` কয়েকশো লাইনের JSON দেয়। দরকারিটুকু বেছে নিন:

```bash
docker inspect -f '{{.State.Status}} since {{.State.StartedAt}}' web
docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' web
docker inspect -f '{{.Config.Image}} runs {{json .Config.Cmd}}' web
docker inspect web | jq '.[0].HostConfig.RestartPolicy'
```

```text [আউটপুট]
running since 2026-12-25T16:05:40.84752778Z
172.18.0.2
nginx:1.30-alpine runs ["nginx","-g","daemon off;"]
{
  "Name": "no",
  "MaximumRetryCount": 0
}
```

### ৫. `top`, `stats`, `port`: নাড়ি

```bash
docker top web -o user,comm | head -2
docker stats --no-stream --format '{{.Name}}: cpu {{.CPUPerc}}, memory {{.MemUsage}}' web
docker port web
```

```text [আউটপুট]
Error response from daemon: Couldn't find PID field in ps output
web: cpu 0.00%, memory 10.66MiB / 14.43GiB
80/tcp -> 0.0.0.0:8080
80/tcp -> [::]:8080
```

`docker stats` একা দিলে চলতেই থাকে, দেখতে `htop`-এর মতো।

### ৬. ভেতরে `sh` নেই, `curl` নেই?

[ছোট image](./image-optimization)-এ প্রায়ই কিছুই থাকে না। তখন **পাশে** আরেকটি container বসিয়ে একই network-এ ঢুকুন:

```bash
docker run --rm --network container:web alpine:3.24 wget -qO- localhost:80 | grep "<title>"
docker run --rm --pid container:web alpine:3.24 ps | grep -c "nginx: worker"  > workers.txt
[ $(cat workers.txt) -ge 1 ] && echo "nginx workers are visible from next door"
```

```text [আউটপুট]
<title>Hello from Rina</title>
nginx workers are visible from next door
```

এই কৌশলটি [সমস্যা খোঁজা](./troubleshooting) অধ্যায়ে আরও কাজে লাগবে।

## বলুন তো, `logs`-এ কী আসবে?

```bash
docker run -d --name quiet alpine:3.24 sh -c 'echo "to screen"; echo "to file" > /app.log; sleep 60' > /dev/null
sleep 1
docker logs quiet
```

::: details উত্তর দেখুন
```text [আউটপুট]
to screen
```

শুধু `to screen`। ফাইলে লেখাটি Docker দেখে না, তা পেতে `docker exec quiet cat /app.log`। তাই container-এর app-কে সবসময় stdout-এ লিখতে দিন।
:::

## সাধারণ ভুল

**১. `exec` দিয়ে ঢুকে software বসানো।** পরের container-এ তা নেই। [Dockerfile](./dockerfile-basics)-এ লিখুন।

**২. `inspect`-এর ফল chat-এ দেওয়া।** তাতে environment-এর password-ও থাকে।

**৩. থামা container-এ `exec`।** কাজ করে না। `logs` আর `cp` অবশ্য থামা container-এও চলে।

## পাঁচ লাইনে সারাংশ

1. আগে `logs`, তারপর বাকি সব।
2. `exec -it নাম sh` ভেতরে নেয়।
3. `cp` দুই দিকেই ফাইল নেয়।
4. `inspect -f` দিয়ে দরকারিটুকু।
5. হাতিয়ার না থাকলে পাশে আরেকটি container।

## নিজেকে যাচাই করুন

**১. `docker attach` আর `docker exec` কি এক?**

::: details উত্তর
না। `attach` প্রধান process-এর সাথেই জোড়ে, `Ctrl+C` দিলে container থামতে পারে। `exec` আলাদা process।
:::

**২. Container চালুই হচ্ছে না, `exec` দেব কীভাবে?**

::: details উত্তর
`docker run -it --entrypoint sh image`, অর্থাৎ image-টি shell দিয়ে খুলে ভেতরে দেখুন।
:::

## হাতে-কলমে

চলন্ত nginx-এর config ফাইলটি বের করে আনুন, আর তাতে কোন port-এ শুনছে দেখুন, container-এ না ঢুকে।

::: details সমাধান
```bash
docker cp -q web:/etc/nginx/conf.d/default.conf .
grep -E "listen +[0-9]+" default.conf
```

```text [আউটপুট]
    listen       80;
```
:::

## রিভিশন

- কোন যন্ত্রটি সবার আগে?
- `exec` থেকে `exit` দিলে container থামে না কেন?
- App ফাইলে log লিখলে কী সমস্যা?
