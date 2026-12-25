# ৬. Branch ও Merge

> **এই অধ্যায় শেষে পারবেন:** মূল কোড না ছুঁয়ে আলাদা branch-এ কাজ করতে, আর শেষে নিরাপদে মিলিয়ে দিতে।
>
> **আগে জানা দরকার:** [ভালো Commit](./best-practices)

## গল্প দিয়ে শুরু

দোকান খোলা, ক্রেতা ভর্তি। এর মধ্যেই সাজসজ্জা বদলাতে চান। দোকানের ভেতরেই ভাঙচুর শুরু করবেন? না। পেছনের ঘরে নতুন তাক বানাবেন, পরীক্ষা করবেন, তারপর এক রাতে বসিয়ে দেবেন। ভালো না লাগলে পেছনের ঘরেই ফেলে দেবেন, **দোকান জানবেও না**।

## সহজ করে ভাবুন: Branch হলো একটি চলন্ত sticker

অনেকে ভাবেন branch মানে সব ফাইলের কপি। না! Branch শুধু একটি **নাম লেখা sticker**, একটি commit-এর গায়ে লাগানো। নতুন commit দিলে sticker এক ঘর এগোয়। তাই branch বানানো চোখের পলকের কাজ।

`HEAD` হলো আরেকটি sticker: "**আমি এখন এখানে**"।

```mermaid
gitGraph
    commit id: "A"
    commit id: "B"
    branch feature
    commit id: "C"
    commit id: "D"
    checkout main
    commit id: "E"
    merge feature
```

## টার্মিনালে দেখি

### ১. বানানো, যাওয়া, দেখা

```bash
git init -q shop && cd shop
echo "Rice" > list.txt
git add . && git commit -qm "Start list"

git switch -c feature/dal
echo "Dal" >> list.txt
git commit -qam "Add dal"
git branch
cat list.txt

git switch main
cat list.txt
```

```text [আউটপুট]
Switched to a new branch 'feature/dal'
* feature/dal
  main
Rice
Dal
Switched to branch 'main'
Rice
```

`main`-এ ফিরতেই ডাল উধাও, `feature/dal`-এ গেলে আবার আসবে। Git আপনার folder-এর ফাইলই বদলে দেয়।

`git switch -c` = বানাও ও যাও। পুরোনো লেখায় দেখবেন `git checkout -b`, একই কাজ। `checkout` অনেক রকম কাজ করত বলে ২০১৯-এ তা ভেঙে `switch` (branch) আর `restore` (ফাইল) হয়েছে।

### ২. Fast-forward: শুধু sticker এগোনো

`main`-এ এর মধ্যে নতুন কিছু হয়নি, তাই মেলানোর কিছুই নেই:

```bash
git merge feature/dal
git log --oneline --graph
```

```text [আউটপুট]
Updating 94e8981..0d367b3
Fast-forward
 list.txt | 1 +
 1 file changed, 1 insertion(+)
* 0d367b3 Add dal
* 94e8981 Start list
```

### ৩. Three-way: দুই পথ মেলানো

এবার দুই দিকেই কাজ হয়েছে:

```bash
git switch -qc feature/fruit
echo "Mango" > fruit.txt
git add . && git commit -qm "Add fruit list"

git switch -q main
echo "Shop opens at 9" > README.md
git add . && git commit -qm "Add opening hours"

git merge --no-edit feature/fruit
git log --oneline --graph
```

```text [আউটপুট]
Merge made by the 'ort' strategy.
 fruit.txt | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 fruit.txt
*   422c05f Merge branch 'feature/fruit'
|\
| * 92be1d4 Add fruit list
* | c41b5e2 Add opening hours
|/
* 0d367b3 Add dal
* 94e8981 Start list
```

Git তিনটি জিনিস দেখে: দুই মাথা, আর তাদের **শেষ মিলিত commit** (merge base)। যে পাশে বদল হয়েছে সেটি নেয়। দুপাশে **একই জায়গা** বদলালে তবেই [conflict](./merge-conflicts)। ফল হলো একটি merge commit, যার **দুটি বাবা**।

### ৪. Merge-এর তিন রূপ

| রূপ | ইতিহাস | কখন |
| --- | --- | --- |
| `git merge` | সুযোগ পেলে fast-forward | নিজের ছোট কাজ |
| `git merge --no-ff` | সবসময় merge commit | "এই feature কখন এলো" দেখতে চাইলে |
| `git merge --squash` | সব মিলে **একটি** সাধারণ commit | এলোমেলো WIP commit-ওয়ালা branch |

```bash
git switch -qc feature/veg
echo "Potato" > veg.txt && git add . && git commit -qm "wip"
echo "Onion" >> veg.txt && git commit -qam "wip 2"
git switch -q main
git merge --squash feature/veg
git commit -qm "Add vegetable list"
git log --oneline -3
```

```text [আউটপুট]
Updating 422c05f..dac4cfd
Fast-forward
Squash commit -- not updating HEAD
 veg.txt | 2 ++
 1 file changed, 2 insertions(+)
 create mode 100644 veg.txt
26904c0 Add vegetable list
422c05f Merge branch 'feature/fruit'
c41b5e2 Add opening hours
```

### ৫. কাজ শেষে পরিষ্কার

```bash
git branch --merged
git branch -d feature/dal feature/fruit
git branch -d feature/veg
git branch -D feature/veg
```

```text [আউটপুট]
  feature/dal
  feature/fruit
* main
Deleted branch feature/dal (was 0d367b3).
Deleted branch feature/fruit (was 92be1d4).
error: the branch 'feature/veg' is not fully merged
hint: If you are sure you want to delete it, run 'git branch -D feature/veg'
hint: Disable this message with "git config set advice.forceDeleteBranch false"
Deleted branch feature/veg (was dac4cfd).
```

`-d` নিরাপদ: না-মেলানো branch মোছে না। Squash করলে Git বোঝে না যে কাজটি এসে গেছে, তাই আপত্তি করল। নিশ্চিত হলে `-D`। Branch মোছা মানে sticker তোলা, commit সাথে সাথে মোছে না ([reflog](./reflog)-এ কিছুদিন থাকে)।

## বলুন তো, কোন commit-গুলো `main`-এ থাকবে?

`main`-এ A, B। সেখান থেকে `x` branch-এ C, D। তারপর `main`-এ ফিরে `x` থেকে `y` branch বানিয়ে E। এখন `git switch main && git merge y`।

::: details উত্তর দেখুন
A, B, C, D, E। `y` বানানো হয়েছিল `x`-এর মাথা থেকে, তাই তার পেছনে C, D-ও আছে। Branch আনে তার **পুরো পূর্বপুরুষ**, শুধু নিজের commit নয়। নতুন branch বানানোর আগে তাই দেখে নিন কোথায় দাঁড়িয়ে আছেন, বা বলে দিন: `git switch -c y main`।
:::

## সাধারণ ভুল

**১. ভুল branch-এ commit।** এখনো push না হলে: `git switch -c ঠিক-branch` (commit সাথে যাবে), তারপর `main`-কে এক ঘর পেছান। বিস্তারিত [ভুল ফেরানো](./undoing-cleaning)।

**২. মাসের পর মাস এক branch।** যত দেরি, conflict তত বড়। ছোট branch, দ্রুত merge।

**৩. Commit না করে branch বদলানো।** Git পারলে বদলগুলো **সাথে নিয়ে যায়**, না পারলে থামায়। আগে commit বা [stash](./stash-worktree)।

## পাঁচ লাইনে সারাংশ

1. Branch একটি commit-এর গায়ে লাগানো sticker।
2. `git switch -c নাম` বানায় ও নিয়ে যায়।
3. এক দিকেই কাজ হলে fast-forward, দুদিকে হলে merge commit।
4. `--squash` অনেক commit-কে একটি করে।
5. Merge শেষে `git branch -d`।

## নিজেকে যাচাই করুন

**১. ১০০টি branch-এ কি repository ১০০ গুণ বড় হয়?**

::: details উত্তর
না। প্রতিটি branch শুধু একটি hash লেখা ছোট নাম।
:::

**২. Merge চলছে, মাঝপথে বাতিল করতে চাই।**

::: details উত্তর
`git merge --abort`।
:::

## হাতে-কলমে

`main` থেকে `feature/a` ও `feature/b` বানান, দুটিতে আলাদা ফাইল। দুটিকেই `--no-ff` দিয়ে merge করে graph দেখুন।

::: details সমাধান
```bash
for name in a b; do
  git switch -qc feature/$name main
  echo "$name" > $name.txt
  git add . && git commit -qm "Add $name"
done
git switch -q main
git merge -q --no-ff --no-edit feature/a
git merge -q --no-ff --no-edit feature/b
git log --oneline --graph -5
```

```text [আউটপুট]
*   68bbe11 Merge branch 'feature/b'
|\
| * 7af5050 Add b
* |   c03032c Merge branch 'feature/a'
|\ \
| |/
|/|
| * c72c423 Add a
|/
* 26904c0 Add vegetable list
```
:::

## রিভিশন

- Sticker-এর তুলনায় branch আর HEAD কী?
- কখন fast-forward হয়, কখন হয় না?
- `-d` আর `-D`-এর পার্থক্য?
