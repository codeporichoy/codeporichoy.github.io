# ১৯. Network: Container-রা কথা বলুক

> **এই অধ্যায় শেষে পারবেন:** App আর database-কে নাম ধরে জুড়তে, আর বাইরের থেকে লুকিয়ে রাখতে।
>
> **আগে জানা দরকার:** [Port](./ports), [Volume](./volumes)

## গল্প দিয়ে শুরু

রিনার app-এ লেখা `DB_HOST=localhost`। নিজের computer-এ চলত। দুটিকে আলাদা container-এ দিতেই: "connection refused"। কারণ container-এর কাছে `localhost` মানে **সে নিজে**, পাশের ঘর নয়। পাশের ঘরে ডাকতে হয় নাম ধরে।

## সহজ করে ভাবুন: Office-এর intercom

একই office-এর (network) সবাই intercom-এ নাম ধরে ডাকে: "হ্যালো, `db`?" রাস্তার লোক সেই লাইন পায় না। রাস্তার জন্য আছে শুধু reception-এর দরজা (`-p`)। দুই office-এর লোক একে অন্যকে পায় না, যদি না কেউ **দুটিতেই** বসে।

## টার্মিনালে দেখি

### ১. Network বানানো, নাম ধরে ডাকা

```bash
docker network create shop
docker run -d --name db --network shop -e POSTGRES_PASSWORD=demo postgres:18-alpine > /dev/null
until docker exec db pg_isready -q -h localhost -U postgres; do sleep 1; done
docker run --rm --network shop -e PGPASSWORD=demo postgres:18-alpine psql -h db -U postgres -Atc "select 'connected over the network'"
docker run --rm --network shop alpine:3.24 nslookup db 127.0.0.11 | grep -A1 "Name:" | head -1
```

```text [আউটপুট]
a2424fb3558673a37692be5b97d09cd8c7f775c8b39767476c2f6ad2601f00b3
connected over the network
Name:	db
```

`-h db`: container-এর নামই ঠিকানা। Docker প্রতিটি নিজের বানানো network-এ একটি DNS (`127.0.0.11`) রাখে, যে নাম থেকে IP বলে দেয়। **`-p` লাগেনি**, তাই বাইরে থেকে database ছোঁয়াই যায় না।

### ২. Default network-এ নাম চলে না

```bash
docker run -d --name friend alpine:3.24 sleep 300 > /dev/null
docker run --rm alpine:3.24 ping -c1 -W1 friend 2>&1 | head -1
docker network connect shop friend
docker run --rm --network shop alpine:3.24 ping -c1 -W1 friend | grep -o "1 packets received"
```

```text [আউটপুট]
ping: bad address 'friend'
1 packets received
```

`--network` না দিলে সবাই পুরোনো `bridge`-এ বসে, যেখানে নাম চেনা হয় না। তাই **সবসময় নিজের network বানান**। Internet-এ `--link` দেখলে বাদ দিন, বাতিল জিনিস।

### ৩. ভেতরের port, বাইরের port

```bash
docker run -d --name web --network shop -p 8080:80 nginx:1.30-alpine > /dev/null && sleep 1
docker run --rm --network shop alpine:3.24 wget -qO- http://web:80 | grep -c "nginx!</title>"
docker run --rm --network shop alpine:3.24 wget -qO- -T2 http://web:8080 2>&1 | tail -1
curl -s -o /dev/null -w '%{http_code}\n' localhost:8080
```

```text [আউটপুট]
1
wget: can't connect to remote host (172.19.0.4): Connection refused
200
```

Container থেকে container: **ভেতরের** port (80)। আপনার computer থেকে: **বাইরের** port (8080)। এই দুটি গুলিয়েই অর্ধেক "connection refused"।

### ৪. দুই office, একজন মাঝখানে

```bash
docker network create front > /dev/null && docker network create back > /dev/null
docker run -d --name data --network back redis:8.4-alpine > /dev/null
docker run -d --name api --network front alpine:3.24 sleep 300 > /dev/null
docker network connect back api
docker run -d --name proxy --network front alpine:3.24 sleep 300 > /dev/null; sleep 1

reach() { docker exec $1 nc -z -w1 $2 6379 2> /dev/null && echo "$1 -> $2: yes" || echo "$1 -> $2: no"; }
reach api data
reach proxy data
```

```text [আউটপুট]
api -> data: yes
proxy -> data: no
```

কেউ `proxy` ভেঙে ঢুকলেও database-এর নাগাল পায় না। এই ভাগাভাগি আসল project-এ রাখুন।

### ৫. Container থেকে আপনার computer-এ

App container-এ, কিন্তু database আপনার computer-এ সরাসরি চলছে? বিশেষ নাম `host.docker.internal`:

```bash
python3 -m http.server 7000 > /dev/null 2>&1 & sleep 1
docker run --rm --add-host host.docker.internal:host-gateway alpine:3.24 wget -qO- http://host.docker.internal:7000 > /dev/null && echo "reached the host"
kill %1
```

```text [আউটপুট]
reached the host
```

Docker Desktop-এ নামটি এমনিতেই থাকে, Linux-এ `--add-host` লাগে। Host-এর program-কে `0.0.0.0` বা docker-এর gateway ঠিকানায় শুনতে হবে।

### ৬. দেখা ও মোছা

```bash
docker network ls --format '{{.Name}}: {{.Driver}}' | sort
docker network inspect -f '{{range .Containers}}{{println .Name}}{{end}}' shop | grep . | sort
docker network rm shop 2>&1 | grep -o "has active endpoints"
```

```text [আউটপুট]
back: bridge
bridge: bridge
front: bridge
host: host
none: null
shop: bridge
db
friend
web
has active endpoints
```

## বলুন তো, কোন ঠিকানাটি?

Compose বা `docker run` দিয়ে `db` container চলছে `-p 5433:5432` দিয়ে। একই network-এর app থেকে কোন ঠিকানা: `localhost:5433`, `db:5433`, না `db:5432`?

::: details উত্তর দেখুন
`db:5432`। নাম `db`, আর port ভেতরেরটি। `5433` শুধু আপনার computer থেকে (`localhost:5433`)।
:::

## সাধারণ ভুল

**১. `localhost` দিয়ে পাশের container।** সেটি নিজেকেই বোঝায়। নাম লিখুন।

**২. IP লিখে রাখা (`172.18.0.3`)।** Restart-এ বদলায়। নাম বদলায় না।

**৩. সব container-এ `-p`।** শুধু যেটি মানুষ খোলে (web, proxy) সেটিতে।

## পাঁচ লাইনে সারাংশ

1. নিজের network বানান, default নয়।
2. নামই ঠিকানা।
3. Container-এর মধ্যে ভেতরের port।
4. `-p` শুধু বাইরের জন্য।
5. Front ও back আলাদা রাখুন।

## নিজেকে যাচাই করুন

**১. একটি container কি একাধিক নামে ডাকা যায়?**

::: details উত্তর
যায়: `--network-alias search`। একই alias একাধিক container-এ দিলে DNS সবার IP দেয়, সহজ ভাগাভাগি হয়।
:::

**২. `docker0` কী?**

::: details উত্তর
Default `bridge` network-এর জন্য host-এ বানানো virtual switch।
:::

## হাতে-কলমে

দুটি nginx একই alias `shop-web` দিয়ে চালান, আর দেখান যে নামটি দুটি IP দেয়।

::: details সমাধান
```bash
docker network create lb > /dev/null
for n in 1 2; do docker run -d --network lb --network-alias shop-web nginx:1.30-alpine > /dev/null; done
docker run --rm --network lb alpine:3.24 sh -c 'nslookup shop-web 127.0.0.11 | grep "^Address: " | sort -u | wc -l'
```

```text [আউটপুট]
2
```
:::

## রিভিশন

- Container-এর কাছে `localhost` কী?
- Default network-এ কী চলে না?
- ভেতরের আর বাইরের port কখন কোনটি?
