# ১৫. ছোট Image: Slim, Alpine, Distroless

> **এই অধ্যায় শেষে পারবেন:** নিজের app-এর জন্য সঠিক base image বেছে আকার আর ঝুঁকি দুটিই কমাতে।
>
> **আগে জানা দরকার:** [Multi-stage](./multi-stage-builds)

## গল্প দিয়ে শুরু

রিনার image ১.২ GB। Deploy-এ তিন মিনিট শুধু নামাতে, আর নিরাপত্তার scan বলছে শত শত সমস্যা, যার বেশিরভাগ এমন program-এর যা সে জীবনে ব্যবহারই করেনি। করিম একটি শব্দ যোগ করল, `slim`। ওজন নেমে এলো এক-পঞ্চমাংশে, সমস্যাও প্রায় তাই।

## সহজ করে ভাবুন: কোন বাসা ভাড়া নেবেন

| Base | কেমন বাসা | আকার (Python) |
| --- | --- | --- |
| পুরো (`python:3.14`) | বিশাল, সব আসবাবসহ | প্রায় ১ GB |
| **`-slim`** | ছিমছাম, দরকারিটুকু | প্রায় ১৮০ MB |
| `-alpine` | তাঁবু, আলাদা ধাঁচের | প্রায় ৭৫ MB |
| distroless | ঘর আছে, **দরজার হাতলও নেই** (shell নেই) | প্রায় ১০০ MB |
| `scratch` | খালি জমি | ০ |

## টার্মিনালে দেখি

### ১. মেপে দেখা

```bash
for tag in 3.14-slim 3.14-alpine; do
  echo "$tag: $(docker image inspect -f '{{.Size}}' python:$tag | awk '{printf "%d MB on disk", $1/1e6}')"
done
docker run --rm python:3.14-slim sh -c 'dpkg -l | grep -c "^ii"'
docker run --rm python:3.14-alpine sh -c 'apk info 2>/dev/null | wc -l'
```

```text [আউটপুট]
3.14-slim: 179 MB on disk
3.14-alpine: 73 MB on disk
87
30
```

Package যত কম, update-এর চিন্তা তত কম।

### ২. Alpine: ছোট, কিন্তু অন্য ধাঁচ

Alpine-এর package manager `apk`, shell `sh` (`bash` নেই), আর মূল library **musl**, যেখানে Debian ও Ubuntu-তে **glibc**।

```bash
docker run --rm alpine:3.24 sh -c 'apk add --no-cache -q jq && echo "{\"tea\": 15}" | jq .tea'
docker run --rm alpine:3.24 sh -c 'ls /lib | grep -o "ld-musl"'
docker run --rm python:3.14-slim sh -c 'ldd --version | head -1 | grep -o GLIBC'
```

```text [আউটপুট]
15
ld-musl
GLIBC
```

| Alpine নিন | Alpine নয় |
| --- | --- |
| nginx, redis, postgres-এর তৈরি image | Python-এ ভারী library (compile করতে হতে পারে) |
| Go, Rust-এর একক ফাইল | glibc চাওয়া বন্ধ-উৎস program |
| ছোট script-এর হাতিয়ার | team যদি পার্থক্যগুলো না জানে |

**দ্বিধা হলে `-slim`।**

### ৩. Distroless: চোরের জন্য কিছু নেই

Google-এর distroless image-এ ভাষা আর তার library আছে, shell-ও নেই, package manager-ও নেই:

```bash
mkdir app && cd app && echo 'import sys; print("running on", sys.version.split()[0])' > app.py
cat > Dockerfile <<'END'
FROM gcr.io/distroless/python3-debian13
COPY app.py /app.py
CMD ["/app.py"]
END
docker build -q -t bare . > /dev/null && docker run --rm bare
docker run --rm --entrypoint sh bare 2>&1 | grep -o "executable file not found.*"
```

```text [আউটপুট]
running on 3.13.5
executable file not found in $PATH
```

কেউ app-এর ফাঁক দিয়ে ঢুকলেও চালানোর মতো `sh`, `curl` কিছু পায় না। দাম: আপনিও `exec` করে ঢুকতে পারবেন না। উপায় [পাশের container](./interaction), বা `:debug` tag।

(বিকল্প: Docker Hardened Images, Chainguard। ধারণা একই, নিয়মিত update হয়।)

### ৪. ওজন কমানোর ধাপ, লাভের ক্রমে

1. `-slim` নিন
2. [Multi-stage](./multi-stage-builds)
3. [`.dockerignore`](./dockerignore)
4. একই `RUN`-এ নামানো ও মোছা, `--no-install-recommends`, `--no-cache-dir`
5. শুধু production dependency: `npm ci --omit=dev`

```bash
cat > fat.Dockerfile <<'END'
FROM python:3.14-slim
RUN apt-get update -qq
RUN apt-get install -y -qq curl > /dev/null 2>&1
END
cat > thin.Dockerfile <<'END'
FROM python:3.14-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends curl > /dev/null 2>&1 \
 && rm -rf /var/lib/apt/lists/*
END
docker build -q -f fat.Dockerfile -t fat . > /dev/null; docker build -q -f thin.Dockerfile -t thin . > /dev/null
size() { docker image inspect -f '{{.Size}}' $1; }
base=$(size python:3.14-slim)
echo "fat adds $(( ($(size fat) - base) / 1000000 )) MB, thin adds $(( ($(size thin) - base) / 1000000 )) MB"
```

```text [আউটপুট]
fat adds 61 MB, thin adds 18 MB
```

### ৫. কে জায়গা খাচ্ছে?

```bash
docker history --format '{{.Size}}\t{{.CreatedBy}}' fat | head -3 | cut -c1-70
```

```text [আউটপুট]
17.2MB	RUN /bin/sh -c apt-get install -y -qq curl >…
21.6MB	RUN /bin/sh -c apt-get update -qq # buildkit
0B	CMD ["python3"]
```

Layer ধরে ধরে ঘুরে দেখতে [`dive`](https://github.com/wagoodman/dive) চমৎকার: `dive fat`।

## বলুন তো, কোনটি নেবেন?

একটি data science app: `numpy`, `pandas`, `scikit-learn`। Alpine নিলে ছোট হবে?

::: details উত্তর দেখুন
প্রায়ই না, উল্টো ঝামেলা। এসব library-র তৈরি প্যাকেট (wheel) musl-এর জন্য না থাকলে compile হয়: ধীর build, বাড়তি হাতিয়ার। `slim` নিন।
:::

## সাধারণ ভুল

**১. আকারের পেছনে অন্ধ দৌড়।** ৭৫ থেকে ৫০ MB করতে দুদিন নয়। ১ GB থেকে ২০০ MB-ই আসল লাভ।

**২. `RUN apt-get upgrade` দিয়ে "নিরাপদ" করা।** Base image নতুন করে নামান (`--pull`), সেখানেই update থাকে।

**৩. Distroless-এ `CMD python app.py`।** Shell নেই, তাই বন্ধনী-ছাড়া রূপ চলেই না।

## পাঁচ লাইনে সারাংশ

1. দ্বিধা হলে `-slim`।
2. Alpine ছোট, কিন্তু musl।
3. Distroless-এ shell-ও নেই, তাই নিরাপদ।
4. একই `RUN`-এ বসানো ও ঝাড়ু।
5. কম package মানে কম ঝুঁকি।

## নিজেকে যাচাই করুন

**১. ছোট image কি দ্রুত চলে?**

::: details উত্তর
চলার গতি প্রায় একই। দ্রুত হয় নামানো, চালু হওয়া (প্রথমবার) ও scan।
:::

**২. Multi-stage-এ build stage কি বড় রাখা যায়?**

::: details উত্তর
হ্যাঁ, সেটি শেষ image-এ যায় না।
:::

## হাতে-কলমে

একটি Go program distroless `static`-এ রাখুন, আর দেখান যে সেটি root হিসেবে চলছে না (`:nonroot` tag)।

::: details সমাধান
```bash
cat > main.go <<'END'
package main

import ("fmt"; "os")

func main() { fmt.Println("user id:", os.Getuid()) }
END
cat > Dockerfile <<'END'
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY main.go .
RUN CGO_ENABLED=0 go build -o /app main.go

FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=build /app /app
CMD ["/app"]
END
docker build -q -t safe . > /dev/null 2>&1 && docker run --rm safe
```

```text [আউটপুট]
user id: 65532
```
:::

## রিভিশন

- পাঁচ রকম বাসা ক্রমে বলুন।
- musl আর glibc কোথায় ঝামেলা করে?
- Distroless-এ ঢুকে দেখবেন কীভাবে?
