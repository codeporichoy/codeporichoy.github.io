# ৮. Image-এর ভেতরে: Layer, Tag ও পরিষ্কার

> **এই অধ্যায় শেষে পারবেন:** Image কীভাবে স্তরে স্তরে গড়া তা বুঝে জায়গা বাঁচাতে, আর ঠিক version বাছতে।
>
> **আগে জানা দরকার:** [docker run](./containers)

## গল্প দিয়ে শুরু

রিনার disk ভরে গেছে। দশটি project, প্রতিটির image প্রায় ২০০ MB, তার হিসাবে ২ GB। অথচ আসলে নিয়েছে অনেক কম। তাহলে disk ভরল কিসে? দুটি প্রশ্নেরই উত্তর এক শব্দে: **layer**।

## সহজ করে ভাবুন: স্বচ্ছ কাগজের স্তূপ

একটি স্বচ্ছ কাগজে মানচিত্র আঁকা। তার উপরে আরেক কাগজে রাস্তা, আরেকটিতে দোকান। উপর থেকে দেখলে একটাই ছবি। Image ঠিক এমন **layer**-এর স্তূপ, প্রতিটি শুধু "আগেরটির তুলনায় কী বদলাল" রাখে।

দশটি ছবির নিচের মানচিত্র একই হলে কাগজটি **একবারই** রাখা হয়। আর container চালু হলে সবার উপরে বসে একটি ফাঁকা কাগজ, লেখালেখি শুধু সেখানে।

```mermaid
graph BT
    A["Layer ১: Debian-এর ফাইল"] --> B["Layer ২: Python"]
    B --> C["Layer ৩: আপনার library"]
    C --> D["Layer ৪: আপনার কোড"]
    D --> E["Container: লেখার কাগজ"]
```

## টার্মিনালে দেখি

### ১. নামানো ও দেখা

```bash
docker pull -q python:3.14-slim
docker pull -q python:3.14-alpine
docker images 'python:3.14*'
```

```text [আউটপুট]
docker.io/library/python:3.14-slim
docker.io/library/python:3.14-alpine
IMAGE                ID             DISK USAGE   CONTENT SIZE   EXTRA
python:3.14          bc8edbf3f626       1.64GB          435MB
python:3.14-alpine   9d944bbbe74e       74.6MB         18.8MB
python:3.14-slim     6d1ef73b35eb        182MB           46MB
```

- **DISK USAGE:** খোলার পরে মোট জায়গা (ভাগ করা layer-সহ)
- **CONTENT SIZE:** নামাতে যতটুকু লাগে, চাপা অবস্থায়
- **EXTRA**-তে `U`: কোনো container এটি ব্যবহার করছে

(Docker 29-এর আগে টেবিলটি একটু অন্য রকম দেখায়।)

### ২. Layer গুলো দেখা

```bash
docker image inspect -f '{{len .RootFS.Layers}} layers' python:3.14-slim
docker history --format '{{.Size}}\t{{.CreatedBy}}' python:3.14-slim | cut -c1-70
```

```text [আউটপুট]
4 layers
0B	CMD ["python3"]
16.4kB	RUN /bin/sh -c set -eux;  for src in idle3 p…
43MB	RUN /bin/sh -c set -eux;   savedAptMark="$(a…
0B	ENV PYTHON_SHA256=700b6544c39dab58dcde2d9358…
0B	ENV PYTHON_VERSION=3.14.11
4.79MB	RUN /bin/sh -c set -eux;  apt-get update;  a…
0B	ENV LANG=C.UTF-8
0B	ENV PATH=/usr/local/bin:/usr/local/sbin:/usr…
88MB	# debian.sh --arch 'amd64' out/ 'trixie' '@1…
```

নিচ থেকে উপরে পড়ুন: নিচে Debian, উপরে Python। যেগুলো `0B`, সেগুলো শুধু তথ্য (`ENV`, `CMD`)।

### ৩. ভাগ করা layer, প্রমাণ

```bash
printf 'FROM python:3.14-slim\nRUN echo one > /one.txt\n' | docker build -q -t app-one - > /dev/null
printf 'FROM python:3.14-slim\nRUN echo two > /two.txt\n' | docker build -q -t app-two - > /dev/null
layers() { docker image inspect -f '{{range .RootFS.Layers}}{{println .}}{{end}}' $1 | grep .; }
layers app-one | wc -l
comm -12 <(layers app-one | sort) <(layers app-two | sort) | wc -l
```

```text [আউটপুট]
5
4
```

দুটি image-এর পাঁচটি করে layer, তার **চারটিই একই**, disk-এ একবারই আছে। রিনার দশ project-এর রহস্য এটাই।

### ৪. নামের ভেতরে কী

```text
docker.io / library / python : 3.14-slim
registry    মালিক      নাম      tag
```

প্রথম দুটি না লিখলে Docker এগুলোই ধরে নেয়। Tag-এ সাধারণত version ও ধরন:

| Tag | মানে | কখন |
| --- | --- | --- |
| `3.14` | পুরো Debian, হাতিয়ারসহ | build-এ gcc লাগলে |
| **`3.14-slim`** | কাটছাঁট Debian | **বেশিরভাগ সময়** |
| `3.14-alpine` | ক্ষুদ্র Alpine Linux | আকারই যখন প্রধান, [সাবধানতা](./image-optimization)সহ |
| `latest` | শুধু একটি নাম, "সবচেয়ে নতুন"-এর গ্যারান্টি নয় | আসল কাজে নয় |

### ৫. Tag সরে, digest সরে না

`python:3.14-slim` আজ যা, পরের মাসে নিরাপত্তার update-সহ অন্য কিছু। হুবহু একটিই চাইলে **digest**:

```bash
docker image inspect -f '{{index .RepoDigests 0}}' python:3.14-slim
```

```text [আউটপুট]
python@sha256:6d1ef73b35eb9aa9e2e268517bc82e2e8ec7a74dbac397b46c70b020331084d0
```

`python@sha256:...` লিখলে সবসময় ঠিক সেই image। [Tag-এর কৌশলে](./tagging-strategy) আবার ফিরব।

### ৬. ঝাড়ু

```bash
docker tag app-one app-one:old
docker rmi app-one:old
docker rmi app-two | head -1
docker system df --format '{{.Type}}'
```

```text [আউটপুট]
Untagged: app-one:old
Untagged: app-two:latest
Images
Containers
Local Volumes
Build Cache
```

একই image-এর দুই নাম থাকলে `rmi` আগে শুধু নামটি মোছে (Untagged)। বড় ঝাড়ু:

```bash [চালাবেন না]
docker image prune          # নামহীন (dangling) image, নিরাপদ
docker image prune -a       # কোনো container ব্যবহার করছে না এমন সব
docker builder prune        # build-এর cache, প্রায়ই সবচেয়ে বড় জিনিস
docker system df -v         # আগে দেখুন কে কত খাচ্ছে
```

::: danger `docker system prune -a --volumes`
Internet-এ এটি "জায়গা খালির উপায়" হিসেবে ঘোরে। ব্যবহার না হওয়া সব image, network আর নামহীন volume মোছে। আগে `docker system df` দেখে একটি একটি করে মুছুন।
:::

## বলুন তো, Image কি ছোট হলো?

```bash
printf 'FROM alpine:3.24\nRUN head -c 20000000 /dev/urandom > /big\nRUN rm /big\n' | docker build -q -t slimmed - > /dev/null
docker history --format '{{.Size}}\t{{.CreatedBy}}' slimmed | head -2 | cut -c1-60
```

::: details উত্তর দেখুন
```text [আউটপুট]
4.1kB	RUN /bin/sh -c rm /big # buildkit
20MB	RUN /bin/sh -c head -c 20000000 /dev/urandom…
```

না, ২০ MB রয়ে গেছে! মোছাটি উপরের কাগজে "এটি নেই" লেখা মাত্র, নিচের কাগজে ফাইলটি আছেই। একই `RUN`-এ বানিয়ে মুছলে তবেই ছোট হয়: `RUN make && use && rm`।
:::

## সাধারণ ভুল

**১. `latest` দিয়ে production।** একদিন হঠাৎ বড় version বদলায়, app ভাঙে। Version লিখুন।

**২. Disk ভরলে আগে image মোছা।** প্রায়ই আসল অপরাধী build cache বা volume। `docker system df` আগে।

**৩. Password মুছে ফেললেই গেছে ভাবা।** নিচের layer-এ রয়ে যায়, ঠিক `/big`-এর মতো।

## পাঁচ লাইনে সারাংশ

1. Image মানে layer-এর স্তূপ, বদলায় না।
2. একই layer একবারই রাখা হয়।
3. নাম: registry/মালিক/নাম:tag।
4. Tag সরে যায়, digest স্থির।
5. `docker system df` দেখে তবেই ঝাড়ু।

## নিজেকে যাচাই করুন

**১. Image মুছতে গেলে "is being used by" আসে কেন?**

::: details উত্তর
কোনো container (হয়তো থামা) সেটি থেকে তৈরি। আগে `docker rm`।
:::

**২. Dangling image কোথা থেকে আসে?**

::: details উত্তর
একই নামে আবার build করলে নাম নতুনটিতে সরে যায়, পুরোনোটি নামহীন পড়ে থাকে।
:::

## হাতে-কলমে

`nginx:1.30-alpine`-এর কতগুলো layer, আর মোট কোন port `EXPOSE` করা, container না চালিয়ে বের করুন।

::: details সমাধান
```bash
docker image inspect -f '{{len .RootFS.Layers}} layers, ports {{json .Config.ExposedPorts}}' nginx:1.30-alpine
```

```text [আউটপুট]
8 layers, ports {"80/tcp":{}}
```
:::

## রিভিশন

- স্বচ্ছ কাগজের উপমায় container-এর কাগজ কোনটি?
- আলাদা `RUN rm` দিয়ে image ছোট হয় না কেন?
- Tag আর digest-এর পার্থক্য?
