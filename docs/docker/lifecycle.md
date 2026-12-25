# ৪. Container-এর জীবনচক্র

> **এই অধ্যায় শেষে পারবেন:** Container-এর অবস্থা, exit code আর restart নিয়ম বুঝে ঠিকভাবে থামাতে ও চালু রাখতে।
>
> **আগে জানা দরকার:** [docker run](./containers)

## গল্প দিয়ে শুরু

রাত ৩টায় server restart হলো। সকালে দেখা গেল website বন্ধ, database-ও বন্ধ। কেউ ভাঙেনি, শুধু **কেউ বলে দেয়নি** যে আবার চালু হতে হবে। আরেকদিন `docker kill` দিয়ে database থামানো হলো, পরদিন তথ্যে গোলমাল। চালু, থামা, পড়ে যাওয়া: প্রতিটির নিয়ম আছে।

## সহজ করে ভাবুন: ঘুমানো, জ্ঞান হারানো

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Created: create
    Created --> Running: start
    Running --> Paused: pause
    Paused --> Running: unpause
    Running --> Exited: stop / কাজ শেষ
    Exited --> Running: start
    Exited --> [*]: rm
```

- `stop`: "গুছিয়ে নিয়ে শুয়ে পড়ো", ১০ সেকেন্ড সময়
- `kill`: বিদ্যুৎ কেটে দেওয়া
- `pause`: "যেমন আছ, জমে থাকো"

## টার্মিনালে দেখি

### ১. অবস্থাগুলো দেখা

```bash
docker create --name web nginx:1.30-alpine > /dev/null
docker ps -a --format '{{.Names}}: {{.State}}'
docker start web > /dev/null && docker inspect -f '{{.State.Status}}' web
docker pause web > /dev/null && docker inspect -f '{{.State.Status}}' web
docker unpause web > /dev/null
docker stop web > /dev/null && docker inspect -f '{{.State.Status}}' web
```

```text [আউটপুট]
web: created
running
paused
exited
```

`docker run` আসলে `create` + `start`।

### ২. থামলে ডেটা যায় না, মুছলে যায়

```bash
docker start web > /dev/null
docker exec web sh -c 'echo "I was here" > /note.txt'
docker restart web > /dev/null
docker exec web cat /note.txt
docker rm -f web > /dev/null
docker run -d --name web nginx:1.30-alpine > /dev/null
docker exec web cat /note.txt
```

```text [আউটপুট]
I was here
cat: can't open '/note.txt': No such file or directory
```

### ৩. Exit code: শেষ কথা

```bash
docker run --name ok alpine:3.24 true
docker run --name bad alpine:3.24 sh -c 'exit 3'
docker run --name typo alpine:3.24 no-such-command 2> /dev/null
docker run -d --name killed alpine:3.24 sleep 100 > /dev/null && docker kill killed > /dev/null
sleep 1
docker ps -a --filter status=exited --filter status=created --format '{{.Names}}: {{.Status}}' | sort
docker inspect -f '{{.State.ExitCode}}' typo
```

```text [আউটপুট]
bad: Exited (3) 1 second ago
killed: Exited (137) 1 second ago
ok: Exited (0) 1 second ago
typo: Created
127
```

`typo` চালুই হতে পারেনি, তাই `Created`-এ আটকে আছে, code 127।

| Code | মানে |
| --- | --- |
| 0 | কাজ শেষ, সব ঠিক |
| 1, 2, 3… | app নিজেই ভুল জানিয়েছে, `docker logs` দেখুন |
| 126, 127 | কমান্ড চালানো যায় না, বা পাওয়াই যায়নি |
| 137 | জোর করে মারা (128 + 9)। প্রায়ই **memory শেষ** |
| 143 | ভদ্রভাবে থামা (128 + 15) |

### ৪. `stop` কেন ১০ সেকেন্ড নেয়?

`stop` প্রথমে **SIGTERM** পাঠায় ("গুছিয়ে নাও"), ১০ সেকেন্ডে না থামলে **SIGKILL**।

```bash
cat > polite.sh <<'END'
trap 'echo "saving work..."; exit 0' TERM
echo "started"; while true; do sleep 0.2; done
END
docker run -d --name polite -v "$PWD/polite.sh":/polite.sh alpine:3.24 sh /polite.sh > /dev/null
docker run -d --name deaf alpine:3.24 sleep 1000 > /dev/null
sleep 1
start=$(date +%s); docker stop polite > /dev/null; [ $(($(date +%s) - start)) -lt 3 ] && echo "polite: stopped at once"
start=$(date +%s); docker stop deaf > /dev/null; [ $(($(date +%s) - start)) -ge 9 ] && echo "deaf: took 10 seconds, then killed"
docker logs polite
docker inspect -f '{{.State.ExitCode}}' deaf
```

```text [আউটপুট]
polite: stopped at once
deaf: took 10 seconds, then killed
started
saving work...
137
```

Container-এর ১ নম্বর process SIGTERM-এর জন্য **নিজে ব্যবস্থা না রাখলে** সেটি উপেক্ষা হয়। সহজ সমাধান `--init` flag, একটি ছোট্ট দারোয়ান সংকেত পৌঁছে দেয়:

```bash
docker run -d --init --name helped alpine:3.24 sleep 1000 > /dev/null
start=$(date +%s); docker stop helped > /dev/null; [ $(($(date +%s) - start)) -lt 3 ] && echo "helped: stopped at once"
```

```text [আউটপুট]
helped: stopped at once
```

### ৫. নিজে নিজে উঠে দাঁড়ানো

```bash
docker run -d --name shaky --restart on-failure:3 alpine:3.24 sh -c 'echo try; exit 1' > /dev/null
sleep 4
docker logs shaky
docker inspect -f 'restarts: {{.RestartCount}}' shaky
```

```text [আউটপুট]
try
try
try
try
restarts: 3
```

| নিয়ম | মানে |
| --- | --- |
| `no` (নিজে থেকে) | কখনো নয় |
| `on-failure:3` | ভুল হলে, বেশি হলে ৩ বার |
| `always` | সবসময়, এমনকি আপনি থামালেও Docker restart হলে আবার ওঠে |
| **`unless-stopped`** | সবসময়, তবে **আপনি থামালে নয়** |

Server-এ সাধারণত `unless-stopped`। চলন্ত container-এও বদলানো যায়: `docker update --restart unless-stopped web`।

### ৬. ঝাড়ু

```bash
docker container prune -f | tail -1 | cut -d: -f1
docker ps -a --format '{{.Names}}'
```

```text [আউটপুট]
Total reclaimed space
web
```

`container prune` থামা সব container মোছে। কোনটি মুছবে, আগে `docker ps -a` দিয়ে দেখে নিন।

## বলুন তো, Exit code কত?

```bash
docker run -d --name loop alpine:3.24 sh -c 'while true; do sleep 1; done' > /dev/null
docker stop -t 1 loop > /dev/null
docker inspect -f '{{.State.ExitCode}}' loop
```

::: details উত্তর দেখুন
```text [আউটপুট]
137
```

137। Shell ১ নম্বর process, SIGTERM-এর ব্যবস্থা রাখেনি, তাই ১ সেকেন্ড (`-t 1`) পরে SIGKILL: 128 + 9।
:::

## সাধারণ ভুল

**১. Database-এ `docker kill`।** লেখা চলাকালে বিদ্যুৎ কাটার মতো। `docker stop`, দরকারে `-t 60`।

**২. `--restart always` দিয়ে ভাঙা app লুকানো।** প্রতি কয়েক সেকেন্ডে মরে আর ওঠে। `docker ps`-এ "Restarting" দেখলে logs পড়ুন।

**৩. 137 দেখে app-এর দোষ ভাবা।** <code v-pre>docker inspect -f '{{.State.OOMKilled}}'</code> দেখুন, `true` হলে memory কম।

## পাঁচ লাইনে সারাংশ

1. `run` = `create` + `start`।
2. থামলে লেখা থাকে, মুছলে যায়।
3. `stop` ভদ্র, `kill` নির্দয়।
4. 137 মানে মারা, 0 মানে সফল।
5. Server-এ `--restart unless-stopped`।

## নিজেকে যাচাই করুন

**১. Docker desktop বন্ধ করে খুললে `unless-stopped` container কি ওঠে?**

::: details উত্তর
হ্যাঁ, যদি আপনি আগে নিজে না থামিয়ে থাকেন।
:::

**২. `docker wait` কী করে?**

::: details উত্তর
Container থামা পর্যন্ত অপেক্ষা করে exit code ছাপায়, script-এ কাজে লাগে।
:::

## হাতে-কলমে

একটি container ৫ বার পর্যন্ত আবার চেষ্টা করবে, আর তৃতীয়বারে সফল হবে (একটি volume-এ চেষ্টার সংখ্যা রাখুন)।

::: details সমাধান
```bash
docker run -d --name retry --restart on-failure:5 -v tries:/data alpine:3.24 sh -c '
  echo x >> /data/count; n=$(wc -l < /data/count)
  echo "try $n"; [ $n -ge 3 ]' > /dev/null
sleep 4
docker logs retry
docker inspect -f '{{.State.Status}}, exit {{.State.ExitCode}}' retry
```

```text [আউটপুট]
try 1
try 2
try 3
exited, exit 0
```
:::

## রিভিশন

- `stop` ভেতরে কোন দুই ধাপে কাজ করে?
- 137 আর 143-এর পার্থক্য?
- `always` আর `unless-stopped` কোথায় আলাদা?
