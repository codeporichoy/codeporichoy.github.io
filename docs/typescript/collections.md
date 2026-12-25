# ২৫. Map, Set, Iterator ও Generic Class

> **এই অধ্যায় শেষে পারবেন:** ঠিক পাত্রটি বাছতে (array, `Map`, `Set`), আর নিজের generic পাত্র বানাতে যা `for...of`-এ চলে।
>
> **আগে জানা দরকার:** [Generics](./generics), [Class](./classes)

## গল্প দিয়ে শুরু

১০ হাজার ছাত্রের তালিকায় একটি roll খুঁজছেন, পাতা উল্টে উল্টে। পাশের জন ফোনবইয়ের মতো সাজানো খাতা খুলে এক সেকেন্ডে পেল। **পাত্র ঠিক হলে কোড ছোট, কাজ দ্রুত।**

## সহজ করে ভাবুন: তিনটি পাত্র

| পাত্র | যেমন | কখন |
| --- | --- | --- |
| `T[]` | ট্রেনের বগি | ক্রম আছে, সব ঘুরে দেখব |
| `Map<K, V>` | ফোনবই | নাম দিয়ে খুঁজব |
| `Set<T>` | হাজিরা খাতা | আছে কি নেই, দুবার নয় |

## কোডে দেখি

### ১. `Map` ও `Set`

```ts
type Student = { roll: number; name: string };
const list: Student[] = [{ roll: 7, name: "Rina" }, { roll: 9, name: "Mitu" }];

const byRoll = new Map(list.map((s) => [s.roll, s]));
//    ^? Map<number, Student>
console.log(byRoll.get(9)?.name, byRoll.has(1));

const present = new Set([7, 9, 7]);
console.log(present.size, present.has(7));
console.log(present.union(new Set([1])).size, present.intersection(new Set([9])));
```

```text [আউটপুট]
Mitu false
2 true
3 Set(1) { 9 }
```

দুটি নিয়ম: `get` দেয় `V | undefined`; আর চাবি object হলে মেলে **একই জিনিস** হলে, একই রকম হলে নয়।

### ২. দল করা

```ts
const orders = [
  { item: "tea", price: 15 },
  { item: "cake", price: 40 },
  { item: "tea", price: 15 },
];
const groups = Map.groupBy(orders, (o) => o.item);
//    ^? Map<string, { item: string; price: number; }[]>
for (const [item, list] of groups) console.log(item, list.length);
```

```text [আউটপুট]
tea 2
cake 1
```

### ৩. নিজের পাত্র

```ts
class History<T> {
  #past: T[] = [];
  #now: T;
  readonly #limit: number;

  constructor(start: T, limit = 100) {
    this.#now = start;
    this.#limit = limit;
  }
  get now(): T {
    return this.#now;
  }
  push(value: T): void {
    this.#past = [...this.#past, this.#now].slice(-this.#limit);
    this.#now = value;
  }
  undo(): boolean {
    const last = this.#past.pop();
    if (last === undefined) return false;
    this.#now = last;
    return true;
  }
}
const text = new History("");
//    ^? History<string>
text.push("hello");
text.push("hello world");
text.undo();
console.log(text.now, text.undo(), text.undo());
```

```text [আউটপুট]
hello true false
```

একবার লিখলেন, এখন লেখা, ছবি, দাবার চাল: সবকিছুর undo হয়। (একটি ফাঁদ: `T` নিজেই `undefined` হলে `undo` ভুল বুঝবে। তখন `length` দেখুন।)

### ৪. `for...of`-এ চলা: Iterable

```ts
class Range implements Iterable<number> {
  readonly #from: number;
  readonly #to: number;
  constructor(from: number, to: number) {
    this.#from = from;
    this.#to = to;
  }
  *[Symbol.iterator](): Generator<number, void> {
    for (let n = this.#from; n <= this.#to; n++) yield n;
  }
}
const r = new Range(1, 5);
console.log([...r], Math.max(...r));
for (const n of r) if (n % 2 === 0) console.log("even", n);
```

```text [আউটপুট]
[ 1, 2, 3, 4, 5 ] 5
even 2
even 4
```

`Symbol.iterator` থাকলেই spread, `for...of`, `Array.from`, `new Set(...)` সব চলে। `*` আর `yield` মানে "একটি দাও, থামো, চাইলে পরেরটি"।

### ৫. অলস তালিকা

```ts
function* numbers(): Generator<number, never> {
  for (let n = 1; ; n++) yield n;
}
const result = numbers()
  .filter((n) => n % 7 === 0)
  .map((n) => n * n)
  .take(3)
  .toArray();
console.log(result);
```

```text [আউটপুট]
[ 49, 196, 441 ]
```

অসীম তালিকা, অথচ থেমে গেল: লাগল মাত্র তিনটি, তাই তিনটিই বানিয়েছে।

### ৬. নেওয়ার সময় উদার হোন

```ts
function total(prices: Iterable<number>): number {
  let sum = 0;
  for (const p of prices) sum += p;
  return sum;
}
console.log(total([1, 2]), total(new Set([5, 5])), total(new Map([["a", 3]]).values()));
```

```text [আউটপুট]
3 5 3
```

Parameter-এ যতটা ঢিলা দরকার (`Iterable`, `readonly T[]`), ফেরতে যতটা নির্দিষ্ট পারা যায়।

## বলুন তো, আউটপুট কী?

```ts
const seen = new Set<{ id: number }>();
seen.add({ id: 1 });
seen.add({ id: 1 });
console.log(seen.size, seen.has({ id: 1 }));
```

::: details উত্তর দেখুন
```text [আউটপুট]
2 false
```

তিনটি `{ id: 1 }` দেখতে এক, কিন্তু **আলাদা** তিনটি object। `Set` আর `Map` চাবি মেলায় `===` দিয়ে। তাই চাবি হোক `id` নিজেই, বা `` `${a}:${b}` `` জাতীয় লেখা।
:::

## সাধারণ ভুল

**১. `new Map({ tea: 15 })`।** `Map` নেয় জোড়ার তালিকা: `new Map(Object.entries({ tea: 15 }))`।

**২. `JSON.stringify(map)`।** আসে `{}`! `Object.fromEntries(map)` বা `[...map]`।

**৩. `map.has(k) ? map.get(k).x : ...`।** `has`-এর পরেও `get` হলো `V | undefined`। একবার `get`, তারপর `if`।

## পাঁচ লাইনে সারাংশ

1. ক্রমে array, খোঁজায় `Map`, একবার করে `Set`।
2. `get` মানে নাও থাকতে পারে।
3. Object চাবি মেলে একই জিনিসে।
4. `Symbol.iterator` দিলে `for...of`।
5. নিতে উদার, দিতে নির্দিষ্ট।

## নিজেকে যাচাই করুন

**১. `Record` না `Map`?**

::: details উত্তর
চাবি আগে জানা, বা JSON-এ যাবে: `Record`। চলার সময় যোগ-বাদ: `Map`।
:::

**২. `WeakMap` কী?**

::: details উত্তর
চাবি-object টি আর কেউ না রাখলে নিজেই মুছে যায়। Cache-এ কাজে লাগে।
:::

**৩. `ReadonlyMap`?**

::: details উত্তর
`readonly T[]`-এর মতোই: পড়া যায়, বদলানো যায় না।
:::

## হাতে-কলমে

`Counter<T>` বানান: `add(x)`, `top(n)`: সবচেয়ে বেশিবার আসা n-টি `[জিনিস, কতবার]`।

::: details সমাধান
```ts
class Counter<T> {
  #counts = new Map<T, number>();
  constructor(items: Iterable<T> = []) {
    for (const item of items) this.add(item);
  }
  add(item: T): void {
    this.#counts.set(item, (this.#counts.get(item) ?? 0) + 1);
  }
  top(n: number): [T, number][] {
    return [...this.#counts].sort((a, b) => b[1] - a[1]).slice(0, n);
  }
}
console.log(new Counter("bangladesh").top(2));
console.log(new Counter([3, 3, 1]).top(1));
```

```text [আউটপুট]
[ [ 'a', 2 ], [ 'b', 1 ] ]
[ [ 3, 2 ] ]
```
:::

## রিভিশন

- কখন কোন পাত্র?
- `Set`-এ object দুবার ঢোকে কেন?
- `Iterable<T>` নিলে কী সুবিধা?
