# ১১. Dockerfile-এর সব নির্দেশ

> **এই অধ্যায় শেষে পারবেন:** `CMD` ও `ENTRYPOINT`, `ENV` ও `ARG`, `COPY` ও `ADD`-এর পার্থক্য বুঝে ঠিকটি নিতে।
>
> **আগে জানা দরকার:** [Dockerfile](./dockerfile-basics)

## গল্প দিয়ে শুরু

ছয় লাইনে অনেক দূর যাওয়া যায়। তারপর একদিন অন্যের Dockerfile খুলে দেখেন `ENTRYPOINT`, `ARG`, `SHELL`, `ONBUILD`, জোড়ায় জোড়ায় প্রায় একই জিনিস। কোনটি কখন? এই অধ্যায় সেই যমজদের আলাদা করে চেনায়।

## সহজ করে ভাবুন: যমজ চেনার খাতা

| যমজ | এক কথায় |
| --- | --- |
| `CMD` / `ENTRYPOINT` | বদলানো যায় এমন default / স্থায়ী প্রধান কাজ |
| `ARG` / `ENV` | শুধু বানানোর সময় / চলার সময়ও |
| `COPY` / `ADD` | সোজা কপি / কপি + জাদু (তাই এড়িয়ে চলুন) |
| `EXPOSE` / `-p` | নোট / আসল দরজা |

## টার্মিনালে দেখি

### ১. `CMD` আর `ENTRYPOINT`

```bash
printf 'FROM alpine:3.24\nCMD ["echo", "default words"]\n' | docker build -q -t with-cmd - > /dev/null
printf 'FROM alpine:3.24\nENTRYPOINT ["echo", "Rina says:"]\nCMD ["nothing"]\n' | docker build -q -t with-entry - > /dev/null

docker run --rm with-cmd
docker run --rm with-cmd date -u -d @0 +%Y
docker run --rm with-entry
docker run --rm with-entry good morning
```

```text [আউটপুট]
default words
1970
Rina says: nothing
Rina says: good morning
```

- `CMD` একা: image-এর নামের পরে কিছু লিখলে **পুরো বদলে যায়**
- `ENTRYPOINT` + `CMD`: যা লেখেন তা `ENTRYPOINT`-এর **পেছনে জোড়ে**, `CMD` হয় default

Image-টি যদি একটি হাতিয়ারের মতো হয় (`docker run mytool --help`), `ENTRYPOINT` নিন। সাধারণ app-এ `CMD`-ই যথেষ্ট। `ENTRYPOINT` বদলাতে: `docker run --entrypoint sh`।

### ২. বন্ধনী আছে, বন্ধনী নেই

```bash
printf 'FROM alpine:3.24\nCMD sleep 100\n' | docker build -q -t shell-form - > /dev/null
printf 'FROM alpine:3.24\nCMD ["sleep", "100"]\n' | docker build -q -t exec-form - > /dev/null
docker inspect -f '{{json .Config.Cmd}}' shell-form
docker inspect -f '{{json .Config.Cmd}}' exec-form
```

```text [আউটপুট]
["/bin/sh","-c","sleep 100"]
["sleep","100"]
```

বন্ধনী ছাড়া লিখলে মাঝখানে একজন `sh` বসে, আর অনেক সময় `docker stop`-এর সংকেত app পর্যন্ত পৌঁছায় না। **`CMD` ও `ENTRYPOINT`-এ সবসময় বন্ধনী, double quote-সহ।** `RUN`-এ বন্ধনী ছাড়াই ঠিক আছে।

### ৩. `ARG` আর `ENV`

```bash
cat > Dockerfile <<'END'
ARG PY=3.14
FROM python:${PY}-slim
ARG VERSION=dev
ENV APP_VERSION=$VERSION
CMD ["sh", "-c", "echo app=$APP_VERSION arg=[$VERSION] $(python --version)"]
END
docker build -q -t shop . > /dev/null && docker run --rm shop
docker build -q --build-arg PY=3.13 --build-arg VERSION=2.1 -t shop . > /dev/null && docker run --rm shop
```

```text [আউটপুট]
app=dev arg=[] Python 3.14.11
app=2.1 arg=[] Python 3.13.18
```

`ARG` চলার সময় নেই (`arg=[]`), তাই মান রেখে দিতে `ENV`-তে তুলে নিলাম। আর `FROM`-এর আগের `ARG` শুধু `FROM`-এর জন্য, পরে লাগলে আবার `ARG` লিখতে হয়।

::: danger দুটির কোনোটিতেই password নয়
`ARG`-ও `docker history`-তে দেখা যায়। Build-এ গোপন কিছু লাগলে [`--mount=type=secret`](./cache-optimization)।
:::

### ৪. `COPY` আর `ADD`

```bash
mkdir -p site && echo "hi" > site/a.txt && tar czf site.tar.gz site
cat > Dockerfile <<'END'
FROM alpine:3.24
COPY site.tar.gz /copied/
ADD site.tar.gz /added/
COPY --chown=nobody:nobody --chmod=640 site/ /site/
RUN ls /copied /added && stat -c '%A %U %n' /site/a.txt
END
docker build --progress plain --no-cache . 2>&1 | grep -E "^#[0-9]+ [0-9.]+ " | cut -d' ' -f3-
```

```text [আউটপুট]
/added:
site

/copied:
site.tar.gz
-rw-r----- nobody /site/a.txt
```

`ADD` নিজে থেকে `tar` খুলে ফেলে, URL-ও নামায়। চমক এড়াতে **নিয়ম: `COPY`**, আর শুধু tar খোলা বা checksum-সহ নামাতে `ADD`:

```text
ADD --checksum=sha256:24454f830cdb... https://example.com/tool.tar.gz /tmp/
```

### ৫. `RUN`: একসাথে, পরিষ্কার করে

```bash
cat > Dockerfile <<'END'
FROM python:3.14-slim
RUN <<EOF
set -e
apt-get update -qq
apt-get install -y -qq --no-install-recommends tree > /dev/null
rm -rf /var/lib/apt/lists/*
EOF
CMD ["tree", "--version"]
END
docker build -q -t with-tree . > /dev/null 2>&1 && docker run --rm with-tree | cut -d' ' -f1,2
```

```text [আউটপুট]
tree v2.2.1
```

`<<EOF` রূপে অনেক কমান্ড এক layer-এ, `&& \` ছাড়াই। `set -e` দিন, নইলে মাঝের ভুল চাপা পড়ে। `update` আর `install` **একই `RUN`-এ**, নইলে পুরোনো cache-এর তালিকায় package মেলে না।

### ৬. বাকিরা, এক সারিতে

| নির্দেশ | কাজ |
| --- | --- |
| `USER app` | এরপর থেকে root নয় ([Security](./security-basics)) |
| `HEALTHCHECK` | "বেঁচে আছ?" পরীক্ষা ([Health check](./healthchecks)) |
| `VOLUME /data` | এই folder-এর জন্য নিজে থেকে volume, সাধারণত নিজে লেখার দরকার নেই |
| `LABEL key=value` | তথ্যের চিরকুট |
| `STOPSIGNAL` | থামার সংকেত বদলানো |
| `SHELL` | `RUN`-এর shell বদলানো |
| `ONBUILD` | এই image থেকে **অন্য** image বানালে তখন চলবে, খুব কম লাগে |

`MAINTAINER` পুরোনো, `LABEL` নিন। `ENV নাম মান` (সমান চিহ্ন ছাড়া) রূপটিও বাতিলের পথে।

## বলুন তো, কী ছাপবে?

```bash
printf 'FROM alpine:3.24\nENTRYPOINT ["echo", "A"]\nCMD ["B"]\n' | docker build -q -t ab - > /dev/null
docker run --rm ab; docker run --rm ab C; docker run --rm --entrypoint echo ab D
```

::: details উত্তর দেখুন
```text [আউটপুট]
A B
A C
D
```

`A B`, `A C`, `D`। লেখা দিলে `CMD` বদলায়, `ENTRYPOINT` থাকে। আর `--entrypoint` দিলে `ENTRYPOINT` বদলায়, সাথে image-এর `CMD`-ও বাদ পড়ে।
:::

## সাধারণ ভুল

**১. `RUN cd /app` দিয়ে পরের লাইনে `/app` ভাবা।** প্রতি `RUN` নতুন shell। `WORKDIR` নিন।

**২. একক quote: `CMD ['python', 'app.py']`।** JSON-এ double quote লাগে। নইলে পুরোটা shell-এর লেখা ধরে, চলে না।

**৩. `RUN export NAME=x`।** পরের লাইনে নেই। `ENV`।

## পাঁচ লাইনে সারাংশ

1. `CMD` বদলানো যায়, `ENTRYPOINT` স্থায়ী।
2. বন্ধনী ও double quote-সহ লিখুন।
3. `ARG` বানানোর সময়, `ENV` চলার সময়ও।
4. `ADD` নয়, `COPY`।
5. `apt-get update` ও `install` এক `RUN`-এ।

## নিজেকে যাচাই করুন

**১. `docker run image arg`-এ `arg` কোথায় যায়?**

::: details উত্তর
`ENTRYPOINT` থাকলে তার পেছনে, না থাকলে `CMD`-র জায়গায় (কমান্ড হিসেবে)।
:::

**২. `-e` দিলে Dockerfile-এর `ENV`-এর কী হয়?**

::: details উত্তর
`-e` জেতে।
:::

## হাতে-কলমে

একটি "হাতিয়ার" image বানান: `docker run --rm upper hello world` লিখলে `HELLO WORLD` ছাপবে, আর কিছু না দিলে ব্যবহারের নিয়ম বলবে।

::: details সমাধান
```bash
cat > upper.sh <<'END'
#!/bin/sh
[ "$1" = "--help" ] && { echo "usage: docker run upper WORDS..."; exit; }
echo "$@" | tr a-z A-Z
END
printf 'FROM alpine:3.24\nCOPY --chmod=755 upper.sh /upper\nENTRYPOINT ["/upper"]\nCMD ["--help"]\n' > Dockerfile
docker build -q -t upper . > /dev/null
docker run --rm upper hello world
docker run --rm upper
```

```text [আউটপুট]
HELLO WORLD
usage: docker run upper WORDS...
```
:::

## রিভিশন

- `ENTRYPOINT` কখন নেবেন?
- বন্ধনী ছাড়া `CMD`-র বিপদ কী?
- `ARG`-এ password দিলে কে দেখে?
