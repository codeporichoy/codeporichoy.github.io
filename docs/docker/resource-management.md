# ৩৪. CPU ও Memory-র সীমা

> **এই অধ্যায় শেষে পারবেন:** একটি container যেন পুরো server না খেয়ে ফেলে, আর সীমা ঠিক কত হবে তা মেপে বসাতে।
>
> **আগে জানা দরকার:** [জীবনচক্র](./lifecycle), [Compose-এর অংশ](./docker-compose-services)

## গল্প দিয়ে শুরু

বিয়ের বাড়িতে buffet। একজন এসে পুরো কাবাবের ট্রে নিয়ে বসে গেল, বাকি ২০০ জন দাঁড়িয়ে। Server-এও তাই: রিপোর্ট বানানোর একটি container সব memory খেল, আর Linux জায়গা খালি করতে মেরে ফেলল **database-কে**। দোষ একজনের, শাস্তি আরেকজনের।

## সহজ করে ভাবুন: প্লেটের মাপ

| | পেরোলে কী হয় |
| --- | --- |
| **Memory** (`-m 256m`) | মেরে ফেলা (OOM, exit 137), কারণ memory ধার দেওয়া যায় না |
| **CPU** (`--cpus 1.5`) | শুধু **ধীর** হয়, মরে না |

না বললে কোনো সীমাই নেই। প্লেটের এই মাপ রাখে Linux-এর **cgroup**।

## টার্মিনালে দেখি

### ১. Memory পেরোলে

```bash
docker run --name greedy -m 64m --memory-swap 64m python:3.14-slim python -c "
data = []
while True:
    data.append(bytearray(10_000_000))
    print(len(data) * 10, 'MB', flush=True)"
echo "exit code: $?"
docker inspect -f 'killed for memory: {{.State.OOMKilled}}' greedy
```

```text [আউটপুট]
10 MB
20 MB
30 MB
40 MB
50 MB
60 MB
exit code: 137
killed for memory: true
```

`--memory-swap` একই দিলে swap-ও নেই, আচরণ পরিষ্কার। না দিলে memory-র সমান swap পায়, app খুব ধীর হয়ে ঝুলে থাকে।

### ২. CPU পেরোলে

```bash
work='import time; s=time.time(); sum(i*i for i in range(6_000_000)); print(time.time()-s)'
full=$(docker run --rm --cpus 1 python:3.14-slim python -c "$work")
quarter=$(docker run --rm --cpus 0.25 python:3.14-slim python -c "$work")
python3 -c "print('about 4 times slower' if 2.5 < $quarter/$full < 7 else ('ratio', $quarter/$full))"
```

```text [আউটপুট]
about 4 times slower
```

### ৩. দেখা

```bash
docker run -d --name web -m 128m --cpus 0.5 nginx:1.30-alpine > /dev/null; sleep 1
docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}'
docker exec web cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/cpu.max
```

```text [আউটপুট]
NAME      CPU %     MEM USAGE / LIMIT
web       0.00%     10MiB / 128MiB
134217728
50000 100000
```

`cpu.max`-এর `50000 100000` মানে প্রতি ১০০ মিলিসেকেন্ডে ৫০: আধা CPU।

### ৪. App কি সীমা জানে?

```bash
docker run --rm --cpus 1 -m 256m python:3.14-slim python -c "import os; print('python sees one cpu:', os.cpu_count() == 1)"
docker run --rm --cpus 1 -m 256m node:26-alpine node -e "console.log('node heap limit below 256 MB:', require('v8').getHeapStatistics().heap_size_limit < 256e6)"
```

```text [আউটপুট]
python sees one cpu: False
node heap limit below 256 MB: false
```

অনেক program computer-এর **মোট** CPU দেখে, নিজের ভাগ নয়। তাই ১৬ CPU-র server-এ gunicorn ৩৩টি worker খুলে বসে, আর memory শেষ। নিজে বলে দিন: `--workers 2`, `PYTHON_CPU_COUNT=1`, Java-তে `-XX:MaxRAMPercentage=75`।

### ৫. চলন্ত অবস্থায় বদলানো

```bash
docker update --memory 256m --memory-swap 256m --cpus 1 web
docker inspect -f '{{.HostConfig.Memory}}' web
```

```text [আউটপুট]
web
268435456
```

### ৬. Compose-এ

```yaml
services:
  api:
    mem_limit: 512m
    mem_reservation: 256m     # চাপে পড়লে অন্তত এটুকু
    cpus: 1
    pids_limit: 200           # অসংখ্য process বানিয়ে আটকে ফেলা (fork bomb) ঠেকায়
```

`deploy.resources.limits` রূপটিও চলে, [Swarm](./swarm-stack)-এ সেটিই লাগে।

### ৭. সংখ্যাটি কত হবে?

1. সীমা ছাড়া চালান, আসল কাজের মতো চাপ দিন, `docker stats`-এ সর্বোচ্চ দেখুন
2. **সর্বোচ্চের দেড় গুণ** দিয়ে শুরু
3. সব container-এর যোগফল যেন server-এর memory-র ৮০%-এর মধ্যে থাকে
4. [Monitoring](./monitoring)-এ নজর রেখে ঠিক করুন

ধীর মনে হলে আগে দেখুন আটকাচ্ছে কোথায়: CPU সীমায়, memory-তে, disk-এ, না database-এর query-তে। আন্দাজে সীমা বাড়ানো সমাধান নয়।

## বলুন তো, কে মরবে?

Server-এ ৪ GB। Database-এ সীমা নেই, ৩ GB নিচ্ছে। `report` container-এ সীমা নেই, হঠাৎ ২ GB চাইল।

::: details উত্তর দেখুন
হয়তো database! Memory ফুরালে Linux একজনকে বেছে মারে, আর প্রায়ই সবচেয়ে **বড়**টিকে। `report`-এ `-m 512m` দিলে শুধু সে-ই মরত।
:::

## সাধারণ ভুল

**১. Java, Node, Postgres-এ শুধু container-এর সীমা।** ভেতরের program-কেও বলুন (`shared_buffers`, `--max-old-space-size`), নইলে সীমায় ধাক্কা খেয়ে মরে।

**২. `--oom-kill-disable`।** পুরো server জমে যেতে পারে।

**৩. সীমা একদম টায় টায়।** দিনের ব্যস্ত সময়ে মরবে। হাতে জায়গা রাখুন।

## পাঁচ লাইনে সারাংশ

1. সীমা না দিলে পুরো server-ই তার।
2. Memory পেরোলে মৃত্যু, CPU পেরোলে ধীর।
3. 137 আর `OOMKilled` মিলিয়ে দেখুন।
4. App-কেও সীমা জানান।
5. মেপে দেড় গুণ দিন।

## নিজেকে যাচাই করুন

**১. `--cpus 2` মানে কি দুটি নির্দিষ্ট CPU?**

::: details উত্তর
না, দুটির সমান সময়। নির্দিষ্ট করতে `--cpuset-cpus 0,1`।
:::

**২. GPU দেব কীভাবে?**

::: details উত্তর
NVIDIA Container Toolkit বসিয়ে `docker run --gpus all`।
:::

## হাতে-কলমে

এমন container চালান যা ২০টির বেশি process বানাতে পারে না, আর প্রমাণ করুন।

::: details সমাধান
```bash
docker run --rm --pids-limit 20 alpine:3.24 sh -c 'for i in $(seq 40); do sleep 2 & done; wait' 2>&1 | grep -o "can't fork.*" | head -1
```

```text [আউটপুট]
can't fork: Resource temporarily unavailable
```
:::

## রিভিশন

- Memory আর CPU পেরোনোর ফল কীভাবে আলাদা?
- App কেন নিজের সীমা দেখে না?
- সীমা ঠিক করার চার ধাপ?
