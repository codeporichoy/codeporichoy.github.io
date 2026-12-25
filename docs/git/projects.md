# ২৫. পাঁচটি প্রজেক্ট: হাতে-কলমে

> **এই অধ্যায় শেষে পারবেন:** পুরো বইয়ের জ্ঞান দিয়ে পাঁচটি সত্যিকারের কাজ শেষ করতে, যেগুলো CV-তে দেখানো যায়।
>
> **আগে জানা দরকার:** [Part 1](./part-1-review) থেকে [Part 4](./part-4-review)

## গল্প দিয়ে শুরু

সাঁতারের বই পড়ে কেউ সাঁতার শেখে না। পানিতে নামতেই হয়। এই অধ্যায়টি পুকুর: পাঁচটি ঘাট, প্রথমটি অগভীর, শেষটি গভীর। একটি করে শেষ করুন, আর প্রতিটির link রেখে দিন।

## সহজ করে ভাবুন: কোনটির পরে কোনটি

| # | প্রজেক্ট | লাগবে | সময় |
| --- | --- | --- | --- |
| ১ | Portfolio, GitHub Pages-এ | Part 1, [GitHub](./github-ssh) | এক সন্ধ্যা |
| ২ | Gitflow-এ একটি app | [Workflow](./collaboration-workflows), [Tag](./tags-releases) | দুই দিন |
| ৩ | পাহারাদার repository | [Hooks](./hooks) | এক দিন |
| ৪ | প্রথম open source PR | [Open Source](./open-source) | এক সপ্তাহ, ধীরেসুস্থে |
| ৫ | পুরো CI/CD | [Actions](./github-actions), [নিরাপত্তা](./security) | দুই দিন |

## টার্মিনালে দেখি

### প্রজেক্ট ১: Portfolio, সারা পৃথিবী দেখবে

**লক্ষ্য:** `https://apnar-nam.github.io`-তে নিজের পাতা, পরিষ্কার ইতিহাসসহ।

- [ ] `apnar-nam.github.io` নামে public repository
- [ ] প্রতিটি অংশ আলাদা, ছোট commit
- [ ] `.gitignore` ও `README.md`
- [ ] নতুন অংশ সবসময় branch আর PR দিয়ে

```bash
git init -q portfolio && cd portfolio
cat > index.html <<'END'
<!doctype html>
<html lang="bn">
  <head><meta charset="utf-8"><title>Rina</title></head>
  <body><h1>Rina</h1><p>Web developer, Dhaka</p></body>
</html>
END
printf '.DS_Store\nnode_modules/\n' > .gitignore
echo "# Portfolio" > README.md
git add .gitignore README.md && git commit -qm "chore: add readme and gitignore"
git add index.html && git commit -qm "feat: add home page"

git switch -qc feature/projects
sed -i 's|</body>|<h2>Projects</h2></body>|' index.html
git commit -qam "feat: add projects section"
git switch -q main && git merge -q --no-ff --no-edit feature/projects
git log --oneline --graph
```

```text [আউটপুট]
*   e133401 Merge branch 'feature/projects'
|\
| * 6a6d87b feat: add projects section
|/
* b4add58 feat: add home page
* 8b92717 chore: add readme and gitignore
```

তারপর push, **Settings → Pages → Deploy from a branch → `main`**। কয়েক মিনিটে পাতা চালু।

### প্রজেক্ট ২: Gitflow-এ To-Do app

**লক্ষ্য:** দুটি release, একটি hotfix, পরিষ্কার tag।

- [ ] `main` ও `develop`
- [ ] `feature/add`, `feature/list` → `develop`
- [ ] `release/1.0` → `main` (`v1.0.0`) ও `develop`
- [ ] `hotfix/1.0.1` → **দুই জায়গায়**
- [ ] `CHANGELOG.md` ও GitHub Release

শেষে নিজেকে পরীক্ষা করুন, দুটিই খালি আসা উচিত:

```bash [চালাবেন না]
git log --oneline develop..main --no-merges   # main-এর কোনো কাজ develop-এ বাদ পড়েছে?
git tag --no-merged main                       # কোনো tag main-এর বাইরে?
```

### প্রজেক্ট ৩: পাহারাদার repository

**লক্ষ্য:** খারাপ commit ঢুকতেই পারে না।

- [ ] JavaScript হলে Husky + lint-staged + commitlint, Python হলে `pre-commit`
- [ ] `pre-push`-এ test
- [ ] গোপন তথ্য খোঁজার hook
- [ ] একজন বন্ধু clone করে **কিছু না জেনেই** hook পেয়ে যাক

প্রমাণ রাখুন: README-তে তিনটি আটকানো commit-এর terminal-এর ছবি।

### প্রজেক্ট ৪: সত্যিকারের open source PR

**লক্ষ্য:** অন্যের project-এ একটি merge হওয়া PR।

1. আপনি **যা রোজ ব্যবহার করেন** এমন project বাছুন
2. `good first issue` label দেখুন, বা docs-এ ভুল খুঁজুন
3. `CONTRIBUTING.md` পড়ুন, project চালিয়ে দেখুন
4. Issue-তে লিখুন "আমি এটি করতে চাই"
5. Fork → branch → ছোট PR → review-র উত্তর

Merge না হলেও ব্যর্থ নয়, review-র মন্তব্যগুলোই শিক্ষা। এই বইয়ের [repository](https://github.com/codeporichoy/codeporichoy.github.io)-তেও বানান ঠিক করা বা উদাহরণ যোগ করে শুরু করতে পারেন।

### প্রজেক্ট ৫: Push দিলেই live

**লক্ষ্য:** PR-এ test, `main`-এ merge হলে নিজে deploy।

- [ ] প্রজেক্ট ১-এর site-এ একটি test (যেমন HTML-এ `<title>` আছে কি না)
- [ ] `main`-এ ruleset: PR ও সবুজ test বাধ্যতামূলক
- [ ] নিচের workflow দিয়ে GitHub Pages-এ deploy (**Settings → Pages → Source: GitHub Actions**)

```yaml
name: Site

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: pages-${{ github.ref }}
  cancel-in-progress: false

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: sh test.sh

  deploy:
    if: github.event_name == 'push'
    needs: test
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
      contents: read
    environment:
      name: github-pages
      url: ${{ steps.pages.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
      - run: mkdir site && cp index.html site/
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with:
          path: site
      - id: pages
        uses: actions/deploy-pages@v5
```

`test.sh` আগে নিজের computer-এ:

```bash
cat > test.sh <<'END'
#!/bin/sh
grep -q "<title>..*</title>" index.html || { echo "index.html has no title"; exit 1; }
echo "ok"
END
sh test.sh
sed 's|<title>.*</title>||' index.html > broken.html
sed 's/index.html/broken.html/g' test.sh | sh || echo "caught it"
```

```text [আউটপুট]
ok
broken.html has no title
caught it
```

শেষ পরীক্ষা: ইচ্ছা করে `<title>` মুছে PR খুলুন। **Merge বোতাম বন্ধ থাকলে আপনি সফল।**

## বলুন তো, প্রজেক্ট ৫-এ PR খুললে কি site বদলায়?



::: details উত্তর দেখুন
না। `deploy` job-এ `if: github.event_name == 'push'` আছে, তাই PR-এ শুধু `test` চলে। Merge হলে `main`-এ push হয়, তখন দুটিই।
:::

## সাধারণ ভুল

**১. পাঁচটি একসাথে শুরু।** একটিও শেষ হয় না। ১ শেষ করে ২।

**২. Tutorial-এর repository হুবহু নিজের নামে।** Interview-তে প্রথম "কেন?" প্রশ্নেই ধরা পড়ে।

**৩. একটিই commit: "final project"।** ইতিহাসই দেখায় আপনি কীভাবে কাজ করেন।

## পাঁচ লাইনে সারাংশ

1. আগে portfolio, তার উপরেই CI/CD।
2. প্রতিটি প্রজেক্টে README ও পরিষ্কার ইতিহাস।
3. Hotfix দুই জায়গায়।
4. Open source-এ ছোট দিয়ে শুরু।
5. শেষ করা একটি, আধা করা পাঁচটির চেয়ে ভালো।

## নিজেকে যাচাই করুন

**১. CV-তে Git কীভাবে লিখব?**

::: details উত্তর
"Git জানি" নয়, প্রমাণ: "GitHub Actions দিয়ে test ও deploy স্বয়ংক্রিয় করেছি (link)"।
:::

**২. ভালো README-তে কী থাকে?**

::: details উত্তর
কী, কেন, একটি ছবি, কীভাবে চালাব, কী শিখেছি।
:::

## হাতে-কলমে

আপনার portfolio-তে "Contact" অংশ যোগ করুন: branch, দুটি ছোট commit, squash merge, tag।

::: details সমাধান
```bash
rm broken.html && git add test.sh && git commit -qm "test: check the title"
git switch -qc feature/contact
sed -i 's|</body>|<h2>Contact</h2></body>|' index.html && git commit -qam "wip: contact"
sed -i 's|<h2>Contact</h2>|<h2>Contact</h2><p>rina@example.com</p>|' index.html && git commit -qam "wip: email"
sh test.sh
git switch -q main && git merge -q --squash feature/contact
git commit -qm "feat: add contact section"
git tag -a v1.0.0 -m "First complete portfolio"
git log --oneline -3
git describe
```

```text [আউটপুট]
ok
Squash commit -- not updating HEAD
ba0d229 feat: add contact section
d4722a4 test: check the title
e133401 Merge branch 'feature/projects'
v1.0.0
```
:::

## রিভিশন

- কোন প্রজেক্টটি আগে, কেন?
- Gitflow ঠিকঠাক হলো কি না কোন কমান্ডে দেখবেন?
- PR-এ deploy হয় না কেন?
