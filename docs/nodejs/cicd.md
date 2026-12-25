# ৫৭. CI/CD: Push থেকে Production

> **এই অধ্যায় শেষে পারবেন:** GitHub Actions দিয়ে প্রতি PR পরীক্ষা করতে, image বানিয়ে ছাড়তে, আর নিরাপদে deploy ও rollback করতে।
>
> **আগে জানা দরকার:** [Test](./testing-quality), [Docker](./docker), [Git বই](../git/)

## গল্প দিয়ে শুরু

আগে নতুন রেসিপি মানে রিনা নিজে প্রতি শাখায় যেতেন। একদিন এক শাখায় গিয়ে লবণের কথা বলতে ভুললেন। এখন একটি **কনভেয়র বেল্ট**: রেসিপি জমা দিলে নিজে থেকে চাখা হয়, বাক্সে ভরা হয়, এক শাখায় যায়, সব ঠিক থাকলে বাকিগুলোয়। গোলমাল? আগের বাক্সটি ফেরত। মানুষ ভোলে, বেল্ট ভোলে না।

## সহজ করে ভাবুন: বেল্টের ধাপ

```mermaid
flowchart LR
  P[PR] --> C[CI: type, lint, test] --> M[main-এ merge] --> B[Image বানানো] --> S[Staging] --> D[Production] -.->|গোলমাল| R[আগের image]
```

**CI**: প্রতি বদল নিজে থেকে পরীক্ষা। **CD**: পরীক্ষায় পাস হলে নিজে থেকে (বা এক click-এ) ছাড়া।

## কোডে দেখি

### ১. একই কমান্ড, নিজের computer-এও

```bash
npm pkg set scripts.check="node --check app.js"
npm pkg set scripts.test="node --test"
npm pkg set scripts.ci="npm run check && npm test"
```

```js [app.js]
export const price = (cups) => cups * 15;
```

```js [app.test.js]
import assert from "node:assert/strict";
import { test } from "node:test";
import { price } from "./app.js";
test("two cups", () => assert.equal(price(2), 30));
```

```bash
npm run ci 2>&1 | grep -E 'pass|fail'
```

```text [আউটপুট]
ℹ pass 1
ℹ fail 0
```

CI-র ফাইলে লম্বা script লিখবেন না; `npm run ci`-ই চালান। তাহলে CI ভাঙলে নিজের computer-এও একইভাবে ভাঙবে, খোঁজা সহজ।

### ২. প্রতি PR-এ

```yaml [ci.yml]
name: ci
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    services:
      postgres:
        image: postgres:18-alpine
        env:
          POSTGRES_PASSWORD: secret
        ports: ["5432:5432"]
        options: --health-cmd pg_isready --health-interval 2s --health-retries 20
    env:
      DATABASE_URL: postgres://postgres:secret@localhost:5432/postgres
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version-file: package.json
          cache: npm
      - run: npm ci
      - run: npm run ci
      - run: npm audit --omit=dev --audit-level=high
```

জায়গা: `.github/workflows/ci.yml`। `node-version-file: package.json` মানে `"engines": { "node": "26" }` থেকে version নেয়, এক জায়গায় লেখা।

তারপর GitHub-এর **Ruleset**-এ `main`-এ সোজা push বন্ধ করে `test` পাস বাধ্যতামূলক করুন। নইলে লাল CI শুধু সাজসজ্জা।

### ৩. ছাড়া

```yaml [release.yml]
name: release
on:
  push:
    branches: [main]
permissions:
  contents: read
  packages: write

jobs:
  image:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v7
        with:
          push: true
          tags: ghcr.io/${{ github.repository }}:${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

  deploy:
    needs: image
    runs-on: ubuntu-latest
    environment: production
    concurrency: production
    steps:
      - run: echo "tell the server to run ${{ github.sha }}"
```

- **Tag হলো commit-এর sha**, `latest` নয়: কোন code চলছে সবসময় জানা, আর rollback মানে আগের sha
- **একবার বানাও, সবখানে একই image**: staging-এ পরীক্ষা করা জিনিসটিই production-এ
- `environment: production`: কেউ অনুমোদন দিলে তবেই চলে, আর secret শুধু এখানেই খোলে
- Cloud-এ ঢুকতে লম্বা চাবি নয়, **OIDC**: GitHub প্রতিবার অল্প সময়ের token নেয়

## নিরাপদে ছাড়া

| উপায় | কীভাবে | কখন |
| --- | --- | --- |
| Rolling | এক এক copy বদলায় | Default, বেশির ভাগের জন্য |
| Blue-green | পাশে নতুনটি পুরো চালু, তারপর রাস্তা ঘোরানো | সাথে সাথে ফেরত চাই |
| Canary | ৫% মানুষ আগে | বড় site, ভালো [metrics](./logging-monitoring) থাকলে |
| Feature flag | Code গেছে, সুইচ বন্ধ | Deploy আর release আলাদা করতে |

Rolling-এর সময় **পুরোনো আর নতুন code একসাথে চলে**, একই database-এ। তাই migration সবসময় [পুরোনো code-এর সাথেও চলতে হবে](./transactions): আগে column যোগ, পরের release-এ পুরোনোটি মোছা।

ক্রম: migration → নতুন copy → `/ready` ঠিক? → রাস্তা → পাঁচ মিনিট error-এর হার দেখুন → নইলে আগের sha।

## বলুন তো, Rollback করলেন, তবু ভাঙা!

নতুন release-এর migration `phone` column মুছে দিয়েছে। Bug দেখে আগের image চালালেন।

::: details উত্তর দেখুন
আগের code এখনো `phone` পড়ে, কিন্তু column নেই। Image ফেরে, **ডেটা ফেরে না**। মোছার কাজ সবসময় এক release পরে, যখন নিশ্চিত কেউ আর পড়ে না।
:::

## সাধারণ ভুল

**১. CI ১৫ মিনিট লাগে।** কেউ অপেক্ষা করে না, পাশ কাটায়। Cache, আলাদা job একসাথে, ৫ মিনিটের নিচে।

**২. Third-party action `@main`।** কাল কেউ বদলে দিতে পারে। পুরো commit sha দিয়ে আটকান।

**৩. `pull_request_target`-এ PR-এর code চালানো।** অচেনা কেউ আপনার secret পেয়ে যায়।

**৪. শুক্রবার বিকেলে বড় deploy।** ছোট ছোট, ঘন ঘন, সকালে।

## পাঁচ লাইনে সারাংশ

1. CI আর নিজের computer-এ একই কমান্ড।
2. লাল হলে merge বন্ধ, নিয়ম দিয়ে।
3. Image একবার বানান, tag commit sha।
4. Migration পুরোনো code-এর সাথেও চলে।
5. Rollback মানে আগের sha, মহড়া দিয়ে রাখুন।

## নিজেকে যাচাই করুন

**১. ছোট project-এ কতটুকু?**

::: details উত্তর
`ci.yml` প্রথম দিনেই। Deploy Render বা Railway-এর মতো platform push দেখেই করে।
:::

**২. Secret কোথায়?**

::: details উত্তর
GitHub-এর environment secret, বা cloud-এর secret manager। YAML-এ কখনো নয়।
:::

**৩. npm-এ package ছাড়ব কীভাবে?**

::: details উত্তর
Trusted publishing (OIDC): token ছাড়াই `npm publish`, উৎসের প্রমাণসহ।
:::

## হাতে-কলমে

`ci.yml`-এ একটি matrix দিন, যাতে Node ২৪ আর ২৬ দুটিতেই test চলে। কখন এটি দরকার?

::: details সমাধান
```yaml [চালাবেন না]
    strategy:
      fail-fast: false
      matrix:
        node: [24, 26]
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: ${{ matrix.node }}
```

Package ছাড়লে দরকার, কারণ ব্যবহারকারী কোন version-এ আছেন জানেন না। নিজের server-এ চালান একটিই version, সেটিতেই test যথেষ্ট; বড় version বদলের আগে অল্প কিছুদিন দুটি।
:::

## রিভিশন

- CI আর CD, এক লাইনে করে
- Tag-এ sha কেন, `latest` কেন নয়?
- Rollback কখন কাজ করে না?
