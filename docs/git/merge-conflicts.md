# ৭. Merge Conflict মেটানো

> **এই অধ্যায় শেষে পারবেন:** Conflict দেখে ভয় না পেয়ে তিন ধাপে মেটাতে, আর আগে থেকে কমিয়ে রাখতে।
>
> **আগে জানা দরকার:** [Branch ও Merge](./branching-merging)

## গল্প দিয়ে শুরু

রিনা আর করিম একই রেসিপি ঠিক করছে। রিনা লিখল "লবণ ১ চামচ", করিম একই জায়গায় লিখল "লবণ ২ চামচ"। কোনটি ঠিক? সফটওয়্যার জানে না, জানার কথাও নয়। সে শুধু থেমে বলে: "**এখানে মানুষের সিদ্ধান্ত লাগবে।**" এটুকুই conflict। কিছু ভাঙেনি, কেউ দোষ করেনি।

## সহজ করে ভাবুন: কখন হয়, কখন হয় না

| দুজনে যা করল | ফল |
| --- | --- |
| আলাদা ফাইল | নিজে মেলে |
| একই ফাইল, দূরের লাইন | নিজে মেলে |
| **একই বা পাশাপাশি লাইন**, আলাদা বদল | conflict |
| একজন বদলাল, একজন ফাইলটি মুছল | conflict |
| দুজনে হুবহু একই বদল | নিজে মেলে |

## টার্মিনালে দেখি

### ১. ইচ্ছা করে বাধানো

```bash
git init -q recipe && cd recipe
printf 'Rice 2 cup\nSalt 1 spoon\nWater 4 cup\n' > khichuri.txt
git add . && git commit -qm "Add khichuri"

git switch -qc karim
sed -i 's/Salt.*/Salt 2 spoon/' khichuri.txt
git commit -qam "More salt"

git switch -q main
sed -i 's/Salt.*/Salt half spoon/' khichuri.txt
git commit -qam "Less salt"

git merge karim
git status --short
```

```text [আউটপুট]
Auto-merging khichuri.txt
CONFLICT (content): Merge conflict in khichuri.txt
Automatic merge failed; fix conflicts and then commit the result.
UU khichuri.txt
```

### ২. ভেতরে কী লেখা

```bash
cat khichuri.txt
```

```text [আউটপুট]
Rice 2 cup
<<<<<<< HEAD
Salt half spoon
=======
Salt 2 spoon
>>>>>>> karim
Water 4 cup
```

```text
<<<<<<< HEAD          আমার দিক (যে branch-এ দাঁড়িয়ে আছি)
=======               মাঝের দেয়াল
>>>>>>> karim         ওদের দিক
```

### ৩. তিন ধাপে মেটানো

1. ফাইল খুলে **শেষ ফল যা হওয়া উচিত তা লিখুন**। একটি রাখা, দুটিই রাখা, বা একদম নতুন, সবই চলে। তিনটি চিহ্ন মুছুন।
2. `git add` মানে "এটি মিটেছে"।
3. `git commit`।

```bash
printf 'Rice 2 cup\nSalt 1 and a half spoon\nWater 4 cup\n' > khichuri.txt
grep -n '<<<<\|>>>>' khichuri.txt || echo "no markers left"
git add khichuri.txt
git commit -qm "Merge karim: settle on 1.5 spoons of salt"
git log --oneline --graph
```

```text [আউটপুট]
no markers left
*   eefe052 Merge karim: settle on 1.5 spoons of salt
|\
| * 0853fdd More salt
* | 27bbec4 Less salt
|/
* dc2a67e Add khichuri
```

VS Code-এ একই কাজ বোতামে: **Accept Current / Incoming / Both**। তবে বোতাম চাপার আগে দুই দিকই পড়ুন।

### ৪. বেরিয়ে আসা, আর পুরো ফাইল নেওয়া

```bash [চালাবেন না]
git merge --abort                    # merge-এর আগের অবস্থায় ফেরা
git checkout --ours   package-lock.json   # পুরো ফাইল আমারটা
git checkout --theirs package-lock.json   # পুরো ফাইল ওদেরটা
```

[Rebase](./rebase)-এর সময় `ours` আর `theirs` **উল্টে যায়**, কারণ তখন আপনার commit-গুলোই "ওদের" হয়ে নতুন করে বসছে।

### ৫. মূলটা কী ছিল? `zdiff3`

দুই দিক দেখেও না বুঝলে মাঝের **আসল লেখাটি** দরকার:

```bash
git config --global merge.conflictStyle zdiff3
git switch -qc rina HEAD~1
sed -i 's/Water.*/Water 5 cup/' khichuri.txt && git commit -qam "Softer"
git switch -q main
sed -i 's/Water.*/Water 3 cup/' khichuri.txt && git commit -qam "Drier"
git merge rina > /dev/null
sed -n '/<<<</,/>>>>/p' khichuri.txt
git merge --abort
```

```text [আউটপুট]
<<<<<<< HEAD
Salt 1 and a half spoon
Water 3 cup
||||||| 27bbec4
Salt half spoon
Water 4 cup
=======
Salt half spoon
Water 5 cup
>>>>>>> rina
```

`|||||||`-এর নিচে শুরুর লেখা। এখন বোঝা যায় কে কী **বদলাতে চেয়েছিল**। এই setting সবার রাখা উচিত।

### ৬. একই conflict বারবার?

```bash [চালাবেন না]
git config --global rerere.enabled true
```

**rerere** (reuse recorded resolution): একবার যেভাবে মেটালেন, একই conflict আবার এলে Git নিজেই তা বসায়। লম্বা branch বারবার rebase করলে দারুণ।

## বলুন তো, এটি কি conflict দেবে?

রিনা ৫ নম্বর লাইনে একটি ফাংশনের নাম বদলাল। করিম অন্য ফাইলে পুরোনো নামে সেই ফাংশন ডাকল।

::: details উত্তর দেখুন
না, Git চুপচাপ মিলিয়ে দেবে, আর **প্রোগ্রাম ভাঙবে**। Git লাইন মেলায়, অর্থ বোঝে না। তাই conflict না থাকলেও merge-এর পর test চালান।
:::

## সাধারণ ভুল

**১. চিহ্ন রেখে commit।** `<<<<<<<` কোডে রয়ে যায়। `git diff --check` ধরে দেয়।

**২. না পড়ে "Accept Current"।** সহকর্মীর এক দিনের কাজ নীরবে মুছে গেল। দুই দিকই বুঝে নিন, না বুঝলে **তাকে জিজ্ঞেস করুন**।

**৩. `package-lock.json` হাতে মেটানো।** একটি দিক নিয়ে আবার `npm install` চালান, নিজে ঠিক হবে।

## পাঁচ লাইনে সারাংশ

1. Conflict মানে Git আপনার সিদ্ধান্ত চায়, ভাঙেনি কিছু।
2. ফাইল ঠিক করো, `add`, `commit`।
3. ভয় পেলে `git merge --abort`।
4. `zdiff3` আসল লেখাও দেখায়।
5. ছোট branch, ঘন ঘন `main` মেলানো: কম conflict।

## নিজেকে যাচাই করুন

**১. কোন কোন ফাইলে conflict বাকি দেখব কীভাবে?**

::: details উত্তর
`git status`, বা `git diff --name-only --diff-filter=U`।
:::

**২. দুজনে একই ফাইলের দুই মাথায় বদল করলে?**

::: details উত্তর
নিজে মেলে, লাইনগুলো দূরে।
:::

## হাতে-কলমে

একজন ফাইল মুছল, অন্যজন বদলাল। Conflict বানান, আর ফাইলটি **রেখে** মেটান।

::: details সমাধান
```bash
echo "Tea" > drinks.txt && git add . && git commit -qm "Add drinks"
git switch -qc cleanup && git rm -q drinks.txt && git commit -qm "Drop drinks"
git switch -q main && echo "Coffee" >> drinks.txt && git commit -qam "Add coffee"
git merge cleanup
git add drinks.txt
git commit -qm "Merge cleanup, keep drinks"
cat drinks.txt
```

```text [আউটপুট]
CONFLICT (modify/delete): drinks.txt deleted in cleanup and modified in HEAD.  Version HEAD of drinks.txt left in tree.
Automatic merge failed; fix conflicts and then commit the result.
Tea
Coffee
```
মুছতে চাইলে `git add`-এর বদলে `git rm drinks.txt`।
:::

## রিভিশন

- কোন অবস্থায় conflict হয়, কোনটিতে হয় না?
- তিনটি চিহ্নের মানে কী?
- Conflict ছাড়াও merge-এর পর কেন test চালাবেন?
