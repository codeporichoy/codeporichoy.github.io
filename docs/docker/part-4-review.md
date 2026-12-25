# 🛠 Part 4: Project ও Revision

পুরো app এখন একটি ফাইল। নতুন সহকর্মী `git clone` আর `docker compose up` দিলেই তৈরি।

## প্রজেক্ট: পড়ার তালিকা, পুরো stack

- `api` (Flask) + `db` (Postgres) + `adminer` (শুধু `tools` profile-এ)
- `db` সুস্থ হলে তবেই `api`
- Password secret-এ, `inspect`-এ যেন না দেখা যায়
- `down` দিয়ে আবার চালালে বইগুলো যেন থাকে

::: details একটি সমাধান
```bash
mkdir books && cd books && echo "demo-password" > db_password.txt
printf '.git\ndb_password.txt\n' > .dockerignore
cat > app.py <<'END'
import psycopg
from flask import Flask, request

app = Flask(__name__)
password = open("/run/secrets/db_password").read().strip()

def query(sql, *args):
    with psycopg.connect(host="db", user="postgres", password=password, autocommit=True) as conn:
        cur = conn.execute(sql, args)
        return cur.fetchall() if cur.description else []

query("create table if not exists books (title text)")

@app.post("/books")
def add():
    query("insert into books values (%s)", request.form["title"])
    return "saved\n"

@app.get("/books")
def show():
    return "".join(f"- {title}\n" for (title,) in query("select title from books"))
END
cat > Dockerfile <<'END'
FROM python:3.14-slim
RUN pip install -q --no-cache-dir flask==3.1.2 "psycopg[binary]==3.2.12"
WORKDIR /app
COPY app.py .
USER nobody
CMD ["flask", "run", "--host", "0.0.0.0"]
END
cat > compose.yaml <<'END'
name: books
services:
  api:
    build: .
    ports: ["8080:5000"]
    secrets: [db_password]
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -h localhost -U postgres"]
      interval: 1s
      retries: 30
  adminer:
    image: adminer:5
    ports: ["127.0.0.1:8081:8080"]
    profiles: [tools]
volumes:
  pgdata:
secrets:
  db_password:
    file: ./db_password.txt
END
docker compose up -d
until curl -sf localhost:8080/books; do sleep 0.5; done
curl -s -d "title=Pather Panchali" localhost:8080/books
curl -s -d "title=Shesher Kobita" localhost:8080/books
docker compose down && docker compose up -d
until curl -sf localhost:8080/books; do sleep 0.5; done
docker inspect books-api-1 books-db-1 | grep -c "demo-password"
docker compose down -v
```

```text [আউটপুট]
saved
saved
- Pather Panchali
- Shesher Kobita
0
```
:::

## মিশ্র প্রশ্ন

**১. কোড বদলে `up -d` দিলাম, পুরোনোটাই আসে।**

::: details উত্তর
`up -d --build`, বা `watch`। ([Compose](./docker-compose-intro))
:::

**২. `.env`-এ দিলাম, container-এর ভেতরে নেই।**

::: details উত্তর
`.env` শুধু `${...}` ভরে। `environment` বা `env_file` দিন। ([Compose-এর অংশ](./docker-compose-services))
:::

**৩. প্রথমবার app মরে, দ্বিতীয়বার চালালে ঠিক।**

::: details উত্তর
Database তখনও তৈরি হয়নি। `condition: service_healthy`। ([Health Check](./healthchecks))
:::

**৪. Folder-এর নাম বদলালাম, ডেটা নেই।**

::: details উত্তর
Project-এর নাম বদলেছে, নতুন volume হয়েছে। `name:` লিখে দিন। ([Network ও Volume](./docker-compose-networks-volumes))
:::

**৫. Admin panel শুধু দরকারে চালাতে চাই।**

::: details উত্তর
`profiles: [tools]`। ([উন্নত কৌশল](./docker-compose-advanced))
:::
