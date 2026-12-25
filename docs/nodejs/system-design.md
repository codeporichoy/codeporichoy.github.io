# ৫৯. System Design: একটি থেকে লাখো

> **এই অধ্যায় শেষে পারবেন:** একটি app-কে ধাপে ধাপে বড় করতে, মোটামুটি হিসাব কষতে, আর প্রতি ধাপে কী ভাঙে ও কী যোগ হয় বলতে।
>
> **আগে জানা দরকার:** এই বইয়ের [Database](./database), [Cache](./caching), [Queue](./jobs-queues)

## গল্প দিয়ে শুরু

এক চায়ের দোকান থেকে একশো শাখা একদিনে হয় না। প্রথমে লাইন লম্বা হয় (আরও লোক), তারপর এক খাতায় সবাই লিখতে গিয়ে ধাক্কা (খাতার copy), তারপর এক শহর থেকে সব চালানো যায় না। প্রতি ধাপে রিনা **ঠিক যেখানে আটকাচ্ছে** সেখানেই হাত দেন। প্রথম দিনেই একশো শাখার অফিস বানালে চা বেচার টাকাই থাকত না।

## সহজ করে ভাবুন: আগে খামের পেছনে হিসাব

```js
const people = 1_000_000;
const perPerson = 20;
const average = (people * perPerson) / 86_400;
console.log("average:", Math.round(average), "requests per second");
console.log("busy hour, about 5 times:", Math.round(average * 5));
console.log("one year of orders, 500 bytes each:", (people * 0.1 * 365 * 500) / 1e9, "GB");
```

```text [আউটপুট]
average: 231 requests per second
busy hour, about 5 times: 1157
one year of orders, 500 bytes each: 18.25 GB
```

দিনে দশ লাখ মানুষ শুনতে ভয়ংকর, আসলে ব্যস্ত সময়ে সেকেন্ডে হাজারখানেক request। একটি ভালো server আর ঠিকঠাক index অনেক দূর যায়।

## কোডে দেখি

### ১. ধাপে ধাপে

```mermaid
flowchart LR
  U[মানুষ] --> CDN --> LB[Load balancer] --> A1[App] & A2[App] & A3[App]
  A1 & A2 & A3 --> R[(Redis)]
  A1 & A2 & A3 --> P[(Primary DB)] --> RR[(Read replica)]
  A1 & A2 & A3 --> Q[Queue] --> W[Worker]
```

| মানুষ | কী ভাঙে | কী যোগ করেন |
| --- | --- | --- |
| ১০০ | কিছুই না | এক server, এক PostgreSQL |
| ১০ হাজার | ধীর query, deploy-এ বন্ধ | Index, দুটি copy + load balancer, managed DB |
| ১ লাখ | Database-এ পড়ার চাপ | CDN, Redis cache, queue + worker |
| ১০ লাখ | Primary-তে পড়া | Read replica, connection pooler |
| কোটি | Primary-তে **লেখা** | পুরোনো ডেটা আলাদা, partition, শেষে shard; module → service |

ডান দিকের প্রতিটির দাম আছে। বাঁ দিকের কষ্ট না এলে ডান দিকটি আনবেন না।

### ২. Replica-র ফাঁদ

```js [replica.js]
import { setTimeout as sleep } from "node:timers/promises";
const primary = new Map();
const replica = new Map();
const write = (key, value) => {
  primary.set(key, value);
  setTimeout(() => replica.set(key, value), 100);
};

const wroteAt = new Map();
const save = (user, value) => {
  write(user, value);
  wroteAt.set(user, Date.now());
};
const read = (reader, key) => (Date.now() - (wroteAt.get(reader) ?? 0) < 1000 ? primary : replica).get(key);

save("rina", "new photo");
console.log("naive read:", replica.get("rina"));
console.log("rina sees:", read("rina", "rina"), "| mitu sees:", read("mitu", "rina"));
await sleep(150);
console.log("later, mitu sees:", read("mitu", "rina"));
```

```text [আউটপুট]
naive read: undefined
rina sees: new photo | mitu sees: undefined
later, mitu sees: new photo
```

Replica একটু পিছিয়ে থাকে। ছবি বদলে refresh দিয়ে পুরোনো ছবি দেখলে মানুষ ভাবে ব্যর্থ। সমাধান: **নিজের লেখা** কিছুক্ষণ primary থেকে পড়ুন। অন্যদের এক সেকেন্ড দেরি সয়।

### ৩. কোন shard-এ? Consistent hashing

```js [shard.js]
import { createHash } from "node:crypto";
const number = (text) => createHash("md5").update(text).digest().readUInt32BE(0);

const simple = (key, count) => number(key) % count;
const ring = (names) => {
  const points = names.flatMap((name) => Array.from({ length: 100 }, (_, i) => [number(`${name}#${i}`), name])).sort((a, b) => a[0] - b[0]);
  return (key) => (points.find(([at]) => at >= number(key)) ?? points[0])[1];
};

const keys = Array.from({ length: 5000 }, (_, i) => `user-${i}`);
const moved = (before, after) => `${Math.round((keys.filter((key) => before(key) !== after(key)).length / keys.length) * 100)}% moved`;

console.log("modulo, 4 -> 5:", moved((k) => simple(k, 4), (k) => simple(k, 5)));
console.log("ring,   4 -> 5:", moved(ring(["a", "b", "c", "d"]), ring(["a", "b", "c", "d", "e"])));
```

```text [আউটপুট]
modulo, 4 -> 5: 79% moved
ring,   4 -> 5: 21% moved
```

`% 4` থেকে `% 5` করলে প্রায় সবার ঘর বদলায়, cache একসাথে খালি। Ring-এ শুধু নতুন ঘরের ভাগটুকু। Redis Cluster একই ধারণার আরেক রূপ (hash slot)।

## প্রশ্ন এলে কীভাবে এগোবেন

"একটি link ছোট করার সেবা design করুন।" ছয় ধাপ:

1. **জিজ্ঞেস করুন**: কত লেখা, কত পড়া? Link কি মোছে? হিসাব লাগবে?
2. **সংখ্যা**: দিনে ১ লাখ নতুন (সেকেন্ডে ~১), ১ কোটি পড়া (~১১৬, ব্যস্ত সময়ে ৬০০)। **পড়াই ১০০ গুণ**
3. **API**: `POST /links`, `GET /:code` → ৩০২
4. **ডেটা**: `links(code PRIMARY KEY, url, user_id, created_at)`
5. **ছবি**: app → Redis → PostgreSQL। পড়া বেশি, বদলায় না: cache-এর স্বর্গ
6. **ভাঙলে?** Redis পড়লে database একা পারবে? Click গোনা প্রতি request-এ লেখা নয়, queue-তে জমিয়ে একসাথে

তারপর নিজের পছন্দের **দাম** বলুন: "৩০২ দিলাম, click গুনতে পারি, কিন্তু প্রতিবার আমার server-এ আসবে।" [শেষ Part-এ](./project-url-shortener) এটিই বানাব।

**CAP এক লাইনে:** network কেটে গেলে বাছতে হয়, পুরোনো উত্তর দেব (AP: like-এর সংখ্যা), নাকি উত্তর দেব না (CP: ব্যাংকের balance)।

আরও: [System Design-এর পুরো ধাপগুলো](../system-design/)।

## বলুন তো, কোনটি আগে?

Site ধীর। CPU ২০%, database CPU ৯৫%, একটি query সব সময়ের ৮০% নিচ্ছে, তাতে `Seq Scan`। প্রস্তাব: (ক) app-এর ১০টি copy, (খ) Redis, (গ) sharding, (ঘ) একটি index।

::: details উত্তর দেখুন
(ঘ)। এক লাইন, দশ মিনিট। (ক) বরং ক্ষতি: আরও copy মানে একই database-এ আরও চাপ। (খ) লাগতে পারে, index-এর পরেও না কুলালে। (গ) বছরের কাজ।
:::

## সাধারণ ভুল

**১. "Netflix এভাবে করে।"** আপনার চাপ আর দল তাদের মতো নয়।

**২. সংখ্যা ছাড়া তর্ক।** খামের পেছনের হিসাব দুই মিনিটে অর্ধেক প্রস্তাব বাতিল করে।

**৩. App-এ অবস্থা রাখা (session, ফাইল)।** Copy বাড়ানোই যায় না। আগে [stateless](./cloud)।

## পাঁচ লাইনে সারাংশ

1. আগে সংখ্যা, পরে ছবি।
2. যেখানে আটকায় সেখানেই হাত।
3. পড়া বেশি: cache, replica। লেখা বেশি: queue, partition।
4. Replica পিছিয়ে থাকে, নিজের লেখা primary থেকে।
5. প্রতি পছন্দের দাম বলুন।

## নিজেকে যাচাই করুন

**১. উল্লম্ব না আনুভূমিক?**

::: details উত্তর
আগে বড় machine (সহজ), তারপর বেশি machine।
:::

**২. Load balancer কীভাবে ভাগ করে?**

::: details উত্তর
পালা করে, বা যার হাতে কম কাজ। `/ready` না বললে বাদ।
:::

**৩. Sharding কেন সবার শেষে?**

::: details উত্তর
`JOIN`, transaction, unique, সব কঠিন হয়ে যায়।
:::

## হাতে-কলমে

Rate limit একটি copy-র memory-তে ছিল, এখন copy ৪টি। Redis-এ `INCR` দিয়ে "মিনিটে ৩ বার" লিখুন, যাতে সব copy মিলেই ৩ হয়।

::: details সমাধান
```bash
npm install ioredis
```

```js [shared-limit.js]
import { Redis } from "ioredis";
const copies = Array.from({ length: 4 }, () => new Redis("redis://localhost:6379"));
await copies[0].flushall();

async function allowed(redis, user, limit = 3) {
  const key = `rate:${user}:${Math.floor(Date.now() / 60_000)}`;
  const [[, count]] = await redis.multi().incr(key).expire(key, 120).exec();
  return count <= limit;
}
const answers = await Promise.all(Array.from({ length: 10 }, (_, i) => allowed(copies[i % 4], "rina")));
console.log(answers.filter(Boolean).length, "of", answers.length, "allowed");
for (const redis of copies) redis.disconnect();
```

```text [আউটপুট]
3 of 10 allowed
```

`INCR` অখণ্ড, তাই চারজন একসাথে গুনলেও ভুল হয় না। (মিনিটের সীমানায় পরপর ৬টি যেতে পারে; কড়া চাইলে sliding window।)
:::

## রিভিশন

- দশ লাখ মানুষ মানে সেকেন্ডে কত request? হিসাব করুন
- Replica থেকে নিজের লেখা পড়লে কী হয়?
- Design প্রশ্নের ছয় ধাপ
