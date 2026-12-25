# ৪০. Docker-এর ভেতরের কথা

> **এই অধ্যায় শেষে পারবেন:** `docker run` লিখলে পেছনে কে কে কাজ করে, আর container আসলে কী দিয়ে তৈরি তা বলতে।
>
> **আগে জানা দরকার:** [Docker কী](./intro), [Image-এর ভেতরে](./images)

## গল্প দিয়ে শুরু

জাদুকর টুপি থেকে খরগোশ বের করে। সবাই মুগ্ধ। আপনি পর্দার পেছনে গিয়ে দেখলেন টেবিলে একটি গর্ত। জাদু শেষ, কিন্তু এবার **আপনিও পারেন**। এই অধ্যায়ে Docker ছাড়াই, হাতে, একটি container বানাব।

## সহজ করে ভাবুন: রেস্তোরাঁর কর্মী

| কর্মী | কে | কাজ |
| --- | --- | --- |
| Waiter | `docker` CLI | order নেয় |
| ম্যানেজার | `dockerd` | image, network, volume, API |
| প্রধান রাঁধুনি | `containerd` | image নামানো, container-এর দেখাশোনা |
| সহকারী | `containerd-shim` | প্রতি container-এ একজন, পাশে বসে থাকে |
| চুলা জ্বালানো | `runc` | container **বানিয়ে দিয়েই চলে যায়** |

```mermaid
graph LR
    C["docker CLI"] -- "HTTP API" --> D["dockerd"]
    D -- "gRPC" --> K["containerd"]
    K --> S["shim"]
    S --> R["runc"]
    R -- "namespace + cgroup" --> P["আপনার process"]
    S -.-> P
```

## টার্মিনালে দেখি

### ১. কর্মীদের দেখা

```bash
docker run -d --name web nginx:1.30-alpine > /dev/null; sleep 1
ps -eo comm | grep -oE "^(dockerd|containerd-shim)" | sort -u
docker info --format 'runtime: {{.DefaultRuntime}}'
ps -eo comm | grep -c "^runc"
```

```text [আউটপুট]
containerd-shim
dockerd
runtime: runc
0
```

`runc` নেই (০টি): চুলা জ্বালিয়ে চলে গেছে। Package থেকে বসানো Docker-এ `containerd` নামেও একটি আলাদা process দেখবেন, এখানে সে `dockerd`-এর ভেতরেই চলছে। Shim আছে বলেই dockerd restart হলেও container বাঁচতে পারে (`live-restore`)।

### ২. হাতে বানানো container

শুধু Linux-এর নিজের হাতিয়ার দিয়ে (Linux-এ `sudo` লাগবে):

```bash
mkdir rootfs
docker export $(docker create alpine:3.24) | tar x -C rootfs
ls rootfs | head -5

unshare --pid --fork --mount --uts sh -c '
  hostname handmade
  mount -t proc proc rootfs/proc
  chroot rootfs /bin/sh -c "echo I am \$(hostname), I see:; ps; grep PRETTY /etc/os-release"'
hostname
```

```text [আউটপুট]
bin
dev
etc
home
lib
I am handmade, I see:
PID   USER     TIME  COMMAND
    1 root      0:00 /bin/sh -c echo I am $(hostname), I see:; ps; grep PRETTY /etc/os-release
    5 root      0:00 ps
PRETTY_NAME="Alpine Linux v3.24"
lab
```

`docker` ছাড়াই একটি container! নিজের hostname, নিজের process তালিকা, নিজের ফাইল। বাইরের hostname বদলায়নি।

### ৩. Namespace: কী **দেখতে** পায়

| Namespace | আলাদা করে |
| --- | --- |
| `pid` | process-এর তালিকা |
| `net` | network, port, IP |
| `mnt` | ফাইল ও folder |
| `uts` | hostname |
| `ipc` | process-দের ভাগ করা memory |
| `user` | user id ([rootless](./rootless)) |
| `cgroup` | cgroup-এর গাছ |

```bash
pid=$(docker inspect -f '{{.State.Pid}}' web)
for n in pid net mnt uts ipc user; do
  [ "$(readlink /proc/$pid/ns/$n)" = "$(readlink /proc/1/ns/$n)" ] && echo "$n: shared" || echo "$n: separate"
done
```

```text [আউটপুট]
pid: separate
net: separate
mnt: separate
uts: separate
ipc: separate
user: shared
```

`user` ভাগ করা: তাই container-এর root বাইরেও root!

### ৪. Cgroup: কতটুকু **পায়**

```bash
docker update --memory 100m --memory-swap 100m web > /dev/null
cat $(find /sys/fs/cgroup -path "*$(docker inspect -f '{{.Id}}' web)*" -name memory.max | head -1)
```

```text [আউটপুট]
104857600
```

[সীমার অধ্যায়ে](./resource-management) যা দিয়েছি, আসলে একটি ফাইলে একটি সংখ্যা।

### ৫. Overlay: স্বচ্ছ কাগজ, সত্যি সত্যি

```bash
mkdir -p lower upper work merged && echo "from the image" > lower/a.txt
mount -t tmpfs tmpfs work && mkdir work/u work/w
mount -t overlay overlay -o lowerdir=lower,upperdir=work/u,workdir=work/w merged
echo "changed in the container" > merged/a.txt && echo new > merged/b.txt
cat lower/a.txt; ls work/u
umount merged work
```

```text [আউটপুট]
from the image
a.txt
b.txt
```

নিচের কাগজ (image) অক্ষত, বদল গেছে উপরেরটিতে। একে বলে **copy-on-write**, একটি image থেকে হাজার container হয় এভাবেই।

### ৬. OCI: সবার মেনে চলা মাপ

জাহাজের container-এর মাপ যেমন সারা পৃথিবীতে এক:

| মান | ঠিক করে |
| --- | --- |
| OCI Image | image-এর ভেতরের গঠন |
| OCI Runtime | container কীভাবে চালু হবে (`runc`, `crun`, gVisor) |
| OCI Distribution | registry-র সাথে কথা |
| CRI, CNI, CSI | Kubernetes যেভাবে runtime, network, storage-এর সাথে কথা বলে |

```bash
docker save alpine:3.24 | tar t | cut -d/ -f1 | sort -u
docker save alpine:3.24 | tar xO oci-layout
```

```text [আউটপুট]
blobs
index.json
manifest.json
oci-layout
{"imageLayoutVersion":"1.0.0"}
```

তাই Docker দিয়ে বানানো image [Podman বা Kubernetes](./alternatives)-এও চলে।

## বলুন তো, কী হবে?

`docker run -d` দিয়ে একটি container চলছে। CLI-র `docker` process কি এখনো চলছে? `runc`?

::: details উত্তর দেখুন
দুটির কোনোটিই না। CLI order দিয়ে চলে গেছে, `runc` container বানিয়ে চলে গেছে। আছে `dockerd`, `containerd`, একটি shim, আর আপনার process।
:::

## সাধারণ ভুল

**১. "Kubernetes Docker বাদ দিয়েছে, তাই Docker image চলবে না"।** বাদ গেছে শুধু মাঝের `dockershim`। Image তো OCI, দিব্যি চলে।

**২. Container-কে VM-এর মতো শক্ত দেয়াল ভাবা।** Kernel এক। অচেনা কোডে gVisor, Kata বা আলাদা VM।

**৩. `/var/lib/docker`-এর ফাইল হাতে বদলানো।** সব এলোমেলো হয়। `docker` কমান্ড দিয়েই।

## পাঁচ লাইনে সারাংশ

1. CLI, dockerd, containerd, shim, runc।
2. Namespace: কী দেখে। Cgroup: কতটুকু পায়।
3. Overlay: image নিচে, বদল উপরে।
4. OCI সবার এক মাপ।
5. Container মানে সাজানো একটি process।

## নিজেকে যাচাই করুন

**১. `dockerd` restart করলে container মরে?**

::: details উত্তর
নিজে থেকে হ্যাঁ। `daemon.json`-এ `"live-restore": true` দিলে না।
:::

**২. containerd সরাসরি ব্যবহার করা যায়?**

::: details উত্তর
যায়, `ctr` বা `nerdctl` দিয়ে। Kubernetes ঠিক তাই করে।
:::

## হাতে-কলমে

চলন্ত `web` container-এর network namespace-এ ঢুকে (docker exec ছাড়া) দেখুন সে কোন port-এ শুনছে।

::: details সমাধান
```bash
pid=$(docker inspect -f '{{.State.Pid}}' web)
nsenter --target $pid --net netstat -ltn | grep -o "0.0.0.0:80 "
```

```text [আউটপুট]
0.0.0.0:80
```
`docker exec` ভেতরে ঠিক এই কাজটিই করে: চলন্ত namespace-গুলোতে ঢুকে পড়ে।
:::

## রিভিশন

- রেস্তোরাঁর পাঁচ কর্মী কারা?
- Namespace আর cgroup-এর পার্থক্য এক লাইনে?
- Copy-on-write কী?
