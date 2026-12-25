# ৩. ইতিহাস পড়া: log, diff, show, blame

> **এই অধ্যায় শেষে পারবেন:** "এই লাইন কে, কবে, কেন বদলেছে?" প্রশ্নের উত্তর এক মিনিটে বের করতে।
>
> **আগে জানা দরকার:** [তিন ঘর](./staging)

## গল্প দিয়ে শুরু

রাত ১১টা, checkout পাতা ভাঙা। কাল ঠিক ছিল। কোডে একটি অদ্ভুত লাইন: `if total > 500: fee = 0`। কে লিখেছে? কেন ৫০০? মুছলে কী হবে? Git জানে। ইতিহাস পড়তে জানলে অপরাধী নয়, **কারণ** খুঁজে পাবেন।

## সহজ করে ভাবুন: গোয়েন্দার হাতিয়ার

| প্রশ্ন | হাতিয়ার |
| --- | --- |
| কী কী ঘটেছে? | `git log` |
| ওই ঘটনায় ঠিক কী হলো? | `git show` |
| দুই সময়ের পার্থক্য? | `git diff` |
| এই লাইন কার? | `git blame` |
| এই লেখাটি কবে এলো বা গেল? | `git log -S` |

## টার্মিনালে দেখি

### ১. ঘটনাস্থল সাজাই

```bash
git init -q shop && cd shop
printf 'def total(items):\n    return sum(items)\n' > cart.py
git add . && git commit -qm "Add cart total"
printf '\ndef fee(total):\n    return 60\n' >> cart.py
git commit -qam "Charge delivery fee"
sed -i 's/    return 60/    if total > 500:\n        return 0\n    return 60/' cart.py
git -c user.name=Karim -c user.email=karim@example.com commit -qam "Free delivery over 500" -m "Marketing asked for this during the Eid sale."
echo "# Shop" > README.md
git add . && git commit -qm "Add README"
```

### ২. `log`: ঘটনার তালিকা

```bash
git log --oneline
git log -1 --stat
git log --author=Karim --format="%h | %an | %ad | %s" --date=short
```

```text [আউটপুট]
bc02c92 Add README
fa76228 Free delivery over 500
58ae024 Charge delivery fee
fe121aa Add cart total
commit bc02c9288181fe1f108da4d1c452852e322d4d08
Author: Rina <rina@example.com>
Date:   Mon Jan 5 10:07:00 2026 +0600

    Add README

 README.md | 1 +
 1 file changed, 1 insertion(+)
fa76228 | Karim | 2026-01-05 | Free delivery over 500
```

কাজের কিছু ছাঁকনি:

| কমান্ড | দেখায় |
| --- | --- |
| `git log -5` | শেষ ৫টি |
| `git log -- cart.py` | শুধু ওই ফাইলের |
| `git log --since="2 weeks ago"` | গত দুই সপ্তাহের |
| `git log --grep="delivery"` | message-এ শব্দটি আছে |
| `git log --oneline --graph --all` | সব branch, ছবির মতো |
| `git log -p` | প্রতিটির বদলসহ |

লম্বা তালিকা থেকে বেরোতে `q` চাপুন।

### ৩. `show`: একটি ঘটনার ভেতর

```bash
git show HEAD~1
```

```text [আউটপুট]
commit fa762286ddf6db2de05b734f2f05c17aa525785f
Author: Karim <karim@example.com>
Date:   Mon Jan 5 10:05:00 2026 +0600

    Free delivery over 500

    Marketing asked for this during the Eid sale.

diff --git a/cart.py b/cart.py
index 4eb1065..f3cccd6 100644
--- a/cart.py
+++ b/cart.py
@@ -2,4 +2,6 @@ def total(items):
     return sum(items)

 def fee(total):
+    if total > 500:
+        return 0
     return 60
```

পড়ার নিয়ম: `-` মানে বাদ গেছে, `+` মানে এসেছে, আর `@@ -3,4 +3,6 @@` মানে আগের ৩ নম্বর লাইন থেকে ৪ লাইন এখন ৬ লাইন। **"কেন ৫০০"-র উত্তরও পেয়ে গেলেন**, message-এ।

### ৪. ঠিকানা লেখার ভাষা

| লেখা | মানে |
| --- | --- |
| `HEAD` | এখন যে commit-এ আছি |
| `HEAD~1`, `HEAD~3` | এক, তিন ধাপ আগে |
| `HEAD^2` | [merge](./branching-merging)-এর দ্বিতীয় বাবা |
| `abc1234` | hash-এর শুরুর কয়েকটি অক্ষরই যথেষ্ট |
| `main..feature` | `feature`-এ আছে, `main`-এ নেই |

```bash
git diff HEAD~3 HEAD --stat
git show HEAD~2:cart.py
```

```text [আউটপুট]
 README.md | 1 +
 cart.py   | 5 +++++
 2 files changed, 6 insertions(+)
def total(items):
    return sum(items)

def fee(total):
    return 60
```

### ৫. `blame`: লাইন ধরে ধরে

```bash
git blame --date=short cart.py
```

```text [আউটপুট]
^fe121aa (Rina  2026-01-05 1) def total(items):
^fe121aa (Rina  2026-01-05 2)     return sum(items)
58ae024c (Rina  2026-01-05 3)
58ae024c (Rina  2026-01-05 4) def fee(total):
fa762286 (Karim 2026-01-05 5)     if total > 500:
fa762286 (Karim 2026-01-05 6)         return 0
58ae024c (Rina  2026-01-05 7)     return 60
```

নামটি রাগী, কাজটি নয়। উদ্দেশ্য দোষ দেওয়া নয়, **যে commit-এ কারণ লেখা আছে** সেটি পাওয়া। শুধু কয়েকটি লাইন চাইলে `-L 4,6`, আর ফাঁকা জায়গার বদল বাদ দিতে `-w`।

### ৬. লেখাটি কবে এলো?

```bash
git log -S "return 0" --oneline
git log -L :fee:cart.py --oneline -s
```

```text [আউটপুট]
fa76228 Free delivery over 500
fa76228 Free delivery over 500
58ae024 Charge delivery fee
```

`-S` (ডাকনাম pickaxe) বলে কোন commit-এ লেখাটির **সংখ্যা** বদলেছে, মানে এসেছে বা গেছে। মুছে ফেলা কোডও এভাবে খুঁজে পাওয়া যায়। `-L :fee:cart.py` দেয় শুধু ওই ফাংশনের জীবনী।

## বলুন তো, কোনটি কতটি commit দেখাবে?

```bash
git log --oneline -- README.md
git log --oneline HEAD~2..HEAD
```

::: details উত্তর দেখুন
```text [আউটপুট]
bc02c92 Add README
bc02c92 Add README
fa76228 Free delivery over 500
```

প্রথমটি শুধু README ছোঁয়া commit। দ্বিতীয়টি `HEAD~2`-এর **পরের** দুটি, `HEAD~2` নিজে বাদ।
:::

## সাধারণ ভুল

**১. `git log`-এ আটকে যাওয়া।** এটি pager। `q` দিয়ে বেরোন, `/শব্দ` দিয়ে খুঁজুন।

**২. Blame-এর প্রথম নামকেই দায়ী করা।** সে হয়তো শুধু formatting করেছে। `git blame -w`, অথবা সেই commit-এর **আগে** থেকে আবার: `git blame <hash>^ -- file`।

**৩. Message না পড়ে শুধু কোড দেখা।** কোড বলে কী, message বলে কেন।

## পাঁচ লাইনে সারাংশ

1. `log` তালিকা, `show` একটি, `diff` দুটির পার্থক্য।
2. `blame` লাইনের commit দেখায়, তারপর `show` দিন।
3. `log -S` মুছে যাওয়া কোডও খুঁজে পায়।
4. `HEAD~n` মানে n ধাপ আগে।
5. `A..B` মানে B-তে আছে, A-তে নেই।

## নিজেকে যাচাই করুন

**১. গত মাসে মুছে যাওয়া একটি ফাংশন কোথায় খুঁজবেন?**

::: details উত্তর
`git log -S "ফাংশনের_নাম" --oneline`, তারপর সেই commit-এ `git show`।
:::

**২. `git diff main..feature` আর `git diff main...feature`?**

::: details উত্তর
দুই ডট দুই মাথার পার্থক্য। তিন ডট শুধু `feature` **আলাদা হওয়ার পর** যা করেছে, PR-এ যা দেখা যায়।
:::

## হাতে-কলমে

উপরের `shop`-এ বের করুন: `sum(items)` লাইনটি কোন commit-এ এসেছে, দুটি আলাদা উপায়ে।

::: details সমাধান
```bash
git blame -s -L 2,2 cart.py
git log -S "sum(items)" --oneline
```

```text [আউটপুট]
^fe121aa 2)     return sum(items)
fe121aa Add cart total
```
`blame`-এ hash-এর আগে `^` মানে এটি একেবারে প্রথম commit।
:::

## রিভিশন

- পাঁচ প্রশ্নের পাঁচ হাতিয়ার বলুন।
- `-S` কী খোঁজে?
- Blame কেন দোষ দেওয়ার জন্য নয়?
