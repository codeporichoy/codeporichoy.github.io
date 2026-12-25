# 🛠 Part 5: Project ও Revision

Image এখন নাম, ঠিকানা আর নিজে চলা কারখানা পেয়েছে।

## প্রজেক্ট: নিজের ছোট্ট কারখানা

একটি script `release.sh 1.2.0` বানান, যা:

1. কাজের folder-এ commit না করা কিছু থাকলে থামে
2. Test চালায়, ভাঙলে থামে
3. `1.2.0`, `1.2` ও `sha-...` নামে registry-তে পাঠায়
4. শেষে digest দেখায়

::: details একটি সমাধান
```bash
docker run -d --name hub -p 5000:5000 registry:3 > /dev/null; sleep 2
mkdir tool && cd tool && git init -q . && git config user.name Rina && git config user.email rina@example.com
printf 'FROM alpine:3.24 AS base\nCOPY greet.sh /greet.sh\nFROM base AS test\nRUN sh /greet.sh | grep -q hello\nFROM base\nCMD ["sh", "/greet.sh"]\n' > Dockerfile
echo 'echo hello' > greet.sh
cat > release.sh <<'END'
#!/bin/sh
set -e
version=$1; repo=localhost:5000/greet
[ -z "$(git status --porcelain)" ] || { echo "commit your changes first"; exit 1; }
docker build -q --target test . > /dev/null 2>&1 || { echo "tests failed"; exit 1; }
tags="$version ${version%.*} sha-$(git rev-parse --short HEAD)"
docker build -q $(for t in $tags; do echo "-t $repo:$t"; done) . > /dev/null
for t in $tags; do docker push -q $repo:$t > /dev/null; done
echo "released $version"
docker image inspect -f '{{index .RepoDigests 0}}' $repo:$version
END
git add . && git commit -qm "first"
sh release.sh 1.2.0
echo 'echo goodbye' > greet.sh && sh release.sh 1.2.1
git commit -qam "say goodbye" && sh release.sh 1.2.1
curl -s localhost:5000/v2/greet/tags/list | jq '.tags | length'
```

```text [আউটপুট]
released 1.2.0
localhost:5000/greet@sha256:1644455cc5eadf8fcb016da73a312ab3e63655a15167ec5a4f950bca6f372bd1
commit your changes first
tests failed
3
```
:::

## মিশ্র প্রশ্ন

**১. `latest` দিয়ে deploy করি, ফিরতে পারছি না।**

::: details উত্তর
Commit hash বা পূর্ণ version দিন, ফেরা মানে শুধু tag বদলানো। ([Tag-এর কৌশল](./tagging-strategy))
:::

**২. Mac-এ চলে, server-এ `exec format error`।**

::: details উত্তর
ভুল chip। `--platform linux/amd64`, বা CI-তে build। ([Multi-arch](./multi-arch))
:::

**৩. অফিসে সবার `toomanyrequests`।**

::: details উত্তর
Login, বা pull-through cache। ([Registry](./registry))
:::

**৪. Registry-তে নতুন image, server-এ পুরোনোটাই চলে।**

::: details উত্তর
Tag স্থানীয়ভাবে আছে বলে নামায়নি। `docker compose pull`। ([Tag-এর কৌশল](./tagging-strategy))
:::

**৫. CI-তে কি production-এর জন্য আলাদা build করব?**

::: details উত্তর
না, একবার build, একই image সবখানে। ([Tag-এর কৌশল](./tagging-strategy))
:::
