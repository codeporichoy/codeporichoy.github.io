# ৫. npm: অন্যের কোড নেওয়া, সাবধানে

> **এই অধ্যায় শেষে পারবেন:** Package বসাতে, version বুঝতে, নিজের command বানাতে, আর বিপজ্জনক package এড়াতে।
>
> **আগে জানা দরকার:** [Module](./modules)

## গল্প দিয়ে শুরু

পাড়ার লাইব্রেরি: বই ধার নেন, নিজে লিখতে হয় না। কিন্তু একটি বই নিলে দেখা গেল সেটি আরও ৬০টি বই সাথে এনেছে, আর একটির ভেতরে কেউ বিষাক্ত পাতা গুঁজে রেখেছে। npm-এ ৩০ লাখের বেশি "বই"। নেওয়া সহজ, **বাছাই** করাটাই শেখার।

## সহজ করে ভাবুন: তিনটি ফাইল

| | কী | Git-এ? |
| --- | --- | --- |
| `package.json` | বাজারের ফর্দ: কী চাই | হ্যাঁ |
| `package-lock.json` | রসিদ: ঠিক কোনটি পেয়েছি | হ্যাঁ |
| `node_modules/` | জিনিসগুলো | **না** (`.gitignore`) |

## কোডে দেখি

### ১. বসানো

```bash
npm install express
npm install --save-dev prettier
cat package.json
```

```text [আউটপুট]
added 65 packages in 677ms

added 1 package in 342ms
{
  "name": "app",
  "version": "1.0.0",
  "type": "module",
  "dependencies": {
    "express": "^5.3.0"
  },
  "devDependencies": {
    "prettier": "^3.10.3"
  }
}
```

- `dependencies`: app চলতে লাগে
- `devDependencies`: শুধু বানানোর সময় লাগে

```bash
npm ls
ls node_modules | wc -l
```

```text [আউটপুট]
app@1.0.0 /home/rina/app
├── express@5.3.0
└── prettier@3.10.3

66
```

চেয়েছি দুটি, এসেছে অনেক। এরা express-এর নিজের দরকার, আর এদের প্রতিটিকে আপনি **বিশ্বাস করছেন**।

### ২. Version-এর তিন সংখ্যা

`5.2.1` মানে `major.minor.patch`:

- **patch**: ভুল সারানো
- **minor**: নতুন কিছু, পুরোনো কোড ঠিক থাকবে
- **major**: পুরোনো কোড ভাঙতে পারে

`"^5.2.1"` মানে "৫-এর ভেতরে নতুন যা আসে চলবে, ৬ নয়"। `"~5.2.1"` শুধু patch। শূন্য দিয়ে শুরু (`^0.45.4`) হলে minor-ও ভাঙতে পারে, তাই `^` সেখানে শুধু patch নেয়।

### ৩. একই জিনিস সবার কাছে

```bash [চালাবেন না]
npm ci
```

`install` ফর্দ দেখে, `ci` **রসিদ** দেখে: হুবহু সেই version, নইলে error। CI আর server-এ সবসময় `npm ci`।

### ৪. নিজের command

```bash
npm pkg set scripts.dev="node --watch server.js" scripts.hi="echo hello from npm"
```

```bash
npm run hi
node --run hi
```

```text [আউটপুট]
> app@1.0.0 hi
> echo hello from npm

hello from npm
hello from npm
```

`node --run` একই কাজ, দ্রুত আর কম কথায়। `node_modules/.bin`-এর যন্ত্রগুলো script-এর ভেতরে সরাসরি নাম ধরে ডাকা যায়।

একবার চালাতে, না বসিয়ে:

```bash [চালাবেন না]
npx prettier --check .
```

### ৫. নতুন করা

```bash [চালাবেন না]
npm outdated           # কোনগুলো পুরোনো
npm update             # নিয়মের ভেতরে (^) নতুন
npm install zod@latest # major বদল, আগে তার changelog পড়ুন
npm audit              # জানা দুর্বলতা
```

`npm audit fix --force` না ভেবে দেবেন না, সেটি major বদলে কোড ভাঙতে পারে।

### ৬. নেওয়ার আগে তিন মিনিট

২০২৫ সালে `chalk`, `debug`-এর মতো নামী package-এও কয়েক ঘণ্টার জন্য চোর কোড ঢুকেছিল। তাই:

- **লাগবেই?** Node নিজেই পারে: `fetch`, `--env-file`, `--watch`, `crypto.randomUUID()`, `node:test`, `util.styleText`
- **নাম ঠিক তো?** `expres`, `loadsh` জাতীয় নকল নাম পাতা ফাঁদ
- **বেঁচে আছে?** শেষ version কবে, কতজন নামায়: `npm view zod`
- **কয়টি সাথে আনে?**
- **কদিন অপেক্ষা:** একদম নতুন version এড়াতে:

```bash [চালাবেন না]
npm config set min-release-age 3
```

- **বসানোর সময় script চালাতে দেবেন?** চোর কোড সাধারণত সেখানেই থাকে। `npm install --ignore-scripts`, আর যেগুলোর সত্যিই লাগে সেগুলোকে আলাদা অনুমতি।

## বলুন তো, কোন version আসতে পারে?

`package.json`-এ `"zod": "^4.6.0"`, lock ফাইল নেই। npm-এ আছে `4.6.7`, `4.9.0`, `5.0.0`। কোনটি?

::: details উত্তর দেখুন
**`4.9.0`**। `^` মানে ৪-এর ভেতরে সবচেয়ে নতুন। `5.0.0` নয়। আর lock ফাইল থাকলে ঠিক যেটি লেখা সেটিই, তাই ওটি Git-এ রাখা জরুরি।
:::

## সাধারণ ভুল

**১. `node_modules` Git-এ তোলা।** `.gitignore`-এ দিন। ফর্দ আর রসিদ থাকলেই সব ফিরে আসে।

**২. Lock ফাইল মুছে "ঠিক করা"।** সব package একসাথে বদলে যায়। আগে `rm -rf node_modules && npm ci`।

**৩. Server-এ `npm install`।** `npm ci --omit=dev`।

**৪. `sudo npm install -g`।** Version manager ব্যবহার করুন, বা `npx`।

## পাঁচ লাইনে সারাংশ

1. ফর্দ আর রসিদ Git-এ, জিনিস নয়।
2. `^` মানে major-এর ভেতরে।
3. CI আর server-এ `npm ci`।
4. `node --run` দিয়ে নিজের command।
5. নেওয়ার আগে: লাগবেই?

## নিজেকে যাচাই করুন

**১. pnpm, yarn?**

::: details উত্তর
একই registry, আলাদা যন্ত্র। pnpm জায়গা বাঁচায় আর কড়া; বড় monorepo-তে ভালো। এক project-এ একটিই।
:::

**২. `peerDependencies` কী?**

::: details উত্তর
"আমি একা চলি না, তোমার কাছে React থাকতে হবে" জাতীয় কথা।
:::

**৩. Package ছাড়লে?**

::: details উত্তর
`npm publish`, নিরাপদ পথ হলো CI থেকে trusted publishing, নিজের computer-এর token নয়।
:::

## হাতে-কলমে

`express` মুছে দিন, `package.json` ও `node_modules`-এ কী বদলায় দেখুন।

::: details সমাধান
```bash
npm uninstall express
npm ls
ls node_modules
```

```text [আউটপুট]
removed 65 packages in 232ms
app@1.0.0 /home/rina/app
└── prettier@3.10.3

prettier
```
সাথে আসা সবগুলোও চলে গেছে।
:::

## রিভিশন

- Lock ফাইল কেন Git-এ?
- `npm install` আর `npm ci`-এর পার্থক্য?
- নতুন package নেওয়ার আগে কোন চারটি প্রশ্ন?
