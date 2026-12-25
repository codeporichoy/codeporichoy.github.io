# ২৩. Git-এর ভেতর: Object, Ref ও HEAD

> **এই অধ্যায় শেষে পারবেন:** `.git` folder-এর ভেতরে তাকিয়ে বলতে, commit, branch আর hash আসলে কী।
>
> **আগে জানা দরকার:** [তিন ঘর](./staging), [Branch](./branching-merging)

## গল্প দিয়ে শুরু

জাদুকরের খেলা দেখে তাক লাগে, যতক্ষণ না পর্দার পেছনটা দেখেন। তখন আর ভয়ও থাকে না, ভুলও না। Git-এর পর্দার পেছনে আছে মাত্র **চার রকম জিনিস আর কিছু নাম**। পুরো Git তাই দিয়ে গড়া।

## সহজ করে ভাবুন: লেখা-দেখে-নম্বর দেওয়া গুদাম

গুদামে জিনিস দিলে তারা নম্বর দেয়, আর নম্বরটি **জিনিসটি দেখেই** তৈরি। একই জিনিস দিলে একই নম্বর, দুবার রাখা হয় না। একটু বদলালে সম্পূর্ণ নতুন নম্বর। এই নম্বরই hash।

```mermaid
graph LR
    M["main<br/>(ref)"] --> C["commit"]
    H["HEAD"] --> M
    C --> T["tree<br/>(folder)"]
    C --> P["আগের commit"]
    T --> B1["blob<br/>a.txt-র লেখা"]
    T --> B2["blob<br/>b.txt-র লেখা"]
```

| Object | কী রাখে |
| --- | --- |
| **blob** | ফাইলের লেখা, **নাম ছাড়া** |
| **tree** | এক folder: নাম → blob বা tree |
| **commit** | tree, বাবা, কে, কখন, কেন |
| **tag** | annotated tag-এর তথ্য |

## টার্মিনালে দেখি

### ১. গুদামে প্রথম জিনিস

```bash
git init -q lab && cd lab
echo "hello" > a.txt
git hash-object a.txt
printf 'blob 6\0hello\n' | sha1sum
```

```text [আউটপুট]
ce013625030ba8dba906f756967f9e9ca394464a
ce013625030ba8dba906f756967f9e9ca394464a  -
```

দুটি নম্বর একই! Hash হলো "ধরন, মাপ, লেখা" এর SHA-1, কোনো জাদু নেই। তাই পৃথিবীর যেকোনো computer-এ `hello` লেখা ফাইলের নম্বর এটিই।

```bash
cp a.txt b.txt
git add . && git commit -qm "First"
find .git/objects -type f | wc -l
```

```text [আউটপুট]
3
```

দুটি ফাইল, একটি commit, অথচ object তিনটি: **১টি** blob (লেখা একই), ১টি tree, ১টি commit।

### ২. Commit খুলে দেখা

```bash
git cat-file -p HEAD
git cat-file -p 'HEAD^{tree}'
git cat-file -p HEAD:a.txt
```

```text [আউটপুট]
tree b5b0cccf7401633f12e0fafc6b85731251b86850
author Rina <rina@example.com> 1767585840 +0600
committer Rina <rina@example.com> 1767585840 +0600

First
100644 blob ce013625030ba8dba906f756967f9e9ca394464a	a.txt
100644 blob ce013625030ba8dba906f756967f9e9ca394464a	b.txt
hello
```

Commit-এর ভেতরে "কী বদলাল" নেই! আছে পুরো অবস্থার **ছবি** (tree)। Diff দেখানো হয় দুই ছবি তুলনা করে, তখনই হিসাব করে।

আর commit-এর hash তার বাবার hash-এর উপর নির্ভর করে। তাই পুরোনো একটি commit বদলালে পরের **সবগুলোর** hash বদলায়। [Rebase](./rebase) কেন নতুন hash দেয়, এই তার কারণ।

### ৩. Branch = ৪১ অক্ষরের ফাইল

```bash
cat .git/HEAD
cat .git/refs/heads/main
git rev-parse HEAD
wc -c < .git/refs/heads/main

git rev-parse HEAD > .git/refs/heads/handmade
git branch
```

```text [আউটপুট]
ref: refs/heads/main
f7c9a1bfb4ef2e5193cef788158f1d5306b62777
f7c9a1bfb4ef2e5193cef788158f1d5306b62777
41
  handmade
* main
```

একটি ফাইলে hash লিখলাম, branch হয়ে গেল (শেখার জন্য! আসল কাজে `git branch`)। `HEAD` সাধারণত branch-এর নাম রাখে, detached হলে সরাসরি hash।

### ৪. Commit, হাতে বানানো

`git commit` ভেতরে যা করে:

```bash
echo "world" > c.txt
blob=$(git hash-object -w c.txt)
git update-index --add --cacheinfo 100644,$blob,c.txt
tree=$(git write-tree)
commit=$(echo "Made by hand" | git commit-tree $tree -p HEAD)
git update-ref refs/heads/main $commit
git log --oneline
git status --short
```

```text [আউটপুট]
e55236f Made by hand
f7c9a1b First
```

ফাইল → blob → মঞ্চ (index) → tree → commit → sticker সরানো। ব্যস, এটুকুই Git।

### ৫. Pack: জায়গা বাঁচানো

প্রতি commit-এ পুরো ছবি রাখলে তো বিশাল হওয়ার কথা?

```bash
seq 1 20000 > big.txt && git add . && git commit -qm "Add big file"
for n in 1 2 3 4 5; do echo "line $n" >> big.txt; git commit -qam "Edit $n"; done
before=$(du -sk .git/objects | cut -f1)
git gc -q
after=$(du -sk .git/objects | cut -f1)
[ $after -lt $((before / 3)) ] && echo "less than a third of the size"
git count-objects -v | grep -E '^(count|in-pack|packs)'
```

```text [আউটপুট]
less than a third of the size
count: 0
in-pack: 24
packs: 1
```

`gc` একই রকম object-গুলোকে **packfile**-এ ভরে, শুধু পার্থক্য রেখে। Git নিজেই মাঝে মাঝে এটি চালায়।

### ৬. নাম লেখার শর্টকাট

| লেখা | মানে |
| --- | --- |
| `HEAD~2` | দুই প্রজন্ম আগে (সোজা লাইনে) |
| `HEAD^2` | merge commit-এর **দ্বিতীয় বাবা** |
| `main@{yesterday}` | গতকাল `main` যেখানে ছিল |
| `HEAD:a.txt` | সেই commit-এ ফাইলটি |
| `:a.txt` | মঞ্চের ফাইলটি |
| `:/fix` | "fix" লেখা সবচেয়ে নতুন commit |

## বলুন তো, কয়টি নতুন object?

`a.txt`-এর নাম বদলে `z.txt` করে commit করলেন, লেখা একই। নতুন blob, tree, commit কয়টি করে?

::: details উত্তর দেখুন
Blob ০, tree ১, commit ১। নাম থাকে tree-তে, blob-এ নয়। Git আলাদা করে "rename" লেখেও না, একই blob অন্য নামে দেখে **বুঝে নেয়**।
:::

## সাধারণ ভুল

**১. ভাবা যে commit শুধু পার্থক্য রাখে।** পুরো ছবি রাখে। Pack-এ পার্থক্য রাখা শুধু জায়গা বাঁচানোর কৌশল।

**২. `.git`-এর ফাইল হাতে বদলানো।** শেখার repository-তে করুন, আসলটিতে নয়।

**৩. `HEAD^2` আর `HEAD~2` এক ভাবা।** একটি দ্বিতীয় বাবা, অন্যটি দাদা।

## পাঁচ লাইনে সারাংশ

1. চার object: blob, tree, commit, tag।
2. Hash তৈরি হয় জিনিসটির লেখা থেকেই।
3. Commit পুরো ছবি রাখে, পার্থক্য নয়।
4. Branch হলো একটি hash লেখা নাম।
5. HEAD সেই branch-এর নাম রাখে।

## নিজেকে যাচাই করুন

**১. খালি folder Git রাখে না কেন?**

::: details উত্তর
মঞ্চ শুধু ফাইল রাখে, আর tree তৈরি হয় সেখান থেকেই। চাইলে ভেতরে `.gitkeep` নামে খালি ফাইল রাখে অনেকে (নামটি শুধু রীতি)।
:::

**২. SHA-1 তো দুর্বল, Git নিরাপদ?**

::: details উত্তর
Git এমন এক SHA-1 ব্যবহার করে যা চেনা collision আক্রমণ ধরে ফেলে। SHA-256 repository-ও বানানো যায়: `git init --object-format=sha256`।
:::

## হাতে-কলমে

Merge commit-এর ভেতরে দেখান যে তার দুটি বাবা, আর `HEAD^2` কোনটি।

::: details সমাধান
```bash
git switch -qc side HEAD~1 && echo s > s.txt && git add . && git commit -qm "Side work"
git switch -q main && git merge -q --no-edit side
git cat-file -p HEAD | grep parent
git log --oneline -1 HEAD^1
git log --oneline -1 HEAD^2
```

```text [আউটপুট]
parent 97b18269fe37f07d428074a0dd361e8ee56e9717
parent ca6551e0ad5466383d7b8041d9016da7e3e4e7eb
97b1826 Edit 5
ca6551e Side work
```
:::

## রিভিশন

- চার object কে কী রাখে?
- Branch আসলে কী?
- পুরোনো commit বদলালে পরেরগুলোর hash বদলায় কেন?
