# ১. TypeScript কী, আর কেন

> **এই অধ্যায় শেষে পারবেন:** TypeScript কোন সমস্যার সমাধান তা এক মিনিটে বোঝাতে, আর প্রথম ভুলটি program চালানোর **আগেই** ধরতে।
>
> **আগে জানা দরকার:** একটু JavaScript ([পরের অধ্যায়ে](./beginner) ঝালিয়ে নেব)

## গল্প দিয়ে শুরু

রিনার চায়ের দোকানের app। একজন customer নিল চা (১৫ টাকা) আর বিস্কুট (১০ টাকা)। Bill এলো **১৫১০** টাকা! চায়ের দামটি এসেছিল সংখ্যা নয়, লেখা (`"15"`) হয়ে। JavaScript একটি কথাও বলেনি। ভুলটি ধরল customer, দুপুরের ভিড়ের মধ্যে।

TypeScript থাকলে ভুলটি ধরা পড়ত **লেখার সময়ই**, লাল দাগে।

## সহজ করে ভাবুন: চেকলিস্ট হাতে বন্ধু

বিমান ওড়ার আগে একজন চেকলিস্ট মেলায়: তেল আছে? দরজা বন্ধ? সে বিমান চালায় না, উড়লে সাথেও যায় না। শুধু আগে বলে দেয়, "এভাবে উড়লে বিপদ।"

- **JavaScript** হলো বিমান, যা সত্যিই চলে।
- **TypeScript** হলো JavaScript + চেকলিস্ট (type)।
- চলার আগে type-গুলো মুছে যায়, থাকে সাধারণ JavaScript।

```mermaid
graph LR
    A["main.ts"] --> B{"tsc: type মেলে?"}
    B -- "না" --> C["লাল দাগ, কোন লাইনে"]
    B -- "হ্যাঁ" --> D["type মুছে JavaScript"]
    D --> E["Node.js বা browser"]
```

## কোডে দেখি

### ১. সমস্যাটি, JavaScript-এ

```js
function bill(tea, biscuit) {
  return tea + biscuit;
}
console.log(bill(15, 10));
console.log(bill("15", 10));
```

```text [আউটপুট]
25
1510
```

দ্বিতীয়টি ভুল, অথচ কোনো error নেই। `"15"` লেখা, তাই `+` যোগ করেনি, **জোড়া লাগিয়েছে**।

### ২. একই কোড, TypeScript-এ

```ts
function bill(tea: number, biscuit: number) {
  return tea + biscuit;
}
bill(15, 10);
bill("15", 10);
```

```text [tsc]
main.ts(5,6): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
```

`: number` মানে "এখানে শুধু সংখ্যা"। দ্বিতীয় ডাকটি চালানোর আগেই ধরা পড়ল। লেখাটি পড়ুন:

| অংশ | মানে |
| --- | --- |
| `main.ts(5,6)` | কোন ফাইল, লাইন ৫, ঘর ৬ |
| `error TS2345` | ভুলের নম্বর, খোঁজা যায় |
| বাকিটা | `string` দিয়েছেন, লাগবে `number` |

### ৩. সবখানে type লিখতে হয় না

TypeScript নিজেই অনেক কিছু বুঝে নেয়। এই বইয়ে `^?` চিহ্নটি দেখায় উপরের নামটির type কী:

```ts
const shop = "Rina Tea";
//    ^? "Rina Tea"
const cups = [2, 3, 1];
//    ^? number[]
const total = cups.reduce((sum, n) => sum + n, 0);
//    ^? number
console.log(`${shop}: ${total} cups`);
```

```text [আউটপুট]
Rina Tea: 6 cups
```

আপনার editor-এ নামের উপর mouse রাখলে একই জিনিস দেখবেন।

### ৪. TypeScript যা করে না

চলার সময় সে আর নেই। বাইরে থেকে আসা ডেটা সে পরীক্ষা করে না:

```ts
const answer: { price: number } = JSON.parse('{"price": "fifteen"}');
console.log(answer.price);
console.log(typeof answer.price);
```

```text [আউটপুট]
fifteen
string
```

`JSON.parse`-এর ফলকে TypeScript বিশ্বাস করে নেয়। এর সমাধান [অধ্যায় ৪০-এ](./runtime-validation)।

## বলুন তো, আউটপুট কী?

```ts
const age: number = "30";
console.log(age + 1);
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.
```

```text [আউটপুট]
301
```

`tsc` লাল দাগ দিল, তবু program **চলল**! Type-এর ভুল কোড থামায় না, শুধু জানায়। Node type মুছে চালিয়ে দেয়। তাই team-এ নিয়ম: `tsc`-তে ভুল থাকলে code জমা নয়।
:::

## সাধারণ ভুল

**১. "TypeScript নতুন একটি ভাষা, JavaScript লাগবে না।"** উল্টো: সব JavaScript-ই TypeScript-এ চলে। JavaScript না জানলে এগোনো যায় না।

**২. সবকিছুতে type লেখা।** `const shop: string = "Rina Tea"`-তে `: string` বাড়তি, TypeScript জানে। Function-এর parameter-এ লিখুন, বাকিটা দরকারে।

**৩. "TypeScript থাকলে test লাগে না।"** Type বলে "সংখ্যা এসেছে", "সঠিক সংখ্যা এসেছে" বলে না।

## পাঁচ লাইনে সারাংশ

1. TypeScript = JavaScript + type।
2. ভুল ধরে চালানোর আগে।
3. চলার সময় type থাকে না।
4. অনেক type সে নিজে বোঝে।
5. বাইরের ডেটা আলাদা করে যাচাই।

## নিজেকে যাচাই করুন

**১. Browser কি TypeScript বোঝে?**

::: details উত্তর
না। আগে JavaScript-এ বদলাতে হয়। Node.js অবশ্য এখন `.ts` ফাইল সরাসরি চালায়, type মুছে।
:::

**২. TypeScript 7 শুনেছি আলাদা কিছু?**

::: details উত্তর
ভাষা একই, compiler-টি নতুন করে Go-তে লেখা, তাই প্রায় ১০ গুণ দ্রুত। এই বই 7.1 দিয়ে মেলানো।
:::

**৩. ছোট script-এও লাগবে?**

::: details উত্তর
বাধ্য নয়, তবে editor-এর সাজেশন আর ভুল ধরাটুকু ছোট কাজেও আরাম দেয়।
:::

## হাতে-কলমে

[TypeScript Playground](https://www.typescriptlang.org/play) খুলুন (কিছু install লাগে না)। `greet` নামে একটি function লিখুন যা নাম (`string`) নেয় ও `"Hello, Rina"` ফেরত দেয়। তারপর ইচ্ছা করে `greet(5)` লিখে লাল দাগ দেখুন।

::: details সমাধান
```ts
function greet(name: string) {
  return `Hello, ${name}`;
}
greet("Rina");
greet(5);
```

```text [tsc]
main.ts(5,7): error TS2345: Argument of type 'number' is not assignable to parameter of type 'string'.
```
:::

## রিভিশন

- TypeScript কখন ভুল ধরে?
- চলার সময় type-এর কী হয়?
- কোন ভুল সে ধরতে পারে না?
