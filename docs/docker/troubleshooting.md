# ৩৯. সমস্যা খোঁজা: ধাপে ধাপে

> **এই অধ্যায় শেষে পারবেন:** ভাঙা container দেখে আন্দাজ না করে, একটি নির্দিষ্ট ক্রমে কারণ বের করতে।
>
> **আগে জানা দরকার:** [ভেতরে উঁকি](./interaction), [Network-এর ভেতরে](./advanced-networking)

## গল্প দিয়ে শুরু

আলো জ্বলছে না। কেউ সোজা দেয়াল ভেঙে তার দেখতে শুরু করে? না: bulb, switch, fuse, পাড়ায় বিদ্যুৎ আছে কি না। সহজ থেকে কঠিন। Docker-এ ভয় পেয়ে সবাই প্রথমেই `prune` আর reinstall করে, অর্থাৎ দেয়াল ভাঙে।

## সহজ করে ভাবুন: পাঁচ প্রশ্নের সিঁড়ি

```mermaid
graph TD
    A["১. চলছে? docker ps -a"] --> B["২. কী বলছে? docker logs"]
    B --> C["৩. কেন মরল? inspect: ExitCode, OOMKilled"]
    C --> D["৪. ভেতরে ঠিক আছে? exec, --entrypoint sh"]
    D --> E["৫. পথ ঠিক আছে? port, network, volume"]
```

## টার্মিনালে দেখি

### ১. তিনটি রোগী

```bash
docker run -d --name one alpine:3.24 sh -c 'echo "cannot open /etc/app.conf"; exit 1' > /dev/null
docker run -d --name two -m 20m --memory-swap 20m python:3.14-slim python -c "x = bytearray(80_000_000)" > /dev/null
docker run -d --name three alpine:3.24 /start.sh > /dev/null 2>&1
sleep 2
for c in one two three; do
  echo "$c: $(docker inspect -f '{{.State.Status}}, exit {{.State.ExitCode}}, oom {{.State.OOMKilled}}' $c)"
done
docker logs one
docker inspect -f '{{.State.Error}}' three | grep -o 'exec: .*'
```

```text [আউটপুট]
one: exited, exit 1, oom false
two: exited, exit 137, oom true
three: created, exit 127, oom false
cannot open /etc/app.conf
exec: "/start.sh": stat /start.sh: no such file or directory
```

তিনটিই "চলে না", কিন্তু তিন কারণ: config নেই, memory কম, ফাইলই নেই।

### ২. সাথে সাথে মরে যায়, ঢুকব কীভাবে?

```bash
printf 'FROM alpine:3.24\nCOPY start.sh /start.sh\nCMD ["/start.sh"]\n' > Dockerfile
printf '#!/bin/bash\necho started\n' > start.sh && chmod +x start.sh
docker build -q -t broken . > /dev/null
docker run --rm broken 2>&1 | grep -o "exec /start.sh.*"
docker run --rm --entrypoint sh broken -c 'ls /start.sh; head -1 /start.sh; which bash || echo "there is no bash"'
```

```text [আউটপুট]
exec /start.sh: no such file or directory
/start.sh
#!/bin/bash
there is no bash
```

"no such file" কিন্তু ফাইল **আছে**! নেই প্রথম লাইনে লেখা `/bin/bash`। (একই বার্তা আসে Windows-এর লাইন-শেষ `\r\n` থাকলেও: `sed -i 's/\r$//' start.sh`।)

মরা container-এর ভেতরের অবস্থা দেখতে:

```bash
docker commit one snapshot > /dev/null && docker run --rm snapshot ls /etc/alpine-release
docker rmi -f snapshot > /dev/null
```

```text [আউটপুট]
/etc/alpine-release
```

### ৩. Shell-ও নেই এমন container

```bash
docker run -d --name bare gcr.io/distroless/python3-debian13 -m http.server 8000 > /dev/null; sleep 2
docker exec bare sh 2>&1 | grep -o "executable file not found.*"
docker run --rm --pid container:bare --network container:bare --cap-add SYS_PTRACE alpine:3.24 \
  sh -c 'ps -o args | grep "[h]ttp.server"; netstat -ltn | grep -o ":8000"; ls /proc/1/root/etc/passwd'
```

```text [আউটপুট]
executable file not found in $PATH
/usr/bin/python3.13 -m http.server 8000
:8000
/proc/1/root/etc/passwd
```

পাশের container-টি তার process, network এমনকি ফাইলও (`/proc/1/root`) দেখছে। Docker Desktop-এ `docker debug` একই কাজ করে।

### ৪. চেনা error-এর অভিধান

| বার্তা | কারণ | কী করবেন |
| --- | --- | --- |
| `Cannot connect to the Docker daemon` | Engine বন্ধ, ভুল context | Desktop খুলুন, `docker context show` |
| `port is already allocated` | Port দখল | `docker ps`, বা অন্য port |
| `exec format error` | ভুল chip | [Multi-arch](./multi-arch) |
| `no such file or directory` (exec-এ) | শুরুর লাইনের shell নেই, `\r\n` | উপরে |
| `permission denied` | `+x` নেই, বা `USER`-এর অধিকার নেই | `COPY --chmod=755`, `chown` |
| `no space left on device` | Disk বা inode শেষ | `docker system df`, [log](./container-logs) |
| `toomanyrequests` | Docker Hub-এর সীমা | `docker login` |
| `connection refused` | নাম ঠিক, port-এ কেউ নেই | চালু কি না, ভেতরের port |
| `could not translate host name` | আলাদা network, ভুল নাম | [Network](./networking) |
| Exit 137 | memory বা kill | `OOMKilled` |

### ৫. Build ভাঙলে

```bash
printf 'FROM alpine:3.24\nRUN echo step one > /one\nRUN cat /two\n' > Dockerfile
docker build --progress plain . 2>&1 | grep -E "ERROR|cat:" | head -2 | sed 's/^#[0-9]* [0-9.]* //'
printf 'FROM alpine:3.24 AS dbg\nRUN echo step one > /one\nFROM dbg\nRUN cat /two\n' > Dockerfile
docker build -q --target dbg -t dbg . > /dev/null && docker run --rm dbg ls /one
```

```text [আউটপুট]
cat: can't open '/two': No such file or directory
#6 ERROR: process "/bin/sh -c cat /two" did not complete successfully: exit code: 1
/one
```

`--progress plain` পুরো লেখা দেখায়। আর ভাঙা ধাপের ঠিক আগে একটি stage বসিয়ে `--target` দিয়ে থামলে, সেখানে ঢুকে কমান্ডটি হাতে চালানো যায়।

### ৬. Disk ভরলে, এই ক্রমে

```bash [চালাবেন না]
docker system df                       # কে খাচ্ছে?
docker builder prune                   # প্রায়ই সবচেয়ে বড়, নিরাপদ
docker image prune                     # নামহীন image
docker container prune                 # থামা container (লেখা থাকলে আগে দেখুন)
docker volume ls -f dangling=true      # শুধু দেখা! মোছার আগে ভেতরে কী আছে জানুন
```

### ৭. সাহায্য চাওয়ার আগে

`docker version`, পুরো কমান্ড, পুরো error, `docker logs`-এর শেষ ৩০ লাইন, আর Dockerfile। **Password মুছে।** আর সমস্যাটি ছোট করে আনুন: অর্ধেক সময় ছোট করতে করতেই কারণ বেরিয়ে আসে।

## বলুন তো, সমস্যা কোথায়?

`docker ps`: "Up 2 minutes"। `docker logs`: "listening on 127.0.0.1:3000"। `-p 3000:3000` আছে। Browser: "connection reset"।

::: details উত্তর দেখুন
Log-ই বলে দিয়েছে: app শুনছে `127.0.0.1`-এ। `0.0.0.0`-তে শোনান ([Port](./ports))। সিঁড়ির দ্বিতীয় ধাপেই উত্তর, network খুঁড়তে হয়নি।
:::

## সাধারণ ভুল

**১. প্রথমেই `docker system prune -a`।** প্রমাণও মুছে যায়, ডেটাও যেতে পারে।

**২. একসাথে তিনটি জিনিস বদলানো।** কোনটিতে ঠিক হলো জানবেন না। একবারে একটি।

**৩. Error-এর শেষ লাইন শুধু পড়া।** আসল কারণ প্রায়ই **প্রথম** error-এ।

## পাঁচ লাইনে সারাংশ

1. চলছে? কী বলছে? কেন মরল? ভেতরে? পথ?
2. মরা container খুলতে `--entrypoint sh`।
3. Shell না থাকলে পাশের container।
4. একবারে একটি বদল।
5. `prune` তদন্তের পরে, আগে নয়।

## নিজেকে যাচাই করুন

**১. `docker inspect`-এ `OOMKilled: false`, তবু 137?**

::: details উত্তর
কেউ `kill` দিয়েছে, `stop`-এর সময় পেরিয়েছে, বা পুরো server-এর memory শেষ হয়ে Linux মেরেছে (`dmesg` দেখুন)।
:::

**২. Container ঠিক, কিন্তু ধীর।**

::: details উত্তর
`docker stats`-এ CPU সীমায় ঠেকেছে কি না, তারপর database, তারপর disk (macOS/Windows-এ bind mount)।
:::

## হাতে-কলমে

এই container-টি কেন তৈরি হয় কিন্তু কাজ করে না, সিঁড়ি ধরে বের করুন ও ঠিক করুন: `docker run -d --name shop -p 8080:80 -e PORT=3000 app`, যেখানে app `PORT`-এ শোনে।

::: details সমাধান
```bash
printf 'FROM python:3.14-slim\nCMD ["sh", "-c", "echo listening on $PORT; python -m http.server $PORT"]\n' | docker build -q -t app - > /dev/null
docker run -d --name shop -p 8080:80 -e PORT=3000 app > /dev/null; sleep 2
docker logs shop | head -1
curl -s -o /dev/null -m 3 localhost:8080 || echo "nothing on 8080"
docker rm -f shop > /dev/null && docker run -d --name shop -p 8080:3000 -e PORT=3000 app > /dev/null; sleep 2
curl -s -o /dev/null -w '%{http_code}\n' localhost:8080
```

```text [আউটপুট]
listening on 3000
nothing on 8080
200
```
:::

## রিভিশন

- সিঁড়ির পাঁচ ধাপ বলুন।
- "no such file" অথচ ফাইল আছে, কেন?
- সাহায্য চাইতে কী কী দেবেন?
