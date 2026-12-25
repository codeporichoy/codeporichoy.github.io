# ১২. null ও undefined: শত কোটি টাকার ভুল

> **এই অধ্যায় শেষে পারবেন:** "Cannot read properties of undefined" নামের error-টি জীবন থেকে প্রায় বিদায় করতে।
>
> **আগে জানা দরকার:** [Narrowing](./narrowing)

## গল্প দিয়ে শুরু

১৯৬৫ সালে Tony Hoare `null` বানালেন, "করা সহজ ছিল বলে"। ২০০৯ সালে নিজেই ক্ষমা চাইলেন: এটি তাঁর **billion dollar mistake**। JavaScript-এ আবার দুটি: `null` আর `undefined`। প্রতিদিন পৃথিবীর হাজারো app-এ একই লেখা: *Cannot read properties of undefined*।

TypeScript-এর `strict` এর টিকা।

## সহজ করে ভাবুন: খালি বাক্স

উপহারের বাক্স হাতে পেলেন। খোলার আগে নেড়ে দেখেন ভেতরে কিছু আছে কি না। `string | undefined` মানে বাক্সের গায়ে লেখা: **"খালি হতে পারে"**। আর সেটি লেখা থাকলে TypeScript না নেড়ে খুলতে দেয় না।

## কোডে দেখি

### ১. কোথা থেকে আসে

```ts
const users = [{ name: "Rina", city: "Dhaka" }];
const stock = new Map([["tea", 40]]);

const a = users.find((u) => u.name === "Mitu");
//    ^? { name: string; city: string; } | undefined
const b = stock.get("cake");
//    ^? number | undefined
const c = users[3];
//    ^? { name: string; city: string; } | undefined
const d = process.env["PORT"];
//    ^? string | undefined
const e = "tea".match(/x/);
//    ^? RegExpMatchArray | null
console.log(a, b, c, d, e);
```

```text [আউটপুট]
undefined undefined undefined undefined null
```

পাঁচটিই "নাও থাকতে পারে"। `match` দেয় `null`, বাকিরা `undefined`।

### ২. তিনটি হাতিয়ার

```ts
type User = { name: string; address?: { city: string } };
const rina: User = { name: "Rina", address: { city: "Dhaka" } };
const mitu: User = { name: "Mitu" };

const city = (u: User) => u.address?.city ?? "unknown";
console.log(city(rina), city(mitu));

const count = new Map([["tea", 1]]);
count.set("cake", (count.get("cake") ?? 0) + 1);
console.log(count);

let title: string | undefined;
title ??= "Guest";
console.log(title);
```

```text [আউটপুট]
Dhaka unknown
Map(2) { 'tea' => 1, 'cake' => 1 }
Guest
```

| লেখা | মানে |
| --- | --- |
| `a?.b` | `a` থাকলে `b`, নইলে `undefined` |
| `a ?? x` | `a` না থাকলে `x` |
| `a ??= x` | `a` না থাকলে `x` বসাও |

### ৩. না থাকলে থামো

বদলি মান না থাকলে চুপ না থেকে জোরে বলুন:

```ts
function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`missing ${what}`);
  return value;
}
const prices = new Map([["tea", 15]]);
const tea = must(prices.get("tea"), "tea price");
//    ^? number
console.log(tea);
try {
  must(prices.get("coffee"), "coffee price");
} catch (error) {
  console.log(String(error));
}
```

```text [আউটপুট]
15
Error: missing coffee price
```

(`<T>` মানে "যেকোনো type", [Part 4-এ](./generics)।) ভুলটি এখন **ঘটনার জায়গায়**, নাম-সহ ধরা পড়ে। দশ ফাইল দূরে `undefined`-এ নয়।

### ৪. `!`: "আমি জানি, চুপ থাকো"

```ts
const prices = new Map([["tea", 15]]);
const cake = prices.get("cake")!;
//    ^? number
console.log(cake + 5);
```

```text [আউটপুট]
NaN
```

`!` লাল দাগ মুছেছে, সমস্যা মোছেনি: উত্তর `NaN`। `!` মানে TypeScript-কে মিথ্যা বলার সুযোগ। Test ছাড়া অন্য কোথাও প্রায় কখনো নয়।

### ৫. ঘরটি নেই, না ঘরটি খালি?

```ts
type Patch = { name?: string; phone?: string | null };

const a: Patch = {};
const b: Patch = { phone: null };
const c: Patch = { name: undefined };
```

```text [tsc]
main.ts(5,7): error TS2375: Type '{ name: undefined; }' is not assignable to type 'Patch' with 'exactOptionalPropertyTypes: true'. Consider adding 'undefined' to the types of the target's properties.
  Types of property 'name' are incompatible.
    Type 'undefined' is not assignable to type 'string'.
```

`exactOptionalPropertyTypes` এই তফাত মানায়। Update-এর সময় খুব কাজের: ঘর **না দেওয়া** মানে "যা আছে থাক", `null` মানে "মুছে দাও"।

## বলুন তো, আউটপুট কী?

```ts
const settings: { volume?: number } = { volume: 0 };
const a = settings.volume || 50;
const b = settings.volume ?? 50;
console.log(a, b);
```

::: details উত্তর দেখুন
```text [আউটপুট]
50 0
```

ব্যবহারকারী শব্দ বন্ধ (০) করেছিল, `||` সেটিকে ৫০ বানিয়ে দিল! `??` শুধু সত্যিকার "নেই"-তে বদলি দেয়।
:::

## সাধারণ ভুল

**১. প্রতিটি লাইনে `?.`।** ভুল লুকিয়ে যায়, page ফাঁকা দেখায়। থাকারই কথা হলে `must`-এর মতো থামুন।

**২. `strict: false` করে লাল দাগ মোছা।** টিকা না নিয়ে জ্বর মাপা বন্ধ করা।

**৩. Function থেকে কখনো `null`, কখনো `undefined`, কখনো `""`।** একটি বেছে নিন। সহজ: `undefined`।

## পাঁচ লাইনে সারাংশ

1. `| undefined` মানে খালি হতে পারে।
2. `?.` এগোয়, `??` বদলি দেয়।
3. থাকতেই হলে নাম-সহ error।
4. `!` মানে মিথ্যা বলার সুযোগ।
5. শূন্যের বেলায় `||` নয়, `??`।

## নিজেকে যাচাই করুন

**১. `null` ব্যবহার করব?**

::: details উত্তর
Database ও JSON-এ আসে, সেখানে রাখুন। নিজের কোডে `undefined`-ই যথেষ্ট।
:::

**২. `if (value != null)` ভালো?**

::: details উত্তর
এই একটি জায়গায় `!=` চলে: `null` ও `undefined` দুটিই একবারে ধরে।
:::

**৩. `arr[0]`-এ বারবার `undefined`, বিরক্তিকর?**

::: details উত্তর
`const [first] = arr; if (!first) return;`, একবার দেখলেই হলো। বা `for...of`।
:::

## হাতে-কলমে

`getPort(env: Record<string, string | undefined>)` লিখুন: `PORT` না থাকলে ৩০০০, থাকলে সংখ্যা, সংখ্যা না হলে error।

::: details সমাধান
```ts
function getPort(env: Record<string, string | undefined>): number {
  const raw = env["PORT"];
  if (raw === undefined) return 3000;
  const port = Number(raw);
  if (!Number.isInteger(port) || port <= 0) throw new Error(`bad PORT: ${raw}`);
  return port;
}
console.log(getPort({}), getPort({ PORT: "8080" }));
try {
  getPort({ PORT: "tea" });
} catch (error) {
  console.log(String(error));
}
```

```text [আউটপুট]
3000 8080
Error: bad PORT: tea
```
:::

## রিভিশন

- `undefined` আসার চারটি জায়গা?
- `!` কেন বিপদ?
- `{}` আর `{ phone: null }`-এর মানে আলাদা কখন?
