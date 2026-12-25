# ১৫. Open Source-এ অবদান

> **এই অধ্যায় শেষে পারবেন:** অচেনা project-এ fork করে প্রথম PR পাঠাতে।
>
> **আগে জানা দরকার:** [Pull Request](./pull-request)

## গল্প দিয়ে শুরু

পাড়ার পাঠাগারে একটি বইয়ে বানান ভুল দেখলেন। বইটি আপনার নয়, কলম চালানো যাবে না। কিন্তু একটি **ফটোকপি** নিয়ে, ঠিক করে, পাঠাগারিককে দেখাতে পারেন: "এই পাতাটি বদলাবেন?" ফটোকপি হলো **fork**, আর দেখানো হলো PR।

## সহজ করে ভাবুন: তিন জায়গা

```mermaid
graph LR
    U["upstream<br/>আসল project"] -- "fork" --> O["origin<br/>আপনার কপি"]
    O -- "clone" --> L["আপনার computer"]
    L -- "push" --> O
    O -- "PR" --> U
    U -- "fetch" --> L
```

`upstream`-এ আপনার লেখার অধিকার নেই, `origin`-এ আছে।

## টার্মিনালে দেখি

### ১. ঘরে বসে মহড়া

GitHub-এর জায়গায় দুটি bare repository:

```bash
git init -q seed && cd seed
echo "Welcom to the project" > README.md && git add . && git commit -qm "Add README"
cd ~ && git clone -q --bare seed upstream.git
git clone -q --bare upstream.git fork.git

git clone -q fork.git project && cd project
git remote add upstream ../upstream.git
git remote -v
```

```text [আউটপুট]
origin	/home/rina/fork.git (fetch)
origin	/home/rina/fork.git (push)
upstream	../upstream.git (fetch)
upstream	../upstream.git (push)
```

GitHub-এ এই চার ধাপ এক কমান্ডে: `gh repo fork owner/project --clone`।

### ২. কাজ, নিজের branch-এ

```bash
git switch -qc fix/readme-typo
sed -i 's/Welcom /Welcome /' README.md
git commit -qam "Fix typo in README"
git push -q -u origin fix/readme-typo
git log --oneline
```

```text [আউটপুট]
ebfa6fc Fix typo in README
cb10812 Add README
```

এবার GitHub-এ গিয়ে PR: `gh pr create`।

### ৩. Fork-কে তাজা রাখা

এর মধ্যে আসল project এগিয়ে গেছে:

```bash
cd ~/seed && echo "MIT" > LICENSE && git add . && git commit -qm "Add license"
git push -q ../upstream.git main

cd ~/project && git switch -q main
git fetch -q upstream
git merge --ff-only upstream/main
git push -q origin main
git log --oneline
```

```text [আউটপুট]
Updating cb10812..7833b15
Fast-forward
 LICENSE | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 LICENSE
7833b15 Add license
cb10812 Add README
```

`--ff-only` নিরাপদ: নিজের `main`-এ ভুলে কিছু লিখে ফেললে থামিয়ে জানায়। তাই **fork-এর `main`-এ কখনো কাজ করবেন না**।

### ৪. ভালো অতিথি হওয়া

1. **`CONTRIBUTING.md` পড়ুন।** কীভাবে চালাতে হয়, কী নিয়ম।
2. আগে **issue** খুঁজুন: `good first issue`, `help wanted` label।
3. বড় বদল হলে আগে issue-তে জিজ্ঞেস করুন, তারপর লিখুন।
4. Project-এর style মানুন, নিজেরটি নয়।
5. উত্তর না এলে এক-দুই সপ্তাহ পরে একবার ভদ্রভাবে মনে করিয়ে দিন। রক্ষণাবেক্ষণকারীরা বেশিরভাগই স্বেচ্ছাসেবী।

প্রথম অবদান কোড হতে হবে না: বানান, উদাহরণ, অনুবাদ, bug-এর পরিষ্কার report, সবই অবদান।

### ৫. License: অনুমতিপত্র

::: warning License না থাকা মানে "যা খুশি করো" নয়
কোনো license না থাকলে সাধারণ নিয়মে সব অধিকার লেখকের। দেখা যায়, ব্যবহারের অনুমতি নেই।
:::

| License | এক কথায় |
| --- | --- |
| MIT | প্রায় সবই পারেন, লেখকের নাম ও license রাখুন |
| Apache-2.0 | MIT-র মতো, সাথে patent-এর কথা |
| GPL-3.0 | বদলে বিলি করলে আপনারটিও GPL হবে |

(এটি আইনি পরামর্শ নয়। ব্যবসার কাজে আইনজীবীকে জিজ্ঞেস করুন।)

## বলুন তো, কোন remote-এ push?

Fork clone করেছেন, `upstream`-ও যোগ করেছেন। `git push upstream fix/readme-typo` দিলে?

::: details উত্তর দেখুন
`Permission denied`-এর মতো error, সেখানে আপনার লেখার অধিকার নেই। Push যায় `origin`-এ (আপনার fork), আর আসল project-এ যায় **PR**।
:::

## সাধারণ ভুল

**১. Fork-এর `main` থেকেই PR।** পরের কাজও ওই PR-এ ঢুকে যায়। প্রতি কাজে আলাদা branch।

**২. না জানিয়ে ৫০ ফাইল নতুন করে সাজানো।** প্রায় নিশ্চিত বন্ধ হবে। ছোট শুরু, আগে আলাপ।

**৩. AI-এর লেখা না বুঝে পাঠানো।** Review-তে প্রশ্ন এলে উত্তর নেই। যা পাঠান, তা নিজে চালান ও বুঝুন।

## পাঁচ লাইনে সারাংশ

1. Fork মানে নিজের নামে কপি।
2. `origin` নিজের, `upstream` আসল।
3. প্রতি কাজে নতুন branch, `main` শুধু মেলানোর।
4. `CONTRIBUTING.md` আগে।
5. License ছাড়া কোড ব্যবহারের অনুমতি নেই।

## নিজেকে যাচাই করুন

**১. Clone আর fork-এর পার্থক্য?**

::: details উত্তর
Clone আপনার computer-এ কপি (Git-এর কাজ)। Fork server-এ আপনার account-এ কপি (GitHub-এর কাজ)।
:::

**২. PR-এ conflict দেখাচ্ছে, fork পুরোনো।**

::: details উত্তর
`git fetch upstream`, নিজের branch-এ `git rebase upstream/main`, তারপর `push --force-with-lease`।
:::

## হাতে-কলমে

উপরের মহড়ায় `fix/readme-typo`-কে নতুন `upstream/main`-এর উপর rebase করে আবার push করুন।

::: details সমাধান
```bash
git switch -q fix/readme-typo
git rebase -q upstream/main
git push -q --force-with-lease
git log --oneline
```

```text [আউটপুট]
0a60a4b Fix typo in README
7833b15 Add license
cb10812 Add README
```
:::

## রিভিশন

- পাঠাগার, ফটোকপি, পাঠাগারিক: কোনটি কী?
- Fork-এর `main`-এ কাজ করবেন না কেন?
- License না থাকলে কী ধরে নেবেন?
