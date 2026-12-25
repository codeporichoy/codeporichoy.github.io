# ১১. হারানো কাজ উদ্ধার: Reflog

> **এই অধ্যায় শেষে পারবেন:** `reset --hard` বা মুছে ফেলা branch-এর পরেও commit ফিরিয়ে আনতে।
>
> **আগে জানা দরকার:** [ভুল ফেরানো](./undoing-cleaning), [Rebase](./rebase)

## গল্প দিয়ে শুরু

শুক্রবার সন্ধ্যা। `git reset --hard HEAD~3` চাপলেন, তারপর বুঝলেন ভুল branch-এ ছিলেন। তিন দিনের কাজ উধাও। `git log`-এ কিছু নেই। বুক ধড়ফড়। আসলে Git কিছুই মোছেনি, শুধু **sticker সরিয়েছে**। আর কোথা থেকে কোথায় সরিয়েছে, তার একটি গোপন diary রাখে।

## সহজ করে ভাবুন: পাড়ার CCTV

`git log` হলো পরিবারের বংশতালিকা: কে কার পূর্বপুরুষ। `git reflog` হলো CCTV: **HEAD কখন কোথায় ছিল**, যা যা করেছেন সব। বংশতালিকা থেকে কেউ বাদ গেলেও CCTV-তে তার ছবি আছে।

## টার্মিনালে দেখি

### ১. সর্বনাশ, তারপর উদ্ধার

```bash
git init -q thesis && cd thesis
for n in 1 2 3 4; do echo "chapter $n" >> thesis.txt; git add . && git commit -qm "Write chapter $n"; done
git reset -q --hard HEAD~3
git log --oneline
git reflog
```

```text [আউটপুট]
4910dd5 Write chapter 1
4910dd5 HEAD@{0}: reset: moving to HEAD~3
20767ec HEAD@{1}: commit: Write chapter 4
2b6aff6 HEAD@{2}: commit: Write chapter 3
0fb5130 HEAD@{3}: commit: Write chapter 2
4910dd5 HEAD@{4}: commit (initial): Write chapter 1
```

উপরেরটি সবচেয়ে নতুন। `HEAD@{1}` মানে "এক ধাপ আগে HEAD যেখানে ছিল", অর্থাৎ reset-এর ঠিক আগে:

```bash
git reset --hard HEAD@{1}
git log --oneline
```

```text [আউটপুট]
HEAD is now at 20767ec Write chapter 4
20767ec Write chapter 4
2b6aff6 Write chapter 3
0fb5130 Write chapter 2
4910dd5 Write chapter 1
```

### ২. মুছে ফেলা branch

```bash
git switch -qc idea
echo "great idea" > idea.txt && git add . && git commit -qm "Write great idea"
git switch -q main
git branch -D idea
```

```text [আউটপুট]
Deleted branch idea (was ae0918d).
```

মোছার সময়ই hash দেখিয়েছে। না দেখলেও CCTV আছে:

```bash
git reflog | grep "great idea"
git branch idea HEAD@{1}
git log --oneline -1 idea
```

```text [আউটপুট]
ae0918d HEAD@{1}: commit: Write great idea
ae0918d Write great idea
```

### ৩. Detached HEAD

পুরোনো commit দেখতে গেলে HEAD কোনো branch-এর গায়ে থাকে না:

```bash
git switch --detach HEAD~2 2>&1 | head -1
git status | head -1
echo "experiment" > try.txt && git add . && git commit -qm "Try something"
git switch main
```

```text [আউটপুট]
HEAD is now at 0fb5130 Write chapter 2
HEAD detached at 0fb5130
Warning: you are leaving 1 commit behind, not connected to
any of your branches:

  73384fb Try something

If you want to keep it by creating a new branch, this may be a good time
to do so with:

 git branch <new-branch-name> 73384fb

Switched to branch 'main'
```

ঘুরে দেখা নিরাপদ। কিন্তু এখানে commit করে চলে গেলে তার গায়ে কোনো sticker থাকে না, Git সেই কথাই বলছে। রাখতে চাইলে দেখানো কমান্ডটিই চালান: `git branch নাম <hash>`।

### ৪. আরও গভীরে: `fsck`

Reflog-এও নেই, যেমন ভুলে `drop` করা stash:

```bash
echo "half done" >> thesis.txt
git stash push -q -m "precious"
git stash drop -q
git fsck --no-reflogs --unreachable 2>/dev/null | grep commit | while read _ _ hash; do
  git log -1 --format="%h %s" $hash
done | sort -k2 | grep precious
```

```text [আউটপুট]
a8aa0c3 On main: precious
```

এই hash দিয়ে `git stash apply <hash>`, কাজ ফিরে এলো।

### ৫. কত দিন থাকে?

| কী | সাধারণত কত দিন |
| --- | --- |
| Reflog-এর লেখা | ৯০ দিন |
| যাতে আর পৌঁছানো যায় না এমন লেখা | ৩০ দিন |
| **Commit বা stash না করা কাজ** | কখনো ছিলই না |

শেষ সারিটি মনে রাখুন। একবারও `git add` না করা লেখা Git ফেরাতে পারে না (editor-এর local history চেষ্টা করুন)। **তাই ঘন ঘন commit।** আর reflog শুধু **আপনার computer-এর**, push হয় না, clone-এ আসে না।

## বলুন তো, এর পরে `git log --oneline -1` কী দেখাবে?

```bash
git reset -q --hard HEAD~1
git reset -q --hard HEAD@{1}
git reset -q --hard HEAD@{1}
git log --oneline -1
```

::: details উত্তর দেখুন
```text [আউটপুট]
2b6aff6 Write chapter 3
```

Chapter 3! প্রথমবার পেছাল (৩), `HEAD@{1}` ফেরাল (৪), তারপর `HEAD@{1}` মানে আবার "এক ধাপ আগের জায়গা", অর্থাৎ ৩। বারবার চাপলে দুই জায়গায় দুলবে। তাই সংখ্যায় নয়, **hash দেখে** ফিরুন।
:::

## সাধারণ ভুল

**১. ঘাবড়ে গিয়ে এলোমেলো কমান্ড।** আগে থামুন, `git reflog` দিন, hash টুকে রাখুন। তারপর ভাবুন।

**২. উদ্ধারে সরাসরি `reset --hard`।** এখনকার কাজও হারাতে পারে। আগে `git branch rescue <hash>`, দেখে নিশ্চিত হয়ে তারপর।

**৩. `git gc --prune=now` চালানো।** Sticker-হীন জিনিস সত্যিই মুছে ফেলে।

## পাঁচ লাইনে সারাংশ

1. Git commit সহজে মোছে না, sticker সরায়।
2. `git reflog` বলে HEAD কোথায় কোথায় ছিল।
3. উদ্ধার: `git branch rescue <hash>`।
4. Detached HEAD-এ commit করলে branch দিন।
5. Commit না করা কাজ উদ্ধার হয় না।

## নিজেকে যাচাই করুন

**১. `git log` আর `git reflog`-এর পার্থক্য?**

::: details উত্তর
Log ইতিহাসের শিকল, সবার এক। Reflog আপনার HEAD-এর চলাফেরা, শুধু আপনার।
:::

**২. সহকর্মী force push দিয়ে আমার commit মুছেছে।**

::: details উত্তর
আপনার computer-এ commit আছে। `git reflog show origin/main`-এ আগের অবস্থার hash পাবেন।
:::

## হাতে-কলমে

`rebase -i` দিয়ে ভুল করে একটি commit `drop` করেছেন। শুধু সেটিই ফেরান।

::: details সমাধান
```bash
cd ~ && git init -q demo && cd demo
for f in a b c; do echo $f > $f.txt; git add . && git commit -qm "Add $f"; done
GIT_SEQUENCE_EDITOR="sed -i '1s/^pick/drop/'" git rebase -q -i HEAD~2
ls
lost=$(git reflog --format='%h %gs' | grep 'commit: Add b' | cut -d' ' -f1)
git cherry-pick $lost > /dev/null
ls
```

```text [আউটপুট]
a.txt
c.txt
a.txt
b.txt
c.txt
```
`cherry-pick` একটি commit তুলে আনে, [এই অধ্যায়ে](./cherry-pick-bisect) বিস্তারিত।
:::

## রিভিশন

- বংশতালিকা আর CCTV কোনটি কী?
- কোন কাজ কখনোই উদ্ধার হয় না?
- উদ্ধারে প্রথম নিরাপদ কমান্ড কোনটি?
