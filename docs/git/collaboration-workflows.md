# ১৬. Team Workflow: Gitflow, Trunk, Monorepo

> **এই অধ্যায় শেষে পারবেন:** নিজের team-এর আকার ও release-এর ধরন দেখে সঠিক branch-নিয়ম বাছতে।
>
> **আগে জানা দরকার:** [Pull Request](./pull-request), [Rebase](./rebase)

## গল্প দিয়ে শুরু

রাস্তায় গাড়ি অল্প হলে ট্রাফিক বাতি লাগে না। শহর বড় হলে বাতি, লেন, উড়ালসড়ক। কিন্তু গ্রামের রাস্তায় উড়ালসড়ক বসালে? খরচ আছে, লাভ নেই। Workflow-ও তাই: **যত নিয়ম দরকার, ঠিক ততটুকু**।

## সহজ করে ভাবুন: এক নজরে তিনটি

| | GitHub Flow | Gitflow | Trunk-based |
| --- | --- | --- | --- |
| স্থায়ী branch | `main` | `main`, `develop` | `main` |
| Branch-এর আয়ু | কয়েক দিন | সপ্তাহ | **কয়েক ঘণ্টা থেকে এক দিন** |
| Release | প্রতি merge-এ | তারিখ ধরে | দিনে বহুবার |
| কার জন্য | বেশিরভাগ web app | app store, একাধিক version | শক্ত test আছে এমন team |

## টার্মিনালে দেখি

### ১. GitHub Flow (feature branch): এখান থেকে শুরু করুন

`main` সবসময় চালানোর যোগ্য। Branch → PR → review → merge → deploy। একা থেকে ২০ জনের web team, এতেই চলে।

### ২. Gitflow

```mermaid
gitGraph
    commit id: "v1.0" tag: "v1.0"
    branch develop
    commit id: "work"
    branch feature
    commit id: "cart"
    checkout develop
    merge feature
    branch release
    commit id: "fix text"
    checkout main
    merge release tag: "v1.1"
    checkout develop
    merge release
```

| Branch | কোথা থেকে | কোথায় মেশে |
| --- | --- | --- |
| `feature/*` | `develop` | `develop` |
| `release/*` | `develop` | `main` **ও** `develop` |
| `hotfix/*` | `main` | `main` **ও** `develop` |

একটি hotfix পুরো চালিয়ে দেখি:

```bash
git init -q bank && cd bank
echo "v1" > app.txt && git add . && git commit -qm "Release 1.0" && git tag v1.0.0
git switch -qc develop
echo "new ui" > ui.txt && git add . && git commit -qm "Start new UI"

git switch -qc hotfix/1.0.1 main
echo "v1 fixed" > app.txt && git commit -qam "Fix balance rounding"
git switch -q main && git merge -q --no-ff --no-edit hotfix/1.0.1 && git tag v1.0.1
git switch -q develop && git merge -q --no-ff --no-edit hotfix/1.0.1
git branch -d hotfix/1.0.1

git log --oneline --graph --all
cat app.txt
```

```text [আউটপুট]
Deleted branch hotfix/1.0.1 (was 3f3aa05).
*   ebe5be2 Merge branch 'hotfix/1.0.1' into develop
|\
* | c3dbe93 Start new UI
| | * 9fab8b5 Merge branch 'hotfix/1.0.1'
| |/|
|/|/
| * 3f3aa05 Fix balance rounding
|/
* e51527a Release 1.0
v1 fixed
```

`develop`-এ ফেরত মেলাতে ভুললে **পরের release-এ একই bug ফিরে আসে**। এটিই Gitflow-এর সবচেয়ে চেনা দুর্ঘটনা।

Gitflow-এর লেখক নিজেই পরে লিখেছেন: বারবার deploy হয় এমন web app-এ সহজ workflow নিন।

### ৩. Trunk-based

সবাই দিনে অন্তত একবার `main`-এ মেশায়। অসমাপ্ত feature? **Feature flag**-এর পেছনে লুকানো থাকে:

```python
FLAGS = {"new_checkout": False}

def checkout():
    if FLAGS["new_checkout"]:
        return "new page"
    return "old page"

print(checkout())
```

```text [আউটপুট]
old page
```

কোড production-এ গেছে, কিন্তু কেউ দেখছে না। তৈরি হলে flag `True`, আর ঝামেলা হলে deploy ছাড়াই `False`। শর্ত: দ্রুত, ভরসাযোগ্য [CI](./github-actions), আর কাজ শেষে পুরোনো flag মুছে ফেলা।

### ৪. কোনটি নেবেন?

```mermaid
graph TD
    A{"একসাথে একাধিক version চালু রাখতে হয়?"} -- "হ্যাঁ" --> G["Gitflow"]
    A -- "না" --> B{"Test শক্ত, দিনে অনেক deploy?"}
    B -- "হ্যাঁ" --> T["Trunk-based"]
    B -- "না" --> H["GitHub Flow"]
```

### ৫. Monorepo, না polyrepo?

**Monorepo:** সব project এক repository-তে। **Polyrepo:** প্রতিটি আলাদা।

| | Monorepo | Polyrepo |
| --- | --- | --- |
| একসাথে frontend ও API বদলানো | এক PR | দুই PR, ক্রম মেলাতে হয় |
| CI | শুধু বদলানো অংশ চালানোর ব্যবস্থা লাগে | নিজে থেকেই ছোট |
| অনুমতি | এক জায়গায়, সূক্ষ্ম ভাগ কঠিন | repository ধরে আলাদা |
| হাতিয়ার | Nx, Turborepo, Bazel | সাধারণ |

বিশাল repository-র শুধু দরকারি অংশ আনা যায় (sparse checkout):

```bash
cd ~ && git init -q mono && cd mono
mkdir -p apps/web apps/api docs
echo w > apps/web/w.txt; echo a > apps/api/a.txt; echo d > docs/d.txt
git add . && git commit -qm "Add apps and docs"

cd ~ && git clone -q --sparse mono mono-web && cd mono-web
git sparse-checkout set apps/web
find . -name "*.txt"
```

```text [আউটপুট]
./apps/web/w.txt
```

## বলুন তো, কোন workflow?

তিনজনের দল, একটি web app, সপ্তাহে কয়েকবার deploy, test আছে কিছু।

::: details উত্তর দেখুন
GitHub Flow। `develop` branch বাড়তি বোঝা হতো, আর trunk-based-এর মতো শক্ত test এখনো নেই।
:::

## সাধারণ ভুল

**১. তিনজনের team-এ পুরো Gitflow।** পাঁচ রকম branch সামলাতেই সময় যায়।

**২. এক মাসের branch-কে "trunk-based" বলা।** আসল কথা ছোট ও ঘন merge, নাম নয়।

**৩. Flag না মোছা।** এক বছর পর ৮০টি `if`, কেউ জানে না কোনটি চালু।

## পাঁচ লাইনে সারাংশ

1. GitHub Flow: `main` + ছোট branch + PR।
2. Gitflow: `develop`, `release`, `hotfix`, তারিখ ধরা release।
3. Trunk-based: দিনে দিনে merge, flag-এ লুকানো।
4. Hotfix দুই জায়গায় মেলাতে হয়।
5. সবচেয়ে সহজ যেটিতে চলে, সেটিই নিন।

## নিজেকে যাচাই করুন

**১. Trunk-based-এ অসমাপ্ত কাজ production ভাঙে না কেন?**

::: details উত্তর
Feature flag বন্ধ থাকে, সেই পথে কেউ যায় না। আর CI প্রতি merge পরীক্ষা করে।
:::

**২. Release branch-এ নতুন feature যোগ করা যায়?**

::: details উত্তর
না। শুধু bug ঠিক, লেখা আর version নম্বর।
:::

## হাতে-কলমে

Gitflow-এর একটি release চালান: `develop` থেকে `release/1.1`, একটি ঠিক করা, `main`-এ merge ও tag, `develop`-এ ফেরত।

::: details সমাধান
```bash
cd ~/bank && git switch -qc release/1.1 develop
echo "new ui, polished" > ui.txt && git commit -qam "Polish UI text"
git switch -q main && git merge -q --no-ff --no-edit release/1.1 && git tag v1.1.0
git switch -q develop && git merge -q --no-ff --no-edit release/1.1
git branch -d release/1.1
git tag
git diff main develop --stat && echo "main and develop have the same files"
```

```text [আউটপুট]
Deleted branch release/1.1 (was 93b9ebb).
v1.0.0
v1.0.1
v1.1.0
main and develop have the same files
```
:::

## রিভিশন

- তিন workflow-র স্থায়ী branch কোনগুলো?
- Hotfix কেন দুই জায়গায় মেলে?
- Feature flag কোন সমস্যা মেটায়?
