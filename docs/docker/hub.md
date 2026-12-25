# ৯. Docker Hub: খোঁজা, বাছাই, পাঠানো

> **এই অধ্যায় শেষে পারবেন:** বিশ্বাসযোগ্য image বেছে নিতে, আর নিজের image Docker Hub-এ পাঠাতে।
>
> **আগে জানা দরকার:** [Image-এর ভেতরে](./images)

## গল্প দিয়ে শুরু

বাজারে শত শত দোকান, সবাই বলে "আমারটাই আসল মধু"। কারটা কিনবেন? সিল, দোকানের নাম, কত মানুষ কেনে, কবে বোতল ভরা: এসব দেখেন। Docker Hub-এও লক্ষ লক্ষ image, আর অচেনা image চালানো মানে **অচেনা কারও program নিজের computer-এ চালানো**।

## সহজ করে ভাবুন: Image-এর জন্য GitHub

GitHub-এ যেমন কোড, Docker Hub-এ তেমন image। `docker pull` আর `docker push`, নাম ধরে। Docker Hub হলো সবচেয়ে বড় registry, একমাত্র নয় ([আরও](./registry))।

## টার্মিনালে দেখি

### ১. কোনটি বিশ্বাস করবেন

| চিহ্ন | মানে |
| --- | --- |
| **Docker Official Image** | Docker নিজে দেখাশোনা করে, নামে `/` নেই: `nginx`, `python` |
| **Verified Publisher** | যাচাই করা কোম্পানি: `grafana/grafana` |
| **Sponsored OSS** | স্বীকৃত open source project |
| কিছুই নেই | যে কেউ, আগে Dockerfile পড়ুন |

সাথে দেখুন: শেষ update কবে, কোন কোন version, Dockerfile-এর link।

```bash [চালাবেন না]
docker search nginx --filter is-official=true
```

Website-এ [hub.docker.com](https://hub.docker.com)-এর **Tags** আর **Overview** পাতা দুটি অনেক বেশি কাজের: কোন environment variable, কোন folder-এ ডেটা, সব লেখা।

### ২. নামানোর সীমা

| আপনি | ৬ ঘণ্টায় |
| --- | --- |
| Login ছাড়া | ১০০ (প্রতি IP) |
| বিনামূল্যের account | ২০০ |
| টাকার account | সীমাহীন |

অফিসে বা CI-তে সবাই এক IP থেকে নামালে `toomanyrequests` আসে। তখন login করুন, বা [নিজের registry](./registry) বসান।

### ৩. নিজের image পাঠানো

১) [hub.docker.com](https://hub.docker.com)-এ account, ২) **Account settings → Personal access tokens** থেকে token, ৩) login:

```bash [চালাবেন না]
docker login -u apnar-nam          # password-এর জায়গায় token
docker build -t apnar-nam/hello:1.0 .
docker push apnar-nam/hello:1.0
```

নাম `account/নাম:tag` হতেই হবে, নইলে Docker জানে না কোথায় পাঠাবে।

### ৪. ঘরে বসে মহড়া

নিজের computer-এ একটি ছোট registry চালিয়ে পুরো চক্রটি দেখি:

```bash
docker run -d --name myhub -p 5000:5000 registry:3 > /dev/null
sleep 2
printf 'FROM alpine:3.24\nCMD ["echo", "hello from my own image"]\n' > Dockerfile
docker build -q -t localhost:5000/rina/hello:1.0 . > /dev/null
docker push -q localhost:5000/rina/hello:1.0
docker rmi localhost:5000/rina/hello:1.0 > /dev/null
docker run --rm localhost:5000/rina/hello:1.0 2> /dev/null
curl -s localhost:5000/v2/_catalog
```

```text [আউটপুট]
localhost:5000/rina/hello:1.0
hello from my own image
{"repositories":["rina/hello"]}
```

মুছে ফেলার পরেও `run` চলল, কারণ registry থেকে আবার নামল। Docker Hub-এ ঠিক এটাই হয়, শুধু ঠিকানা আলাদা।

### ৫. Account ছাড়া কাউকে দেওয়া

Internet নেই, বা registry চান না? ফাইলে ভরে pen drive-এ:

```bash
docker save localhost:5000/rina/hello:1.0 | gzip > hello.tar.gz
docker rmi localhost:5000/rina/hello:1.0 > /dev/null
docker load -i hello.tar.gz
```

```text [আউটপুট]
Loaded image: localhost:5000/rina/hello:1.0
```

## বলুন তো, কোথায় যাবে?

আপনি দিলেন `docker build -t hello .`, তারপর `docker push hello`। কী হবে?

::: details উত্তর দেখুন
`denied`-এর মতো error। `hello` মানে `docker.io/library/hello`, আর `library` Docker-এর নিজের জায়গা, আপনার লেখার অধিকার নেই। আগে নাম দিন: `docker tag hello apnar-nam/hello:1.0`।
:::

## সাধারণ ভুল

**১. অচেনা কারও image production-এ।** ভেতরে crypto miner থাকার ঘটনা আছে। Official বা verified নিন।

**২. Public repository-তে company-র image।** Docker Hub-এ নতুন repository সাধারণত public। পাঠানোর আগে দেখে নিন।

**৩. আসল password দিয়ে `docker login`।** Token নিন, আলাদা করে বাতিল করা যায়।

## পাঁচ লাইনে সারাংশ

1. Docker Hub মানে image-এর GitHub।
2. Official ও Verified চিহ্ন দেখুন।
3. Login ছাড়া ৬ ঘণ্টায় ১০০ pull।
4. পাঠাতে নাম হয় `account/নাম:tag`।
5. `save` ও `load` দিয়ে ফাইলেও নেওয়া যায়।

## নিজেকে যাচাই করুন

**১. `docker save` আর `docker export` কি এক?**

::: details উত্তর
না। `save` image-টি layer-সহ রাখে। `export` একটি **container**-এর ফাইলগুলো এক স্তরে দেয়, setting ছাড়া।
:::

**২. Push দ্বিতীয়বার এত দ্রুত কেন?**

::: details উত্তর
যে layer আগে থেকেই আছে তা আর যায় না, শুধু নতুনটুকু যায়।
:::

## হাতে-কলমে

আপনার `hello` image-এর `1.1` version বানিয়ে মহড়ার registry-তে পাঠান, আর সেখানে কোন কোন tag আছে দেখুন।

::: details সমাধান
```bash
sed -i 's/my own image/version 1.1/' Dockerfile
docker build -q -t localhost:5000/rina/hello:1.1 . > /dev/null
docker push -q localhost:5000/rina/hello:1.1
curl -s localhost:5000/v2/rina/hello/tags/list | jq -c '.tags | sort'
```

```text [আউটপুট]
localhost:5000/rina/hello:1.1
["1.0","1.1"]
```
:::

## রিভিশন

- তিনটি বিশ্বাসের চিহ্ন কী কী?
- `docker push hello` কেন চলে না?
- Internet ছাড়া image দেবেন কীভাবে?
