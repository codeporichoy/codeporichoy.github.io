# ২৩. Compose-এ Network ও Volume

> **এই অধ্যায় শেষে পারবেন:** Compose-এ front ও back আলাদা করতে, ডেটা গোছাতে, আর দুই project জুড়তে।
>
> **আগে জানা দরকার:** [Compose-এর অংশ](./docker-compose-services), [Network-এর ভেতরে](./advanced-networking)

## গল্প দিয়ে শুরু

এক ঘরের office ছোট দলে চলে। দল বড় হলে হিসাবের ঘর আলাদা হয়, আর তার চাবি সবার কাছে থাকে না। Compose-এ না বললে সবাই এক ঘরে। দুটি লাইন যোগ করলেই database-এর জন্য তালাবন্ধ ঘর।

## সহজ করে ভাবুন: ঘোষণা আর ব্যবহার

প্রতিটি নাম দুবার আসে: নিচে **ঘোষণা** ("এই নামে একটি ঘর আছে"), service-এ **ব্যবহার** ("আমি ওই ঘরে বসি")।

```text
services:
  api:
    networks: [front, back]     ← ব্যবহার
networks:
  front:                        ← ঘোষণা
  back:
```

## টার্মিনালে দেখি

### ১. দুটি ঘর

```bash
mkdir rooms && cd rooms
cat > compose.yaml <<'END'
services:
  proxy:
    image: nginx:1.30-alpine
    ports: ["8080:80"]
    networks: [front]
  api:
    image: alpine:3.24
    command: ["sleep", "300"]
    init: true
    networks: [front, back]
  db:
    image: redis:8.4-alpine
    networks:
      back:
        aliases: [database]
    volumes:
      - data:/data

networks:
  front:
  back:
    internal: true

volumes:
  data:
END
docker compose up -d && sleep 1
docker compose exec api nc -z -w2 database 6379 && echo "api -> database: yes"
docker compose exec proxy nc -z -w2 database 6379 || echo "proxy -> database: no"
docker compose down -v
```

```text [আউটপুট]
api -> database: yes
nc: bad address 'database'
proxy -> database: no
```

`networks:` না লিখলে সবাই `default` নামের একটি network-এ। একবার লিখলে সেই service আর `default`-এ **থাকে না**।

### ২. Volume-এর তিন রূপ

```bash
mkdir -p html && echo "<h1>from my folder</h1>" > html/index.html
cat > compose.yaml <<'END'
services:
  web:
    image: nginx:1.30-alpine
    ports: ["8080:80"]
    volumes:
      - ./html:/usr/share/nginx/html:ro
      - logs:/var/log/extra
      - type: tmpfs
        target: /scratch
        tmpfs: { size: 1048576 }
volumes:
  logs:
END
docker compose up -d && sleep 1
curl -s localhost:8080
docker inspect -f '{{range .Mounts}}{{.Type}}: {{.Destination}}{{println}}{{end}}' rooms-web-1 | grep . | sort
docker compose down -v
```

```text [আউটপুট]
<h1>from my folder</h1>
bind: /usr/share/nginx/html
tmpfs: /scratch
volume: /var/log/extra
```

`./html` জানালা, `logs` লকার, `tmpfs` memory। পথ সবসময় `compose.yaml`-এর folder থেকে ধরা হয়।

### ৩. ছোট config ফাইল: `configs`

ফাইল আলাদা না রেখে compose ফাইলেই লিখে দেওয়া যায়:

```bash
cat > compose.yaml <<'END'
services:
  web:
    image: nginx:1.30-alpine
    ports: ["8080:80"]
    configs:
      - source: site
        target: /etc/nginx/conf.d/default.conf
configs:
  site:
    content: |
      server {
        listen 80;
        location / { return 200 "configured inline\n"; }
      }
END
docker compose up -d && sleep 1
curl -s localhost:8080
docker compose down
```

```text [আউটপুট]
configured inline
```

(ভেতরে `$uri`-র মতো কিছু থাকলে `$$uri` লিখতে হবে।)

### ৪. আগে থেকে থাকা জিনিস: `external`

দুই আলাদা project একই network-এ:

```bash
docker network create shared > /dev/null
mkdir -p ~/one ~/two
cat > ~/one/compose.yaml <<'END'
services:
  api:
    image: nginx:1.30-alpine
    networks: { shared: { aliases: [shop-api] } }
networks:
  shared: { external: true }
END
cat > ~/two/compose.yaml <<'END'
services:
  client:
    image: alpine:3.24
    command: ["wget", "-qO-", "http://shop-api"]
    networks: [shared]
networks:
  shared: { external: true }
END
docker compose --project-directory ~/one -f ~/one/compose.yaml up -d && sleep 1
docker compose --project-directory ~/two -f ~/two/compose.yaml run --rm client | grep "<title>"
docker compose --project-directory ~/one -f ~/one/compose.yaml down
docker network ls -qf name=shared | wc -l
```

```text [আউটপুট]
<title>Welcome to nginx!</title>
1
```

`external` মানে "এটি আমার নয়": Compose বানায়ও না, মোছেও না। গুরুত্বপূর্ণ ডেটার volume-ও এভাবে `down -v` থেকে বাঁচানো যায়।

### ৫. নাম বদলালে ডেটা "হারায়"

Volume-এর আসল নাম `project_volume`। Folder-এর নাম বদলালে project-ও বদলায়, আর Compose নতুন **খালি** volume বানায়। পুরোনোটি আছে, শুধু নাম আলাদা:

```bash
cd ~ && mkdir old && printf 'services:\n  s:\n    image: alpine:3.24\n    command: sh -c "ls /data; touch /data/file"\n    volumes: ["box:/data"]\nvolumes:\n  box:\n' > old/compose.yaml
(cd old && docker compose run --rm s)
mv old new && (cd new && docker compose run --rm s)
docker volume ls -q | grep _box
```

```text [আউটপুট]
new_box
old_box
```

উপায়: ফাইলের শুরুতে `name: shop` লিখে দিন, folder-এর নামে আর কিছু যায় আসে না।

## বলুন তো, `cache`-কে কে পাবে?

`web`-এ `networks: [front]`, `cache`-এ `networks:` লেখাই নেই। `web` থেকে `cache:6379`?

::: details উত্তর দেখুন
পাবে না। `cache` বসেছে `default`-এ, `web` শুধু `front`-এ। যেখানে একজনে `networks` লিখবেন, সেখানে যাদের সাথে কথা বলবে তাদেরও লিখতে হবে।
:::

## সাধারণ ভুল

**১. নিচে ঘোষণা ভুলে যাওয়া।** `service "db" refers to undefined volume data`। নিচে `volumes: data:` যোগ করুন।

**২. Database-এর ডেটা `./data` bind mount-এ।** Permission-এর ঝামেলা, macOS ও Windows-এ ধীর। নামওয়ালা volume।

**৩. `down -v` script-এ রাখা।** একদিন production-এ চলবে। `-v` সবসময় হাতে লিখুন।

## পাঁচ লাইনে সারাংশ

1. নিচে ঘোষণা, service-এ ব্যবহার।
2. `internal: true` দিয়ে database-এর ঘরে তালা।
3. `./` জানালা, নাম লকার।
4. `external: true` মানে Compose বানায় না, মোছে না।
5. `name:` লিখে project-এর নাম স্থির রাখুন।

## নিজেকে যাচাই করুন

**১. Volume-এ নিজের পছন্দের নাম?**

::: details উত্তর
`volumes: { data: { name: shop-data } }`, তাহলে সামনে project-এর নাম বসে না।
:::

**২. দুই project কথা বলবে কীভাবে, সবচেয়ে সহজে?**

::: details উত্তর
একটি `external` network, দুটিতেই ঘোষণা।
:::

## হাতে-কলমে

এমন compose লিখুন যেখানে database-এর volume `external`, আর দেখান যে `down -v`-ও সেটি মোছে না।

::: details সমাধান
```bash
cd ~ && mkdir keep && cd keep && docker volume create precious > /dev/null
cat > compose.yaml <<'END'
services:
  cache:
    image: redis:8.4-alpine
    volumes: ["precious:/data"]
volumes:
  precious:
    external: true
END
docker compose up -d && docker compose down -v
docker volume ls -qf name=precious
```

```text [আউটপুট]
precious
```
:::

## রিভিশন

- ঘোষণা আর ব্যবহার কোথায় কোথায়?
- `external` কোন দুটি কাজ করে না?
- Folder-এর নাম বদলালে ডেটা কোথায় যায়?
