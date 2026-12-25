# ৭. Node ভেতরে কীভাবে চলে

> **এই অধ্যায় শেষে পারবেন:** এক thread দিয়ে হাজার খদ্দের কীভাবে সামলায় তা বোঝাতে, আর কোন কোড server-কে আটকে দেয় তা চিনতে।
>
> **আগে জানা দরকার:** [Process](./process-env)

## গল্প দিয়ে শুরু

দুই চায়ের দোকান। প্রথমটিতে প্রতি খদ্দেরের জন্য একজন কর্মচারী: চা চড়িয়ে সামনে দাঁড়িয়ে থাকে, যতক্ষণ না ফোটে। ৫০ খদ্দের মানে ৫০ কর্মচারী। দ্বিতীয়টিতে রিনা একা: চুলায় বসিয়ে **টিকিট** নেয়, পরেরজনের order নেয়, কেতলি বাঁশি দিলে ফিরে আসে। একা, তবু কেউ দাঁড়িয়ে নেই। রিনা হলো Node.js।

## সহজ করে ভাবুন: এক রিনা, অনেক চুলা

```mermaid
flowchart LR
  C[আপনার কোড, এক thread] -->|"ফাইল পড়ো"| L["libuv ও OS: অনেক কাজ একসাথে"]
  L -->|"হয়ে গেছে"| Q[সারি]
  Q -->|"হাত খালি হলে"| C
```

- **V8**: JavaScript বোঝে ও চালায় (Chrome-এরটিই)
- **libuv**: অপেক্ষার কাজ সামলায়: network, ফাইল, timer
- **Event loop**: রিনার চক্কর। "কোন কেতলি বাঁশি দিল?"

## কোডে দেখি

### ১. অপেক্ষা মানে আটকে থাকা নয়

```js
import { setTimeout as sleep } from "node:timers/promises";

async function makeTea(name) {
  await sleep(1000);
  return `${name}'s tea`;
}
const start = Date.now();
const teas = await Promise.all(["Rina", "Mitu", "Karim"].map(makeTea));
console.log(teas, Math.round((Date.now() - start) / 1000), "second");
```

```text [আউটপুট]
[ "Rina's tea", "Mitu's tea", "Karim's tea" ] 1 second
```

তিনটি এক সেকেন্ডের কাজ, মোট এক সেকেন্ড। এক thread-এই!

### ২. কোন ক্রমে?

```js
console.log("1. order");
setTimeout(() => console.log("4. kettle whistles"), 0);
Promise.resolve().then(() => console.log("3. small note"));
console.log("2. next customer");
```

```text [আউটপুট]
1. order
2. next customer
3. small note
4. kettle whistles
```

হাতের কোড **পুরো শেষ** হলে তবেই সারির দিকে তাকায়। `0` মিলিসেকেন্ড দিলেও নয়। বিস্তারিত [অধ্যায় ১৬-তে](./event-loop)।

### ৩. যা সবাইকে আটকে দেয়

```js [slow.js]
import { createServer } from "node:http";

function heavy() {
  let sum = 0;
  for (let i = 0; i < 3e9; i++) sum += i;
  return sum;
}
createServer((request, response) => {
  if (request.url === "/heavy") heavy();
  response.end("ok\n");
}).listen(3000);
```

```bash [Terminal ১]
node slow.js
```

```bash
seconds() { curl -s -o /dev/null -w '%{time_total}' localhost:3000/$1; }
echo "alone: $(seconds quick | cut -c1-3) s"
curl -s localhost:3000/heavy > /dev/null &
sleep 0.2
seconds quick | awk '{ print ($1 > 0.5) ? "while heavy runs: waits its turn" : "still fast" }'
wait
```

```text [আউটপুট]
alone: 0.0 s
while heavy runs: waits its turn
```

`/quick` কোনো কাজই করে না, তবু দাঁড়িয়ে রইল, কারণ **একমাত্র রিনা** যোগ করতে ব্যস্ত। এক খদ্দেরের ভারী হিসাব সবার server থামায়।

### ৪. নিয়ম: অপেক্ষা ঠিক আছে, হিসাব সাবধান

| আটকায় না | আটকায় |
| --- | --- |
| `await readFile(...)` | `readFileSync(...)` |
| Database, `fetch` | কোটি বার ঘোরা loop |
| `setTimeout` | বিশাল `JSON.parse` |
| `await scrypt(...)` | `scryptSync(...)`, জটিল regex |

`...Sync` চালুর সময় (setting পড়া) ঠিক আছে, request-এর ভেতরে নয়। ভারী হিসাব সত্যিই লাগলে [Worker thread](./workers-cluster)।

### ৫. পেছনে কি একজনই?

পুরোপুরি নয়। Network সামলায় OS নিজে। কিন্তু ফাইল, `dns.lookup`, আর কিছু crypto যায় libuv-এর ছোট একটি দলে, শুরুতে **৪ জন**:

```js [pool.js]
import { pbkdf2 } from "node:crypto";

const start = performance.now();
const done = [];
for (let i = 0; i < 4; i++) {
  pbkdf2("password", "salt", 1_500_000, 64, "sha512", () => {
    done.push(performance.now() - start);
    if (done.length === 4) console.log(done[3] > done[0] * 2 ? "one by one" : "together");
  });
}
```

```bash
UV_THREADPOOL_SIZE=1 node pool.js
node pool.js
```

```text [আউটপুট]
one by one
together
```

দলে একজন হলে চারটি কাজ একের পর এক, চারজন হলে একসাথে। পঞ্চম কাজটি এলে সে লাইনে দাঁড়াবে।

## বলুন তো, কতক্ষণ?

```js
import { setTimeout as sleep } from "node:timers/promises";
const start = Date.now();
for (const cup of [1, 2, 3]) await sleep(200);
console.log(Math.round((Date.now() - start) / 100) * 100);
```

::: details উত্তর দেখুন
```text [আউটপুট]
600
```

৬০০ ms। `for`-এর ভেতরে `await` মানে একটি শেষ হলে তবে পরেরটি। একসাথে চাইলে `Promise.all`।
:::

## সাধারণ ভুল

**১. "Node single-threaded, তাই ধীর"।** অপেক্ষার কাজে দ্রুত, হিসাবের কাজে নয়।

**২. `async` লিখলেই ভারী কাজ পেছনে যায় ভাবা।** `async` শুধু অপেক্ষাকে সুন্দর করে। Loop তবু এখানেই চলে।

**৩. Request-এর ভেতরে `readFileSync`।** প্রতিটি খদ্দের দাঁড়িয়ে থাকে।

## পাঁচ লাইনে সারাংশ

1. আপনার কোড এক thread-এ।
2. অপেক্ষার কাজ অন্যরা করে।
3. হাতের কোড শেষ হলে তবে সারি।
4. ভারী হিসাব সবাইকে আটকায়।
5. `Sync` শুধু চালুর সময়।

## নিজেকে যাচাই করুন

**১. PHP বা Java-র সাথে পার্থক্য?**

::: details উত্তর
ওখানে সাধারণত প্রতি request-এ একটি thread বা process। Node-এ এক thread সবার, তাই memory কম লাগে, কিন্তু কেউ আটকালে সবাই আটকায়।
:::

**২. ৮ core থাকলে ৭টি বসে থাকে?**

::: details উত্তর
একটি process-এ বেশির ভাগই। কয়েকটি process চালান: [cluster](./workers-cluster)।
:::

**৩. Event loop আটকাচ্ছে কি না জানব কীভাবে?**

::: details উত্তর
`monitorEventLoopDelay`, [Performance](./performance)-এ।
:::

## হাতে-কলমে

১ থেকে ১০ কোটি পর্যন্ত যোগ করুন ভাগে ভাগে, যাতে মাঝখানে একটি `setInterval` চলতে পারে।

::: details সমাধান
```js
import { setImmediate as breathe } from "node:timers/promises";

let ticks = 0;
const timer = setInterval(() => ticks++, 5);
let sum = 0;
for (let i = 1; i <= 1e8; i++) {
  sum += i;
  if (i % 1e6 === 0) await breathe();
}
clearInterval(timer);
console.log(sum, ticks > 5 ? "others got a turn" : "blocked");
```

```text [আউটপুট]
5000000050000000 others got a turn
```
প্রতি দশ লাখে একবার নিশ্বাস, তখন বাকিরা সুযোগ পায়।
:::

## রিভিশন

- রিনার গল্পে কেতলি, টিকিট আর বাঁশি কী কী?
- কোন তিন ধরনের কোড server আটকায়?
- Thread pool কোন কাজে লাগে, শুরুতে কত জন?
