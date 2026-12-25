# ২৭. নিজের Registry: GHCR, Harbor, নিজের server

> **এই অধ্যায় শেষে পারবেন:** Team-এর জন্য registry বাছতে, আর প্রয়োজনে নিজেরটি password ও HTTPS-সহ বসাতে।
>
> **আগে জানা দরকার:** [Docker Hub](./hub), [Tag-এর কৌশল](./tagging-strategy)

## গল্প দিয়ে শুরু

পাড়ার সবাই একটি বড় গুদাম থেকে মাল আনে। একদিন গুদাম বলল, "ঘণ্টায় এতজনের বেশি নয়।" আরেকদিন রাস্তা বন্ধ। যার নিজের ছোট গুদাম আছে, তার দোকান চলে। Company-র গোপন image-ও তো বাইরের গুদামে রাখা যায় না।

## সহজ করে ভাবুন: কোন গুদাম

| Registry | কখন |
| --- | --- |
| **GHCR** (`ghcr.io`) | কোড GitHub-এ, সবচেয়ে সহজ শুরু |
| GitLab Registry | কোড GitLab-এ |
| AWS ECR, Google Artifact Registry, Azure ACR | server সেই cloud-এ |
| Docker Hub | সবার জন্য খোলা image |
| **Harbor** | নিজের server-এ, অনেক দল, scan, অনুমতি |
| `registry:3` | শেখা, ছোট অফিস, cache |

## টার্মিনালে দেখি

### ১. GHCR, পাঁচ মিনিটে

```bash [চালাবেন না]
echo $GITHUB_TOKEN | docker login ghcr.io -u apnar-nam --password-stdin
docker tag shop:1.0 ghcr.io/apnar-nam/shop:1.0
docker push ghcr.io/apnar-nam/shop:1.0
```

Token-এ `write:packages` অনুমতি লাগে। `--password-stdin` দিলে token shell-এর history-তে থাকে না। নিজের computer থেকে push করা নতুন package শুরুতে private। CI-তে token-ও লাগে না, দেখুন [CI/CD](./cicd)।

### ২. নিজের registry, password-সহ

```bash
mkdir -p hub/auth && cd hub
docker run --rm caddy:2.11-alpine caddy hash-password --plaintext demo-pass > hash.txt
echo "rina:$(cat hash.txt)" > auth/htpasswd
cat > compose.yaml <<'END'
services:
  registry:
    image: registry:3
    ports: ["127.0.0.1:5000:5000"]
    environment:
      REGISTRY_AUTH: htpasswd
      REGISTRY_AUTH_HTPASSWD_REALM: Shop Registry
      REGISTRY_AUTH_HTPASSWD_PATH: /auth/htpasswd
      REGISTRY_STORAGE_DELETE_ENABLED: "true"
    volumes:
      - ./auth:/auth:ro
      - images:/var/lib/registry
    restart: unless-stopped
volumes:
  images:
END
docker compose up -d && sleep 2

docker pull -q alpine:3.24 > /dev/null && docker tag alpine:3.24 localhost:5000/base:3.24
docker push -q localhost:5000/base:3.24 2>&1 | grep -oE "no basic auth credentials|authentication required|unauthorized" | head -1
echo demo-pass | docker login localhost:5000 -u rina --password-stdin 2> /dev/null
docker push -q localhost:5000/base:3.24 | head -1
curl -s -u rina:demo-pass localhost:5000/v2/_catalog
```

```text [আউটপুট]
no basic auth credentials
Login Succeeded
localhost:5000/base:3.24
{"repositories":["base"]}
```

### ৩. HTTPS ছাড়া বাইরে নয়

Docker নিজের computer (`localhost`) ছাড়া অন্য registry-তে **HTTPS চায়**। Domain থাকলে সামনে Caddy বসান, certificate নিজেই আনে ও নবায়ন করে:

```text
registry.example.com {
    reverse_proxy registry:5000
}
```

Internet-এ `insecure-registries` লিখতে বলা হলে সাবধান: তাতে password খোলা অবস্থায় যায়।

### ৪. গুদামের সামনে ছোট তাক: pull-through cache

অফিসের ৫০ জন একই `python` নামালে একবারই Docker Hub থেকে আসুক:

```bash
docker run -d --name mirror -p 5001:5000 -e REGISTRY_PROXY_REMOTEURL=https://registry-1.docker.io registry:3 > /dev/null; sleep 2
docker pull -q localhost:5001/library/hello-world:latest
curl -s localhost:5001/v2/_catalog
```

```text [আউটপুট]
localhost:5001/library/hello-world:latest
{"repositories":["library/hello-world"]}
```

সবার computer-এ একবার `/etc/docker/daemon.json`-এ `{"registry-mirrors": ["https://mirror.office.example"]}` দিলে `docker pull python` নিজেই এই পথে যায়।

### ৫. Harbor

নিজের server-এ পুরো ব্যবস্থা: project ধরে অনুমতি, web পাতা, [scan](./security-scanning), সই যাচাই, পুরোনো image মোছার নিয়ম, অন্য registry-র সাথে মেলানো।

```bash [চালাবেন না]
curl -LO https://github.com/goharbor/harbor/releases/download/v2.16.0/harbor-online-installer-v2.16.0.tgz
tar xzf harbor-online-installer-v2.16.0.tgz && cd harbor
cp harbor.yml.tmpl harbor.yml      # hostname, https, password বদলান
sudo ./install.sh --with-trivy
```

তারপর: `docker push harbor.example.com/shop/web:1.0`, যেখানে `shop` হলো project। দল ছোট হলে GHCR-ই যথেষ্ট, Harbor নিজে দেখাশোনা করতে হয়।

### ৬. মোছা

```bash
digest=$(docker image inspect -f '{{index .RepoDigests 0}}' localhost:5000/base:3.24 | cut -d@ -f2)
curl -s -u rina:demo-pass -X DELETE -o /dev/null -w '%{http_code}\n' localhost:5000/v2/base/manifests/$digest
docker compose exec registry registry garbage-collect /etc/distribution/config.yml 2>&1 | grep -c "blob eligible for deletion"
```

```text [আউটপুট]
404
0
```

API শুধু নামটি মোছে, জায়গা ফেরত আসে `garbage-collect`-এ। সেটি চলার সময় push বন্ধ রাখুন।

## বলুন তো, Login করা, তবু denied

`docker login ghcr.io` সফল। `docker push shop:1.0` দিলে `denied`। কেন?

::: details উত্তর দেখুন
নামে registry নেই, তাই Docker Hub-এর `library/shop`-এ যাচ্ছে। **নামটিই ঠিকানা**: `docker tag shop:1.0 ghcr.io/apnar-nam/shop:1.0`।
:::

## সাধারণ ভুল

**১. Registry-তে password না দিয়ে internet-এ খোলা।** যে কেউ আপনার image বদলে দিতে পারে, আর পরের deploy-এ তার কোড চলবে।

**২. `docker login -p password`।** Shell history ও process-এর তালিকায় থেকে যায়। `--password-stdin`।

**৩. Volume ছাড়া registry।** Container মুছলে সব image শেষ।

## পাঁচ লাইনে সারাংশ

1. শুরু GHCR দিয়ে, বড় দলে Harbor বা cloud-এর registry।
2. Image-এর নামেই registry-র ঠিকানা।
3. `localhost` ছাড়া HTTPS লাগবে।
4. Pull-through cache সীমা ও সময় বাঁচায়।
5. মোছার পরে `garbage-collect`।

## নিজেকে যাচাই করুন

**১. `docker login`-এর তথ্য কোথায় থাকে?**

::: details উত্তর
`~/.docker/config.json`-এ। Credential helper না থাকলে প্রায় খোলা অবস্থায় (base64), তাই token নিন, password নয়।
:::

**২. Server private image নামাবে কীভাবে?**

::: details উত্তর
শুধু-পড়ার (read-only) token দিয়ে server-এ একবার `docker login`।
:::

## হাতে-কলমে

আপনার registry-তে `base`-এর দুটি tag রাখুন, আর API দিয়ে তালিকা দেখুন।

::: details সমাধান
```bash
for t in 3.24 stable; do docker tag alpine:3.24 localhost:5000/base:$t && docker push -q localhost:5000/base:$t | head -1; done
curl -s -u rina:demo-pass localhost:5000/v2/base/tags/list | jq -c '.tags | sort'
docker logout localhost:5000 > /dev/null
```

```text [আউটপুট]
localhost:5000/base:3.24
localhost:5000/base:stable
["3.24","stable"]
```
:::

## রিভিশন

- কোন registry কখন?
- `localhost` ছাড়া কেন HTTPS?
- নাম আর জায়গা, কোন ধাপে কোনটি মোছে?
