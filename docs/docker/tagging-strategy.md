# ২৬. Tag-এর কৌশল: কোন version কোথায় চলছে

> **এই অধ্যায় শেষে পারবেন:** প্রতিটি image-এ এমন নাম দিতে, যা দেখে বলা যায় ভেতরে কোন কোড, আর ঠিক আগেরটিতে ফেরা যায়।
>
> **আগে জানা দরকার:** [Image-এর ভেতরে](./images), [Git Tag ও Release](/git/tags-releases)

## গল্প দিয়ে শুরু

রাত ১১টা, production ভেঙেছে। "আগের version-এ ফিরে যাও!" "আগেরটা কোনটা?" Server-এ লেখা `shop:latest`, registry-তেও `latest`, গতকালেরটিও ছিল `latest`। তিনটি আলাদা জিনিস, এক নাম। ফেরার রাস্তা নেই।

## সহজ করে ভাবুন: ওষুধের শিশি

শিশিতে শুধু "ওষুধ" লেখা থাকলে খাবেন? নাম, batch নম্বর, তারিখ চাই। Tag হলো লেবেল (আঠা দিয়ে লাগানো, **খুলে অন্য শিশিতে লাগানো যায়**), আর **digest** হলো কাচে খোদাই করা নম্বর।

## টার্মিনালে দেখি

### ১. এক image, কয়েকটি নাম

```bash
docker run -d --name hub -p 5000:5000 registry:3 > /dev/null; sleep 2
mkdir shop && cd shop && git init -q . && git config user.name Rina && git config user.email rina@example.com
printf 'FROM alpine:3.24\nCOPY v.txt /\nCMD ["cat", "/v.txt"]\n' > Dockerfile
echo "one" > v.txt && git add . && git commit -qm "first"

sha=$(git rev-parse --short HEAD)
repo=localhost:5000/shop
docker build -q -t $repo:1.4.2 -t $repo:1.4 -t $repo:1 -t $repo:sha-$sha . > /dev/null
docker push -q --all-tags $repo > /dev/null
curl -s localhost:5000/v2/shop/tags/list | jq -r '.tags[]' | sed "s/$sha/<commit>/" | sort
docker images $repo -q | sort -u | wc -l
```

```text [আউটপুট]
1
1.4
1.4.2
sha-<commit>
1
```

| Tag | সরে? | কার জন্য |
| --- | --- | --- |
| `sha-3f9c2ab` | কখনো না | **নিজের deploy**, কোন commit তা স্পষ্ট |
| `1.4.2` | না (উচিত নয়) | release, মানুষ পড়ে |
| `1.4`, `1` | হ্যাঁ, সবচেয়ে নতুনটিতে | অন্যরা, যারা নিজে থেকে patch চায় |
| `latest` | হ্যাঁ | শুধু চেখে দেখার জন্য |

### ২. Tag সরে গেলে কী হয়

```bash
docker pull -q $repo:1 > /dev/null && docker run --rm $repo:1
echo "two" > v.txt && git commit -qam "second"
docker build -q -t $repo:1.4.3 -t $repo:1.4 -t $repo:1 . > /dev/null && docker push -q --all-tags $repo > /dev/null
docker run --rm $repo:1
docker run --rm $repo:1.4.2
```

```text [আউটপুট]
one
two
one
```

`:1` আজ এক, কাল আরেক। `:1.4.2` একই রইল, তাই ফেরা যায়।

### ৩. Digest: খোদাই করা নম্বর

```bash
digest=$(docker image inspect -f '{{index .RepoDigests 0}}' $repo:1.4.2)
echo $digest
docker run --rm $digest
```

```text [আউটপুট]
localhost:5000/shop@sha256:31cbe83e485e7a33a3f1d8d32775a2ac41fc4c60469487cc0cf647aeeb5192fd
one
```

`নাম:tag@sha256:...` লিখলে দুটিই পান: মানুষ tag পড়ে, Docker digest মেলায়। `FROM`-এও চলে:

```dockerfile
FROM python:3.14-slim@sha256:6d1ef73b35eb9aa9e2e268517bc82e2e8ec7a74dbac397b46c70b020331084d0
```

কেউ registry-তে tag বদলে দিলেও আপনি আগেরটিই পাবেন। তবে নিরাপত্তার update-ও আর নিজে আসবে না, তাই Dependabot বা Renovate দিয়ে digest হালনাগাদ রাখুন।

### ৪. কোন commit থেকে তৈরি?

```bash
docker build -q -t $repo:labeled \
  --label org.opencontainers.image.revision=$(git rev-parse HEAD) \
  --label org.opencontainers.image.version=1.4.3 . > /dev/null
[ "$(docker inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' $repo:labeled)" = "$(git rev-parse HEAD)" ] && echo "label matches the commit"
```

```text [আউটপুট]
label matches the commit
```

`org.opencontainers.image.*` সবার মেনে চলা নাম। [CI](./cicd)-তে এগুলো নিজেই বসে।

### ৫. পুরো নিয়ম, এক ছবিতে

```mermaid
graph LR
    C["commit 3f9c2ab"] --> B["CI: একবার build"]
    B --> I["shop:sha-3f9c2ab"]
    I --> T["staging-এ চালানো"]
    T -- "ঠিক আছে" --> P["একই image production-এ"]
    P --> V["নাম যোগ: 1.4.3"]
```

**একবার build, সবখানে সেই একই image।** Staging-এ একটি আর production-এ আবার build করলে, পরীক্ষা করা জিনিসটি আর চলে না।

## বলুন তো, Server-এ কোনটি চলবে?

Server-এ `shop:1` আগে নামানো আছে। Registry-তে `shop:1` নতুনটিতে সরেছে। Server-এ `docker run shop:1` দিলে?

::: details উত্তর দেখুন
**পুরোনোটি।** নামটি computer-এ আগে থেকেই থাকলে Docker registry-তে আর দেখে না। `docker pull` আগে, বা `docker run --pull always`। Compose-এ `docker compose pull && docker compose up -d`।
:::

## সাধারণ ভুল

**১. Production-এ `latest`।** কোনটি চলছে জানা যায় না, ফেরাও যায় না।

**২. একই tag-এ আবার push।** `1.4.2` দুজনের কাছে দুই রকম। নতুন সংখ্যা দিন। Registry-তে "immutable tags" চালু করা যায়।

**৩. পুরোনো tag জমতে দেওয়া।** Registry-র বিল বাড়ে। শেষ ২০টি রেখে বাকি মোছার নিয়ম (retention) বসান।

## পাঁচ লাইনে সারাংশ

1. Tag লেবেল, digest খোদাই।
2. Deploy-এ commit-এর hash বা পূর্ণ version।
3. `latest` production-এ নয়।
4. একবার build, সবখানে একই image।
5. স্থানীয় tag থাকলে নিজে নতুন করে নামায় না।

## নিজেকে যাচাই করুন

**১. SemVer না commit hash?**

::: details উত্তর
দুটিই। Hash নিজের deploy-তে, SemVer মানুষ ও বাইরের ব্যবহারকারীদের জন্য।
:::

**২. `latest` কি নিজে থেকে নতুনটিতে যায়?**

::: details উত্তর
না। কেউ `latest` নামে push করলে তবেই। এটি আর দশটি নামের মতোই।
:::

## হাতে-কলমে

দুটি version push করুন, তারপর "নতুনটিতে bug" ধরে `production` tag-টি আগেরটিতে ফেরান, আবার build না করে।

::: details সমাধান
```bash
docker tag $repo:1.4.3 $repo:production && docker push -q $repo:production > /dev/null
docker run --rm --pull always -q $repo:production
docker tag $repo:1.4.2 $repo:production && docker push -q $repo:production > /dev/null
docker run --rm --pull always -q $repo:production
```

```text [আউটপুট]
two
one
```
:::

## রিভিশন

- লেবেল আর খোদাই কোনটি কী?
- চার রকম tag কার জন্য?
- "একবার build" কেন জরুরি?
