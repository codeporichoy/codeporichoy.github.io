# 🛠 Part 4: Project ও Revision

Config, hook, CI, গোয়েন্দাগিরি, ভেতরের গঠন, নিরাপত্তা: এগুলো জানা মানে আপনি team-এর "Git মানুষ"।

## প্রজেক্ট: নিজে পাহারা দেওয়া repository

একটি repository বানান, যেখানে:

1. `pre-commit` hook test চালায়, ভাঙা কোড ঢুকতে দেয় না
2. `commit-msg` hook ধরন মেলায়
3. দুটিই `.githooks/`-এ, সবাই পায়
4. `--no-verify` দিয়ে একটি bug ঢুকিয়ে `git bisect run` দিয়ে ধরুন, তারপর `revert`

::: details একটি সমাধান
```bash
git init -q guarded && cd guarded && mkdir .githooks
cat > test.sh <<'END'
#!/bin/sh
[ "$(sh add.sh 2 3)" = 5 ] || { echo "test failed: 2 + 3"; exit 1; }
END
printf '#!/bin/sh\nexec sh test.sh\n' > .githooks/pre-commit
cat > .githooks/commit-msg <<'END'
#!/bin/sh
head -1 "$1" | grep -qE '^(feat|fix|docs|chore|revert|Revert)' || { echo "bad message"; exit 1; }
END
chmod +x .githooks/* && git config core.hooksPath .githooks

echo 'echo $(($1 + $2))' > add.sh
git add . && git commit -qm "feat: add two numbers" && git tag works
echo "# Add" > README.md && git add . && git commit -m "stuff"
git commit -qm "docs: add readme"

echo 'echo $(($1 * $2))' > add.sh
git commit -qam "chore: clean up" || echo "blocked by the hook"
git commit -qam "chore: clean up" --no-verify
echo "More" >> README.md && git commit -qam "docs: say more" --no-verify

git bisect start HEAD works > /dev/null
git bisect run sh test.sh | grep "is the first"
bad=$(git rev-parse refs/bisect/bad)
git bisect reset 2> /dev/null
git revert --no-edit $bad > /dev/null
sh test.sh && echo "fixed"
git log --oneline
```

```text [আউটপুট]
bad message
test failed: 2 + 3
blocked by the hook
6a7a515b4ebefca5b79a6c4e079015f64b949758 is the first 'bad' commit
fixed
3268f29 Revert "chore: clean up"
23e6b46 docs: say more
6a7a515 chore: clean up
4440179 docs: add readme
8e32785 feat: add two numbers
```
:::

## মিশ্র প্রশ্ন

**১. Hook আছে, তবু ভাঙা কোড `main`-এ। কীভাবে?**

::: details উত্তর
কেউ `--no-verify` দিয়েছে বা hook বসায়নি। একই পরীক্ষা CI-তে দিন, ruleset-এ বাধ্যতামূলক করুন। ([Hooks](./hooks), [Actions](./github-actions))
:::

**২. ৫০০ commit-এর মধ্যে bug। কত ধাপ?**

::: details উত্তর
প্রায় ৯ (২⁹ = ৫১২)। ([Bisect](./cherry-pick-bisect))
:::

**৩. একই লেখার ১০০টি ফাইল। কয়টি blob?**

::: details উত্তর
একটি। নামগুলো থাকে tree-তে। ([Git-এর ভেতর](./advanced))
:::

**৪. `.env` push হয়ে গেছে। প্রথম কাজ?**

::: details উত্তর
ভেতরের সব key ও password বদলানো। ([নিরাপত্তা](./security))
:::

**৫. ৩০০ MB dataset GitHub-এ রাখবেন?**

::: details উত্তর
সাধারণভাবে পারবেনই না (সীমা ১০০ MB)। LFS, অথবা object storage-এ রেখে নামানোর script। ([Submodule ও LFS](./submodules-lfs))
:::
