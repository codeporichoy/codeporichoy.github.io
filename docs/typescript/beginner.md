# ২. যে JavaScript আগে জানা চাই

> **এই অধ্যায় শেষে পারবেন:** এই বইয়ে বারবার আসা JavaScript-এর অংশগুলো চিনতে ও ব্যবহার করতে।
>
> **আগে জানা দরকার:** যেকোনো ভাষায় একটু programming

## গল্প দিয়ে শুরু

গাড়ি চালাতে শিখবেন, কিন্তু প্রথম দিনেই trainer ধরে নিল আপনি clutch চেনেন। মাথা ঘুরে যায়। এই অধ্যায় সেই clutch-এর পরিচয়: TypeScript-এর আগে JavaScript-এর যেটুকু হাতে থাকা দরকার। সব জানা থাকলে পাঁচ মিনিটে উল্টে যান।

## সহজ করে ভাবুন: রান্নার আগে হাতা-খুন্তি

সব বাসন লাগে না, তবে এই আটটি রোজ লাগে: `const`/`let`, template, object, array-র method, destructuring, spread, arrow function, আর `?.` / `??`।

## কোডে দেখি

### ১. `const` ও `let`

```js
const shop = "Rina Tea";   // আর বদলাবে না
let cups = 0;              // বদলাবে
cups = cups + 2;
console.log(`${shop}: ${cups} cups`);

const menu = ["tea"];
menu.push("biscuit");      // ভেতরটা বদলানো যায়!
console.log(menu);
```

```text [আউটপুট]
Rina Tea: 2 cups
[ 'tea', 'biscuit' ]
```

`const` মানে নামটি অন্য কিছুতে বসবে না। ভেতরের জিনিস তবু বদলায়। শুরুতে `const`, দরকার হলে `let`। `var` লিখবেন না।

### ২. Object ও array থেকে জিনিস তোলা

```js
const order = { item: "tea", price: 15, extra: { sugar: 2 } };
const { item, price, extra: { sugar } } = order;
console.log(item, price, sugar);

const [first, ...rest] = ["Rina", "Karim", "Mitu"];
console.log(first, rest);
```

```text [আউটপুট]
tea 15 2
Rina [ 'Karim', 'Mitu' ]
```

### ৩. Spread: কপি করে একটু বদলানো

```js
const tea = { name: "tea", price: 15 };
const milkTea = { ...tea, name: "milk tea", price: 20 };
console.log(tea.price, milkTea);
console.log([...["a", "b"], "c"]);
```

```text [আউটপুট]
15 { name: 'milk tea', price: 20 }
[ 'a', 'b', 'c' ]
```

মূলটি অক্ষত। React-এ এই অভ্যাস রোজ লাগে।

### ৪. Arrow function ও array-র method

```js
const orders = [
  { item: "tea", price: 15 },
  { item: "biscuit", price: 10 },
  { item: "tea", price: 15 },
];
const teas = orders.filter((o) => o.item === "tea");
const prices = orders.map((o) => o.price);
const total = prices.reduce((sum, p) => sum + p, 0);
console.log(teas.length, prices, total);
console.log(orders.find((o) => o.item === "cake"));
```

```text [আউটপুট]
2 [ 15, 10, 15 ] 40
undefined
```

`find` না পেলে `undefined`। এই এক লাইন TypeScript-এ অনেকবার ফিরে আসবে।

### ৫. `?.` ও `??`: নাও থাকতে পারে

```js
const user = { name: "Rina", address: undefined, points: 0 };
console.log(user.address?.city);
console.log(user.points || 100);
console.log(user.points ?? 100);
```

```text [আউটপুট]
undefined
100
0
```

- `?.` মানে থাকলে এগোও, না থাকলে `undefined`।
- `??` শুধু `null` আর `undefined`-এ বদলি দেয়। `||` শূন্যকেও "নেই" ভাবে, তাই ০ point হয়ে গেল ১০০!

### ৬. অপেক্ষা: `async` / `await`

```js
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function makeTea() {
  console.log("water on");
  await wait(20);
  return "tea ready";
}
const cup = await makeTea();
console.log(cup);
```

```text [আউটপুট]
water on
tea ready
```

### ৭. Module: ফাইল ভাগ করা

```js [price.js]
export const price = 15;
export function bill(count) {
  return price * count;
}
```

```js
import { bill } from "./price.js";
console.log(bill(3));
```

```text [আউটপুট]
45
```

## বলুন তো, আউটপুট কী?

```js
const a = { cups: 1 };
const b = a;
const c = { ...a };
b.cups = 5;
console.log(a.cups, c.cups);
```

::: details উত্তর দেখুন
```text [আউটপুট]
5 1
```

`b` আর `a` **একই** object-এর দুটি নাম, তাই `a`-ও ৫। `c` আলাদা কপি, তাই ১।
:::

## সাধারণ ভুল

**১. `==` দিয়ে মেলানো।** `"5" == 5` সত্যি! সবসময় `===`।

**২. Spread-কে পুরো গভীর কপি ভাবা।** শুধু উপরের স্তর। ভেতরের object ভাগাভাগিই থাকে। গভীর কপি: `structuredClone(x)`।

**৩. `await` ভুলে যাওয়া।** হাতে আসে `Promise`, উত্তর নয়। TypeScript এই ভুল ধরে দেয়।

## পাঁচ লাইনে সারাংশ

1. `const` আগে, `var` কখনো নয়।
2. Destructuring দিয়ে তোলা, spread দিয়ে কপি।
3. `map`, `filter`, `find`, `reduce`।
4. `??` শূন্যকে সম্মান করে।
5. `export` দেয়, `import` নেয়।

## নিজেকে যাচাই করুন

**১. `map` আর `forEach`-এর পার্থক্য?**

::: details উত্তর
`map` নতুন array ফেরত দেয়, `forEach` কিছুই দেয় না, শুধু কাজ করে।
:::

**২. `null` আর `undefined`?**

::: details উত্তর
`undefined`: কেউ কিছু দেয়নি। `null`: ইচ্ছা করে খালি রাখা।
:::

**৩. Class জানা লাগবে?**

::: details উত্তর
একটু। [Class-এর অধ্যায়ে](./classes) গোড়া থেকে আছে।
:::

## হাতে-কলমে

`["  Tea ", "CAKE", "tea"]` থেকে ফাঁকা জায়গা মুছে, ছোট হাতের করে, পুনরাবৃত্তি বাদ দিয়ে নতুন array বানান।

::: details সমাধান
```js
const raw = ["  Tea ", "CAKE", "tea"];
const clean = [...new Set(raw.map((x) => x.trim().toLowerCase()))];
console.log(clean);
```

```text [আউটপুট]
[ 'tea', 'cake' ]
```
:::

## রিভিশন

- `??` আর `||` কখন আলাদা ফল দেয়?
- `find` না পেলে কী দেয়?
- `{ ...a }` আর `a`-র পার্থক্য?
