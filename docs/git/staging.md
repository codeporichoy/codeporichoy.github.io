# ২. তিন ঘর: Working, Staging, Repository

> **এই অধ্যায় শেষে পারবেন:** কোন পরিবর্তন কোথায় আছে এক নজরে বলতে, আর একটি ফাইলের শুধু **অর্ধেক** বদল commit করতে।
>
> **আগে জানা দরকার:** [প্রথম Commit](./foundations)

## গল্প দিয়ে শুরু

সারা বিকেল কাজ করে দেখলেন দুটি জিনিস মিশে গেছে: একটি বানান ঠিক করা, আর একটি অর্ধেক-করা নতুন feature। সবটা একসাথে commit করলে কাল feature বাদ দিতে গেলে বানানটিও চলে যাবে। দরকার ছিল আলাদা করে তোলা। Git-এর মাঝের ঘরটি ঠিক এই জন্য।

## সহজ করে ভাবুন: ছবি তোলার স্টুডিও

- **Working directory:** পুরো বাড়ি, সবাই যে যার মতো
- **Staging area (index):** ক্যামেরার সামনের মঞ্চ, যাদের ডেকেছেন
- **Repository:** অ্যালবাম, যা তোলা হয়ে গেছে

`git add` মানে মঞ্চে ডাকা। `git commit` মানে ছবি তোলা: **মঞ্চে যারা আছে শুধু তারাই** ছবিতে।

```mermaid
graph LR
    W["Working directory"] -- "git add" --> S["Staging area"]
    S -- "git commit" --> R["Repository"]
    S -- "git restore --staged" --> W
    R -- "git restore" --> W
```

## টার্মিনালে দেখি

### ১. একই ফাইল, দুই ঘরে

```bash
git init -q cafe && cd cafe
echo "Tea 15" > menu.txt
git add menu.txt && git commit -qm "Add menu"

echo "Coffee 40" >> menu.txt
git add menu.txt
echo "Juice 60" >> menu.txt
git status --short
```

```text [আউটপুট]
MM menu.txt
```

`MM`: বাঁয়ের M **মঞ্চে**, ডানের M **বাড়িতে**। `add` করার **পরে** লেখা Juice মঞ্চে ওঠেনি। `add` ফাইলটিকে নয়, সেই মুহূর্তের **অবস্থাটিকে** মঞ্চে তোলে।

### ২. কোন ঘরের সাথে কোন ঘর?

```bash
echo "--- বাড়ি বনাম মঞ্চ"
git diff | tail -n +5
echo "--- মঞ্চ বনাম অ্যালবাম"
git diff --staged | tail -n +5
```

```text [আউটপুট]
--- বাড়ি বনাম মঞ্চ
@@ -1,2 +1,3 @@
 Tea 15
 Coffee 40
+Juice 60
--- মঞ্চ বনাম অ্যালবাম
@@ -1 +1,2 @@
 Tea 15
+Coffee 40
```

**Commit করার আগে সবসময় `git diff --staged`** দেখুন। এক মিনিটের এই অভ্যাস ভুল ফাইল, `print("test")` আর password ধরা পড়ায়।

### ৩. মঞ্চ থেকে নামানো

```bash
git restore --staged menu.txt
git status --short
cat menu.txt
```

```text [আউটপুট]
 M menu.txt
Tea 15
Coffee 40
Juice 60
```

মঞ্চ খালি, কিন্তু লেখা অক্ষত। `--staged` **না দিলে** কিন্তু বাড়ির লেখাই মুছে আগের commit-এর মতো হয়ে যায়, আর তা ফেরানো যায় না!

### ৪. ফাইলের একাংশ: `add -p`

```bash
printf 'Tea 15\nMilk tea 25\nBun 10\nCake 50\nPuri 8\nSamosa 10\nSingara 8\nPitha 30\nSoup 90\n' > food.txt
git add food.txt && git commit -qm "Add food list"
sed -i 's/Tea 15/Tea 20/; s/Soup 90/Soup 95/' food.txt
printf 'y\nn\n' | git add -p food.txt > /dev/null
git diff --staged | grep '^[+-][A-Z]'
```

```text [আউটপুট]
-Tea 15
+Tea 20
```

নিজে চালানোর সময় শুধু `git add -p` লিখুন। Git একটি একটি টুকরো (**hunk**) দেখিয়ে জিজ্ঞেস করবে:

| চাপুন | মানে |
| --- | --- |
| `y` | এটি নাও |
| `n` | বাদ |
| `s` | আরও ছোট টুকরো করো |
| `q` | থামো |
| `?` | সব নিয়ম দেখাও |

এখানে চায়ের দাম মঞ্চে উঠল, সুপেরটি বাড়িতেই রইল:

```bash
git commit -m "Raise tea price"
git status --short
```

```text [আউটপুট]
[main 32d5a1f] Raise tea price
 1 file changed, 1 insertion(+), 1 deletion(-)
 M food.txt
 M menu.txt
```

### ৫. মোছা আর নাম বদলানো

```bash
git restore food.txt
git mv food.txt snacks.txt
git rm -q menu.txt --force
git status --short
git commit -qm "Rename food list, drop old menu"
git ls-files
```

```text [আউটপুট]
D  menu.txt
R  food.txt -> snacks.txt
snacks.txt
```

`git rm` ফাইল মোছে **ও** সেটি মঞ্চে তোলে। শুধু Git থেকে সরিয়ে computer-এ রেখে দিতে চাইলে `git rm --cached`।

### ৬. `status --short`-এর ভাষা

| চিহ্ন | মানে |
| --- | --- |
| `??` | নতুন, Git চেনে না |
| `A ` | নতুন, মঞ্চে |
| `M ` / ` M` | বদল মঞ্চে / বদল শুধু বাড়িতে |
| `D ` | মোছা, মঞ্চে |
| `R ` | নাম বদল |
| `UU` | [conflict](./merge-conflicts) |

## বলুন তো, কোন লেখাটি commit হবে?

```bash
echo "one" > a.txt
git add a.txt
echo "two" > a.txt
git commit -qm "Add a"
git show HEAD:a.txt
```

::: details উত্তর দেখুন
```text [আউটপুট]
one
```

`one`। ছবি তোলার সময় মঞ্চে `one` ছিল, `two` এখনো বাড়িতে। `HEAD:a.txt` মানে "শেষ commit-এ `a.txt` কেমন"।
:::

## সাধারণ ভুল

**১. অন্ধভাবে `git add .`।** সব ওঠে: log, `.env`, ভুল ফাইল। আগে `git status`, আর একটি ভালো [.gitignore](./gitignore)।

**২. `git restore ফাইল`-কে নিরীহ ভাবা।** Commit না করা লেখা চিরতরে যায়।

**৩. `add`-এর পর আবার বদলে ভুলে যাওয়া।** নতুন বদলের জন্য আবার `add`।

## পাঁচ লাইনে সারাংশ

1. তিন ঘর: বাড়ি, মঞ্চ, অ্যালবাম।
2. `add` তোলে সেই মুহূর্তের অবস্থা।
3. `git diff` বাড়ি দেখায়, `git diff --staged` মঞ্চ।
4. `git restore --staged` মঞ্চ থেকে নামায়, লেখা থাকে।
5. `git add -p` দিয়ে মেশানো কাজ আলাদা হয়।

## নিজেকে যাচাই করুন

**১. `git diff` কিছু দেখাচ্ছে না, অথচ বদল করেছি। কেন?**

::: details উত্তর
সব বদল মঞ্চে উঠে গেছে। `git diff --staged` দেখুন। (ফাইলটি একদম নতুন হলেও `git diff` দেখায় না।)
:::

**২. `git commit -a` আর `git add . && git commit`-এর পার্থক্য?**

::: details উত্তর
`-a` নতুন (untracked) ফাইল নেয় না, দ্বিতীয়টি নেয়।
:::

## হাতে-কলমে

একটি ফাইলে দুটি আলাদা জায়গায় বদল করুন, আর `add -p` দিয়ে **দুটি আলাদা commit** বানান।

::: details সমাধান
```bash
seq 1 20 > numbers.txt
git add numbers.txt && git commit -qm "Add numbers"
sed -i 's/^2$/two/; s/^18$/eighteen/' numbers.txt
printf 'y\nn\n' | git add -p numbers.txt > /dev/null
git commit -qm "Spell out two"
git commit -qam "Spell out eighteen"
git log --oneline -2
```

```text [আউটপুট]
c890f5f Spell out eighteen
d768e5f Spell out two
```
:::

## রিভিশন

- স্টুডিওর তুলনায় `add` আর `commit` কী?
- `MM` মানে কী?
- `restore` আর `restore --staged`-এর কোনটি বিপজ্জনক?
