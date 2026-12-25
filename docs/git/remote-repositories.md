# ১২. Remote: clone, fetch, pull, push

> **এই অধ্যায় শেষে পারবেন:** নিজের computer আর server-এর মধ্যে commit আনা-নেওয়া করতে, আর `fetch` ও `pull`-এর তফাত বুঝতে।
>
> **আগে জানা দরকার:** [Branch ও Merge](./branching-merging), [Rebase](./rebase)

## গল্প দিয়ে শুরু

রিনা ঢাকায়, করিম খুলনায়, দুজনে একটি বই লিখছেন। দুজনের কাছেই পুরো পাণ্ডুলিপি আছে। মাঝে একটি **ডাকঘর**: রিনা লেখা পাঠান সেখানে, করিম সেখান থেকে আনেন। কেউ কারও ঘরে ঢোকেন না। সেই ডাকঘরই remote, আর GitHub হলো নামকরা একটি ডাকঘর।

## সহজ করে ভাবুন: তিন ধরনের branch

| নাম | কোথায় | মানে |
| --- | --- | --- |
| `main` | আপনার computer | আপনার কাজ |
| `origin/main` | আপনার computer | ডাকঘরে **শেষবার যা দেখেছিলেন** তার ছবি |
| `main` (server) | GitHub | এখন যা সত্যি আছে |

`origin/main` নিজে থেকে নতুন হয় না। `fetch` দিলে তবেই ছবিটি নতুন হয়। Remote-এর অর্ধেক বিভ্রান্তি এখানেই।

## টার্মিনালে দেখি

### ১. প্রথমবার পাঠানো

Internet ছাড়াই শিখব: `--bare` repository হলো কাজের ফাইল ছাড়া শুধু ইতিহাস, server-এ ঠিক এটিই থাকে।

```bash
git init -q --bare server.git
git init -q rina && cd rina
echo "Chapter 1" > book.txt && git add . && git commit -qm "Write chapter 1"

git remote add origin ../server.git
git push -u origin main
git remote -v
git branch -vv
```

```text [আউটপুট]
To ../server.git
 * [new branch]      main -> main
branch 'main' set up to track 'origin/main'.
origin	../server.git (fetch)
origin	../server.git (push)
* main 0b0857c [origin/main] Write chapter 1
```

GitHub-এ শুধু ঠিকানাটি আলাদা হবে: `git@github.com:apnar-nam/book.git`। `-u` বলে দেয় "এই branch-এর জুড়ি `origin/main`", পরে শুধু `git push` দিলেই হয়।

### ২. অন্যজন clone করল

```bash
cd ~ && git clone -q server.git karim && cd karim
git config user.name Karim && git config user.email karim@example.com
echo "Chapter 2" >> book.txt && git commit -qam "Write chapter 2"
git push -q
git log --oneline
```

```text [আউটপুট]
252114e Write chapter 2
0b0857c Write chapter 1
```

### ৩. `fetch`: শুধু খবর নেওয়া

```bash
cd ~/rina
git status -sb
git fetch -q
git status -sb
git log --oneline main..origin/main
cat book.txt
```

```text [আউটপুট]
## main...origin/main
## main...origin/main [behind 1]
252114e Write chapter 2
Chapter 1
```

Fetch-এর আগে Git কিছুই জানত না। পরে বলছে `behind 1`, কিন্তু আপনার ফাইল **একটুও বদলায়নি**। তাই `fetch` যখন খুশি দেওয়া যায়।

### ৪. `pull` = `fetch` + মেলানো

```bash
git pull -q
cat book.txt
```

```text [আউটপুট]
Chapter 1
Chapter 2
```

দুজনেই যদি কাজ করে থাকেন, পথ দুভাগ (diverged):

```bash
cd ~/karim && echo "Chapter 3" >> book.txt && git commit -qam "Write chapter 3" && git push -q
cd ~/rina && echo "Cover" > cover.txt && git add . && git commit -qm "Add cover"
git push 2>&1 | grep -v hint
```

```text [আউটপুট]
To ../server.git
 ! [rejected]        main -> main (fetch first)
error: failed to push some refs to '../server.git'
```

Rejected! ডাকঘরে এমন কিছু আছে যা আপনার কাছে নেই। আগে আনুন:

```bash
git pull 2>&1 | tail -1
git pull -q --rebase
git log --oneline --graph
git push -q && git status -sb
```

```text [আউটপুট]
fatal: Need to specify how to reconcile divergent branches.
* 81486b3 Add cover
* 99bbf9c Write chapter 3
* 252114e Write chapter 2
* 0b0857c Write chapter 1
## main...origin/main
```

প্রথম `pull` জানতে চাইল কীভাবে মেলাব: merge, না rebase? প্রতিবার না বলে একবারে ঠিক করে দিন:

```bash [চালাবেন না]
git config --global pull.rebase true
```

### ৫. Branch পাঠানো ও মোছা

```bash
git switch -qc feature/index
echo "Index" > index.txt && git add . && git commit -qm "Add index"
git push -q -u origin feature/index
git branch -r

git switch -q main
git push -q origin --delete feature/index
cd ~/karim && git fetch -q --prune && git branch -r
```

```text [আউটপুট]
  origin/HEAD -> origin/main
  origin/feature/index
  origin/main
  origin/HEAD -> origin/main
  origin/main
```

`--prune` মানে server-এ মোছা branch-এর ছবি এখান থেকেও মোছো। সবসময়ের জন্য: `git config --global fetch.prune true`।

### ৬. ঠিকানা বদল, দুটি remote

```bash
cd ~/rina
git remote set-url origin ../server.git
git remote add backup ../backup.git
git remote
git remote remove backup
```

```text [আউটপুট]
backup
origin
```

## বলুন তো, রিনা কী দেখবে?

করিম এইমাত্র নতুন commit push করেছে। রিনা `fetch` না দিয়ে চালাল `git status`, দেখাল "Your branch is up to date with 'origin/main'"। কথাটি কি সত্যি?

::: details উত্তর দেখুন
Git মিথ্যা বলেনি, তবে **পুরোনো ছবির** সাথে তুলনা করেছে। `status` internet-এ যায় না। সত্যি খবর চাইলে আগে `git fetch`।
:::

## সাধারণ ভুল

**১. Rejected দেখে `push --force`।** সহকর্মীর commit মুছে যায়! আগে `pull --rebase`, তারপর সাধারণ `push`।

**২. Commit না করে `pull`।** Git থামিয়ে দেয়। আগে commit বা stash।

**৩. `git pull origin feature` দিয়ে "branch-এ যাওয়া"।** এতে feature আপনার **এখনকার** branch-এ মিশে যায়। চাইলে `git switch feature`।

## পাঁচ লাইনে সারাংশ

1. Remote হলো মাঝের ডাকঘর, `origin` তার ডাকনাম।
2. `origin/main` শেষবার দেখার ছবি।
3. `fetch` খবর আনে, ফাইল ছোঁয় না।
4. `pull` = `fetch` + merge বা rebase।
5. Rejected হলে pull, কখনো force নয়।

## নিজেকে যাচাই করুন

**১. `git clone` ভেতরে কী কী করে?**

::: details উত্তর
Folder বানায়, `init`, `origin` যোগ, সব `fetch`, তারপর প্রধান branch-এ যায়।
:::

**২. `git fetch`-এর পর নতুন কী এলো দেখব কীভাবে?**

::: details উত্তর
`git log --oneline main..origin/main`, কোডের বদল `git diff main...origin/main`।
:::

## হাতে-কলমে

একটি bare server ও দুটি clone বানান। দুজনেই আলাদা ফাইল যোগ করুক। দ্বিতীয়জনের push আটকাবে, `--rebase` দিয়ে সারান।

::: details সমাধান
```bash
mkdir ~/lab && cd ~/lab && git init -q --bare s.git
git clone -q s.git one 2>/dev/null && git clone -q s.git two 2>/dev/null
cd one && echo 1 > one.txt && git add . && git commit -qm "Add one" && git push -q
cd ../two && echo 2 > two.txt && git add . && git commit -qm "Add two"
git push -q 2>/dev/null || echo "rejected"
git pull -q --rebase origin main && git push -q
git log --oneline
```

```text [আউটপুট]
rejected
103855d Add two
bfdec10 Add one
```
:::

## রিভিশন

- `main`, `origin/main`, server-এর `main`: তিনটি কী?
- `fetch` আর `pull`-এর পার্থক্য?
- Push rejected হলে কী করবেন, কী করবেন না?
