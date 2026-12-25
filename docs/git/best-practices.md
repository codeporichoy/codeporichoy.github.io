# ৫. ভালো Commit লেখা

> **এই অধ্যায় শেষে পারবেন:** এমন commit দিতে, যা ছয় মাস পরে নিজে পড়ে বুঝবেন, আর একা ফেরানো যাবে।
>
> **আগে জানা দরকার:** [তিন ঘর](./staging), [ইতিহাস পড়া](./history)

## গল্প দিয়ে শুরু

দুটি project-এর ইতিহাস। প্রথমটি: `fix`, `update`, `asdf`, `final`, `final 2`। দ্বিতীয়টি: `Fix double charge when user clicks Pay twice`। রাত ১১টায় দাম দুবার কাটার bug খুঁজছেন। কোন project-এ কাজ করতে চান?

## সহজ করে ভাবুন: ভবিষ্যতের আপনাকে চিঠি

Commit message হলো ছয় মাস পরের **আপনাকে** লেখা চিঠি। কী বদলেছে তা diff-ই বলে। চিঠিতে লিখুন **কেন**।

```text
Fix double charge on slow networks          ← ৫০ অক্ষরের মধ্যে, আদেশের সুরে
                                            ← খালি লাইন
Users clicked Pay again while waiting,      ← কেন, আর অন্য কী ভেবেছিলেন
so we charged twice. Disable the button
until the server answers.

Closes #142                                 ← কোন issue
```

"আদেশের সুরে" মানে `Fix`, `Add`, `Remove`; `Fixed` বা `Adding` নয়। মিলিয়ে দেখুন: "If applied, this commit will ___"।

## টার্মিনালে দেখি

### ১. Atomic: এক commit, এক কাজ

পরীক্ষা: message-এ **"আর" (and)** লিখতে হচ্ছে? তাহলে দুটি commit।

```bash
git init -q shop && cd shop
printf 'price = 100\n' > shop.py
printf 'Wellcome\n' > README.md
git add . && git commit -qm "Start shop"

sed -i 's/Wellcome/Welcome/' README.md
echo 'discount = 10' >> shop.py

git add README.md && git commit -qm "Fix typo in README"
git add shop.py && git commit -qm "Add 10 taka discount"
git revert --no-edit HEAD > /dev/null
git log --oneline
cat README.md
```

```text [আউটপুট]
cf2b9cb Revert "Add 10 taka discount"
a0f6f59 Add 10 taka discount
3b4b1d0 Fix typo in README
7f40047 Start shop
Welcome
```

Discount বাদ গেল, বানান ঠিকই রইল। একসাথে commit করলে এটি সম্ভব হতো না।

### ২. শেষ commit শুধরানো

```bash
echo 'tax = 5' >> shop.py
git commit -qam "Add tex"
git commit --amend -m "Add tax"
git log --oneline -1
```

```text [আউটপুট]
[main 452c520] Add tax
 Date: Mon Jan 5 10:10:00 2026 +0600
 1 file changed, 1 insertion(+)
452c520 Add tax
```

একটি ফাইল ভুলে গেলে: `git add ফাইল && git commit --amend --no-edit`। Amend আসলে **নতুন commit** বানায়, তাই যা **push হয়ে গেছে** তাতে করবেন না।

### ৩. Conventional Commits

অনেক দল একটি নির্দিষ্ট ছক মানে, যাতে version আর changelog নিজে নিজে তৈরি হয়:

```text
type(scope): subject

feat(cart): add coupon field
fix(auth): reject expired tokens
docs: explain local setup
```

| type | কখন | Version-এ প্রভাব |
| --- | --- | --- |
| `feat` | নতুন সুবিধা | minor (1.2 → 1.3) |
| `fix` | bug ঠিক | patch (1.2.0 → 1.2.1) |
| `feat!` বা `BREAKING CHANGE:` | পুরোনো ব্যবহার ভাঙে | major (1 → 2) |
| `docs`, `style`, `refactor`, `test`, `perf`, `build`, `ci`, `chore` | নামেই পরিচয় | সাধারণত নেই |

এটি মানা বাধ্যতামূলক নয়, কিন্তু দল যা মানে তা-ই মানুন। না মানলে আটকাতে [commit-msg hook](./hooks)।

### ৪. Branch-এর নাম

`ধরন/issue-ছোট-বর্ণনা`, ছোট হাতে, মাঝে hyphen:

```text
feature/142-coupon-field
fix/login-redirect
docs/api-examples
```

`new`, `test2`, `rina-branch` থেকে কেউ কিছু বোঝে না।

### ৫. Commit-এর আগে ৩০ সেকেন্ড

1. `git status`: অচেনা ফাইল আছে?
2. `git diff --staged`: প্রতিটি লাইন আমার ইচ্ছায়?
3. Test চলে?
4. এক বাক্যে "কেন" বলা যায়?

## বলুন তো, কোন message-টি সবচেয়ে কাজের?

(ক) `Update user.py` (খ) `Fix bug` (গ) `Lock account after 5 failed logins` (ঘ) `Fixed the login thing and also some css`

::: details উত্তর দেখুন
(গ)। (ক) diff-এই দেখা যায়, (খ) কোন bug বলে না, (ঘ) দুটি কাজ, আর কোনোটিই পরিষ্কার নয়।
:::

## সাধারণ ভুল

**১. দিন শেষে এক বিশাল commit।** Review করা যায় না, আলাদা করে ফেরানো যায় না।

**২. "WIP" রেখে merge।** নিজের branch-এ চলে। Merge-এর আগে [squash](./rebase) করুন।

**৩. Push করা commit-এ `--amend`।** দলের সাথে ইতিহাস মেলে না। নতুন commit দিন।

## পাঁচ লাইনে সারাংশ

1. এক commit, এক কাজ।
2. প্রথম লাইন ছোট, আদেশের সুরে।
3. Body-তে "কেন", diff-এ তো "কী" আছেই।
4. `--amend` শুধু push না করা commit-এ।
5. Commit-এর আগে `git diff --staged`।

## নিজেকে যাচাই করুন

**১. Commit কত বড় হওয়া উচিত?**

::: details উত্তর
লাইন দিয়ে নয়, কাজ দিয়ে মাপুন: একা ফেরানো যায় ও এক বাক্যে বলা যায়।
:::

**২. Message বাংলায় লেখা যায়?**

::: details উত্তর
Git-এর আপত্তি নেই। দলে যে ভাষা সবাই পড়ে সেটি নিন। Open source-এ ইংরেজি।
:::

## হাতে-কলমে

`git add` করতে ভুলে যাওয়া একটি ফাইল আগের commit-এ ঢোকান, message না বদলে।

::: details সমাধান
```bash
echo 'def pay(): ...' > pay.py
echo 'import pay' >> shop.py
git commit -qam "Add payment"
git add pay.py
git commit -q --amend --no-edit
git show --stat --format=%s
```

```text [আউটপুট]
Add payment

 pay.py  | 1 +
 shop.py | 1 +
 2 files changed, 2 insertions(+)
```
:::

## রিভিশন

- "আর" পরীক্ষাটি কী?
- ভালো message-এর body-তে কী থাকে?
- `feat`, `fix`, `feat!` কোন version বাড়ায়?
