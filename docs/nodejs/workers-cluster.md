# ৫৪. Worker Thread ও Cluster: সব Core কাজে লাগানো

> **এই অধ্যায় শেষে পারবেন:** CPU-ভারী কাজ worker thread-এ দিতে, worker pool বানাতে, আর একই app-এর অনেক copy চালাতে।
>
> **আগে জানা দরকার:** [Node ভেতরে](./core-concepts), [Event loop](./event-loop)

## গল্প দিয়ে শুরু

রিনা একা সব অপেক্ষা সামলান, দারুণ। কিন্তু "পঞ্চাশ কেজি আদা কুচি করো" এলে? ছুরি হাতে তিনি আটকে, কেউ চা পায় না। দুটি পথ: পেছনের ঘরে একজন **কুচি করার লোক** রাখা (worker thread), বা পাশাপাশি **আরেকটি দোকান** খোলা (আরেকটি process)। প্রথমটি ভারী কাজের জন্য, দ্বিতীয়টি বেশি ভিড়ের জন্য।

## সহজ করে ভাবুন: কোন সমস্যায় কোনটি

| সমস্যা | উপায় |
| --- | --- |
| Database, network-এর অপেক্ষা | কিছুই না, `async` যথেষ্ট |
| ভারী হিসাব (ছবি, PDF, বড় JSON) | **Worker thread** |
| Request-ই বেশি, এক core ভরা | **আরও process** (cluster বা container) |
| কাজটি মিনিটের পর মিনিট | [Queue](./jobs-queues), আলাদা worker process |

## কোডে দেখি

### ১. আটকে যাওয়া দেখি, তারপর সারাই

```js [primes.js]
export function countPrimes(limit) {
  let count = 0;
  for (let n = 2; n < limit; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (prime) count++;
  }
  return count;
}
```

```js [worker.js]
import { parentPort } from "node:worker_threads";
import { countPrimes } from "./primes.js";

parentPort.on("message", ({ id, limit }) => {
  parentPort.postMessage({ id, result: countPrimes(limit) });
});
```

```js [one.js]
import { once } from "node:events";
import { Worker } from "node:worker_threads";
import { countPrimes } from "./primes.js";

const ticksDuring = async (work) => {
  let ticks = 0;
  const timer = setInterval(() => ticks++, 10);
  const result = await work();
  clearInterval(timer);
  return [result, ticks];
};

const [a, alone] = await ticksDuring(() => countPrimes(2_000_000));
const worker = new Worker(new URL("./worker.js", import.meta.url));
const [b, helped] = await ticksDuring(async () => {
  worker.postMessage({ id: 1, limit: 2_000_000 });
  return (await once(worker, "message"))[0].result;
});
console.log(a === b, "| main thread ticks alone:", alone, "| with a worker, more than 10:", helped > 10);
await worker.terminate();
```

```text [আউটপুট]
true | main thread ticks alone: 0 | with a worker, more than 10: true
```

নিজে করলে ঘড়ি একবারও টিক দেয়নি: সেই সময় সব request দাঁড়িয়ে। Worker-এ দিলে main thread খালি।

### ২. Pool: লোক রেখে দিন, বারবার নিয়োগ নয়

প্রতি worker চালু হতে সময় আর কয়েক MB লাগে। তাই কয়েকজন রেখে কাজ ভাগ করুন:

```js [pool.js]
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";

export class Pool {
  #idle = [];
  #queue = [];
  #jobs = new Map();
  #all = new Set();
  #next = 0;

  constructor(url, size = Math.max(1, availableParallelism() - 1)) {
    this.url = url;
    for (let i = 0; i < size; i++) this.#hire();
  }
  #hire() {
    const worker = new Worker(this.url);
    this.#all.add(worker);
    worker.on("message", ({ id, result }) => this.#finish(worker, (job) => job.resolve(result), id));
    worker.on("error", (error) => {
      this.#all.delete(worker);
      this.#idle = this.#idle.filter((other) => other !== worker);
      const id = worker.jobId;
      this.#jobs.get(id)?.reject(error);
      this.#jobs.delete(id);
      this.#hire();
    });
    this.#idle.push(worker);
    this.#give();
  }
  #finish(worker, settle, id) {
    settle(this.#jobs.get(id));
    this.#jobs.delete(id);
    this.#idle.push(worker);
    this.#give();
  }
  #give() {
    while (this.#idle.length && this.#queue.length) {
      const worker = this.#idle.pop();
      const { id, data } = this.#queue.shift();
      worker.jobId = id;
      worker.postMessage({ id, ...data });
    }
  }
  run(data) {
    const id = this.#next++;
    const { promise, resolve, reject } = Promise.withResolvers();
    this.#jobs.set(id, { resolve, reject });
    this.#queue.push({ id, data });
    this.#give();
    return promise;
  }
  close() {
    return Promise.all([...this.#all].map((worker) => worker.terminate()));
  }
}
```

```js [many.js]
import { Pool } from "./pool.js";
const pool = new Pool(new URL("./worker.js", import.meta.url), 3);

const limits = [100, 1000, 10_000, 100_000, 10];
console.log(await Promise.all(limits.map((limit) => pool.run({ limit }))));
await pool.close();
```

```text [আউটপুট]
[ 25, 168, 1229, 9592, 4 ]
```

পাঁচটি কাজ, তিনজন লোক, উত্তর ঠিক ক্রমে। আসল project-এ `piscina` package এই কাজই করে, আরও যত্নে।

### ৩. ডেটা পাঠানোর দাম

`postMessage` সব **copy** করে। বড় buffer হলে মালিকানা **দিয়ে** দিন:

```js [transfer.js]
import { MessageChannel } from "node:worker_threads";
const { port1, port2 } = new MessageChannel();
port2.once("message", (got) => {
  console.log("other side has", got.byteLength);
  port2.close();
});

const photo = new ArrayBuffer(50_000_000);
port1.postMessage(photo, [photo]);
console.log("we have", photo.byteLength);
```

```text [আউটপুট]
we have 0
other side has 50000000
```

Copy হয়নি, হাতবদল হয়েছে; তাই আমাদেরটি এখন শূন্য। দুজনেরই একসাথে লাগলে `SharedArrayBuffer`, আর তাতে গুনতে `Atomics.add`, নইলে [race](./concurrency)।

## Cluster: পাশাপাশি দোকান

```js [cluster.js]
import cluster from "node:cluster";
import { createServer } from "node:http";

if (cluster.isPrimary) {
  for (let i = 0; i < 3; i++) cluster.fork();
  cluster.on("exit", (worker, code) => {
    console.log(`a shop closed (${code}), opening another`);
    cluster.fork();
  });
} else {
  let served = 0;
  createServer((req, res) => {
    if (req.url === "/crash") process.exit(1);
    res.end(`shop ${cluster.worker.id}, customer ${++served}\n`);
  }).listen(3000);
}
```

```bash [Terminal ১]
node cluster.js
```

```bash
sleep 1
for i in 1 2 3 4 5 6; do curl localhost:3000; done | sort
curl localhost:3000/crash 2>/dev/null || echo "that one died"
curl localhost:3000 >/dev/null && echo "others still work"
```

```text [আউটপুট]
shop 1, customer 1
shop 1, customer 2
shop 2, customer 1
shop 2, customer 2
shop 3, customer 1
shop 3, customer 2
that one died
others still work
```

```text [Terminal ১]
a shop closed (1), opening another
```

`customer`-এর গুনতি প্রতি দোকানে **আলাদা**: process-রা memory ভাগ করে না। তাই session, cache, rate limit থাকবে [Redis](./caching)-এ বা database-এ।

| কোথায় চালান | কীভাবে অনেক copy |
| --- | --- |
| Docker, Kubernetes, cloud | **প্রতি container-এ এক process**, copy বাড়ায় platform |
| একটি খালি VPS | `cluster`, PM2 (`pm2 start app.js -i max`), বা systemd |

Container থাকলে `cluster` সাধারণত লাগে না।

## বলুন তো, কত দ্রুত হবে?

৮ core। কাজটি: বাইরের একটি API-তে ১০০টি `fetch`। ৮টি worker thread দিলে?

::: details উত্তর দেখুন
প্রায় একই। সময় যাচ্ছে **অপেক্ষায়**, CPU-তে নয়; এক thread-ই ১০০টি অপেক্ষা একসাথে রাখে। Worker শুধু CPU-র কাজে লাভ দেয়।
:::

## সাধারণ ভুল

**১. প্রতি request-এ `new Worker()`।** চালুর খরচ কাজের চেয়ে বেশি। Pool।

**২. Cluster-এ memory-তে session।** পরের request অন্য copy-তে, "logout হয়ে গেছি!"

**৩. ছোট হিসাব worker-এ।** পাঠানো-আনার খরচই বেশি। ১০-২০ ms-এর বেশি হলে ভাবুন।

## পাঁচ লাইনে সারাংশ

1. অপেক্ষায় async, হিসাবে worker, ভিড়ে process।
2. Worker বারবার নয়, pool।
3. postMessage copy করে, transfer হাতবদল।
4. Process-রা memory ভাগ করে না।
5. Container-এ এক process।

## নিজেকে যাচাই করুন

**১. `availableParallelism()` না `cpus().length`?**

::: details উত্তর
প্রথমটি; কতটুকু পাওয়া যাচ্ছে তা বলে। তবে container-এর CPU limit সব সময় ধরে না, দরকারে setting দিন।
:::

**২. `child_process` কখন?**

::: details উত্তর
অন্য program চালাতে (`ffmpeg`)। `execFile`, `exec` নয়, নইলে shell injection।
:::

**৩. Worker crash করলে main বাঁচে?**

::: details উত্তর
হ্যাঁ, `error` event ধরলে।
:::

## হাতে-কলমে

`countPrimes(2_000_000)` চার ভাগে চারজন worker-কে দিন, যোগফল মেলান। ভাগ সমান হলে কাজও কি সমান?

::: details সমাধান
```js [split.js]
import { once } from "node:events";
import { Worker } from "node:worker_threads";

const code = `
  const { parentPort, workerData: [from, to] } = require("node:worker_threads");
  let count = 0;
  for (let n = Math.max(2, from); n < to; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (prime) count++;
  }
  parentPort.postMessage(count);
`;
const parts = [0, 1, 2, 3].map((i) => [i * 500_000, (i + 1) * 500_000]);
const counts = await Promise.all(
  parts.map(async (workerData) => (await once(new Worker(code, { eval: true, workerData }), "message"))[0]),
);
console.log(counts, counts.reduce((a, b) => a + b));
```

```text [আউটপুট]
[ 41538, 36960, 35657, 34778 ] 148933
```

সমান নয়: বড় সংখ্যা যাচাই ধীর, শেষ ভাগটি সবার পরে শেষ হয়। তাই ছোট ছোট অনেক টুকরো করে pool-এ দেওয়া ভালো।
:::

## রিভিশন

- Worker thread আর cluster: কার জন্য কোনটি?
- Transfer-এর পরে নিজের buffer-এর কী হয়?
- ১০০টি `fetch`-এ worker লাভ দেয় না কেন?
