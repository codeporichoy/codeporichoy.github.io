# ৩১. পেশাদারদের ছাঁদ: Brand, Builder, Event

> **এই অধ্যায় শেষে পারবেন:** বড় project-এ বারবার দেখা চারটি type-ছাঁদ চিনে নিজে ব্যবহার করতে।
>
> **আগে জানা দরকার:** [Mapped type](./mapped-types), [Conditional type](./conditional-types)

## গল্প দিয়ে শুরু

Bank-এ টাকা পাঠাচ্ছেন। `transfer(from: string, to: string)`। একদিন কেউ `transfer(to, from)` লিখল, টাকা গেল উল্টো দিকে। দুটিই `string`, TypeScript কিছু বলেনি। আসল নোট আর খেলনা নোট, দুটিই কাগজ। তবু আলাদা করা যায়, কারণ আসলটিতে **জলছাপ** আছে।

## সহজ করে ভাবুন: জলছাপ (brand)

Brand হলো type-এর গায়ে অদৃশ্য জলছাপ। চলার সময় সাধারণ `string`-ই, কিন্তু TypeScript জানে কোনটি যাচাই হয়ে এসেছে।

## কোডে দেখি

### ১. Brand

```ts
declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

type UserId = Brand<number, "UserId">;
type OrderId = Brand<number, "OrderId">;

const userId = (n: number) => n as UserId;
const orderId = (n: number) => n as OrderId;

function cancel(order: OrderId, by: UserId) {}

cancel(orderId(18), userId(7));
cancel(userId(7), orderId(18));
cancel(18, 7);
```

```text [tsc]
main.ts(13,8): error TS2345: Argument of type 'UserId' is not assignable to parameter of type 'OrderId'.
  Type 'UserId' is not assignable to type '{ readonly [brand]: "OrderId"; }'.
    Types of property '[brand]' are incompatible.
      Type '"UserId"' is not assignable to type '"OrderId"'.
main.ts(14,8): error TS2345: Argument of type 'number' is not assignable to parameter of type 'OrderId'.
  Type 'number' is not assignable to type '{ readonly [brand]: "OrderId"; }'.
```

`as` আছে শুধু বানানোর ছোট function দুটিতে। বাকি কোডে id গুলিয়ে ফেলা **অসম্ভব**।

আরও কাজের: যাচাই হয়ে গেছে তার প্রমাণ।

```ts
declare const brand: unique symbol;
type Email = string & { readonly [brand]: "Email" };

function parseEmail(text: string): Email {
  const clean = text.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(clean)) throw new Error(`bad email: ${text}`);
  return clean as Email;
}
function sendMail(to: Email) {
  return `sending to ${to}`;
}
console.log(sendMail(parseEmail(" Rina@Example.com ")));
```

```text [আউটপুট]
sending to rina@example.com
```

`sendMail` নিজে আর যাচাই করে না। Type-ই প্রমাণ যে কেউ আগে করেছে।

### ২. Event: নাম অনুযায়ী ডেটা

```ts
type Events = {
  paid: { orderId: number; amount: number };
  closed: undefined;
};

class Emitter<E extends Record<string, unknown>> {
  #handlers: { [K in keyof E]?: ((data: E[K]) => void)[] } = {};

  on<K extends keyof E>(name: K, handler: (data: E[K]) => void): () => void {
    const list = (this.#handlers[name] ??= []);
    list.push(handler);
    return () => void list.splice(list.indexOf(handler), 1);
  }
  emit<K extends keyof E>(name: K, ...[data]: E[K] extends undefined ? [] : [E[K]]): void {
    for (const handler of [...(this.#handlers[name] ?? [])]) handler(data as E[K]);
  }
}

const shop = new Emitter<Events>();
const stop = shop.on("paid", (e) => console.log(`order ${e.orderId}: ${e.amount} taka`));
shop.on("closed", () => console.log("good night"));
shop.emit("paid", { orderId: 18, amount: 50 });
stop();
shop.emit("paid", { orderId: 19, amount: 70 });
shop.emit("closed");
```

```text [আউটপুট]
order 18: 50 taka
good night
```

`...[data]: ... ? [] : [E[K]]` অংশটি বলে: "`closed`-এ কিছু দিতে হবে না, `paid`-এ দিতেই হবে।"

### ৩. Builder: ধাপ মনে রাখা type

```ts
class Query<Selected extends string = never> {
  readonly #parts: readonly string[];
  constructor(parts: readonly string[] = []) {
    this.#parts = parts;
  }
  select<C extends string>(column: C): Query<Selected | C> {
    return new Query([...this.#parts, column]);
  }
  row(): Record<Selected, string> {
    return Object.fromEntries(this.#parts.map((p) => [p, `<${p}>`])) as Record<Selected, string>;
  }
}
const row = new Query().select("name").select("price").row();
//    ^? { name: string; price: string; }
row.name;
row.phone;
```

```text [tsc]
main.ts(16,5): error TS2339: Property 'phone' does not exist on type 'Record<"name" | "price", string>'.
```

প্রতিটি `.select()` type-এ একটি নাম যোগ করে। যা চাননি, তা পড়তেও পারবেন না। Drizzle, Kysely, Zod: সবার ভেতরে এই ছাঁদ।

### ৪. "হয় এটি, নয় ওটি, দুটি নয়"

```ts
type Contact =
  | { email: string; phone?: never }
  | { phone: string; email?: never };

const a: Contact = { email: "r@example.com" };
const b: Contact = { phone: "017" };
const c: Contact = { email: "r@example.com", phone: "017" };
```

```text [tsc]
main.ts(7,7): error TS2322: Type '{ email: string; phone: string; }' is not assignable to type 'Contact'.
  Types of property 'phone' are incompatible.
    Type 'string' is not assignable to type 'undefined'.
```

সাধারণ union-এ দুটি একসাথে দিলেও চলত। `?: never` বলে "এই ঘর থাকতেই পারবে না"।

### ৫. কখন থামবেন

Type নিজেও কোড: পড়তে হয়, ভাঙে, শেখাতে হয়। একটি প্রশ্ন করুন: **"এই type কি এমন ভুল ধরে যা সত্যিই ঘটে?"** না হলে সহজটি রাখুন।

## বলুন তো, সংখ্যা যোগ করলে brand থাকে?

```ts
declare const brand: unique symbol;
type Taka = number & { readonly [brand]: "Taka" };
const a = 15 as Taka;
const sum = a + a;
console.log(sum);
```

::: details উত্তর দেখুন
```text [আউটপুট]
30
```

যোগ চলে, কিন্তু `sum`-এর type সাধারণ `number`, জলছাপ ধুয়ে গেছে। তাই টাকার জন্য `addTaka(a, b): Taka` জাতীয় ছোট function লাগে।
:::

## সাধারণ ভুল

**১. প্রতিটি string-এ brand।** শুধু যেগুলো গুলিয়ে যায় বা যাচাই লাগে (id, email, টাকা)।

**২. Emitter-এর ফেরত দেওয়া "থামাও" function ভুলে যাওয়া।** Page বদলালেও handler জমতে থাকে।

**৩. তিন লাইনের কাজে builder।** একটি options object যথেষ্ট।

## পাঁচ লাইনে সারাংশ

1. Brand: একই মান, আলাদা পরিচয়।
2. Type হোক যাচাইয়ের প্রমাণ।
3. Event-এর নাম ঠিক করে ডেটা।
4. Builder প্রতি ধাপে মনে রাখে।
5. `?: never` মানে থাকতে মানা।

## নিজেকে যাচাই করুন

**১. Zod-এ brand আছে?**

::: details উত্তর
আছে: `z.email().brand<"Email">()`, যাচাই আর জলছাপ একসাথে।
:::

**২. চলার সময় brand কি জায়গা নেয়?**

::: details উত্তর
না, কিছুই নেই, সবটা type।
:::

**৩. তৈরি emitter?**

::: details উত্তর
Node-এর `EventEmitter`-ও type নেয়: `new EventEmitter<{ paid: [amount: number] }>()`।
:::

## হাতে-কলমে

`Celsius` আর `Fahrenheit` brand বানান, `toF(c: Celsius): Fahrenheit` লিখুন। `toF(toF(x))` যেন লেখা না যায়।

::: details সমাধান
```ts
declare const brand: unique symbol;
type Celsius = number & { readonly [brand]: "C" };
type Fahrenheit = number & { readonly [brand]: "F" };

const celsius = (n: number) => n as Celsius;
const toF = (c: Celsius) => ((c * 9) / 5 + 32) as Fahrenheit;

toF(celsius(100));
toF(toF(celsius(100)));
```

```text [tsc]
main.ts(9,5): error TS2345: Argument of type 'Fahrenheit' is not assignable to parameter of type 'Celsius'.
  Type 'Fahrenheit' is not assignable to type '{ readonly [brand]: "C"; }'.
    Types of property '[brand]' are incompatible.
      Type '"F"' is not assignable to type '"C"'.
```
:::

## রিভিশন

- Brand কোন ভুল অসম্ভব করে?
- Builder-এর type প্রতি ধাপে কী বদলায়?
- Type বেশি চালাক হয়ে গেলে কী প্রশ্ন করবেন?
