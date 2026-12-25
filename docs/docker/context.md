# ৩৮. দূরের Docker, আর API

> **এই অধ্যায় শেষে পারবেন:** নিজের টার্মিনাল থেকে server-এর Docker চালাতে, আর কোড দিয়ে Docker-কে নির্দেশ দিতে।
>
> **আগে জানা দরকার:** [Production](./production)

## গল্প দিয়ে শুরু

টিভির remote হাতে, চ্যানেল বদলাচ্ছেন। কিন্তু ঘরে দুটি টিভি আর remote কোনটির জন্য, তা ভুলে গেলেন। শোবার ঘরেরটি বন্ধ করতে গিয়ে বন্ধ হলো বসার ঘরেরটি, খেলার শেষ ওভারে। Docker-এর CLI-ও একটি remote। **কোনটির দিকে তাক করা, তা জানা জরুরি।**

## সহজ করে ভাবুন: Remote আর টিভি

`docker` কমান্ড নিজে কিছু চালায় না, শুধু daemon-কে অনুরোধ পাঠায়। সেই daemon এই computer-এর হতে পারে, বা দূরের server-এর। **Context** হলো ঠিকানার বই: `default`, `staging`, `production`।

## টার্মিনালে দেখি

### ১. ঠিকানার বই

```bash
docker context create office --description "Office server" --docker "host=ssh://deploy@office.example" > /dev/null 2>&1
docker context ls --format '{{.Name}}: {{.DockerEndpoint}}'
docker context use office 2> /dev/null
docker context show
docker context use default > /dev/null 2>&1
```

```text [আউটপুট]
default: unix:///var/run/docker.sock
office: ssh://deploy@office.example
office
office
```

এখন `office` বাছা থাকলে `docker ps` দেখাত **office-এর** container। একবারের জন্য হলে context না বদলে:

```bash [চালাবেন না]
docker --context office ps
docker --context office compose up -d
DOCKER_HOST=ssh://deploy@office.example docker ps
```

SSH দিয়ে যায়, তাই বাড়তি port খুলতে হয় না, শুধু SSH key।

::: warning ভুল টিভি
Terminal-এর prompt-এ context-এর নাম দেখান, আর production-এর জন্য `use` না করে সবসময় `--context production` লিখুন। তাহলে ভুলে `docker compose down` চলবে না।
:::

### ২. ২৩৭৫ port কখনো নয়

পুরোনো লেখায় `dockerd -H tcp://0.0.0.0:2375` পাবেন। এর মানে: **password ছাড়া host-এর root**, internet-এর সবাই। Robot এমন port খুঁজে বেড়ায়, কয়েক ঘণ্টায় crypto miner বসে। দরকার হলে SSH, নয়তো TLS certificate-সহ ২৩৭৬।

### ৩. ভেতরে আসলে HTTP

```bash
docker run -d --name web nginx:1.30-alpine > /dev/null
api() { curl -s --unix-socket /var/run/docker.sock "http://docker$1"; }
api /_ping; echo
api /containers/json | jq -c '.[] | {Image, State}'
api /containers/web/json | jq -r .Config.Image
curl -s --unix-socket /var/run/docker.sock -X POST http://docker/containers/web/restart -w '%{http_code}\n'
```

```text [আউটপুট]
OK
{"Image":"nginx:1.30-alpine","State":"running"}
nginx:1.30-alpine
204
```

`docker` কমান্ড যা করে, সবই এমন অনুরোধ। তাই যেকোনো ভাষা থেকে Docker চালানো যায়।

### ৪. Python থেকে

```bash
cat > tidy.py <<'END'
import docker

client = docker.from_env()
print(client.containers.run("alpine:3.24", "echo hello from the SDK", remove=True).decode().strip())
for c in client.containers.list():
    print(c.name, c.status)
END
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD":/w python:3.14-slim \
  sh -c 'pip install -q --root-user-action ignore --disable-pip-version-check docker==7.1.0 && python /w/tidy.py' | grep -vE "^[a-z]+_[a-z]+ "
```

```text [আউটপুট]
hello from the SDK
web running
```

(`docker.sock` দেওয়া মানে [পুরো ক্ষমতা](./security-basics) দেওয়া, এখানে শুধু নিজের computer-এ।)

### ৫. ঘটনা শোনা

```bash
docker events --since 1m --until 0s --filter container=web --filter event=restart --format '{{.Action}} {{.Actor.Attributes.name}}'
```

```text [আউটপুট]
restart web
```

`docker events` সরাসরি বলে কে চালু হলো, মরল, অসুস্থ হলো। ছোট script দিয়ে Slack-এ পাঠানো যায়।

### ৬. Plugin

`docker compose` আর `docker buildx` আসলে CLI plugin, `~/.docker/cli-plugins/docker-নাম` ফাইল। নিজেও বানানো যায়:

```bash
mkdir -p ~/.docker/cli-plugins
cat > ~/.docker/cli-plugins/docker-hello <<'END'
#!/bin/sh
[ "$1" = docker-cli-plugin-metadata ] && { echo '{"SchemaVersion":"0.1.0","Vendor":"Rina","Version":"1.0","ShortDescription":"Say hello"}'; exit; }
echo "$(docker ps -q | wc -l) container is running"
END
chmod +x ~/.docker/cli-plugins/docker-hello
docker hello
```

```text [আউটপুট]
1 container is running
```

আরেক রকম plugin হলো daemon-এর (volume, network, log), `docker plugin ls`। যেমন volume-কে NFS বা cloud disk-এ রাখা।

## বলুন তো, কোথায় গেল?

`docker context use office` দিয়েছিলেন গতকাল। আজ `docker run -v "$PWD":/app ...` দিলেন, ভেতরে folder খালি।

::: details উত্তর দেখুন
Container চলছে **office-এর** server-এ, আর `$PWD` সেখানকার পথ, আপনার laptop-এর নয়। Bind mount সবসময় daemon-এর computer-এর folder।
:::

## সাধারণ ভুল

**১. `docker context use production` করে ভুলে যাওয়া।** পরের `down` production-এ। `--context` লিখুন।

**২. `DOCKER_HOST` set করা আছে, context কাজ করছে না।** `DOCKER_HOST` জেতে। `unset DOCKER_HOST`।

**৩. API-তে version না ভাবা।** Docker 29 খুব পুরোনো client-এর সাথে কথা বলে না ("client version is too old")। Library হালনাগাদ করুন।

## পাঁচ লাইনে সারাংশ

1. CLI হলো remote, daemon হলো টিভি।
2. Context মানে ঠিকানার বই।
3. দূরে যান SSH দিয়ে, ২৩৭৫ দিয়ে নয়।
4. সবকিছুর নিচে HTTP API।
5. Bind mount daemon-এর computer-এর।

## নিজেকে যাচাই করুন

**১. দূরের server-এ build করলে কোড কোথা থেকে যায়?**

::: details উত্তর
Build context আপনার computer থেকেই পাঠানো হয়, build হয় ওখানে।
:::

**২. `docker compose`-ও কি context মানে?**

::: details উত্তর
হ্যাঁ, `.env` ও compose ফাইল আপনার computer-এর, container দূরের।
:::

## হাতে-কলমে

API দিয়ে `nginx:1.30-alpine`-এর একটি container বানান, চালান, আর মুছুন, `docker` কমান্ড ছাড়াই।

::: details সমাধান
```bash
S="curl -s --unix-socket /var/run/docker.sock"
$S -X POST -H 'Content-Type: application/json' -d '{"Image":"nginx:1.30-alpine"}' "http://docker/containers/create?name=byhand" | jq '.Id | length'
$S -X POST http://docker/containers/byhand/start -w '%{http_code}\n'
$S http://docker/containers/byhand/json | jq -r .State.Status
$S -X DELETE "http://docker/containers/byhand?force=true" -w '%{http_code}\n'
```

```text [আউটপুট]
64
204
running
204
```
:::

## রিভিশন

- Remote আর টিভি কোনটি কী?
- ২৩৭৫ কেন বিপদ?
- Context-এ bind mount কোন computer-এর?
