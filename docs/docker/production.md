# ৩৭. Production: একটি Server-এ ঠিকঠাক চালানো

> **এই অধ্যায় শেষে পারবেন:** একটি VPS-এ app নিরাপদে বসাতে: HTTPS, backup, update, আর পড়ে গেলে নিজে ওঠা।
>
> **আগে জানা দরকার:** [CI/CD](./cicd), [Security](./security-basics), [Health Check](./healthchecks)

## গল্প দিয়ে শুরু

ঘরে রান্না আর রেস্তোরাঁ চালানোর পার্থক্য রান্নায় নয়। রেস্তোরাঁয় লাগে তালা, গ্যাসের পরীক্ষা, দুধ শেষ হলে কী হবে তার পরিকল্পনা, আর রাঁধুনি অসুস্থ হলে কে আসবে। App laptop-এ চললে রান্না হয়েছে। এবার **রেস্তোরাঁ**।

## সহজ করে ভাবুন: একটি server-এর নকশা

```mermaid
graph LR
    I["Internet"] -- "80, 443" --> P["Caddy<br/>HTTPS"]
    P -- "front" --> A["app"]
    A -- "back (internal)" --> D["Postgres"]
    D --> V["volume"]
    V --> B["রোজ রাতে backup<br/>অন্য জায়গায়"]
```

বাইরে মাত্র **দুটি port**। বাকি সব ভেতরে।

## টার্মিনালে দেখি

### ১. পুরো ফাইল

```bash
mkdir shop && cd shop
printf "demo-pass" > db_password.txt
cat > Caddyfile <<'END'
{$DOMAIN} {
	reverse_proxy app:8000
	encode gzip
	header X-Content-Type-Options nosniff
}
END
cat > compose.yaml <<'END'
name: shop

x-defaults: &defaults
  restart: unless-stopped
  security_opt: ["no-new-privileges:true"]
  logging:
    driver: local
    options: { max-size: 10m, max-file: "3" }

services:
  proxy:
    <<: *defaults
    image: caddy:2.11-alpine
    ports: ["80:80", "443:443"]
    environment: { DOMAIN: "${DOMAIN:?set DOMAIN in .env}" }
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy:/data
    networks: [front]
    depends_on:
      app: { condition: service_healthy }

  app:
    <<: *defaults
    image: ${IMAGE:-python:3.14-slim}
    command: ["python", "-m", "http.server", "8000", "--directory", "/srv"]
    user: "10001"
    read_only: true
    cap_drop: [ALL]
    mem_limit: 256m
    networks: [front, back]
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request as r; r.urlopen('http://127.0.0.1:8000')"]
      interval: 2s
      retries: 10
    depends_on:
      db: { condition: service_healthy }

  db:
    <<: *defaults
    image: postgres:18-alpine
    environment: { POSTGRES_PASSWORD_FILE: /run/secrets/db_password }
    secrets: [db_password]
    volumes: ["pgdata:/var/lib/postgresql"]
    mem_limit: 512m
    networks: [back]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h localhost -U postgres"]
      interval: 2s
      retries: 20

networks:
  front:
  back: { internal: true }
volumes:
  caddy:
  pgdata:
secrets:
  db_password: { file: ./db_password.txt }
END
echo "DOMAIN=localhost" > .env
docker compose up -d --wait && sleep 2
curl -sk -o /dev/null -w 'https: %{http_code}\n' https://localhost
curl -s -o /dev/null -w 'http goes to: %{redirect_url}\n' http://localhost
docker compose ps --format '{{.Service}}: {{.Health}} {{.Ports}}' | sort
```

```text [আউটপুট]
https: 200
http goes to: https://localhost/
app: healthy
db: healthy 5432/tcp
proxy:  0.0.0.0:80->80/tcp, [::]:80->80/tcp, 0.0.0.0:443->443/tcp, [::]:443->443/tcp, 443/udp, 2019/tcp
```

`.env`-এ আসল `DOMAIN=shop.example.com` দিলে, আর DNS এই server-এ দেখালে, Caddy **নিজেই HTTPS certificate** আনে ও নবায়ন করে। (`localhost`-এ নিজের বানানো certificate দেয়, তাই `-k`।)

### ২. Server প্রস্তুত করা, একবার

```bash [চালাবেন না]
# ১. root নয়, key দিয়ে login
sudo adduser deploy && sudo usermod -aG docker deploy
# /etc/ssh/sshd_config: PasswordAuthentication no, PermitRootLogin no

# ২. নিজে নিজে নিরাপত্তার update
sudo apt install unattended-upgrades

# ৩. firewall (মনে রাখুন, Docker-এর -p একে পাশ কাটায়)
sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable

# ৪. log-এর সীমা ও Docker restart-এও container চলা
echo '{"log-driver":"local","live-restore":true}' | sudo tee /etc/docker/daemon.json
sudo systemctl restart docker
```

### ৩. Backup, আর **ফেরানোর মহড়া**

```bash
docker compose exec -T db psql -U postgres -qc "create table orders (item text); insert into orders values ('tea'), ('cake')"
cat > backup.sh <<'END'
#!/bin/sh
set -e
mkdir -p backups
docker compose exec -T db pg_dump -U postgres -Fc postgres > backups/tmp.dump
mv backups/tmp.dump "backups/shop-$(date +%F).dump"
ls -1t backups/*.dump | tail -n +15 | xargs -r rm
END
sh backup.sh && ls backups | wc -l

docker compose exec -T db psql -U postgres -qc "drop table orders"
docker compose exec -T db pg_restore -U postgres -d postgres < backups/shop-*.dump
docker compose exec -T db psql -U postgres -Atc "select count(*) from orders"
```

```text [আউটপুট]
1
2
```

Cron-এ রোজ রাতে (`0 2 * * * cd /srv/shop && ./backup.sh`), তারপর অন্য জায়গায় (`rclone`, `restic`) পাঠান। শেষ ১৪টি থাকে। **যে backup কখনো ফেরানো হয়নি, সেটি backup নয়, আশা।**

### ৪. Update

নতুন image: [`deploy.sh`](./cicd) দিয়ে, সুস্থ না হলে নিজে ফেরে। Database-এর বড় version (17 → 18) কিন্তু শুধু tag বদলে হয় না: আগে dump, নতুন volume-এ নতুন version, তারপর restore।

মাসে একবার জায়গা খালি:

```bash [চালাবেন না]
docker image prune -a --filter "until=720h"
docker builder prune --keep-storage 5GB
```

### ৫. পড়ে গেলে ওঠে তো?

```bash
docker kill shop-app-1 > /dev/null
docker inspect -f '{{.State.Status}}' shop-app-1
docker compose up -d --wait && docker inspect -f '{{.State.Status}}' shop-app-1
```

```text [আউটপুট]
exited
running
```

`docker kill` নিজের হাতে করলে Docker ধরে নেয় আপনি **ইচ্ছা করে** থামিয়েছেন, তাই `unless-stopped`-ও ওঠায় না। App নিজে ভেঙে পড়লে ওঠায়।

### ৬. চালুর আগের তালিকা

- [ ] বাইরে শুধু ৮০ ও ৪৪৩, database-এর `-p` নেই
- [ ] Image-এ পূর্ণ version বা commit hash, `latest` নয়
- [ ] root নয়, `mem_limit` আছে
- [ ] Health check ও `restart: unless-stopped`
- [ ] Log-এর সীমা
- [ ] Secret ফাইলে, Git-এ নয়
- [ ] Backup অন্য জায়গায়, আর একবার ফিরিয়ে দেখা
- [ ] বাইরে থেকে uptime পরীক্ষা
- [ ] আগের version-এ ফেরার কমান্ড লেখা আছে

## বলুন তো, Server restart হলো

VPS রাতে reboot হলো। `restart: unless-stopped` আছে। সব কি নিজে উঠবে?

::: details উত্তর দেখুন
হ্যাঁ, যদি Docker নিজে boot-এ চালু হয় (`systemctl enable docker`, সাধারণত থাকে)। তবে তখন `depends_on`-এর ক্রম **মানা হয় না**, সব একসাথে ওঠে। তাই app-এ database-এ আবার-চেষ্টা থাকা চাই।
:::

## সাধারণ ভুল

**১. Server-এ বসে `docker build`।** Memory শেষ হয়ে চলন্ত site-ই মরে। CI-তে build, server-এ শুধু pull।

**২. Server-এ ফাইল হাতে বদলানো।** পরের deploy-এ হারায়, আর কেউ জানে না। সব Git-এ।

**৩. একই disk-এ backup।** Disk গেলে দুটোই।

## পাঁচ লাইনে সারাংশ

1. বাইরে ৮০ ও ৪৪৩, বাকি ভেতরে।
2. Caddy নিজে HTTPS আনে।
3. Backup মানে ফেরানোর মহড়াও।
4. Build CI-তে, server শুধু চালায়।
5. তালিকা মিলিয়ে তবেই চালু।

## নিজেকে যাচাই করুন

**১. একটি server-এ কয়টি app?**

::: details উত্তর
Memory যতক্ষণ কুলায়। একটি Caddy, আর প্রতিটি app নিজের compose-এ, একটি `external` network দিয়ে জোড়া।
:::

**২. কখন এক server যথেষ্ট নয়?**

::: details উত্তর
এক server বন্ধ হলে যদি ব্যবসা থেমে যায়, বা চাপ এক server-এ না ধরে। তখন [Orchestration](./swarm-basics)।
:::

## হাতে-কলমে

Backup script-টি এমন করুন যেন ০ byte-এর dump হলে পুরোনোগুলো না মোছে, আর error দেয়।

::: details সমাধান
```bash
sed -i 's|^mv |[ -s backups/tmp.dump ] \|\| { echo "empty backup, stopping"; exit 1; }\nmv |' backup.sh
sed 's/pg_dump -U postgres -Fc postgres/true/' backup.sh > broken.sh
sh broken.sh; echo "exit $?"
sh backup.sh && echo "real one is fine"
docker compose down -v
```

```text [আউটপুট]
empty backup, stopping
exit 1
real one is fine
```
:::

## রিভিশন

- বাইরে কোন দুটি port?
- `docker kill` দিলে নিজে ওঠে না কেন?
- নয়টি পয়েন্টের কোনগুলো আপনার project-এ নেই?
