# ৩৩. Cache ও Redis: উত্তর হাতের কাছে

> **এই অধ্যায় শেষে পারবেন:** Redis দিয়ে cache-aside লিখতে, পুরোনো উত্তর সামলাতে, ভিড়ে cache ভাঙা ঠেকাতে, আর HTTP cache ব্যবহার করতে।
>
> **আগে জানা দরকার:** [PostgreSQL](./postgres), [Express](./express)

## গল্প দিয়ে শুরু

প্রতি ক্রেতা এসে জিজ্ঞেস করেন "আজকের সেরা চা কোনটি?" রিনা প্রতিবার পুরো বিক্রির খাতা যোগ করে উত্তর দেন, দুই মিনিট। একদিন উত্তরটি লিখে রাখলেন **কাউন্টারের বোর্ডে**। এখন এক পলক! শুধু দুটি চিন্তা: বোর্ডের লেখা কতক্ষণ সত্য, আর বোর্ড মোছার সাথে সাথে পঞ্চাশজন একসাথে জিজ্ঞেস করলে কী হবে।

## সহজ করে ভাবুন: বোর্ড আগে, খাতা পরে

```mermaid
flowchart LR
  Q[প্রশ্ন] --> C{Redis-এ আছে?}
  C -->|আছে: hit| A[উত্তর]
  C -->|নেই: miss| D[(Database)] --> W[Redis-এ লিখি, মেয়াদসহ] --> A
```

## কোডে দেখি

### ১. Redis

```bash [চালাবেন না]
docker run --name shop-redis -p 6379:6379 -d redis:8-alpine
```

```bash
npm install ioredis
```

```js [redis.js]
import { Redis } from "ioredis";
export const redis = new Redis("redis://localhost:6379");

await redis.set("best", "lemon tea", "EX", 60);
console.log(await redis.get("best"), await redis.ttl("best"));
console.log(await redis.incr("visits"), await redis.incr("visits"));
await redis.hset("cart:rina", { tea: 2, cake: 1 });
console.log(await redis.hgetall("cart:rina"));
await redis.zadd("top", 15, "tea", 40, "cake", 25, "juice");
console.log(await redis.zrevrange("top", 0, 1, "WITHSCORES"));
await redis.quit();
```

```text [আউটপুট]
lemon tea 60
1 2
{ tea: '2', cake: '1' }
[ 'cake', '40', 'juice', '25' ]
```

সব মান **লেখা** হয়ে ফেরে। Object রাখতে `JSON.stringify`। Redis সব memory-তে রাখে, তাই দ্রুত, আর তাই প্রতি key-র মেয়াদ (`EX`) চাই।

### ২. Cache-aside, একটি function-এ

```js [cache.js]
import { Redis } from "ioredis";
export const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: 1,
});
redis.on("error", () => {});

const running = new Map();

export async function cached(key, seconds, load) {
  const hit = await redis.get(key).catch(() => null);
  if (hit !== null) return JSON.parse(hit);

  if (running.has(key)) return running.get(key);
  const work = (async () => {
    const value = await load();
    const spread = seconds + Math.floor(Math.random() * seconds * 0.1);
    await redis.set(key, JSON.stringify(value), "EX", spread).catch(() => {});
    return value;
  })().finally(() => running.delete(key));
  running.set(key, work);
  return work;
}
```

তিনটি ছোট কথা, তিনটি বড় দুর্ঘটনা ঠেকায়:

- **`.catch(() => null)`**: Redis পড়ে গেলে app চলবে, শুধু ধীর
- **`running`**: একই key-র জন্য একসাথে ৫০ জন এলে database-এ যায় একজন (**stampede** ঠেকানো)
- **`spread`**: হাজার key একই সেকেন্ডে মেয়াদ হারাবে না

```js [try.js]
import { setTimeout as sleep } from "node:timers/promises";
import { cached, redis } from "./cache.js";
await redis.flushall();

let trips = 0;
const bestTea = () =>
  cached("best-tea", 60, async () => {
    trips++;
    await sleep(100);
    return { name: "lemon tea", sold: 120 };
  });

const answers = await Promise.all(Array.from({ length: 50 }, bestTea));
console.log(answers.length, "answers,", trips, "trip to the database");
console.log(await bestTea(), trips);
await redis.quit();
```

```text [আউটপুট]
50 answers, 1 trip to the database
{ name: 'lemon tea', sold: 120 } 1
```

### ৩. বদলালে মুছুন

```js [items.js]
import { cached, redis } from "./cache.js";
await redis.flushall();
const table = new Map([[1, { id: 1, name: "tea", taka: 15 }]]);

const getItem = (id) => cached(`item:${id}`, 300, async () => table.get(id));

async function setPrice(id, taka) {
  table.set(id, { ...table.get(id), taka });
  await redis.del(`item:${id}`);
}

console.log((await getItem(1)).taka);
table.get(1).taka = 99;
console.log((await getItem(1)).taka, "old!");
await setPrice(1, 20);
console.log((await getItem(1)).taka);
await redis.quit();
```

```text [আউটপুট]
15
15 old!
20
```

**আগে database-এ লেখা, তারপর cache মোছা।** নতুন মান বসানোর চেয়ে মোছা নিরাপদ: দুজন একসাথে লিখলে ভুল মান বসে থাকতে পারে। আর মেয়াদ সবসময় দিন; মুছতে ভুললেও একদিন নিজে সারবে।

## HTTP cache: request-ই আসবে না

সবচেয়ে দ্রুত উত্তর হলো যেটি server-এ আসেই না।

```bash
npm install express
```

```js [http.js]
import express from "express";
const app = express();

app.get("/menu", (req, res) => {
  res.set("Cache-Control", "public, max-age=60");
  res.json({ tea: 15 });
});
app.get("/me", (req, res) => {
  res.set("Cache-Control", "private, no-store");
  res.json({ name: "Rina" });
});
app.listen(3000);
```

```bash [Terminal ১]
node http.js
```

```bash
curl -i localhost:3000/menu | grep -iE 'cache-control|etag'
tag=$(curl -i localhost:3000/menu | grep -i '^etag' | cut -d' ' -f2 | tr -d '\r')
curl -o /dev/null -w '%{http_code} %{size_download} bytes\n' -H "If-None-Match: $tag" localhost:3000/menu
```

```text [আউটপুট]
Cache-Control: public, max-age=60
ETag: W/"a-v4xsS+XequPukmt+tnlq5aGLAoU"
304 0 bytes
```

`ETag` হলো উত্তরের আঙুলের ছাপ, Express নিজে দেয়। ছাপ একই হলে ৩০৪, body ছাড়া।

| Header | মানে |
| --- | --- |
| `public, max-age=60` | সবাই (CDN-ও) ৬০ সেকেন্ড রাখো |
| `private` | শুধু এই ব্যবহারকারীর browser |
| `no-cache` | রাখো, কিন্তু প্রতিবার জিজ্ঞেস করো |
| `no-store` | রাখবেই না (ব্যক্তিগত ডেটা) |
| `max-age=31536000, immutable` | নামে hash আছে এমন ফাইল |

## বলুন তো, মিতু কী দেখবেন?

```js [leak.js]
import { cached, redis } from "./cache.js";
await redis.flushall();
const profile = (user) => cached("profile", 60, async () => ({ name: user, balance: user === "rina" ? 800 : 5 }));
console.log(await profile("rina"));
console.log(await profile("mitu"));
await redis.quit();
```

::: details উত্তর দেখুন
```text [আউটপুট]
{ name: 'rina', balance: 800 }
{ name: 'rina', balance: 800 }
```

মিতু দেখলেন রিনার টাকা! Key-তে ব্যবহারকারীর id নেই। যা যা উত্তর বদলায় (user, ভাষা, page), সব key-তে থাকবে: `profile:${userId}`।
:::

## সাধারণ ভুল

**১. সব কিছু cache।** প্রথমে query ঠিক করুন, [index](./database) দিন। Cache লুকায়, সারায় না।

**২. মেয়াদ ছাড়া key।** Memory ভরে, আর পুরোনো উত্তর চিরকাল।

**৩. `redis.keys("item:*")` production-এ।** পুরো Redis থামিয়ে দেয়। `SCAN`।

**৪. "নেই" উত্তর cache না করা।** ভুল id দিয়ে কেউ বারবার database-এ পাঠাবে। "নেই"-ও ৩০ সেকেন্ড রাখুন।

## পাঁচ লাইনে সারাংশ

1. আগে cache, না পেলে database, তারপর রেখে দিন।
2. প্রতি key-র মেয়াদ, একটু এলোমেলো।
3. লেখার পরে মুছুন।
4. Key-তে সব কিছু যা উত্তর বদলায়।
5. Redis না থাকলেও app চলবে।

## নিজেকে যাচাই করুন

**১. Redis না memory-র `Map`?**

::: details উত্তর
এক process হলে ছোট LRU `Map`-ও চলে। অনেক copy হলে Redis, যাতে সবাই একই বোর্ড দেখে।
:::

**২. কী cache করবেন না?**

::: details উত্তর
টাকার balance, stock-এর শেষ সংখ্যা, permission: যেখানে পুরোনো উত্তর ক্ষতি করে।
:::

**৩. Cache কাজ করছে কি না জানবেন কীভাবে?**

::: details উত্তর
Hit-এর হার মাপুন ([metrics](./logging-monitoring))। ৮০%-এর নিচে হলে key বা মেয়াদ দেখুন।
:::

## হাতে-কলমে

`cached`-কে এমন করুন যে `load()` `undefined` দিলেও (নেই) ৩০ সেকেন্ড মনে রাখে।

::: details সমাধান
```js [missing.js]
import { redis } from "./cache.js";
await redis.flushall();

async function cachedOrMissing(key, seconds, load) {
  const hit = await redis.get(key);
  if (hit !== null) return JSON.parse(hit).value;
  const value = await load();
  await redis.set(key, JSON.stringify({ value }), "EX", value === undefined ? 30 : seconds);
  return value;
}

let trips = 0;
const find = () => cachedOrMissing("item:999", 300, async () => void trips++);
console.log(await find(), await find(), await find(), "trips:", trips);
await redis.quit();
```

```text [আউটপুট]
undefined undefined undefined trips: 1
```

খামের (`{ value }`) ভেতরে রাখায় "নেই জানি" আর "জানি না" আলাদা থাকল।
:::

## রিভিশন

- Cache-aside-এর তিন ধাপ আঁকুন
- Stampede কী, `running` কীভাবে ঠেকায়?
- Key-তে user id ভুললে কী হয়?
