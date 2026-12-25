# 🛠 Part 1: Project ও Revision

Part 1 শেষ! এখন আপনি একা একটি project Git দিয়ে সামলাতে পারেন।

## প্রজেক্ট: নিজের নোটবই

একটি `notes` repository বানান, যেখানে এই বই পড়ার নোট থাকবে। শর্ত:

1. প্রথম commit-এর আগেই `.gitignore` (অন্তত `*.tmp` আর `private/`)
2. অন্তত চারটি atomic commit, ভালো message-সহ
3. একটি commit `git add -p` দিয়ে
4. শেষে `git log --oneline --stat` দেখে বলতে পারা: প্রতিটি কী ও কেন

::: details একটি সমাধান
```bash
git init -q notes && cd notes
printf '*.tmp\nprivate/\n' > .gitignore
git add .gitignore && git commit -qm "Ignore temporary and private files"

printf 'commit = save point\nadd = choose\nlog = history\nshow = details\nblame = who wrote it\ndiff = compare\nrestore = undo\nrm = remove\nmv = rename\nstatus = overview\n' > git.txt
mkdir private && echo "secret" > private/diary.txt && touch a.tmp
git add . && git commit -qm "Add first Git notes"

sed -i 's/add = choose/add = choose for next commit/; s/status = overview/status = always look first/' git.txt
printf 'y\nn\n' | git add -p > /dev/null
git commit -qm "Explain add better"
git commit -qam "Remind myself to check status"

git log --oneline --stat
git status --short --ignored
```

```text [আউটপুট]
f393b35 Remind myself to check status
 git.txt | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
ee1fec8 Explain add better
 git.txt | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
a622b87 Add first Git notes
 git.txt | 10 ++++++++++
 1 file changed, 10 insertions(+)
f9cc022 Ignore temporary and private files
 .gitignore | 2 ++
 1 file changed, 2 insertions(+)
!! a.tmp
!! private/
```
`!!` মানে ignore করা, দারোয়ান কাজ করছে।
:::

এই repository-টি রাখুন, পরের Part-এ branch আর Part 3-এ GitHub-এ কাজে লাগবে।

## মিশ্র প্রশ্ন

**১. `git status`-এ ফাইলটি একই সাথে "to be committed" আর "not staged"-এ। কীভাবে সম্ভব?**

::: details উত্তর
`add` করার পরে আবার বদলেছেন। ([তিন ঘর](./staging))
:::

**২. Password-সহ `.env` commit করে push করে ফেলেছেন। প্রথম কাজ?**

::: details উত্তর
Password বদলানো। মোছা পরের কথা। ([.gitignore](./gitignore))
:::

**৩. "এই লাইনটি কেন আছে?" কোন দুটি কমান্ড?**

::: details উত্তর
`git blame` দিয়ে hash, তারপর `git show <hash>`। ([ইতিহাস](./history))
:::

**৪. শেষ commit-এর বানান ভুল, এখনো push করেননি।**

::: details উত্তর
`git commit --amend -m "ঠিক message"`। ([ভালো Commit](./best-practices))
:::

**৫. Commit না করা ফাইল `git restore` দিলে কী হয়?**

::: details উত্তর
Commit না করা বদল চিরতরে যায় (মঞ্চে থাকলে মঞ্চের অবস্থায় ফেরে)।
:::
