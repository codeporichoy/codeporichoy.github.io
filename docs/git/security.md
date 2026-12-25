# ২৪. Git নিরাপত্তা: ফাঁস হওয়া Secret ও সন্দেহজনক Commit

> **এই অধ্যায় শেষে পারবেন:** গোপন তথ্য ফাঁস হলে ঠিক ক্রমে সামলাতে, commit সই করতে, আর repository পাহারা দিতে।
>
> **আগে জানা দরকার:** [.gitignore](./gitignore), [GitHub Actions](./github-actions)

## গল্প দিয়ে শুরু

রাত ১১টা। ভুলে `.env` push হয়ে গেছে, ভেতরে cloud-এর key। এক মিনিটে মুছে আবার push দিলেন, বাঁচা গেল! সকালে বিল ৩ লাখ টাকা। কারণ দুটি: Git **ইতিহাস ভোলে না**, আর public repository-তে key খোঁজার robot বসে থাকে, কয়েক মিনিটও লাগে না।

## সহজ করে ভাবুন: চাবি হারালে

বাড়ির চাবি রাস্তায় পড়ে গেছে। প্রথম কাজ রাস্তা ঝাড়ু দেওয়া? না, **আগে তালা বদলানো**। তারপর ধীরেসুস্থে চাবি খুঁজুন। Secret-এও ঠিক তাই: আগে **বাতিল**, পরে পরিষ্কার।

## টার্মিনালে দেখি

### ১. মুছলেই যায় না, প্রমাণ

```bash
git init -q api && cd api
echo "API_KEY=demo-not-real-123" > .env && echo "app" > app.py
git add . && git commit -qm "Start API"
git rm -q --cached .env && echo ".env" > .gitignore
git add . && git commit -qm "Remove secret"

git ls-files
git log --oneline -S "demo-not-real" -- .env
git show HEAD~1:.env
```

```text [আউটপুট]
.gitignore
app.py
3c688a1 Remove secret
caacc8e Start API
API_KEY=demo-not-real-123
```

যেকেউ clone করে এভাবেই বের করবে।

### ২. ফাঁস হলে, এই ক্রমে

1. **বাতিল করুন (rotate)।** যেখান থেকে key পেয়েছেন (AWS, Stripe…) সেখানে গিয়ে পুরোনোটি বন্ধ, নতুন বানান। **এটিই আসল সমাধান।**
2. **দেখুন** কেউ ব্যবহার করেছে কি না: log, বিল, অচেনা login।
3. **ইতিহাস থেকে সরান** (চাইলে), নিচে দেখুন।
4. **আবার যেন না হয়:** `.gitignore`, [hook](./hooks), push protection।

ইতিহাস মুছতে [`git-filter-repo`](https://github.com/newren/git-filter-repo), একদম নতুন clone-এ:

```bash [চালাবেন না]
pip install git-filter-repo
git clone git@github.com:apnar-nam/api.git api-clean && cd api-clean
git filter-repo --invert-paths --path .env

# অথবা ফাইল রেখে শুধু লেখাটি ঢাকা
echo 'demo-not-real-123==>REMOVED' > ../words.txt
git filter-repo --replace-text ../words.txt

git remote add origin git@github.com:apnar-nam/api.git
git push --force --all && git push --force --tags
```

::: danger এটি বড় কাজ
সব hash বদলায়, **সবাইকে নতুন করে clone করতে হয়**। আর fork, পুরোনো clone, GitHub-এর জমানো পাতায় (PR-এ) পুরোনোটি রয়ে যেতে পারে। তাই ধাপ ১ কখনো বাদ নয়।
:::

### ৩. আগেই আটকানো

- GitHub: **Settings → Advanced Security**-তে *Secret scanning* ও *Push protection*, public repository-তে বিনা খরচে।
- নিজের computer-এ `gitleaks`-এর মতো হাতিয়ার `pre-commit` hook-এ।
- কোডে নাম, মান বাইরে: `os.environ["API_KEY"]`, আর নমুনা `.env.example` commit করুন।

### ৪. নাম যে কেউ লিখতে পারে!

```bash
git commit -q --allow-empty --author="Linus Torvalds <linus@example.com>" -m "Trust me"
git log -1 --format="%an: %s"
```

```text [আউটপুট]
Linus Torvalds: Trust me
```

Commit-এ নামটি শুধু একটি লেখা, প্রমাণ নয়। প্রমাণ হলো **সই (signature)**। যে [SSH key](./github-ssh) আছে সেটি দিয়েই হয়:

```bash [চালাবেন না]
git config --global gpg.format ssh
git config --global user.signingkey ~/.ssh/id_ed25519.pub
git config --global commit.gpgsign true
```

তারপর GitHub-এ একই `.pub` আবার যোগ করুন, এবার ধরন **Signing Key**। Commit-এর পাশে সবুজ **Verified** আসবে।

### ৫. `main` পাহারা

**Settings → Rules → Rulesets → New branch ruleset**, লক্ষ্য `main`:

| নিয়ম | ঠেকায় |
| --- | --- |
| Require a pull request | সরাসরি push |
| Require status checks | লাল CI নিয়ে merge |
| Block force pushes | ইতিহাস মোছা |
| Require signed commits | নাম ভাঁড়ানো |
| Require review from Code Owners | জরুরি জায়গায় অদেখা বদল |

সাথে সবার [2FA](./github-ssh), কম অধিকারের token, আর Dependabot।

### ৬. সন্দেহজনক commit চেনা

আক্রমণকারী account চুরি করলে সাধারণ দেখতে commit-এ খারাপ কোড লুকায়। একটি চেনা কৌশল: অনেক ফাঁকা জায়গার **পরে** কোড, editor-এ ডানে না সরালে চোখে পড়ে না।

```bash
printf 'export default {}%200s;hidden_call()\n' "" > theme.js
git add . && git commit -qm "Update theme"
cut -c1-60 theme.js
git grep -nE '[[:space:]]{100,}[^[:space:]]' | tr -s ' '
```

```text [আউটপুট]
export default {}
theme.js:1:export default {} ;hidden_call()
```

| লক্ষণ | দেখুন |
| --- | --- |
| "Update config" লেখা, অথচ ২০টি ফাইল | `git show --stat <hash>` |
| `eval`, `atob`, লম্বা অর্থহীন লেখা | `git log -p -S "eval("` |
| `package.json`-এ নতুন `postinstall` | `git log -p -- package.json` |
| অচেনা সময়ে, অচেনা নামে push | GitHub-এর **Activity** পাতা |

পেলে: **কিছু চালাবেন না** (`npm install`-ও না)। Password, token, SSH key বদলান, 2FA দিন, তারপর `git revert`। একইভাবে অচেনা repository clone করে সাথে সাথে চালাবেন না, VS Code-এ *Restricted Mode*-এ আগে পড়ুন।

## বলুন তো, কোনটি আগে?

Public repository-তে database-এর password push হয়েছে ১০ মিনিট আগে। (ক) `filter-repo`, (খ) repository private করা, (গ) password বদলানো।

::: details উত্তর দেখুন
(গ)। ধরে নিন ১০ মিনিটে কেউ কপি করে ফেলেছে। Password বদলালে সেই কপি অকেজো। বাকি দুটি পরে।
:::

## সাধারণ ভুল

**১. "Private repository, তাই secret থাকুক"।** সহকর্মী বদলায়, laptop চুরি হয়, একদিন repository public হয়।

**২. `--force` push দিয়ে ভাবা কাজ শেষ।** পুরোনো commit hash দিয়ে GitHub-এ কিছুদিন দেখা যেতে পারে।

**৩. Repository-র সব folder-কে "safe" বলা (`safe.directory = *`)।** অন্যের folder-এর config চলতে পারে। শুধু নির্দিষ্ট folder দিন।

## পাঁচ লাইনে সারাংশ

1. ফাঁস হলে আগে বাতিল, পরে পরিষ্কার।
2. মোছা commit ইতিহাস মোছে না।
3. `filter-repo` সব hash বদলায়।
4. নাম প্রমাণ নয়, সই প্রমাণ।
5. Ruleset, 2FA, push protection আজই চালু করুন।

## নিজেকে যাচাই করুন

**১. Secret commit করেছি, এখনো push হয়নি।**

::: details উত্তর
বেঁচে গেছেন: `git reset --soft HEAD~1`, ফাইলটি মঞ্চ থেকে নামান, `.gitignore`-এ দিন, আবার commit।
:::

**২. Verified মানে কি কোড ভালো?**

::: details উত্তর
না। শুধু মানে commit-টি সত্যিই ওই account-এর key দিয়ে সই করা।
:::

## হাতে-কলমে

পুরো ইতিহাসের সব ফাইলে `KEY=` খুঁজুন, এখন আছে কি না তা নয়, কখনো ছিল কি না।

::: details সমাধান
```bash
git grep -n "KEY=" $(git rev-list --all)
```

```text [আউটপুট]
caacc8e3f6451c9ec4ed29a57547921da8544968:.env:1:API_KEY=demo-not-real-123
```
প্রতিটি commit-এর সব ফাইল দেখে। বড় repository-তে `gitleaks` দ্রুত ও বেশি ধরন চেনে।
:::

## রিভিশন

- চাবি হারালে প্রথম কাজ কী?
- Commit-এর নাম কেন প্রমাণ নয়?
- লুকানো কোডের তিনটি লক্ষণ বলুন।
