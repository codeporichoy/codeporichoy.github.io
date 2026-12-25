# ৪১. Podman, containerd ও অন্যরা

> **এই অধ্যায় শেষে পারবেন:** Docker-এর বিকল্পগুলো কোথায় ভালো তা জেনে নিজের কাজে ঠিকটি বাছতে।
>
> **আগে জানা দরকার:** [ভেতরের কথা](./architecture)

## গল্প দিয়ে শুরু

"আমরা Docker চালাই না, Podman চালাই।" নতুন চাকরির প্রথম দিনে শুনে রিনা ঘাবড়াল, সব কি আবার শিখতে হবে? খুলে দেখে `podman run -d -p 8080:80 nginx`। একই লেখা! চুলার brand আলাদা, রান্না এক, কারণ হাঁড়ির মাপ (OCI) সবার এক।

## সহজ করে ভাবুন: চুলার দোকান

| হাতিয়ার | কেমন | কখন |
| --- | --- | --- |
| **Docker** | সবচেয়ে চেনা, সব আছে | শেখা, development, একটি server |
| **Podman** | daemon নেই, শুরু থেকেই rootless | Red Hat-এর server, ভাগের computer |
| **containerd** + nerdctl | ছোট, শুধু ইঞ্জিন | Kubernetes-এর নিচে |
| CRI-O | শুধু Kubernetes-এর জন্য | OpenShift |
| Buildah, Kaniko-জাতীয় | শুধু image বানায় | daemon ছাড়া CI |
| Incus / LXC | পুরো OS-এর মতো container | হালকা VM-এর মতো কাজ |
| Colima, OrbStack, Rancher Desktop | Docker Desktop-এর জায়গায় | macOS |

## টার্মিনালে দেখি

### ১. Podman: প্রায় একই কমান্ড

```bash [চালাবেন না]
sudo apt install podman
podman run -d --name web -p 8080:80 docker.io/library/nginx:1.30-alpine
podman ps && podman logs web
alias docker=podman        # অনেকে সত্যিই এটি করে
```

যেখানে আলাদা:

| | Docker | Podman |
| --- | --- | --- |
| Daemon | `dockerd`, সবসময় চলে | নেই, প্রতি container নিজের process |
| root | সাধারণত হ্যাঁ | সাধারণত **না** |
| ছোট নাম (`nginx`) | নিজেই Docker Hub | পুরো নাম চাইতে পারে |
| নিজে চালু | `--restart` | systemd (Quadlet) |
| Compose | নিজের | `podman compose`, আলাদা হাতিয়ার ডাকে |
| Pod | নেই | আছে, Kubernetes-এর মতো |

Server-এ systemd দিয়ে, `~/.config/containers/systemd/web.container`:

```ini
[Container]
Image=docker.io/library/nginx:1.30-alpine
PublishPort=8080:80

[Service]
Restart=always

[Install]
WantedBy=default.target
```

### ২. একই image, অন্য ইঞ্জিন: প্রমাণ

Docker-এর নিচে যে containerd আছে, তাকেই সরাসরি ডাকি, `docker` ছাড়া (আপনার Linux-এ socket-টি সাধারণত `/run/containerd/containerd.sock`, আর `sudo` লাগবে):

```bash
printf 'FROM alpine:3.24\nCMD ["echo", "same image, no docker command"]\n' | docker build -q -t portable:1 - > /dev/null
docker save portable:1 -o portable.tar
c="ctr --address /run/docker/containerd/containerd.sock --namespace demo"
$c images import --local portable.tar > /dev/null
$c run --rm docker.io/library/portable:1 try1
$c images rm docker.io/library/portable:1 > /dev/null
```

```text [আউটপুট]
same image, no docker command
```

### ৩. macOS-এ Docker Desktop ছাড়া

```bash [চালাবেন না]
brew install colima docker docker-compose
colima start --cpu 4 --memory 6
docker run --rm hello-world
```

`docker` কমান্ড একই, পেছনের VM-টি শুধু অন্য কেউ চালাচ্ছে। (Compose-এর plugin হিসেবে কাজ করতে Homebrew-র দেখানো একটি ধাপ লাগে।)

### ৪. আরও শক্ত দেয়াল

অচেনা মানুষের কোড চালাতে হলে (online judge, CI সেবা):

- **gVisor** (`--runtime runsc`): মাঝে একটি নকল kernel
- **Kata Containers**: প্রতি container-এ ছোট্ট VM
- **Firecracker**: AWS Lambda-র নিচের micro-VM

### ৫. কোনটি শিখব?

**Docker-ই।** চাকরির বিজ্ঞাপনে, লেখায়, উদাহরণে এটিই ভাষা। ধারণাগুলো বুঝলে Podman এক বিকেলের কাজ।

## বলুন তো, চলবে?

Podman দিয়ে বানানো image Docker Hub-এ push করলেন। Kubernetes (containerd) সেটি চালাতে পারবে?

::: details উত্তর দেখুন
পারবে। Image-এর গঠন (OCI Image) আর registry-র ভাষা (OCI Distribution) সবার এক।
:::

## সাধারণ ভুল

**১. `alias docker=podman` দিয়ে `docker.sock` চাওয়া হাতিয়ার চালানো।** Socket নেই, `podman.socket` চালু করতে হয়।

**২. Hype দেখে বদলানো।** Docker কাজ করলে থাকুন। কারণ থাকলে (license, rootless) বদলান।

**৩. LXC আর Docker এক ভাবা।** LXC-তে পুরো OS থাকে, Docker-এ একটি app।

## পাঁচ লাইনে সারাংশ

1. OCI-এর জন্য image সবখানে চলে।
2. Podman: daemon নেই, rootless।
3. containerd Kubernetes-এর নিচে।
4. অচেনা কোডে gVisor বা Kata।
5. আগে Docker, বাকিগুলো সহজ।

## নিজেকে যাচাই করুন

**১. Docker Desktop-এর টাকা লাগলে উপায়?**

::: details উত্তর
Linux-এ Docker Engine (বিনামূল্যে), macOS-এ Colima, Windows-এ WSL-এর ভেতরে Engine।
:::

**২. rkt কোথায় গেল?**

::: details উত্তর
CoreOS-এর বানানো পুরোনো বিকল্প, আর তৈরি হয় না।
:::

## হাতে-কলমে

আপনার image-এর গঠন যে OCI মেনে চলে, তা `portable.tar` খুলে দেখান: `index.json`-এ কয়টি manifest, আর তার ধরন কী।

::: details সমাধান
```bash
tar xOf portable.tar index.json | jq -r '.manifests | length, .[0].mediaType'
```

```text [আউটপুট]
1
application/vnd.oci.image.index.v1+json
```
:::

## রিভিশন

- Docker আর Podman-এর তিনটি পার্থক্য?
- একই image সবখানে চলে কেন?
- অচেনা কোড কোথায় চালাবেন?
