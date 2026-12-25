# ১৭. Tag, Version ও Release

> **এই অধ্যায় শেষে পারবেন:** নির্দিষ্ট মুহূর্তে স্থায়ী নাম দিতে, ঠিক version নম্বর বাছতে, আর GitHub Release বানাতে।
>
> **আগে জানা দরকার:** [Remote](./remote-repositories), [ভালো Commit](./best-practices)

## গল্প দিয়ে শুরু

ক্রেতা বলল, "আমার app-এ সমস্যা"। "কোন version?" "ওই যে গত মাসের…"। ৩০০টি commit-এর মধ্যে কোনটি? বইয়ে যেমন লেখা থাকে "দ্বিতীয় সংস্করণ, ২০২৬", software-এরও সেই ছাপ দরকার। তাতে ঠিক সেই কোড এক কমান্ডে খুলে দেখা যায়।

## সহজ করে ভাবুন: Branch হাঁটে, tag দাঁড়িয়ে থাকে

Branch হলো চলন্ত sticker, প্রতি commit-এ এগোয়। Tag হলো **সিমেন্টে গাঁথা ফলক**: "এখানে v1.0.0 ছাপা হয়েছিল"।

## টার্মিনালে দেখি

### ১. Tag দেওয়া

```bash
git init -q app && cd app
echo "hello" > app.txt && git add . && git commit -qm "feat: say hello"
git tag -a v1.0.0 -m "First public release"
echo "hello!" > app.txt && git commit -qam "fix: add missing mark"
git tag -a v1.0.1 -m "Fix greeting"
git tag -n
git show v1.0.0 --stat | head -8
```

```text [আউটপুট]
v1.0.0          First public release
v1.0.1          Fix greeting
tag v1.0.0
Tagger: Rina <rina@example.com>
Date:   Mon Jan 5 10:04:00 2026 +0600

First public release

commit de6bc2291616e3aeddeed0da8fe1bee71bda3f5b
Author: Rina <rina@example.com>
```

| | Annotated (`-a`) | Lightweight |
| --- | --- | --- |
| ভেতরে | কে, কখন, message | শুধু নাম |
| কখন | **release** | নিজের সাময়িক দাগ |

### ২. Tag নিজে push হয় না!

```bash
git init -q --bare ../server.git && git remote add origin ../server.git
git push -q -u origin main
git ls-remote --tags origin | wc -l
git push -q origin v1.0.0 v1.0.1
git ls-remote --tags origin | grep -v '\^{}' | wc -l
```

```text [আউটপুট]
0
2
```

সব annotated tag commit-এর সাথে পাঠাতে: `git push --follow-tags`।

### ৩. SemVer: তিন সংখ্যার ভাষা

`MAJOR.MINOR.PATCH`, যেমন `2.4.1`:

| বাড়ান | কখন | উদাহরণ |
| --- | --- | --- |
| **MAJOR** | পুরোনো ব্যবহারকারীর কোড **ভাঙবে** | `2.4.1` → `3.0.0` |
| **MINOR** | নতুন সুবিধা, পুরোনো ঠিক আছে | `2.4.1` → `2.5.0` |
| **PATCH** | শুধু bug ঠিক | `2.4.1` → `2.4.2` |

বড়টি বাড়লে ডানেরগুলো শূন্য। `0.x` মানে "এখনো বদলাতে পারে"। পরীক্ষামূলক: `3.0.0-beta.1`।

### ৪. কোন version-এ দাঁড়িয়ে আছি?

```bash
echo "bye" > bye.txt && git add . && git commit -qm "feat: say goodbye"
git describe
git log --oneline v1.0.1..
```

```text [আউটপুট]
v1.0.1-1-g26b49cb
26b49cb feat: say goodbye
```

`v1.0.1-1-g…` মানে v1.0.1-এর পরে ১টি commit, `g`-এর পরের অংশ hash। নতুন `feat` আছে, তাই পরের version **1.1.0**।

### ৫. পুরোনো version খুলে দেখা

```bash
git switch --detach -q v1.0.0
cat app.txt
git switch -q main
```

```text [আউটপুট]
hello
```

পুরোনো version-এ bug ঠিক করতে: `git switch -c fix/1.0.x v1.0.1`।

### ৬. GitHub Release

Tag-এর উপর সুন্দর মোড়ক: কী বদলাল, সাথে নামানোর ফাইল।

```bash [চালাবেন না]
gh release create v1.1.0 --generate-notes
gh release create v1.1.0 app.zip --title "v1.1.0" --notes-file CHANGELOG.md
```

`--generate-notes` PR-গুলোর নাম থেকে তালিকা বানায়। আর commit [Conventional](./best-practices) হলে version বাড়ানো আর changelog দুটিই নিজে হতে পারে: `release-please`, `semantic-release`, `changesets`।

মানুষের পড়ার মতো `CHANGELOG.md`:

```markdown
## [1.1.0] - 2026-01-05
### Added
- বিদায়ের বার্তা

## [1.0.1] - 2026-01-04
### Fixed
- শুভেচ্ছার শেষে চিহ্ন ছিল না
```

## বলুন তো, পরের version কত?

এখন `1.4.2`। এর পরে এলো: একটি bug ঠিক, একটি নতুন feature, আর `login()`-এর একটি বাধ্যতামূলক নতুন parameter।

::: details উত্তর দেখুন
`2.0.0`। বাধ্যতামূলক parameter পুরোনো কোড ভাঙে, আর **সবচেয়ে বড় বদলটিই** সংখ্যা ঠিক করে।
:::

## সাধারণ ভুল

**১. Push করা tag সরানো।** কারও কাছে `v1.0.0` এক রকম, কারও কাছে অন্য। ভুল হলে `v1.0.1` দিন।

**২. Breaking change-কে MINOR বলা।** যারা নিজে থেকে update নেয়, সবার app ভাঙে।

**৩. `v1.0` আর `1.0.0` মিশিয়ে লেখা।** Script গুলিয়ে যায়। শুরু থেকেই `vX.Y.Z`।

## পাঁচ লাইনে সারাংশ

1. Tag হলো এক commit-এর স্থায়ী নাম।
2. Release-এ `git tag -a`।
3. Tag আলাদা করে push করতে হয়।
4. ভাঙে: MAJOR, নতুন: MINOR, ঠিক: PATCH।
5. Push করা tag আর সরাবেন না।

## নিজেকে যাচাই করুন

**১. `git push`-এর পরেও GitHub-এ tag নেই কেন?**

::: details উত্তর
Tag নিজে যায় না। `git push origin v1.0.0` বা `--follow-tags`।
:::

**২. ভুল tag, এখনো push হয়নি।**

::: details উত্তর
`git tag -d v1.0.0`, আবার ঠিক জায়গায় দিন।
:::

## হাতে-কলমে

`v1.1.0` tag দিন, আর `v1.0.0` থেকে `v1.1.0` পর্যন্ত কী কী হলো তার তালিকা বানান।

::: details সমাধান
```bash
git tag -a v1.1.0 -m "Say goodbye too"
git log --format="- %s" v1.0.0..v1.1.0
git describe
```

```text [আউটপুট]
- feat: say goodbye
- fix: add missing mark
v1.1.0
```
:::

## রিভিশন

- Branch আর tag-এর পার্থক্য এক কথায়?
- তিন সংখ্যার কোনটি কখন বাড়ে?
- `git describe`-এর ফল কীভাবে পড়বেন?
