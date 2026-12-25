# ৮. ভুল ফেরানো: restore, reset, revert

> **এই অধ্যায় শেষে পারবেন:** ভুলের ধরন দেখে ঠিক কমান্ডটি বাছতে, কাজ না হারিয়ে।
>
> **আগে জানা দরকার:** [তিন ঘর](./staging), [Branch](./branching-merging)

## গল্প দিয়ে শুরু

তিনটি ভুল, এক দিনে। সকালে একটি ফাইল উল্টাপাল্টা করলেন, commit হয়নি। দুপুরে ভুল ফাইলসহ commit দিলেন, push হয়নি। বিকেলে দেখলেন গতকালের **push করা** commit-এ bug, সবাই নামিয়ে ফেলেছে। তিনটির ওষুধ তিনটি, আর ভুল ওষুধে রোগ বাড়ে।

## সহজ করে ভাবুন: পেন্সিল, কলম, ছাপা বই

- **Commit হয়নি:** পেন্সিলের লেখা, মুছে ফেলুন → `restore`
- **Commit হয়েছে, push হয়নি:** নিজের খাতার কলমের লেখা, পাতা ছিঁড়তে পারেন → `reset`
- **Push হয়ে গেছে:** ছাপা বই সবার হাতে, পাতা ছেঁড়া যায় না। **সংশোধনী** ছাপান → `revert`

```mermaid
graph TD
    Q{"Commit হয়েছে?"} -- "না" --> A["git restore"]
    Q -- "হ্যাঁ" --> P{"Push হয়েছে?"}
    P -- "না" --> B["git reset / --amend"]
    P -- "হ্যাঁ" --> C["git revert"]
```

## টার্মিনালে দেখি

### ১. Commit হয়নি: `restore`

```bash
git init -q shop && cd shop
echo "price=100" > app.conf && git add . && git commit -qm "Add config"
echo "price=250" > app.conf && git commit -qam "Raise price"

echo "oops" > app.conf
git restore app.conf
cat app.conf
git restore --source=HEAD~1 app.conf
cat app.conf
git restore app.conf
```

```text [আউটপুট]
price=250
price=100
```

`--source` দিয়ে যেকোনো পুরোনো commit থেকে **একটি ফাইল** আনা যায়। মনে রাখুন, commit না করা লেখা `restore` করলে আর ফেরে না।

### ২. Commit হয়েছে, push হয়নি: `reset`

`reset` branch-এর sticker পেছনে সরায়। তিন মাত্রা, তিন ঘরের হিসাবে:

| | Commit | মঞ্চ | বাড়ি (ফাইল) |
| --- | --- | --- | --- |
| `--soft` | পেছায় | থাকে | থাকে |
| `--mixed` (নিজে থেকে) | পেছায় | খালি | থাকে |
| `--hard` | পেছায় | খালি | **মুছে যায়** |

```bash
echo "debug=on" >> app.conf && git commit -qam "Turn on debug"
git reset --soft HEAD~1
git status --short
git reset -q
git status --short
git reset --hard HEAD
git status --short
```

```text [আউটপুট]
M  app.conf
 M app.conf
HEAD is now at 1145b5c Raise price
```

প্রথমে বদলটি মঞ্চে, তারপর বাড়িতে, শেষে উধাও। **`--hard` লেখার আগে একবার `git status`।**

সবচেয়ে কাজের ব্যবহার, শেষ তিনটি এলোমেলো commit এক করা: `git reset --soft HEAD~3 && git commit`।

### ৩. ভুল branch-এ commit

```bash
echo "coupon=yes" >> app.conf && git commit -qam "Add coupon"
git branch feature/coupon
git reset -q --hard HEAD~1
git log --oneline
git log --oneline feature/coupon
```

```text [আউটপুট]
1145b5c Raise price
acfd127 Add config
7dd79a8 Add coupon
1145b5c Raise price
acfd127 Add config
```

`main` আগের জায়গায়, commit-টি এখন নিজের branch-এ।

### ৪. Push হয়ে গেছে: `revert`

```bash
echo "phone=017" >> app.conf && git commit -qam "Add phone"
git revert --no-edit HEAD
git log --oneline
```

```text [আউটপুট]
[main 727a8ec] Revert "Add phone"
 Date: Mon Jan 5 10:21:00 2026 +0600
 1 file changed, 1 deletion(-)
727a8ec Revert "Add phone"
62e7ab1 Add phone
1145b5c Raise price
acfd127 Add config
```

পুরোনো commit রইল, তার **উল্টো** একটি নতুন commit এলো। কারও ইতিহাস ভাঙল না। [Merge](./branching-merging) commit ফেরাতে বলতে হয় কোন বাবার দিক রাখব: `git revert -m 1 <hash>`।

### ৫. অচেনা ফাইল ঝাড়া: `clean`

```bash
mkdir build && touch build/out.js notes.tmp
git clean -nd
git clean -fdq
ls
```

```text [আউটপুট]
Would remove build/
Would remove notes.tmp
app.conf
```

`-n` (dry run) **সবসময় আগে**। Untracked ফাইল Git কখনো চেনেনি, তাই একবার মুছলে Git-ও ফেরাতে পারে না। `-x` দিলে ignore করা ফাইলও যায়, `.env`-ও!

### ৬. এক নজরে

| অবস্থা | কমান্ড |
| --- | --- |
| ফাইলের বদল বাতিল | `git restore ফাইল` |
| মঞ্চ থেকে নামাও | `git restore --staged ফাইল` |
| শেষ message ঠিক | `git commit --amend` |
| শেষ commit খুলে আবার করি | `git reset --soft HEAD~1` |
| Push করা commit বাতিল | `git revert <hash>` |
| ভুল করে `--hard` | [`git reflog`](./reflog) |

## বলুন তো, এখন `a.txt`-তে কী আছে?

```bash
echo "v1" > a.txt && git add . && git commit -qm "v1"
echo "v2" > a.txt && git commit -qam "v2"
echo "v3" > a.txt
git reset -q --soft HEAD~1
cat a.txt
git show :a.txt
```

::: details উত্তর দেখুন
```text [আউটপুট]
v3
v2
```

ফাইলে `v3`, কারণ `--soft` ফাইল ছোঁয় না। আর মঞ্চে `v2` (`:a.txt` মানে মঞ্চের কপি): commit খুলে গেছে, কিন্তু তার জিনিস মঞ্চেই রয়ে গেছে।
:::

## সাধারণ ভুল

**১. Push করা commit-এ `reset`, তারপর `push --force`।** সহকর্মীর ইতিহাস ভাঙে, তাঁর কাজও মুছতে পারে। `revert` নিন।

**২. `reset --hard` দিয়ে "একটু পরিষ্কার"।** Commit না করা সব কাজ শেষ। আগে `git stash`।

**৩. `clean -fdx` অভ্যাসে।** `.env` আর local database-ও মুছে যায়।

## পাঁচ লাইনে সারাংশ

1. Commit হয়নি: `restore`।
2. Push হয়নি: `reset` বা `--amend`।
3. Push হয়েছে: `revert`।
4. `--soft` মঞ্চে রাখে, `--mixed` বাড়িতে, `--hard` মুছে দেয়।
5. `clean`-এর আগে সবসময় `-n`।

## নিজেকে যাচাই করুন

**১. `revert`-কে আবার `revert` করলে?**

::: details উত্তর
প্রথম বদলটি ফিরে আসে। পুরো ঠিক আছে।
:::

**২. `git reset ফাইল` কী করে?**

::: details উত্তর
শুধু মঞ্চ থেকে নামায়, `git restore --staged`-এর পুরোনো রূপ।
:::

## হাতে-কলমে

শেষ দুটি commit মিলিয়ে একটি বানান, ফাইল না হারিয়ে।

::: details সমাধান
```bash
cd ~ && git init -q demo && cd demo
for n in 1 2 3; do echo "$n" >> n.txt; git add . && git commit -qm "step $n"; done
git reset --soft HEAD~2
git commit -qm "Add steps 2 and 3"
git log --oneline
cat n.txt
```

```text [আউটপুট]
f7c4560 Add steps 2 and 3
9c97cd1 step 1
1
2
3
```
:::

## রিভিশন

- পেন্সিল, কলম, ছাপা বই, কোনটির ওষুধ কী?
- তিন রকম reset তিন ঘরে কী করে?
- `clean -n` কেন আগে?
