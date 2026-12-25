# ৪৯. Interview প্রস্তুতি ও Cheat Sheet

> **এই অধ্যায় শেষে পারবেন:** Docker-এর সবচেয়ে বেশি আসা প্রশ্নে নিজের ভাষায় উত্তর দিতে, আর রোজকার কমান্ড এক পাতায় পেতে।
>
> **আগে জানা দরকার:** পুরো বই

## গল্প দিয়ে শুরু

দুজনকে জিজ্ঞেস করা হলো, "Container কী?" প্রথমজন সংজ্ঞা মুখস্থ বলল। দ্বিতীয়জন বলল, "একটি process, যে ভাবে সে একা। একবার আমার container ১৩৭ দিয়ে মরছিল, তখন বুঝলাম..."। চাকরিটা দ্বিতীয়জনের। কারণ সে **করেছে**।

## সহজ করে ভাবুন: উত্তরের তিন ধাপ

1. **এক লাইনে** সোজা উত্তর
2. **কেন**, বা কোনটির সাথে পার্থক্য
3. **নিজের একটি ঘটনা**, যত ছোটই হোক

না জানলে বলুন: "জানি না, তবে এভাবে খুঁজতাম..."। এটিও ভালো উত্তর। আগে নিজে বলুন, তারপর উত্তর খুলুন।

## টার্মিনালে দেখি

### ১. ভিত্তি

**১. Container আর VM-এর পার্থক্য?**

::: details উত্তর
VM-এর নিজের পুরো OS ও kernel থাকে। Container host-এর kernel-ই ব্যবহার করে, শুধু namespace ও cgroup দিয়ে আলাদা করা process। তাই হালকা ও দ্রুত, কিন্তু দেয়াল পাতলা। ([ভেতরের কথা](./architecture))
:::

**২. Image আর container?**

::: details উত্তর
Image রেসিপি (বদলায় না), container রান্না করা খাবার। এক image থেকে অনেক container। উপরে শুধু একটি লেখার layer যোগ হয়। ([Images](./images))
:::

**৩. `docker run` দিলে কী কী ঘটে?**

::: details উত্তর
CLI API দিয়ে daemon-কে বলে → image না থাকলে নামে → containerd-কে ডাকে → runc namespace ও cgroup বানিয়ে process চালু করে → network ও port জোড়া লাগে।
:::

**৪. Container কেন সাথে সাথে থেমে যায়?**

::: details উত্তর
তার প্রধান process (PID 1) শেষ হয়েছে। `docker logs` ও exit code দেখি। ([জীবনচক্র](./lifecycle))
:::

**৫. Exit code ১৩৭, ১৪৩, ১২৭?**

::: details উত্তর
১৩৭: SIGKILL (প্রায়ই memory, `OOMKilled` দেখি)। ১৪৩: SIGTERM-এ থেমেছে। ১২৭: কমান্ড নেই।
:::

### ২. Dockerfile

**৬. `CMD` আর `ENTRYPOINT`?**

::: details উত্তর
`ENTRYPOINT` স্থির প্রোগ্রাম, `CMD` তার default argument, যা `docker run`-এর শেষে লিখে বদলানো যায়। একা `CMD` হলে পুরোটাই বদলায়। ([Instruction](./dockerfile-instructions))
:::

**৭. `COPY` আর `ADD`?**

::: details উত্তর
`COPY` শুধু কপি, তাই default। `ADD` URL ও git আনতে আর tar খুলতে পারে, সেটি দরকার হলেই।
:::

**৮. Exec form কেন ভালো?**

::: details উত্তর
`["node","server.js"]` লিখলে app নিজে PID 1, তাই SIGTERM পায় ও গুছিয়ে থামে। Shell form-এ মাঝে `sh` বসে থাকে।
:::

**৯. Build ধীর। কী করবেন?**

::: details উত্তর
যা কম বদলায় তা আগে (dependency-র ফাইল, তারপর code), `.dockerignore`, cache mount, CI-তে registry cache। ([Cache](./cache-optimization))
:::

**১০. Image ১.২ GB, ছোট করুন।**

::: details উত্তর
আগে `docker history`-তে দেখি কোনটি বড়। তারপর multi-stage, slim/distroless base, একই `RUN`-এ পরিষ্কার, `.dockerignore`। ([Image ছোট করা](./image-optimization))
:::

### ৩. ডেটা, Network, Compose

**১১. Volume আর bind mount?**

::: details উত্তর
Volume Docker দেখাশোনা করে, production-এর ডেটায়। Bind mount host-এর নির্দিষ্ট folder, development-এ। ([Volume](./volumes))
:::

**১২. দুই container কথা বলে কীভাবে?**

::: details উত্তর
নিজের বানানো একই network-এ নাম দিয়ে। Default bridge-এ নাম চলে না। `localhost` মানে container নিজে। ([Network](./networking))
:::

**১৩. `EXPOSE` আর `-p`?**

::: details উত্তর
`EXPOSE` শুধু লেখা, দরজা খোলে `-p`।
:::

**১৪. `depends_on` দিলেও app database পায় না কেন?**

::: details উত্তর
সাধারণ `depends_on` শুধু container চালু হওয়া দেখে, প্রস্তুত হওয়া নয়। Health check + `condition: service_healthy`, আর app-এ আবার চেষ্টা। ([Health check](./healthchecks))
:::

**১৫. Database container-এ রাখবেন?**

::: details উত্তর
Development ও test-এ অবশ্যই। Production-এ পারা যায়, যদি volume, নিয়মিত backup ও **ফেরানোর মহড়া** থাকে। Team ছোট হলে managed নেওয়াই নিশ্চিন্ত।
:::

### ৪. Production ও নিরাপত্তা

**১৬. Container নিরাপদ করবেন কীভাবে?**

::: details উত্তর
root নয়, `--cap-drop ALL`, `--read-only`, `no-new-privileges`, সীমা, socket mount নয়, ছোট ও নতুন base, scan। ([Security](./security-basics))
:::

**১৭. Password কোথায়?**

::: details উত্তর
Image-এ, `ENV`-এ বা build arg-এ নয়। চলার সময় secret ফাইল, build-এর সময় `--mount=type=secret`। ([Secret](./secrets))
:::

**১৮. `docker` group-এ কাউকে যোগ করা কি ঠিক?**

::: details উত্তর
সেটি কার্যত root দেওয়া: পুরো host mount করা যায়। ভাগের server-এ rootless। ([Rootless](./rootless))
:::

**১৯. `latest` কেন এড়ান?**

::: details উত্তর
কোন version চলছে বলা যায় না, ফেরানোও যায় না। `sha-...` বা পূর্ণ version, আর production-এ digest। ([Tag](./tagging-strategy))
:::

**২০. রাত ৩টায় app বন্ধ। প্রথম পাঁচ মিনিট?**

::: details উত্তর
`docker ps -a` (চলছে?), `docker logs --tail 100`, `inspect` (exit code, OOM), `docker stats` ও `df -h`। আগে সেবা ফেরাই (rollback), তারপর কারণ খুঁজি। ([সমস্যা খোঁজা](./troubleshooting))
:::

**২১. Compose, Swarm, না Kubernetes?**

::: details উত্তর
এক server: Compose। অনেক server, নিজে বাড়া, বড় team: Kubernetes। ([তুলনা](./docker-vs-k8s))
:::

**২২. Monolith থেকে microservice কখন?**

::: details উত্তর
যখন আলাদা team আলাদা গতিতে deploy করতে চায়, বা একটি অংশের চাপ একেবারে আলাদা। শুধু fashion-এর জন্য নয়।
:::

### ৫. Cheat sheet

| কাজ | কমান্ড |
| --- | --- |
| চালানো | `docker run -d --name web -p 8080:80 nginx` |
| একবার চালিয়ে মোছা | `docker run --rm -it alpine sh` |
| সব দেখা | `docker ps -a` |
| লেখা দেখা | `docker logs -f --tail 100 web` |
| ভেতরে ঢোকা | `docker exec -it web sh` |
| কপি | `docker cp web:/etc/nginx/nginx.conf .` |
| খুঁটিনাটি | `docker inspect web` |
| কে কত খাচ্ছে | `docker stats --no-stream` |
| Build | `docker build -t shop:1.0 .` |
| Layer দেখা | `docker history shop:1.0` |
| Volume | `docker volume create data`, `-v data:/path` |
| Network | `docker network create shop-net`, `--network shop-net` |
| Compose চালু | `docker compose up -d --build --wait` |
| Compose বন্ধ | `docker compose down` (সাথে `-v` দিলে **ডেটাও যায়**) |
| জায়গা দেখা | `docker system df` |
| পরিষ্কার | `docker image prune`, `docker builder prune` |

::: warning এই দুটির আগে থামুন
`docker compose down -v` আর `docker system prune --volumes`: ডেটা মোছে, ফেরত নেই।
:::

### ৬. এরপর কী?

- নিজের একটি app এই বইয়ের নিয়মে তুলুন, link CV-তে দিন
- পরের বই: [System Design](../system-design/), [Networking](../networking/)
- মূল লেখা: [docs.docker.com](https://docs.docker.com/)

## বলুন তো, ধরা পড়ল?

প্রার্থী বলল, "আমি production-এ সবসময় `docker compose down && docker compose up` দিয়ে update দিই।" আপনি প্রশ্নকর্তা হলে কী জিজ্ঞেস করতেন?

::: details উত্তর দেখুন
"মাঝের সময়টুকু site কোথায় থাকে?" `down` সব নামিয়ে দেয়, database-সহ। `up -d` একাই শুধু বদলানোটি নতুন করে বানায়। আর নতুনটি খারাপ হলে ফেরার উপায় কী, সেটিও।
:::

## সাধারণ ভুল

**১. CV-তে "Docker expert", প্রশ্নে `CMD` আটকায়।** যা করেছেন তাই লিখুন, সেটিই গভীরভাবে জানুন।

**২. শুধু কমান্ড মুখস্থ।** প্রশ্ন হয় "কেন"। প্রতিটির কারণ বলুন।

**৩. প্রশ্ন না বুঝেই উত্তর।** জিজ্ঞেস করুন: "এক server, না অনেক?" ভালো engineer প্রশ্ন করে।

## পাঁচ লাইনে সারাংশ

1. এক লাইন, কেন, নিজের ঘটনা।
2. না জানলে খোঁজার পথ বলুন।
3. ১৩৭, PID 1, cache, volume: বারবার আসে।
4. আগে সেবা ফেরানো, পরে কারণ।
5. করে শেখা কথা আলাদা শোনায়।

## নিজেকে যাচাই করুন

**১. Docker-এর certificate নেওয়া লাগবে?**

::: details উত্তর
বেশিরভাগ চাকরিতে না। একটি চলন্ত project তার চেয়ে বেশি বলে।
:::

**২. কতদিনে তৈরি হওয়া যায়?**

::: details উত্তর
এই বইয়ের সব project নিজের হাতে করলে শুরুর পদের জন্য ভালো প্রস্তুতি।
:::

## হাতে-কলমে

শেষ পরীক্ষা: বই না দেখে ১৫ মিনিটে একটি web app-এর `Dockerfile` (root নয়, health check-সহ) আর `compose.yaml` (volume-সহ database) লিখে চালান। কোথায় আটকালেন লিখে রাখুন, ওই অধ্যায়টিই আবার পড়বেন।

::: details সমাধান
নিজের কাজ মেলান [Dockerfile-এর নিয়ম](./dockerfile-best-practices) আর [API project](./project-flask-app)-এর সাথে। আটকানো মানে ব্যর্থতা নয়, পরের পড়ার তালিকা।
:::

## রিভিশন

- উত্তরের তিন ধাপ?
- রাত ৩টার প্রথম পাঁচ মিনিট?
- কোন দুটি কমান্ড ডেটা মোছে?
