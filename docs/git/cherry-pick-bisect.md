# ২১. গোয়েন্দাগিরি: Bisect, Blame ও Cherry-pick

> **এই অধ্যায় শেষে পারবেন:** হাজার commit-এর মধ্যে কোনটি bug এনেছে তা কয়েক ধাপে বের করতে, আর একটি commit অন্য branch-এ আনতে।
>
> **আগে জানা দরকার:** [ইতিহাস পড়া](./history), [Branch](./branching-merging)

## গল্প দিয়ে শুরু

গত মাসে চলত, আজ চলছে না। মাঝে ১০০০টি commit। একটি একটি করে দেখবেন? শব্দকোষে "মাছ" খুঁজতে প্রথম পাতা থেকে শুরু করেন না তো! মাঝখানে খোলেন, "আগে না পরে?", আবার মাঝখানে। ১০০০টি থেকে মাত্র **১০ ধাপে** উত্তর।

## সহজ করে ভাবুন: তিন গোয়েন্দা

| প্রশ্ন | কমান্ড |
| --- | --- |
| **কোন commit** ভাঙল? | `git bisect` |
| এই লাইন **কে, কখন, কেন** লিখল? | `git blame` |
| এই শব্দ **কবে এলো বা গেল**? | `git log -S` |

Bisect হলো [Binary Search](/dsa/searching-basic), commit-এর উপর।

## টার্মিনালে দেখি

### ১. অপরাধের জায়গা সাজানো

৩০টি commit, একটিতে চুপচাপ bug ঢুকেছে:

```bash
git init -q shop && cd shop
echo 'echo $((100 - 10))' > price.sh
git add . && git commit -qm "Add price" && git tag good-day
for n in $(seq 2 30); do
  [ $n = 19 ] && sed -i 's/100 - 10/100 + 10/' price.sh
  echo "note $n" >> notes.txt
  git add . && git commit -qm "Change $n"
done
sh price.sh
```

```text [আউটপুট]
110
```

৯০ হওয়ার কথা, হচ্ছে ১১০।

### ২. হাতে bisect

```bash
git bisect start HEAD good-day
sh price.sh
git bisect good
sh price.sh
git bisect bad
git bisect reset 2> /dev/null
```

```text [আউটপুট]
Bisecting: 14 revisions left to test after this (roughly 4 steps)
[be626a6297cf986925b2f165aa38944efb716db0] Change 15
90
Bisecting: 7 revisions left to test after this (roughly 3 steps)
[10ec1811c343e0393f0943ac66f3369620c272b4] Change 22
110
Bisecting: 3 revisions left to test after this (roughly 2 steps)
[9552e5ef0aa03c5baea2493ccafa84f1e90c0f9e] Change 18
```

Git মাঝখানে নিয়ে যায়, আপনি শুধু বলেন `good` না `bad`। শেষ হলে **`git bisect reset`**, নইলে পুরোনো commit-এই বসে থাকবেন।

### ৩. নিজে নিজে bisect

পরীক্ষাটি একটি কমান্ডে লেখা গেলে পুরোটাই Git করে। Exit code `0` = good, `1` = bad, `125` = এটি বাদ দাও (যেমন build হয় না):

```bash
git bisect start HEAD good-day > /dev/null
git bisect run sh -c '[ "$(sh price.sh)" = 90 ]' | grep -A 5 "^commit"
git bisect reset 2> /dev/null
```

```text [আউটপুট]
commit d1b508fdc124e5d0d950f0d70d13f7327e9f37e3
Author: Rina <rina@example.com>
Date:   Mon Jan 5 10:40:00 2026 +0600

    Change 19
```

২৯টি থেকে ৫ ধাপেই "Change 19"। এই জন্যই [ছোট commit](./best-practices) এত দামি: ধরা পড়া commit-এ ১০ লাইন থাকলে কারণ চোখের সামনে, ১০০০ লাইন থাকলে আবার খোঁজা।

### ৪. `blame`: লাইনটির গল্প

```bash
git blame price.sh
git blame -s -L 17,19 notes.txt
```

```text [আউটপুট]
d1b508fd (Rina 2026-01-05 10:40:00 +0600 1) echo $((100 + 10))
9552e5ef 17) note 18
d1b508fd 18) note 19
8b51664b 19) note 20
```

নামটি "দোষ", কাজটি **"কেন" খোঁজা**। Hash পেয়ে `git show <hash>` দিয়ে message পড়ুন। `-w` ফাঁকা জায়গার বদল বাদ দেয়, `-C` অন্য ফাইল থেকে আনা লাইনও ধরে।

### ৫. `log -S`: শব্দটি কবে এলো

```bash
git log --oneline -S "100 + 10"
git log --oneline -L 1,1:price.sh -s
```

```text [আউটপুট]
d1b508f Change 19
d1b508f Change 19
86cc100 Add price
```

`-S` দেখায় যেসব commit-এ শব্দটির **সংখ্যা** বদলেছে (এসেছে বা গেছে)। `-L` দেখায় ওই লাইনের পুরো জীবনী।

### ৬. Cherry-pick: একটি ফল তোলা

`main`-এ bug ঠিক হলো। পুরোনো `release/1.0` ব্যবহারকারীরাও সেটি চায়, কিন্তু বাকি নতুন জিনিস নয়:

```bash
git switch -qc release/1.0 HEAD~5
git switch -q main
echo "beta" > beta.txt && git add . && git commit -qm "Add beta page"
sed -i 's/100 + 10/100 - 10/' price.sh && git commit -qam "Fix discount sign"

git switch -q release/1.0
git cherry-pick -x main
sh price.sh
ls
git log -1 --format=%B
```

```text [আউটপুট]
[release/1.0 8941e6a] Fix discount sign
 Date: Mon Jan 5 11:17:00 2026 +0600
 1 file changed, 1 insertion(+), 1 deletion(-)
90
notes.txt
price.sh
Fix discount sign

(cherry picked from commit 19bdf66ed7b1be8d8b058cb0de5ea2c83bd2146b)
```

`beta.txt` আসেনি, শুধু ঠিক করাটি এসেছে। `-x` message-এ লিখে রাখে কোথা থেকে তোলা। এটি **কপি**, নতুন hash। একাধিক: `git cherry-pick A^..B` (A-সহ)। Conflict হলে মিটিয়ে `--continue`, না হলে `--abort`।

## বলুন তো, কত ধাপ?

১০০০টি commit-এর মধ্যে bug। Bisect-এ বেশি হলে কতবার test করতে হবে?

::: details উত্তর দেখুন
প্রায় ১০ বার, কারণ ২¹⁰ = ১০২৪। প্রতি ধাপে অর্ধেক বাদ। দশ লাখ হলেও মাত্র ২০ বার।
:::

## সাধারণ ভুল

**১. `bisect reset` ভুলে যাওয়া।** Detached HEAD-এ কাজ শুরু হয়ে যায়।

**২. `blame` দিয়ে মানুষকে দোষ দেওয়া।** শেষ যে ছুঁয়েছে (হয়তো শুধু format) সে-ই দেখায়।

**৩. অভ্যাসে cherry-pick।** একই বদল দুই hash-এ, পরে বিভ্রান্তি। পুরো branch দরকার হলে merge।

## পাঁচ লাইনে সারাংশ

1. Bisect প্রতি ধাপে অর্ধেক commit বাদ দেয়।
2. `bisect run` পুরোটা নিজে করে।
3. `blame` লাইনের, `log -S` শব্দের ইতিহাস।
4. Cherry-pick একটি commit কপি করে আনে।
5. ছোট commit হলে সব গোয়েন্দাগিরি সহজ।

## নিজেকে যাচাই করুন

**১. Bisect-এ একটি commit build-ই হয় না।**

::: details উত্তর
`git bisect skip`, বা script-এ `exit 125`।
:::

**২. পুরো project-এ বিশাল format commit আছে, blame শুধু সেটিই দেখায়।**

::: details উত্তর
তার hash `.git-blame-ignore-revs`-এ লিখে `git config blame.ignoreRevsFile .git-blame-ignore-revs`।
:::

## হাতে-কলমে

`notes.txt`-তে "note 12" কোন commit-এ এলো, দুই উপায়ে বের করুন।

::: details সমাধান
```bash
git switch -q main
git log --oneline -S "note 12" -- notes.txt
git blame -s notes.txt | grep "note 12"
```

```text [আউটপুট]
0e3033f Change 12
0e3033f9 11) note 12
```
:::

## রিভিশন

- Bisect কোন algorithm?
- `0`, `1`, `125`: কোনটির কী মানে?
- Merge না করে cherry-pick কখন?
