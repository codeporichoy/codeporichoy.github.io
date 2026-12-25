# ৪৮. Project: WordPress, MERN ও ELK

> **এই অধ্যায় শেষে পারবেন:** তিনটি জনপ্রিয় stack নিজে দাঁড় করাতে, আর যেকোনো অচেনা Compose ফাইল পড়ে বুঝতে।
>
> **আগে জানা দরকার:** [Compose](./docker-compose-services), [Volume](./volumes)

## গল্প দিয়ে শুরু

IKEA-র আলমারি: সব টুকরো বাক্সে, সাথে একটি নকশা। আলাদা আলাদা আলমারির নকশা দেখতে আলাদা, কিন্তু নিয়ম এক: কোন টুকরো, কোথায় জোড়া, কোন ক্রমে। এই অধ্যায়ে তিনটি আলমারি।

## সহজ করে ভাবুন: অচেনা Compose পড়ার চার প্রশ্ন

1. **কারা আছে?** `services`
2. **কোন দরজা খোলা?** `ports`, আর `127.0.0.1` আছে কি না
3. **কোনটি মুছলে সর্বনাশ?** `volumes`
4. **কোন password বদলাতে হবে?** `environment`, `secrets`

Internet থেকে নামানো প্রতিটি ফাইলে চালানোর **আগে** এই চারটি দেখুন।

## টার্মিনালে দেখি

### ১. WordPress

```bash
mkdir blog && cd blog
printf "demo-password" > db_password.txt
cat > compose.yaml <<'END'
services:
  wordpress:
    image: wordpress:7.2-php8.5-apache
    ports: ["8080:80"]
    environment:
      WORDPRESS_DB_HOST: db
      WORDPRESS_DB_USER: blog
      WORDPRESS_DB_NAME: blog
      WORDPRESS_DB_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
    volumes: ["files:/var/www/html"]
    depends_on: { db: { condition: service_healthy } }
    restart: unless-stopped
  db:
    image: mysql:8.4
    environment:
      MYSQL_DATABASE: blog
      MYSQL_USER: blog
      MYSQL_PASSWORD_FILE: /run/secrets/db_password
      MYSQL_RANDOM_ROOT_PASSWORD: "yes"
    secrets: [db_password]
    volumes: ["data:/var/lib/mysql"]
    healthcheck:
      test: ["CMD-SHELL", "mysql -h 127.0.0.1 -u blog -p$$(cat /run/secrets/db_password) -e 'select 1' blog"]
      interval: 5s
      start_period: 90s
      start_interval: 2s
    restart: unless-stopped
volumes:
  files:
  data:
secrets:
  db_password: { file: ./db_password.txt }
END
docker compose up -d --wait
until curl -sfL localhost:8080 -o page.html; do sleep 2; done
grep -o "<title>[^<]*" page.html
```

```text [আউটপুট]
<title>WordPress &rsaquo; Installation
```

**দুটি** জিনিস backup নিতে হয়: `data` (লেখা) আর `files` (ছবি, plugin)। একটি থাকলে অন্যটি ছাড়া site অর্ধেক।

### ২. MERN: MongoDB, Express, React, Node

```bash
cd ~ && mkdir mern && cd mern && mkdir -p api web/src
echo '{ "type": "module", "private": true, "dependencies": { "express": "5.3.0", "mongodb": "8.0.0" } }' > api/package.json
cat > api/server.js <<'END'
import express from "express";
import { MongoClient } from "mongodb";

const notes = new MongoClient(process.env.MONGO_URL).db("app").collection("notes");
const app = express().use(express.json());
app.get("/api/notes", async (req, res) => res.json(await notes.find({}, { projection: { _id: 0 } }).toArray()));
app.post("/api/notes", async (req, res) => {
  await notes.insertOne({ text: String(req.body.text) });
  res.status(201).json({ ok: true });
});
const server = app.listen(8000);
process.on("SIGTERM", () => server.close(() => process.exit(0)));
END
cat > api/Dockerfile <<'END'
FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev --silent
COPY server.js .
USER node
CMD ["node", "server.js"]
END

cat > web/package.json <<'END'
{ "type": "module", "private": true, "scripts": { "build": "vite build" },
  "dependencies": { "react": "19.3.1", "react-dom": "19.3.1" },
  "devDependencies": { "vite": "8.4.6", "@vitejs/plugin-react": "6.4.0" } }
END
echo 'import react from "@vitejs/plugin-react"; export default { plugins: [react()] };' > web/vite.config.js
echo '<!doctype html><title>Notes</title><div id="root"></div><script type="module" src="/src/main.jsx"></script>' > web/index.html
cat > web/src/main.jsx <<'END'
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

function App() {
  const [notes, setNotes] = useState([]);
  useEffect(() => { fetch("/api/notes").then((r) => r.json()).then(setNotes); }, []);
  return <ul>{notes.map((n, i) => <li key={i}>{n.text}</li>)}</ul>;
}
createRoot(document.getElementById("root")).render(<App />);
END
printf ':80 {\n  handle /api/* {\n    reverse_proxy api:8000\n  }\n  handle {\n    root * /srv\n    try_files {path} /index.html\n    file_server\n  }\n}\n' > web/Caddyfile
cat > web/Dockerfile <<'END'
FROM node:26-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install --silent
COPY . .
RUN npm run build --silent

FROM caddy:2.11-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
END
printf 'node_modules\ndist\n' | tee api/.dockerignore > web/.dockerignore

cat > compose.yaml <<'END'
services:
  web:
    build: ./web
    ports: ["8081:80"]
    depends_on: [api]
  api:
    build: ./api
    environment: { MONGO_URL: "mongodb://mongo:27017" }
    networks: [default, data]
    depends_on: { mongo: { condition: service_healthy } }
  mongo:
    image: mongo:8
    volumes: ["db:/data/db"]
    networks: [data]
    healthcheck: { test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping').ok"], interval: 5s, start_period: 40s, start_interval: 2s }
networks:
  data: { internal: true }
volumes:
  db:
END
docker compose up -d --build --wait && sleep 1
curl -s localhost:8081 | grep -o "<title>.*</title>"
curl -s localhost:8081/api/notes --json '{"text":"learn docker"}'; echo
curl -s localhost:8081/api/notes; echo
docker compose exec -T web sh -c 'ls /srv; which node || echo "no node here"'
```

```text [আউটপুট]
<title>Notes</title>
{"ok":true}
[{"text":"learn docker"}]
assets
index.html
no node here
```

React শেষে শুধু কিছু ফাইল, তাই চূড়ান্ত image-এ Node নেই ([multi-stage](./multi-stage-builds))। Browser একটিই ঠিকানা দেখে, তাই **CORS-এর ঝামেলাও নেই**। Mongo-তে এখানে password নেই, কারণ সে `internal` network-এ বন্দী। Production-এ তবু দিন (`MONGO_INITDB_ROOT_USERNAME`…)। আসল project-এ `package-lock.json` commit করে `npm ci` লিখুন।

### ৩. ELK: Log খোঁজার কারখানা

Elasticsearch (জমা ও খোঁজা), Kibana (দেখা), Filebeat (আনা)। ভারী: অন্তত **৪ GB** memory ফাঁকা রাখুন।

```yaml
services:
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:9.6.0
    environment:
      discovery.type: single-node
      xpack.security.enabled: "false"      # শুধু শেখার জন্য!
      ES_JAVA_OPTS: "-Xms1g -Xmx1g"
    volumes: ["logs:/usr/share/elasticsearch/data"]
    healthcheck:
      test: ["CMD-SHELL", "curl -sf localhost:9200/_cluster/health"]
      interval: 10s
      start_period: 90s
  kibana:
    image: docker.elastic.co/kibana/kibana:9.6.0
    environment: { ELASTICSEARCH_HOSTS: "http://elasticsearch:9200" }
    ports: ["127.0.0.1:5601:5601"]
    depends_on: { elasticsearch: { condition: service_healthy } }
  filebeat:
    image: docker.elastic.co/beats/filebeat:9.6.0
    user: root
    command: ["filebeat", "-e", "--strict.perms=false"]
    volumes:
      - ./filebeat.yml:/usr/share/filebeat/filebeat.yml:ro
      - /var/lib/docker/containers:/var/lib/docker/containers:ro
    depends_on: { elasticsearch: { condition: service_healthy } }
volumes:
  logs:
```

`filebeat.yml`:

```yaml
filebeat.inputs:
  - type: filestream
    id: docker
    paths: ["/var/lib/docker/containers/*/*-json.log"]
    parsers:
      - container: ~
    prospector.scanner.symlinks: true
output.elasticsearch:
  hosts: ["http://elasticsearch:9200"]
```

- তিনটির version **একই** হতে হবে।
- Elasticsearch `max virtual memory areas vm.max_map_count` বলে মরলে host-এ `sudo sysctl -w vm.max_map_count=1048576`।
- একটি ছোট server-এ ELK-র চেয়ে **Grafana Loki** অনেক হালকা ([Logs](./container-logs))।

## বলুন তো, কোথায় বিপদ?

Internet থেকে পাওয়া একটি ফাইলে: `ports: ["27017:27017"]`, কোনো password নেই। Laptop-এ চালালেন। বিপদ আছে?

::: details উত্তর দেখুন
আছে। `127.0.0.1` নেই, তাই একই Wi-Fi-র যে কেউ ঢুকতে পারে, আর server-এ হলে সারা পৃথিবী। Password-ছাড়া খোলা MongoDB খুঁজে মুছে মুক্তিপণ চাওয়ার bot দিনরাত ঘোরে। `ports` মুছুন, বা `127.0.0.1:` দিন।
:::

## সাধারণ ভুল

**১. `wordpress:latest`।** একদিন PHP-র বড় version বদলে plugin ভাঙে। নির্দিষ্ট tag।

**২. React-এ `REACT_APP_...` বা `VITE_...` চলার সময় বদলাবে ভাবা।** Build-এর সময়ই বসে যায়, আর browser-এ সবাই পড়তে পারে। গোপন কিছু নয়।

**৩. ELK-র port `9200` internet-এ।** Log-এ সব আছে। `127.0.0.1` বা ভেতরে।

## পাঁচ লাইনে সারাংশ

1. অচেনা ফাইলে আগে চার প্রশ্ন।
2. WordPress: দুটি volume, দুটিই backup।
3. React শেষে শুধু ফাইল, Node লাগে না।
4. এক ঠিকানায় থাকলে CORS নেই।
5. ELK ভারী, Loki হালকা।

## নিজেকে যাচাই করুন

**১. এই stack-গুলো হুবহু production-এ?**

::: details উত্তর
না। আগে [production-এর তালিকা](./production): HTTPS, সীমা, backup, log-এর ঘোরানো।
:::

**২. MySQL না Postgres?**

::: details উত্তর
WordPress MySQL/MariaDB চায়। নিজের নতুন app-এ যা team জানে, সন্দেহে Postgres।
:::

## হাতে-কলমে

WordPress-এর দুটি জিনিসই একটি folder-এ backup নিন, আর দেখান দুটিই খালি নয়।

::: details সমাধান
```bash
cd ~/blog && mkdir backup
docker compose exec -T db sh -c 'MYSQL_PWD=$(cat /run/secrets/db_password) mysqldump --no-tablespaces -h 127.0.0.1 -u blog blog' | gzip > backup/data.sql.gz
docker run --rm -v blog_files:/f:ro -v ./backup:/b alpine:3.24 tar czf /b/files.tar.gz -C /f .
gzip -t backup/*.gz && tar tzf backup/files.tar.gz | grep -c "wp-config.php$"
gunzip -c backup/data.sql.gz | grep -c "Dump completed"
```

```text [আউটপুট]
1
1
```
শেষ লাইনটি সবচেয়ে দরকারি: `mysqldump` মাঝপথে ব্যর্থ হলেও `gzip` একটি ঠিকঠাক, কিন্তু **খালি**, ফাইল বানায়।
:::

## রিভিশন

- চার প্রশ্ন কী কী?
- React-এর image-এ Node নেই কেন?
- WordPress-এ কোন দুটি volume?
