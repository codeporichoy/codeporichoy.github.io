# ৪. .gitignore: কী রাখব, কী রাখব না

> **এই অধ্যায় শেষে পারবেন:** অকাজের ও গোপন ফাইল Git থেকে দূরে রাখতে, আর ভুলে ঢুকে গেলে বের করতে।
>
> **আগে জানা দরকার:** [তিন ঘর](./staging)

## গল্প দিয়ে শুরু

নতুন একজন ডেভেলপার `git add .` দিয়ে push করল। তাতে ছিল `node_modules`-এর ৪০,০০০ ফাইল, আর `.env`-এ cloud-এর password। Public repository-তে এমন password খুঁজে বেড়ায় স্বয়ংক্রিয় bot, সারাক্ষণ। একটি তিন লাইনের ফাইল থাকলে এর কিছুই হতো না।

## সহজ করে ভাবুন: দরজার দারোয়ান

`.gitignore` দারোয়ানের হাতের তালিকা: "এদের ঢুকতে দেবে না"। তবে **যে আগেই ঢুকে বসে আছে, তাকে দারোয়ান বের করে না**। এই একটি কথাই সবচেয়ে বেশি মানুষ ভোলে।

| রাখুন | রাখবেন না |
| --- | --- |
| Source code, test | `node_modules/`, `.venv/` (আবার install করা যায়) |
| `package-lock.json`, `requirements.txt` | `dist/`, `__pycache__/` (আবার বানানো যায়) |
| `.env.example` (নাম আছে, মান নেই) | `.env`, key, password |
| README, config | log, editor ও OS-এর ফাইল |

## টার্মিনালে দেখি

### ১. লেখার নিয়ম

```bash
git init -q app && cd app
mkdir -p src logs node_modules/lodash
touch src/main.py src/debug.log logs/a.log logs/keep.log node_modules/lodash/index.js .env .env.example

cat > .gitignore <<'EOF'
# folder
node_modules/
# যেকোনো জায়গার .log
*.log
# গোপন
.env
# ব্যতিক্রম: এটি রাখো
!logs/keep.log
EOF

git add . && git status --short
```

```text [আউটপুট]
A  .env.example
A  .gitignore
A  logs/keep.log
A  src/main.py
```

| Pattern | মানে |
| --- | --- |
| `*.log` | সব জায়গার `.log` |
| `/build` | শুধু মূল folder-এর `build` |
| `temp/` | যেকোনো জায়গার `temp` folder |
| `docs/**/*.pdf` | `docs`-এর ভেতরে যত গভীরেই হোক |
| `!name` | ব্যতিক্রম |

`!` সেই ফাইলে কাজ করে না, যার **পুরো folder-টিই** বাদ। Git তখন ভেতরে তাকায়ই না।

### ২. কেন বাদ পড়ল?

```bash
git check-ignore -v src/debug.log .env
```

```text [আউটপুট]
.gitignore:4:*.log	src/debug.log
.gitignore:6:.env	.env
```

কোন ফাইলের কত নম্বর লাইনের কোন নিয়মে, সব বলে দেয়।

### ৩. আগেই ঢুকে গেছে

```bash
git commit -qm "Start app"
echo "x = 1" > settings.local && git add . && git commit -qm "Add settings"
echo "settings.local" >> .gitignore
echo "x = 2" > settings.local
git status --short
```

```text [আউটপুট]
 M .gitignore
 M settings.local
```

ignore-এ লেখা, তবু বদল দেখাচ্ছে! দারোয়ান ভেতরের লোক বের করে না। তাই:

```bash
git rm --cached settings.local
git commit -qam "Stop tracking local settings"
git status --short
ls settings.local
```

```text [আউটপুট]
rm 'settings.local'
settings.local
```

`--cached` মানে শুধু Git থেকে বের করো, computer-এ থাকুক।

::: danger গোপন কিছু commit হয়ে গেলে
`git rm --cached` **যথেষ্ট নয়**, পুরোনো commit-এ সেটি থেকেই যায়। প্রথম কাজ: password বা key-টি **এখনই বদলান**। তারপর ইতিহাস পরিষ্কার: [নিরাপত্তা](./security) অধ্যায়।
:::

### ৪. খালি folder

Git শুধু ফাইল চেনে, খালি folder নয়। রাখতে চাইলে ভেতরে একটি ফাইল দিন, প্রথা হলো `.gitkeep`:

```bash
mkdir uploads
git status --short
touch uploads/.gitkeep
git status --short
```

```text [আউটপুট]
?? uploads/
```

### ৫. নিজের জন্য, দলের জন্য নয়

- **নিজের সব project-এ** (যেমন macOS-এর `.DS_Store`): `git config --global core.excludesFile ~/.gitignore_global`
- **শুধু এই repository, শুধু আমার:** `.git/info/exclude`

তৈরি তালিকা চাইলে [github.com/github/gitignore](https://github.com/github/gitignore)।

### ৬. লাইনের শেষের ঝামেলা

Windows লাইন শেষ করে CRLF দিয়ে, Linux ও macOS LF দিয়ে। ফল: কিছু না বদলেও পুরো ফাইল "বদলেছে"। দলের জন্য একটি `.gitattributes`:

```bash
printf '* text=auto\n*.sh text eol=lf\n*.png binary\n' > .gitattributes
git add . && git commit -m "Normalise line endings"
```

```text [আউটপুট]
[main c7a9b2a] Normalise line endings
 2 files changed, 3 insertions(+)
 create mode 100644 .gitattributes
 create mode 100644 uploads/.gitkeep
```

## বলুন তো, কোন ফাইলগুলো Git দেখবে?

`.gitignore`-এ লেখা `build/` আর `!build/report.txt`।

::: details উত্তর দেখুন
কোনোটিই না। পুরো `build/` বাদ, তাই Git ভেতরে ঢোকেই না, ব্যতিক্রমটিও কাজ করে না। লিখতে হবে `build/*` আর `!build/report.txt`।
:::

## সাধারণ ভুল

**১. Project-এর মাঝপথে `.gitignore`।** প্রথম commit-এর **আগে** লিখুন।

**২. `package-lock.json` বাদ দেওয়া।** সবার একই version পেতে এটি **রাখতে হয়**।

**৩. `.env.example` না রাখা।** নতুন কেউ বুঝবে না কী কী মান লাগবে। নাম রাখুন, মান ফাঁকা।

## পাঁচ লাইনে সারাংশ

1. যা আবার বানানো যায় বা গোপন, তা Git-এ নয়।
2. `.gitignore` শুধু নতুন ফাইলে কাজ করে।
3. আগে ঢুকলে `git rm --cached`।
4. `git check-ignore -v` কারণ বলে।
5. গোপন কিছু ঢুকলে আগে সেটি বদলান।

## নিজেকে যাচাই করুন

**১. `.gitignore` নিজে কি commit করব?**

::: details উত্তর
হ্যাঁ, দলের সবার একই নিয়ম লাগবে।
:::

**২. `logs` আর `logs/`-এর পার্থক্য?**

::: details উত্তর
শেষে `/` থাকলে শুধু folder, না থাকলে ওই নামের ফাইলও।
:::

## হাতে-কলমে

Python project-এর জন্য ছোট `.gitignore` লিখুন, আর প্রমাণ করুন `__pycache__` ও `.venv` ধরা পড়ছে না।

::: details সমাধান
```bash
cd ~ && git init -q pyapp && cd pyapp
mkdir -p .venv/bin pkg/__pycache__
touch .venv/bin/python pkg/__pycache__/a.pyc pkg/a.py .env
printf '.venv/\n__pycache__/\n*.pyc\n.env\n' > .gitignore
git status --short -uall
```

```text [আউটপুট]
?? .gitignore
?? pkg/a.py
```
`-uall` folder-এর ভেতরের প্রতিটি ফাইল আলাদা দেখায়।
:::

## রিভিশন

- দারোয়ান কাকে বের করে না?
- `node_modules` রাখি না, `package-lock.json` রাখি, কেন?
- গোপন কিছু commit হলে প্রথম কাজ কী?
