# ১২. Stream: বালতি নয়, পাইপ

> **এই অধ্যায় শেষে পারবেন:** ১০ GB-র ফাইলও কয়েক MB memory দিয়ে পড়তে, বদলাতে আর পাঠাতে।
>
> **আগে জানা দরকার:** [Buffer](./buffers), [EventEmitter](./events)

## গল্প দিয়ে শুরু

পুকুর থেকে বাড়িতে পানি আনতে হবে। একজন বলল, "বিশাল ট্যাংক কিনে পুরো পুকুর ভরো, তারপর টানো।" আরেকজন একটি **পাইপ** বসাল। পানি আসছে, পথেই ছাঁকনিতে পরিষ্কার হচ্ছে, বালতিতে পড়ছে। পুকুর যত বড়ই হোক, পাইপ একই।

## সহজ করে ভাবুন: চার রকম পাইপ

| ধরন | কাজ | উদাহরণ |
| --- | --- | --- |
| **Readable** | বেরোয় | ফাইল পড়া, `request` |
| **Writable** | ঢোকে | ফাইল লেখা, `response` |
| **Transform** | ঢোকে, বদলে বেরোয় | gzip, ছাঁকনি |
| **Duplex** | দুদিকে | network socket |

**Backpressure**: বালতি ভরে গেলে পাইপকে বলা, "একটু থামো।"

## কোডে দেখি

### ১. পার্থক্যটা দেখি

```js [make.js]
import { createWriteStream } from "node:fs";
import { once } from "node:events";

const file = createWriteStream("big.csv");
file.write("item,price\n");
for (let i = 0; i < 3_000_000; i++) {
  const full = !file.write(`item-${i},${(i * 7) % 100}\n`);
  if (full) await once(file, "drain");
}
file.end();
await once(file, "finish");
```

```bash
node make.js
ls -lh big.csv | awk '{ print $5 }'
```

```text [আউটপুট]
45M
```

`write` যখন `false` দেয়, তার মানে "ভরে গেছে, একটু থামো"। `drain` মানে "আবার দাও"। এটিই backpressure।

```js [memory.js]
import { readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";

const before = process.memoryUsage().rss;
let bytes = 0;
if (process.argv[2] === "bucket") {
  bytes = (await readFile("big.csv")).length;
} else {
  for await (const chunk of createReadStream("big.csv")) bytes += chunk.length;
}
const used = (process.memoryUsage().rss - before) / 1024 / 1024;
console.log(`${bytes} bytes, ${used > 30 ? "a lot of" : "little"} memory`);
```

```bash
node memory.js bucket
node memory.js pipe
```

```text [আউটপুট]
46588901 bytes, a lot of memory
46588901 bytes, little memory
```

### ২. `pipeline`: পাইপ জোড়া

```js
import { createReadStream, createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";

await pipeline(createReadStream("big.csv"), createGzip(), createWriteStream("big.csv.gz"));
const [a, b] = [await stat("big.csv"), await stat("big.csv.gz")];
console.log(`${Math.round(a.size / b.size)} times smaller`);
```

```text [আউটপুট]
6 times smaller
```

`pipeline` তিনটি কাজ করে: backpressure সামলায়, ভুল ধরে, আর যেকোনোটি ভাঙলে **সবগুলো বন্ধ** করে। পুরোনো `.pipe()` শেষ দুটি করে না, তাই ফাইল খোলা থেকে যেত।

### ৩. লাইন ধরে ধরে

```js
import { open } from "node:fs/promises";

const file = await open("big.csv");
let count = 0;
let total = 0;
for await (const line of file.readLines()) {
  if (count++ === 0) continue;
  total += Number(line.split(",")[1]);
}
console.log(count - 1, "rows, total", total);
```

```text [আউটপুট]
3000000 rows, total 148500000
```

৩০ লাখ লাইন, একটিমাত্র লাইন একবারে memory-তে।

### ৪. নিজের ছাঁকনি: generator দিয়ে

```js
import { createReadStream, createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";

async function* lines(source) {
  let rest = "";
  for await (const chunk of source.setEncoding("utf8")) {
    const parts = (rest + chunk).split("\n");
    rest = parts.pop();
    yield* parts;
  }
  if (rest) yield rest;
}
async function* cheap(source) {
  for await (const line of source) {
    if (line.endsWith(",0")) yield line + "\n";
  }
}
await pipeline(createReadStream("big.csv"), lines, cheap, createWriteStream("free.csv"));
console.log((await readFile("free.csv", "utf8")).split("\n").slice(0, 2));
```

```text [আউটপুট]
[ 'item-0,0', 'item-100,0' ]
```

`Transform` class বানাতে হয় না, একটি `async function*` যথেষ্ট। `rest` কেন? লাইনের মাঝখানে টুকরো কাটতে পারে।

### ৫. Server-এ

```js [server.js]
import { createReadStream } from "node:fs";
import { createServer } from "node:http";
import { pipeline } from "node:stream/promises";

createServer(async (request, response) => {
  try {
    await pipeline(createReadStream("big.csv"), response);
  } catch (error) {
    if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") console.error(error);
  }
}).listen(3000);
```

```bash [Terminal ১]
node server.js
```

```bash
curl localhost:3000 2>/dev/null | head -3
```

```text [আউটপুট]
item,price
item-0,0
item-1,7
```

`head` মাঝপথেই চলে গেল, তবু server দাঁড়িয়ে আছে আর ফাইলটি নিজে বন্ধ হয়েছে।

## বলুন তো, কোনটিতে memory ফাটবে?

(ক) `response.end(await readFile("movie.mp4"))` (খ) `pipeline(createReadStream("movie.mp4"), response)`। সিনেমা ২ GB, দর্শক ২০ জন।

::: details উত্তর দেখুন
**(ক)**: ২০ × ২ GB = ৪০ GB। (খ)-এ প্রতি দর্শকে মোটামুটি ৬৪ KB-র কয়েক টুকরো।
:::

## সাধারণ ভুল

**১. `a.pipe(b).pipe(c)`।** মাঝখানে ভুল হলে কেউ ধরে না। `pipeline`।

**২. `write()`-এর ফল না দেখা।** Memory-তে জমতেই থাকে।

**৩. ছোট JSON-এ stream।** বাড়তি ঝামেলা। কয়েক MB পর্যন্ত `readFile` ঠিক আছে।

## পাঁচ লাইনে সারাংশ

1. বালতি নয়, পাইপ।
2. `pipeline` দিয়ে জোড়া দিন।
3. Backpressure মানে "একটু থামো"।
4. `async function*`-ই ছাঁকনি।
5. লাইন ধরে: `file.readLines()`।

## নিজেকে যাচাই করুন

**১. Web Streams (`ReadableStream`)?**

::: details উত্তর
Browser আর `fetch`-এর ধরন। `Readable.fromWeb()` ও `toWeb()` দিয়ে বদলানো যায়।
:::

**২. একটি stream দুবার পড়া যায়?**

::: details উত্তর
না, পানি বয়ে গেছে। নতুন করে খুলুন।
:::

**৩. `highWaterMark` কী?**

::: details উত্তর
বালতির মাপ। ফাইলে সাধারণত ৬৪ KB।
:::

## হাতে-কলমে

পাইপ দিয়ে আসা লেখার প্রতিটি লাইনের আগে নম্বর বসান, `cat -n`-এর মতো।

::: details সমাধান
```js [number.js]
import { createInterface } from "node:readline";

let n = 0;
for await (const line of createInterface({ input: process.stdin })) {
  console.log(`${++n}  ${line}`);
}
```
```bash
printf 'tea\ncake\n' | node number.js
```

```text [আউটপুট]
1  tea
2  cake
```
:::

## রিভিশন

- Backpressure কী, পানির ভাষায়?
- `pipeline` কোন তিনটি কাজ করে?
- লাইন ভাগ করতে `rest` কেন লাগে?
