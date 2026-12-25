# ১৪. Pull Request ও Code Review

> **এই অধ্যায় শেষে পারবেন:** এমন PR দিতে যা দ্রুত review হয়, আর অন্যের PR ভদ্রভাবে, কাজের মতো করে দেখতে।
>
> **আগে জানা দরকার:** [Remote](./remote-repositories), [GitHub শুরু](./github-ssh)

## গল্প দিয়ে শুরু

রান্নাঘরে নতুন রাঁধুনি সরাসরি ক্রেতার টেবিলে খাবার পাঠায় না। আগে প্রধান রাঁধুনি এক চামচ চেখে দেখেন: "লবণ কম, আর ধনেপাতা দাও"। তারপর যায়। **Pull Request** হলো সেই চাখার টেবিল: "আমার branch তৈরি, দেখে মিলিয়ে নাও।"

## সহজ করে ভাবুন: PR-এর জীবন

```mermaid
graph TD
    B["branch"] --> C["commit ও push"]
    C --> P["PR খোলা"]
    P --> CI["CI: test, lint"]
    P --> R["Review"]
    R -- "বদল চাই" --> C
    CI --> M["Merge"]
    R -- "Approve" --> M
    M --> D["Branch মোছা"]
```

## টার্মিনালে দেখি

### ১. শুরু থেকে শেষ

```bash [চালাবেন না]
git switch main && git pull
git switch -c feature/search
# কাজ, commit...
git push -u origin feature/search
gh pr create --fill          # বা website-এর "Compare & pull request"
```

Review-তে বদল চাইলে **নতুন PR নয়**। একই branch-এ commit করে push দিন, PR নিজে নতুন হয়।

### ২. ভালো PR-এর লেখা

```markdown
## কী ও কেন
Search box যোগ হলো। আগে ৫০০ পণ্য থেকে হাতে খুঁজতে হতো।

## কীভাবে দেখবেন
1. `npm run dev`
2. ওপরের বাক্সে "চাল" লিখুন, ৩টি ফল আসবে

## খেয়াল রাখুন
Index বানানোর অংশটি (`search.js`) নতুন, সেখানে মনোযোগ চাই।

Closes #42
```

`Closes #42` থাকলে PR merge হতেই issue ৪২ নিজে বন্ধ হয় (default branch-এ merge হলে)।

### ৩. ছোট PR জেতে

| আকার | কী হয় |
| --- | --- |
| ৫০ লাইন | ১৫ মিনিটে ভালো review |
| ৩০০ লাইন | ঠিকঠাক, তবে সময় লাগে |
| ২০০০ লাইন | "LGTM" 👍, কেউ পড়েনি |

বড় কাজ ভাগ করুন: আগে refactor (আচরণ একই), পরে নতুন feature। শেষ হয়নি কিন্তু মতামত চান? **Draft PR** খুলুন।

### ৪. পাঠানোর আগে নিজে দেখুন

```bash
git init -q shop && cd shop
printf 'def total(xs):\n    return sum(xs)\n' > cart.py
git add . && git commit -qm "Add total"
git switch -qc feature/discount
printf 'def total(xs, off=0):\n    print("DEBUG", xs)\n    return sum(xs) - off\n' > cart.py
git commit -qam "Add discount"

git diff --stat main...
git diff main... | grep '^+'
```

```text [আউটপুট]
 cart.py | 5 +++--
 1 file changed, 3 insertions(+), 2 deletions(-)
+++ b/cart.py
+def total(xs, off=0):
+    print("DEBUG", xs)
+    return sum(xs) - off
```

`main...` (তিন ফোঁটা) দেখায় branch শুরুর পর **আপনি** কী বদলেছেন, PR পাতা ঠিক এটিই দেখায়। এখানে `DEBUG` লাইনটি চোখে পড়ল reviewer-এর আগেই।

### ৫. Review করা

- আগে **PR-এর লেখা** পড়ুন: কী সমস্যার সমাধান?
- খুঁজুন: ভুল logic, বাদ পড়া edge case, নিরাপত্তা, test আছে কি না
- খুঁজবেন না: ফাঁকা জায়গা, comma। ওটা linter-এর কাজ।
- মানুষ নয়, **কোড** নিয়ে বলুন, আর কারণ দিন

| এভাবে নয় | এভাবে |
| --- | --- |
| "এটা ভুল" | "`xs` খালি হলে এখানে error হবে, একটি test যোগ করবেন?" |
| "এমন কেন করলে?" | "Set নিলে খোঁজা দ্রুত হতো, list নেওয়ার কোনো কারণ আছে?" |
| ৪০টি মন্তব্য, সব সমান | "nit:" লিখে ছোটখাটো আলাদা করা |

ভালো কিছু দেখলে সেটিও লিখুন। কোড চালিয়ে দেখতে: `gh pr checkout 57`।

### ৬. Merge-এর তিন বোতাম

| বোতাম | `main`-এ কী আসে |
| --- | --- |
| Create a merge commit | সব commit + merge commit |
| **Squash and merge** | একটি commit |
| Rebase and merge | সব commit, সোজা লাইনে, নতুন hash |

বেশিরভাগ team squash নেয়: এক PR = এক commit, ফেরাতেও এক `revert`।

### ৭. CODEOWNERS আর template

`.github/CODEOWNERS`: কোন জায়গায় কার review লাগবে।

```text
*              @company/backend
/docs/         @company/writers
/payment/      @company/security
```

**শেষে যে নিয়ম মেলে সেটিই খাটে।** `.github/pull_request_template.md` রাখলে নতুন PR-এ সেই ছক আগে থেকেই বসে।

## বলুন তো, `main..feature` আর `main...feature`

Branch খোলার পর `main`-এ অন্য কেউ `help.txt` যোগ করেছে। `git diff main..feature` কি `help.txt` দেখাবে?

::: details উত্তর দেখুন
হ্যাঁ, দুই ফোঁটা দুই মাথার সরাসরি তুলনা, তাই মনে হবে আপনি `help.txt` **মুছেছেন**। তিন ফোঁটা মিলিত commit থেকে তুলনা করে, শুধু আপনার বদল দেখায়।
:::

## সাধারণ ভুল

**১. এক PR-এ তিন কাজ।** একটিতে আপত্তি থাকলে তিনটিই আটকায়।

**২. Review চলার মাঝে rebase করে force push।** Reviewer কী বদলাল বুঝতে পারেন না। Review চলাকালে নতুন commit দিন, শেষে squash।

**৩. মন্তব্যকে ব্যক্তিগত ভাবা।** কথা হচ্ছে কোড নিয়ে। ধন্যবাদ দিন, না মানলে কারণ লিখুন।

## পাঁচ লাইনে সারাংশ

1. PR মানে "দেখে মিলিয়ে নাও"।
2. কী, কেন, কীভাবে দেখবেন: তিনটিই লিখুন।
3. ছোট PR, দ্রুত ও ভালো review।
4. পাঠানোর আগে `git diff main...`।
5. কোড নিয়ে বলুন, মানুষ নিয়ে নয়।

## নিজেকে যাচাই করুন

**১. PR খোলার পর `main` এগিয়ে গেছে, conflict দেখাচ্ছে।**

::: details উত্তর
নিজের branch-এ `git fetch`, তারপর `git rebase origin/main` বা `git merge origin/main`, মেটান, push।
:::

**২. PR আর MR কি আলাদা?**

::: details উত্তর
একই জিনিস, GitLab-এ নাম Merge Request।
:::

## হাতে-কলমে

একটি branch-এ দুটি commit দিন, আর PR পাতা যা দেখাবে (commit তালিকা ও ফাইলের হিসাব) তা terminal-এ দেখুন।

::: details সমাধান
```bash
git switch -qc feature/tax main
echo "RATE = 0.15" > tax.py && git add . && git commit -qm "Add tax rate"
echo "# VAT" >> tax.py && git commit -qam "Explain tax rate"
git log --oneline main..
git diff --stat main...
```

```text [আউটপুট]
2d3a44f Explain tax rate
d41723d Add tax rate
 tax.py | 2 ++
 1 file changed, 2 insertions(+)
```
:::

## রিভিশন

- ভালো PR-এর লেখায় কোন তিন কথা থাকে?
- দুই ফোঁটা আর তিন ফোঁটার diff আলাদা কেন?
- Squash and merge-এর সুবিধা কী?
