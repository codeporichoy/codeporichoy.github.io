# ৬৪. Interview: যা সত্যিই জিজ্ঞেস করে

> **এই অধ্যায় শেষে পারবেন:** Node.js-এর ৩৫টি সাধারণ প্রশ্নের উত্তর নিজের ভাষায়, উদাহরণ আর দাম-সহ দিতে।
>
> **আগে জানা দরকার:** পুরো বই। যেখানে আটকাবেন, সেই অধ্যায়ে ফিরে যান।

## গল্প দিয়ে শুরু

"Node single-threaded, তাই না?" একজন বললেন "হ্যাঁ।" আরেকজন বললেন, "আপনার JavaScript এক thread-এ। কিন্তু ফাইল আর DNS পেছনের চারটি thread-এ, network operating system-এর হাতে। তাই অপেক্ষায় অসীম, হিসাবে একজন।" কাকে নেবেন?

## সহজ করে ভাবুন: উত্তরের ছাঁচ

১. এক বাক্যে কী ২. ছোট উদাহরণ বা গল্প ৩. **দাম: কখন নেবেন না**। তৃতীয়টিই আপনাকে আলাদা করে।

আগে নিজে মুখে বলুন, তারপর উত্তর খুলুন।

## ভিত্তি

**১. Node.js কী?**

::: details উত্তর
V8 engine আর libuv দিয়ে browser-এর বাইরে JavaScript চালানোর জায়গা। অপেক্ষা (network, ফাইল) বেশি এমন কাজে দারুণ, লম্বা CPU হিসাবে নয়। ([শুরু](./core-concepts))
:::

**২. Event loop বুঝিয়ে বলুন।**

::: details উত্তর
একজন রিনা চক্কর দেন: timer, I/O-র উত্তর, `setImmediate`। প্রতি callback-এর পরে চিরকুটের সারি (microtask) খালি করেন। Callback লম্বা হলে সবাই দাঁড়িয়ে। ([Event loop](./event-loop))
:::

**৩. `process.nextTick`, `Promise.then`, `setImmediate`, `setTimeout(0)`: ক্রম?**

::: details উত্তর
CommonJS-এ `nextTick`, `then`, তারপর `setTimeout` আর `setImmediate` (main-এ এই দুটির ক্রম নিশ্চিত নয়, I/O callback-এর ভেতরে `setImmediate` আগে)। ESM-এর top level-এ `then` আগে, তারপর `nextTick`।
:::

**৪. CommonJS আর ES module?**

::: details উত্তর
`require` চলতে চলতে আনে, `import` আগে পুরো গাছ দেখে, তাই top-level `await` আর tree shaking হয়। নতুন কাজে ESM; Node এখন `require()` দিয়েও বেশির ভাগ ESM আনতে পারে। ([Module](./modules))
:::

**৫. `npm install` আর `npm ci`?**

::: details উত্তর
`ci` lock file হুবহু মানে, না মিললে থামে, `node_modules` মুছে শুরু করে। CI ও Docker-এ সেটিই।
:::

**৬. `^1.2.3` আর `~1.2.3`?**

::: details উত্তর
`^`: ২.০-র নিচে সব। `~`: ১.৩-এর নিচে সব। আসল version ঠিক করে lock file। ([npm](./npm))
:::

**৭. Buffer কী?**

::: details উত্তর
JavaScript-এর বাইরের কাঁচা byte। `length` হলো byte, অক্ষর নয়: `"চা"` ৬ byte। ([Buffer](./buffers))
:::

**৮. Stream কেন?**

::: details উত্তর
বালতি নয়, পাইপ: ২ GB ফাইল ৬৪ KB করে, memory সমান থাকে। `pipeline` দিয়ে জুড়ুন, error আর backpressure সে সামলায়। ([Stream](./streams-buffers))
:::

## Async ও ভুল

**৯. Callback, promise, `async/await`?**

::: details উত্তর
একই অপেক্ষার তিন লেখা। `await` thread আটকায় না, শুধু ওই function-এর বাকিটা চিরকুটে লেখে।
:::

**১০. `Promise.all` আর `allSettled`?**

::: details উত্তর
একটি ব্যর্থ হলে `all` সাথে সাথে ব্যর্থ, কিন্তু বাকিগুলো **চলতেই থাকে**। সব ফল আলাদা জানতে `allSettled`।
:::

**১১. ১০ হাজার URL আনবেন কীভাবে?**

::: details উত্তর
একসাথে নয়, সীমা রেখে: ২০টি worker একই তালিকা থেকে নেয়, প্রতিটিতে timeout, ব্যর্থ হলে retry। ([একসাথে কতজন](./concurrency))
:::

**১২. এক thread-এও race condition হয়?**

::: details উত্তর
হ্যাঁ, `await`-এর ফাঁকে। পড়লাম, `await`, লিখলাম: মাঝে অন্য কেউ বদলেছে। Database-এ শর্তসহ `UPDATE`।
:::

**১৩. `unhandledRejection` হলে?**

::: details উত্তর
Node process বন্ধ করে, আর সেটি ঠিক। Log করে বেরোন, platform তুলবে। গিলে ফেলা বিপজ্জনক। ([ভুল সামলানো](./error-handling))
:::

**১৪. Memory leak খুঁজবেন কীভাবে?**

::: details উত্তর
Heap ধীরে বাড়ছে কি না গ্রাফে; দুটি heap snapshot-এর তুলনা; সাধারণ দোষী: সীমাহীন `Map`, না-সরানো listener, ভোলা `setInterval`। ([Debugging](./debugging))
:::

## API ও Database

**১৫. Middleware কী?**

::: details উত্তর
Request-এর পথের একেকটি ঘর: দেখে, বদলায়, `next()` দেয় বা উত্তর দেয়। Error handler-এ চারটি parameter, সবার শেষে। ([Middleware](./advanced-express))
:::

**১৬. ৪০১, ৪০৩, ৪০৪, ৪০৯, ৪২২?**

::: details উত্তর
চিনি না; চিনি তবু না; নেই (বা বলব না); এখনকার অবস্থার সাথে সংঘর্ষ; গঠন ঠিক কিন্তু মান অর্থহীন (অনেকে এখানেও ৪০০ দেন)।
:::

**১৭. Idempotent মানে?**

::: details উত্তর
একবার আর দশবার করলে ফল এক। `PUT`, `DELETE` স্বভাবতই; `POST`-এ `Idempotency-Key` দিয়ে। নইলে retry মানে দুবার টাকা কাটা। ([REST](./rest-api))
:::

**১৮. Offset না cursor pagination?**

::: details উত্তর
Offset সহজ, পাতার নম্বর দেয়, কিন্তু দূরে ধীর আর নতুন row এলে পিছলায়। Feed-এ cursor। ([Pagination](./pagination))
:::

**১৯. Index কীভাবে কাজ করে, কখন ক্ষতি?**

::: details উত্তর
সাজানো সূচি, পুরো table না পড়ে সোজা পাতায়। প্রতি লেখায় index-ও লিখতে হয়, তাই অব্যবহৃত index খরচ। ([Database](./database))
:::

**২০. N+1 কী?**

::: details উত্তর
এক query-তে তালিকা, তারপর প্রতিটির জন্য আরেকটি। `JOIN`, `include`, বা DataLoader।
:::

**২১. Connection pool কেন, কত বড়?**

::: details উত্তর
Connection খোলা দামি, PostgreSQL-এর সীমা ১০০-র মতো। Copy × pool যেন সেটির নিচে থাকে; সাধারণত ১০। ([PostgreSQL](./postgres))
:::

**২২. SQL না NoSQL?**

::: details উত্তর
সম্পর্ক, টাকা, report: PostgreSQL। সত্যিই document-এর মতো গোটা পড়া, একেকটির গঠন আলাদা: MongoDB। অনিশ্চিত হলে PostgreSQL, `jsonb` তো আছেই।
:::

**২৩. Cache-এর সবচেয়ে কঠিন অংশ?**

::: details উত্তর
কখন মুছব। লেখার পরে মোছা, সবসময় মেয়াদ, key-তে user id, আর ভিড়ে একজনই database-এ। ([Cache](./caching))
:::

## নিরাপত্তা

**২৪. Password কীভাবে রাখেন?**

::: details উত্তর
argon2id hash। SHA-256 নয়, কারণ সেটি দ্রুত, আর দ্রুত মানে চোরেরও দ্রুত। ([Login](./auth))
:::

**২৫. Session না JWT?**

::: details উত্তর
নিজের website: session cookie, সাথে সাথে বাতিল করা যায়। অনেক service যাচাই করলে: ছোট মেয়াদের JWT + একবারের refresh token। ([JWT](./jwt))
:::

**২৬. XSS আর CSRF?**

::: details উত্তর
XSS: চোরের script আপনার পাতায় চলে; escape আর CSP। CSRF: অন্য পাতা আপনার cookie দিয়ে request পাঠায়; `SameSite` আর origin দেখা। ([Security](./security))
:::

**২৭. CORS কী আটকায়?**

::: details উত্তর
কিছুই না, ছাড় দেয়। Browser-এর নিষেধে কোন origin-এর ব্যতিক্রম, তা বলে। `curl` মানে না।
:::

**২৮. npm package-এর ঝুঁকি কমান কীভাবে?**

::: details উত্তর
কম package, lock file আর `npm ci`, install script দেখে অনুমতি, কয়েক দিনের কম বয়সী version নয়, audit। ([Package ও গোপন তথ্য](./advanced-security))
:::

## Production

**২৯. Graceful shutdown-এর ধাপ?**

::: details উত্তর
`SIGTERM` → `/ready` ৫০৩ → একটু অপেক্ষা → `server.close()` → চলতিগুলো শেষ → pool, Redis বন্ধ। ১০ সেকেন্ডের শেষ সীমা। ([Reliability](./reliability))
:::

**৩০. Worker thread, cluster, না queue?**

::: details উত্তর
CPU হিসাব: worker thread। বেশি request: আরও process বা container। মিনিটের পর মিনিট কাজ: queue। ([Worker](./workers-cluster))
:::

**৩১. API ধীর, কী করবেন?**

::: details উত্তর
Trace দেখে সবচেয়ে চওড়া ধাপ। সাধারণত query (index, N+1) বা পরপর `await`। তারপর profile। বদল একটি, আবার মাপ। ([Performance](./performance))
:::

**৩২. Microservice কখন?**

::: details উত্তর
দল একে অন্যের deploy-এর জন্য দাঁড়ালে, বা চাপ ভীষণ অসমান হলে। তার আগে modular monolith; নইলে এলোমেলো code এলোমেলো network হয়। ([Microservice](./microservices))
:::

**৩৩. Queue-তে message দুবার এলে?**

::: details উত্তর
ধরে নিই আসবেই। কাজ idempotent: `UNIQUE` message id। আর পাঠানোর পাশে outbox। ([Message queue](./message-queues))
:::

## বাস্তব পরিস্থিতি

**৩৪. "Deploy-এর পরে memory দ্বিগুণ। কী করবেন?"**

::: details উত্তর
আগে **rollback**, ব্যবহারকারী বাঁচুক। তারপর আগের ও পরের heap snapshot, আর কী কী বদলাল তার তালিকা। শেষে একটি alert, যাতে পরেরবার আমরা আগে জানি।
:::

**৩৫. "গতকাল একজন ক্রেতার দুবার টাকা কেটেছে।"**

::: details উত্তর
আগে টাকা ফেরত ও খবর। Request id ধরে log: দুবার click, নাকি retry? সারাই: `Idempotency-Key` + `UNIQUE`। তারপর একই ঘটনা আর কার হয়েছে, query দিয়ে খুঁজে সবারটি ফেরত। ([দোকানের project](./project-shop))
:::

## হাতে লিখতে দেয়

**১. `mapLimit(items, limit, work)`**: একসাথে `limit`-এর বেশি নয়, ফল ঠিক ক্রমে।

::: details উত্তর
```js [limit.js]
async function mapLimit(items, limit, work) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
let now = 0, most = 0;
const out = await mapLimit([5, 1, 4, 2, 3], 2, async (n) => {
  most = Math.max(most, ++now);
  await new Promise((done) => setTimeout(done, n * 5));
  now--;
  return n * 10;
});
console.log(out, "most at once:", most);
```

```text [আউটপুট]
[ 50, 10, 40, 20, 30 ] most at once: 2
```

`next++` নিরাপদ, কারণ তার আগে-পরে কোনো `await` নেই।
:::

**২. `EventEmitter`** নিজে লিখুন: `on`, `off`, `once`, `emit`।

::: details উত্তর
```js [emitter.js]
class Emitter {
  #all = new Map();
  on(name, fn) {
    this.#all.set(name, [...(this.#all.get(name) ?? []), fn]);
    return this;
  }
  off(name, fn) {
    this.#all.set(name, (this.#all.get(name) ?? []).filter((other) => other !== fn && other.original !== fn));
    return this;
  }
  once(name, fn) {
    const wrapper = (...args) => {
      this.off(name, wrapper);
      fn(...args);
    };
    wrapper.original = fn;
    return this.on(name, wrapper);
  }
  emit(name, ...args) {
    const list = this.#all.get(name) ?? [];
    for (const fn of list) fn(...args);
    return list.length > 0;
  }
}
const shop = new Emitter();
shop.once("order", (item) => console.log("first:", item)).on("order", (item) => console.log("any:", item));
console.log(shop.emit("order", "tea"), shop.emit("order", "cake"), shop.emit("nothing"));
```

```text [আউটপুট]
first: tea
any: tea
any: cake
true true false
```

প্রতিবার নতুন array, তাই `emit` চলার মাঝে কেউ `off` করলেও গোলমাল হয় না।
:::

**৩. TTL-সহ LRU cache**: `max` ছাড়ালে সবচেয়ে পুরোনো-ব্যবহৃতটি যায়।

::: details উত্তর
```js [lru.js]
class Lru {
  #map = new Map();
  constructor({ max, ttl, now = Date.now }) {
    Object.assign(this, { max, ttl, now });
  }
  get(key) {
    const box = this.#map.get(key);
    if (!box) return undefined;
    this.#map.delete(key);
    if (box.until <= this.now()) return undefined;
    this.#map.set(key, box);
    return box.value;
  }
  set(key, value) {
    this.#map.delete(key);
    this.#map.set(key, { value, until: this.now() + this.ttl });
    if (this.#map.size > this.max) this.#map.delete(this.#map.keys().next().value);
  }
}
let clock = 0;
const cache = new Lru({ max: 2, ttl: 100, now: () => clock });
cache.set("a", 1);
cache.set("b", 2);
cache.get("a");
cache.set("c", 3);
console.log(cache.get("a"), cache.get("b"), cache.get("c"));
clock = 100;
console.log(cache.get("a"));
```

```text [আউটপুট]
1 undefined 3
undefined
```

`Map` ঢোকার ক্রম মনে রাখে: পড়লেই মুছে আবার শেষে বসাই, তাই প্রথমটিই সবচেয়ে পুরোনো।
:::

## পাঁচ লাইনে সারাংশ

1. এক বাক্য, উদাহরণ, দাম।
2. না জানলে বলুন, আর কীভাবে জানতেন তা-ও।
3. আগে জিজ্ঞেস করুন, পরে design।
4. Production-এর প্রশ্নে আগে ব্যবহারকারী বাঁচান।
5. নিজের project-এর একটি ভুল আর শেখার গল্প তৈরি রাখুন।

## হাতে-কলমে

একজন বন্ধুকে interviewer বানান। প্রতি ভাগ থেকে দুটি প্রশ্ন, প্রতি উত্তর দুই মিনিটে। যেটিতে আটকালেন, সেই অধ্যায়ের "হাতে-কলমে" আবার করুন, আর তিন দিন পরে আবার জিজ্ঞেস করতে বলুন।

## রিভিশন

- কোন পাঁচটি প্রশ্নে এখনো আটকান?
- চারটি project-এর কোনটি নিয়ে দশ মিনিট কথা বলতে পারবেন?
- পরের বই: [Docker](../docker/), [System Design](../system-design/), নাকি নিজের একটি product?
