# ২. Docker বসানো: Windows, macOS, Linux

> **এই অধ্যায় শেষে পারবেন:** নিজের computer-এ Docker বসিয়ে, ঠিকমতো চলছে কি না পরীক্ষা করতে।
>
> **আগে জানা দরকার:** [Docker কী](./intro)

## গল্প দিয়ে শুরু

নতুন চুলা কিনেছেন। বাক্স খুলেই বিরিয়ানি নয়, আগে গ্যাসের লাইন, তারপর একটি ডিম ভেজে দেখা। Docker-এও তাই: বসানো, পরীক্ষা, তারপর আসল রান্না। একবারই করতে হয়।

## সহজ করে ভাবুন: দুটি জিনিস বসছে

- **Docker Engine:** আসল চুলা, পেছনে চলতে থাকা program (daemon)। শুধু Linux-এ সরাসরি চলে।
- **Docker CLI:** চুলার সুইচ, `docker` কমান্ড।

Windows আর macOS-এ kernel আলাদা, তাই সেখানে **Docker Desktop** ভেতরে একটি ছোট্ট Linux VM চালায়, আর তার মধ্যে Engine।

| আপনার computer | বসান |
| --- | --- |
| Windows 10/11 | Docker Desktop (WSL 2 সহ) |
| macOS | Docker Desktop (chip অনুযায়ী: Apple silicon বা Intel) |
| Linux, server | Docker Engine |

## টার্মিনালে দেখি

### ১. Windows

1. PowerShell (Administrator) খুলে WSL বসান, তারপর computer restart:

```powershell
wsl --install
wsl --update
```

2. [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/) নামিয়ে বসান, "Use WSL 2" চালু রাখুন।
3. Start menu থেকে Docker Desktop খুলুন, নিচে সবুজ **Engine running** আসা পর্যন্ত অপেক্ষা।

লাগবে: ৮ GB RAM, আর BIOS-এ virtualization চালু (Task Manager → Performance → CPU-তে "Virtualization: Enabled")।

::: tip ফাইল কোথায় রাখবেন
Project রাখুন WSL-এর **ভেতরে** (`\\wsl$\Ubuntu\home\...`), `C:\`-তে নয়। দুই পাশে ফাইল আনা-নেওয়া ধীর, `npm install`-এ কয়েক গুণ তফাত হয়।
:::

### ২. macOS

[Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) থেকে নিজের chip-এর ফাইলটি নামান, Applications-এ টেনে দিন, একবার খুলুন। অথবা:

```bash [চালাবেন না]
brew install --cask docker-desktop
```

Apple silicon (M1 থেকে) মানে `arm64`। কিছু পুরোনো image শুধু `amd64`-এর, সেগুলো ধীরে চলে। কেন, দেখুন [Multi-arch](./multi-arch)।

### ৩. Ubuntu

Docker-এর নিজের repository থেকে নিন, `docker.io` বা snap নয়, তাহলে নতুন version পাবেন:

```bash [চালাবেন না]
sudo apt update && sudo apt install ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

sudo tee /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

sudo apt update
sudo apt install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

নিয়ম সময়ের সাথে বদলায়, তাই [official পাতা](https://docs.docker.com/engine/install/)-র সাথে একবার মিলিয়ে নিন। অন্য distribution-ও সেখানে।

প্রতিবার `sudo` লিখতে না চাইলে:

```bash [চালাবেন না]
sudo usermod -aG docker $USER
newgrp docker          # অথবা logout করে আবার login
```

::: warning এই দলে থাকা মানে প্রায় root
যে `docker` চালাতে পারে, সে পুরো computer-এর ফাইল পড়তে-লিখতে পারে। নিজের laptop-এ চলে, ভাগের server-এ ভেবে দিন। বিকল্প: [Rootless Docker](./rootless)।
:::

### ৪. পরীক্ষা

```bash
docker version --format 'client {{.Client.Version}}, server {{.Server.Version}}'
docker compose version
docker run --rm hello-world | head -2
docker info --format '{{.OSType}} {{.Architecture}}, storage: {{.Driver}}'
```

```text [আউটপুট]
client 29.10.2, server 29.10.2
Docker Compose version v5.8.1

Hello from Docker!
linux x86_64, storage: overlayfs
```

`client` আর `server` দুটিই এলে সব ঠিক। শুধু client এলে Engine চলছে না।

### ৫. কমান্ডের গঠন

```text
docker   container   run     -d --name web     nginx     (কমান্ড)
         কোন জিনিস    কী কাজ   কীভাবে (flag)      image     ভেতরে কী চলবে
```

`docker container run`-এর ছোট রূপ `docker run`। আটকে গেলে:

```bash
docker run --help | head -4
docker container --help | grep -c "^  [a-z]"
```

```text [আউটপুট]
Usage:  docker run [OPTIONS] IMAGE [COMMAND] [ARG...]

Create and run a new container from an image

25
```

Flag সবসময় image-এর নামের **আগে**। পরে যা লেখেন তা container-এর ভেতরে চলে যায়।

## বলুন তো, Flag কোথায় বসল?

```bash
docker run --rm alpine:3.24 echo --name web
```

::: details উত্তর দেখুন
```text [আউটপুট]
--name web
```

`--name web` container-এর নাম হয়নি, `echo`-র লেখা হয়ে গেছে, কারণ তা image-এর নামের পরে। নতুনদের সবচেয়ে চেনা ধাঁধা এটি।
:::

## সাধারণ ভুল

**১. `Cannot connect to the Docker daemon`।** Engine বন্ধ। Desktop খুলুন, Linux-এ `sudo systemctl start docker`।

**২. `permission denied ... docker.sock`।** `docker` group-এ যোগ হননি, বা যোগের পর আবার login করেননি।

**৩. অফিসে Docker Desktop নেওয়ার আগে license না দেখা।** বড় কোম্পানিতে (২৫০-র বেশি কর্মী বা বছরে ১ কোটি ডলারের বেশি আয়) টাকা লাগে। ব্যক্তিগত, শিক্ষা আর ছোট ব্যবসায় বিনামূল্যে। Linux-এর Engine open source।

## পাঁচ লাইনে সারাংশ

1. Windows ও macOS-এ Desktop, Linux-এ Engine।
2. Windows-এ project রাখুন WSL-এর ভেতরে।
3. `docker version`-এ client ও server দুটিই চাই।
4. Flag image-এর নামের আগে।
5. `docker` group মানে প্রায় root।

## নিজেকে যাচাই করুন

**১. `docker-compose` (মাঝে hyphen) আর `docker compose` কি এক?**

::: details উত্তর
হাইফেনওয়ালাটি পুরোনো v1, আর হালনাগাদ হয় না। ফাঁকা দিয়ে লেখাটি নিন।
:::

**২. Docker Hub-এ account কি লাগবেই?**

::: details উত্তর
না, তবে বিনামূল্যের account-এ login করলে ৬ ঘণ্টায় ১০০-র বদলে ২০০টি pull পাওয়া যায়।
:::

**৩. "Windows container" কী?**

::: details উত্তর
ভেতরে Windows-এরই app (যেমন পুরোনো .NET Framework), শুধু Windows host-এ চলে। Desktop-এর menu-তে "Switch to Windows containers"। প্রায় সবার Linux container-ই লাগে, এই বইয়ের সবও তাই।
:::

## হাতে-কলমে

`docker --help` দেখে বের করুন: সব container-এর তালিকা, আর Docker কত জায়গা নিচ্ছে, কোন দুটি কমান্ড?

::: details সমাধান
```bash
docker ps -a
docker system df
```
:::

## রিভিশন

- Docker Desktop ভেতরে কী চালায়?
- Client আছে, server নেই: কী বুঝলেন?
- Flag ভুল জায়গায় বসলে কী হয়?
