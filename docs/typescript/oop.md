# ১৯. Class জোড়া: implements, extends, abstract

> **এই অধ্যায় শেষে পারবেন:** একটি কাজের কয়েক রকম রূপ লিখে, যেকোনোটি যেকোনো সময় বদলে বসাতে।
>
> **আগে জানা দরকার:** [Class](./classes), [type ও interface](./type-vs-interface)

## গল্প দিয়ে শুরু

দেয়ালের সুইচবোর্ড। আপনি পাখা, বাতি, charger যা-ই লাগান, plug-এর মাপ মিললেই চলে। Electric mistri জানেন না কাল কী লাগাবেন, তিনি শুধু **মাপটি** ঠিক রেখেছেন। `interface` হলো সেই মাপ।

## সহজ করে ভাবুন: Plug ও socket

- `interface`: socket-এর মাপ
- `implements`: "আমি এই মাপে বানানো"
- `extends`: আগের যন্ত্রটি নিয়ে তাতে একটু বাড়ানো

## কোডে দেখি

### ১. `implements`: কথা দেওয়া

```ts
interface Notifier {
  send(to: string, text: string): string;
}
class Sms implements Notifier {
  send(to: string, text: string) {
    return `sms to ${to}: ${text}`;
  }
}
class Email implements Notifier {
  readonly #from: string;
  constructor(from: string) {
    this.#from = from;
  }
  send(to: string, text: string) {
    return `email ${this.#from} -> ${to}: ${text}`;
  }
}
function orderReady(name: string, notifier: Notifier) {
  return notifier.send(name, "your tea is ready");
}
console.log(orderReady("017", new Sms()));
console.log(orderReady("mitu@example.com", new Email("shop@example.com")));
```

```text [আউটপুট]
sms to 017: your tea is ready
email shop@example.com -> mitu@example.com: your tea is ready
```

`orderReady` জানে না SMS না email। কাল WhatsApp এলে এই function-এ হাত দিতে হবে না।

কথা না রাখলে:

```ts
interface Notifier {
  send(to: string, text: string): string;
}
class Pigeon implements Notifier {
  send(to: string) {
    return 5;
  }
}
```

```text [tsc]
main.ts(5,3): error TS2416: Property 'send' in type 'Pigeon' is not assignable to the same property in base type 'Notifier'.
  Type '(to: string) => number' is not assignable to type '(to: string, text: string) => string'.
    Type 'number' is not assignable to type 'string'.
```

### ২. `extends`: আগেরটি + একটু

```ts
class Item {
  readonly name: string;
  readonly price: number;
  constructor(name: string, price: number) {
    this.name = name;
    this.price = price;
  }
  label(): string {
    return `${this.name}: ${this.price}`;
  }
}
class SaleItem extends Item {
  readonly off: number;
  constructor(name: string, price: number, off: number) {
    super(name, price);
    this.off = off;
  }
  override label(): string {
    return `${super.label()} (${this.off}% off)`;
  }
}
const items: Item[] = [new Item("tea", 15), new SaleItem("cake", 40, 10)];
for (const item of items) console.log(item.label());
console.log(items[1] instanceof SaleItem);
```

```text [আউটপুট]
tea: 15
cake: 40 (10% off)
true
```

`override` শব্দটি একটি পাহারাদার: উপরের class-এ ওই নাম না থাকলে (বানান ভুল, বা কেউ নাম বদলেছে) লাল দাগ দেয়।

```ts
class Item {
  label() { return "item"; }
}
class SaleItem extends Item {
  override lable() { return "sale"; }
}
```

```text [tsc]
main.ts(5,12): error TS4117: This member cannot have an 'override' modifier because it is not declared in the base class 'Item'. Did you mean 'label'?
```

### ৩. `abstract`: অর্ধেক নকশা

```ts
abstract class Report {
  abstract rows(): string[];

  print(): string {
    return ["== report ==", ...this.rows()].join("\n");
  }
}
class Sales extends Report {
  rows() { return ["tea 40", "cake 3"]; }
}
class Empty extends Report {}

new Sales().print();
new Report();
```

```text [tsc]
main.ts(11,7): error TS2515: Non-abstract class 'Empty' does not implement inherited abstract member rows from class 'Report'.
main.ts(14,1): error TS2511: Cannot create an instance of an abstract class.
```

`abstract` বলে: "ছাপানোর নিয়ম আমি জানি, সারিগুলো সন্তান দেবে।" আর অর্ধেক নকশা দিয়ে কিছু বানানো যায় না।

### ৪. জোড়া দেওয়া, না উত্তরাধিকার?

তিন ধাপের বেশি `extends` হলে কেউ বোঝে না কোন method কোথা থেকে এলো। বেশিরভাগ সময় **ভেতরে নিয়ে নেওয়াই** ভালো (composition):

```ts
type Price = (base: number) => number;
const off = (percent: number): Price => (p) => p * (1 - percent / 100);
const vat: Price = (p) => p * 1.05;

class Item {
  readonly name: string;
  readonly #base: number;
  readonly #rules: readonly Price[];
  constructor(name: string, base: number, rules: readonly Price[] = []) {
    this.name = name;
    this.#base = base;
    this.#rules = rules;
  }
  get price() {
    return this.#rules.reduce((p, rule) => rule(p), this.#base);
  }
}
console.log(new Item("cake", 100, [off(10), vat]).price);
```

```text [আউটপুট]
94.5
```

`SaleItem`, `VatItem`, `SaleVatItem`... বানাতে হলো না।

## বলুন তো, আউটপুট কী?

```ts
class Animal {
  sound() { return "..."; }
  speak() { return `I say ${this.sound()}`; }
}
class Cat extends Animal {
  override sound() { return "meow"; }
}
const a: Animal = new Cat();
console.log(a.speak());
```

::: details উত্তর দেখুন
```text [আউটপুট]
I say meow
```

`a`-র type `Animal`, কিন্তু জিনিসটি সত্যিই `Cat`। চলার সময় JavaScript আসল জিনিসের method খোঁজে। এর নাম polymorphism।
:::

## সাধারণ ভুল

**১. `implements` দিলে ঘরগুলো নিজে আসে ভাবা।** না, শুধু মেলায়। নিজে লিখতে হয়।

**২. Constructor-এ `super()` ভুলে যাওয়া।** `extends` থাকলে `this` ছোঁয়ার আগে লাগবেই।

**৩. একটিমাত্র class-এর জন্য `interface`।** দ্বিতীয় রূপ (বা test-এর নকল) এলে বানান। আগে নয়।

## পাঁচ লাইনে সারাংশ

1. `interface` মাপ, `implements` কথা।
2. `extends` নেয় ও বাড়ায়।
3. `override` লিখুন, বানান বাঁচে।
4. `abstract` অর্ধেক নকশা।
5. উত্তরাধিকারের আগে জোড়া লাগানো।

## নিজেকে যাচাই করুন

**১. একটি class কি দুটি `extends` করতে পারে?**

::: details উত্তর
না, একটিই। `implements` যত খুশি।
:::

**২. `noImplicitOverride` কী?**

::: details উত্তর
এই setting দিলে `override` লেখা বাধ্যতামূলক। বড় project-এ ভালো।
:::

**৩. Object কি class ছাড়াই `Notifier` হতে পারে?**

::: details উত্তর
পারে: `{ send: (to, text) => "..." }`। আকৃতিই সব। Test-এ এভাবেই নকল বানায়।
:::

## হাতে-কলমে

`Storage` interface: `get(key)`, `set(key, value)`। `MemoryStorage` লিখুন (Map দিয়ে), তারপর `LoudStorage`, যা **অন্য যেকোনো** Storage-কে মুড়ে প্রতিটি কাজ ছাপায়।

::: details সমাধান
```ts
interface Store {
  get(key: string): string | undefined;
  set(key: string, value: string): void;
}
class MemoryStore implements Store {
  #data = new Map<string, string>();
  get(key: string) { return this.#data.get(key); }
  set(key: string, value: string) { this.#data.set(key, value); }
}
class LoudStore implements Store {
  readonly #inner: Store;
  constructor(inner: Store) { this.#inner = inner; }
  get(key: string) {
    const value = this.#inner.get(key);
    console.log("get", key, "->", value);
    return value;
  }
  set(key: string, value: string) {
    console.log("set", key, value);
    this.#inner.set(key, value);
  }
}
const store: Store = new LoudStore(new MemoryStore());
store.set("tea", "15");
store.get("tea");
store.get("cake");
```

```text [আউটপুট]
set tea 15
get tea -> 15
get cake -> undefined
```
(`Storage` নামটি browser-এর নিজের একটি type, তাই `Store` নিলাম।)
:::

## রিভিশন

- `implements` আর `extends`-এর পার্থক্য?
- `override` কোন ভুল ধরে?
- কখন উত্তরাধিকারের বদলে জোড়া লাগাবেন?
