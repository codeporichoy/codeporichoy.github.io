# ৯. Stash ও Worktree: মাঝপথে অন্য কাজ

> **এই অধ্যায় শেষে পারবেন:** অর্ধেক কাজ সরিয়ে রেখে জরুরি কাজ সেরে ফিরতে, আর একসাথে দুই branch খুলে রাখতে।
>
> **আগে জানা দরকার:** [Branch](./branching-merging), [ভুল ফেরানো](./undoing-cleaning)

## গল্প দিয়ে শুরু

টেবিলে মেলে রাখা অর্ধেক করা কাজ। ফোন এলো: "production বন্ধ, এক্ষুনি দেখো!" সব গুছিয়ে commit দেওয়ার সময় নেই, আর অর্ধেক কাজ commit করতেও মন চায় না। টেবিলের সব একটি **ড্রয়ারে** ঢুকিয়ে টেবিল খালি করলেন। জরুরি কাজ শেষে ড্রয়ার খুলে আবার ঠিক সেখান থেকে।

## সহজ করে ভাবুন: ড্রয়ার, না দ্বিতীয় টেবিল?

- **Stash:** ড্রয়ার। কয়েক মিনিটের কাজে।
- **Worktree:** পাশে **আরেকটি টেবিল**। প্রথমটি যেমন ছিল তেমনই, দুটোতেই কাজ চলে।

## টার্মিনালে দেখি

### ১. ড্রয়ারে রাখা ও তোলা

```bash
git init -q shop && cd shop
echo "total" > cart.py && git add . && git commit -qm "Add cart"

echo "coupon (half done)" >> cart.py
echo "idea" > notes.txt
git stash push -u -m "coupon field"
git status --short
git stash list
```

```text [আউটপুট]
Saved working directory and index state On main: coupon field
stash@{0}: On main: coupon field
```

`-u` মানে untracked ফাইলও (`notes.txt`)। **না দিলে নতুন ফাইল টেবিলেই পড়ে থাকে**।

```bash
git switch -qc hotfix
echo "fix" >> cart.py && git commit -qam "Fix crash on empty cart"
git switch -q main

git stash show --stat -u
git stash pop
cat cart.py
```

```text [আউটপুট]
 cart.py   | 1 +
 notes.txt | 1 +
 2 files changed, 2 insertions(+)
On branch main
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   cart.py

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	notes.txt

no changes added to commit (use "git add" and/or "git commit -a")
Dropped refs/stash@{0} (5d39616a51e0f063738dcad502bd08582893efbb)
total
coupon (half done)
```

| কমান্ড | কাজ |
| --- | --- |
| `git stash pop` | তুলে আনো, ড্রয়ার খালি |
| `git stash apply` | তুলে আনো, ড্রয়ারে কপি থাকুক |
| `git stash show -p` | না খুলে ভেতরে দেখো |
| `git stash drop stash@{1}` | একটি ফেলে দাও |
| `git stash branch নাম` | ড্রয়ারের জিনিস দিয়ে নতুন branch |

`pop`-এ conflict হলে ড্রয়ার **খালি হয় না**, কাজ হারানোর ভয় নেই। মিটিয়ে নিজে `git stash drop` দিন।

### ২. শুধু কিছু ফাইল

```bash
git stash push -q -m "only notes" -u -- notes.txt
git status --short
git stash list
git stash pop -q
```

```text [আউটপুট]
 M cart.py
stash@{0}: On main: only notes
Already up to date.
```

### ৩. দ্বিতীয় টেবিল: worktree

একটাই repository, দুটি folder, দুটিতে দুই branch:

```bash
git worktree add ../shop-hotfix hotfix
ls ..
git worktree list
cat ../shop-hotfix/cart.py
```

```text [আউটপুট]
Preparing worktree (checking out 'hotfix')
HEAD is now at 28742a8 Fix crash on empty cart
shop
shop-hotfix
/home/rina/shop        dbfbe2f [main]
/home/rina/shop-hotfix 28742a8 [hotfix]
total
fix
```

`shop`-এ আপনার আধা-করা কাজ যেমন ছিল তেমনই। বড় project-এ branch বদলালে যেখানে সব আবার build করতে হয়, সেখানে এটি বিশাল সুবিধা। ইতিহাস একটাই, তাই আলাদা clone-এর চেয়ে কম জায়গা।

```bash
git worktree remove ../shop-hotfix
git worktree list
```

```text [আউটপুট]
/home/rina/shop dbfbe2f [main]
```

একই branch দুই টেবিলে একসাথে খোলা যায় না, Git আটকায়।

### ৪. কোনটি কখন

| অবস্থা | নিন |
| --- | --- |
| ৫ মিনিটের কাজ | stash |
| অনেক দিনের আধা কাজ | নিজের branch-এ `WIP` commit |
| সহকর্মীর PR চালিয়ে দেখা, নিজের কাজ না ছুঁয়ে | worktree |

## বলুন তো, এখন `git stash list`-এ কয়টি?

```bash
git stash push -q -u -m "first"
echo "x" > x.txt
git stash push -q -m "second"
git stash list
git status --short
```

::: details উত্তর দেখুন
```text [আউটপুট]
stash@{0}: On main: first
?? x.txt
```

একটিই। `x.txt` নতুন, আর দ্বিতীয়বার `-u` দেওয়া হয়নি। রাখার মতো কিছু না পেয়ে Git কিছুই রাখেনি, ফাইলটি টেবিলেই।
:::

## সাধারণ ভুল

**১. ড্রয়ারকে গুদাম বানানো।** এক মাস পর `stash@{7}` কী, কেউ জানে না। সবসময় `-m`, আর দু-দিনের বেশি হলে branch।

**২. `-u` ভুলে যাওয়া।** নতুন ফাইল পরের branch-এ ঢুকে পড়ে।

**৩. `git stash clear` দেওয়া।** সব যায়। একটি একটি করে `drop`।

## পাঁচ লাইনে সারাংশ

1. Stash মানে অসমাপ্ত কাজের ড্রয়ার।
2. `push -u -m "নাম"`, তারপর `pop`।
3. `apply` কপি রাখে, `pop` রাখে না।
4. Worktree মানে একই repository-র দ্বিতীয় folder।
5. বেশি দিনের কাজে WIP commit।

## নিজেকে যাচাই করুন

**১. Stash কি push হয়?**

::: details উত্তর
না, শুধু আপনার computer-এ। অন্য computer-এ নিতে হলে branch-এ commit করে push।
:::

**২. ভুলে `drop` করা stash ফেরে?**

::: details উত্তর
`drop` শেষে একটি hash দেখায়, সেটি দিয়ে `git stash apply <hash>`। হারিয়ে গেলে [reflog](./reflog) অধ্যায় দেখুন।
:::

## হাতে-কলমে

ভুলে `main`-এ কাজ শুরু করেছেন, commit হয়নি। Stash দিয়ে `feature/x`-এ নিন।

::: details সমাধান
```bash
cd ~ && git init -q work && cd work
echo "a" > a.txt && git add . && git commit -qm "Start"
echo "new feature" >> a.txt
git stash push -q -m "feature x"
git switch -qc feature/x
git stash pop -q
git status --short --branch
```

```text [আউটপুট]
## feature/x
 M a.txt
```
এখানে আসলে সোজা `git switch -c feature/x`-ও চলত, commit না করা বদল সাথে যায়।
:::

## রিভিশন

- ড্রয়ার আর দ্বিতীয় টেবিল কোনটি কী?
- `-u` কী ধরে?
- `pop`-এ conflict হলে stash-এর কী হয়?
