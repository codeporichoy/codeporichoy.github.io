# ১২. .dockerignore: কী পাঠাব না

> **এই অধ্যায় শেষে পারবেন:** Build দ্রুত, ছোট ও নিরাপদ রাখতে অদরকারি ফাইল বাদ দিতে।
>
> **আগে জানা দরকার:** [Dockerfile](./dockerfile-basics), [.gitignore](/git/gitignore)

## গল্প দিয়ে শুরু

বেড়াতে যাচ্ছেন দুই দিনের জন্য, আর ব্যাগে ভরলেন পুরো আলমারি। ভারী তো বটেই, সাথে বেখেয়ালে চলে গেল **বাড়ির চাবি আর ব্যাংকের কাগজ**। `COPY . .` ঠিক তাই করে, যদি না দরজায় একটি তালিকা টাঙান: "এগুলো যাবে না"।

## সহজ করে ভাবুন: দরজার তালিকা

`docker build .` লিখলে `.` folder-টি (**build context**) builder-এর হাতে যায়। `.dockerignore` হলো দরজার প্রহরী: তালিকার জিনিস ভেতরেই ঢোকে না, তাই `COPY . .`-ও তা পায় না।

## টার্মিনালে দেখি

### ১. না থাকলে কী হয়

```bash
mkdir app && cd app
echo 'print("hi")' > app.py
echo "DB_PASSWORD=demo-only" > .env
mkdir -p node_modules .git && head -c 30000000 /dev/zero > node_modules/big.bin && echo x > .git/config
printf 'FROM python:3.14-slim\nWORKDIR /app\nCOPY . .\nCMD ["python", "app.py"]\n' > Dockerfile

docker build -q -t leaky . > /dev/null
docker run --rm leaky sh -c 'ls -A; du -sm . | cut -f1; cat .env'
```

```text [আউটপুট]
.env
.git
Dockerfile
app.py
node_modules
29
DB_PASSWORD=demo-only
```

৩০ MB বাড়তি, আর **password image-এর ভেতরে**। Registry-তে পাঠালে যে নামাবে সে-ই পাবে।

### ২. `.dockerignore`

```bash
cat > .dockerignore <<'END'
.git
.env
.env.*
!.env.example
node_modules
**/__pycache__
*.log
Dockerfile
.dockerignore
END
docker build -q -t clean . > /dev/null
docker run --rm clean ls -A
```

```text [আউটপুট]
app.py
```

### ৩. নিয়মগুলো

| লেখা | মানে |
| --- | --- |
| `node_modules` | শুধু **মূল** folder-এরটি |
| `**/node_modules` | যেকোনো গভীরতায় |
| `*.log` | মূল folder-এর `.log` |
| `!keep.log` | এটি বাদ যাবে না |
| `# কথা` | মন্তব্য |

[`.gitignore`](/git/gitignore)-এর মতো দেখতে, কিন্তু একটি বড় পার্থক্য: সেখানে `*.log` সব গভীরতায় ধরে, এখানে শুধু উপরে।

```bash
mkdir -p logs/deep && touch top.log logs/deep/inner.log
docker build -q -t clean . > /dev/null
docker run --rm clean find . -name "*.log"
sed -i 's/^\*\.log/**\/*.log/' .dockerignore
docker build -q -t clean . > /dev/null
docker run --rm clean find . -name "*.log" | wc -l
```

```text [আউটপুট]
./logs/deep/inner.log
0
```

### ৪. উল্টো কৌশল: সব বাদ, শুধু দরকারিটুকু

গোপন ফাইল ভুলে ঢোকার ভয় একদম না রাখতে চাইলে:

```bash
printf '*\n!app.py\n!requirements.txt\n' > .dockerignore
docker build -q -t strict . > /dev/null
docker run --rm strict ls -A
```

```text [আউটপুট]
app.py
```

### ৫. Cache-ও বাঁচে

`COPY . .`-এর cache টিকে থাকে context না বদলালে। `.git` ভেতরে গেলে প্রতি commit-এ তা বদলায়, আর পরের সব ধাপ আবার চলে। বাদ দিলে `README` বা commit বদলালেও build চোখের পলকে।

## বলুন তো, `.env` কি গেছে?

Dockerfile-এ `COPY . .`, তারপর `RUN rm .env`। Image-এ `.env` কি আর নেই?

::: details উত্তর দেখুন
চলার সময় দেখা যায় না, কিন্তু **নিচের layer-এ রয়ে গেছে**। `docker save` দিয়ে খুলে যে কেউ বের করতে পারে। মোছা নয়, ঢুকতেই না দেওয়া একমাত্র সমাধান।
:::

## সাধারণ ভুল

**১. `.dockerignore` উপ-folder-এ রাখা।** Context-এর মূলে থাকতে হবে। (একাধিক Dockerfile হলে `Dockerfile.dev.dockerignore` নামেও চলে।)

**২. Host-এর `node_modules` কপি হওয়া।** Windows বা macOS-এ তৈরি অংশ Linux-এ চলে না, অদ্ভুত error আসে।

**৩. `.gitignore` আছে, তাই নিশ্চিন্ত।** Docker সেটি পড়েই না।

## পাঁচ লাইনে সারাংশ

1. Build context মানে `.` folder-এর সব।
2. `.dockerignore` দরজায় আটকায়।
3. `.git`, `.env`, `node_modules` অবশ্যই।
4. গভীরে ধরতে `**/`।
5. ঢোকার পরে মুছলে লাভ নেই।

## নিজেকে যাচাই করুন

**১. `Dockerfile`-কে ignore করলে build চলে?**

::: details উত্তর
হ্যাঁ, builder সেটি আলাদা করে পড়ে, শুধু image-এ যায় না।
:::

**২. Context কত বড় দেখব কীভাবে?**

::: details উত্তর
Build-এর লেখায় `transferring context: 30.1MB` লাইনটি।
:::

## হাতে-কলমে

উপরের `strict` ধরনে `src/` folder-ও ঢোকান, কিন্তু তার ভেতরের `*_test.py` নয়।

::: details সমাধান
```bash
mkdir -p src && touch src/shop.py src/shop_test.py requirements.txt
printf '*\n!app.py\n!requirements.txt\n!src\nsrc/**/*_test.py\n' > .dockerignore
docker build -q -t strict . > /dev/null
docker run --rm strict find . -type f
```

```text [আউটপুট]
./app.py
./requirements.txt
./src/shop.py
```
:::

## রিভিশন

- Build context কী?
- `*.log` এখানে আর `.gitignore`-এ কীভাবে আলাদা?
- `RUN rm .env` কেন যথেষ্ট নয়?
