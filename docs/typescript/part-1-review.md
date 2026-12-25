# 🛠 Part 1: Project ও Revision

আটটি অধ্যায়ে ভিত তৈরি। এবার সব একসাথে।

## প্রজেক্ট: চায়ের দোকানের হিসাব

একটি ফাইলে লিখুন:

1. `Item` type: নাম, দাম, ঐচ্ছিক `soldOut`
2. `Line` type: item-এর নাম ও কয়টি
3. `findItem(menu, name)`: পেলে item, না পেলে `undefined`
4. `bill(menu, lines)`: মোট দাম আর যেগুলো পাওয়া যায়নি তার তালিকা
5. রসিদ ছাপানো

নিয়ম: `any` নয়, `as` নয়, `!` নয়।

::: details একটি সমাধান
```ts
type Item = { readonly name: string; price: number; soldOut?: boolean };
type Line = { name: string; count: number };

const menu: readonly Item[] = [
  { name: "tea", price: 15 },
  { name: "biscuit", price: 10 },
  { name: "cake", price: 40, soldOut: true },
];

function findItem(items: readonly Item[], name: string): Item | undefined {
  return items.find((item) => item.name === name && !item.soldOut);
}

function bill(items: readonly Item[], lines: readonly Line[]) {
  const missing: string[] = [];
  let total = 0;
  for (const { name, count } of lines) {
    const item = findItem(items, name);
    if (!item) {
      missing.push(name);
      continue;
    }
    total += item.price * count;
    console.log(`${name.padEnd(8)} ${count} x ${item.price} = ${item.price * count}`);
  }
  return { total, missing };
}

const result = bill(menu, [
  { name: "tea", count: 3 },
  { name: "cake", count: 1 },
  { name: "biscuit", count: 2 },
]);
console.log("total", result.total, "missing", result.missing);
```

```text [আউটপুট]
tea      3 x 15 = 45
biscuit  2 x 10 = 20
total 65 missing [ 'cake' ]
```
`if (!item)`-এর পরে TypeScript জানে `item` সত্যিই আছে। এই কৌশলটির নাম narrowing, [Part 2](./narrowing)-এর নায়ক।
:::

## মিশ্র প্রশ্ন

**১. `const x = 5` আর `let x = 5`: type কী কী?**

::: details উত্তর
`5` আর `number`। `const` বদলাবে না, তাই ঠিক মানটিই। ([মূল Type](./basic-types))
:::

**২. `node main.ts` চলল, তাই type ঠিক আছে। সত্যি?**

::: details উত্তর
না, Node দেখে না। `npx tsc` চালান। ([Setup](./setup))
:::

**৩. `["tea", 15]`-এর type কি `[string, number]`?**

::: details উত্তর
না, `(string | number)[]`। Tuple চাইলে লিখে বলতে হয়, বা `as const`। ([Array ও Tuple](./arrays-tuples))
:::

**৪. `{ name: "x", pirce: 5 }`-এ লাল দাগ, কিন্তু variable-এ রেখে দিলে নেই। কেন?**

::: details উত্তর
সরাসরি লেখা object-এ বাড়তি ঘর মানে সম্ভাব্য বানান ভুল। Variable-এ আকৃতি মিললেই চলে। (যদি দরকারি `price` না থাকে, তখন দুভাবেই ধরা পড়ে।) ([Object](./objects-and-interfaces))
:::

**৫. ১২ লাইনের error। কোথা থেকে শুরু?**

::: details উত্তর
শেষ লাইন থেকে। ([Error পড়া](./reading-errors))
:::
