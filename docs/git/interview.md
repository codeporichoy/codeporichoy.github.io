# ২৬. Git Interview: প্রশ্ন ও উত্তর

> **এই অধ্যায় শেষে পারবেন:** চেনা Git প্রশ্নের উত্তর নিজের ভাষায়, উদাহরণসহ দিতে।
>
> **আগে জানা দরকার:** পুরো বই, বিশেষ করে [Rebase](./rebase) ও [ভুল ফেরানো](./undoing-cleaning)

## গল্প দিয়ে শুরু

প্রশ্ন এলো: "`reset` আর `revert`-এর পার্থক্য?" একজন মুখস্থ সংজ্ঞা বলল। আরেকজন বলল: "Push হয়নি হলে reset, হয়ে গেলে revert। গত মাসে একবার push করা commit-এ bug ছিল, revert দিয়েছিলাম, কারণ তিনজন সেটি নামিয়ে ফেলেছিল।" কে চাকরি পেল, বলে দিতে হবে না।

## সহজ করে ভাবুন: উত্তরের তিন তাক

1. **এক বাক্যে** আসল কথা
2. **কখন কোনটি**, বা কী বিপদ
3. **নিজের একটি উদাহরণ**

প্রতিটি প্রশ্নে আগে নিজে বলুন, **জোরে**, তারপর উত্তর খুলুন।

## ভিত্তি

**১. Git আর GitHub-এর পার্থক্য?**

::: details উত্তর
Git হলো আপনার computer-এ চলা version control। GitHub হলো সেই repository রাখার website, সাথে PR, issue, CI। Git ছাড়া GitHub অচল, GitHub ছাড়া Git দিব্যি চলে। → [Git কী](./foundations)
:::

**২. `git init` আর `git clone`?**

::: details উত্তর
`init` খালি বা পুরোনো folder-কে নতুন repository বানায়। `clone` থাকা repository-র পুরো ইতিহাস আনে, `origin` বসায়, প্রধান branch-এ দাঁড় করায়। → [Remote](./remote-repositories)
:::

**৩. Staging area কেন আছে?**

::: details উত্তর
কোন বদলটি পরের commit-এ যাবে তা **বেছে নিতে**। একই ফাইলের দুই বদল দুই commit-এ দেওয়া যায় `git add -p` দিয়ে। → [তিন ঘর](./staging)
:::

**৪. `git add .`, `git add -A`, `git add -u`?**

::: details উত্তর
`.` এই folder-এর নিচের সব (নতুন, বদলানো, মোছা)। `-A` পুরো repository-র সব। `-u` শুধু আগে থেকে চেনা ফাইলের বদল ও মোছা, নতুন ফাইল নয়। → [তিন ঘর](./staging)
:::

**৫. ভালো commit কেমন?**

::: details উত্তর
একটি কাজ, চলার মতো অবস্থা, message-এ **কেন**। লাভ: review সহজ, `revert` নিরাপদ, `bisect` নিখুঁত। → [ভালো Commit](./best-practices)
:::

**৬. `git status`, `git log`, `git diff`: কোনটি কখন?**

::: details উত্তর
`status` এখনকার অবস্থা, `log` অতীত, `diff` ঠিক কোন লাইন বদলেছে। `diff` মঞ্চে না ওঠা বদল দেখায়, মঞ্চের জন্য `diff --staged`। → [ইতিহাস পড়া](./history)
:::

**৭. `.gitignore`-এ দিলাম, তবু ফাইলটি আসছে?**

::: details উত্তর
আগে থেকেই track করা। `git rm --cached ফাইল`, তারপর commit। ভেতরে secret থাকলে তা **বদলাতেও** হবে, ইতিহাসে রয়ে গেছে। → [.gitignore](./gitignore)
:::

## Branch ও ইতিহাস

**৮. Branch আসলে কী?**

::: details উত্তর
একটি commit-এর hash লেখা চলন্ত নাম। তাই বানানো প্রায় বিনামূল্যে, ফাইল কপি হয় না। → [Git-এর ভেতর](./advanced)
:::

**৯. Fast-forward আর three-way merge?**

::: details উত্তর
এক দিকেই কাজ হলে শুধু নামটি এগোয় (fast-forward)। দুদিকেই হলে দুই মাথা ও merge base মিলিয়ে দুই বাবার merge commit হয়। `--no-ff` দিয়ে জোর করে merge commit রাখা যায়। → [Branch ও Merge](./branching-merging)
:::

**১০. Merge না rebase?**

::: details উত্তর
Merge যা ঘটেছে তা রাখে, নিরাপদ। Rebase commit নতুন করে লিখে সোজা ইতিহাস দেয়, hash বদলায়। নিয়ম: **নিজের branch গোছাতে rebase, ভাগ করা branch-এ merge**। → [Rebase](./rebase)
:::

**১১. Interactive rebase দিয়ে কী করেন?**

::: details উত্তর
PR-এর আগে `git rebase -i main`: `fixup`/`squash` দিয়ে wip মেলানো, `reword` দিয়ে message ঠিক, `drop` বা ক্রম বদল। → [Rebase](./rebase)
:::

**১২. Conflict কীভাবে মেটান?**

::: details উত্তর
`git status`-এ ফাইল দেখি, দুই দিকের **উদ্দেশ্য** বুঝি (`zdiff3` সাহায্য করে), দরকারে সহকর্মীকে জিজ্ঞেস করি, চিহ্ন মুছি, `add`, `commit` (rebase হলে `--continue`), তারপর test। → [Merge Conflict](./merge-conflicts)
:::

**১৩. Rebase-এর conflict আর merge-এর conflict আলাদা কোথায়?**

::: details উত্তর
Merge-এ একবারে সব। Rebase প্রতিটি commit-এ থামতে পারে, আর `ours`/`theirs` উল্টো। বারবার একই conflict হলে `rerere`। → [Rebase](./rebase)
:::

**১৪. `git cherry-pick` কখন?**

::: details উত্তর
পুরো branch নয়, একটি নির্দিষ্ট commit চাই, যেমন `main`-এর bug fix পুরোনো release-এ। কপি হয়, hash নতুন। → [Cherry-pick](./cherry-pick-bisect)
:::

## ভুল ও উদ্ধার

**১৫. `reset --soft`, `--mixed`, `--hard`?**

::: details উত্তর
তিনটিই branch পেছায়। `--soft` বদল মঞ্চে রাখে, `--mixed` শুধু ফাইলে, `--hard` মুছে দেয়। → [ভুল ফেরানো](./undoing-cleaning)
:::

**১৬. `reset` না `revert`?**

::: details উত্তর
Push না হলে `reset`। Push হলে `revert`, কারণ সেটি উল্টো একটি **নতুন** commit দেয়, কারও ইতিহাস ভাঙে না। → [ভুল ফেরানো](./undoing-cleaning)
:::

**১৭. `reset --hard` দিয়ে commit হারিয়েছেন। এখন?**

::: details উত্তর
`git reflog`-এ আগের hash খুঁজে `git branch rescue <hash>`। Commit না করা কাজ অবশ্য ফেরে না। → [Reflog](./reflog)
:::

**১৮. Detached HEAD কী?**

::: details উত্তর
HEAD branch-এর বদলে সরাসরি একটি commit-এ। দেখা নিরাপদ, কিন্তু সেখানে commit করলে `git switch -c নাম` দিয়ে নাম দিতে হয়। → [Reflog](./reflog)
:::

**১৯. `git stash` কখন, কখন নয়?**

::: details উত্তর
কয়েক মিনিটের জন্য কাজ সরাতে (`push -u -m`)। কয়েক দিনের হলে WIP commit, আর পাশাপাশি দুই branch লাগলে `worktree`। → [Stash](./stash-worktree)
:::

**২০. `git clean` কেন সাবধানে?**

::: details উত্তর
Untracked ফাইল মোছে, Git-এ যার কোনো কপি নেই। তাই আগে `-n`। `-x` দিলে `.env`-ও যায়। → [ভুল ফেরানো](./undoing-cleaning)
:::

## Team

**২১. `fetch` আর `pull`?**

::: details উত্তর
`fetch` শুধু `origin/*` নতুন করে, আপনার ফাইল ছোঁয় না। `pull` = `fetch` + merge বা rebase। → [Remote](./remote-repositories)
:::

**২২. `--force` না `--force-with-lease`?**

::: details উত্তর
দুটিই server-এর ইতিহাস বদলায়, কিন্তু `--force-with-lease` শেষবার দেখার পর অন্য কেউ push করে থাকলে থামে। কোনোটিই `main`-এ নয়। → [Rebase](./rebase)
:::

**২৩. Gitflow, GitHub Flow, trunk-based?**

::: details উত্তর
Gitflow তারিখ ধরা release ও একাধিক version-এ। GitHub Flow বেশিরভাগ web app-এ। Trunk-based শক্ত test আর feature flag থাকলে, দিনে বহু deploy-এ। → [Team Workflow](./collaboration-workflows)
:::

**২৪. ভালো PR ও ভালো review?**

::: details উত্তর
PR: ছোট, এক কাজ, কী-কেন-কীভাবে দেখব। Review: logic, edge case, নিরাপত্তা, test; মানুষ নয় কোড নিয়ে, কারণসহ। Style linter-এর হাতে। → [Pull Request](./pull-request)
:::

**২৫. Git hook আর CI, দুটিই কেন?**

::: details উত্তর
Hook দ্রুত, নিজের computer-এ, কিন্তু `--no-verify` দিয়ে এড়ানো যায়। CI সবার জন্য এক, ruleset দিয়ে বাধ্যতামূলক। → [Hooks](./hooks), [Actions](./github-actions)
:::

## গভীরের প্রশ্ন

**২৬. Git ভেতরে কীভাবে তথ্য রাখে?**

::: details উত্তর
চার object: blob (লেখা), tree (folder), commit (tree + বাবা + কে, কখন, কেন), tag। প্রতিটির নাম তার লেখার hash। Commit পুরো ছবি রাখে, packfile পরে জায়গা বাঁচায়। → [Git-এর ভেতর](./advanced)
:::

**২৭. কোন commit bug এনেছে, কীভাবে বের করবেন?**

::: details উত্তর
`git bisect start HEAD <ভালো>`, তারপর `git bisect run ./test.sh`। Binary search, ১০০০ commit-এ প্রায় ১০ ধাপ। → [Bisect](./cherry-pick-bisect)
:::

**২৮. Submodule আর LFS?**

::: details উত্তর
Submodule অন্য repository-র নির্দিষ্ট commit-এর ঠিকানা। LFS বড় ফাইলের ঠিকানা, আসলটি আলাদা server-এ। Submodule-এর আগে package manager ভাবুন। → [Submodule ও LFS](./submodules-lfs)
:::

**২৯. AWS key push হয়ে গেছে। কী করবেন, ক্রমে?**

::: details উত্তর
১) key বাতিল, নতুন বানানো। ২) ব্যবহার হয়েছে কি না দেখা। ৩) `git filter-repo` দিয়ে ইতিহাস পরিষ্কার, সবাইকে জানানো। ৪) push protection ও hook। প্রথমেই "commit মুছব" বললে নম্বর কাটা। → [নিরাপত্তা](./security)
:::

**৩০. Repository খুব বড়, clone ধীর। কী করবেন?**

::: details উত্তর
আগে মাপব (`git count-objects -vH`)। CI-তে `--depth 1`, developer-দের `--filter=blob:none` আর sparse checkout। বড় ফাইল LFS-এ, দরকারে সবার সম্মতিতে ইতিহাস পরিষ্কার। → [Submodule ও LFS](./submodules-lfs)
:::

## এক পাতার Cheat Sheet

| কাজ | কমান্ড |
| --- | --- |
| শুরু | `git init`, `git clone <url>` |
| অবস্থা | `git status -sb`, `git diff`, `git diff --staged` |
| বেছে মঞ্চে | `git add -p` |
| Commit | `git commit -m "feat: ..."`, `--amend` |
| ইতিহাস | `git log --oneline --graph --all` |
| Branch | `git switch -c নাম`, `git switch নাম`, `git branch -d নাম` |
| মেলানো | `git merge নাম`, `git rebase main` |
| পালানো | `git merge --abort`, `git rebase --abort` |
| আনা-পাঠানো | `git fetch`, `git pull --rebase`, `git push` |
| ফাইল ফেরানো | `git restore ফাইল`, `git restore --staged ফাইল` |
| Commit ফেরানো | `git reset --soft HEAD~1`, `git revert <hash>` |
| সরিয়ে রাখা | `git stash push -u -m "..."`, `git stash pop` |
| উদ্ধার | `git reflog`, `git branch rescue <hash>` |
| গোয়েন্দা | `git bisect`, `git blame`, `git log -S "..."` |
| Release | `git tag -a v1.0.0 -m "..."`, `git push --follow-tags` |

## বলুন তো, Interviewer বোর্ডে লিখল

`A - B - C (main)`, আর `B` থেকে `D - E (feature)`। `feature`-এ দাঁড়িয়ে `git rebase main`। কয়টি commit-এর hash বদলাবে, আর D, E-র কী হবে?

::: details উত্তর দেখুন
দুটি: D → D', E → E'। A, B, C অক্ষত। পুরোনো D, E তখনই মোছে না, কিছুদিন `reflog`-এ পাওয়া যায়।
:::

## সাধারণ ভুল

**১. না জেনে বানিয়ে বলা।** "এটি ব্যবহার করিনি, তবে এভাবে খুঁজতাম" অনেক ভালো।

**২. শুধু কমান্ড মুখস্থ।** পরের প্রশ্ন সবসময় "কেন?" আর "ভুল হলে?"

**৩. "আমার কখনো conflict হয়নি।"** মানে team-এ কাজ করেননি। একটি গল্প তৈরি রাখুন।

## পাঁচ লাইনে সারাংশ

1. এক বাক্য, কখন কোনটি, নিজের উদাহরণ।
2. Push হয়েছে কি না, অর্ধেক উত্তর এখানেই।
3. Secret: আগে বাতিল।
4. হারালে: reflog।
5. জোরে বলে অনুশীলন করুন।

## নিজেকে যাচাই করুন

**১. "Git-এ আপনার সবচেয়ে বড় ভুল?" কীভাবে বলবেন?**

::: details উত্তর
কী হলো, কীভাবে ধরলেন, কীভাবে সারালেন, আর **এরপর কী বদলালেন**। শেষটিই আসল।
:::

**২. কতটা জানলে junior-এর জন্য যথেষ্ট?**

::: details উত্তর
Part 1 থেকে 3 স্বচ্ছন্দে, আর Part 4-এর hooks ও CI কী কাজে লাগে তা জানা।
:::

## হাতে-কলমে

Interview-এর সরাসরি পরীক্ষা: তিনটি commit-এর শেষটিতে ভুল ফাইল ঢুকেছে, push হয়নি। ফাইলটি সরিয়ে commit-টি ঠিক করুন।

::: details সমাধান
```bash
git init -q task && cd task
for f in a b; do echo $f > $f.txt; git add . && git commit -qm "Add $f"; done
echo c > c.txt; echo password > secret.txt; git add . && git commit -qm "Add c"

git rm -q --cached secret.txt
echo "secret.txt" > .gitignore && git add .gitignore
git commit -q --amend --no-edit
git show --stat --format="%h %s" HEAD
git log --oneline
```

```text [আউটপুট]
a7c500e Add c

 .gitignore | 1 +
 c.txt      | 1 +
 2 files changed, 2 insertions(+)
a7c500e Add c
0ad6fbe Add b
20847df Add a
```
:::

## রিভিশন

- উত্তরের তিন তাক কী?
- ৩০টি প্রশ্নের কোনগুলোতে আটকেছেন? সেই অধ্যায়ে ফিরুন।
- নিজের একটি Git-দুর্ঘটনার গল্প বলুন।
