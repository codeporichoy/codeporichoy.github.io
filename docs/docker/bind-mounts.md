# ১৮. Bind Mount: কোড বদলালেই দেখা যাক

> **এই অধ্যায় শেষে পারবেন:** নিজের folder container-এ দেখিয়ে build ছাড়াই কোড বদলে কাজ করতে, আর মালিকানার ঝামেলা সামলাতে।
>
> **আগে জানা দরকার:** [Volume](./volumes), [Dockerfile](./dockerfile-basics)

## গল্প দিয়ে শুরু

একটি শব্দ বদলাতে পুরো image আবার build, আবার run: প্রতিবার এক মিনিট, দিনে একশোবার। বিরক্ত হয়ে রিনা জিজ্ঞেস করল, "আমার folder-টাই ওকে দেখিয়ে দেওয়া যায় না?" যায়। একটি **জানালা** কেটে দিলেই হয়।

## সহজ করে ভাবুন: লকার নয়, জানালা

Volume হলো Docker-এর লকার। Bind mount হলো আপনার ঘরের দেয়ালে কাটা জানালা: ওপাশ থেকে container আপনার **আসল** ফাইলই দেখে। আপনি বদলালে সে সাথে সাথে দেখে, আর **সে বদলালে বা মুছলে আপনারটিও যায়**।

## টার্মিনালে দেখি

### ১. জানালা কাটা

```bash
mkdir site && echo "<h1>one</h1>" > site/index.html
docker run -d --name web -p 8080:80 -v "$PWD/site":/usr/share/nginx/html:ro nginx:1.30-alpine > /dev/null
sleep 1; curl -s localhost:8080
echo "<h1>two</h1>" > site/index.html
curl -s localhost:8080
```

```text [আউটপুট]
<h1>one</h1>
<h1>two</h1>
```

Build নেই, restart নেই। বাম দিকে `/` বা `.` দিয়ে শুরু হলে bind mount, শুধু নাম হলে [volume](./volumes)।

`:ro` মানে ভেতর থেকে শুধু পড়া যাবে:

```bash
docker exec web sh -c 'echo hacked > /usr/share/nginx/html/index.html'
```

```text [আউটপুট]
sh: can't create /usr/share/nginx/html/index.html: Read-only file system
```

### ২. কোড লেখার পরিবেশ

```bash
mkdir api && cd api
cat > app.py <<'END'
from flask import Flask
app = Flask(__name__)

@app.get("/")
def home():
    return "version 1\n"
END
printf 'FROM python:3.14-slim\nRUN pip install -q --no-cache-dir flask==3.1.2\nWORKDIR /app\nCOPY . .\nCMD ["flask", "run", "--host", "0.0.0.0"]\n' > Dockerfile
docker build -q -t api . > /dev/null

docker run -d --name dev -p 5000:5000 -v "$PWD":/app api flask run --host 0.0.0.0 --debug > /dev/null
until curl -sf localhost:5000; do sleep 0.5; done
sed -i 's/version 1/version 2/' app.py; sleep 3
curl -s localhost:5000
```

```text [আউটপুট]
version 1
version 2
```

একই image: development-এ জানালা + `--debug` (ফাইল বদলালে নিজে restart), production-এ জানালা ছাড়া, ভেতরে কপি করা কোড।

### ৩. `node_modules` হারিয়ে গেল!

জানালা image-এর folder-টি **ঢেকে দেয়**:

```bash
cd ~ && mkdir node-app && cd node-app && echo 'console.log(require("ms")("1h"))' > index.js
printf 'FROM node:26-alpine\nWORKDIR /app\nRUN npm install --silent ms@2.1.3\nCOPY . .\nCMD ["node", "index.js"]\n' > Dockerfile
docker build -q -t nodeapp . > /dev/null
docker run --rm nodeapp
docker run --rm -v "$PWD":/app nodeapp 2>&1 | grep "^Error"
docker run --rm -v "$PWD":/app -v /app/node_modules nodeapp
```

```text [আউটপুট]
3600000
Error: Cannot find module 'ms'
3600000
```

Image-এর `node_modules` আপনার খালি folder-এর নিচে চাপা পড়েছিল। শেষ কমান্ডে `/app/node_modules`-এ একটি নামহীন volume বসিয়ে সেটুকু বাঁচানো হলো।

### ৪. ফাইলের মালিক কে?

Linux-এ container-এর root মানে ফাইলেও root:

```bash
cd ~ && mkdir out && chown 1000:1000 out
docker run --rm -v "$PWD/out":/out alpine:3.24 touch /out/by-root
docker run --rm --user 1000:1000 -v "$PWD/out":/out alpine:3.24 touch /out/by-me
stat -c '%u %n' out/*
```

```text [আউটপুট]
1000 out/by-me
0 out/by-root
```

`by-root` ফাইলটি আপনি `sudo` ছাড়া মুছতে পারবেন না। তাই `--user "$(id -u):$(id -g)"` দিন। (Docker Desktop-এ এই ঝামেলা নিজে থেকেই সামলানো থাকে।)

### ৫. `--mount`: বানান ভুল ধরে

```bash
docker run --rm -v "$PWD/sitee":/x alpine:3.24 ls /x | wc -l
ls -d sitee
docker run --rm --mount type=bind,src="$PWD/typo",dst=/x alpine:3.24 ls /x 2>&1 | grep -o "bind source path does not exist"
```

```text [আউটপুট]
0
sitee
bind source path does not exist
```

`-v`-তে নাম ভুল হলে চুপচাপ একটি **খালি folder** বানিয়ে দেয়, আর আপনি ভাবেন ফাইল গেল কোথায়! `--mount` থামিয়ে জানায়।

### ৬. tmpfs: শুধু memory-তে

```bash
docker run --rm --tmpfs /secret:size=1m alpine:3.24 sh -c 'echo key > /secret/k; df /secret | tail -1 | cut -d" " -f1'
```

```text [আউটপুট]
tmpfs
```

Disk-এ কিছু লেখা হয় না, container থামলেই শেষ।

## বলুন তো, আপনার folder-এ কী থাকবে?

```bash
mkdir photos && touch photos/a.jpg photos/b.jpg
docker run --rm -v "$PWD/photos":/work alpine:3.24 sh -c 'rm /work/a.jpg'
ls photos
```

::: details উত্তর দেখুন
```text [আউটপুট]
b.jpg
```

শুধু `b.jpg`। জানালা দিয়ে যা মোছা হয়, তা **সত্যিই** মোছে, কোনো কপি নেই। পড়ার দরকার হলে সবসময় `:ro`।
:::

## সাধারণ ভুল

**১. `-v ./site:/x`-এর বদলে `-v site:/x`।** সামনে `./` না থাকলে সেটি volume-এর নাম। খালি পাতা দেখলে এটি দেখুন।

**২. Production-এ কোড bind mount।** Image আর একা যথেষ্ট থাকে না, server-এর folder-এ নির্ভর করে। `COPY` নিন।

**৩. `-v /:/host` বা `-v /var/run/docker.sock:...`।** পুরো computer-এর চাবি দেওয়া। দেখুন [Security](./security-basics)।

## পাঁচ লাইনে সারাংশ

1. Bind mount মানে আপনার folder-এর জানালা।
2. `/` বা `./` দিয়ে শুরু হলে জানালা, নাম হলে লকার।
3. ভেতরে মুছলে বাইরেও মোছে, তাই `:ro`।
4. জানালা image-এর folder ঢেকে দেয়।
5. Development-এ জানালা, production-এ `COPY`।

## নিজেকে যাচাই করুন

**১. macOS বা Windows-এ bind mount ধীর কেন?**

::: details উত্তর
ফাইল VM-এর সীমানা পেরোয়। Windows-এ project WSL-এর ভেতরে রাখুন। বা Compose-এর [`watch`](./docker-compose-advanced)। macOS-এ Desktop-এর setting-এ **VirtioFS** আছে কি না দেখুন।
:::

**২. একটি মাত্র ফাইল দেওয়া যায়?**

::: details উত্তর
যায়: `-v "$PWD/nginx.conf":/etc/nginx/nginx.conf:ro`। তবে কিছু editor ফাইল নতুন করে লেখে, তখন পুরোনোটিই দেখা যায়।
:::

## হাতে-কলমে

Python image দিয়ে নিজের folder-এর একটি CSV পড়ে যোগফল একটি নতুন ফাইলে লিখুন। ফাইলের মালিক যেন আপনি (1000) হন।

::: details সমাধান
```bash
mkdir report && printf 'item,price\ntea,15\nsamosa,10\n' > report/sales.csv && chown -R 1000:1000 report
cat > report/sum.py <<'END'
import csv
total = sum(int(row["price"]) for row in csv.DictReader(open("sales.csv")))
open("total.txt", "w").write(f"{total}\n")
END
docker run --rm --user 1000:1000 -v "$PWD/report":/work -w /work python:3.14-slim python sum.py
cat report/total.txt && stat -c %u report/total.txt
```

```text [আউটপুট]
25
1000
```
:::

## রিভিশন

- লকার আর জানালা: কোনটি কখন?
- `node_modules` কেন হারায়, কীভাবে বাঁচে?
- `-v`-র চেয়ে `--mount` কোথায় নিরাপদ?
