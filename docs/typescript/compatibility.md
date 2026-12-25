# ৩২. কোনটি কোথায় বসে: Compatibility ও Variance

> **এই অধ্যায় শেষে পারবেন:** "এটি ওটির জায়গায় চলে না কেন?" প্রশ্নের উত্তর অনুমান না করে নিয়ম দিয়ে দিতে।
>
> **আগে জানা দরকার:** [Object](./objects-and-interfaces), [Generics](./generics)

## গল্প দিয়ে শুরু

আপনি "যেকোনো ফল" খান। কেউ আম দিল, খুশি। এবার উল্টো: আপনি একজন **রাঁধুনি চান যিনি যেকোনো ফল কাটতে পারেন**। এলেন একজন যিনি শুধু আম পারেন। চলবে? না, কাল কাঁঠাল এলে কী হবে? ফলের বেলায় নির্দিষ্টটি চলে, রাঁধুনির বেলায় **উল্টো**।

## সহজ করে ভাবুন: পাওয়া আর দেওয়া

- **যা পাব** (ফেরত, পড়া): নির্দিষ্ট হলে ভালো। আম দিন, ফল বলেই নেব।
- **যাকে দেব** (parameter): উদার হতে হবে। সব ফল নিতে পারে এমন কাউকে চাই।

## কোডে দেখি

### ১. বেশি ঘর আছে মানে চলে

```ts
type Fruit = { name: string };
type Mango = { name: string; sweet: boolean };

const mango: Mango = { name: "mango", sweet: true };
const fruit: Fruit = mango;
console.log(fruit.name);
```

```text [আউটপুট]
mango
```

`Mango` হলো `Fruit`-এর **উপ-type** (subtype): Fruit-এর সব আছে, সাথে বাড়তি। `Mango` যেখানে খুশি `Fruit`-এর জায়গায় বসে, উল্টো নয়।

### ২. Function: ফেরত সোজা, parameter উল্টো

```ts
type Fruit = { name: string };
type Mango = { name: string; sweet: boolean };

declare let makeFruit: () => Fruit;
declare let makeMango: () => Mango;
makeFruit = makeMango;
makeMango = makeFruit;

declare let cutFruit: (f: Fruit) => void;
declare let cutMango: (m: Mango) => void;
cutMango = cutFruit;
cutFruit = cutMango;
```

```text [tsc]
main.ts(7,1): error TS2322: Type '() => Fruit' is not assignable to type '() => Mango'.
  Property 'sweet' is missing in type 'Fruit' but required in type 'Mango'.
main.ts(12,1): error TS2322: Type '(m: Mango) => void' is not assignable to type '(f: Fruit) => void'.
  Types of parameters 'm' and 'f' are incompatible.
    Property 'sweet' is missing in type 'Fruit' but required in type 'Mango'.
```

- যে আম বানায়, সে ফলও বানায় ✓
- যে সব ফল কাটে, সে আমও কাটে ✓
- যে শুধু আম কাটে, তাকে সব ফলের কাজে দেওয়া যায় না ✗

### ৩. নামগুলো

| | কোথায় | দিক |
| --- | --- | --- |
| **Covariant** | ফেরত, `Promise<T>`, `readonly T[]` | একই দিকে |
| **Contravariant** | parameter | উল্টো |
| **Invariant** | যেখানে নেওয়া-দেওয়া দুটিই (`Box<T>`-এর get ও set) | হুবহু এক |

```ts
type Fruit = { name: string };
type Mango = { name: string; sweet: boolean };
interface Box<T> {
  get: () => T;
  set: (value: T) => void;
}
declare const mangoBox: Box<Mango>;
const fruitBox: Box<Fruit> = mangoBox;
```

```text [tsc]
main.ts(8,7): error TS2322: Type 'Box<Mango>' is not assignable to type 'Box<Fruit>'.
  Types of property 'set' are incompatible.
    Type '(value: Mango) => void' is not assignable to type '(value: Fruit) => void'.
      Types of parameters 'value' and 'value' are incompatible.
        Property 'sweet' is missing in type 'Fruit' but required in type 'Mango'.
```

মেনে নিলে কী হতো? `fruitBox.set({ name: "jackfruit" })`, আর আমের বাক্সে কাঁঠাল!

### ৪. যেখানে TypeScript ইচ্ছা করে ছাড় দেয়

```ts
type Fruit = { name: string };
type Mango = { name: string; sweet: boolean };

const mangoes: Mango[] = [{ name: "mango", sweet: true }];
const fruits: Fruit[] = mangoes;
fruits.push({ name: "jackfruit" });

console.log(mangoes.map((m) => m.sweet));
```

```text [আউটপুট]
[ true, undefined ]
```

`tsc` চুপ, অথচ আমের তালিকায় কাঁঠাল ঢুকে গেল। কড়া হলে সাধারণ কোড লেখাই দায় হতো, তাই array-তে ছাড়। বাঁচার উপায়: parameter-এ `readonly Fruit[]`, তাতে `push`-ই নেই।

একই ছাড় method-এও: `cut(f: Fruit): void` (method লেখা) ঢিলা, `cut: (f: Fruit) => void` (property লেখা) কড়া। নিজের interface-এ দ্বিতীয়টি নিরাপদ।

### ৫. `in` ও `out`

```ts
interface Producer<out T> {
  make: () => T;
}
interface Consumer<in T> {
  use: (value: T) => void;
}
const cook: Consumer<{ name: string }> = { use: (f) => console.log("cutting", f.name) };
const mangoCook: Consumer<{ name: string; sweet: boolean }> = cook;
mangoCook.use({ name: "mango", sweet: true });
```

```text [আউটপুট]
cutting mango
```

`out` মানে শুধু বেরোয়, `in` মানে শুধু ঢোকে। লেখা বাধ্যতামূলক নয়, library-তে ভুল ধরতে ও গতি বাড়াতে লেখে।

## বলুন তো, চলবে?

```ts
type Handler = (event: { type: string }) => void;
const onClick: Handler = (event: { type: string; x: number }) => {};
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(2,7): error TS2322: Type '(event: { type: string; x: number; }) => void' is not assignable to type 'Handler'.
  Types of parameters 'event' and 'event' are incompatible.
    Property 'x' is missing in type '{ type: string; }' but required in type '{ type: string; x: number; }'.
```

চলবে না। `Handler` বলছে "আমি শুধু `type` দেব", আর আপনি চাইছেন `x`-ও। Parameter-এর দিক উল্টো: আপনি **কম চাইতে** পারেন, বেশি নয়।
:::

## সাধারণ ভুল

**১. "`Mango[]` মানে `Fruit[]`, সবসময় নিরাপদ"।** পড়ার জন্য হ্যাঁ, লেখার জন্য না। `readonly` নিন।

**২. Error দেখে `as`।** আগে ভাবুন জিনিসটি **পাচ্ছেন**, না কাউকে **দিচ্ছেন**।

**৩. `{}`-কে খালি object ভাবা।** মানে "`null`/`undefined` ছাড়া যেকোনো কিছু", কারণ কোনো ঘরই চাওয়া হয়নি!

## পাঁচ লাইনে সারাংশ

1. আকৃতি থাকলেই বসে।
2. ফেরতে নির্দিষ্ট চলে।
3. Parameter-এ উদার লাগে।
4. নেওয়া-দেওয়া দুটি হলে হুবহু।
5. Array-তে ছাড় আছে, `readonly` নিন।

## নিজেকে যাচাই করুন

**১. দুটি class-এ একই ঘর, তারা কি বদলাবদলি?**

::: details উত্তর
হ্যাঁ, আকৃতি এক হলে। তবে `#` বা `private` ঘর থাকলে আলাদা।
:::

**২. `strictFunctionTypes` কী?**

::: details উত্তর
Parameter-এর উল্টো নিয়মটি চালু রাখে, `strict`-এর অংশ।
:::

**৩. এত কিছু মনে রাখতে হবে?**

::: details উত্তর
শুধু ফল আর রাঁধুনির গল্পটি।
:::

## হাতে-কলমে

`type Compare<T> = (a: T, b: T) => number`। `Fruit`-এর নাম দিয়ে সাজানোর একটি `Compare<Fruit>` কি `Mango[]` সাজাতে ব্যবহার করা যাবে? প্রমাণ করুন।

::: details সমাধান
```ts
type Fruit = { name: string };
type Mango = { name: string; sweet: boolean };
type Compare<T> = (a: T, b: T) => number;

const byName: Compare<Fruit> = (a, b) => a.name.localeCompare(b.name);
const mangoes: Mango[] = [
  { name: "langra", sweet: true },
  { name: "fazli", sweet: false },
];
console.log(mangoes.toSorted(byName).map((m) => m.name));
```

```text [আউটপুট]
[ 'fazli', 'langra' ]
```
যাবে: সে সব ফল মেলাতে পারে, আমও ফল।
:::

## রিভিশন

- ফল আর রাঁধুনির গল্পটি বলুন?
- `Mango[]`-কে `Fruit[]` ভাবলে কোথায় বিপদ?
- Method লেখা আর property লেখার পার্থক্য?
