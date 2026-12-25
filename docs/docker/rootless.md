# ৩৩. Rootless Docker: root ছাড়া পুরো ব্যবস্থা

> **এই অধ্যায় শেষে পারবেন:** Daemon-কেও root ছাড়া চালাতে, আর কখন তা দরকার ও কী হারাবেন তা জানতে।
>
> **আগে জানা দরকার:** [Container Security](./security-basics)

## গল্প দিয়ে শুরু

আগের তালাগুলো container-এর ঘরে। কিন্তু বাড়ির দারোয়ান (Docker daemon) নিজে চলে **root** হয়ে। তাকে কেউ বোকা বানাতে পারলে পুরো বাড়ি তার। ভাগের server, university lab, যেখানে অনেকের account, সেখানে প্রশ্ন ওঠে: দারোয়ানেরই ক্ষমতা কমানো যায় না?

## সহজ করে ভাবুন: নাটকের রাজা

**User namespace** হলো মঞ্চ। মঞ্চে সে রাজা (root, id 0), সবাই মানে। কিন্তু মঞ্চের বাইরে সে একজন সাধারণ মানুষ (id 100000-এর মতো), রাস্তার পুলিশ তাকে চেনে না। Rootless Docker পুরো দারোয়ানকেই সেই মঞ্চে তোলে।

| | সাধারণ | Rootless |
| --- | --- | --- |
| Daemon চলে | root হয়ে | আপনার user হয়ে |
| Container-এর root, বাইরে | **আসল root** | সাধারণ একজন |
| Socket | `/var/run/docker.sock` | `/run/user/1000/docker.sock` |

## টার্মিনালে দেখি

### ১. কে কোন id-তে

```bash
docker run -d --name king alpine:3.24 sleep 300 > /dev/null
docker exec king id -u
docker exec king cat /proc/self/uid_map | tr -s ' '
```

```text [আউটপুট]
0
 0 0 4294967295
```

মানচিত্রটি পড়ুন: ভেতরের `0` বাইরেও `0`। সাধারণ Docker-এ মঞ্চের রাজা বাইরেও রাজা। Rootless-এ মাঝের সংখ্যাটি হয় আপনার id (যেমন `1000`), আর অন্যদের জন্য `100000` থেকে।

### ২. বসানো (Ubuntu/Debian)

```bash [চালাবেন না]
sudo apt install uidmap docker-ce-rootless-extras
sudo systemctl disable --now docker.service docker.socket    # চাইলে, root-এরটি বন্ধ
dockerd-rootless-setuptool.sh install
export DOCKER_HOST=unix:///run/user/$(id -u)/docker.sock
docker run --rm hello-world
docker info | grep -i rootless
```

Logout করলেও যেন চলে: `sudo loginctl enable-linger $USER`।

### ৩. কী কী বদলে যায়

| | সমাধান |
| --- | --- |
| ১০২৪-এর নিচের port (৮০, ৪৪৩) খোলে না | ৮০৮০ নিন, বা `sudo sysctl net.ipv4.ip_unprivileged_port_start=80` |
| `--network host` মানে আসল host নয় | `-p` নিন |
| Network একটু ধীর হতে পারে | বেশিরভাগ app-এ টের পাবেন না |
| CPU ও memory সীমা | cgroup v2 ও systemd লাগে, নতুন distribution-এ আছে |
| Volume-এর ফাইলে অচেনা id (`100999`) | স্বাভাবিক, মঞ্চের ভেতরের কেউ |

### ৪. মাঝামাঝি পথ: `userns-remap`

Daemon root থাকে, কিন্তু container-এর root বাইরে সাধারণ। `/etc/docker/daemon.json`:

```json
{ "userns-remap": "default" }
```

পুরোনো image ও volume আলাদা জায়গায় চলে যায় বলে "সব হারিয়ে গেছে" মনে হয়। নতুন server-এ শুরুতেই চালু করুন।

### ৫. কোনটি আপনার দরকার?

```mermaid
graph TD
    A{"Server-এ একাধিক মানুষের login?"} -- "হ্যাঁ" --> R["Rootless Docker বা Podman"]
    A -- "না" --> B{"অচেনা কোড চালান?"}
    B -- "হ্যাঁ" --> V["আলাদা VM, বা gVisor"]
    B -- "না" --> S["সাধারণ Docker + ছয়টি তালা"]
```

[Podman](./alternatives) শুরু থেকেই rootless ও daemon-হীন, এই কাজে সোজা পথ।

## বলুন তো, বাইরে কে?

Rootless Docker-এ, আপনার id 1000। Container-এ root হয়ে `-v "$PWD":/w`-তে ফাইল বানালেন। Host-এ মালিক কে?

::: details উত্তর দেখুন
আপনি (1000)! ভেতরের 0 মানে বাইরের আপনি। তাই rootless-এ [bind mount-এর মালিকানার ঝামেলা](./bind-mounts) উল্টো: root হলে ঠিক, `USER app` হলে বাইরে `100xxx`।
:::

## সাধারণ ভুল

**১. Rootless মানেই পুরো নিরাপদ ভাবা।** Kernel তো এক। তালাগুলো তবু দিন।

**২. `sudo docker` আর `docker` মিশিয়ে ফেলা।** দুটি আলাদা daemon, আলাদা image ও container। "আমার container কই?"

**৩. একই server-এ production হঠাৎ rootless-এ নেওয়া।** Port, volume সব আলাদা। আগে test server-এ।

## পাঁচ লাইনে সারাংশ

1. সাধারণ Docker-এর daemon চলে root হয়ে।
2. User namespace: মঞ্চে রাজা, বাইরে সাধারণ।
3. ভাগের server-এ rootless।
4. ৮০ ও ৪৪৩ port-এ বাড়তি ধাপ।
5. Podman শুরু থেকেই rootless।

## নিজেকে যাচাই করুন

**১. `docker` group-এ user যোগ করা আর rootless কি এক?**

::: details উত্তর
একদম উল্টো! Group মানে সবাইকে root-এর চাবি দেওয়া।
:::

**২. Docker Desktop কি rootless?**

::: details উত্তর
সেখানে সব একটি VM-এর ভেতরে, তাই আপনার আসল computer আগে থেকেই একটি দেয়ালের ওপাশে।
:::

## হাতে-কলমে

আপনার daemon কোন কোন নিরাপত্তা ব্যবস্থা চালু রেখেছে, বের করুন।

::: details সমাধান
```bash
docker info --format '{{range .SecurityOptions}}{{println .}}{{end}}' | grep -oE "name=[a-z]+" | sort
```

```text [আউটপুট]
name=apparmor
name=cgroupns
name=seccomp
```
`seccomp` ও `cgroupns` প্রায় সবখানে, Ubuntu-তে `apparmor`-ও, আর rootless হলে `rootless`।
:::

## রিভিশন

- মঞ্চের রাজা উপমাটি বলুন।
- কখন rootless নেবেন?
- `docker` group কেন rootless-এর উল্টো?
