# ১৮. Config ও Alias: নিজের মতো করে সাজানো

> **এই অধ্যায় শেষে পারবেন:** Git-কে নিজের অভ্যাসে সাজাতে, আর লম্বা কমান্ড ছোট করতে।
>
> **আগে জানা দরকার:** [Git Basics](./foundations)

## গল্প দিয়ে শুরু

নতুন রান্নাঘরে প্রথম সপ্তাহে সবাই চামচ খোঁজে। তারপর একদিন সাজিয়ে নেয়: নুন হাতের কাছে, বড় হাঁড়ি নিচে। কাজ একই, সময় অর্ধেক। আপনি দিনে ৫০ বার `git status` লেখেন। এক সন্ধ্যা সাজালে সারা জীবনের লাভ।

## সহজ করে ভাবুন: তিন স্তরের নিয়ম

| স্তর | ফাইল | কার জন্য |
| --- | --- | --- |
| `--system` | `/etc/gitconfig` | computer-এর সবাই |
| `--global` | `~/.gitconfig` | আপনার সব project |
| `--local` (নিজে থেকে) | `.git/config` | শুধু এই project |

যেমন দেশের আইন, বাড়ির নিয়ম, নিজের ঘরের নিয়ম: **যত কাছের, তত জোর**।

## টার্মিনালে দেখি

### ১. স্তর দেখা

```bash
git init -q office && cd office
git config user.email rina@office.example
git config user.email
git config --global user.email
git config list --show-origin --show-scope | grep email
```

```text [আউটপুট]
rina@office.example
rina@example.com
global	file:/home/rina/.gitconfig	user.email=rina@example.com
local	file:.git/config	user.email=rina@office.example
```

"Commit-এ ভুল email যাচ্ছে কেন?" প্রশ্নের উত্তর শেষ কমান্ডটি। (Git 2.46-এর আগে `git config --list`।)

### ২. যে setting-গুলো সবার রাখা উচিত

```bash
git config --global pull.rebase true
git config --global push.autoSetupRemote true
git config --global fetch.prune true
git config --global rebase.autosquash true
git config --global rebase.autoStash true
git config --global merge.conflictStyle zdiff3
git config --global diff.algorithm histogram
git config --global branch.sort -committerdate
```

| Setting | লাভ |
| --- | --- |
| `push.autoSetupRemote` | নতুন branch-এ আর `-u origin নাম` লাগে না |
| `rebase.autoStash` | কাজ বাকি থাকলেও rebase চলে, পরে ফেরত বসে |
| `diff.algorithm histogram` | diff পড়তে সহজ |
| `branch.sort` | সাম্প্রতিক branch আগে |

### ৩. Alias: নিজের ছোট কমান্ড

```bash
git config --global alias.st "status -sb"
git config --global alias.lg "log --oneline --graph --all"
git config --global alias.unstage "restore --staged"
git config --global alias.last "log -1 --stat"

echo "Hi" > a.txt && git add . && git commit -qm "Add a"
git last
echo "Hello" > a.txt && git add .
git st
git unstage a.txt
git st
```

```text [আউটপুট]
commit ffde2f4b31176095f8b49f58537c9ddce8342f85
Author: Rina <rina@office.example>
Date:   Mon Jan 5 10:18:00 2026 +0600

    Add a

 a.txt | 1 +
 1 file changed, 1 insertion(+)
## main
M  a.txt
## main
 M a.txt
```

`!` দিয়ে শুরু হলে alias যেকোনো shell কমান্ড চালায়:

```bash
git config --global alias.cleanup '!git branch --merged main | grep -v " main$" | xargs -r git branch -d'
git branch old-idea
git cleanup
```

```text [আউটপুট]
Deleted branch old-idea (was ffde2f4).
```

### ৪. অফিস আর বাড়ি আলাদা

`~/.gitconfig`-এ folder ধরে নিয়ম, আর কখনো ভুল email যাবে না:

```bash
mkdir -p ~/work && cat > ~/.gitconfig-work <<'END'
[user]
	email = rina@company.example
END
git config --global includeIf."gitdir:~/work/".path "~/.gitconfig-work"

git init -q ~/work/api && cd ~/work/api && git config user.email
cd ~/office && git config --unset user.email && git config user.email
```

```text [আউটপুট]
rina@company.example
rina@example.com
```

### ৫. Editor আর মোছা

```bash [চালাবেন না]
git config --global core.editor "code --wait"
git config --global --edit            # পুরো ফাইল খোলা
git config --global --unset alias.lg  # একটি মোছা
```

## বলুন তো, কোন email যাবে?

Global-এ `a@example.com`, এই repository-র local-এ `b@example.com`। Commit-এ কোনটি?

::: details উত্তর দেখুন
`b@example.com`। কাছের স্তর জেতে: local, তারপর global, তারপর system।
:::

## সাধারণ ভুল

**১. প্রথম সপ্তাহেই ৩০টি alias।** আসল কমান্ড আর শেখা হয় না, অন্যের computer-এ আটকে যান। আগে শিখুন, পরে ছোট করুন।

**২. Setting-এ token রাখা।** Config সাধারণ লেখা ফাইল। Credential manager নিন।

**৩. অচেনা কারও `.gitconfig` হুবহু কপি।** `!` alias যা খুশি চালাতে পারে। আগে পড়ুন।

## পাঁচ লাইনে সারাংশ

1. তিন স্তর: system, global, local। কাছেরটি জেতে।
2. `git config list --show-origin` বলে কোনটি কোথা থেকে।
3. `alias.st "status -sb"` = `git st`।
4. `!` দিলে shell কমান্ড।
5. `includeIf` অফিস ও বাড়ি আলাদা রাখে।

## নিজেকে যাচাই করুন

**১. এক কমান্ডের জন্য শুধু একবার setting বদলাতে চাই।**

::: details উত্তর
`git -c user.name="Test" commit ...`।
:::

**২. `~/.gitconfig` নতুন computer-এ নেব কীভাবে?**

::: details উত্তর
ফাইলটি একটি "dotfiles" repository-তে রাখুন। গোপন কিছু যেন না থাকে।
:::

## হাতে-কলমে

`git today` alias বানান, যা আজকের নিজের commit দেখাবে। Config-এ কী জমা হলো তা-ও দেখুন।

::: details সমাধান
```bash
git config --global alias.today 'log --since=midnight --author=Rina --oneline'
git config --global --get-regexp '^alias\.'
```

```text [আউটপুট]
alias.st status -sb
alias.lg log --oneline --graph --all
alias.unstage restore --staged
alias.last log -1 --stat
alias.cleanup !git branch --merged main | grep -v " main$" | xargs -r git branch -d
alias.today log --since=midnight --author=Rina --oneline
```
:::

## রিভিশন

- তিন স্তরের কোনটি জেতে?
- `!` দিয়ে শুরু alias কী করে?
- `includeIf` কোন সমস্যা মেটায়?
