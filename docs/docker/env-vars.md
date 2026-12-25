# ৭. Environment Variable: একই image, আলাদা setting

> **এই অধ্যায় শেষে পারবেন:** Image না বদলে বাইরে থেকে setting দিতে, আর গোপন তথ্যে কোথায় সাবধান হবেন জানতে।
>
> **আগে জানা দরকার:** [docker run](./containers)

## গল্প দিয়ে শুরু

একই রেসিপির চা, কেউ চায় চিনি ছাড়া, কেউ দুই চামচ। প্রতিজনের জন্য কি আলাদা রেসিপি ছাপাবেন? না, order-এর সময় বলে দিলেই হয়। Image-ও এক, শুধু চালানোর সময় বলে দিন: কোন database, কোন ভাষা, debug চলবে কি না।

## সহজ করে ভাবুন: চিরকুট

Environment variable হলো container-এর হাতে দেওয়া চিরকুট: `নাম=মান`। App চালু হয়ে পড়ে নেয়। Laptop, test server, আসল server: image এক, **চিরকুট আলাদা**।

## টার্মিনালে দেখি

### ১. `-e` দিয়ে

```bash
docker run --rm -e SUGAR=2 -e CUP=big alpine:3.24 sh -c 'echo "tea with $SUGAR spoons in a $CUP cup"'
docker run --rm alpine:3.24 env
```

```text [আউটপুট]
tea with 2 spoons in a big cup
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
HOSTNAME=3c25d1bab4d4
HOME=/root
```

দ্বিতীয়টি দেখায় কিছু না দিলেও কী থাকে।

### ২. App কীভাবে পড়ে

```bash
cat > shop.py <<'END'
import os
currency = os.environ.get("CURRENCY", "BDT")
debug = os.environ.get("DEBUG", "false").lower() == "true"
print(f"currency={currency} debug={debug}")
END
docker run --rm -v "$PWD":/app python:3.14-slim python /app/shop.py
docker run --rm -v "$PWD":/app -e CURRENCY=USD -e DEBUG=true python:3.14-slim python /app/shop.py
```

```text [আউটপুট]
currency=BDT debug=False
currency=USD debug=True
```

মান **সবসময় লেখা (string)**। `DEBUG=false` Python-এ `"false"`, আর `if "false":` সত্যি! তাই মিলিয়ে দেখতে হয়।

### ৩. অনেকগুলো হলে ফাইল

```bash
cat > shop.env <<'END'
# production settings
CURRENCY=BDT
DEBUG=false
GREETING=Welcome to the shop
END
docker run --rm --env-file shop.env alpine:3.24 sh -c 'echo "$GREETING ($CURRENCY)"'
docker run --rm --env-file shop.env -e CURRENCY=USD alpine:3.24 sh -c 'echo "$GREETING ($CURRENCY)"'
```

```text [আউটপুট]
Welcome to the shop (BDT)
Welcome to the shop (USD)
```

দুটিতেই থাকলে `-e` জেতে। আর `--env-file`-এ quote **দেবেন না**, quote-ও মানের অংশ হয়ে যায়:

```bash
echo 'NAME="Rina"' > quoted.env
docker run --rm --env-file quoted.env alpine:3.24 sh -c 'echo "$NAME"'
```

```text [আউটপুট]
"Rina"
```

(Compose-এর `.env` আবার quote বোঝে। এই ছোট অমিলে অনেকে ভোগে।)

### ৪. Database চালু, শুধু চিরকুটে

```bash
docker run -d --name db -e POSTGRES_USER=rina -e POSTGRES_PASSWORD=demo -e POSTGRES_DB=shop postgres:18-alpine > /dev/null
until docker exec db pg_isready -q -h localhost -U rina; do sleep 1; done
docker exec db psql -U rina -d shop -Atc "select 'connected to ' || current_database()"
docker run --rm postgres:18-alpine 2>&1 | head -2
```

```text [আউটপুট]
connected to shop
Error: Database is uninitialized and superuser password is not specified.
       You must specify POSTGRES_PASSWORD to a non-empty value for the
```

Password না দিলে নিজেই থেমে বলে দেয় কী চাই। কোন image কোন চিরকুট বোঝে, তা Docker Hub-এ তার পাতায় লেখা।

### ৫. গোপন তথ্য কিন্তু লুকানো থাকে না

```bash
docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' db | grep PASSWORD
docker exec db env | grep PASSWORD
```

```text [আউটপুট]
POSTGRES_PASSWORD=demo
POSTGRES_PASSWORD=demo
```

যে কেউ `docker` চালাতে পারলে পড়তে পারে, আর error-এর রিপোর্টেও চলে যায়। শেখার জন্য ঠিক আছে, আসল কাজে [Secrets](./secrets)। আর `.env` ফাইল কখনো [Git](/git/gitignore)-এ বা image-এ নয়।

## বলুন তো, কী ছাপবে?

```bash
NAME=Rina
docker run --rm -e NAME=Karim alpine:3.24 echo "Hello $NAME"
```

::: details উত্তর দেখুন
```text [আউটপুট]
Hello Rina
```

`Hello Rina`! ডাবল quote-এ `$NAME` বদলে গেছে **আপনার shell-এ**, container-এ যাওয়ার আগেই। ভেতরের মান চাইলে: `sh -c 'echo "Hello $NAME"'`, বাইরে একক quote।
:::

## সাধারণ ভুল

**১. `if os.environ["DEBUG"]:`।** `"false"`-ও সত্যি ধরা হয়। `== "true"` দিয়ে মেলান।

**২. Dockerfile-এ `ENV PASSWORD=...`।** Image-এর গায়ে চিরদিনের জন্য লেখা, যে নামাবে সে-ই পাবে।

**৩. চলন্ত container-এ মান বদলাতে চাওয়া।** শুরুতে একবারই পড়ে। মুছে নতুন করে চালান।

## পাঁচ লাইনে সারাংশ

1. একই image, আলাদা চিরকুট।
2. `-e NAME=মান` বা `--env-file`।
3. `-e` ফাইলের উপরে জেতে।
4. মান সবসময় string।
5. Password এতে লুকানো থাকে না।

## নিজেকে যাচাই করুন

**১. শুধু `-e HOME` (মান ছাড়া) লিখলে?**

::: details উত্তর
আপনার shell-এ থাকা `HOME`-এর মানটিই ভেতরে যায়।
:::

**২. কোন জিনিস image-এ, কোনটি চিরকুটে?**

::: details উত্তর
কোড ও library image-এ। যা জায়গাভেদে বদলায় (ঠিকানা, password, ভাষা) তা চিরকুটে।
:::

## হাতে-কলমে

একটি container চালান, `APP_NAME` না দিলে যা থেমে বলে "APP_NAME is required"। Shell-এর `${NAME:?message}` ব্যবহার করুন।

::: details সমাধান
```bash
docker run --rm alpine:3.24 sh -c ': ${APP_NAME:?is required}; echo "starting $APP_NAME"'; echo "exit code $?"
docker run --rm -e APP_NAME=shop alpine:3.24 sh -c ': ${APP_NAME:?is required}; echo "starting $APP_NAME"'
```

```text [আউটপুট]
sh: APP_NAME: is required
exit code 2
starting shop
```
শুরুতেই থেমে যাওয়া মাঝপথে অদ্ভুত ভুলের চেয়ে অনেক ভালো।
:::

## রিভিশন

- Image আর চিরকুট: কোনটিতে কী থাকবে?
- `"false"` নিয়ে ফাঁদটি কী?
- Password `-e`-তে দিলে কে কে দেখতে পায়?
