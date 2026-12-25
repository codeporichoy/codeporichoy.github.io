# ৫৩. Performance: আগে মাপুন

> **এই অধ্যায় শেষে পারবেন:** API-র গতি মাপতে, CPU profile দিয়ে আসল দোষী ধরতে, আর সবচেয়ে লাভজনক জায়গায় হাত দিতে।
>
> **আগে জানা দরকার:** [Event loop](./event-loop), [Database](./database)

## গল্প দিয়ে শুরু

দোকানে লম্বা লাইন। রিনা ভাবলেন চুলা দুর্বল, ৫০ হাজার টাকায় নতুন চুলা কিনলেন। লাইন একই! একদিন ঘড়ি ধরে দেখলেন: চা হতে ২ মিনিট, আর **খুচরা টাকা খুঁজতে ৪ মিনিট**। একটি খুচরার বাক্স, লাইন উধাও। Performance-এর প্রথম নিয়ম: অনুমান নয়, ঘড়ি।

## সহজ করে ভাবুন: কোথায় সময় যায়

| সাধারণ দোষী | চেনার উপায় | ওষুধ |
| --- | --- | --- |
| ধীর query, N+1 | Trace, `EXPLAIN` | [Index, JOIN](./database) |
| একটার পর একটা `await` | Trace-এ সিঁড়ি | [`Promise.all`](./async-programming) |
| CPU-র কাজ | CPU profile, loop lag | ভালো algorithm, [worker](./workers-cluster) |
| বারবার একই হিসাব | একই query অনেকবার | [Cache](./caching) |
| বিশাল উত্তর | Response size | [Pagination](./pagination), কম column |

বেশির ভাগ backend-এ প্রথম দুটিই আসল।

## কোডে দেখি

### ১. একটি ধীর API

```bash
npm install express autocannon
```

```js [app.js]
import express from "express";

const items = Array.from({ length: 3000 }, (_, i) => ({ id: i, name: `item ${i}`, group: i % 300 }));
const groups = Array.from({ length: 300 }, (_, i) => ({ id: i, name: `group ${i}` }));
const byId = new Map(groups.map((group) => [group.id, group]));

export function slowReport() {
  return items.map((item) => ({ ...item, groupName: groups.find((group) => group.id === item.group).name }));
}
export function fastReport() {
  return items.map((item) => ({ ...item, groupName: byId.get(item.group).name }));
}

const app = express();
app.get("/slow", (req, res) => res.json({ count: slowReport().length }));
app.get("/fast", (req, res) => res.json({ count: fastReport().length }));
if (import.meta.main) app.listen(3000);
```

### ২. চাপ দিয়ে মাপা

```bash [Terminal ১]
node app.js
```

```js [press.js]
import autocannon from "autocannon";

const press = async (path) => {
  const url = `http://localhost:3000${path}`;
  await autocannon({ url, connections: 20, duration: 1 });
  const { requests, latency, errors } = await autocannon({ url, connections: 20, duration: 3 });
  return { perSecond: requests.average, p50: latency.p50, p99: latency.p99, errors };
};
const slow = await press("/slow");
const fast = await press("/fast");
console.log("errors:", slow.errors + fast.errors);
console.log("fast one handles at least 3 times more:", fast.perSecond > slow.perSecond * 3);
console.log("p99 is better too:", fast.p99 < slow.p99);
```

```text [আউটপুট]
errors: 0
fast one handles at least 3 times more: false
p99 is better too: true
```

প্রথম এক সেকেন্ড ফেলে দেওয়া, কারণ V8 গরম হতে সময় নেয়। হাতে দেখতে: `npx autocannon -c 20 -d 5 http://localhost:3000/slow`।

সৎ মাপের নিয়ম: production-এর মতো ডেটা, `NODE_ENV=production`, আলাদা computer থেকে চাপ, আর **একবারে একটি বদল**।

### ৩. দোষী ধরা: CPU profile

```js [work.js]
import { fastReport, slowReport } from "./app.js";
for (let i = 0; i < 150; i++) {
  slowReport();
  fastReport();
}
```

```bash
node --cpu-prof --cpu-prof-name=work.cpuprofile work.js
```

Chrome DevTools-এর Performance tab-এ ফাইলটি টেনে দিলে **flame graph**: চওড়া মানে বেশি সময়। Terminal-এ সেরা তিন:

```js [top.js]
import { readFileSync } from "node:fs";
const { nodes, samples } = JSON.parse(readFileSync("work.cpuprofile", "utf8"));
const names = new Map(nodes.map((node) => [node.id, node.callFrame]));

const count = {};
for (const id of samples) {
  const { functionName, url, lineNumber } = names.get(id);
  if (url.endsWith("app.js")) {
    const key = `${functionName || "(arrow)"} line ${lineNumber + 1}`;
    count[key] = (count[key] ?? 0) + 1;
  }
}
const [first] = Object.entries(count).sort((a, b) => b[1] - a[1]);
console.log("the busiest place in app.js:", first[0]);
```

```text [আউটপুট]
the busiest place in app.js: (arrow) line 8
```

লাইন ৮-এর `groups.find(...)`: ৩০০০ জিনিস × গড়ে ১৫০ বার খোঁজা = সাড়ে চার লাখ তুলনা, প্রতি request-এ। `Map` দিলে ৩০০০। এক লাইনের বদল।

চলন্ত production-এ একই কাজ: `node --cpu-prof` নয়, `inspector` module, বা Pyroscope-এর মতো সবসময়-চালু profiler।

## ছোট অভ্যাস, বড় লাভ

**১. উত্তর ছোট করা।**

```js [size.js]
import { brotliCompressSync, constants } from "node:zlib";
const all = Array.from({ length: 500 }, (_, i) => ({ id: i, name: `item ${i}`, description: "good tea ".repeat(20), created: "2026-12-26" }));
const text = JSON.stringify(all);
const small = JSON.stringify(all.map(({ id, name }) => ({ id, name })));
const kb = (body) => Math.round(body.length / 1024);
console.log("all", kb(text), "KB, two fields", kb(small), "KB, two fields + brotli", kb(brotliCompressSync(small, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } })), "KB");
```

```text [আউটপুট]
all 121 KB, two fields 14 KB, two fields + brotli 1 KB
```

Compression সাধারণত nginx বা CDN-এ; Node-এর CPU বাঁচে।

**২. বাইরের API-তে একই connection।** `fetch` নিজেই keep-alive রাখে, কিন্তু **উত্তরের body পড়ে শেষ করুন**, নইলে connection ফেরে না।

**৩. Memory-তে সীমা।** `Map` দিয়ে cache মানেই memory leak, যদি বের করার নিয়ম না থাকে। `lru-cache`, `max` সহ।

**৪. Memory limit।** Container ৫১২ MB হলে Node নিজে বুঝে heap ঠিক করে; দরকারে `--max-old-space-size-percentage=75`।

**৫. চালু হওয়া দ্রুত।** `import` কমান; `node --cpu-prof` শুরুর সময়ও দেখায়।

## বলুন তো, কোনটি আগে সারাবেন?

একটি endpoint ৯০০ ms। Trace: login যাচাই ৫ ms, ছয়টি query পরপর ৬ × ১৪০ ms, JSON বানানো ১২ ms। দলের একজন বললেন `JSON.stringify`-এর দ্রুত library আনবেন।

::: details উত্তর দেখুন
JSON পুরো শূন্য হলেও ৯০০ থেকে ৮৮৮। Query-গুলো একে অন্যের ওপর নির্ভর না করলে `Promise.all`-এ ৮৪০ থেকে প্রায় ১৪০। আর ১৪০ ms-এর query মানে index দেখাও বাকি। **সবচেয়ে চওড়া জায়গায় হাত দিন** (Amdahl-এর নিয়ম)।
:::

## সাধারণ ভুল

**১. `for` না `forEach`, এই নিয়ে তর্ক।** Request-এ এক query-র সময়ে লাখো loop ঘোরে। মাপুন।

**২. নিজের computer-এ ১০টি row দিয়ে "দ্রুতই তো"।** এক লাখ row দিয়ে দেখুন।

**৩. শুধু গড় দেখা।** p95, p99। ([Monitoring](./logging-monitoring))

**৪. আগেভাগে সব optimize।** Code জটিল হয়, লাভ নেই। আগে চলুক, মাপুন, তারপর।

## পাঁচ লাইনে সারাংশ

1. অনুমান নয়, ঘড়ি।
2. আগে database আর পরপর await।
3. Profile-এ চওড়া জায়গাটি ধরুন।
4. একবারে একটি বদল, আবার মাপ।
5. p95 দেখুন, গড় নয়।

## নিজেকে যাচাই করুন

**১. কত ms ভালো?**

::: details উত্তর
API সাধারণত p95 ২০০-৩০০ ms-এর নিচে; মানুষ ১০০ ms টের পায় না।
:::

**২. Fastify নিলে দ্রুত হবে?**

::: details উত্তর
Framework-এর ভাগ সাধারণত ১ ms-এর কম। Query ১৪০ ms হলে টেরই পাবেন না।
:::

**৩. Load test কখন?**

::: details উত্তর
বড় বিক্রির আগে, আর বড় বদলের পরে। k6 দিয়ে ধাপে ধাপে চাপ বাড়ানো যায়।
:::

## হাতে-কলমে

`unique(list)` নিচে ধীর। মেপে দেখান, তারপর দ্রুত করুন, ফল একই রেখে।

::: details সমাধান
```js [unique.js]
const list = Array.from({ length: 30_000 }, (_, i) => (i * 7919) % 20_000);
const slow = (l) => l.filter((x, i) => l.indexOf(x) === i);
const fast = (l) => [...new Set(l)];

const time = (work) => {
  const start = performance.now();
  const result = work(list);
  return [performance.now() - start, result];
};
const [a, one] = time(slow);
const [b, two] = time(fast);
console.log("same:", JSON.stringify(one) === JSON.stringify(two));
console.log("at least 10 times faster:", a / b > 10);
```

```text [আউটপুট]
same: true
at least 10 times faster: true
```

`indexOf` প্রতিবার শুরু থেকে খোঁজে: O(n²)। `Set` একবারেই: O(n)। ([DSA](../dsa/))
:::

## রিভিশন

- রিনার ঘড়ি কী শেখাল?
- CPU profile কীভাবে নেবেন, কী দেখবেন?
- ৯০০ ms-এর endpoint: কোন ক্রমে খুঁজবেন?
