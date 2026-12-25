# ৪৩. Stack: Update, Rollback, Secret ও Config

> **এই অধ্যায় শেষে পারবেন:** Compose ফাইল দিয়ে Swarm-এ পুরো app চালাতে, বিরতি ছাড়া update দিতে ও ফেরাতে।
>
> **আগে জানা দরকার:** [Swarm](./swarm-basics), [Compose-এর উন্নত কৌশল](./docker-compose-advanced)

## গল্প দিয়ে শুরু

চলন্ত train-এর চাকা বদলাতে হবে, যাত্রী নামানো যাবে না। উপায় একটাই: একটি একটি করে। একটি বদলান, দেখুন ঠিক ঘোরে কি না, তারপর পরেরটি। খারাপ হলে পুরোনোটি ফেরত। একে বলে **rolling update**।

## সহজ করে ভাবুন: Compose + `deploy:`

চেনা `compose.yaml`-ই চলে, সাথে একটি অংশ: `deploy:`। কতটি কপি, কীভাবে বদলাবে, খারাপ হলে কী। কমান্ড `docker stack deploy`।

মনে রাখুন: stack-এ `build:` চলে না, image আগে registry-তে থাকতে হবে (অনেক node, সবাইকে নামাতে হবে তো)।

## টার্মিনালে দেখি

### ১. একটি stack

```bash
docker swarm init > /dev/null
mkdir shop && cd shop
for v in 1 2; do printf "FROM nginx:1.30-alpine\nRUN echo version $v > /usr/share/nginx/html/index.html\n" | docker build -q -t shop:$v - > /dev/null; done
printf "FROM nginx:1.30-alpine\nRUN echo version 3, broken > /usr/share/nginx/html/index.html && rm /etc/nginx/nginx.conf\n" | docker build -q -t shop:3 - > /dev/null

cat > stack.yaml <<'END'
services:
  web:
    image: shop:${V}
    ports: ["8080:80"]
    healthcheck:
      test: ["CMD-SHELL", "wget -q --spider http://127.0.0.1/ || exit 1"]
      interval: 1s
      retries: 2
    deploy:
      replicas: 3
      update_config:
        parallelism: 1
        order: start-first
        monitor: 3s
        failure_action: rollback
      restart_policy: { condition: on-failure }
      resources:
        limits: { memory: 64M }
END
V=1 docker stack deploy --detach=true --resolve-image never -c stack.yaml shop > /dev/null 2>&1
until curl -sf localhost:8080; do sleep 1; done
until [ "$(docker service ls --format '{{.Replicas}}')" = 3/3 ]; do sleep 1; done
docker stack services shop --format '{{.Name}} {{.Replicas}}'
```

```text [আউটপুট]
version 1
shop_web 3/3
```

(`--resolve-image never` শুধু এই মহড়ার জন্য, image-টি registry-তে নেই বলে।)

### ২. বিরতি ছাড়া update, প্রমাণসহ

```bash
(while [ ! -e stop ]; do curl -s -m 2 localhost:8080 || echo FAILED; sleep 0.05; done) > seen.txt &
V=2 docker stack deploy --detach=false --resolve-image never -c stack.yaml shop > /dev/null 2>&1
sleep 1; touch stop; wait
sort seen.txt | uniq -c | sed 's/^ *[0-9]* //'
echo "failed requests: $(grep -c FAILED seen.txt)"
```

```text [আউটপুট]
version 1
version 2
failed requests: 0
```

`start-first`: আগে নতুনটি, সুস্থ হলে তবেই পুরোনোটি যায়। মাঝে দুই version একসাথে চলে, তাই database-এর বদল **দুটির সাথেই** মেলার মতো হতে হবে।

### ৩. ভাঙা version নিজে ফেরে

```bash
V=3 docker stack deploy --detach=false --resolve-image never -c stack.yaml shop > /dev/null 2>&1
sleep 2; curl -s localhost:8080
docker service inspect -f '{{.UpdateStatus.State}}' shop_web
docker service inspect -f '{{.Spec.TaskTemplate.ContainerSpec.Image}}' shop_web
```

```text [আউটপুট]
version 2
rollback_completed
shop:2
```

`shop:3` চালুই হতে পারল না, Swarm নিজে `shop:2`-তে ফিরল। হাতে ফেরাতে: `docker service rollback shop_web`।

### ৪. Secret ও config

```bash
printf "demo-pass" | docker secret create db_password_v1 - > /dev/null
echo "Welcome to the shop" > banner.txt
cat > app.yaml <<'END'
services:
  app:
    image: alpine:3.24
    command: ["sh", "-c", "cat /banner; echo password has $$(wc -c < /run/secrets/db_password) letters; sleep 1000"]
    secrets:
      - source: db_password_v1
        target: db_password
    configs:
      - source: banner
        target: /banner
secrets:
  db_password_v1: { external: true }
configs:
  banner: { file: ./banner.txt }
END
docker stack deploy --detach=true -c app.yaml app > /dev/null 2>&1; sleep 5
docker service logs --raw app_app
docker secret inspect db_password_v1 --format '{{json .Spec}}' | grep -c "demo-pass"
```

```text [আউটপুট]
Welcome to the shop
password has 9 letters
0
```

Secret ঢাকা (encrypted) অবস্থায় থাকে, আর শুধু যে node-এ দরকার সেখানে, memory-তে যায়। একবার বানালে **বদলানো যায় না**। বদলাতে নতুন নাম: `db_password_v2`, তারপর stack আবার deploy। তাই `target:` স্থির রাখলাম, app-এর কিছু বদলাতে হয় না।

### ৫. Volume কোথায়?

`driver: local` volume **যে node-এ তৈরি, সেখানেই**। কপি অন্য node-এ গেলে খালি পায়। তাই database-কে বেঁধে রাখুন:

```yaml
    deploy:
      replicas: 1
      placement:
        constraints: ["node.labels.role == database"]
```

অথবা NFS বা cloud disk, বা সবচেয়ে সহজ: managed database।

### ৬. গোটানো

```bash
docker stack ls --format '{{.Name}}: {{.Services}} service'
docker stack rm shop app > /dev/null 2>&1; sleep 3
docker service ls -q | wc -l
```

```text [আউটপুট]
app: 1 service
shop: 1 service
0
```

## বলুন তো, ভেতরে কোন version?

`parallelism: 1`, ৬ কপি, `monitor: 30s`। Update শুরুর ১ মিনিট পরে `curl` দিলে কোন version?

::: details উত্তর দেখুন
দুটির যেকোনোটি! প্রতি ধাপে অন্তত ৩০ সেকেন্ড, তাই ১ মিনিটে গোটা দুয়েক বদলেছে, বাকিগুলো পুরোনো। দুই version একসাথে চলতে পারে, এই কথা মাথায় রেখেই code লিখতে হয়।
:::

## সাধারণ ভুল

**১. Health check ছাড়া rolling update।** Process চললেই Swarm "ঠিক আছে" ভাবে, আর ভাঙা version সব কপিতে ছড়ায়।

**২. Compose-এর `depends_on: condition`-এ ভরসা।** Stack তা মানে না। App-এ আবার-চেষ্টা রাখুন।

**৩. Migration-এ column মুছে একই সাথে deploy।** পুরোনো version তখনও সেটি খোঁজে। আগে নতুনটি যোগ, পরের release-এ মোছা।

## পাঁচ লাইনে সারাংশ

1. `docker stack deploy -c ফাইল নাম`।
2. `start-first` + health check = বিরতি নেই।
3. `failure_action: rollback`।
4. Secret বদলায় না, নতুন নামে বানান।
5. Local volume node-এর সাথে বাঁধা।

## নিজেকে যাচাই করুন

**১. `docker compose up` আর `docker stack deploy` একই ফাইলে?**

::: details উত্তর
প্রায়। Stack `build`, `depends_on`-এর শর্ত, `profiles` মানে না। Compose `deploy`-এর কিছু অংশই মানে।
:::

**২. শুধু একটি service নতুন করে চালাতে?**

::: details উত্তর
`docker service update --force shop_web`।
:::

## হাতে-কলমে

চলন্ত service-এ secret বদলান: `v1` থেকে `v2`, app-এর কোড না ছুঁয়ে।

::: details সমাধান
```bash
printf "old" | docker secret create pw_v1 - > /dev/null; printf "brand-new" | docker secret create pw_v2 - > /dev/null
docker service create -q --name s --secret source=pw_v1,target=pw alpine:3.24 sleep 1000 > /dev/null; sleep 4
docker exec $(docker ps -q --filter name=s.1) cat /run/secrets/pw; echo
docker service update -q --secret-rm pw_v1 --secret-add source=pw_v2,target=pw s > /dev/null; sleep 5
docker exec $(docker ps -q --filter name=s.1) cat /run/secrets/pw; echo
docker swarm leave --force > /dev/null
```

```text [আউটপুট]
old
brand-new
```
:::

## রিভিশন

- `start-first` কেন?
- ভাঙা version কীভাবে ধরা পড়ে?
- Secret বদলানোর নিয়ম কী?
