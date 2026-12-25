# ৩. আধুনিক JavaScript: যা সব কোডে দেখবেন

> **এই অধ্যায় শেষে পারবেন:** আজকের Node.js কোডে যে ছোট ছোট লেখার ধরন ছড়িয়ে আছে, সেগুলো থমকে না গিয়ে পড়তে।
>
> **আগে জানা দরকার:** [যে JavaScript লাগবেই](./js-fundamentals)

## গল্প দিয়ে শুরু

দাদু চিঠিতে লিখতেন, "আমি ভালো আছি, আশা করি তুমিও কুশলে আছ।" নাতি লেখে, "ভালো? 👍"। মানে একই, শুধু ছোট। আধুনিক JavaScript-ও পুরোনো কথাই ছোট করে বলে। না চিনলে মনে হয় সংকেত।

## সহজ করে ভাবুন: খোলা, জোড়া, সাবধানে ধরা

তিন ধরনের সুবিধা: প্যাকেট **খোলা** (destructuring), প্যাকেট **জোড়া** (spread), আর না থাকতে পারে এমন জিনিস **সাবধানে ধরা** (`?.`, `??`)।

## কোডে দেখি

### ১. খোলা

```js
const order = { id: 7, customer: { name: "Rina" }, items: ["tea", "cake", "bun"] };

const { id, customer: { name }, note = "none" } = order;
const [first, ...rest] = order.items;
console.log(id, name, note, first, rest);

function show({ id, items }) {
  return `#${id}: ${items.length} items`;
}
console.log(show(order));
```

```text [আউটপুট]
7 Rina none tea [ 'cake', 'bun' ]
#7: 3 items
```

Function-এর parameter-এ এটি সবচেয়ে বেশি দেখবেন।

### ২. জোড়া

```js
const defaults = { port: 3000, host: "localhost" };
const chosen = { port: 8080 };
console.log({ ...defaults, ...chosen });
console.log(Math.max(...[3, 9, 4]));
```

```text [আউটপুট]
{ port: 8080, host: 'localhost' }
9
```

ডান পাশেরটি জেতে, তাই default আগে।

### ৩. সাবধানে ধরা

```js
const user = { name: "Mitu", cups: 0 };
console.log(user.address?.city);
console.log(user.cups || 5, user.cups ?? 5);
console.log(user.greet?.() ?? "no greeting");
```

```text [আউটপুট]
undefined
5 0
no greeting
```

`||` বলে "মিথ্যা হলে", `??` বলে "**না থাকলে**"। `0` বা `""` আসল মান হলে `??`।

### ৪. Class

```js
class Account {
  #balance = 0;
  constructor(owner) {
    this.owner = owner;
  }
  deposit(amount) {
    if (amount <= 0) throw new RangeError("amount must be above 0");
    this.#balance += amount;
    return this;
  }
  get balance() {
    return this.#balance;
  }
}
const a = new Account("Rina").deposit(50).deposit(20);
console.log(a.owner, a.balance, a);
```

```text [আউটপুট]
Rina 70 Account { owner: 'Rina' }
```

`#` মানে বাইরে থেকে ধরা যায় না।

### ৫. `this` কোথায় হারায়

```js
class Bell {
  sound = "ting";
  ring() {
    return this?.sound;
  }
}
const bell = new Bell();
const loose = bell.ring;
console.log(bell.ring(), loose(), (() => bell.ring())());
```

```text [আউটপুট]
ting undefined ting
```

`this` ঠিক হয় **কীভাবে ডাকা হলো** তা দিয়ে। Method-কে হাতছাড়া করে কোথাও দিলে মালিক হারায়। Arrow দিয়ে মুড়ে দিন।

### ৬. Map, Set

```js
const seen = new Set(["tea", "cake", "tea"]);
console.log(seen.size, seen.has("bun"));

const stock = new Map([["tea", 5]]);
stock.set("cake", 2);
for (const [item, count] of stock) console.log(item, count);

const orders = [{ item: "tea", n: 2 }, { item: "cake", n: 1 }, { item: "tea", n: 3 }];
console.log(Object.groupBy(orders, (o) => o.item));
```

```text [আউটপুট]
2 false
tea 5
cake 2
[Object: null prototype] {
  tea: [ { item: 'tea', n: 2 }, { item: 'tea', n: 3 } ],
  cake: [ { item: 'cake', n: 1 } ]
}
```

একবারই থাকবে: `Set`। নাম ধরে খোঁজা ও বারবার বদল: `Map`।

### ৭. একটু একটু করে দেওয়া: generator

```js
function* ids(start = 1) {
  while (true) yield start++;
}
const next = ids(100);
console.log(next.next().value, next.next().value);
console.log(ids().filter((n) => n % 7 === 0).take(3).toArray());
```

```text [আউটপুট]
100 101
[ 7, 14, 21 ]
```

`while (true)`, তবু আটকায় না: কেউ চাইলে তবেই একটি দেয়। [Stream](./streams-buffers) এই ভাবনারই বড় রূপ।

### ৮. তারিখ: নতুন `Temporal`

```js
const start = Temporal.PlainDate.from("2026-01-31");
console.log(start.add({ months: 1 }).toString());
console.log(start.until("2026-12-25").days);

const meeting = Temporal.ZonedDateTime.from("2026-12-25T18:00[Asia/Dhaka]");
console.log(meeting.withTimeZone("Europe/London").toPlainTime().toString());
```

```text [আউটপুট]
2026-02-28
328
12:00:00
```

পুরোনো `Date`-এ মাস শূন্য থেকে গোনে আর timezone নেই। Node 26 থেকে `Temporal` সরাসরি আছে (24-এ নেই, সেখানে `@js-temporal/polyfill`)।

## বলুন তো, কী কী ছাপবে?

```js
const settings = { retries: 0, name: "" };
const { retries = 3, name = "app", debug = false } = settings;
console.log(retries, name, debug);
```

::: details উত্তর দেখুন
```text [আউটপুট]
0  false
```

Destructuring-এর default বসে শুধু **`undefined`** হলে। `0` আর `""` আসল মান, তাই থেকে গেল।
:::

## সাধারণ ভুল

**১. `const { name } = undefined`।** সাথে সাথে error। `= user ?? {}`।

**২. `{ ...a }` গভীরেও কপি করে ভাবা।** শুধু এক স্তর। ভেতরের object এখনো ভাগাভাগি। `structuredClone`।

**৩. Class-এর method সরাসরি `setTimeout(obj.go, 100)`।** `this` হারায়। `() => obj.go()`।

## পাঁচ লাইনে সারাংশ

1. `{ a, b } = x` খোলে, `...` জোড়ে।
2. `??` মানে না থাকলে।
3. `?.` মানে থাকলে তবেই।
4. `#` ভেতরের জিনিস।
5. Generator চাইলে তবে দেয়।

## নিজেকে যাচাই করুন

**১. `Object.groupBy` আর `Map.groupBy`?**

::: details উত্তর
চাবি লেখা হলে প্রথমটি, object বা যেকোনো কিছু হলে দ্বিতীয়টি।
:::

**২. Arrow function কখন নয়?**

::: details উত্তর
Object-এর method বা class-এর সাধারণ method-এ, কারণ arrow-এর নিজের `this` নেই।
:::

**৩. `async/await` কোথায়?**

::: details উত্তর
পুরো [Part 3](./async-programming) সেটি নিয়ে।
:::

## হাতে-কলমে

`merge(defaults, options)` লিখুন: `options`-এ `undefined` থাকলে default-টিই থাকবে।

::: details সমাধান
```js
function merge(defaults, options = {}) {
  const given = Object.entries(options).filter(([, value]) => value !== undefined);
  return { ...defaults, ...Object.fromEntries(given) };
}
console.log(merge({ port: 3000, host: "localhost" }, { port: undefined, host: "0.0.0.0" }));
```

```text [আউটপুট]
{ port: 3000, host: '0.0.0.0' }
```
:::

## রিভিশন

- `||` আর `??` কখন আলাদা ফল দেয়?
- `this` কী দিয়ে ঠিক হয়?
- Generator-এর `while (true)` কেন আটকায় না?
