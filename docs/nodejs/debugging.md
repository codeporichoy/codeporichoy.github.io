# ১৯. Debugging: গোয়েন্দার যন্ত্রপাতি

> **এই অধ্যায় শেষে পারবেন:** `console.log` ছিটানোর বদলে থামিয়ে, উঁকি দিয়ে, মেপে bug-এর আসল জায়গায় পৌঁছাতে।
>
> **আগে জানা দরকার:** [ভুল সামলানো](./error-handling)

## গল্প দিয়ে শুরু

গোয়েন্দা গল্পের বোকা পুলিশ সবাইকে জেরা করে। আসল গোয়েন্দা **ঘরটা যেমন আছে তেমন থামিয়ে** চারপাশ দেখে: ঘড়ি কটায়, চশমা কোথায়। Debugger হলো সেই ক্ষমতা: সময় থামিয়ে সব variable-এর ভেতর দেখা।

## সহজ করে ভাবুন: চার ধাপ

১. **আবার ঘটান**: একই ভুল ইচ্ছামতো আনতে না পারলে সারানো যায় না। ২. **ছোট করুন**: কোন অংশ বাদ দিলেও ভুল থাকে? ৩. **অনুমান, তারপর পরীক্ষা**: একবারে একটি বদল। ৪. **test লিখুন**, যাতে আর না ফেরে।

## কোডে দেখি

### ১. Stack trace পড়া

```js
function price(item) {
  return item.price.toFixed(2);
}
function bill(items) {
  return items.map(price);
}
bill([{ price: 15 }, { cost: 40 }]);
```

```text [আউটপুট]
file:///home/rina/app/main.js:2
  return item.price.toFixed(2);
                    ^

TypeError: Cannot read properties of undefined (reading 'toFixed')
    at price (file:///home/rina/app/main.js:2:21)
    at Array.map (<anonymous>)
    at bill (file:///home/rina/app/main.js:5:16)
    at file:///home/rina/app/main.js:7:1

Node.js v26.15.1
```

ওপর থেকে নিচে: **কী হলো** (`undefined`-এর `toFixed`), **কোথায়** (`price`, `main.js:2`), **কে ডেকেছিল** (`bill`)। সমস্যা অবশ্য `toFixed`-এ নয়, দ্বিতীয় item-এ `price` নেই। **যেখানে ভাঙে আর যেখানে ভুল, দুটি প্রায়ই আলাদা জায়গা।**

### ২. `console`-এর বাকি অর্ধেক

```js
const orders = [{ id: 1, item: "tea", total: 30 }, { id: 2, item: "cake", total: 40 }];
console.table(orders);
console.log({ count: orders.length });
console.assert(orders.length === 3, "expected 3 orders");
console.count("visit");
console.count("visit");
console.group("order 1");
console.log("tea");
console.groupEnd();
console.log("back");
```

```text [আউটপুট]
┌─────────┬────┬────────┬───────┐
│ (index) │ id │ item   │ total │
├─────────┼────┼────────┼───────┤
│ 0       │ 1  │ 'tea'  │ 30    │
│ 1       │ 2  │ 'cake' │ 40    │
└─────────┴────┴────────┴───────┘
{ count: 2 }
Assertion failed: expected 3 orders
visit: 1
visit: 2
order 1
  tea
back
```

`console.log({ count })`: নামসহ ছাপে, তাই "এই ৫ কোনটা?" প্রশ্ন আসে না।

### ৩. থামিয়ে দেখা

**VS Code:** লাইনের বাঁয়ে click করে লাল বিন্দু, তারপর "JavaScript Debug Terminal"-এ সাধারণভাবে `node app.js`। ব্যস।

**Chrome:**

```bash [চালাবেন না]
node --inspect-brk app.js   # chrome://inspect খুলে "inspect"
node --inspect --watch app.js
```

কোডে `debugger;` লিখলে সেখানেই থামে। থামার পর:

- **Step over**: পরের লাইন
- **Step into**: function-এর ভেতরে
- **Conditional breakpoint**: `order.id === 57` হলে তবেই থামো। ১০০০ বারের loop-এ জীবন বাঁচায়
- **Logpoint**: কোড না বদলে log

`--inspect` **কখনো বাইরের দুনিয়ায় খোলা নয়** (`0.0.0.0`): যে ঢুকবে সে আপনার server-এ যা খুশি চালাতে পারবে।

### ৪. শুধু চাইলে তবে log

```js [shop.js]
import { debuglog } from "node:util";
const debug = debuglog("shop");

export function order(item) {
  debug("order for %s", item);
  return `${item} is coming`;
}
console.log(order("tea"));
```

```bash
node shop.js
NODE_DEBUG=shop node shop.js 2>&1 | sed 's/ [0-9]*:/ PID:/'
```

```text [আউটপুট]
tea is coming
SHOP PID: order for tea
tea is coming
```

`NODE_DEBUG=http,net` দিলে Node-এর ভেতরের কথাও শোনা যায়।

### ৫. Memory বাড়ছেই?

```js [leak.js]
const seen = [];
function handle(request) {
  seen.push({ request, body: "x".repeat(10_000) });
}
const mb = () => {
  globalThis.gc();
  return Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
};
const before = mb();
for (let i = 0; i < 200_000; i++) handle(i);
console.log(mb() - before > 10 ? "memory is not coming back" : "fine");
```

```bash
node --expose-gc leak.js
```

```text [আউটপুট]
memory is not coming back
```

গ্রাফ যদি করাতের দাঁতের মতো ওঠে-নামে, ঠিক আছে। শুধু **ওঠে**? কেউ ধরে রেখেছে: global array/Map, না সরানো listener, না থামানো `setInterval`। Chrome-এর Memory tab-এ দুটি heap snapshot নিয়ে **Comparison** দেখলে কে বেড়েছে বেরিয়ে আসে।

```bash [চালাবেন না]
node --heapsnapshot-signal=SIGUSR2 app.js   # তারপর: kill -USR2 <pid>
```

### ৬. আটকে আছে, থামছে না?

```js
const timer = setInterval(() => {}, 1000);
console.log(process.getActiveResourcesInfo());
clearInterval(timer);
```

```text [আউটপুট]
[ 'Timeout' ]
```

"কাজ শেষ, তবু process বেরোয় না কেন?" প্রশ্নের উত্তর: কে জেগে আছে।

## বলুন তো, Bug কোথায়?

```js
const items = ["tea", "cake"];
const found = items.find((i) => {
  i === "cake";
});
console.log(found);
```

::: details উত্তর দেখুন
```text [আউটপুট]
undefined
```

`{ }` দিলে `return` লিখতে হয়। নইলে সবসময় `undefined`, তাই কিছুই পাওয়া যায় না। `(i) => i === "cake"`। Linter-এর `array-callback-return` এটি ধরে।
:::

## সাধারণ ভুল

**১. তিন জায়গায় একসাথে বদলে দেখা।** কোনটিতে সারল জানা যায় না। একবারে একটি।

**২. "আমার এখানে তো চলে"।** Node version, `.env`, ডেটা মেলান। [Docker](/docker/) এই তফাত কমায়।

**৩. Production-এ `console.log` ছেড়ে আসা।** Password-সহ log হয়ে যায়।

## পাঁচ লাইনে সারাংশ

1. আগে ভুলটি ইচ্ছামতো ঘটান।
2. Stack: কী, কোথায়, কে ডাকল।
3. থামিয়ে দেখুন, ছিটিয়ে নয়।
4. `NODE_DEBUG` চাইলে তবে কথা বলে।
5. শুধু ওঠা memory মানে leak।

## নিজেকে যাচাই করুন

**১. কবে থেকে ভাঙল জানি না?**

::: details উত্তর
`git bisect` ([Git বইয়ে](/git/)), অর্ধেক অর্ধেক করে commit খোঁজে।
:::

**২. Production-এ debugger লাগাব?**

::: details উত্তর
না, সেখানে [log, metrics, trace](./logging-monitoring)।
:::

**৩. TypeScript-এর লাইন নম্বর?**

::: details উত্তর
Node সরাসরি `.ts` চালালে নম্বর ঠিকই থাকে।
:::

## হাতে-কলমে

নিচের কোডে মোট ভুল আসে। শুধু debugger বা `console.table` দিয়ে খুঁজুন: `items = [{ price: "15" }, { price: 40 }]`, `items.reduce((s, i) => s + i.price, 0)`।

::: details সমাধান
```js
const items = [{ price: "15" }, { price: 40 }];
console.table(items.map((i) => ({ ...i, type: typeof i.price })));
console.log(items.reduce((s, i) => s + i.price, 0));
console.log(items.reduce((s, i) => s + Number(i.price), 0));
```

```text [আউটপুট]
┌─────────┬───────┬──────────┐
│ (index) │ price │ type     │
├─────────┼───────┼──────────┤
│ 0       │ '15'  │ 'string' │
│ 1       │ 40    │ 'number' │
└─────────┴───────┴──────────┘
01540
55
```
`"15"` লেখা, তাই যোগ না হয়ে জোড়া লেগেছে। আসল সারাই: ডেটা **ঢোকার সময়** [যাচাই](./validation)।
:::

## রিভিশন

- চার ধাপ কী কী?
- যেখানে ভাঙে সেখানেই কি ভুল?
- Memory leak-এর তিন সাধারণ কারণ?
