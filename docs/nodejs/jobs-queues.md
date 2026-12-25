# ৪৬. Background Job: BullMQ

> **এই অধ্যায় শেষে পারবেন:** ধীর কাজ request থেকে সরিয়ে queue-তে দিতে, ব্যর্থ হলে আবার চালাতে, আর নির্দিষ্ট সময়ে কাজ চালাতে।
>
> **আগে জানা দরকার:** [Cache ও Redis](./caching), [Error handling](./error-handling)

## গল্প দিয়ে শুরু

বিয়ের কার্ডের দোকানে order দিলে আপনাকে ছাপা শেষ হওয়া পর্যন্ত দাঁড় করায় না। একটি **রসিদ** দেয়, order ঝোলে দেয়ালের তারে, পেছনের ঘরে কারিগর একটি একটি করে নামান। কালি ফুরালে order তারেই থাকে, পরে আবার। ভিড় বাড়লে আরেকজন কারিগর। তারটি queue, কারিগর worker, রসিদ job id।

## সহজ করে ভাবুন: কোনটি queue-তে যাবে

| Request-এই | Queue-তে |
| --- | --- |
| Order save | রসিদের email |
| Login | ছবি ছোট করা, PDF |
| দাম হিসাব | বাইরের ধীর API |
| | প্রতি রাতের report |

প্রশ্ন একটিই: **ব্যবহারকারী কি এর ফলের জন্য দাঁড়াবেন?**

## কোডে দেখি

### ১. তার আর কারিগর

```bash
npm install bullmq ioredis
```

```js [queue.js]
import { Queue } from "bullmq";

export const connection = { url: process.env.REDIS_URL ?? "redis://localhost:6379" };

export const emails = new Queue("emails", {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 200 },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  },
});
```

```js [worker.js]
import { UnrecoverableError, Worker } from "bullmq";
import { connection } from "./queue.js";

const worker = new Worker(
  "emails",
  async (job) => {
    const { to, order } = job.data;
    console.log(`order ${order}, try ${job.attemptsMade + 1}`);
    if (!to.includes("@")) throw new UnrecoverableError("bad address");
    if (order === 2 && job.attemptsMade === 0) throw new Error("mail server is busy");
    return `sent to ${to}`;
  },
  { connection, concurrency: 5 },
);
worker.on("completed", (job, result) => console.log(`order ${job.data.order}: ${result}`));
worker.on("failed", (job, error) => console.log(`order ${job?.data.order}: ${error.message}`));
worker.on("error", (error) => console.error(error.message));

process.on("SIGTERM", async () => {
  await worker.close();
  console.log("worker finished its jobs");
  process.exit();
});
```

```js [add.js]
import { emails } from "./queue.js";
for (const [order, to] of [[1, "rina@example.com"], [2, "mitu@example.com"], [3, "nobody"]]) {
  await emails.add("receipt", { order, to }, { jobId: `receipt-${order}` });
}
await emails.add("receipt", { order: 1, to: "rina@example.com" }, { jobId: "receipt-1" });
console.log(await emails.getJobCounts("waiting", "failed", "completed"));
await emails.close();
```

```bash
node add.js
```

```text [আউটপুট]
{ waiting: 3, failed: 0, completed: 0 }
```

চারবার `add`, job তিনটি: একই `jobId` দুবার বসে না। Worker এখনো চালুই হয়নি, তবু order তারে ঝুলছে।

```bash [Terminal ১]
node worker.js
```

```bash
sleep 2
```

```text [Terminal ১]
order 1, try 1
order 2, try 1
order 3, try 1
order 2: mail server is busy
order 3: bad address
order 1: sent to rina@example.com
order 2, try 2
order 2: sent to mitu@example.com
```

- **Order ২**: সাময়িক সমস্যা, একটু পরে নিজে থেকে আবার, এবার সফল
- **Order ৩**: `UnrecoverableError`, ঠিকানাই ভুল, আবার চেষ্টা বৃথা
- `exponential`: ২০০ ms, ৪০০ ms, ৮০০ ms, যাতে অসুস্থ mail server-কে চেপে না ধরে

### ২. কাজ দুবার চলতে পারে

Email গেল, কিন্তু "শেষ" লেখার আগেই worker মরল। BullMQ ভাববে হয়নি, আবার চালাবে। তাই প্রতি job **দুবার চললেও ক্ষতি নেই** এমন লিখুন ([idempotent](./rest-api)):

```js [চালাবেন না]
const first = await redis.set(`sent:receipt:${order}`, 1, "NX", "EX", 7 * 86_400);
if (!first) return "already sent";
await mailer.send(...);
```

Payment-এর মতো কাজে বাইরের সেবাকেই `Idempotency-Key: receipt-${order}` দিন।

### ৩. পরে, আর বারবার

```js [schedule.js]
import { Queue, QueueEvents, Worker } from "bullmq";
import { connection, emails } from "./queue.js";

const queue = new Queue("shop", { connection });
const worker = new Worker("shop", async (job) => console.log(job.name, job.data), { connection });
const events = new QueueEvents("shop", { connection });
await events.waitUntilReady();

const later = await queue.add("remind", { phone: "01711" }, { delay: 300 });
console.log("state:", await later.getState());
await later.waitUntilFinished(events);
console.log("state:", await later.getState());

await queue.upsertJobScheduler("night-report", { pattern: "0 0 23 * * *", tz: "Asia/Dhaka" }, { name: "report", data: {} });
const [plan] = await queue.getJobSchedulers();
console.log(plan.key, new Date(plan.next).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka" }));

for (const thing of [worker, events, queue, emails]) await thing.close();
```

```text [আউটপুট]
state: delayed
remind { phone: '01711' }
state: completed
night-report 23:00:00
```

`setInterval` দিয়ে রাতের কাজ করলে তিনটি copy মানে তিনটি report, আর restart-এ সময় হারায়। Scheduler থাকে Redis-এ, একবারই চলে।

## চালানোর সময়

- **Worker আলাদা process**, আলাদা container। API-র সাথে রাখলে ভারী কাজ API-কেও থামায়
- **Data ছোট**: পুরো ছবি নয়, ছবির id। Job চলার সময় database থেকে তাজা তথ্য নিন
- **`removeOnComplete`** না দিলে Redis ভরে যায়
- Redis-এ `maxmemory-policy noeviction` আর AOF চালু, নইলে job হারাতে পারে
- **দেখুন**: কতগুলো অপেক্ষায়, সবচেয়ে পুরোনোটির বয়স, কতগুলো ব্যর্থ। Bull Board এটি দেখায়
- CPU-ভারী কাজ (video) হলে `new Worker("video", "./video.js")`, আলাদা process-এ চলে

Redis নেই, PostgreSQL আছে? `pg-boss` একই কাজ করে `FOR UPDATE SKIP LOCKED` দিয়ে, আর order-এর সাথে একই [transaction](./transactions)-এ job লেখা যায়।

## বলুন তো, কী সমস্যা?

```js [চালাবেন না]
app.post("/orders", async (req, res) => {
  await client.query("BEGIN");
  const order = await save(client, req.body);
  await emails.add("receipt", { order: order.id });
  await client.query("COMMIT");
  res.status(201).json(order);
});
```

::: details উত্তর দেখুন
Worker এত দ্রুত যে `COMMIT`-এর আগেই order খুঁজতে পারে, পাবে না। আর `COMMIT` ব্যর্থ হলে নেই-order-এর রসিদ যাবে। Job যোগ করুন `COMMIT`-এর **পরে**। দুটিই নিশ্চিত চাইলে [outbox](./message-queues)।
:::

## সাধারণ ভুল

**১. `sendMail(...)` `await` ছাড়া ছেড়ে দেওয়া, "background"।** Process থামলে হারায়, ব্যর্থ হলে কেউ জানে না।

**২. Job-এর ফল request-এ `waitUntilFinished`।** তাহলে queue কেন? ২০২ আর job id দিন, client পরে জিজ্ঞেস করুক।

**৩. অসীম `attempts`।** ভাঙা job চিরকাল ঘোরে। সীমা দিন, আর ব্যর্থ তালিকা কেউ দেখুক।

## পাঁচ লাইনে সারাংশ

1. যার জন্য দাঁড়ায় না, তা queue-তে।
2. সাময়িক ভুলে আবার, স্থায়ী ভুলে থামা।
3. Job দুবার চলতে পারে, তৈরি থাকুন।
4. Worker আলাদা process।
5. Commit-এর পরে job।

## নিজেকে যাচাই করুন

**১. Email পাঠাবে কে?**

::: details উত্তর
`nodemailer` দিয়ে SMTP, বা Resend/SES-এর API। নিজের computer-এ Mailpit দিয়ে দেখুন।
:::

**২. Queue-র কাজের ক্রম থাকে?**

::: details উত্তর
শুরু হয় ক্রমে, শেষ নয় (`concurrency` ৫)। কঠোর ক্রম চাইলে `concurrency: 1`।
:::

**৩. BullMQ না RabbitMQ?**

::: details উত্তর
একই Node app-এর কাজ: BullMQ। অনেক service-এর কথাবার্তা: [পরের অধ্যায়](./message-queues)।
:::

## হাতে-কলমে

`nodemailer` দিয়ে সত্যিকার email পাঠান, নিজের computer-এর নকল ডাকবাক্সে (Mailpit), তারপর তার API দিয়ে দেখুন পৌঁছাল কি না।

::: details সমাধান
```bash [চালাবেন না]
docker run --name mail -p 1025:1025 -p 8025:8025 -d axllent/mailpit
```

```bash
npm install nodemailer
```

```js [mail.js]
import nodemailer from "nodemailer";
const mailer = nodemailer.createTransport({ host: "localhost", port: 1025 });
await mailer.sendMail({
  from: "Rina Tea <shop@example.com>",
  to: "mitu@example.com",
  subject: "আপনার রসিদ",
  text: "মোট ৫৫ টাকা। ধন্যবাদ!",
});
const { messages } = await (await fetch("http://localhost:8025/api/v1/messages")).json();
console.log(messages[0].Subject, "->", messages[0].To[0].Address);
```

```text [আউটপুট]
আপনার রসিদ -> mitu@example.com
```

Browser-এ `http://localhost:8025` খুললে চিঠিটি চোখেও দেখবেন।
:::

## রিভিশন

- কোন কাজ queue-তে যাবে, এক প্রশ্নে?
- Job কেন দুবার চলতে পারে?
- `setInterval` দিয়ে রাতের report কেন নয়?
