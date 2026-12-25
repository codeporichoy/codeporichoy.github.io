# ২২. ভুল সামলানো: throw, না ফেরত?

> **এই অধ্যায় শেষে পারবেন:** কোন ভুলে `throw`, কোনটিতে সাধারণ উত্তর, তা ঠিক করতে, আর `catch`-এ নিরাপদে কাজ করতে।
>
> **আগে জানা দরকার:** [Tag দেওয়া union](./discriminated-unions), [Async](./async)

## গল্প দিয়ে শুরু

দোকানে গিয়ে বললেন "কেক দিন"। দুটি জিনিস হতে পারে: (১) "কেক শেষ", এ তো **রোজকার কথা**, আপনি বিস্কুট নেবেন। (২) দোকানে আগুন, এ হলো **দুর্ঘটনা**, সব ফেলে দৌড়। প্রথমটিতে fire alarm বাজালে মানুষ পাগল হবে, দ্বিতীয়টিতে "কেক নেই" বললেও।

## সহজ করে ভাবুন: কথা, না alarm?

| | উদাহরণ | কীভাবে |
| --- | --- | --- |
| জানা কথা | ভুল password, stock শেষ | **ফেরত** দিন (union) |
| দুর্ঘটনা | database নেই, code-এ bug | **throw** |

## কোডে দেখি

### ১. `catch`-এ যা আসে তা `unknown`

```ts
try {
  JSON.parse("{bad");
} catch (error) {
  console.log(error.message);
}
```

```text [tsc]
main.ts(4,15): error TS18046: 'error' is of type 'unknown'.
```

JavaScript-এ যেকোনো কিছু throw করা যায়: `throw "oops"`, `throw 5`। তাই আগে দেখুন:

```ts
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
for (const bad of [() => JSON.parse("{bad"), () => { throw "just text"; }]) {
  try {
    bad();
  } catch (error) {
    console.log(messageOf(error));
  }
}
```

```text [আউটপুট]
Expected property name or '}' in JSON at position 1 (line 1 column 2)
just text
```

### ২. জানা ভুল: ফেরত দিন

`throw` করলে function-এর type-এ তার **কোনো চিহ্ন থাকে না**, যে ডাকছে সে জানতেও পারে না। ফেরত দিলে সে বাধ্য হয় দেখতে:

```ts
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type OrderError = { code: "sold-out"; item: string } | { code: "too-many"; max: number };
const stock = new Map([["tea", 40], ["cake", 0]]);

function order(item: string, count: number): Result<number, OrderError> {
  if (count > 10) return { ok: false, error: { code: "too-many", max: 10 } };
  const left = stock.get(item) ?? 0;
  if (left < count) return { ok: false, error: { code: "sold-out", item } };
  stock.set(item, left - count);
  return { ok: true, value: left - count };
}

for (const [item, count] of [["tea", 2], ["cake", 1], ["tea", 50]] as const) {
  const r = order(item, count);
  if (r.ok) console.log(`ok, ${r.value} left`);
  else if (r.error.code === "sold-out") console.log(`no more ${r.error.item}`);
  else console.log(`at most ${r.error.max}`);
}
```

```text [আউটপুট]
ok, 38 left
no more cake
at most 10
```

না দেখে `r.value` নিতে গেলে লাল দাগ:

```ts
type Result<T> = { ok: true; value: T } | { ok: false; error: string };
declare function order(item: string): Result<number>;
order("tea").value;
```

```text [tsc]
main.ts(3,14): error TS2339: Property 'value' does not exist on type 'Result<number>'.
  Property 'value' does not exist on type '{ ok: false; error: string; }'.
```

### ৩. দুর্ঘটনা: নিজের Error class

```ts
class PaymentError extends Error {
  override name = "PaymentError";
  readonly orderId: number;
  constructor(orderId: number, options?: ErrorOptions) {
    super(`payment failed for order ${orderId}`, options);
    this.orderId = orderId;
  }
}
function charge(orderId: number) {
  try {
    throw new Error("bank is offline");
  } catch (cause) {
    throw new PaymentError(orderId, { cause });
  }
}
try {
  charge(18);
} catch (error) {
  if (!(error instanceof PaymentError)) throw error;
  console.log(error.message, "| because:", (error.cause as Error).message);
}
```

```text [আউটপুট]
payment failed for order 18 | because: bank is offline
```

তিনটি অভ্যাস: `cause` দিয়ে আসল কারণ জুড়ে দিন, `instanceof` দিয়ে শুধু নিজেরটি ধরুন, **বাকিগুলো আবার ছুড়ে দিন**।

### ৪. কোথায় ধরব?

যেখানে সত্যিই কিছু **করার আছে**, শুধু সেখানে। সাধারণত একদম কিনারায়: HTTP-র দরজা (৫০০ পাঠাও), UI-এর সীমানা (বার্তা দেখাও), queue-র কাজ (আবার চেষ্টা)। মাঝে ধরে `console.log` করে এগোলে ভুলটি গুম হয়।

### ৫. যা-ই হোক, গোছানো: `finally` ও `using`

```ts
class Lock {
  readonly #name: string;
  constructor(name: string) {
    this.#name = name;
    console.log("lock", name);
  }
  [Symbol.dispose]() {
    console.log("unlock", this.#name);
  }
}
function work() {
  using lock = new Lock("drawer");
  console.log("working");
  throw new Error("oops");
}
try {
  work();
} catch (error) {
  console.log(String(error));
}
```

```text [আউটপুট]
lock drawer
working
unlock drawer
Error: oops
```

`using` মানে "এই অংশ ছাড়লেই গুছিয়ে দাও", error হলেও। `finally` লিখতে ভোলার ভয় নেই। (Node 24 থেকে চলে।)

## বলুন তো, আউটপুট কী?

```ts
function read(): string {
  try {
    return "from try";
  } finally {
    console.log("cleaning");
  }
}
console.log(read());
```

::: details উত্তর দেখুন
```text [আউটপুট]
cleaning
from try
```

`return`-এর পরেও `finally` আগে চলে, তারপর মান ফেরে। তাই গোছানোর কাজ সেখানে। তবে `finally`-তে নিজে `return` লিখবেন না, সেটি আসল ফল বা error গিলে ফেলে।
:::

## সাধারণ ভুল

**১. `catch {}` (খালি)।** ভুল গুম। অন্তত log, নয়তো ধরবেনই না।

**২. `throw "message"`।** কোথায় ঘটল তার চিহ্ন (stack) থাকে না। সবসময় `new Error(...)`।

**৩. সবকিছুতে `Result`।** ছোট script-এ বাড়তি বোঝা। যে ভুল **ব্যবহারকারীর কাছে আলাদা আলাদা দেখাবে**, সেখানে।

## পাঁচ লাইনে সারাংশ

1. জানা কথা ফেরত, দুর্ঘটনা throw।
2. `catch`-এ `unknown`, আগে দেখুন।
3. `Result` দেখতে বাধ্য করে।
4. `cause` দিয়ে আসল কারণ জুড়ুন।
5. ধরুন যেখানে কিছু করার আছে।

## নিজেকে যাচাই করুন

**১. Function-এর type-এ "এটি throw করে" লেখা যায়?**

::: details উত্তর
না, TypeScript-এ নেই। তাই জানা ভুল ফেরত দেওয়া এত কাজের। Comment-এ `@throws` লিখতে পারেন।
:::

**২. `Result`-এর জন্য library?**

::: details উত্তর
`neverthrow`, `effect` আছে। শুরুতে উপরের এক লাইনের type-ই যথেষ্ট।
:::

**৩. `error instanceof Error` কখনো মিথ্যা হতে পারে?**

::: details উত্তর
বিরল: আলাদা iframe বা vm থেকে এলে। তখন `Error.isError(x)`, নতুন JavaScript-এ আছে।
:::

## হাতে-কলমে

`safely(fn)` লিখুন: function চালিয়ে `Result` ফেরত দেয়, throw হলে ধরে। `JSON.parse`-এ লাগিয়ে দেখুন।

::: details সমাধান
```ts
type Result<T> = { ok: true; value: T } | { ok: false; error: Error };

function safely<T>(fn: () => T): Result<T> {
  try {
    return { ok: true, value: fn() };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error : new Error(String(error)) };
  }
}
const parse = (text: string) => safely((): unknown => JSON.parse(text));
const good = parse('{"a":1}');
const bad = parse("{oops");
console.log(good);
console.log(bad.ok ? "" : bad.error.name);
```

```text [আউটপুট]
{ ok: true, value: { a: 1 } }
SyntaxError
```
:::

## রিভিশন

- কোন ভুল ফেরত, কোনটি throw?
- `cause` কেন দেবেন?
- `using` কী নিশ্চিত করে?
