# ১. Docker কী, আর কেন

> **এই অধ্যায় শেষে পারবেন:** Container কী, virtual machine থেকে কোথায় আলাদা, আর image ও container-এর সম্পর্ক নিজের ভাষায় বলতে।
>
> **আগে জানা দরকার:** কিছুই না, শুধু টার্মিনাল খুলতে পারলেই চলবে।

## গল্প দিয়ে শুরু

রিনা একটি app বানাল, তার laptop-এ চমৎকার চলে। করিমের computer-এ দিল: "Python-এর version মেলে না"। Server-এ তুলল: "একটি library নেই"। তিন জায়গা, তিন রকম কান্না, আর একটাই উত্তর: "**আমার computer-এ তো চলছিল!**"

করিম বলল, "তাহলে তোমার computer-টাই পাঠিয়ে দাও।" মজা করে বলা, কিন্তু Docker প্রায় সেটাই করে।

## সহজ করে ভাবুন: জাহাজের container

আগে জাহাজে মাল উঠত বস্তা, ড্রাম, ঝুড়ি আলাদা আলাদা ভাবে। তুলতে সপ্তাহ লাগত, অর্ধেক ভাঙত। তারপর এলো এক মাপের লোহার বাক্স। ভেতরে আম না গাড়ি, crane-এর জানার দরকার নেই। **যেকোনো বাক্স, যেকোনো জাহাজে, একই নিয়মে।**

Docker container-ও তাই। ভেতরে আপনার app, ঠিক version-এর Python, সব library। যে computer-এ Docker আছে, সেখানেই একইভাবে চলে।

| শব্দ | রান্নাঘরের ভাষায় |
| --- | --- |
| **Dockerfile** | রেসিপি, কাগজে লেখা |
| **Image** | রেসিপি মেনে বানানো, ফ্রিজে রাখা তৈরি খাবার (বদলায় না) |
| **Container** | গরম করে পাতে দেওয়া খাবার (চলছে, একটি image থেকে যত খুশি) |
| **Registry** | খাবারের দোকান, যেমন Docker Hub |

## টার্মিনালে দেখি

### ১. প্রথম container

(এখনো Docker বসাননি? [পরের অধ্যায়ে](./installation) বসাবেন। এখানে শুধু দেখুন।)

```bash
docker run hello-world
```

```text [আউটপুট]
Hello from Docker!
This message shows that your installation appears to be working correctly.

To generate this message, Docker took the following steps:
 1. The Docker client contacted the Docker daemon.
 2. The Docker daemon pulled the "hello-world" image from the Docker Hub.
    (amd64)
 3. The Docker daemon created a new container from that image which runs the
    executable that produces the output you are currently reading.
 4. The Docker daemon streamed that output to the Docker client, which sent it
    to your terminal.

To try something more ambitious, you can run an Ubuntu container with:
 $ docker run -it ubuntu bash

Share images, automate workflows, and more with a free Docker ID:
 https://hub.docker.com/

For more examples and ideas, visit:
 https://docs.docker.com/get-started/
```

এক কমান্ডে যা হলো: image নেই দেখে Docker Hub থেকে নামল, সেটি থেকে container তৈরি হলো, চলল, লেখা ছাপাল, থামল।

### ২. অন্য জগতের একটি computer

```bash
docker run --rm alpine:3.24 cat /etc/os-release
docker run --rm python:3.14-slim python --version
docker run --rm python:3.13-slim python --version
```

```text [আউটপুট]
NAME="Alpine Linux"
ID=alpine
VERSION_ID=3.24.4
PRETTY_NAME="Alpine Linux v3.24"
HOME_URL="https://alpinelinux.org/"
BUG_REPORT_URL="https://gitlab.alpinelinux.org/alpine/aports/-/issues"
Python 3.14.11
Python 3.13.18
```

আপনার computer-এ Python না থাকলেও চলে, আর দুই version পাশাপাশি থাকে, ঝগড়া নেই।

### ৩. Virtual Machine থেকে আলাদা কোথায়

```mermaid
graph TD
    subgraph VM["Virtual Machine"]
        A1["App"] --> G1["পুরো Guest OS"]
        G1 --> H1["Hypervisor"]
        H1 --> X1["Hardware"]
    end
    subgraph C["Container"]
        A2["App + library"] --> D2["Docker"]
        D2 --> K2["Host-এর kernel"]
        K2 --> X2["Hardware"]
    end
```

| | Virtual Machine | Container |
| --- | --- | --- |
| ভেতরে | পুরো OS, নিজের kernel | শুধু app ও তার library |
| চালু হতে | প্রায় এক মিনিট | এক সেকেন্ডের কম |
| আকার | কয়েক GB | কয়েক MB থেকে কয়েকশো MB |
| আলাদা থাকা | বেশি শক্ত | kernel ভাগ করে, একটু কম |

VM হলো আলাদা **বাড়ি**, container একই দালানের আলাদা **ফ্ল্যাট**: দেয়াল নিজের, ভিত্তি (kernel) সবার এক। প্রমাণ:

```bash
[ "$(uname -r)" = "$(docker run --rm alpine:3.24 uname -r)" ] && echo "same kernel"
```

```text [আউটপুট]
same kernel
```

### ৪. Container আসলে একটি process

```bash
docker run -d --name napper alpine:3.24 sleep 300 > /dev/null
ps | grep -q "[s]leep 300" && echo "outside: just another process"
docker exec napper ps
docker rm -f napper
```

```text [আউটপুট]
outside: just another process
PID   USER     TIME  COMMAND
    1 root      0:00 sleep 300
    7 root      0:00 ps
napper
```

বাইরে থেকে (Linux-এ) এটি আর দশটা process-এর মতোই। ভেতর থেকে মনে হয় সে একাই আছে, এমনকি নিজেকে ১ নম্বর দেখে। এই "চোখে ঠুলি" পরানোর কাজ Linux-এর **namespace**, আর কতটুকু CPU ও memory পাবে তা ঠিক করে **cgroup**। বিস্তারিত [ভেতরের কথায়](./architecture)।

### ৫. কোথায় কাজে লাগে, কোথায় নয়

**কাজে লাগে:** team-এর সবার একই পরিবেশ, এক কমান্ডে database চালু, test, server-এ একইভাবে deploy।

**দরকার নেই:** একটি ছোট script, একটি সাধারণ static site (hosting-ই যথেষ্ট), বা desktop-এর জানালাওয়ালা app।

## বলুন তো, ডেটা কোথায় গেল?

```bash
docker run --rm alpine:3.24 sh -c 'echo "important" > /note.txt; cat /note.txt'
docker run --rm alpine:3.24 cat /note.txt
```

::: details উত্তর দেখুন
```text [আউটপুট]
important
cat: can't open '/note.txt': No such file or directory
```

দুটি আলাদা container! প্রথমটির লেখা প্রথমটির সাথেই মুছে গেছে। Image একই থাকে, প্রতিটি container নতুন পাতে নতুন খাবার। ডেটা রাখতে [volume](./volumes) লাগে।
:::

## সাধারণ ভুল

**১. Image আর container গুলিয়ে ফেলা।** Image হলো ছাঁচ, container হলো তা দিয়ে বানানো চলন্ত জিনিস।

**২. Container-কে ছোট VM ভাবা।** একটি container-এ একটি প্রধান কাজ। ভেতরে ঢুকে হাতে software বসানো নয়, [Dockerfile](./dockerfile-basics) লিখুন।

**৩. "Docker মানেই নিরাপদ" ভাবা।** Kernel ভাগ করা, তাই সাবধানতা লাগে: [Security](./security-basics)।

## পাঁচ লাইনে সারাংশ

1. Docker app আর তার পরিবেশ একসাথে বাঁধে।
2. Dockerfile রেসিপি, image তৈরি খাবার, container পাতের খাবার।
3. VM আলাদা বাড়ি, container আলাদা ফ্ল্যাট।
4. Container আসলে আলাদা করে রাখা একটি process।
5. Container মুছলে ভেতরের লেখাও যায়।

## নিজেকে যাচাই করুন

**১. Windows-এর Docker-এ Linux container চলে কীভাবে?**

::: details উত্তর
ভেতরে একটি ছোট Linux VM (WSL 2) চলে, container-গুলো তার kernel ব্যবহার করে।
:::

**২. একটি image থেকে কয়টি container হয়?**

::: details উত্তর
যত খুশি। Image বদলায় না, তাই ভাগ করা যায়।
:::

## হাতে-কলমে

তিনটি আলাদা Linux (`alpine:3.24`, `python:3.14-slim`, `nginx:1.30-alpine`) চালিয়ে প্রতিটির নাম (`PRETTY_NAME`) দেখুন।

::: details সমাধান
```bash
for image in alpine:3.24 python:3.14-slim nginx:1.30-alpine; do
  echo "$image: $(docker run --rm $image grep PRETTY_NAME /etc/os-release)"
done
```

```text [আউটপুট]
alpine:3.24: PRETTY_NAME="Alpine Linux v3.24"
python:3.14-slim: PRETTY_NAME="Debian GNU/Linux 13 (trixie)"
nginx:1.30-alpine: PRETTY_NAME="Alpine Linux v3.24"
```
:::

## রিভিশন

- চারটি শব্দ রান্নাঘরের ভাষায় বলুন।
- VM আর container-এর আসল পার্থক্য কী?
- Container-এর ভেতরে লেখা ফাইল কখন হারায়?
