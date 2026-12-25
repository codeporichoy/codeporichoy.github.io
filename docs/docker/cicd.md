# ২৯. CI/CD: Push দিলেই Image, তারপর Deploy

> **এই অধ্যায় শেষে পারবেন:** GitHub Actions দিয়ে test, build, scan, push আর server-এ deploy নিজে থেকে করাতে।
>
> **আগে জানা দরকার:** [Tag-এর কৌশল](./tagging-strategy), [GitHub Actions](/git/github-actions)

## গল্প দিয়ে শুরু

প্রতি শুক্রবার রিনা নিজের laptop থেকে build করে, push করে, server-এ ঢুকে পুরোনোটি থামায়, নতুনটি চালায়। এগারোটি কমান্ড। একদিন সাত নম্বরটি বাদ পড়ল। আরেকদিন laptop-এ commit না করা একটি ফাইল চলে গেল production-এ। কাজটি **যন্ত্রের**, মানুষের নয়।

## সহজ করে ভাবুন: কারখানার ফিতা

```mermaid
graph LR
    P["git push"] --> T["test"]
    T --> B["image build"]
    B --> S["scan"]
    S --> R["registry"]
    R --> D["server"]
```

প্রতিটি ধাপে আটকালে পরেরটি চলে না। আর সবসময় **একদম নতুন, পরিষ্কার computer** থেকে।

## টার্মিনালে দেখি

### ১. Build ও push

`.github/workflows/image.yml`:

```yaml
name: Image

on:
  push:
    branches: [main]
    tags: ["v*"]
  pull_request:

permissions:
  contents: read

jobs:
  image:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4

      - name: Test
        run: docker build --target test -t app:test . && docker run --rm app:test

      - uses: docker/login-action@v4
        if: github.event_name != 'pull_request'
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - uses: docker/metadata-action@v6
        id: meta
        with:
          images: ghcr.io/${{ github.repository }}
          tags: |
            type=sha
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}

      - uses: docker/build-push-action@v7
        with:
          context: .
          push: ${{ github.event_name != 'pull_request' }}
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
```

- `GITHUB_TOKEN` নিজে থেকেই আসে, আলাদা password লাগে না
- PR-এ শুধু build হয়, push নয়
- `metadata-action` [নাম আর label](./tagging-strategy) নিজে বানায়: `sha-3f9c2ab`, আর `v1.4.2` tag দিলে `1.4.2` ও `1.4`
- `type=gha`: [cache](./cache-optimization) GitHub-এ থাকে

### ২. একই ফিতা, নিজের computer-এ

CI যা করবে তার মূলটুকু আগে নিজে চালিয়ে দেখুন:

```bash
mkdir app && cd app
echo 'def add(a, b): return a + b' > calc.py
echo 'from calc import add; assert add(2, 3) == 5; print("1 test passed")' > test_calc.py
cat > Dockerfile <<'END'
FROM python:3.14-slim AS base
WORKDIR /app
COPY calc.py .
FROM base AS test
COPY test_calc.py .
CMD ["python", "test_calc.py"]
FROM base AS final
USER nobody
CMD ["python", "-c", "from calc import add; print(add(40, 2))"]
END
cat > ci.sh <<'END'
set -e
docker build -q --target test -t app:test . > /dev/null
docker run --rm app:test
docker build -q -t app:ok . > /dev/null
echo "image is ready"
END
sh ci.sh; echo "exit $?"
sed -i 's/a + b/a - b/' calc.py
sh ci.sh 2>&1 | tail -1
```

```text [আউটপুট]
1 test passed
image is ready
exit 0
AssertionError
```

Test ভাঙলে `image is ready` পর্যন্ত পৌঁছায়ই না।

### ৩. Database-সহ test

```yaml
      - name: Test with a real database
        run: |
          docker compose -f compose.yaml -f compose.test.yaml up -d --wait db
          docker compose -f compose.yaml -f compose.test.yaml run --rm tests
      - if: failure()
        run: docker compose logs
```

`--wait` [health check](./healthchecks) পাস করা পর্যন্ত থামে, `sleep 30` নয়।

### ৪. Server-এ পৌঁছানো

একটি server-এ সবচেয়ে সহজ পথ: SSH দিয়ে ঢুকে নতুন tag-টি চালানো।

```yaml
  deploy:
    needs: image
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production
    concurrency: production
    steps:
      - name: Deploy over SSH
        env:
          SSH_KEY: ${{ secrets.DEPLOY_SSH_KEY }}
          KNOWN_HOSTS: ${{ secrets.DEPLOY_KNOWN_HOSTS }}
          HOST: ${{ vars.DEPLOY_HOST }}
        run: |
          install -m 700 -d ~/.ssh
          echo "$KNOWN_HOSTS" > ~/.ssh/known_hosts
          install -m 600 /dev/null key && echo "$SSH_KEY" > key
          ssh -i key "deploy@$HOST" "cd /srv/shop && ./deploy.sh sha-${GITHUB_SHA::7}"
```

Server-এর `deploy.sh`:

```bash [চালাবেন না]
#!/bin/sh
set -e
old=$(grep '^TAG=' .env)
sed -i "s/^TAG=.*/TAG=$1/" .env
docker compose pull -q
if ! docker compose up -d --wait --wait-timeout 60; then
  echo "new version is not healthy, going back"
  sed -i "s/^TAG=.*/$old/" .env
  docker compose up -d --wait
  exit 1
fi
```

`compose.yaml`-এ `image: ghcr.io/nam/shop:${TAG}`। সুস্থ না হলে নিজেই আগেরটিতে ফেরে।

### ৫. সেই `deploy.sh`, সত্যিই ফেরে?

```bash
cd ~ && mkdir server && cd server
docker run -d --name hub -p 5000:5000 registry:3 > /dev/null; sleep 2
for v in good bad; do
  [ $v = good ] && page=index.html || page=missing.html
  printf "FROM nginx:1.30-alpine\nHEALTHCHECK --interval=1s --retries=3 CMD wget -q --spider http://127.0.0.1/$page\n" | docker build -q -t localhost:5000/shop:$v - > /dev/null
  docker push -q localhost:5000/shop:$v > /dev/null
done
echo "TAG=good" > .env
printf 'services:\n  web:\n    image: localhost:5000/shop:${TAG}\n' > compose.yaml
docker compose up -d --wait
cat > deploy.sh <<'END'
old=$(grep '^TAG=' .env)
sed -i "s/^TAG=.*/TAG=$1/" .env
docker compose pull -q
if ! docker compose up -d --wait --wait-timeout 60 2> /dev/null; then
  echo "new version is not healthy, going back"
  sed -i "s/^TAG=.*/$old/" .env
  docker compose up -d --wait
fi
END
sh deploy.sh bad
docker compose ps --format '{{.Image}} {{.Health}}'
```

```text [আউটপুট]
new version is not healthy, going back
localhost:5000/shop:good healthy
```

### ৬. GitLab ও Jenkins

ধারণা একই, লেখার ধরন আলাদা। GitLab-এ `.gitlab-ci.yml`-এ `docker:29` image ও `docker:29-dind` service, আর registry-র তথ্য `$CI_REGISTRY_IMAGE`-এ তৈরি থাকে। Jenkins-এ `Jenkinsfile`-এর `docker.build(...)`। যেটিই হোক, মূল কাজ `ci.sh`-এর মতো script-এ রাখলে হাতিয়ার বদলানো সহজ।

## বলুন তো, Deploy হবে?

`image` job-এ scan ধাপ ব্যর্থ হলো। `deploy`-এ আছে `needs: image`।

::: details উত্তর দেখুন
না। `needs`-এর job সফল না হলে `deploy` বাদ পড়ে। ফিতার প্রতিটি ধাপ পরেরটির পাহারাদার।
:::

## সাধারণ ভুল

**১. PR থেকে push বা deploy।** অচেনা কারও PR-ও আপনার registry-তে লিখবে। `if:` দিয়ে আটকান।

**২. SSH key-তে root।** আলাদা `deploy` user। মনে রাখুন, `docker` group মানে [প্রায় root](./security-basics)।

**৩. `ssh -o StrictHostKeyChecking=no`।** মাঝপথে কেউ server সেজে বসলে ধরা যায় না। `known_hosts` secret-এ রাখুন।

**৪. Third-party action শুধু tag দিয়ে।** Tag সরানো যায়, এমন আক্রমণ [২০২৬-এ সত্যিই হয়েছে](./security-scanning)। পুরো commit hash দিন।

## পাঁচ লাইনে সারাংশ

1. Test, build, scan, push, deploy: এই ক্রমে।
2. PR-এ build, `main`-এ push।
3. Tag হবে commit-এর hash।
4. Deploy-এ `--wait`, ব্যর্থ হলে আগেরটি।
5. মূল কাজ script-এ, হাতেও চলে।

## নিজেকে যাচাই করুন

**১. CI-তে `docker build` ধীর, কী দেখব?**

::: details উত্তর
Cache বসেছে কি না (`cache-from`), Dockerfile-এর ক্রম, আর `.dockerignore`।
:::

**২. Deploy-এর সময় site কি কিছুক্ষণ বন্ধ থাকে?**

::: details উত্তর
`docker compose up` পুরোনোটি থামিয়ে নতুনটি চালায়, তাই কয়েক সেকেন্ড। শূন্য-বিরতি চাইলে [Swarm](./swarm-stack) বা Kubernetes।
:::

## হাতে-কলমে

`deploy.sh good` চালিয়ে দেখান ভালো version-এ কোনো সমস্যা হয় না, আর `.env`-এ কী আছে।

::: details সমাধান
```bash
sh deploy.sh good && cat .env
docker compose ps --format '{{.Health}}'
docker compose down
```

```text [আউটপুট]
TAG=good
healthy
```
:::

## রিভিশন

- ফিতার পাঁচ ধাপ কী কী?
- PR-এ কী হয়, কী হয় না?
- `deploy.sh` কখন ফেরে?
