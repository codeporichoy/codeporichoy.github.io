# ১. Node.js কী, আর বসানো

> **এই অধ্যায় শেষে পারবেন:** Node.js কী তা এক বাক্যে বলতে, নিজের computer-এ বসাতে, আর প্রথম program ও প্রথম server চালাতে।
>
> **আগে জানা দরকার:** JavaScript-এর একটু ধারণা থাকলে ভালো। না থাকলে [পরের অধ্যায়](./js-fundamentals) আছে।

## গল্প দিয়ে শুরু

JavaScript ছিল খাঁচার পাখি। খাঁচাটির নাম browser। ভেতরে সে গান গাইত, বোতামে রং দিত, কিন্তু বাইরে যেতে পারত না: ফাইল পড়া মানা, server হওয়া মানা। ২০০৯ সালে Ryan Dahl খাঁচা থেকে পাখির ইঞ্জিনটি (V8) বের করে তাকে হাত-পা দিলেন: ফাইল, network, process। সেই মুক্ত পাখিই **Node.js**।

## সহজ করে ভাবুন: একই ভাষা, নতুন জায়গা

| | Browser | Node.js |
| --- | --- | --- |
| ভাষা | JavaScript | একই JavaScript |
| আছে | `document`, `window`, বোতাম | ফাইল, network, process |
| নেই | আপনার disk-এ হাত | `document`, কোনো পর্দা |
| চালান | page খুলে | `node file.js` |

Node.js কোনো ভাষা নয়, framework-ও নয়। এটি JavaScript **চালানোর জায়গা** (runtime)।

## কোডে দেখি

### ১. বসানো

[nodejs.org](https://nodejs.org) থেকে **LTS** লেখা version নিন। LTS মানে অনেক দিন ধরে সারাই হবে। এই বই লেখা **Node.js 26** দিয়ে, 24-এও প্রায় সব চলে।

একাধিক version লাগলে version manager ভালো:

```bash [চালাবেন না]
# macOS, Linux বা WSL
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
nvm install 26

# Windows
winget install Schniz.fnm
fnm install 26
```

জোড় সংখ্যার version (22, 24, 26) LTS হয়, বিজোড়গুলো (25) শুধু পরীক্ষার জন্য। কাজের project-এ জোড়।

```bash
node --version
```

```text [আউটপুট]
v26.15.1
```

### ২. প্রথম program

একটি folder বানান, ভেতরে `hello.js`:

```js [hello.js]
const name = "Rina";
console.log(`Hello, ${name}!`);
console.log("2 + 3 =", 2 + 3);
```

```bash
node hello.js
```

```text [আউটপুট]
Hello, Rina!
2 + 3 = 5
```

ব্যস। কোনো build নেই, compile নেই।

ছোট জিনিস পরখ করতে ফাইলও লাগে না। শুধু `node` লিখলে প্রশ্নোত্তরের জায়গা (REPL) খোলে, বেরোতে `.exit`। আর এক লাইনের জন্য `-p`:

```bash
node -p "[3, 1, 2].toSorted()"
```

```text [আউটপুট]
[ 1, 2, 3 ]
```

### ৩. যা browser-এ হতো না

```js
import { readFileSync } from "node:fs";
import os from "node:os";

console.log(readFileSync("hello.js", "utf8").split("\n").length, "lines in hello.js");
console.log(os.platform());
console.log(typeof document);
```

```text [আউটপুট]
4 lines in hello.js
linux
undefined
```

`node:` দিয়ে শুরু মানে Node-এর নিজের জিনিস, install লাগে না।

### ৪. প্রথম server

```js [server.js]
import { createServer } from "node:http";

const server = createServer((request, response) => {
  response.end(`You asked for ${request.url}\n`);
});
server.listen(3000, () => console.log("open http://localhost:3000"));
```

```bash [Terminal ১]
node server.js
```

```text [আউটপুট]
open http://localhost:3000
```

Terminal-টি আটকে আছে, কারণ server **অপেক্ষা করছে**। আরেকটি terminal খুলুন (বা browser-এ যান):

```bash
curl http://localhost:3000/tea
```

```text [আউটপুট]
You asked for /tea
```

ছয় লাইনে একটি আসল web server! থামাতে প্রথম terminal-এ **Ctrl+C**।

### ৫. ফাইল বদলালে নিজে আবার চালু

```bash [চালাবেন না]
node --watch server.js
```

আলাদা কোনো package (আগে `nodemon` লাগত) এখন লাগে না।

## কোথায় ভালো, কোথায় নয়

**ভালো:** API, chat, dashboard, script, command-line যন্ত্র, website-এর পেছনের server। অর্থাৎ যেখানে বেশির ভাগ সময় যায় **অপেক্ষায়**: database, ফাইল, অন্য server।

**কম ভালো:** ভারী হিসাব (video বদলানো, বিশাল matrix)। একটি হিসাব চললে বাকি সবাই দাঁড়িয়ে থাকে। কেন, তা [অধ্যায় ৭-এ](./core-concepts)।

## বলুন তো, কী হবে?

```js
console.log("start");
alert("hi");
```

::: details উত্তর দেখুন
```text [আউটপুট]
start
file:///home/rina/app/main.js:2
alert("hi");
^

ReferenceError: alert is not defined
    at file:///home/rina/app/main.js:2:1

Node.js v26.15.1
```

`alert` browser-এর জিনিস, Node-এ নেই। প্রথম লাইনটি ঠিকই চলেছে, তারপর থেমেছে।
:::

## সাধারণ ভুল

**১. `cannot use import statement outside a module`।** পাশে `package.json`-এ `"type": "module"` নেই। [অধ্যায় ৪-এ](./modules) কারণ, এখন শুধু `npm init -y && npm pkg set type=module` চালিয়ে নিন।

**২. `EADDRINUSE: address already in use`।** ওই port-এ আগের server এখনো চলছে। সেটি Ctrl+C দিন, বা অন্য port।

**৩. `node hello` লেখা ভুল folder-এ দাঁড়িয়ে।** `Cannot find module`। আগে `cd` দিয়ে ঠিক folder-এ যান।

## পাঁচ লাইনে সারাংশ

1. Node.js হলো JavaScript চালানোর জায়গা।
2. LTS নিন, জোড় সংখ্যা।
3. `node file.js`, build লাগে না।
4. `node:` মানে ভেতরেরই জিনিস।
5. `--watch` দিলে নিজে আবার চালু।

## নিজেকে যাচাই করুন

**১. Deno, Bun কী?**

::: details উত্তর
একই কাজের অন্য runtime। Node-এর চল আর কাজের সুযোগ অনেক বেশি, শেখা জিনিসের বেশির ভাগই সেখানেও চলে।
:::

**২. Node কি এক সাথে একটিই কাজ করে?**

::: details উত্তর
আপনার কোড এক লাইনে চলে, কিন্তু অপেক্ষার কাজ হাজারটা একসাথে।
:::

**৩. TypeScript চালায়?**

::: details উত্তর
হ্যাঁ, `node file.ts` সরাসরি চলে। [অধ্যায় ৪২-এ](./typescript)।
:::

## হাতে-কলমে

Server-টি বদলান: `/time`-এ গেলে এখনকার সময়, আর সব জায়গায় `Hello`।

::: details সমাধান
```js [clock.js]
import { createServer } from "node:http";

const server = createServer((request, response) => {
  if (request.url === "/time") response.end(new Date().toLocaleTimeString() + "\n");
  else response.end("Hello\n");
});
server.listen(3001);
```
```bash [Terminal ২]
node clock.js
```
```bash
curl http://localhost:3001/tea
```

```text [আউটপুট]
Hello
```
:::

## রিভিশন

- Node.js ভাষা, না framework, না অন্য কিছু?
- Browser-এ আছে, Node-এ নেই, এমন একটি জিনিস?
- কোন কাজে Node কম ভালো?
