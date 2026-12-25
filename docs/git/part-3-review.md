# 🛠 Part 3: Project ও Revision

এখন আপনি একা নন: remote, GitHub, PR, fork, workflow, release, সব হাতে।

## প্রজেক্ট: দুজনের দল, এক computer-এ

একটি bare "server" আর দুটি clone (রিনা, করিম) দিয়ে পুরো চক্র চালান:

1. রিনা project শুরু করে push দেবে
2. করিম clone করে `feature/menu` branch-এ কাজ করে push দেবে
3. রিনা branch-টি এনে দেখবে, `--squash` দিয়ে `main`-এ মেলাবে (GitHub-এর "Squash and merge")
4. `v0.1.0` tag দিয়ে push করবে
5. করিম সব এনে পুরোনো branch মুছবে

::: details একটি সমাধান
```bash
git init -q --bare cafe.git
git clone -q cafe.git rina 2>/dev/null && cd rina
echo "# Cafe" > README.md && git add . && git commit -qm "docs: start project" && git push -q

cd ~ && git clone -q cafe.git karim && cd karim
git config user.name Karim && git config user.email karim@example.com
git switch -qc feature/menu
echo "Tea 10" > menu.txt && git add . && git commit -qm "wip"
echo "Coffee 60" >> menu.txt && git commit -qam "more"
git push -q -u origin feature/menu

cd ~/rina && git fetch -q
git log --oneline main..origin/feature/menu
git diff --stat main...origin/feature/menu
git merge -q --squash origin/feature/menu
git commit -qm "feat: add menu" --author="Karim <karim@example.com>"
git tag -a v0.1.0 -m "First menu"
git push -q --follow-tags
git push -q origin --delete feature/menu

cd ~/karim && git switch -q main && git pull -q --prune
git branch -D feature/menu
git log --format="%h %an: %s"
git describe
```

```text [আউটপুট]
53f7a95 more
408b382 wip
 menu.txt | 2 ++
 1 file changed, 2 insertions(+)
Squash commit -- not updating HEAD
Deleted branch feature/menu (was 53f7a95).
aa5a6db Karim: feat: add menu
32c24d3 Rina: docs: start project
v0.1.0
```
:::

## মিশ্র প্রশ্ন

**১. `git status` বলছে up to date, অথচ সহকর্মী push করেছে।**

::: details উত্তর
`origin/main` পুরোনো ছবি। `git fetch` দিন। ([Remote](./remote-repositories))
:::

**২. Push rejected।**

::: details উত্তর
`git pull --rebase`, তারপর `git push`। `--force` নয়। ([Remote](./remote-repositories))
:::

**৩. `id_ed25519` ভুলে group chat-এ চলে গেছে।**

::: details উত্তর
GitHub থেকে সেই key মুছুন, নতুন বানান। Message মোছা যথেষ্ট নয়। ([GitHub শুরু](./github-ssh))
:::

**৪. Library-র একটি function-এর নাম বদলালেন। Version `1.8.3`-এর পর কী?**

::: details উত্তর
`2.0.0`, পুরোনো ব্যবহারকারীর কোড ভাঙে। ([Tag ও Release](./tags-releases))
:::

**৫. চারজনের web team, প্রতিদিন deploy। Gitflow নেবেন?**

::: details উত্তর
না, GitHub Flow দিয়ে শুরু। ([Team Workflow](./collaboration-workflows))
:::
