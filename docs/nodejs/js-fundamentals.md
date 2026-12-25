# ২. যে JavaScript লাগবেই

> **এই অধ্যায় শেষে পারবেন:** এই বইয়ের বাকিটা পড়তে যেটুকু JavaScript লাগে তা এক বসায় ঝালিয়ে নিতে।
>
> **আগে জানা দরকার:** [Node.js বসানো](./prerequisites)

## গল্প দিয়ে শুরু

নতুন শহরে গিয়ে পুরো অভিধান মুখস্থ করতে হয় না। "কত", "কোথায়", "ধন্যবাদ", "একটু কম রাখেন", এই কটি জানলেই বাজার করা যায়। JavaScript-এও তাই। হাজার নিয়মের মধ্যে রোজ লাগে গোটা দশেক।

## সহজ করে ভাবুন: তিনটি জিনিসই সব

**মান** রাখা, **সিদ্ধান্ত** নেওয়া, আর কাজকে **নাম** দেওয়া (function)। বাকি সব এদের সাজসজ্জা।

## কোডে দেখি

### ১. মান রাখা

```js
const shop = "Rina Tea";
let cups = 3;
cups = cups + 1;

console.log(shop, cups);
console.log(typeof shop, typeof cups, typeof true, typeof undefined);
```

```text [আউটপুট]
Rina Tea 4
string number boolean undefined
```

আগে `const`, বদলাতে হলে তবেই `let`। `var` নয়।

### ২. সমান কি না: `===`

```js
console.log(5 == "5", 5 === "5");
console.log("5" + 1, "5" - 1);
console.log(0.1 + 0.2);
```

```text [আউটপুট]
true false
51 4
0.30000000000000004
```

`==` নিজে নিজে type বদলে মেলায়, তাই সবসময় `===`। আর দশমিকের হিসাব নিখুঁত নয়, তাই **টাকা পয়সায় রাখুন** (পূর্ণ সংখ্যা)।

### ৩. সত্যি-মিথ্যা ধরা হয় যা

```js
for (const value of [0, "", null, undefined, NaN, "0", [], {}]) {
  console.log([value], Boolean(value));
}
```

```text [আউটপুট]
[ 0 ] false
[ '' ] false
[ null ] false
[ undefined ] false
[ NaN ] false
[ '0' ] true
[ [] ] true
[ {} ] true
```

মিথ্যা: `false`, `0`, `""`, `null`, `undefined`, `NaN`। খালি array আর object কিন্তু **সত্যি**।

### ৪. Function

```js
function bill(cups, price = 15) {
  return cups * price;
}
const double = (n) => n * 2;

console.log(bill(3), bill(3, 20), double(7));
```

```text [আউটপুট]
45 60 14
```

### ৫. Array: রোজকার পাঁচটি

```js
const items = [
  { name: "tea", price: 15 },
  { name: "cake", price: 40 },
  { name: "bun", price: 10 },
];
console.log(items.map((i) => i.name));
console.log(items.filter((i) => i.price < 20).length);
console.log(items.find((i) => i.name === "cake"));
console.log(items.reduce((sum, i) => sum + i.price, 0));
console.log(items.some((i) => i.price > 30), items.at(-1).name);
```

```text [আউটপুট]
[ 'tea', 'cake', 'bun' ]
2
{ name: 'cake', price: 40 }
65
true bun
```

`map` বদলায়, `filter` ছাঁকে, `find` একটি খোঁজে, `reduce` গুটিয়ে আনে।

### ৬. ঠিকানা, না জিনিস?

```js
const a = { cups: 1 };
const b = a;
b.cups = 9;
console.log(a.cups);

const c = { ...a };
c.cups = 1;
console.log(a.cups, c.cups);
```

```text [আউটপুট]
9
9 1
```

Object আর array variable-এ থাকে না, থাকে তার **ঠিকানা**। `b = a` মানে একই বাড়ির দুটি ঠিকানা লেখা। আলাদা বাড়ি চাইলে `{ ...a }`।

### ৭. Closure: function-এর পকেট

```js
function makeCounter() {
  let count = 0;
  return () => ++count;
}
const next = makeCounter();
next();
next();
console.log(next(), makeCounter()());
```

```text [আউটপুট]
3 1
```

ভেতরের function বাইরের `count`-কে পকেটে নিয়ে ঘোরে। Express-এর middleware, event handler, সবখানে এটি পাবেন।

## বলুন তো, কী ছাপবে?

```js
const list = [10, 9, 1];
const sorted = list.sort();
console.log(sorted, sorted === list);
```

::: details উত্তর দেখুন
```text [আউটপুট]
[ 1, 10, 9 ] true
```

দুটি ফাঁদ: `sort()` না বললে **লেখা** হিসেবে সাজায় (`"10"` আসে `"9"`-এর আগে), আর মূল array-টিই বদলে যায়। ঠিক: `list.toSorted((a, b) => a - b)`।
:::

## সাধারণ ভুল

**১. `for (const x in array)`।** `in` দেয় index, তাও লেখা হিসেবে। `of` লিখুন।

**২. `const` মানে বদলানো যাবে না ভাবা।** নতুন জিনিস বসানো যায় না, কিন্তু ভেতরের ঘর বদলায়।

**৩. `if (count)` দিয়ে "আছে কি না" দেখা।** `0` হলেও মিথ্যা। `count !== undefined`।

## পাঁচ লাইনে সারাংশ

1. `const` আগে, `let` লাগলে, `var` নয়।
2. সবসময় `===`।
3. `map`, `filter`, `find`, `reduce`।
4. Object মানে ঠিকানা, কপি করতে `...`।
5. Function বাইরের variable মনে রাখে।

## নিজেকে যাচাই করুন

**১. `null` আর `undefined`?**

::: details উত্তর
`undefined` মানে কেউ কিছু রাখেনি, `null` মানে ইচ্ছা করে খালি রাখা।
:::

**২. `return` না লিখলে?**

::: details উত্তর
`undefined` ফেরত আসে।
:::

**৩. Object গভীরে কপি?**

::: details উত্তর
`structuredClone(x)`।
:::

## হাতে-কলমে

`orders = [{ table: 1, total: 50 }, { table: 2, total: 30 }, { table: 1, total: 20 }]` থেকে table ধরে মোট বের করুন।

::: details সমাধান
```js
const orders = [
  { table: 1, total: 50 },
  { table: 2, total: 30 },
  { table: 1, total: 20 },
];
const totals = {};
for (const { table, total } of orders) {
  totals[table] = (totals[table] ?? 0) + total;
}
console.log(totals);
```

```text [আউটপুট]
{ '1': 70, '2': 30 }
```
:::

## রিভিশন

- কোন ছয়টি মান মিথ্যা?
- `b = a` আর `b = { ...a }`-এর পার্থক্য?
- Closure কী, এক বাক্যে?
