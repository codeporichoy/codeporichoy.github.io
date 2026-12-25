# ১৬. Event Loop: রিনার চক্কর, ধাপে ধাপে

> **এই অধ্যায় শেষে পারবেন:** জটিল কোডেও কোন লাইনটি আগে চলবে তা আন্দাজ না করে নিয়ম দিয়ে বলতে।
>
> **আগে জানা দরকার:** [Callback থেকে async/await](./async-programming)

## গল্প দিয়ে শুরু

রিনার দোকানে দুটি সারি। দরজার বাইরে **সাধারণ সারি**। আর কাউন্টারের কোণে **ছোট চিরকুটের** বাক্স: "একটু লবণ দেবেন?" রিনার নিয়ম: একটি কাজ শেষ করলেই আগে **সব** চিরকুট, তারপর সাধারণ সারি থেকে **একজন**। কেউ চিরকুটের পর চিরকুট ফেলতে থাকলে বাইরের সারি আর এগোয় না।

## সহজ করে ভাবুন: দুই সারি

```mermaid
flowchart TD
  A[হাতের কোড শেষ] --> B["চিরকুট: nextTick, তারপর Promise"]
  B --> C["timers: setTimeout"] --> D["poll: network, ফাইল"] --> E["check: setImmediate"] --> F[close] --> C
  C -.->|প্রতি callback-এর পর| B
  D -.-> B
  E -.-> B
```

- **Microtask** (চিরকুট): `process.nextTick`, Promise-এর `.then` ও `await`-এর পরের অংশ
- **Macrotask** (সারি): `setTimeout`, network, `setImmediate`

## কোডে দেখি

### ১. পুরো ক্রম

```js
setTimeout(() => console.log("6 timeout"), 0);
Promise.resolve().then(() => console.log("3 promise"));
queueMicrotask(() => console.log("4 microtask"));
console.log("1 now");
(async () => {
  console.log("2 async starts at once");
  await null;
  console.log("5 after await");
})();
```

```text [আউটপুট]
1 now
2 async starts at once
3 promise
4 microtask
5 after await
6 timeout
```

`async` function-এর শুরু **সাথে সাথে** চলে, প্রথম `await` পর্যন্ত। তার পরেরটুকু চিরকুট।

### ২. `await` মানে "বাকিটা চিরকুটে"

```js
const step = async (name) => {
  for (let i = 1; i <= 3; i++) {
    console.log(name, i);
    await null;
  }
};
await Promise.all([step("A"), step("B")]);
```

```text [আউটপুট]
A 1
B 1
A 2
B 2
A 3
B 3
```

দুটি কাজ পালা করে এগোচ্ছে, একটিমাত্র thread-এ।

### ৩. চিরকুটের বন্যা

```js
let notes = 0;
const start = Date.now();
setTimeout(() => console.log("timer waited for", notes, "notes"), 0);

function write() {
  if (++notes < 100_000) Promise.resolve().then(write);
}
write();
```

```text [আউটপুট]
timer waited for 100000 notes
```

Timer-এর সময় হয়ে গেছে কবেই, তবু সব চিরকুট শেষ না হলে তার পালা আসে না। শেষ না হলে কখনোই আসত না (**starvation**)। লম্বা কাজ ভাগ করতে তাই `await null` কাজে দেয় না, লাগে `setImmediate`।

### ৪. `setImmediate`: পরের চক্করে

```js
import { readFile } from "node:fs";

readFile(import.meta.filename, () => {
  setTimeout(() => console.log("timeout"), 0);
  setImmediate(() => console.log("immediate"));
});
```

```text [আউটপুট]
immediate
timeout
```

ফাইলের callback চলে poll ধাপে, আর তার ঠিক পরের ধাপ check। তাই এখানে `immediate` সবসময় আগে।

### ৫. Loop কি আটকাচ্ছে? মাপুন

```js
import { monitorEventLoopDelay } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";

const lag = monitorEventLoopDelay({ resolution: 10 });
lag.enable();
await sleep(100);
const start = Date.now();
while (Date.now() - start < 300);
await sleep(50);
lag.disable();
console.log("worst wait over 250 ms:", lag.max / 1e6 > 250);
```

```text [আউটপুট]
worst wait over 250 ms: true
```

Production-এ এই সংখ্যাটি [নজরে](./logging-monitoring) রাখুন। ৫০ ms-এর বেশি মানে কেউ loop ধরে বসে আছে।

## বলুন তো, ক্রম বলুন

```js
console.log("a");
setTimeout(() => console.log("b"), 0);
new Promise((resolve) => {
  console.log("c");
  resolve();
}).then(() => console.log("d"));
console.log("e");
```

::: details উত্তর দেখুন
```text [আউটপুট]
a
c
e
d
b
```

`a c e d b`। `new Promise(...)`-এর ভেতরটুকু **সাথে সাথে** চলে, পেছনে যায় শুধু `.then`।
:::

## সাধারণ ভুল

**১. `setTimeout(fn, 100)` মানে ঠিক ১০০ ms।** **কমপক্ষে** ১০০। Loop ব্যস্ত থাকলে আরও পরে।

**২. `process.nextTick` দিয়ে কাজ ভাগ।** এটি সবার আগে চলে, তাই আরও আটকায়। `setImmediate`।

**৩. সব মুখস্থ করা।** দুটি নিয়মই যথেষ্ট: হাতের কোড আগে, তারপর সব চিরকুট, তারপর সারি থেকে একজন।

## পাঁচ লাইনে সারাংশ

1. হাতের কোড পুরো শেষ হয়।
2. তারপর সব চিরকুট (Promise)।
3. তারপর সারি থেকে একজন (timer, I/O)।
4. `await`-এর পরেরটুকু চিরকুট।
5. লম্বা কাজ ভাগ: `setImmediate`।

## নিজেকে যাচাই করুন

**১. Browser-এর event loop একই?**

::: details উত্তর
মূল ভাবনা এক। Browser-এ পর্দা আঁকার ধাপ আছে, Node-এ `setImmediate` আর `nextTick`।
:::

**২. `nextTick` আর Promise, কে আগে?**

::: details উত্তর
CommonJS-এ সাধারণত `nextTick`। ESM-এর সবচেয়ে বাইরের স্তরে Promise আগে, কারণ ফাইলটি নিজেই একটি Promise-এর ভেতরে। তাই এর ওপর ভরসা করে কোড নয়।
:::

**৩. সারি খালি হলে?**

::: details উত্তর
কোনো timer বা খোলা server না থাকলে process শেষ।
:::

## হাতে-কলমে

`later.unref()` দিয়ে এমন timer বানান যা process-কে বাঁচিয়ে রাখে না। পার্থক্য দেখুন।

::: details সমাধান
```js
const start = Date.now();
setTimeout(() => console.log("never printed"), 5000).unref();
setTimeout(() => console.log("last real work"), 50);
process.on("exit", () => console.log("left early:", Date.now() - start < 1000));
```

```text [আউটপুট]
last real work
left early: true
```
পেছনের হিসাব (metrics, cache পরিষ্কার) জাতীয় timer-এ `unref` দিন।
:::

## রিভিশন

- দুই সারির নাম কী কী, কে আগে?
- `new Promise(fn)`-এর `fn` কখন চলে?
- Event loop আটকাচ্ছে কি না কীভাবে মাপবেন?
