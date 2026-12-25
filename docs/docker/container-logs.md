# ৩৫. Logs: জমা, ঘোরানো, এক জায়গায় আনা

> **এই অধ্যায় শেষে পারবেন:** Log দিয়ে disk ভরা ঠেকাতে, আর অনেক container-এর log এক জায়গায় খুঁজতে।
>
> **আগে জানা দরকার:** [ভেতরে উঁকি](./interaction)

## গল্প দিয়ে শুরু

রাত ২টায় site বন্ধ: "no space left on device"। খুঁজে পাওয়া গেল ৮০ GB-র একটি ফাইল, ছয় মাসের log, কেউ কোনোদিন পড়েনি। অথচ যে দিনের ভুলটি খুঁজছেন, সেই container মুছে ফেলায় তার log-ও নেই। যা চাইনি তা পাহাড়, যা চাই তা নেই।

## সহজ করে ভাবুন: দোকানের খাতা

প্রতিদিনের বিক্রি লিখতে লিখতে খাতা ভরে। বুদ্ধিমান দোকানি তিনটি খাতা রাখেন, চতুর্থটি শুরু হলে সবচেয়ে পুরোনোটি বাতিল। একে বলে **rotation**। আর দশ দোকানের হিসাব এক অফিসে জমা হলে মালিক এক জায়গায় বসে সব দেখেন: **aggregation**।

## টার্মিনালে দেখি

### ১. ফাইলটি কোথায়

```bash
docker run -d --name chatty alpine:3.24 sh -c 'for i in 1 2 3; do echo "order $i"; done; sleep 300' > /dev/null; sleep 1
docker info --format '{{.LoggingDriver}}'
file=$(docker inspect -f '{{.LogPath}}' chatty); echo "$file" | sed -E 's/[0-9a-f]{64}/<id>/g'
head -1 $file | jq -c 'del(.time)'
```

```text [আউটপুট]
json-file
/var/lib/docker/containers/<id>/<id>-json.log
{"log":"order 1\n","stream":"stdout"}
```

প্রতিটি লাইন JSON হয়ে host-এ জমে। **নিজে থেকে কোনো সীমা নেই**, আর container মুছলে ফাইলও যায়।

### ২. সীমা দেওয়া

```bash
docker run -d --name noisy --log-opt max-size=100k --log-opt max-file=3 alpine:3.24 \
  sh -c 'yes "a very long line of logging that nobody will ever read" | head -40000; sleep 300' > /dev/null; sleep 4
dir=$(dirname $(docker inspect -f '{{.LogPath}}' noisy))
ls $dir | grep -c "json.log"
[ $(du -sk $dir | cut -f1) -lt 400 ] && echo "4 MB of logs, less than 400 KB on disk"
```

```text [আউটপুট]
3
4 MB of logs, less than 400 KB on disk
```

সব container-এর জন্য একবারে, `/etc/docker/daemon.json`:

```json
{
  "log-driver": "local",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
```

`local` driver নিজেই চাপে ও ঘোরায়, `docker logs`-ও চলে। বদলের পর Docker restart, আর শুধু **নতুন** container-এ খাটে। **নতুন server-এ প্রথম দিনের কাজ এটি।**

### ৩. Driver-গুলো

| Driver | কোথায় যায় |
| --- | --- |
| `json-file` | host-এর JSON ফাইল (নিজে থেকে) |
| **`local`** | চাপা ফাইল, নিজে ঘোরে |
| `journald` | Linux-এর journal |
| `syslog`, `fluentd`, `gelf` | অন্য server |
| `awslogs`, `gcplogs` | cloud |
| `none` | কোথাও না |

### ৪. ভালো log কেমন

মানুষের জন্য লেখা বনাম যন্ত্রের পড়ার মতো:

```bash
cat > app.py <<'END'
import json, sys, time

def log(level, message, **details):
    print(json.dumps({"level": level, "message": message, **details}), file=sys.stdout, flush=True)

log("info", "order placed", order=17, amount=250)
log("error", "payment failed", order=18, reason="card declined")
log("info", "order placed", order=19, amount=90)
END
docker run --name shop -v "$PWD/app.py":/app.py:ro python:3.14-slim python /app.py > /dev/null
docker logs shop | jq -c 'select(.level == "error")'
docker logs shop | jq -s 'map(.amount // 0) | add'
```

```text [আউটপুট]
{"level":"error","message":"payment failed","order":18,"reason":"card declined"}
340
```

JSON হলে খোঁজা যায়, যোগ করা যায়। Password, token, card নম্বর কখনো log-এ নয়।

### ৫. এক জায়গায় আনা

| ব্যবস্থা | কেমন |
| --- | --- |
| **Grafana Loki** + Alloy | হালকা, এক server-এও চলে, Grafana-তেই দেখা |
| Elasticsearch/OpenSearch + Kibana (ELK) | শক্তিশালী খোঁজ, কয়েক GB memory লাগে |
| Cloud-এর নিজস্ব (CloudWatch…) | নিজে চালাতে হয় না, পরিমাণে বিল |

শুরু করুন: `docker compose logs -f`। তারপর কয়েকটি server হলে Loki। [তৈরি stack](./project-ready-stacks)-এ ELK-এর কথা আছে।

### ৬. এক সময়ে কী হয়েছিল

```bash
cat > compose.yaml <<'END'
services:
  api: { image: "alpine:3.24", command: ["sh", "-c", "echo request 17 in; sleep 1; echo request 17 failed"] }
  db: { image: "alpine:3.24", command: ["sh", "-c", "sleep 0.5; echo too many connections"] }
END
docker compose up -d; sleep 3
docker compose logs --timestamps | sort -k3 | awk '{$3=""; print}'
```

```text [আউটপুট]
api-1 |  request 17 in
db-1 |  too many connections
api-1 |  request 17 failed
```

Service ধরে নয়, **সময়** ধরে সাজালে গল্পটি পরিষ্কার: database আগে হাঁপাল, তারপর api ভাঙল।

## বলুন তো, Disk কি খালি হবে?

৮০ GB log-এর কারণে `docker restart app` দিলেন।

::: details উত্তর দেখুন
না। Restart-এ একই container, একই ফাইল। মুছে নতুন করে চালালে (`compose up --force-recreate`) যায়। তাড়াহুড়োয় `truncate -s 0 <LogPath>` চলে। তারপর অবশ্যই `max-size` বসান।
:::

## সাধারণ ভুল

**১. App ফাইলে log লেখে, container-এর ভেতরে।** `docker logs` খালি, container মুছলে সব যায়। stdout-এ লিখুন।

**২. Production-এ `DEBUG` স্তর।** খরচ ও শব্দ দুটোই বাড়ে, আসল ভুল চাপা পড়ে।

**৩. পুরোনো driver-এর container-এ নতুন setting আশা করা।** নতুন করে বানাতে হয়।

## পাঁচ লাইনে সারাংশ

1. Log stdout-এ, JSON-এ।
2. সীমা নিজে থেকে নেই, `max-size` দিন।
3. `local` driver ভালো শুরু।
4. Container মুছলে log-ও মোছে।
5. অনেক server হলে Loki বা ELK।

## নিজেকে যাচাই করুন

**১. `docker logs` কোন driver-এ চলে?**

::: details উত্তর
`local`, `json-file`, `journald`-এ সরাসরি। বাকিগুলোতেও Docker একটি ছোট স্থানীয় কপি রেখে দেখায়।
:::

**২. Python-এর `print` দেরিতে আসে কেন?**

::: details উত্তর
জমিয়ে একসাথে পাঠায়। `PYTHONUNBUFFERED=1`।
:::

## হাতে-কলমে

কোন container-এর log সবচেয়ে বেশি জায়গা নিচ্ছে, বের করার এক লাইন লিখুন।

::: details সমাধান
```bash
for c in $(docker ps -aq); do
  echo "$(du -ck $(docker inspect -f '{{.LogPath}}' $c)* 2> /dev/null | tail -1 | cut -f1) $(docker inspect -f '{{.Name}}' $c)"
done | sort -rn | head -1 | cut -d' ' -f2
```

```text [আউটপুট]
/noisy
```
:::

## রিভিশন

- দোকানের তিন খাতার নিয়মটি কী?
- নতুন server-এ প্রথম দিন কী বসাবেন?
- JSON log-এর লাভ কী?
