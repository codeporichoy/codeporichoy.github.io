# ২৮. Multi-arch: Intel ও ARM দুটিতেই চলা

> **এই অধ্যায় শেষে পারবেন:** "exec format error" চিনতে, আর এক নামে `amd64` ও `arm64` দুই image দিতে।
>
> **আগে জানা দরকার:** [Multi-stage](./multi-stage-builds), [Tag](./tagging-strategy)

## গল্প দিয়ে শুরু

রিনার MacBook-এ সব চলে। Server-এ তুলতেই: `exec format error`। কোড এক, Dockerfile এক, তাহলে? Mac-এর chip **ARM**, server-এর **Intel**। একজনের ভাষা বাংলা, আরেকজনের জাপানি, আর image-এর ভেতরের program একটি ভাষাতেই লেখা।

## সহজ করে ভাবুন: এক নাম, কয়েক ভাষার বই

দোকানে "ছোটদের গল্প" চাইলে দোকানি আপনার ভাষা দেখে বাংলা বা ইংরেজি কপি দেন। Multi-arch image তাই: `nginx:1.30` নামের পেছনে একটি **তালিকা** (index), Docker আপনার chip দেখে ঠিকটি নামায়।

| নাম | কোথায় |
| --- | --- |
| `linux/amd64` | Intel, AMD, বেশিরভাগ server |
| `linux/arm64` | Apple silicon, AWS Graviton, Raspberry Pi 4/5 |

## টার্মিনালে দেখি

### ১. তালিকাটি দেখা

```bash
docker buildx imagetools inspect nginx:1.30-alpine --format '{{range .Manifest.Manifests}}{{.Platform.OS}}/{{.Platform.Architecture}}{{println}}{{end}}' | grep -v unknown | sort -u
docker version --format 'this computer: {{.Server.Os}}/{{.Server.Arch}}'
```

```text [আউটপুট]
linux/386
linux/amd64
linux/arm
linux/arm64
linux/ppc64le
linux/riscv64
linux/s390x
this computer: linux/amd64
```

### ২. ভুল ভাষার image

```bash
docker pull -q --platform linux/arm64 alpine:3.24 > /dev/null
docker run --rm --platform linux/arm64 alpine:3.24 uname -m 2>&1 | grep -o "exec format error"
docker pull -q --platform linux/amd64 alpine:3.24 > /dev/null
```

```text [আউটপুট]
exec format error
```

Docker Desktop-এ অবশ্য চলে যায়, কারণ তাতে অনুবাদক (QEMU বা Rosetta) আছে। ধীর, তবে চলে।

### ৩. দুই ভাষায় বানানো

```bash
mkdir hello && cd hello
cat > main.go <<'END'
package main

import ("fmt"; "runtime")

func main() { fmt.Println("I was built for", runtime.GOARCH) }
END
cat > Dockerfile <<'END'
# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM golang:1.27-alpine AS build
ARG TARGETOS TARGETARCH
WORKDIR /src
COPY main.go .
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -o /hello main.go

FROM scratch
COPY --from=build /hello /hello
CMD ["/hello"]
END
docker run -d --name hub -p 5000:5000 registry:3 > /dev/null; sleep 2
docker buildx build -q --platform linux/amd64,linux/arm64 -t localhost:5000/hello:1.0 --push . > /dev/null
docker buildx imagetools inspect localhost:5000/hello:1.0 --format '{{range .Manifest.Manifests}}{{.Platform.Architecture}}{{println}}{{end}}' | grep -v unknown | sort
docker run --rm localhost:5000/hello:1.0 2> /dev/null
```

```text [আউটপুট]
amd64
arm64
I was built for amd64
```

- `$BUILDPLATFORM`: যে computer build করছে (দ্রুত, অনুবাদ ছাড়া)
- `$TARGETARCH`: যার জন্য বানানো হচ্ছে

Go নিজেই অন্য chip-এর জন্য compile করতে পারে (cross-compile), তাই এটি দ্রুত।

### ৪. Python বা Node হলে

`RUN pip install` target-এর chip-এ চলতে হয়। তিন উপায়, ভালো থেকে মন্দ:

1. **আসল দুই রকম computer:** GitHub Actions-এ `ubuntu-latest` ও `ubuntu-24.04-arm`, শেষে জোড়া
2. **অনুবাদক (QEMU):** সহজ, কিন্তু কয়েক গুণ ধীর
3. প্রতি chip-এ হাতে build, তারপর `docker buildx imagetools create`

অনুবাদক বসাতে (Linux-এ, পুরো computer-এর জন্য, restart পর্যন্ত):

```bash [চালাবেন না]
docker run --privileged --rm tonistiigi/binfmt --install arm64
docker buildx build --platform linux/amd64,linux/arm64 -t nam/app:1.0 --push .
```

GitHub Actions-এ এই কাজ করে `docker/setup-qemu-action`।

### ৫. Server শুধু Intel?

তাহলে multi-arch লাগেই না। Mac থেকে শুধু তার জন্য বানান:

```bash [চালাবেন না]
docker build --platform linux/amd64 -t nam/app:1.0 .
```

আরও ভালো: নিজের computer থেকে নয়, [CI](./cicd)-তে build করুন।

## বলুন তো, কোনটি দ্রুত?

Dockerfile-এ `FROM golang` বনাম `FROM --platform=$BUILDPLATFORM golang`, Intel computer-এ `arm64`-এর জন্য।

::: details উত্তর দেখুন
দ্বিতীয়টি, অনেক দ্রুত। প্রথমটিতে compiler নিজেই ARM-এর, তাই প্রতিটি পদ অনুবাদ হয়ে চলে। দ্বিতীয়টিতে compiler Intel-এর, শুধু **ফলটি** ARM-এর।
:::

## সাধারণ ভুল

**১. Compose-এ সবখানে `platform: linux/amd64`।** Apple silicon-এ অকারণে সব ধীর। যেটির ARM image নেই শুধু সেটিতে।

**২. `--push` ছাড়া multi-arch।** পুরোনো image store-এ (`docker` driver) স্থানীয়ভাবে রাখা যায় না। Docker 29-এর নতুন store-এ যায়।

**৩. Base image ARM-এ নেই, খেয়াল না করা।** `imagetools inspect` দিয়ে আগে দেখুন।

## পাঁচ লাইনে সারাংশ

1. Image-এর ভেতরের program একটি chip-এর ভাষায়।
2. এক নাম, পেছনে তালিকা।
3. `exec format error` মানে ভুল chip।
4. `--platform` দুটি দিলে দুটিই হয়।
5. `$BUILDPLATFORM` দিয়ে compile দ্রুত।

## নিজেকে যাচাই করুন

**১. আমার computer কোন ভাষার?**

::: details উত্তর
`docker version` বা `uname -m`: `x86_64` = amd64, `aarch64`/`arm64` = arm64।
:::

**২. ARM server কেন নেয় মানুষ?**

::: details উত্তর
একই কাজে অনেক সময় খরচ কম। আগে নিজের app মেপে দেখুন।
:::

**৩. অনেকগুলো image একসাথে, প্রতিটির লম্বা কমান্ড?**

::: details উত্তর
`docker buildx bake`: সব build-এর বর্ণনা এক ফাইলে (`docker-bake.hcl`, বা আপনার `compose.yaml`-ই), এক কমান্ডে পাশাপাশি তৈরি।
:::

## হাতে-কলমে

`postgres:18-alpine` আর `mysql:8.4`: কোনটি `arm64`-এ আছে, না নামিয়ে বের করুন।

::: details সমাধান
```bash
for i in postgres:18-alpine mysql:8.4; do
  docker buildx imagetools inspect $i --format '{{range .Manifest.Manifests}}{{.Platform.Architecture}} {{end}}' | grep -q arm64 && echo "$i: arm64 yes"
done
```

```text [আউটপুট]
postgres:18-alpine: arm64 yes
mysql:8.4: arm64 yes
```
:::

## রিভিশন

- `exec format error` মানে কী?
- এক নামে কয়েক image কীভাবে থাকে?
- `BUILDPLATFORM` আর `TARGETARCH`?
