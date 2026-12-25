# ৩২. Scan, SBOM ও সই: ভেতরে কী আছে জানা

> **এই অধ্যায় শেষে পারবেন:** Image-এর চেনা দুর্বলতা খুঁজতে, কোনটি আগে সারাবেন বাছতে, আর উৎস যাচাই করতে।
>
> **আগে জানা দরকার:** [Container Security](./security-basics), [CI/CD](./cicd)

## গল্প দিয়ে শুরু

প্যাকেট বিস্কুট কিনলে পেছনে উপাদানের তালিকা, মেয়াদ আর সিল দেখেন। আপনার image-এ ৮৭টি package আছে, কোনোটির মেয়াদ শেষ কি? কোনোটিতে বিষ? আর প্যাকেটটি কি সত্যিই ওই কারখানার? তিন প্রশ্ন, তিন হাতিয়ার: **scan, SBOM, সই**।

## সহজ করে ভাবুন: তিন প্রশ্ন

| প্রশ্ন | নাম | হাতিয়ার |
| --- | --- | --- |
| চেনা রোগ আছে? | vulnerability scan (CVE) | Trivy, Grype, Docker Scout |
| উপাদান কী কী? | SBOM | `docker buildx --sbom`, Syft |
| আসল কারখানার? | signature | cosign |

## টার্মিনালে দেখি

### ১. Scan

```bash [চালাবেন না]
docker run --rm -v trivy-cache:/root/.cache aquasec/trivy:0.77.0 image python:3.14-slim
docker scout quickview python:3.14-slim
```

Trivy টেবিল দেয়: package, CVE নম্বর, কতটা গুরুতর, কোন version-এ ঠিক হয়েছে। ফল রোজ বদলায়, কারণ নতুন দুর্বলতা রোজ ধরা পড়ে, **image না বদলালেও**। তাই build-এর সময় একবার নয়, সপ্তাহে একবার আবার।

### ২. ফল দেখে ভয় নয়, ক্রম

১৫০টি সমস্যা দেখে হাল ছাড়বেন না। এভাবে ছাঁকুন:

1. **ঠিক করা যায়** এমনগুলো: `--ignore-unfixed`
2. **Critical ও High:** `--severity CRITICAL,HIGH`
3. আসলেই কি আপনার app ওই অংশ ব্যবহার করে?

```bash [চালাবেন না]
trivy image --severity CRITICAL,HIGH --ignore-unfixed --exit-code 1 shop:1.0
```

`--exit-code 1` দিলে CI-তে থামে। সারানোর উপায় বেশিরভাগ সময় একটাই: **base image নতুন করে build** (`docker build --pull`)। আর package কম হলে রোগও কম: [ছোট image](./image-optimization)।

### ৩. Dockerfile ও config-এর ভুলও ধরে

Image না বানিয়েই, internet ছাড়াই অনেকটা:

```bash
mkdir check && cd check
printf 'FROM python:latest\nENV AWS_SECRET=x\nCMD ["python"]\n' > Dockerfile
docker run --rm -v "$PWD":/src aquasec/trivy:0.77.0 config -q --skip-check-update --format json /src 2> /dev/null \
  | jq -r '.Results[].Misconfigurations[] | "\(.Severity): \(.Title)"' | sort
```

```text [আউটপুট]
CRITICAL: Secrets passed via `build-args` or envs or copied secret files
HIGH: Image user should not be 'root'
LOW: No HEALTHCHECK defined
MEDIUM: ':latest' tag used
```

### ৪. Image-এ লুকানো secret

```bash
printf -- '-----BEGIN RSA PRIVATE KEY-----\n%s\n-----END RSA PRIVATE KEY-----\n' "$(head -c 600 /dev/urandom | base64 -w 64)" > id_rsa
printf 'FROM alpine:3.24\nCOPY id_rsa /root/.ssh/id_rsa\n' > Dockerfile
docker build -q -t oops . > /dev/null && docker save oops -o oops.tar
docker run --rm -v "$PWD":/src aquasec/trivy:0.77.0 image -q --scanners secret --format json --input /src/oops.tar 2> /dev/null \
  | jq -r '.Results[]? | select(.Secrets) | "\(.Target): \(.Secrets[0].Title)"'
```

```text [আউটপুট]
/root/.ssh/id_rsa: Asymmetric Private Key
```

### ৫. SBOM: উপাদানের তালিকা

নতুন একটি দুর্বলতার খবর এলো। "আমাদের কোন কোন image-এ `openssl` আছে?" SBOM থাকলে উত্তর এক মিনিটে:

```bash
docker run -d --name hub -p 5000:5000 registry:3 > /dev/null; sleep 2
printf 'FROM alpine:3.24\nRUN apk add -q --no-cache jq\n' > Dockerfile
docker buildx build -q --sbom=true --provenance=true -t localhost:5000/tool:1.0 --push . > /dev/null
docker buildx imagetools inspect localhost:5000/tool:1.0 --format '{{range .SBOM.SPDX.packages}}{{println .name}}{{end}}' | grep -xE "jq|musl|busybox" | sort
```

```text [আউটপুট]
busybox
jq
musl
```

`provenance` লেখে কোথায়, কীভাবে build হয়েছে।

### ৬. সই: কারখানার সিল

::: warning Docker Content Trust আর নয়
পুরোনো লেখায় `DOCKER_CONTENT_TRUST=1` ও Notary পাবেন। Docker এটি তুলে নিচ্ছে, আর Notary-র server ২০২৬-এর ৮ ডিসেম্বর বন্ধ হওয়ার কথা জানানো হয়েছিল। নতুন কাজে **cosign** নিন।
:::

GitHub Actions-এ চাবি ছাড়াই সই (keyless), কারখানার পরিচয় দিয়ে:

```yaml
permissions:
  packages: write
  id-token: write
steps:
  - uses: sigstore/cosign-installer@v4
  - run: cosign sign --yes ghcr.io/nam/shop@${{ steps.build.outputs.digest }}
```

যাচাই:

```bash [চালাবেন না]
cosign verify ghcr.io/nam/shop:1.0 \
  --certificate-identity-regexp '^https://github.com/nam/shop/' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

### ৭. পাহারাদারকেও পাহারা দিতে হয়

::: danger সত্যি ঘটনা: মার্চ ২০২৬
Scan করার হাতিয়ার **Trivy** নিজেই আক্রান্ত হয়েছিল (CVE-2026-33634)। আক্রমণকারীরা `trivy-action`-এর প্রায় সব পুরোনো tag সরিয়ে ক্ষতিকর কোডে বসায়, আর Docker Hub-এ বিষাক্ত image দেয়। যাদের CI-তে `@0.30.0`-এর মতো **tag** লেখা ছিল, তাদের secret চুরি হতে পারত। যারা পুরো commit hash দিয়েছিল, তারা বেঁচে গেছে।
:::

শিক্ষা: third-party action লিখুন পুরো hash দিয়ে, পাশে মন্তব্যে version। Dependabot দুটিই হালনাগাদ রাখে:

```yaml
- uses: aquasecurity/trivy-action@<পুরো ৪০ অক্ষরের commit hash> # v0.36.0
```

## বলুন তো, কোনটি আগে সারাবেন?

(ক) Critical, কিন্তু কোনো ঠিক করা version নেই। (খ) High, নতুন version আছে, আর সেই library আপনার login পাতায় ব্যবহার হয়।

::: details উত্তর দেখুন
(খ)। সারানো যায়, আর বাইরে থেকে পৌঁছানো যায়। (ক)-র জন্য নজর রাখুন, পারলে package-টি বাদ দিন বা সেই পথ বন্ধ রাখুন।
:::

## সাধারণ ভুল

**১. শূন্য CVE-র পেছনে ছোটা।** অনেকগুলোর সারাইও নেই। নিয়ম ঠিক করুন: সারানো যায় এমন Critical ৭ দিনে, High ৩০ দিনে।

**২. একবার scan করে নিশ্চিন্ত।** তালিকা রোজ বাড়ে। সপ্তাহে একবার (`schedule`)।

**৩. Scan ঠিক আছে মানে নিরাপদ।** Scan শুধু **চেনা** রোগ ধরে, আপনার নিজের কোডের ভুল নয়।

## পাঁচ লাইনে সারাংশ

1. Scan রোগ, SBOM উপাদান, সই উৎস।
2. ছাঁকনি: সারানো যায়, গুরুতর, ব্যবহার হয়।
3. সারাই মানে প্রায়ই `build --pull`।
4. Content Trust নয়, cosign।
5. Action লিখুন পুরো commit hash দিয়ে।

## নিজেকে যাচাই করুন

**১. CVE কী?**

::: details উত্তর
প্রকাশিত দুর্বলতার নম্বর, যেমন CVE-2026-33634, যাতে সবাই একই জিনিস নিয়ে কথা বলে।
:::

**২. `trivyignore` কী?**

::: details উত্তর
জেনেবুঝে বাদ দেওয়া CVE-র তালিকা। প্রতিটির পাশে কারণ ও তারিখ লিখুন।
:::

## হাতে-কলমে

`check` folder-এর প্রথম Dockerfile-টি ঠিক করুন, যাতে config scan-এ HIGH বা CRITICAL কিছু না থাকে।

::: details সমাধান
```bash
printf 'FROM python:3.14-slim\nRUN useradd --system app\nUSER app\nHEALTHCHECK CMD ["python", "-c", "print(1)"]\nCMD ["python"]\n' > Dockerfile
docker run --rm -v "$PWD":/src aquasec/trivy:0.77.0 config -q --skip-check-update --severity HIGH,CRITICAL --format json /src 2> /dev/null \
  | jq '[.Results[]?.Misconfigurations[]?] | length'
```

```text [আউটপুট]
0
```
:::

## রিভিশন

- তিন প্রশ্ন, তিন হাতিয়ার?
- ১৫০টি সমস্যা থেকে কোথায় শুরু?
- Trivy-র ঘটনা থেকে কী শিখলেন?
