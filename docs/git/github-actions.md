# ২০. GitHub Actions: CI/CD

> **এই অধ্যায় শেষে পারবেন:** প্রতি push-এ test চালানো, আর `main`-এ merge হলে নিজে deploy হওয়া workflow লিখতে।
>
> **আগে জানা দরকার:** [Pull Request](./pull-request), [Hooks](./hooks)

## গল্প দিয়ে শুরু

"আমার computer-এ তো চলছিল!" এই এক বাক্যে কত শুক্রবার নষ্ট হয়েছে। সমাধান: একজন নিরপেক্ষ পরীক্ষক, যে প্রতিবার **একদম নতুন, খালি computer-এ** আপনার কোড নামিয়ে test চালায়। ক্লান্ত হয় না, ভুলে যায় না, কারও মুখ দেখে না।

## সহজ করে ভাবুন: চারটি শব্দ

```mermaid
graph LR
    E["Event<br/>push, PR"] --> W["Workflow<br/>একটি YAML ফাইল"]
    W --> J1["Job: test<br/>আলাদা computer"]
    W --> J2["Job: lint<br/>আলাদা computer"]
    J1 --> S["Steps<br/>একে একে"]
```

- **CI** (Continuous Integration): প্রতি বদলে পরীক্ষা
- **CD** (Continuous Delivery/Deployment): পাস করলে পৌঁছে দেওয়া

## টার্মিনালে দেখি

### ১. প্রথম CI

`.github/workflows/ci.yml`:

```yaml
name: CI

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-python@v7
        with:
          python-version: "3.14"
          cache: pip
      - run: pip install -r requirements.txt
      - run: pytest
```

উপর থেকে পড়ুন: *PR বা `main`-এ push হলে, একটি Ubuntu computer নাও, কোড নামাও, Python বসাও, test চালাও।* যেকোনো step-এর exit code ০ না হলে job লাল।

`uses` = অন্যের বানানো action, `run` = নিজের কমান্ড। Version নম্বর নতুন হয় (এগুলো ২০২৬-এর ডিসেম্বরের), [Marketplace](https://github.com/marketplace?type=actions)-এ দেখে নিন।

### ২. একসাথে অনেক version: matrix

```yaml
name: Test matrix

on: [pull_request]

permissions:
  contents: read

jobs:
  test:
    runs-on: ${{ matrix.os }}
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
        node: [24, 26]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: ${{ matrix.node }}
          cache: npm
      - run: npm ci
      - run: npm test
```

২ × ২ = ৪টি computer একসাথে। `npm install` নয়, **`npm ci`**: lock ফাইলে যা আছে হুবহু তা-ই।

### ৩. ক্রম, শর্ত, secret

```yaml
name: Deploy

on:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: production
  cancel-in-progress: false

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./test.sh

  deploy:
    needs: test
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v7
      - run: ./deploy.sh
        env:
          API_TOKEN: ${{ secrets.API_TOKEN }}
```

| অংশ | মানে |
| --- | --- |
| `needs: test` | test পাস না করলে deploy শুরুই হবে না |
| `environment` | আলাদা secret, আর চাইলে মানুষের অনুমতি |
| `secrets.API_TOKEN` | Settings → Secrets-এ রাখা, log-এ `***` দেখায় |
| `concurrency` | দুটি deploy একসাথে নয় |

### ৪. নিজের computer-এ আগে মহড়া

CI-তে যা চলবে, তা একটি script-এ রাখুন। তাহলে push না করেই দেখা যায়:

```bash
git init -q app && cd app
printf 'def add(a, b):\n    return a + b\n' > calc.py
printf 'from calc import add\nassert add(2, 3) == 5\nprint("all good")\n' > test_calc.py
printf '#!/bin/sh\nset -e\npython3 test_calc.py\n' > test.sh && chmod +x test.sh
git add . && git commit -qm "Add calc with test"
./test.sh; echo "exit code: $?"

sed -i 's/a + b/a/' calc.py
./test.sh 2>&1 | tail -1
```

```text [আউটপুট]
all good
exit code: 0
AssertionError
```

YAML-এর ভুল push-এর আগেই ধরে [`actionlint`](https://github.com/rhysd/actionlint)।

### ৫. `main` পাহারা দেওয়া

CI লাল, তবু merge করা গেলে লাভ কী? **Settings → Rules → Rulesets**-এ `main`-এর জন্য: PR ছাড়া push নয়, আর `test` job পাস না করলে merge নয়। [নিরাপত্তা](./security) অধ্যায়ে বিস্তারিত।

### ৬. লাল হলে

1. **Actions** tab → লাল job → লাল step, শেষ ২০ লাইন পড়ুন
2. একই কমান্ড নিজের computer-এ চালান
3. শুধু CI-তে ভাঙলে: version আলাদা? ফাইল commit হয়নি? ছোট-বড় হাতের নাম (Linux-এ `App.js` ≠ `app.js`)?

```bash [চালাবেন না]
gh run list --limit 5
gh run view --log-failed
gh run watch
```

## বলুন তো, Deploy কি চলবে?

উপরের `Deploy` workflow। কেউ `main`-এর জন্য PR খুলল, এখনো merge হয়নি।

::: details উত্তর দেখুন
না। `on: push` শুধু `main`-এ, PR খোলা মানে `main`-এ push নয়। Merge হলে `main`-এ push হয়, তখন চলবে।
:::

## সাধারণ ভুল

**১. Secret `echo` করা।** `***` দিয়ে ঢাকে, তবে একটু বদলে ছাপালে (যেমন base64) ঢাকা থাকে না।

**২. `permissions` না লেখা।** Token দরকারের চেয়ে বেশি অধিকার পেতে পারে। `contents: read` দিয়ে শুরু।

**৩. `pull_request_target`-এ অচেনা PR-এর কোড চালানো।** সেটি secret-সহ চলে, চুরি হতে পারে। সাধারণ `pull_request` নিন।

**৪. অচেনা action চোখ বুজে নেওয়া।** পুরো commit hash দিয়ে বাঁধুন।

## পাঁচ লাইনে সারাংশ

1. Event → workflow → job → step।
2. প্রতি job নতুন, খালি computer।
3. `needs` ক্রম ঠিক করে, `matrix` সংখ্যা বাড়ায়।
4. Secret কোডে নয়, Settings-এ।
5. Ruleset ছাড়া CI শুধু উপদেশ।

## নিজেকে যাচাই করুন

**১. দুই job কি একই ফাইল দেখে?**

::: details উত্তর
না, আলাদা computer। ফাইল দিতে `upload-artifact` ও `download-artifact`।
:::

**২. প্রতি রাতে একবার চালাতে চাই।**

::: details উত্তর
`on: schedule`-এ `cron: "0 20 * * *"`। সময় UTC-তে, তাই এটি বাংলাদেশে রাত ২টা।
:::

## হাতে-কলমে

Workflow লিখুন: শুধু `docs/`-এর ফাইল বদলালে চলবে, আর হাতে চালানোর বোতামও থাকবে।

::: details সমাধান
```yaml
name: Docs

on:
  workflow_dispatch:
  push:
    branches: [main]
    paths: ["docs/**"]

permissions:
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 26
          cache: npm
      - run: npm ci
      - run: npm run docs:build
```
`workflow_dispatch` থাকলে Actions পাতায় "Run workflow" বোতাম আসে।
:::

## রিভিশন

- চারটি শব্দ ক্রমে বলুন।
- `npm install` নয়, `npm ci` কেন?
- CI লাল হলে প্রথম তিন কাজ কী?
