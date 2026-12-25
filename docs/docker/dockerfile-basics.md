# ১০. Dockerfile: নিজের Image বানানো

> **এই অধ্যায় শেষে পারবেন:** একটি app-এর জন্য Dockerfile লিখে image বানাতে, চালাতে ও বদলাতে।
>
> **আগে জানা দরকার:** [Image-এর ভেতরে](./images)

## গল্প দিয়ে শুরু

মায়ের হাতের খিচুড়ি সবাই চায়, কিন্তু "আন্দাজমতো লবণ" দিয়ে কেউ রাঁধতে পারে না। একদিন ধাপে ধাপে লিখে ফেললেন: কোন হাঁড়ি, কতটুকু চাল, কোনটির পরে কোনটি। এখন যে কেউ, যেকোনো রান্নাঘরে, **হুবহু একই** খিচুড়ি পায়। সেই কাগজটিই Dockerfile।

## সহজ করে ভাবুন: রেসিপির ছয় লাইন

| লাইন | রেসিপিতে |
| --- | --- |
| `FROM` | কোন হাঁড়ি নিয়ে শুরু |
| `WORKDIR` | কোথায় দাঁড়িয়ে রাঁধব |
| `COPY` | বাজার থেকে জিনিস রান্নাঘরে |
| `RUN` | রান্না (image **বানানোর** সময়) |
| `EXPOSE` | "এই জানালা দিয়ে পরিবেশন" নোট |
| `CMD` | পাতে দেওয়ার সময় কী হবে (container **চলার** সময়) |

`RUN` আর `CMD` গুলিয়ে ফেলবেন না: একটি রান্নাঘরে, অন্যটি খাবার টেবিলে।

## টার্মিনালে দেখি

### ১. App আর Dockerfile

```bash
mkdir tea-shop && cd tea-shop
cat > app.py <<'END'
import os
from flask import Flask

app = Flask(__name__)

@app.get("/")
def home():
    return f"Tea is ready, {os.environ.get('CUSTOMER', 'friend')}!\n"
END
echo "flask==3.1.2" > requirements.txt

cat > Dockerfile <<'END'
FROM python:3.14-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 5000
CMD ["flask", "run", "--host", "0.0.0.0"]
END
ls
```

```text [আউটপুট]
Dockerfile
app.py
requirements.txt
```

### ২. বানানো ও চালানো

```bash
docker build -q -t tea-shop:1.0 . > /dev/null
docker images tea-shop --format '{{.Repository}}:{{.Tag}}'
docker run -d --name tea -p 5000:5000 -e CUSTOMER=Rina tea-shop:1.0 > /dev/null
until curl -sf localhost:5000; do sleep 0.5; done
```

```text [আউটপুট]
tea-shop:1.0
Tea is ready, Rina!
```

- `-t tea-shop:1.0`: নাম ও version
- `.`: **build context**, এই folder-এর ফাইলগুলোই build-এর হাতে থাকে

(`-q` দিলাম লেখা কমাতে। নিজে করলে বাদ দিন, তাহলে প্রতিটি ধাপ চোখে দেখবেন।)

```text
[+] Building 12.4s (10/10) FINISHED
 => [1/5] FROM docker.io/library/python:3.14-slim        0.0s
 => [2/5] WORKDIR /app                                   0.1s
 => [3/5] COPY requirements.txt .                        0.0s
 => [4/5] RUN pip install --no-cache-dir -r ...          9.8s
 => [5/5] COPY . .                                       0.0s
```

### ৩. কোড বদলালে

Container-এ কোড ঢুকেছে **build-এর সময়**। তাই ফাইল বদলালে আবার build, আবার run:

```bash
sed -i 's/Tea is ready/Hot tea is ready/' app.py
curl -s localhost:5000
docker build -q -t tea-shop:1.1 . > /dev/null
docker rm -f tea > /dev/null
docker run -d --name tea -p 5000:5000 tea-shop:1.1 > /dev/null
until curl -sf localhost:5000; do sleep 0.5; done
```

```text [আউটপুট]
Tea is ready, Rina!
Hot tea is ready, friend!
```

প্রথম `curl`-এ পুরোনো লেখা, এটাই স্বাভাবিক। কোড লেখার সময় প্রতিবার build এড়াতে [bind mount](./bind-mounts)।

### ৪. দ্বিতীয় build দ্রুত কেন?

```bash
touch new-file.txt
docker build --progress plain -t tea-shop:1.2 . 2>&1 | grep -B1 CACHED | grep -oE "\[[0-9]/[0-9]\].*|CACHED"
```

```text [আউটপুট]
[2/5] WORKDIR /app
CACHED
[3/5] COPY requirements.txt .
CACHED
[4/5] RUN pip install --no-cache-dir -r requirements.txt
CACHED
```

যা বদলায়নি তা **CACHED**, আবার করতে হয় না। এই জন্যই `requirements.txt` আলাদা করে আগে কপি করেছি: কোড বদলালেও `pip install` আবার চলে না। পুরো কৌশল [Cache অধ্যায়ে](./cache-optimization)।

### ৫. আরও দুই রকম build

```bash
docker build -q -f Dockerfile -t tea-shop:alt . > /dev/null && echo "built with an explicit file"
docker build -q --no-cache -t tea-shop:fresh . > /dev/null && echo "built without cache"
```

```text [আউটপুট]
built with an explicit file
built without cache
```

`-f` অন্য নামের Dockerfile-এর জন্য (`Dockerfile.dev`)। `--pull` দিলে `FROM`-এর নতুন version আছে কি না দেখে নেয়।

## বলুন তো, কী ছাপবে?

```bash
printf 'FROM alpine:3.24\nRUN echo "one"\nCMD ["echo", "two"]\nCMD ["echo", "three"]\n' > Dockerfile.quiz
docker build -q -f Dockerfile.quiz -t quiz . > /dev/null
docker run --rm quiz
```

::: details উত্তর দেখুন
```text [আউটপুট]
three
```

শুধু `three`। `one` ছাপা হয়েছিল **build-এর সময়**। আর একাধিক `CMD` থাকলে শেষটিই খাটে।
:::

## সাধারণ ভুল

**১. `RUN flask run`।** Build সেখানেই আটকে থাকে, কারণ server কখনো শেষ হয় না। চালানোর কমান্ড `CMD`-তে।

**২. `CMD flask run --host 0.0.0.0` (বন্ধনী ছাড়া)।** Shell-এর ভেতর দিয়ে চলে, `docker stop`-এর সংকেত app পায় না। `["...", "..."]` রূপ নিন।

**৩. `COPY ../shared .`।** Context-এর বাইরে যাওয়া যায় না। উপরের folder থেকে build করুন, `-f` দিয়ে Dockerfile দেখান।

## পাঁচ লাইনে সারাংশ

1. Dockerfile হলো image-এর রেসিপি।
2. `RUN` বানানোর সময়, `CMD` চলার সময়।
3. `docker build -t নাম:version .`
4. কোড বদলালে আবার build ও run।
5. আগে dependency, পরে কোড কপি।

## নিজেকে যাচাই করুন

**১. `Dockerfile`-এর নাম কি এটিই হতে হবে?**

::: details উত্তর
না, তবে এটি হলে `-f` লাগে না।
:::

**২. `WORKDIR /app` না থাকলে folder কে বানায়?**

::: details উত্তর
`WORKDIR` নিজেই বানায়। না লিখলে সব `/`-তে ছড়িয়ে পড়ে।
:::

## হাতে-কলমে

একটি image বানান, যা চালালে আপনার দেওয়া নামের একটি folder-এর ফাইল গোনে। `count.sh` কপি করে `CMD` দিয়ে চালান।

::: details সমাধান
```bash
cd ~ && mkdir counter && cd counter
echo 'echo "$(ls /data | wc -l) files"' > count.sh
printf 'FROM alpine:3.24\nCOPY count.sh /count.sh\nCMD ["sh", "/count.sh"]\n' > Dockerfile
docker build -q -t counter . > /dev/null
docker run --rm -v ~/tea-shop:/data counter
```

```text [আউটপুট]
5 files
```
:::

## রিভিশন

- রেসিপির ছয় লাইন কী কী?
- `RUN` আর `CMD` কখন চলে?
- `requirements.txt` আলাদা করে আগে কপি কেন?
