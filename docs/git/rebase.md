# ১০. Rebase: ইতিহাস গোছানো

> **এই অধ্যায় শেষে পারবেন:** নিজের branch-এর এলোমেলো commit গুছিয়ে, `main`-এর মাথায় বসিয়ে, পরিষ্কার PR দিতে।
>
> **আগে জানা দরকার:** [Merge Conflict](./merge-conflicts), [ভালো Commit](./best-practices)

## গল্প দিয়ে শুরু

বই লেখার সময় লেখক খসড়ায় কাটাকাটি করেন, উল্টো পাতায় টুকে রাখেন। কিন্তু পাঠক পান পরিষ্কার বই, কাটাকাটির ইতিহাস নয়। আপনার `wip`, `fix typo`, `again` commit-গুলো খসড়া। Rebase হলো ছাপার আগের সম্পাদনা।

## সহজ করে ভাবুন: শিকড় তুলে নতুন জায়গায়

আপনি `main`-এর B থেকে branch শুরু করেছিলেন। এর মধ্যে `main` এগিয়ে গেছে E পর্যন্ত। **Rebase** আপনার commit-গুলো তুলে E-র পরে একে একে **নতুন করে** বসায়, যেন আপনি আজই শুরু করেছিলেন।

```text
আগে:   A - B - E          main        পরে:  A - B - E          main
            \                                        \
             C - D        feature                      C' - D'  feature
```

C' দেখতে C-র মতো, কিন্তু **নতুন commit, নতুন hash**। এই এক কথাতেই rebase-এর সব সুবিধা ও সব বিপদ।

## টার্মিনালে দেখি

### ১. `main`-এর মাথায় বসা

```bash
git init -q shop && cd shop
echo "a" > a.txt && git add . && git commit -qm "A"
echo "b" > b.txt && git add . && git commit -qm "B"
git switch -qc feature
echo "c" > c.txt && git add . && git commit -qm "C"
echo "d" > d.txt && git add . && git commit -qm "D"
git switch -q main && echo "e" > e.txt && git add . && git commit -qm "E"

git switch -q feature
git log --oneline --graph --all
git rebase -q main
echo "--- rebase-এর পরে"
git log --oneline --graph --all
```

```text [আউটপুট]
* 5bd1172 E
| * 6cf3424 D
| * f66c791 C
|/
* 24af0ba B
* 606df59 A
--- rebase-এর পরে
* edbf5f0 D
* 370876a C
* 5bd1172 E
* 24af0ba B
* 606df59 A
```

C আর D-র hash বদলে গেছে, দেখুন। ইতিহাস এখন এক সোজা লাইন।

### ২. Merge, না rebase?

| | Merge | Rebase |
| --- | --- | --- |
| ইতিহাস | যা ঘটেছে হুবহু | সোজা, পরিষ্কার |
| পুরোনো commit | অক্ষত | নতুন hash |
| Conflict | একবার | প্রতি commit-এ হতে পারে |
| ভাগ করা branch-এ | নিরাপদ | **বিপজ্জনক** |

::: danger সোনালি নিয়ম
যে commit **অন্য কেউ নামিয়ে কাজ করছে**, তা rebase করবেন না। তাদের কাছে পুরোনো C, আপনার কাছে C'। মেলাতে গেলে সব দুবার আসবে।
:::

নিজের PR branch-এ একা কাজ করলে rebase স্বচ্ছন্দে করুন।

### ৩. Conflict হলে

Rebase প্রতিটি commit-এ থামতে পারে। [Conflict](./merge-conflicts) মেটান, তারপর:

```bash [চালাবেন না]
git add ফাইল
git rebase --continue
git rebase --skip      # এই commit-টি আর লাগবে না
git rebase --abort     # সব আগের মতো
```

### ৪. Interactive: সম্পাদকের টেবিল

```bash
git switch -qc login main
echo "form" > login.txt && git add . && git commit -qm "Add login form"
echo "typo fix" >> login.txt && git commit -qam "fix typo"
echo "validation" >> login.txt && git commit -qam "wip"
git log --oneline main..
```

```text [আউটপুট]
e5ccef5 wip
2819ce2 fix typo
0149be4 Add login form
```

```bash [চালাবেন না]
git rebase -i main
```

Editor-এ একটি তালিকা খোলে, **পুরোনোটি উপরে** (log-এর উল্টো):

```text
pick   Add login form
fixup  fix typo
fixup  wip
```

| শব্দ | কাজ |
| --- | --- |
| `pick` | যেমন আছে রাখো |
| `reword` | message বদলাও |
| `squash` | উপরেরটির সাথে মেলাও, দুই message-ই দেখাও |
| `fixup` | মেলাও, এর message ফেলে দাও |
| `edit` | এখানে থামো, ভেতরে বদলাব |
| `drop` | বাদ |

লাইনের ক্রম বদলালে commit-এর ক্রমও বদলায়। Editor বন্ধ করলে কাজ শুরু। একই কাজ editor ছাড়া, script দিয়ে:

```bash
GIT_SEQUENCE_EDITOR="sed -i '2,\$s/^pick/fixup/'" git rebase -q -i main
git log --oneline main..
cat login.txt
```

```text [আউটপুট]
caa3b6a Add login form
form
typo fix
validation
```

তিনটি থেকে একটি, লেখা সব আছে।

### ৫. `--fixup`: আগেই বলে রাখা

Review-তে কেউ বলল প্রথম commit-এ ভুল আছে। ঠিক করে বলে দিন এটি কার সংশোধন:

```bash
echo "button" > button.txt && git add . && git commit -qm "Add button"
echo "label" >> login.txt && git add login.txt
git commit -q --fixup HEAD~1
git log --oneline main..
git rebase -q --autosquash main
echo "--- autosquash-এর পরে"
git log --oneline main..
```

```text [আউটপুট]
1c6ff1f fixup! Add login form
a84cdbd Add button
caa3b6a Add login form
--- autosquash-এর পরে
e5c536b Add button
7aafffe Add login form
```

### ৬. Push করার পরে

নিজের branch আগে push হয়ে থাকলে rebase-এর পর সাধারণ `push` মানবে না। তখন:

```bash [চালাবেন না]
git push --force-with-lease
```

`--force` চোখ বন্ধ করে চাপায়। `--force-with-lease` আগে দেখে, **আপনার শেষ দেখার পর** অন্য কেউ সেখানে কিছু রেখেছে কি না। রাখলে থামে।

## বলুন তো, `git rebase -i HEAD~3` তালিকার **প্রথম** লাইনে `squash` লিখলে?



::: details উত্তর দেখুন
Error: মেলানোর মতো উপরে কেউ নেই। `HEAD~3` মানে শেষ তিনটি commit টেবিলে, তার আগেরটি ভিত্তি। প্রথমটি `pick` বা `reword` হতে হবে।
:::

## সাধারণ ভুল

**১. `main` বা ভাগ করা branch rebase।** সোনালি নিয়ম ভাঙা। নিজের branch-কে `main`-এর উপর বসান, উল্টো নয়।

**২. Rebase-এর পর `git pull`।** পুরোনো commit আবার ফিরে এসে সব দুবার হয়। `push --force-with-lease` দিন।

**৩. বিশাল branch একবারে rebase।** প্রতিটি commit-এ conflict। আগে squash, তারপর rebase, অথবা merge।

## পাঁচ লাইনে সারাংশ

1. Rebase commit-গুলো নতুন জায়গায় নতুন করে লেখে।
2. Hash বদলায়, তাই ভাগ করা commit-এ নয়।
3. `rebase -i` দিয়ে squash, reword, drop, ক্রম বদল।
4. `--fixup` আর `--autosquash` review-র সেরা বন্ধু।
5. পরে `push --force-with-lease`।

## নিজেকে যাচাই করুন

**১. Rebase গোলমাল হয়ে গেছে, শেষও হয়ে গেছে। ফেরা যায়?**

::: details উত্তর
হ্যাঁ, `git reflog`-এ আগের অবস্থা আছে। শেষ হওয়ার ঠিক পরে `git reset --hard ORIG_HEAD`-ও চলে।
:::

**২. `git pull --rebase` কী করে?**

::: details উত্তর
নামিয়ে আনা commit-এর **উপরে** আপনার না-push করা commit বসায়, বাড়তি merge commit হয় না।
:::

## হাতে-কলমে

তিনটি commit থেকে মাঝেরটি বাদ দিন (`drop`)।

::: details সমাধান
```bash
cd ~ && git init -q demo && cd demo
for f in base one two three; do echo $f > $f.txt; git add . && git commit -qm "Add $f"; done
GIT_SEQUENCE_EDITOR="sed -i '2s/^pick/drop/'" git rebase -q -i HEAD~3
git log --oneline
ls
```

```text [আউটপুট]
00bd5c9 Add three
3ddc4e2 Add one
f78aa33 Add base
base.txt
one.txt
three.txt
```
নিজে করলে `git rebase -i HEAD~3` লিখে দ্বিতীয় লাইনে `pick`-এর জায়গায় `drop`।
:::

## রিভিশন

- C আর C' আলাদা কেন?
- সোনালি নিয়মটি কী?
- `--force` নয়, `--force-with-lease` কেন?
