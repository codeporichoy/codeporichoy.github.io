# ১৩. GitHub শুরু: SSH, token, 2FA

> **এই অধ্যায় শেষে পারবেন:** নিরাপদে GitHub-এ ঢুকতে, SSH key বসাতে, আর প্রথম repository তুলতে।
>
> **আগে জানা দরকার:** [Remote](./remote-repositories)

## গল্প দিয়ে শুরু

প্রথমবার `git push` দিয়ে password লিখলেন। GitHub বলল: "Password authentication is not supported"। ভুল password নয়, **password দেওয়াই বন্ধ** (২০২১ থেকে)। কারণ password চুরি হলে পুরো account যায়। তার বদলে চাবি লাগবে।

## সহজ করে ভাবুন: তালা আর চাবি

SSH key দুই ভাগে:

- **Public key** = তালা। যত খুশি বিলান, GitHub-কে দিন।
- **Private key** = চাবি। শুধু আপনার computer-এ, **কখনো কাউকে নয়**।

GitHub আপনার তালা দরজায় ঝোলায়। চাবি যার, সেই ঢোকে। চাবিটি কখনো internet-এ যায় না।

## টার্মিনালে দেখি

### ১. SSH key বানানো

```bash [চালাবেন না]
ssh-keygen -t ed25519 -C "laptop-2026"
```

তিনটি প্রশ্ন আসে। জায়গা: Enter। **Passphrase দিন**, laptop চুরি হলে এটিই শেষ বাধা। তারপর agent-কে দিন যেন বারবার লিখতে না হয়:

```bash [চালাবেন না]
eval "$(ssh-agent -s)"
ssh-add ~/.ssh/id_ed25519
cat ~/.ssh/id_ed25519.pub     # শুধু .pub ফাইলটি!
```

### ২. GitHub-কে তালা দেওয়া

GitHub → **Settings → SSH and GPG keys → New SSH key**, `.pub`-এর লেখা বসান। তারপর:

```bash [চালাবেন না]
ssh -T git@github.com
```

```text
Hi apnar-nam! You've successfully authenticated, but GitHub does not provide shell access.
```

"does not provide shell access" error নয়, এটিই সফল হওয়ার বার্তা। প্রথমবার জিজ্ঞেস করবে fingerprint বিশ্বাস করেন কি না। "yes" লেখার আগে GitHub-এর docs-এ দেওয়া fingerprint-এর সাথে মিলিয়ে নিন।

### ৩. SSH, না HTTPS?

| | SSH | HTTPS |
| --- | --- | --- |
| ঠিকানা | `git@github.com:nam/repo.git` | `https://github.com/nam/repo.git` |
| পরিচয় | SSH key | token, `gh` বা credential manager |
| ভালো | নিজের computer | office-এর firewall, CI |

সবচেয়ে সহজ পথ GitHub-এর নিজের CLI, browser-এ ঢুকিয়ে বাকিটা নিজে করে:

```bash [চালাবেন না]
gh auth login
```

ঠিকানা বদলাতে:

```bash
git init -q portfolio && cd portfolio
git remote add origin https://github.com/apnar-nam/portfolio.git
git remote set-url origin git@github.com:apnar-nam/portfolio.git
git remote -v
```

```text [আউটপুট]
origin	git@github.com:apnar-nam/portfolio.git (fetch)
origin	git@github.com:apnar-nam/portfolio.git (push)
```

### ৪. প্রথম repository

```bash [চালাবেন না]
gh repo create portfolio --public --source=. --push
```

Website-এ করলে **খালি** repository বানান (README, license, `.gitignore` কিছুই না দিয়ে), তারপর:

```bash [চালাবেন না]
git remote add origin git@github.com:apnar-nam/portfolio.git
git push -u origin main
```

খালি না হলে দুই ইতিহাস আলাদা থাকে, push আটকায়।

### ৫. Token দরকার হলে

Script বা CI-তে **fine-grained personal access token** নিন: শুধু যে repository লাগবে, শুধু যেটুকু অনুমতি লাগবে, আর মেয়াদ দিয়ে। Token মানে password। ঠিকানার ভেতরে (`https://TOKEN@github.com/...`) বা কোডে লিখবেন না। ফাঁস হলে কী করবেন, [নিরাপত্তা](./security) অধ্যায়ে।

### ৬. ২FA চালু করুন, আজই

**Settings → Password and authentication → Two-factor authentication**। Authenticator app বা passkey নিন, SMS শেষ পছন্দ। **Recovery code** কাগজে লিখে আলাদা জায়গায় রাখুন। Phone হারালে সেটিই একমাত্র পথ।

### ৭. দুই account, এক computer

`~/.ssh/config`:

```text
Host github-work
  HostName github.com
  User git
  IdentityFile ~/.ssh/id_ed25519_work
  IdentitiesOnly yes
```

তারপর ঠিকানায় `git@github-work:company/repo.git`।

## বলুন তো, কোন ফাইলটি GitHub-এ দেবেন?

`~/.ssh`-এ দুটি ফাইল: `id_ed25519` আর `id_ed25519.pub`।

::: details উত্তর দেখুন
`id_ed25519.pub`, তালাটি। অন্যটি ভুল করে কোথাও দিয়ে ফেললে (chat-এও) সেই key বাতিল ধরে নতুন বানান, GitHub থেকে পুরোনোটি মুছুন।
:::

## সাধারণ ভুল

**১. `Permission denied (publickey)`।** Key যোগ হয়নি বা agent জানে না। `ssh-add -l` আর `ssh -vT git@github.com` দেখুন।

**২. `sudo git push`।** `root`-এর আলাদা key খোঁজে, আর ফাইলের মালিকানা নষ্ট করে।

**৩. সব computer-এ একই private key।** একটি চুরি হলে সব বাতিল করতে হয়। প্রতি computer-এ আলাদা key।

## পাঁচ লাইনে সারাংশ

1. GitHub password দিয়ে push নেয় না।
2. `.pub` তালা, অন্যটি চাবি।
3. `ssh -T git@github.com` দিয়ে পরীক্ষা।
4. `gh auth login` সবচেয়ে সহজ।
5. 2FA আর recovery code আজই।

## নিজেকে যাচাই করুন

**১. Commit-এ আমার নামের পাশে ছবি আসে না কেন?**

::: details উত্তর
Commit-এর `user.email` GitHub account-এ যোগ করা email-এর সাথে মেলে না।
:::

**২. নিজের email লুকাতে চাই।**

::: details উত্তর
GitHub-এর Settings → Emails-এ "Keep my email addresses private" দিন, সেখানে দেখানো `...@users.noreply.github.com` ঠিকানাটি `user.email`-এ বসান।
:::

## হাতে-কলমে

একটি খালি folder-এ repository বানিয়ে SSH ঠিকানার `origin` দিন, তারপর ঠিকানাটি HTTPS-এ বদলান।

::: details সমাধান
```bash
cd ~ && git init -q demo && cd demo
git remote add origin git@github.com:apnar-nam/demo.git
git remote set-url origin https://github.com/apnar-nam/demo.git
git remote get-url origin
```

```text [আউটপুট]
https://github.com/apnar-nam/demo.git
```
:::

## রিভিশন

- তালা আর চাবি কোন কোন ফাইল?
- Fine-grained token-এ কোন তিনটি সীমা দেবেন?
- Recovery code কেন?
