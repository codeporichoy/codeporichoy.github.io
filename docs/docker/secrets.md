# ৩১. Secrets: গোপন কথা গোপন রাখা

> **এই অধ্যায় শেষে পারবেন:** Password ও key image, Git বা log-এ না ফেলে app-এর হাতে পৌঁছে দিতে।
>
> **আগে জানা দরকার:** [Env](./env-vars), [Compose-এর উন্নত কৌশল](./docker-compose-advanced)

## গল্প দিয়ে শুরু

বাসার চাবি পাপোশের নিচে রাখলে আপনি সুবিধা পান, চোরও পায়। কোডে password, image-এ `.env`, chat-এ token: সবই পাপোশের নিচে। "আমাদের repo তো private" মানে পাপোশটি শুধু একটু বড়।

## সহজ করে ভাবুন: কোথায় কতক্ষণ থাকে

| কোথায় রাখলেন | কে দেখতে পায় | |
| --- | --- | --- |
| কোড, Git | যার repo আছে, চিরদিন | ❌ |
| Dockerfile-এর `ENV`/`ARG` | যে image নামায় | ❌ |
| `-e PASSWORD=` | `docker inspect`, error report, child process | ⚠️ |
| **ফাইল হয়ে আসা secret** | শুধু ওই container-এর ভেতরে | ✅ |
| **Vault, cloud secret manager** | যাকে অনুমতি দেন, লেখা থাকে কে কখন নিল | ✅✅ |

## টার্মিনালে দেখি

### ১. Image-এ রাখলে কী হয়, নিজে চোর হয়ে দেখুন

```bash
mkdir leak && cd leak && echo "API_KEY=demo-key-789" > .env
printf 'FROM alpine:3.24\nARG DB_PASS\nCOPY .env /app/.env\nRUN echo "using $DB_PASS" > /dev/null && rm /app/.env\n' > Dockerfile
docker build -q --build-arg DB_PASS=demo-pass-456 -t leak . > /dev/null 2>&1

docker run --rm leak ls -A /app | wc -l
docker history --no-trunc leak | grep -o "DB_PASS=[a-z0-9-]*" | head -1
docker save leak | tar xf - && for f in $(find blobs -type f); do tar xzOf $f app/.env 2> /dev/null; done
```

```text [আউটপুট]
0
DB_PASS=demo-pass-456
API_KEY=demo-key-789
```

চালালে `.env` দেখা যায় না (`0`), তবু দুটিই বেরিয়ে এলো! Image মানে খোলা চিঠি।

### ২. ফাইল হয়ে আসা secret

```bash
cd ~ && mkdir api && cd api
printf "demo-pass-456" > db_password.txt && chmod 600 db_password.txt && echo db_password.txt > .gitignore
cat > app.py <<'END'
import os
from pathlib import Path

def secret(name):
    """Read NAME from the file in NAME_FILE, or from NAME itself."""
    path = os.environ.get(f"{name}_FILE")
    return Path(path).read_text().strip() if path else os.environ[name]

password = secret("DB_PASSWORD")
print(f"got a password with {len(password)} letters")
END
cat > compose.yaml <<'END'
services:
  api:
    image: python:3.14-slim
    command: ["python", "/app.py"]
    volumes: ["./app.py:/app.py:ro"]
    environment:
      DB_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
secrets:
  db_password:
    file: ./db_password.txt
END
docker compose run --rm api
docker compose run --rm api env | grep -c "demo-pass"
```

```text [আউটপুট]
got a password with 13 letters
0
```

`_FILE` রীতিটি official image-গুলোও মানে: `POSTGRES_PASSWORD_FILE`, `MYSQL_ROOT_PASSWORD_FILE`। নিজের app-এও রাখুন। CI থেকে এলে `file:`-এর বদলে `environment: "DB_PASSWORD"` দিয়ে সরাসরি environment থেকেও বানানো যায়।

::: info এতে কি ফাইলটি লুকানো?
Compose-এ secret আসলে bind mount, host-এ ফাইলটি খোলা অবস্থাতেই থাকে। লাভ হলো তা image, `inspect` আর log-এ যায় না। Host-এ `chmod 600` দিন। ঢাকা (encrypted) অবস্থায় রাখে [Swarm](./swarm-stack) ও নিচের হাতিয়ারগুলো।
:::

### ৩. Build-এর সময় লাগলে

```text
RUN --mount=type=secret,id=npm_token NPM_TOKEN=$(cat /run/secrets/npm_token) npm ci
```

`docker build --secret id=npm_token,env=NPM_TOKEN .`। বিস্তারিত [BuildKit](./cache-optimization)।

### ৪. Git-এ রাখতেই হলে: ঢেকে রাখা

ছোট দলে [SOPS](https://github.com/getsops/sops) + `age` চমৎকার: ফাইল Git-এ থাকে, কিন্তু encrypted, শুধু চাবিওয়ালা পড়তে পারে।

```bash [চালাবেন না]
sops encrypt --age age1xyz... secrets.env > secrets.enc.env     # Git-এ এটি
sops exec-env secrets.enc.env 'docker compose up -d'            # চালানোর সময় খোলা
```

বড় দলে: HashiCorp Vault, OpenBao, AWS বা Google Secret Manager। সেগুলো নিজে মেয়াদ শেষ করে, আর কে কখন নিল লিখে রাখে।

### ৫. Log-এ যেন না যায়

```bash
docker run --rm -e DB_URL="postgres://rina:demo-pass@db/shop" python:3.14-slim python -c "
import os
from urllib.parse import urlsplit
u = urlsplit(os.environ['DB_URL'])
print('connecting to', u.hostname + u.path, 'as', u.username)"
```

```text [আউটপুট]
connecting to db/shop as rina
```

পুরো `DB_URL` ছাপাবেন না, কী ছাপাচ্ছেন তা বেছে নিন।

### ৬. ফাঁস হয়ে গেলে

ক্রমটি [Git বইয়ে](/git/security) যেমন: **আগে বাতিল**, তারপর খোঁজ, তারপর পরিষ্কার। Registry থেকে image মুছলেও যে আগে নামিয়েছে তার কাছে আছে।

## বলুন তো, নিরাপদ?

Multi-stage: প্রথম stage-এ `COPY key.pem .` দিয়ে private repo নামালাম, শেষ stage-এ শুধু binary। Key কি registry-তে গেল?

::: details উত্তর দেখুন
শেষ image-এ যায়নি। কিন্তু build cache-এ আছে, আর [CI-তে cache `mode=max`](./cicd) দিয়ে বাইরে পাঠালে **প্রথম stage-ও** যায়! `--mount=type=ssh` বা `type=secret` নিন।
:::

## সাধারণ ভুল

**১. `.env.example`-এ আসল মান।** শুধু নামগুলো, মান ফাঁকা।

**২. সব পরিবেশে এক password।** Test server ভাঙলে production-ও যায়।

**৩. Secret কখনো না বদলানো।** কর্মী গেছেন, laptop হারিয়েছে, তবু চাবি একই। মেয়াদ ধরে বদলান।

## পাঁচ লাইনে সারাংশ

1. Image মানে খোলা চিঠি।
2. Secret আসুক ফাইল হয়ে, `/run/secrets`-এ।
3. App-এ `_FILE` রীতি রাখুন।
4. Build-এ `--mount=type=secret`।
5. ফাঁস হলে আগে বাতিল।

## নিজেকে যাচাই করুন

**১. Environment variable কি একদমই খারাপ?**

::: details উত্তর
সাধারণ setting-এ দারুণ। গোপন কিছুতে দুর্বল, কারণ `inspect` আর error report-এ বেরোয়।
:::

**২. Image-এ secret আছে কি না কীভাবে জানব?**

::: details উত্তর
`trivy image --scanners secret`, পরের [অধ্যায়ে](./security-scanning)।
:::

## হাতে-কলমে

উপরের `leak`-টি ঠিক করুন: image-এ কোনোভাবেই যেন `demo` শব্দটি না থাকে।

::: details সমাধান
```bash
cd ~/leak && rm -rf blobs *.json oci-layout
echo ".env" > .dockerignore
printf 'FROM alpine:3.24\nRUN --mount=type=secret,id=db_pass [ -s /run/secrets/db_pass ] && echo "had a password while building" > /note\nCMD ["cat", "/note"]\n' > Dockerfile
printf "demo-pass-456" > ~/pass.txt
docker build -q --secret id=db_pass,src=$HOME/pass.txt -t fixed . > /dev/null
docker run --rm fixed
docker history --no-trunc fixed | grep -c "demo-pass"
```

```text [আউটপুট]
had a password while building
0
```
:::

## রিভিশন

- পাঁচ জায়গার কোনটি ভালো, কোনটি খারাপ?
- `_FILE` রীতি কী?
- ফাঁস হলে প্রথম কাজ?
