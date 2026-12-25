# ১০. EventEmitter: খবর দেওয়া, খবর শোনা

> **এই অধ্যায় শেষে পারবেন:** "এটি হলে ওটি কোরো" ধরনের কোড লিখতে, যেখানে যে খবর দেয় সে শ্রোতাদের চেনেই না।
>
> **আগে জানা দরকার:** [আধুনিক JavaScript](./es6-advanced)

## গল্প দিয়ে শুরু

স্কুলের ঘণ্টা। দারোয়ান ঘণ্টা বাজায়, ব্যস। কে ক্লাস থেকে বেরোল, কে টিফিন খুলল, কে বাস ডাকল, সে জানে না, জানার দরকারও নেই। নতুন কেউ ঘণ্টা শুনে কিছু করতে চাইলে দারোয়ানকে বলতে হয় না, কান খোলা রাখলেই হয়।

## সহজ করে ভাবুন: ঘণ্টা আর কান

- `emit("name", data)`: ঘণ্টা বাজানো
- `on("name", fn)`: কান পাতা

Node-এর ভেতরে প্রায় সবকিছু এভাবে চলে: server-এর `request`, stream-এর `data`, process-এর `SIGINT`।

## কোডে দেখি

### ১. নিজের ঘণ্টা

```js
import { EventEmitter } from "node:events";

const shop = new EventEmitter();

shop.on("paid", (order) => console.log("print receipt", order.id));
shop.on("paid", (order) => console.log("send sms to", order.phone));
shop.once("paid", () => console.log("first sale today!"));

console.log("listeners heard it:", shop.emit("paid", { id: 1, phone: "017" }));
shop.emit("paid", { id: 2, phone: "018" });
console.log(shop.emit("closed"));
```

```text [আউটপুট]
print receipt 1
send sms to 017
first sale today!
listeners heard it: true
print receipt 2
send sms to 018
false
```

যে টাকা নেয়, তাকে receipt বা SMS-এর কোড ছুঁতে হয় না। `once` একবার শুনেই কান বন্ধ করে।

### ২. সব শ্রোতা **এখনই** চলে

```js
import { EventEmitter } from "node:events";
const bell = new EventEmitter();
bell.on("ring", () => console.log("2"));
console.log("1");
bell.emit("ring");
console.log("3");
```

```text [আউটপুট]
1
2
3
```

`emit` কোনো পেছনের কাজ নয়, সাধারণ function ডাকার মতো: সবাই শেষ করলে তবে পরের লাইন।

### ৩. `error` বিশেষ

```js
import { EventEmitter } from "node:events";
const printer = new EventEmitter();
printer.emit("error", new Error("out of paper"));
```

```text [আউটপুট]
file:///home/rina/app/main.js:3
printer.emit("error", new Error("out of paper"));
                      ^

Error: out of paper
    at file:///home/rina/app/main.js:3:23
Emitted 'error' event at:
    at file:///home/rina/app/main.js:3:9

Node.js v26.15.1
```

`error` শোনার কেউ না থাকলে **পুরো process মরে যায়**। এটি ইচ্ছাকৃত, যাতে ভুল চাপা না পড়ে। তাই stream, server, database connection, সবখানে `.on("error", ...)`।

### ৪. নিজের class-এ

```js [kettle.js]
import { EventEmitter } from "node:events";

export class Kettle extends EventEmitter {
  #degrees = 25;
  heat(by) {
    this.#degrees = Math.min(100, this.#degrees + by);
    this.emit("heat", this.#degrees);
    if (this.#degrees === 100) this.emit("boil");
  }
}
```

```js
import { Kettle } from "./kettle.js";

const kettle = new Kettle();
kettle.on("heat", (d) => console.log(`${d}°`));
kettle.on("boil", () => console.log("whistle!"));
kettle.heat(40);
kettle.heat(50);
```

```text [আউটপুট]
65°
100°
whistle!
```

### ৫. একবারের জন্য `await`

```js
import { once } from "node:events";
import { createServer } from "node:http";

const server = createServer();
server.listen(0);
await once(server, "listening");
console.log("port is ready:", server.address().port > 0);
server.close();
```

```text [আউটপুট]
port is ready: true
```

### ৬. কান সরানো, নইলে জমে

```js
import { EventEmitter } from "node:events";
const news = new EventEmitter();

function visit() {
  news.on("post", () => {});
}
for (let i = 0; i < 12; i++) visit();
console.log(news.listenerCount("post"));
```

```text [আউটপুট]
12
(node:122) MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 post listeners added to [EventEmitter]. MaxListeners is 10. Use emitter.setMaxListeners() to increase limit
(Use `node --trace-warnings ...` to show where the warning was created)
```

প্রতি request-এ `on` দিয়ে কখনো না সরালে memory বাড়তেই থাকে। ১০-এর বেশি হলে Node সতর্ক করে (`MaxListenersExceededWarning`)। সংখ্যা বাড়িয়ে চুপ করাবেন না, **কে সরাচ্ছে না** খুঁজুন।

```js
import { addAbortListener, EventEmitter } from "node:events";
const news = new EventEmitter();
const visit = new AbortController();

news.on("post", (t) => console.log("got", t));
const listener = (t) => console.log("visitor got", t);
news.on("post", listener);
addAbortListener(visit.signal, () => news.off("post", listener));

news.emit("post", "one");
visit.abort();
news.emit("post", "two");
```

```text [আউটপুট]
got one
visitor got one
got two
```

## বলুন তো, কয়বার?

```js
import { EventEmitter } from "node:events";
const e = new EventEmitter();
e.emit("hi", 1);
e.on("hi", (n) => console.log("heard", n));
e.emit("hi", 2);
```

::: details উত্তর দেখুন
```text [আউটপুট]
heard 2
```

একবার, `2`। আগের ঘণ্টা কেউ মনে রাখে না। পরে এসে পুরোনো খবর চাইলে event নয়, Promise বা database।
:::

## সাধারণ ভুল

**১. শ্রোতার ভেতরে `async` আর ভুল।** কেউ `await` করে না, তাই ভুল হলে process পড়ে যেতে পারে। ভেতরে `try/catch`।

**২. `off(name, () => ...)` নতুন function দিয়ে।** সরবে না, **একই** function লাগবে।

**৩. সবকিছু event দিয়ে।** কে কার পর চলছে খুঁজে পাওয়া কঠিন। দুটি জিনিস সরাসরি ডাকলেই চললে সেটিই।

## পাঁচ লাইনে সারাংশ

1. `emit` খবর দেয়, `on` শোনে।
2. শ্রোতারা সাথে সাথে, ক্রমে চলে।
3. `error`-এ শ্রোতা না থাকলে process মরে।
4. `once` একবার, `await once(...)`-ও আছে।
5. কান পাতলে সরাতেও হয়।

## নিজেকে যাচাই করুন

**১. Browser-এর `addEventListener`-এর সাথে মিল?**

::: details উত্তর
ভাবনা এক। Node-এ `EventTarget`-ও আছে, কিন্তু Node-এর নিজের জিনিস EventEmitter।
:::

**২. অন্য server-এর কাছে খবর পাঠায়?**

::: details উত্তর
না, শুধু এক process-এর ভেতরে। বাইরে পাঠাতে [message queue](./message-queues)।
:::

**৩. Event না callback?**

::: details উত্তর
একবারের উত্তর হলে Promise। বারবার ঘটলে বা অনেকে শুনলে event।
:::

## হাতে-কলমে

`Countdown` class: `start(3)` দিলে `tick` তিনবার (৩, ২, ১), তারপর `done`।

::: details সমাধান
```js
import { EventEmitter } from "node:events";

class Countdown extends EventEmitter {
  start(from) {
    let left = from;
    const timer = setInterval(() => {
      if (left === 0) {
        clearInterval(timer);
        this.emit("done");
      } else this.emit("tick", left--);
    }, 50);
  }
}
const c = new Countdown();
c.on("tick", (n) => console.log(n));
c.on("done", () => console.log("tea is ready"));
c.start(3);
```

```text [আউটপুট]
3
2
1
tea is ready
```
:::

## রিভিশন

- দারোয়ান আর ঘণ্টার গল্পে `emit` কে, `on` কে?
- `error` event কেন আলাদা?
- Listener জমলে কী হয়?
