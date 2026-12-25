# ২২. Submodule, Subtree ও Large File

> **এই অধ্যায় শেষে পারবেন:** অন্য repository ভেতরে রাখতে, আর বড় ফাইলের জন্য সঠিক ব্যবস্থা নিতে।
>
> **আগে জানা দরকার:** [Remote](./remote-repositories), [.gitignore](./gitignore)

## গল্প দিয়ে শুরু

দুটি আলাদা সমস্যা, একই কান্না: "repository ভারী হয়ে গেছে!" এক দল অন্য project-এর পুরো কোড কপি করে রেখেছে, এখন কোনটি নতুন কেউ জানে না। আরেক দল ২০০ MB ভিডিও commit করেছে, প্রতি সংস্করণে আবার ২০০ MB। Git সব ইতিহাস রাখে, তাই clone করতে চা ঠান্ডা।

## সহজ করে ভাবুন: ঠিকানা রাখুন, জিনিস নয়

বইয়ে অন্য বইয়ের কথা এলে পুরো বইটি ছাপেন না, লেখেন "দেখুন: অমুক বই, ৩য় সংস্করণ, পৃষ্ঠা ৪২"। **Submodule** আর **LFS** দুটিই তাই: repository-তে থাকে ছোট্ট ঠিকানা, আসল জিনিস অন্য জায়গায়।

## টার্মিনালে দেখি

### ১. Submodule যোগ

```bash
git init -q --bare theme.git && git clone -q theme.git theme-dev 2>/dev/null
cd theme-dev && echo "color: green" > style.css && git add . && git commit -qm "Add style" && git push -q

cd ~ && git init -q site && cd site
git config --global protocol.file.allow always
git submodule --quiet add ../theme.git theme
cat .gitmodules
git commit -qm "Add theme as submodule"
git ls-tree HEAD
```

```text [আউটপুট]
[submodule "theme"]
	path = theme
	url = ../theme.git
100644 blob 2bde6f8e997ce40ac1c951fc163d16e1986f7ad4	.gitmodules
160000 commit aec1e0b8d0abf7eb4f84b59bb0e6592045a214b0	theme
```

`theme`-এর ধরন `commit`: ফাইল নয়, **"ওই repository-র ঠিক এই commit"**। (`protocol.file.allow` শুধু এই মহড়ার জন্য, নিজের computer-এর folder থেকে আনছি বলে। GitHub-এ লাগে না, আর নিরাপত্তার জন্য এমনিতে বন্ধ থাকে।)

### ২. Clone আর update

```bash
cd ~ && git clone -q site site-copy
ls site-copy/theme | wc -l
cd site-copy && git submodule --quiet update --init --recursive
ls theme
```

```text [আউটপুট]
0
style.css
```

প্রথমে খালি! শুরুতেই `git clone --recurse-submodules` দিলে এই ধাক্কা লাগে না।

Theme-এ নতুন কিছু এলে নিজে আসে না, **আপনি ঠিক করেন কখন নেবেন**:

```bash
cd ~/theme-dev && echo "font: serif" >> style.css && git commit -qam "Add font" && git push -q
cd ~/site && git submodule --quiet update --remote theme
git diff --submodule=log
git commit -qam "Update theme" && git status --short
```

```text [আউটপুট]
From /home/rina/theme
   aec1e0b..87d827a  main       -> origin/main
Submodule theme aec1e0b..87d827a:
  > Add font
```

### ৩. Submodule, না অন্য কিছু?

| উপায় | নিন যখন |
| --- | --- |
| **Package manager** (npm, pip) | প্রায় সবসময় এটিই আগে ভাবুন |
| Submodule | ঠিক version বাঁধা চাই, package হয় না |
| Subtree | কোড ভেতরেই থাক, সহকর্মীদের নতুন কিছু শেখাতে চাই না |
| Monorepo | দুটিই আপনার, একসাথে বদলায় |

```bash [চালাবেন না]
git subtree add  --prefix=vendor/theme https://github.com/nam/theme.git main --squash
git subtree pull --prefix=vendor/theme https://github.com/nam/theme.git main --squash
```

### ৪. বড় ফাইল কেন সমস্যা

```bash
cd ~ && git init -q heavy && cd heavy
head -c 3000000 /dev/urandom > video.mp4 && git add . && git commit -qm "Add video"
git rm -q video.mp4 && git commit -qm "Remove video"
ls
[ $(du -sk .git | cut -f1) -gt 2900 ] && echo ".git is still about 3 MB"
```

```text [আউটপুট]
.git is still about 3 MB
```

মুছলেন, তবু ওজন রইল, ইতিহাসে আছে যে। GitHub ৫০ MB-তে সাবধান করে, **১০০ MB-র বড় ফাইল নেয়ই না**।

### ৫. Git LFS

```bash [চালাবেন না]
git lfs install                 # computer-এ একবার
git lfs track "*.mp4" "*.psd"
git add .gitattributes video.mp4
git commit -m "Add intro video"
git lfs ls-files
```

`.gitattributes`-এ লেখা হয় `*.mp4 filter=lfs diff=lfs merge=lfs -text`। আর Git-এর ভেতরে ভিডিওর বদলে থাকে এই ছোট্ট চিরকুট:

```text
version https://git-lfs.github.com/spec/v1
oid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393
size 12345
```

আসল ফাইল LFS server-এ, `checkout`-এর সময় শুধু দরকারিটি নামে। জায়গা ও bandwidth-এর সীমা আছে, GitHub-এর billing পাতায় দেখে নিন।

### ৬. বড় ইতিহাস, দ্রুত clone

```bash
cd ~ && git clone -q --depth 1 file://$HOME/theme.git shallow
git -C shallow log --oneline
git -C theme-dev log --oneline
```

```text [আউটপুট]
87d827a Add font
87d827a Add font
aec1e0b Add style
```

| | আনে | কখন |
| --- | --- | --- |
| `--depth 1` | শুধু শেষ commit | CI, একবার দেখা |
| `--filter=blob:none` | সব commit, ফাইল দরকার হলে | বড় project-এ কাজ |

## বলুন তো, সহকর্মী theme কেন পায়নি?

আপনি submodule-এর ভেতরে commit করলেন, তারপর বাইরের `site`-এও commit ও push। সহকর্মী `submodule update`-এ error পেল।

::: details উত্তর দেখুন
Submodule-এর ভেতরের commit **push হয়নি**। `site` এমন একটি commit-এর ঠিকানা দিচ্ছে যা server-এ নেই। আগে ভেতরে push, পরে বাইরে। একসাথে: `git push --recurse-submodules=on-demand`।
:::

## সাধারণ ভুল

**১. Submodule-এর ভেতরে detached HEAD-এ commit।** পরের `update`-এ আড়ালে চলে যায়। আগে ভেতরে `git switch main`।

**২. ফাইল commit করার **পরে** `lfs track`।** আগেরগুলো ইতিহাসে রয়ে গেছে। `git lfs migrate import` লাগে (ইতিহাস বদলায়!)।

**৩. `node_modules` বা dataset commit।** প্রথমটি `.gitignore`-এ, দ্বিতীয়টি object storage-এ (S3) বা DVC-তে।

## পাঁচ লাইনে সারাংশ

1. Submodule = অন্য repository-র নির্দিষ্ট commit-এর ঠিকানা।
2. Clone-এ `--recurse-submodules`।
3. আগে ভাবুন package manager দিয়ে হয় কি না।
4. মুছলেও বড় ফাইল ইতিহাসে থাকে।
5. LFS চিরকুট রাখে Git-এ, আসলটি আলাদা server-এ।

## নিজেকে যাচাই করুন

**১. Submodule সরাব কীভাবে?**

::: details উত্তর
`git rm theme`, তারপর commit। চাইলে `.git/modules/theme` folder-ও মুছুন।
:::

**২. ZIP download-এ LFS ফাইল ছোট কেন?**

::: details উত্তর
সেখানে চিরকুটটি থাকতে পারে, আসল ফাইল নয় (repository-র setting-এর উপর নির্ভর)। Clone করে `git lfs pull` দিন।
:::

## হাতে-কলমে

`site`-এর theme-কে আগের version-এ ফেরান, আর commit করুন।

::: details সমাধান
```bash
cd ~/site/theme && git switch -q --detach HEAD~1 && cd ..
git diff --submodule=log
git commit -qam "Go back to the older theme"
cat theme/style.css
```

```text [আউটপুট]
Submodule theme 87d827a..aec1e0b (rewind):
  < Add font
color: green
```
:::

## রিভিশন

- Submodule আসলে কী জমা রাখে?
- নতুন clone-এ submodule খালি কেন?
- LFS-এর চিরকুটে কী থাকে?
