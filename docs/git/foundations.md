# ১. Git কী, আর প্রথম Commit

> **এই অধ্যায় শেষে পারবেন:** Git install করে নাম-পরিচয় বসাতে, আর একটি folder-কে repository বানিয়ে প্রথম commit দিতে।
>
> **আগে জানা দরকার:** Terminal-এ `cd`, `ls`, `mkdir` চালাতে পারা

## গল্প দিয়ে শুরু

`thesis_final.docx`, `thesis_final2.docx`, `thesis_final_FINAL.docx`, `thesis_final_sir_dekhechen.docx`। কোনটি আসল? গত মঙ্গলবারের যে প্যারাটি মুছে ফেলেছিলেন, সেটি কোনটিতে? আর বন্ধুও যদি একই ফাইলে লেখে? Git এই folder-ভর্তি "final"-এর হাত থেকে বাঁচায়: ফাইল থাকে একটিই, আর তার **পুরো ইতিহাস** থাকে পেছনে।

## সহজ করে ভাবুন: গেমের save point

গেমে কঠিন জায়গার আগে save করেন। হারলে সেখান থেকে আবার শুরু। Git-এ সেই save point-এর নাম **commit**। প্রতিটি commit বলে:

- সেই মুহূর্তে সব ফাইল কেমন ছিল
- কে, কখন করেছে
- কেন করেছে (message)
- তার আগের save point কোনটি

```mermaid
gitGraph
    commit id: "প্রথম পাতা"
    commit id: "দাম যোগ"
    commit id: "বানান ঠিক"
```

আর Git **distributed**: আপনার computer-এই পুরো ইতিহাসের কপি থাকে, internet ছাড়াই commit করা যায়। পুরোনো ব্যবস্থায় (যেমন SVN) ইতিহাস থাকত শুধু কেন্দ্রীয় server-এ, সেটি বন্ধ মানে কাজও বন্ধ।

::: tip Git আর GitHub এক নয়
**Git** আপনার computer-এ চলা program। **GitHub** একটি website, যেখানে Git repository রাখা ও ভাগ করা যায়। GitLab, Bitbucket একই কাজের অন্য জায়গা।
:::

## টার্মিনালে দেখি

### ১. Install

```bash [চালাবেন না]
# Windows: https://git-scm.com থেকে, তারপর "Git Bash" খুলুন
winget install --id Git.Git -e

# macOS
brew install git

# Ubuntu / Debian
sudo apt install git

git --version
```

Windows-এ এই বইয়ের সব কমান্ড **Git Bash**-এ চালান, তাহলে হুবহু মিলবে।

### ২. একবারের পরিচয়পত্র

প্রতিটি commit-এ আপনার নাম-ইমেইল লেখা থাকবে, তাই আগে জানিয়ে দিন:

```bash
git config --global user.name "Rina"
git config --global user.email "rina@example.com"
git config --global init.defaultBranch main
git config --global --list
```

```text [আউটপুট]
user.name=Rina
user.email=rina@example.com
init.defaultbranch=main
core.editor=true
```

(`core.editor` লাইনটি এই বইয়ের পরীক্ষার জন্য। আপনারটি আলাদা হতে পারে।) VS Code-এ message লিখতে চাইলে: `git config --global core.editor "code --wait"`।

### ৩. Repository বানানো

```bash
mkdir shop && cd shop
git init
ls -A
```

```text [আউটপুট]
Initialized empty Git repository in /home/rina/shop/.git/
.git
```

`.git` folder-টিই সব: ইতিহাস, settings, সবকিছু। এটি মুছলে ফাইল থাকবে, **ইতিহাস শেষ**।

### ৪. প্রথম commit

```bash
echo "Rice 60" > prices.txt
git status
```

```text [আউটপুট]
On branch main

No commits yet

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	prices.txt

nothing added to commit but untracked files present (use "git add" to track)
```

Git ফাইলটি দেখেছে, কিন্তু এখনো তার খেয়াল রাখছে না (**untracked**)। দুই ধাপে save:

```bash
git add prices.txt
git commit -m "Add price list"
```

```text [আউটপুট]
[main (root-commit) 71e0ead] Add price list
 1 file changed, 1 insertion(+)
 create mode 100644 prices.txt
```

`add` মানে "এটি পরের save-এ যাবে", `commit` মানে "এখন save করো"। কেন দুই ধাপ, তা [পরের অধ্যায়ে](./staging)।

### ৫. আরেকটি, তারপর ইতিহাস

```bash
echo "Dal 110" >> prices.txt
git commit -am "Add dal"
git log --oneline
```

```text [আউটপুট]
[main 7ee30a0] Add dal
 1 file changed, 1 insertion(+)
7ee30a0 Add dal
71e0ead Add price list
```

`-a` মানে আগে থেকে চেনা সব বদলানো ফাইল নিজে নিজে `add`। **নতুন** ফাইলে এটি কাজ করে না।

বাঁয়ের `a1b2c3d`-এর মতো লেখাটি commit-এর **hash**, তার জাতীয় পরিচয়পত্র নম্বর। আপনার computer-এ সংখ্যাগুলো **আলাদা হবে**, কারণ নাম, সময় সব মিলিয়ে এটি হিসাব হয়।

### ৬. কারও repository নামানো

```bash [চালাবেন না]
git clone https://github.com/codeporichoy/codeporichoy.github.io.git
```

`init` মানে শূন্য থেকে শুরু, `clone` মানে পুরো ইতিহাসসহ কপি।

## বলুন তো, কী হবে?

```bash
echo "Oil 180" > oil.txt
git commit -am "Add oil price"
```

::: details উত্তর দেখুন
```text [আউটপুট]
On branch main
Untracked files:
  (use "git add <file>..." to include in what will be committed)
	oil.txt

nothing added to commit but untracked files present (use "git add" to track)
```

`oil.txt` নতুন, তাই `-a` তাকে ধরেনি। Commit করার মতো কিছু পাওয়া যায়নি। আগে `git add oil.txt` লাগবে।
:::

## সাধারণ ভুল

**১. Home folder-এ `git init`।** পুরো computer-ই repository হয়ে যায়। আগে project folder-এ `cd` করুন। ভুল হলে সেখানকার `.git` মুছুন, তবে আগে `ls -A` দিয়ে নিশ্চিত হয়ে।

**২. নাম-ইমেইল না বসানো।** Git বলবে `Please tell me who you are`। ২ নম্বর ধাপ চালান।

**৩. দিনে একবার বিশাল commit।** Save point যত ঘন, ফেরা তত সহজ। একটি কাজ শেষ মানে একটি commit।

## পাঁচ লাইনে সারাংশ

1. Commit মানে পুরো project-এর একটি save point।
2. `git init` শুরু, `git clone` কপি।
3. `git add` বাছাই, `git commit` save।
4. ইতিহাস থাকে `.git` folder-এ, আপনার computer-এই।
5. Git program, GitHub website।

## নিজেকে যাচাই করুন

**১. Internet ছাড়া কি commit করা যায়?**

::: details উত্তর
হ্যাঁ। Internet লাগে শুধু `push`, `pull`, `fetch`, `clone`-এ।
:::

**২. দুই computer-এ একই কাজ করলে hash কি এক হবে?**

::: details উত্তর
না। নাম, ইমেইল, সময়, আগের commit, সব মিলিয়ে hash হয়।
:::

## হাতে-কলমে

`diary` নামে নতুন repository বানান। তিন দিনের তিনটি লাইন, তিনটি commit। শেষে `git log --oneline` দিয়ে দেখুন।

::: details সমাধান
```bash
cd ~
git init -q diary
cd diary
for day in 1 2 3; do
  echo "Day $day" >> notes.txt
  git add notes.txt
  git commit -qm "Write day $day"
done
git log --oneline
```

```text [আউটপুট]
3e76b4f Write day 3
262647f Write day 2
fd958d7 Write day 1
```
`-q` মানে চুপচাপ (quiet)।
:::

## রিভিশন

- Save point-এর তুলনায় commit কী কী মনে রাখে?
- `git init` আর `git clone`-এর পার্থক্য?
- `commit -a` কোন ফাইল ধরে না?
