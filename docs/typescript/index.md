# TypeScript: গল্পে গল্পে শেখা 🟦

`undefined is not a function`, রাত এগারোটায়, খদ্দেরের সামনে। TypeScript এই ভুলগুলো ধরে **লেখার সময়ই**, চালানোর আগে। এই বইয়ে শিখবেন গল্প, উপমা আর আসল compiler দিয়ে মেলানো কোড দিয়ে, প্রথম type থেকে নিজের ছোট ORM বানানো পর্যন্ত।

---

## 📖 আপনার অগ্রগতি

<BookProgress section="/typescript/" />

প্রতিটি অধ্যায়ের শেষে "অধ্যায়টি পড়া শেষ" বোতামে চাপ দিন। ১, ৭ ও ৩০ দিন পরে এখানেই রিভিশনের কথা মনে করিয়ে দেওয়া হবে। হিসাবটি শুধু আপনার এই ব্রাউজারে জমা থাকে।

## 🗺️ সূচিপত্র

৪৮টি অধ্যায়, ৮টি Part। প্রথম সাতটি Part-এর শেষে একটি প্রজেক্ট ও মিশ্র প্রশ্ন, শেষ Part পুরোটাই প্রজেক্ট ও ইন্টারভিউ।

| Part | কী শিখবেন | অধ্যায় |
| --- | --- | --- |
| [Part 1: TypeScript Basics](./getting-started) | প্রথম type, array, object, function, error পড়া | ১–৮ |
| [Part 2: Type দিয়ে ভাবা](./unions) | union, narrowing, `null` সামলানো, `unknown` | ৯–১৬ |
| [Part 3: Function, Class ও Module](./functions-advanced) | overload, class, import, async, error | ১৭–২২ |
| [Part 4: Generics](./generics) | `<T>`, constraint, Map ও Set, `Partial`, `Pick` | ২৩–২৬ |
| [Part 5: Type থেকে Type](./keyof-typeof) | `keyof`, mapped, conditional, `infer`, brand | ২৭–৩২ |
| [Part 6: Tooling](./tsconfig) | tsconfig, JS থেকে সরানো, `.d.ts`, test, lint | ৩৩–৩৯ |
| [Part 7: বাস্তব দুনিয়ায়](./runtime-validation) | Zod, DOM, React, Express, frontend-backend এক type | ৪০–৪৪ |
| [Part 8: Project ও Interview](./project-todo) | তিনটি প্রজেক্ট, ৩০টি প্রশ্ন | ৪৫–৪৮ |

**কোথা থেকে শুরু করবেন?**

- **JavaScript একটু জানেন, TypeScript একদম নতুন:** [অধ্যায় ১](./getting-started) থেকে ক্রমে, দিনে একটি করে। Part 1 থেকে 3 শেষ হলেই রোজকার কাজ চলে যায়।
- **JavaScript ভুলে গেছেন:** [অধ্যায় ২](./beginner) যেটুকু লাগবে ঝালিয়ে দেবে।
- **লিখতে পারেন, কিন্তু `any` আর `as` দিয়ে পার পান:** [Part 2](./unions) থেকে।
- **`<T extends ...>` দেখলে ভয়:** [Generics](./generics), তারপর [Part 5](./keyof-typeof)।
- **পুরোনো JavaScript project সরাবেন:** [JavaScript থেকে TypeScript](./js-to-ts)।
- **সামনে ইন্টারভিউ:** [প্রশ্ন ও উত্তর](./interview), আটকালে সেই অধ্যায়ে।

## 🧠 প্রতিটি অধ্যায় যেভাবে সাজানো

গল্প → সহজ উপমা → কোডে দেখি → "বলুন তো" → সাধারণ ভুল → পাঁচ লাইনে সারাংশ → যাচাই → হাতে-কলমে → রিভিশন।

**শুধু পড়বেন না, টাইপ করুন, আর ইচ্ছা করে ভাঙুন।** লাল দাগ এখানে শিক্ষক।

## 💻 কোডগুলো যেভাবে পড়বেন

- **লাগবে:** Node.js 24 বা নতুন, আর TypeScript 7। বসানো [অধ্যায় ৩-এ](./setup)। Install না করেও [TypeScript Playground](https://www.typescriptlang.org/play)-এ বেশিরভাগ কোড চালানো যায়।
- **`//  ^? string`** মানে ঠিক ওপরের নামটিতে mouse রাখলে editor এই type দেখাত।
- **`main.ts(5,6): error ...`** লেখা ব্লক `tsc`-এর আসল উত্তর: ৫ নম্বর লাইনের ৬ নম্বর অক্ষর। এই ভুলগুলো ইচ্ছা করে রাখা।
- **কোডের ওপরে ফাইলের নাম** (যেমন `price.ts`) থাকলে সেই নামে রাখুন, একই অধ্যায়ের পরের কোড সেটি import করে। নাম না থাকলে সেটি `main.ts`।
- **`// @lib: es2022`** জাতীয় প্রথম লাইন মানে শুধু ওই কোডের জন্য tsconfig-এর setting-টি আলাদা।
- **"চালাবেন না"** লেখা ব্লক দেখার জন্য: আলাদা library, server বা বাকি কোড লাগে।

---

**প্রস্তুত?** [অধ্যায় ১](./getting-started) দিয়ে শুরু করুন।
