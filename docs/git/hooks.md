# ১৯. Git Hooks: নিজে চলা পাহারাদার

> **এই অধ্যায় শেষে পারবেন:** Commit বা push-এর ঠিক আগে test, lint আর message নিজে থেকে পরীক্ষা করাতে।
>
> **আগে জানা দরকার:** [ভালো Commit](./best-practices), [Config](./config-alias)

## গল্প দিয়ে শুরু

দোকানের দরজায় পাহারাদার। কেউ ময়লা জুতা নিয়ে ঢুকতে গেলে থামায়, পরিষ্কার হলে ছাড়ে। মালিককে প্রতিবার বলতে হয় না। আপনিও বারবার `print("DEBUG")` commit করেন? একজন পাহারাদার বসান, যে **প্রতিবার, নিজে থেকে** দেখবে।

## সহজ করে ভাবুন: কোন দরজায় কে

| Hook | কখন চলে | কাজ |
| --- | --- | --- |
| `pre-commit` | commit-এর আগে | format, lint, গোপন তথ্য খোঁজা |
| `commit-msg` | message লেখার পরে | message-এর ধরন দেখা |
| `pre-push` | push-এর আগে | test |
| `post-merge` | merge/pull-এর পরে | dependency নামানো |

Hook একটি সাধারণ script। `exit 0` মানে যাও, অন্য কিছু মানে **থামো**।

## টার্মিনালে দেখি

### ১. নিজের হাতে প্রথম hook

```bash
git init -q app && cd app
ls .git/hooks | head -3

cat > .git/hooks/pre-commit <<'END'
#!/bin/sh
if git diff --cached -- '*.py' | grep -n '^+.*DEBUG'; then
  echo "Remove DEBUG lines before you commit."
  exit 1
fi
END
chmod +x .git/hooks/pre-commit

echo 'print("DEBUG", 1)' > app.py && git add .
git commit -m "Add app"
echo 'print("hello")' > app.py && git add .
git commit -m "Add app"
```

```text [আউটপুট]
applypatch-msg.sample
commit-msg.sample
fsmonitor-watchman.sample
7:+print("DEBUG", 1)
Remove DEBUG lines before you commit.
[main (root-commit) aaecab7] Add app
 1 file changed, 1 insertion(+)
 create mode 100644 app.py
```

`git diff --cached` দেখছে **মঞ্চের** `.py` ফাইল, যা commit হতে যাচ্ছে, folder নয়। `chmod +x` ভুললে hook চুপচাপ চলে না।

### ২. Message পাহারা

```bash
cat > .git/hooks/commit-msg <<'END'
#!/bin/sh
head -1 "$1" | grep -qE '^(feat|fix|docs|test|refactor|chore)(\(.+\))?!?: .+' && exit 0
echo "Write it like: feat: add search"
exit 1
END
chmod +x .git/hooks/commit-msg

echo "# done" >> app.py
git commit -am "updated stuff"
git commit -am "feat: mark as done"
```

```text [আউটপুট]
Write it like: feat: add search
[main f69a7f6] feat: mark as done
 1 file changed, 1 insertion(+)
```

`$1` হলো message লেখা ফাইলটির নাম।

### ৩. Team-এর সাথে ভাগ করা

`.git/hooks` clone-এ **যায় না** (গেলে অচেনা repository আপনার computer-এ যা খুশি চালাত!)। তাই project-এর ভেতরে folder রেখে Git-কে দেখাতে হয়:

```bash
mkdir .githooks && mv .git/hooks/pre-commit .git/hooks/commit-msg .githooks/
git config core.hooksPath .githooks
git add . && git commit -m "wrong message"
git commit -qm "chore: share hooks" && git log --oneline -1
```

```text [আউটপুট]
Write it like: feat: add search
a6e6c7f chore: share hooks
```

প্রত্যেকে একবার `git config core.hooksPath .githooks` চালাবে।

### ৪. JavaScript project-এ Husky

সেই একবারের কাজটিও `npm install`-এর সাথে নিজে হয়:

```bash [চালাবেন না]
npm install -D husky lint-staged @commitlint/cli @commitlint/config-conventional
npx husky init
```

এতে `package.json`-এ `"prepare": "husky"` আর `.husky/pre-commit` ফাইল তৈরি হয়। ফাইলগুলো সাদামাটা কমান্ড:

```text
.husky/pre-commit      npx lint-staged
.husky/commit-msg      npx --no -- commitlint --edit "$1"
```

`commitlint.config.mjs`:

```js
export default { extends: ['@commitlint/config-conventional'] };
```

`lint-staged.config.mjs` (`eslint` ও `prettier` আগে থেকে বসানো থাকতে হবে):

```js
export default {
  '*.{js,ts}': ['eslint --fix', 'prettier --write'],
  '*.{md,json}': 'prettier --write',
};
```

**lint-staged** শুধু মঞ্চের ফাইল দেখে, তাই হাজার ফাইলের project-এও দ্রুত। পুরোনো লেখায় `npx husky add` বা `husky.sh` দেখলে বাদ দিন, সেটি আগের version-এর নিয়ম।

### ৫. Python project-এ `pre-commit`

`.pre-commit-config.yaml`:

```yaml
repos:
  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v6.0.0
    hooks:
      - id: end-of-file-fixer
      - id: check-added-large-files
      - id: detect-private-key
```

```bash [চালাবেন না]
pip install pre-commit
pre-commit install
pre-commit autoupdate        # rev-গুলো নতুন করে
pre-commit run --all-files
```

### ৬. পাশ কাটানো যায়

```bash
echo 'print("DEBUG")' >> app.py
git commit -qam "half done" --no-verify
git log --oneline -1
```

```text [আউটপুট]
647a740 half done
```

`--no-verify` (`-n`) দিলে `pre-commit` আর `commit-msg` চলে না। তাই hook হলো **ভদ্র মনে করিয়ে দেওয়া**, তালা নয়। আসল তালা [CI](./github-actions)।

## বলুন তো, Hook চলল, কিন্তু ভুলও ঢুকে গেল। কেন?

`pre-commit` চালায় `eslint --fix .`। ফাইল ঠিক হলো, commit-ও হলো, অথচ commit-এ পুরোনো ভুল লেখা।

::: details উত্তর দেখুন
`--fix` ঠিক করেছে **বাড়ির** ফাইল, মঞ্চে আগের ছবিই ছিল। ঠিক করার পর আবার `git add` লাগে। lint-staged এই কাজটিই নিজে করে।
:::

## সাধারণ ভুল

**১. `pre-commit`-এ পাঁচ মিনিটের test।** সবাই `--no-verify` অভ্যাস করে ফেলে। কয়েক সেকেন্ডের কাজ রাখুন, বাকি CI-তে।

**২. `chmod +x` ভুলে যাওয়া।** Linux ও macOS-এ hook চলে না, শুধু একটি hint আসে।

**৩. শুধু hook-এ ভরসা।** কারও computer-এ না-ও থাকতে পারে। একই পরীক্ষা CI-তেও।

## পাঁচ লাইনে সারাংশ

1. Hook মানে ঘটনার আগে-পরে নিজে চলা script।
2. `exit 1` দিলে কাজ থামে।
3. `.git/hooks` clone-এ যায় না, `core.hooksPath` বা Husky লাগে।
4. lint-staged শুধু মঞ্চের ফাইল দেখে।
5. `--no-verify` আছে, তাই CI-ও চাই।

## নিজেকে যাচাই করুন

**১. Hook কোন ভাষায় লেখা যায়?**

::: details উত্তর
যেকোনো, প্রথম লাইনে `#!/usr/bin/env python3` বা `#!/bin/sh`।
:::

**২. `pre-push` থামালে commit কি হারায়?**

::: details উত্তর
না, commit আছে, শুধু push হয়নি।
:::

## হাতে-কলমে

`pre-commit`-এ যোগ করুন: ১ MB-র বড় ফাইল commit করা যাবে না।

::: details সমাধান
```bash
cat > .githooks/pre-commit <<'END'
#!/bin/sh
git diff --cached --name-only --diff-filter=AM | while read -r file; do
  size=$(git cat-file -s ":$file")
  if [ "$size" -gt 1048576 ]; then
    echo "$file is too big: $size bytes"
    exit 1
  fi
done
END
head -c 2000000 /dev/zero > video.mp4 && git add .
git commit -m "feat: add video" || echo "stopped"
```

```text [আউটপুট]
video.mp4 is too big: 2000000 bytes
stopped
```
`:$file` মানে মঞ্চের কপি। Pipe-এর শেষ অংশের exit code-ই script-এর exit code, তাই `exit 1` কাজ করে।
:::

## রিভিশন

- কোন hook কোন দরজায়?
- Hook clone-এ যায় না কেন?
- `--no-verify` থাকলে CI কেন দরকার?
