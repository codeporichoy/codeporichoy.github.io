# ২১. Promise ও async: অপেক্ষার type

> **এই অধ্যায় শেষে পারবেন:** পরে আসা উত্তরের type ঠিক রাখতে, একসাথে কয়েকটি কাজ চালাতে, আর ভুলে যাওয়া `await` ধরতে।
>
> **আগে জানা দরকার:** [Function](./functions), [Module](./modules-and-namespaces)

## গল্প দিয়ে শুরু

Burger-এর দোকানে টাকা দিলে সাথে সাথে burger নয়, একটি **buzzer** পান। Buzzer খাওয়া যায় না! সেটি কাঁপলে burger হাতে পাবেন, অথবা শুনবেন "শেষ হয়ে গেছে"। `Promise` হলো সেই buzzer। আর buzzer-এ কামড় দেওয়া, মানে `await` ভুলে যাওয়া।

## সহজ করে ভাবুন: Buzzer

| | Type |
| --- | --- |
| Buzzer | `Promise<Burger>` |
| `await buzzer` | `Burger` |
| "শেষ হয়ে গেছে" | `throw`, ধরবে `catch` |

## কোডে দেখি

### ১. `async` মানেই Promise

```ts
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function getPrice(item: string): Promise<number> {
  await wait(10);
  return item === "tea" ? 15 : 40;
}
const buzzer = getPrice("tea");
//    ^? Promise<number>
const price = await buzzer;
//    ^? number
console.log(buzzer instanceof Promise, price);
```

```text [আউটপুট]
true 15
```

### ২. ভুলে যাওয়া `await`

```ts
async function getPrice(item: string): Promise<number> {
  return 15;
}
const total = getPrice("tea") * 2;
if (getPrice("tea") > 10) {}

async function isOpen(): Promise<boolean> {
  return false;
}
if (isOpen()) {
  console.log("welcome");
}
```

```text [tsc]
main.ts(4,15): error TS2362: The left-hand side of an arithmetic operation must be of type 'any', 'number', 'bigint' or an enum type.
main.ts(5,5): error TS2365: Operator '>' cannot be applied to types 'Promise<number>' and 'number'.
main.ts(10,5): error TS2801: This condition will always return true since this 'Promise<boolean>' is always defined.
```

শেষেরটি সবচেয়ে ভয়ংকর: buzzer নিজে সবসময় "আছে", তাই `if` **সবসময়** সত্যি, দোকান বন্ধ থাকলেও। TypeScript ধরেছে।

তবে `save();` একা লিখে ভুলে গেলে সে ধরে না। তার জন্য lint-এর `no-floating-promises` ([Tooling](./tooling))।

### ৩. একসাথে, একের পর এক নয়

```ts
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
async function get<T>(value: T): Promise<T> {
  await wait(100);
  return value;
}
const start = performance.now();
const [name, points] = await Promise.all([get("Rina"), get(120)]);
//           ^? number
const ms = performance.now() - start;
console.log(name, points, ms < 180 ? "about 100 ms" : "slow");
```

```text [আউটপুট]
Rina 120 about 100 ms
```

`Promise.all` প্রতিটির type আলাদা মনে রাখে। দুটি আলাদা `await` লিখলে লাগত ২০০ ms।

### ৪. কেউ ব্যর্থ হলেও বাকিদের চাই

```ts
const jobs = [
  Promise.resolve("tea"),
  Promise.reject(new Error("no cake")),
];
const results = await Promise.allSettled(jobs);
for (const r of results) {
  console.log(r.status === "fulfilled" ? r.value : `failed: ${r.reason}`);
}
```

```text [আউটপুট]
tea
failed: Error: no cake
```

`r`-এর গায়ে `status` tag: [অধ্যায় ১১-র](./discriminated-unions) সেই ছাঁদ, JavaScript-এর নিজের ভেতরেই!

| | কেউ ব্যর্থ হলে |
| --- | --- |
| `Promise.all` | সাথে সাথে পুরোটা ব্যর্থ |
| `Promise.allSettled` | সবার খবর দেয় |
| `Promise.any` | প্রথম সফলটি |
| `Promise.race` | প্রথম যে-ই হোক |

### ৫. অনন্তকাল নয়: সময়সীমা

```ts
import { setTimeout as sleep } from "node:timers/promises";

async function slowJob(signal: AbortSignal): Promise<string> {
  await sleep(1000, undefined, { signal });
  return "done";
}
try {
  console.log(await slowJob(AbortSignal.timeout(30)));
} catch (error) {
  console.log(error instanceof Error ? error.name : error);
}
```

```text [আউটপুট]
AbortError
```

`fetch(url, { signal: AbortSignal.timeout(5000) })`-ও ঠিক একই। বাইরের কাজে সবসময় সীমা দিন।

### ৬. একে একে আসা: `for await`

```ts
async function* pages(): AsyncGenerator<string[]> {
  yield ["tea", "cake"];
  yield ["biscuit"];
}
let count = 0;
for await (const page of pages()) count += page.length;
console.log(count);
```

```text [আউটপুট]
3
```

বড় ফাইল, পাতায় পাতায় আসা API, AI-এর টুকরো টুকরো উত্তর: সব এভাবে পড়া যায়।

## বলুন তো, আউটপুট কী?

```ts
const names = ["a", "b"];
const upper = names.map(async (n) => n.toUpperCase());
console.log(upper.length, upper[0] === "A" as unknown);
console.log(await Promise.all(upper));
```

::: details উত্তর দেখুন
```text [আউটপুট]
2 false
[ 'A', 'B' ]
```

`map`-এ `async` দিলে পাওয়া যায় buzzer-এর তালিকা (`Promise<string>[]`), লেখার নয়। `Promise.all` দিয়ে সবগুলো একবারে খুলুন। `forEach`-এ `async` দিলে কেউ অপেক্ষাই করে না, তাই সেখানে `for...of`।
:::

## সাধারণ ভুল

**১. `async function f(): string`।** `Promise<string>` লিখতে হয়।

**২. `new Promise(async (resolve) => ...)`।** ভেতরের error হারিয়ে যায়। সোজা `async` function লিখুন।

**৩. Loop-এ একে একে `await`, যেখানে ক্রম লাগে না।** `Promise.all`। তবে হাজারটি একসাথে নয়, দশটি দশটি করে।

## পাঁচ লাইনে সারাংশ

1. `Promise<T>` buzzer, `await` খুললে `T`।
2. `async` মানেই ফেরত Promise।
3. একসাথে: `Promise.all`।
4. বাইরের কাজে সময়সীমা।
5. `map` + `async` = buzzer-এর তালিকা।

## নিজেকে যাচাই করুন

**১. `Awaited<T>` কী?**

::: details উত্তর
`await` করলে কী পাব তার type: `Awaited<ReturnType<typeof getPrice>>` হলো `number`।
:::

**২. ফাইলের একদম উপরে `await` চলে?**

::: details উত্তর
Module-এ চলে, এই অধ্যায়ের সব উদাহরণই তাই।
:::

**৩. `Promise<void>` কখন?**

::: details উত্তর
কাজ শেষ হওয়ার খবর লাগবে, কিন্তু ফল নেই। যেমন `wait`।
:::

## হাতে-কলমে

`retry(fn, times)` লিখুন: ব্যর্থ হলে আবার চেষ্টা, শেষবারও ব্যর্থ হলে সেই error-ই ছুড়বে।

::: details সমাধান
```ts
async function retry<T>(fn: () => Promise<T>, times: number): Promise<T> {
  for (let left = times; ; left--) {
    try {
      return await fn();
    } catch (error) {
      if (left <= 1) throw error;
      console.log("trying again");
    }
  }
}
let tries = 0;
const answer = await retry(async () => {
  if (++tries < 3) throw new Error("busy");
  return `ok after ${tries}`;
}, 5);
console.log(answer);
```

```text [আউটপুট]
trying again
trying again
ok after 3
```
`return await` জরুরি: শুধু `return fn()` লিখলে `catch` ব্যর্থতাটি দেখতেই পেত না।
:::

## রিভিশন

- `if (isOpen())` কেন সবসময় সত্যি?
- `all` আর `allSettled`-এর পার্থক্য?
- `map`-এ `async` দিলে কী পাওয়া যায়?
