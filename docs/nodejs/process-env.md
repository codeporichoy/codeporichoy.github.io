# ৬. Process: Argument, Setting ও বিদায়

> **এই অধ্যায় শেষে পারবেন:** Program-কে বাইরে থেকে কথা বলতে (argument, environment), আর ঠিকভাবে বিদায় নিতে শেখাতে।
>
> **আগে জানা দরকার:** [npm](./npm)

## গল্প দিয়ে শুরু

একই রাঁধুনি, দুই বাড়ি। এক বাড়িতে ঝাল কম, অন্য বাড়িতে বেশি। রাঁধুনিকে নতুন করে শেখাতে হয় না, দরজায় একটি **চিরকুট** থাকে: "এ বাড়িতে ঝাল কম"। কোড হলো রাঁধুনি, চিরকুট হলো environment variable।

## সহজ করে ভাবুন: তিনটি দরজা

```mermaid
flowchart LR
  A["argv: node app.js --size big"] --> P((process))
  E["env: PORT=8080"] --> P
  I["stdin: পাইপ দিয়ে আসা লেখা"] --> P
  P --> O["stdout: ফলাফল"]
  P --> R["stderr: কথাবার্তা, ভুল"]
  P --> C["exit code: ০ মানে ঠিক"]
```

## কোডে দেখি

### ১. Argument

```js [args.js]
console.log(process.argv.slice(2));
```

```bash
node args.js --size big tea
```

```text [আউটপুট]
[ '--size', 'big', 'tea' ]
```

নিজে ভাঙতে যাবেন না, `parseArgs` আছে:

```js [order.js]
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    size: { type: "string", short: "s", default: "small" },
    sugar: { type: "boolean", default: true },
  },
  allowNegative: true,
});
console.log(`${values.size} ${positionals.join(", ")}, sugar: ${values.sugar}`);
```

```bash
node order.js tea cake -s big --no-sugar
```

```text [আউটপুট]
big tea, cake, sugar: false
```

### ২. Environment variable

```js [env.js]
const port = Number(process.env.PORT ?? 3000);
console.log(port, process.env.DEBUG);
```

```bash
node env.js
PORT=8080 DEBUG=false node env.js
```

```text [আউটপুট]
3000 undefined
8080 false
```

সব মানই **লেখা**। `"false"` একটি লেখা, তাই `if (process.env.DEBUG)` সত্যি হয়ে যাবে!

### ৩. `.env` ফাইল, package ছাড়াই

```bash
cat > .env <<'EOF'
PORT=4000
DATABASE_URL=postgres://localhost/shop
EOF
```

```bash
node --env-file=.env env.js
```

```text [আউটপুট]
4000 undefined
```

`dotenv` package আর লাগে না। `.env` **কখনো Git-এ নয়**। বদলে `.env.example` রাখুন, মান ছাড়া শুধু নাম।

### ৪. শুরুতেই যাচাই, এক জায়গায়

```js [config.js]
function need(name) {
  const value = process.env[name];
  if (!value) throw new Error(`missing setting: ${name}`);
  return value;
}
export const config = Object.freeze({
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: need("DATABASE_URL"),
});
```

```bash
node --env-file=.env -e 'import("./config.js").then((m) => console.log(m.config))'
node -e 'import("./config.js").catch((e) => console.log(e.message))'
```

```text [আউটপুট]
{ port: 4000, databaseUrl: 'postgres://localhost/shop' }
missing setting: DATABASE_URL
```

বাকি কোডে কোথাও `process.env` নয়, শুধু `config`। ভুল setting ধরা পড়ে চালুর মুহূর্তে, রাত তিনটায় নয়।

### ৫. বিদায়: exit code

```js [check.js]
const ok = process.argv[2] === "good";
if (!ok) {
  console.error("something is wrong");
  process.exitCode = 1;
}
```

```bash
node check.js good && echo "next step"
node check.js bad || echo "stopped, code $?"
```

```text [আউটপুট]
next step
something is wrong
stopped, code 1
```

`0` মানে ঠিক, বাকি সব ভুল। CI এই সংখ্যাটিই দেখে।

`process.exit(1)` **সাথে সাথে** থামায়, লেখা শেষ না হতেই। `process.exitCode = 1` বলে "শেষ হলে এই সংখ্যা দিও"।

### ৬. "থামো" শুনলে গুছিয়ে থামা

```js [worker.js]
const timer = setInterval(() => {}, 1000);
console.log("working");

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    console.log(`got ${signal}, cleaning up`);
    clearInterval(timer);
  });
}
```

```bash [Terminal ১]
node worker.js
```

```text [আউটপুট]
working
```

Ctrl+C চাপলে:

```bash [Terminal ১]
# Ctrl+C
```

```text [আউটপুট]
got SIGINT, cleaning up
```

Ctrl+C পাঠায় `SIGINT`, Docker ও server পাঠায় `SIGTERM`। পুরোটা [অধ্যায় ৫৫-এ](./reliability)।

### ৭. পাইপ

```js [upper.js]
import { text } from "node:stream/consumers";
const input = await text(process.stdin);
process.stdout.write(input.toUpperCase());
```

```bash
echo "tea and cake" | node upper.js
```

```text [আউটপুট]
TEA AND CAKE
```

## বলুন তো, কোনটি ছাপবে?

```bash
MAX=10 node -p 'process.env.MAX + 5'
```

::: details উত্তর দেখুন
```text [আউটপুট]
105
```

`105`, ১৫ নয়। Environment variable সবসময় লেখা, `+` জোড়া দিয়েছে। `Number(process.env.MAX)`।
:::

## সাধারণ ভুল

**১. `process.env.DEBUG === true`।** কখনো হবে না, ওটি লেখা। `=== "true"`।

**২. Password argument-এ দেওয়া।** `ps`-এ সবাই দেখে, shell-এর ইতিহাসেও থাকে। Environment বা secret ফাইল।

**৩. ভুলের কথা `console.log`-এ।** `console.error` দিন, যাতে ফলাফলের পাইপে না মেশে।

## পাঁচ লাইনে সারাংশ

1. `parseArgs` দিয়ে argument।
2. `--env-file` দিয়ে `.env`।
3. Environment সবসময় লেখা।
4. শুরুতেই `config.js`-এ যাচাই।
5. `exitCode` ০ মানে ঠিক।

## নিজেকে যাচাই করুন

**১. `NODE_ENV=production` কী করে?**

::: details উত্তর
Node নিজে কিছু না। Express জাতীয় library ধরে নেয় এটি আসল server, তাই দ্রুত চলে আর ভুলের ভেতরের কথা লুকায়।
:::

**২. `.env` আর আসল environment দুটিতেই `PORT` থাকলে?**

::: details উত্তর
আসলটি জেতে, `.env` তা বদলায় না।
:::

**৩. `process.cwd()` কী?**

::: details উত্তর
যেখান থেকে চালানো হয়েছে। ফাইলটি কোথায় আছে তা নয়, সেটি `import.meta.dirname`।
:::

## হাতে-কলমে

`greet.js`: `--name` দিলে সেই নাম, না দিলে `$USER_NAME`, তাও না থাকলে ভুল বলে exit code 1।

::: details সমাধান
```js [greet.js]
import { parseArgs } from "node:util";
const { values } = parseArgs({ options: { name: { type: "string" } } });
const name = values.name ?? process.env.USER_NAME;
if (name) console.log(`Hello, ${name}`);
else {
  console.error("use --name or USER_NAME");
  process.exitCode = 1;
}
```
```bash
node greet.js --name Rina
USER_NAME=Mitu node greet.js
node greet.js; echo "code $?"
```

```text [আউটপুট]
Hello, Rina
Hello, Mitu
use --name or USER_NAME
code 1
```
:::

## রিভিশন

- Environment variable-এর type কী?
- `exit(1)` আর `exitCode = 1`-এর পার্থক্য?
- `config.js` এক জায়গায় রাখার লাভ কী?
