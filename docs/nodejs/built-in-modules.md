# ৯. path, url, crypto, os: ছোট যন্ত্রের বাক্স

> **এই অধ্যায় শেষে পারবেন:** রোজকার যে কাজগুলোর জন্য মানুষ package নামায়, সেগুলো Node-এর নিজের যন্ত্র দিয়ে করতে।
>
> **আগে জানা দরকার:** [ফাইল ও Folder](./file-system)

## গল্প দিয়ে শুরু

নতুন ভাড়াটে একটি স্ক্রু ঘোরাতে মিস্ত্রি ডাকল। মিস্ত্রি এসে রান্নাঘরের ড্রয়ার খুলে দেখাল, স্ক্রু ড্রাইভার **আগে থেকেই ছিল**। Node-এর ড্রয়ারে প্রায় ৫০টি যন্ত্র আছে। কী আছে জানলে অনেক package লাগেই না।

## সহজ করে ভাবুন: ড্রয়ারের সূচি

| যন্ত্র | কাজ |
| --- | --- |
| `node:path` | পথ জোড়া ও ভাঙা |
| `URL` | ঠিকানা পড়া ও বানানো |
| `node:crypto` | এলোমেলো id, hash, গোপন লেখা |
| `node:os` | computer-এর খবর |
| `node:util` | রং, argument, তুলনা |
| `node:child_process` | অন্য program চালানো |
| `node:zlib` | চেপে ছোট করা |

## কোডে দেখি

### ১. `path`

```js
import path from "node:path";

console.log(path.join("photos", "2026", "tea.jpg"));
console.log(path.parse("/home/rina/tea.jpg"));
console.log(path.extname("tea.tar.gz"), path.basename("/a/b/tea.jpg", ".jpg"));
```

```text [আউটপুট]
photos/2026/tea.jpg
{
  root: '/',
  dir: '/home/rina',
  base: 'tea.jpg',
  ext: '.jpg',
  name: 'tea'
}
.gz tea
```

Windows-এ `\`, অন্যখানে `/`। নিজে `+ "/" +` না করে `join`।

### ২. `URL`

```js
const url = new URL("https://shop.example/items?max=20&sort=price#top");
console.log(url.hostname, url.pathname, url.searchParams.get("max"));

url.searchParams.set("q", "দুধ চা & cake");
url.searchParams.delete("sort");
console.log(url.href);
console.log(URL.canParse("not a link"));
```

```text [আউটপুট]
shop.example /items 20
https://shop.example/items?max=20&q=%E0%A6%A6%E0%A7%81%E0%A6%A7+%E0%A6%9A%E0%A6%BE+%26+cake#top
false
```

বাংলা, ফাঁকা জায়গা, `&` নিজে নিজেই ঠিকভাবে লেখা হলো।

### ৩. `crypto`: এলোমেলো আর hash

```js
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";

console.log(randomUUID().length, randomBytes(16).toString("base64url").length);
console.log(randomInt(100_000, 1_000_000) > 99_999);
console.log(createHash("sha256").update("tea").digest("hex").slice(0, 16));
```

```text [আউটপুট]
36 22
true
a9f74d1ec36ebdeb
```

- `Math.random()` অনুমান করা যায়। Token, OTP, password reset-এ **কখনো নয়**, `crypto` নিন।
- Hash মানে আঙুলের ছাপ: একই লেখা, একই ছাপ, উল্টো ফেরা যায় না।
- **Password-এ `sha256` নয়**, খুব দ্রুত বলে অনুমান করা সহজ। সেখানে [argon2](./auth)।

তুলনা করতে `===` নয়:

```js
import { createHmac, timingSafeEqual } from "node:crypto";

const sign = (body) => createHmac("sha256", "shared-secret").update(body).digest();
const ours = sign('{"paid":50}');
const theirs = sign('{"paid":5000}');
console.log(timingSafeEqual(ours, sign('{"paid":50}')), timingSafeEqual(ours, theirs));
```

```text [আউটপুট]
true false
```

Webhook সত্যিই bKash বা Stripe থেকে এলো কি না, এভাবেই মেলায়।

### ৪. `util`

```js
import { inspect, isDeepStrictEqual, styleText } from "node:util";

console.log(isDeepStrictEqual({ a: [1, 2] }, { a: [1, 2] }));
const deep = { a: { b: { c: { d: 1 } } } };
console.log(deep);
console.log(inspect(deep, { depth: null, breakLength: 80 }));
console.log(styleText("green", "saved"));
```

```text [আউটপুট]
true
{ a: { b: { c: [Object] } } }
{
  a: { b: { c: { d: 1 } } }
}
saved
```

`styleText` terminal-এ সবুজ দেখায়, ফাইলে গেলে সাধারণ লেখা। `console.log` তিন স্তরের পর `[Object]` দেখায়, পুরোটা চাইলে `inspect`।

### ৫. অন্য program চালানো

```js
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const { stdout } = await run("git", ["--version"]);
console.log(stdout.startsWith("git version"));

const evil = "tea; rm -rf /";
console.log((await run("echo", [evil])).stdout.trim());
```

```text [আউটপুট]
true
tea; rm -rf /
```

`execFile` argument আলাদা রাখে, তাই দুষ্টু লেখাও শুধু লেখা। `exec("echo " + evil)` দিলে সর্বনাশ (command injection)।

### ৬. `os` ও `zlib`

```js
import os from "node:os";
import { gunzipSync, gzipSync } from "node:zlib";

console.log(os.availableParallelism() > 0, os.EOL === "\n", os.tmpdir());

const text = "tea and cake ".repeat(500);
const small = gzipSync(text);
console.log(text.length, "->", small.length, gunzipSync(small).toString() === text);
```

```text [আউটপুট]
true true /tmp
6500 -> 63 true
```

## বলুন তো, কোনটি নিরাপদ?

OTP বানাতে: (ক) `Math.floor(Math.random() * 1e6)` (খ) `crypto.randomInt(1e6)`? আর ফল `7` হলে?

::: details উত্তর দেখুন
**(খ)**। আর `7` হলে দেখাতে হবে `000007`: `String(n).padStart(6, "0")`।
:::

## সাধারণ ভুল

**১. `import crypto from "crypto"` package নামানো।** npm-এর `crypto` package পুরোনো, খালি। `node:crypto`।

**২. পুরোনো `url.parse()`।** বাদ পড়া, নিরাপত্তার ফাঁক আছে। `new URL()`।

**৩. `querystring` module।** `URLSearchParams`।

## পাঁচ লাইনে সারাংশ

1. আগে ড্রয়ার দেখুন, পরে npm।
2. পথ `path.join`, ঠিকানা `URL`।
3. গোপন কিছু মানে `crypto`।
4. `execFile`, `exec` নয়।
5. Password-এ সাধারণ hash নয়।

## নিজেকে যাচাই করুন

**১. UUID না সংখ্যা, কোন id?**

::: details উত্তর
সংখ্যা ছোট ও সাজানো, কিন্তু অনুমান করা যায়। UUID v7 (`crypto.randomUUIDv7()`, Node 26) সময় ধরে সাজানো, আবার অনুমান করা কঠিন।
:::

**২. Hash আর encryption?**

::: details উত্তর
Hash ফেরে না। Encryption চাবি দিয়ে ফেরে।
:::

**৩. `os.cpus().length`?**

::: details উত্তর
Container-এ ভুল বলতে পারে। `os.availableParallelism()`।
:::

## হাতে-কলমে

`fingerprint(path)` লিখুন: ফাইলের sha256। দুটি একই ফাইল কি না তা দিয়ে বলুন।

::: details সমাধান
```js
import { createHash } from "node:crypto";
import { copyFile, readFile, writeFile } from "node:fs/promises";

const fingerprint = async (path) => createHash("sha256").update(await readFile(path)).digest("hex");

await writeFile("a.txt", "tea");
await copyFile("a.txt", "b.txt");
console.log((await fingerprint("a.txt")) === (await fingerprint("b.txt")));
await writeFile("b.txt", "Tea");
console.log((await fingerprint("a.txt")) === (await fingerprint("b.txt")));
```

```text [আউটপুট]
true
false
```
:::

## রিভিশন

- কোন চারটি কাজে আর package লাগে না?
- `Math.random()` কোথায় নিষেধ?
- `exec` আর `execFile`-এর পার্থক্য?
