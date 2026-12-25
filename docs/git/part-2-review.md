# 🛠 Part 2: Project ও Revision

Branch, conflict, undo, rebase, উদ্ধার: এখন আর Git-কে ভয় পাওয়ার কিছু নেই।

## প্রজেক্ট: ইচ্ছা করে সর্বনাশ, তারপর উদ্ধার

একটি খেলার repository-তে পাঁচটি বিপদ নিজে ঘটান ও সারান:

1. দুই branch-এ একই লাইন বদলে conflict, দুটি বদলই রেখে মেটান
2. ভুল branch-এ commit, ঠিক জায়গায় সরান
3. `reset --hard` দিয়ে commit হারিয়ে উদ্ধার
4. তিনটি `wip` commit একটি করুন
5. "Push হয়ে গেছে" ধরে একটি commit বাতিল করুন

::: details একটি সমাধান
```bash
git init -q arena && cd arena
echo "team: ?" > team.txt && git add . && git commit -qm "Start"

# ১. conflict
git switch -qc a && echo "team: Rina" > team.txt && git commit -qam "Add Rina"
git switch -q main && echo "team: Karim" > team.txt && git commit -qam "Add Karim"
git merge a > /dev/null
echo "team: Rina, Karim" > team.txt && git add . && git commit -qm "Merge a, keep both"

# ২. ভুল branch
echo "score: 0" > score.txt && git add . && git commit -qm "Add score"
git branch feature/score && git reset -q --hard HEAD~1

# ৩. উদ্ধার
git reset -q --hard HEAD~1
git reset -q --hard HEAD@{1}

# ৪. squash
git switch -q feature/score
for n in 1 2 3; do echo "score: $n" > score.txt; git commit -qam "wip $n"; done
git reset -q --soft HEAD~3 && git commit -qm "Count score up to 3"
git switch -q main && git merge -q --no-ff --no-edit feature/score

# ৫. বাতিল
echo "ads: on" > ads.txt && git add . && git commit -qm "Turn on ads"
git revert --no-edit HEAD > /dev/null

git log --oneline --graph
cat team.txt score.txt
```

```text [আউটপুট]
* 148ac87 Revert "Turn on ads"
* ddf977e Turn on ads
*   60ecc1e Merge branch 'feature/score'
|\
| * 4ef2488 Count score up to 3
| * cc0d8a3 Add score
|/
*   7c168e7 Merge a, keep both
|\
| * 096fa0c Add Rina
* | d1c9474 Add Karim
|/
* 1ef7e0f Start
team: Rina, Karim
score: 3
```
:::

## মিশ্র প্রশ্ন

**১. Push করা commit-এ bug। `reset` না `revert`?**

::: details উত্তর
`revert`, কারণ অন্যরা সেটি নামিয়ে ফেলেছে। ([ভুল ফেরানো](./undoing-cleaning))
:::

**২. অর্ধেক কাজ, ৫ মিনিটের জরুরি hotfix।**

::: details উত্তর
`git stash push -u -m "..."`, অথবা worktree। ([Stash](./stash-worktree))
:::

**৩. PR দেওয়ার আগে ৭টি এলোমেলো commit।**

::: details উত্তর
`git rebase -i main`, তারপর `push --force-with-lease`। ([Rebase](./rebase))
:::

**৪. "You are in 'detached HEAD' state"। বিপদ?**

::: details উত্তর
না। ঘুরে দেখে `git switch main`। Commit করে থাকলে আগে `git switch -c নাম`। ([Reflog](./reflog))
:::

**৫. Conflict-এ আটকে গেছেন, এখন সময় নেই।**

::: details উত্তর
`git merge --abort` (বা `git rebase --abort`), সব আগের মতো। ([Conflict](./merge-conflicts))
:::
