# ১৭. Volume: ডেটা যেন না হারায়

> **এই অধ্যায় শেষে পারবেন:** Container মুছলেও ডেটা টিকিয়ে রাখতে, backup নিতে ও ফেরাতে।
>
> **আগে জানা দরকার:** [জীবনচক্র](./lifecycle), [Env](./env-vars)

## গল্প দিয়ে শুরু

রিনা `docker rm -f db` দিয়ে database-এর container মুছে নতুন version চালাল। App খুলে দেখে ৬ মাসের order-এর তালিকা **খালি**। Container ছিল হোটেলের ঘর, আর সে সেখানেই গয়না রেখে চাবি জমা দিয়ে এসেছে।

## সহজ করে ভাবুন: হোটেলের ঘর আর ব্যাংকের লকার

Container হোটেলের ঘর: ছেড়ে দিলে ঝেড়ে-মুছে পরের অতিথির জন্য তৈরি। **Volume** হলো আপনার নামে রাখা লকার। ঘর বদলান, হোটেল বদলান, লকার থাকে। চাবি একটি নাম: `shop-data`।

| | কোথায় থাকে | কার হাতে | কখন |
| --- | --- | --- | --- |
| **Volume** | Docker-এর নিজের জায়গায় | Docker | database, upload |
| [Bind mount](./bind-mounts) | আপনার বাছা folder | আপনি | কোড লেখার সময় |
| tmpfs | শুধু memory | কেউ না, থামলেই শেষ | সাময়িক গোপন কিছু |

## টার্মিনালে দেখি

### ১. লকার খোলা

```bash
docker volume create notes
docker run --rm -v notes:/data alpine:3.24 sh -c 'echo "remember the milk" > /data/todo.txt'
docker run --rm -v notes:/data alpine:3.24 cat /data/todo.txt
docker volume ls
```

```text [আউটপুট]
notes
remember the milk
DRIVER    VOLUME NAME
local     notes
```

দুটি **আলাদা** container, লকার এক। `-v নাম:ভেতরের-folder`। আগে `create` না করলেও চলে, `-v` নিজেই বানায়।

### ২. Database, এবার নিরাপদে

```bash
start_db() {
  docker run -d --name db -e POSTGRES_PASSWORD=demo -v shop-data:/var/lib/postgresql postgres:18-alpine > /dev/null
  until docker exec db pg_isready -q -h localhost -U postgres; do sleep 1; done
}
start_db
docker exec db psql -U postgres -qc "create table orders (item text); insert into orders values ('tea'), ('samosa')"
docker rm -f db > /dev/null
start_db
docker exec db psql -U postgres -Atc "select * from orders"
```

```text [আউটপুট]
tea
samosa
```

::: warning Postgres 18 থেকে folder বদলেছে
এখন `/var/lib/postgresql`। আগের version-এ (১৭ পর্যন্ত) `/var/lib/postgresql/data`। ভুল জায়গায় দিলে নতুন version চালুই হয় না, বা ডেটা লকারের বাইরে পড়ে। প্রতিটি image-এর Docker Hub পাতায় ঠিক folder-টি লেখা থাকে।
:::

### ৩. নামহীন volume

অনেক image নিজে একটি volume বানায়, নাম না দিলে লম্বা hash হয় নাম:

```bash
docker run -d --name forgotten -e POSTGRES_PASSWORD=demo postgres:18-alpine > /dev/null
docker inspect -f '{{range .Mounts}}{{.Type}} {{len .Name}} letters -> {{.Destination}}{{end}}' forgotten
docker rm -f forgotten > /dev/null
docker volume ls -qf dangling=true | grep -cE '^[0-9a-f]{64}$'
```

```text [আউটপুট]
volume 64 letters -> /var/lib/postgresql
1
```

Container গেছে, volume পড়ে আছে, কেউ জানে না ভেতরে কী। তাই সবসময় **নিজে নাম দিন**, আর মোছার সময় `docker rm -v`।

### ৪. Backup ও ফেরানো

Volume সরাসরি কপি হয় না, একটি সাহায্যকারী container দুটি দিকই ধরে:

```bash
docker run --rm -v notes:/from:ro -v "$PWD":/to alpine:3.24 tar czf /to/notes.tar.gz -C /from .
tar tzf notes.tar.gz | sort

docker volume rm notes
docker run --rm -v notes:/to -v "$PWD":/from:ro alpine:3.24 tar xzf /from/notes.tar.gz -C /to
docker run --rm -v notes:/data alpine:3.24 cat /data/todo.txt
```

```text [আউটপুট]
./
./todo.txt
notes
remember the milk
```

**চলন্ত database এভাবে নয়**, লেখার মাঝখানে কপি হলে ভাঙা ফাইল পাবেন। তার নিজের হাতিয়ার নিন:

```bash
docker exec db pg_dump -U postgres postgres > shop.sql
grep -c "samosa" shop.sql
docker exec db createdb -U postgres copy
docker exec -i db psql -U postgres -q copy < shop.sql > /dev/null
docker exec db psql -U postgres -Atc "select count(*) from orders" copy
```

```text [আউটপুট]
1
2
```

### ৫. দেখা ও মোছা

```bash
docker volume inspect -f '{{.Mountpoint}}' notes
docker volume rm shop-data 2>&1 | grep -o "volume is in use"
docker rm -f db > /dev/null && docker volume rm shop-data
docker volume prune -f | tail -1 | cut -d: -f1
docker volume ls -q
```

```text [আউটপুট]
/var/lib/docker/volumes/notes/_data
volume is in use
shop-data
Total reclaimed space
notes
```

ব্যবহারে থাকলে মুছতে দেয় না। `volume prune` শুধু **নামহীন** অব্যবহৃতগুলো মোছে, নাম দেওয়া `notes` রয়ে গেল। `-a` দিলে নামওয়ালাও যায়, সাবধান।

### ৬. লম্বা রূপ: `--mount`

```bash
docker run --rm --mount type=volume,src=notes,dst=/data,readonly alpine:3.24 sh -c 'touch /data/x' 2>&1
```

```text [আউটপুট]
touch: /data/x: Read-only file system
```

`-v notes:/data:ro`-র মতোই, তবে প্রতিটি অংশের নাম আছে, পড়তে সহজ।

## বলুন তো, নতুন volume-এ কী আছে?

```bash
docker run --rm -v web-files:/usr/share/nginx/html nginx:1.30-alpine true
docker run --rm -v web-files:/x alpine:3.24 ls /x
```

::: details উত্তর দেখুন
```text [আউটপুট]
50x.html
index.html
```

খালি নয়! **খালি volume** image-এর এমন folder-এ বসলে, যেখানে আগে থেকে ফাইল আছে, Docker সেগুলো volume-এ কপি করে দেয়। Bind mount-এ কিন্তু উল্টো: folder-এর জিনিস **ঢাকা পড়ে যায়**।
:::

## সাধারণ ভুল

**১. Database-এ volume না দেওয়া।** পরের `rm`-এ সব শেষ। প্রথম দিনেই `-v নাম:...`।

**২. `docker compose down -v` অভ্যাসে।** `-v` মানে volume-ও মোছো। শুধু `down` দিন।

**৩. এক volume দুই database container-এ একসাথে।** ডেটা নষ্ট হয়। এক volume, এক database।

## পাঁচ লাইনে সারাংশ

1. Container হোটেলের ঘর, volume লকার।
2. `-v নাম:/folder`, নাম সবসময় দিন।
3. Backup: সাহায্যকারী container + `tar`।
4. Database-এ `pg_dump`-এর মতো নিজস্ব হাতিয়ার।
5. `prune` নামহীন মোছে, `-a` সব।

## নিজেকে যাচাই করুন

**১. Volume কি অন্য computer-এ নেওয়া যায়?**

::: details উত্তর
সরাসরি নয়। `tar` বা dump নিয়ে সেখানে নতুন volume-এ খুলুন।
:::

**২. Backup কি একই server-এ রাখা যথেষ্ট?**

::: details উত্তর
না, server গেলে দুটোই যায়। অন্য জায়গায় কপি রাখুন, আর মাসে একবার **ফেরানোর মহড়া** দিন।
:::

## হাতে-কলমে

Redis-এ একটি মান রাখুন, container মুছুন, নতুন container-এ মানটি ফিরে পান।

::: details সমাধান
```bash
docker run -d --name r1 -v cache:/data redis:8.4-alpine redis-server --appendonly yes > /dev/null
until docker exec r1 redis-cli ping > /dev/null 2>&1; do sleep 0.5; done
docker exec r1 redis-cli set tea hot
docker stop r1 > /dev/null && docker rm r1 > /dev/null
docker run -d --name r2 -v cache:/data redis:8.4-alpine redis-server --appendonly yes > /dev/null
until docker exec r2 redis-cli ping 2> /dev/null | grep -q PONG; do sleep 0.5; done
docker exec r2 redis-cli get tea
```

```text [আউটপুট]
OK
hot
```
:::

## রিভিশন

- হোটেল ও লকারের উপমাটি বলুন।
- চলন্ত database-এর folder `tar` করবেন না কেন?
- `docker rm -v` কী মোছে?
