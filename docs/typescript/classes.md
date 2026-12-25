# ১৮. Class: নকশা ও তালা

> **এই অধ্যায় শেষে পারবেন:** ডেটা আর তার কাজ এক জায়গায় রাখা class লিখতে, আর ভেতরের জিনিসে সত্যিকার তালা দিতে।
>
> **আগে জানা দরকার:** [Object](./objects-and-interfaces)

## গল্প দিয়ে শুরু

মাটির ব্যাংক। টাকা ঢোকানোর ফুটো আছে, ঝাঁকালে শব্দে আন্দাজ পাওয়া যায়, কিন্তু ভেতরে হাত ঢোকে না। এটিই ভালো নকশা: **যা করার, ফুটো দিয়ে**। কেউ সরাসরি ভেতরের টাকা কমাতে পারে না।

## সহজ করে ভাবুন: মাটির ব্যাংক

| ব্যাংক | Class |
| --- | --- |
| নকশা (ছাঁচ) | `class Bank` |
| বানানো একটি | `new Bank()` |
| ফুটো | method |
| ভেতরের টাকা | `#balance` |
| ঝাঁকিয়ে দেখা | `get balance()` |

## কোডে দেখি

### ১. একটি class

```ts
class Account {
  readonly owner: string;
  #balance = 0;

  constructor(owner: string) {
    this.owner = owner;
  }
  deposit(amount: number): void {
    if (amount <= 0) throw new Error("amount must be positive");
    this.#balance += amount;
  }
  get balance(): number {
    return this.#balance;
  }
}
const rina = new Account("Rina");
rina.deposit(500);
rina.deposit(50);
console.log(rina.owner, rina.balance);
console.log(rina);
```

```text [আউটপুট]
Rina 550
Account { owner: 'Rina' }
```

ছাপানোর সময়ও `#balance` দেখা যায় না। এটি JavaScript-এর নিজের তালা, **চলার সময়ও** কাজ করে।

### ২. কী কী আটকায়

```ts
class Account {
  readonly owner: string;
  phone: string;
  #balance = 0;
  constructor(owner: string) {
    this.owner = owner;
  }
  get balance() {
    return this.#balance;
  }
}
const a = new Account("Rina");
a.#balance = 1000;
a.balance = 1000;
a.owner = "Mitu";
```

```text [tsc]
main.ts(3,3): error TS2564: Property 'phone' has no initializer and is not definitely assigned in the constructor.
main.ts(13,3): error TS18013: Property '#balance' is not accessible outside class 'Account' because it has a private identifier.
main.ts(14,3): error TS2540: Cannot assign to 'balance' because it is a read-only property.
main.ts(15,3): error TS2540: Cannot assign to 'owner' because it is a read-only property.
```

`phone`-এ মান দিতে ভুলেছি, সেটিও ধরেছে (`strict`-এর অংশ)।

### ৩. `private` আর `#`

পুরোনো কোডে `private` দেখবেন। পার্থক্যটি জরুরি:

```ts
class Old {
  private secret = "abc";
}
class New {
  #secret = "abc";
}
const old = new Old();
old.secret;
console.log(JSON.stringify(old), JSON.stringify(new New()));
```

```text [tsc]
main.ts(8,5): error TS2341: Property 'secret' is private and only accessible within class 'Old'.
```

```text [আউটপুট]
{"secret":"abc"} {}
```

`private` শুধু TypeScript-এর মানা, চলার সময় সব খোলা: JSON-এও চলে গেল! `#` সত্যিকার তালা। নতুন কোডে `#`।

| | কে দেখে |
| --- | --- |
| (কিছু না) বা `public` | সবাই |
| `protected` | এই class ও তার সন্তান (শুধু type-এ) |
| `private` | এই class (শুধু type-এ) |
| `#name` | এই class, সত্যি সত্যি |

### ৪. Constructor-এর ছোট লেখা, আর কেন এড়াব

অনেক কোডে (Angular, NestJS) দেখবেন:

```ts
class User {
  constructor(private name: string, public age: number) {}
}
```

```text [tsc]
main.ts(2,15): error TS1294: This syntax is not allowed when 'erasableSyntaxOnly' is enabled.
main.ts(2,37): error TS1294: This syntax is not allowed when 'erasableSyntaxOnly' is enabled.
```

একবারে ঘোষণা ও বসানো। কিন্তু type মুছলেই এটি JavaScript হয় না, তাই Node সরাসরি চালায় না, আর আমাদের setting মানা করে। দেখলে চিনবেন, নিজে লম্বাটিই লিখুন।

### ৫. `static`: ছাঁচের নিজের জিনিস

```ts
class Temperature {
  static readonly boiling = 100;
  readonly celsius: number;

  constructor(celsius: number) {
    this.celsius = celsius;
  }
  static fromFahrenheit(f: number): Temperature {
    return new Temperature(((f - 32) * 5) / 9);
  }
  get isBoiling() {
    return this.celsius >= Temperature.boiling;
  }
}
const t = Temperature.fromFahrenheit(212);
console.log(t.celsius, t.isBoiling);
```

```text [আউটপুট]
100 true
```

`fromFahrenheit`-এর মতো নামওয়ালা বানানোর পথ constructor-এর চেয়ে বেশি কথা বলে।

### ৬. Class কখন, কখন নয়

- **নিন:** ভেতরে অবস্থা আছে, আর নিয়ম মেনে বদলাতে হবে (account, cart, সংযোগ)।
- **নেবেন না:** শুধু ডেটা (`type` যথেষ্ট), বা শুধু কয়েকটি function (সাধারণ module)।

## বলুন তো, আউটপুট কী?

```ts
class Counter {
  count = 0;
  add() {
    this.count++;
    return this;
  }
}
const c = new Counter();
const same = c.add().add();
c.add();
console.log(same.count, same === c);
```

::: details উত্তর দেখুন
```text [আউটপুট]
3 true
```

`return this` একই জিনিস ফেরত দেয়, তাই একটির পর একটি জোড়া যায় (chaining)। `same` আর `c` আলাদা নয়, তাই শেষের `add`-ও দেখা যায়।
:::

## সাধারণ ভুল

**১. `new` ভুলে `Account("Rina")`।** TypeScript ধরে, JavaScript-এ চলার সময় error।

**২. Class-এর জিনিস JSON করে ফেরত এনে method ডাকা।** JSON-এ শুধু ডেটা যায়, method নয়। ফেরার পথে আবার `new`।

**৩. প্রতিটি ঘরে `get` আর `set`।** কোনো নিয়ম না থাকলে সাধারণ ঘরই ভালো।

## পাঁচ লাইনে সারাংশ

1. Class = ডেটা + নিয়ম।
2. `#` সত্যিকার তালা, `private` কাগুজে।
3. `readonly` একবার বসে।
4. `static` ছাঁচের নিজের।
5. শুধু ডেটা হলে `type`।

## নিজেকে যাচাই করুন

**১. Class নিজেই কি type?**

::: details উত্তর
হ্যাঁ। `Account` নামটি মান (ছাঁচ) ও type (তৈরি জিনিস) দুটিই।
:::

**২. `accessor` শব্দটি কী?**

::: details উত্তর
Getter ও setter একসাথে বানানোর নতুন লেখা, decorator-এর সাথে কাজে লাগে।
:::

**৩. Object-এ সরাসরি লেখা method-এর চেয়ে কী বাড়তি?**

::: details উত্তর
অনেকগুলো বানালে method একবারই থাকে, `#` পাওয়া যায়, `instanceof` চলে।
:::

## হাতে-কলমে

`Cart` class: `add(name, price, count = 1)`, `remove(name)`, আর `total` (getter)। ভেতরের তালিকা বাইরে থেকে ছোঁয়া যাবে না।

::: details সমাধান
```ts
class Cart {
  #lines = new Map<string, { price: number; count: number }>();

  add(name: string, price: number, count = 1): this {
    const line = this.#lines.get(name) ?? { price, count: 0 };
    this.#lines.set(name, { price, count: line.count + count });
    return this;
  }
  remove(name: string): boolean {
    return this.#lines.delete(name);
  }
  get total(): number {
    return [...this.#lines.values()].reduce((sum, l) => sum + l.price * l.count, 0);
  }
}
const cart = new Cart().add("tea", 15, 2).add("cake", 40).add("tea", 15);
console.log(cart.total, cart.remove("cake"), cart.total);
```

```text [আউটপুট]
85 true 45
```
:::

## রিভিশন

- `private` আর `#`-এর পার্থক্য কোথায় ধরা পড়ে?
- Constructor-এর ছোট লেখা Node চালায় না কেন?
- কখন class নেবেন না?
