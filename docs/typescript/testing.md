# ৩৬. Test: কোড আর Type দুটিরই

> **এই অধ্যায় শেষে পারবেন:** TypeScript কোডের test লিখতে, নকল জিনিস (fake) বসাতে, আর type নিজেও ঠিক আছে কি না পরীক্ষা করতে।
>
> **আগে জানা দরকার:** [Function](./functions), [Error Handling](./error-handling)

## গল্প দিয়ে শুরু

নতুন দর্জি জামার মাপ লিখল: বুক ৪০, হাতা ২৪। সব ঘরে সংখ্যা আছে, ফরম "ঠিক"। কিন্তু জামা পরে দেখা গেল হাতা পায়ে লাগবে! TypeScript দেখে ঘরে **সংখ্যা আছে কি না**। সংখ্যাটি **ঠিক কি না**, তা পরে না দেখে জানা যায় না।

## সহজ করে ভাবুন: কে কী ধরে

| ভুল | TypeScript | Test |
| --- | --- | --- |
| `bill("3")` | ✓ | |
| `bill(3)`-এ যোগের বদলে গুণ | | ✓ |
| `undefined` হতে পারে | ✓ | |
| ১০০ টাকার সীমায় ছাড় হয় কি না | | ✓ |

Type যা ধরে, তার test লিখবেন না।

## কোডে দেখি

### ১. Node-এর নিজের test, কিছু install ছাড়া

`price.ts`:

```ts [price.ts]
export function bill(cups: number, price: number): number {
  if (cups < 0) throw new RangeError("cups must be 0 or more");
  return cups * price;
}
```

`price.test.ts`:

```ts [price.test.ts]
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bill } from "./price.ts";

describe("bill", () => {
  it("multiplies cups by price", () => {
    assert.equal(bill(3, 15), 45);
  });

  it("refuses negative cups", () => {
    assert.throws(() => bill(-1, 15), RangeError);
  });
});
```

```bash [চালাবেন না]
node --test            # সব *.test.ts খুঁজে চালায়
node --test --watch    # বদলালেই আবার
```

```text
▶ bill
  ✔ multiplies cups by price (1.1684ms)
  ✔ refuses negative cups (0.676124ms)
✔ bill (3.756496ms)
ℹ tests 2
ℹ pass 2
ℹ fail 0
```

ভুল হলে (`45`-এর জায়গায় `40` লিখলে):

```text
✖ multiplies cups by price (2.623333ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:

  45 !== 40
```

**মনে রাখুন:** `node --test` type দেখে না, `.ts` থেকে type ছেঁটে চালায়। CI-তে দুটিই চাই: `tsc && node --test`।

### ২. একই test, অনেক মান

```ts [discount.ts]
export const discount = (total: number): number => (total >= 100 ? 10 : 0);
```

```ts
import assert from "node:assert/strict";
import { discount } from "./discount.ts";

const cases = [
  { total: 0, want: 0 },
  { total: 99, want: 0 },
  { total: 100, want: 10 },
] satisfies { total: number; want: number }[];

for (const { total, want } of cases) {
  assert.equal(discount(total), want, `total ${total}`);
}
console.log(`${cases.length} cases ok`);
```

```text [আউটপুট]
3 cases ok
```

`node:test`-এর ভেতরে loop-টি `it(...)`-কে ঘিরে দিন। সীমার ঠিক আগে, সীমায়, আর শূন্য: এই তিনটি প্রায় সব ভুল ধরে।

### ৩. নকল জিনিস (fake)

Test-এ আসল SMS পাঠাবেন না। **ছোট interface** চান, আসলটি নয়:

```ts
import assert from "node:assert/strict";

interface Sms {
  send(to: string, text: string): Promise<void>;
}
async function notifyPaid(sms: Sms, phone: string, amount: number) {
  if (amount <= 0) return;
  await sms.send(phone, `got ${amount} taka`);
}

const sent: string[] = [];
const fake: Sms = {
  async send(to, text) {
    sent.push(`${to}: ${text}`);
  },
};
await notifyPaid(fake, "017", 50);
await notifyPaid(fake, "018", 0);
assert.deepEqual(sent, ["017: got 50 taka"]);
console.log(sent);
```

```text [আউটপুট]
[ '017: got 50 taka' ]
```

কোনো library লাগল না, আর `Sms` বদলালে নকলটিও লাল হবে। `as any` দিয়ে নকল বানালে এই পাহারা হারায়।

ডাকার হিসাব লাগলে `mock.fn`:

```ts
import { mock } from "node:test";

const send = mock.fn((to: string) => `sent to ${to}`);
send("017");
send("018");
console.log(send.mock.callCount(), send.mock.calls.map((c) => c.arguments[0]));
```

```text [আউটপুট]
2 [ '017', '018' ]
```

### ৪. Type-এর test

Generic type লিখলে সেটিও ভাঙতে পারে। দুটি কৌশল:

```ts
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;

function first<T>(list: readonly T[]): T | undefined {
  return list[0];
}

type _1 = Expect<Equal<ReturnType<typeof first<string>>, string | undefined>>;

// @ts-expect-error a number is not a list
first(5);

console.log("types ok");
```

```text [আউটপুট]
types ok
```

- `Expect<Equal<...>>`: type দুটি এক না হলে `tsc` লাল
- `@ts-expect-error`: ভুল ব্যবহার যদি একদিন **চলে যায়**, তবেই লাল

চালাতে আলাদা কিছু লাগে না, `npx tsc`-ই test।

### ৫. Vitest: Vite project হলে

```ts [চালাবেন না]
import { expect, expectTypeOf, it, vi } from "vitest";
import { bill } from "./price.ts";

it("multiplies", () => {
  expect(bill(3, 15)).toBe(45);
  expectTypeOf(bill).returns.toBeNumber();
});
```

`describe`, `it` একই, `assert`-এর বদলে `expect`। React component test, browser-এর নকল, snapshot লাগলে এটি নিন। Node API বা ছোট library-তে `node:test` যথেষ্ট।

## বলুন তো, Test পাশ করবে?

```ts
import assert from "node:assert/strict";
const save = async (name: string) => {
  if (!name) throw new Error("no name");
};
assert.throws(() => { throw new Error("no name"); });
await assert.rejects(save(""), /no name/);
console.log("done");
```

::: details উত্তর দেখুন
```text [আউটপুট]
done
```

পাশ। লক্ষ্য করুন `async`-এর জন্য `throws` নয়, **`rejects`**, আর সামনে `await`। `await` ভুললে test আগেই "পাশ" হয়ে যায়!
:::

## সাধারণ ভুল

**১. `tsc` ছাড়া শুধু test।** `node --test` আর Vitest দুটিই type দেখে না।

**২. `{} as User` দিয়ে test-এর ডেটা।** ঘর যোগ হলে test টের পায় না। `makeUser({ name: "Mitu" })` জাতীয় ছোট function রাখুন।

**৩. ভেতরের প্রতিটি function-এর test।** বাইরের আচরণ দেখুন, নইলে ভেতর সাজালেই ৪০টি test ভাঙবে।

## পাঁচ লাইনে সারাংশ

1. Type গঠন দেখে, test মান দেখে।
2. `node --test`, install ছাড়াই।
3. CI-তে `tsc`-ও, test-ও।
4. ছোট interface চাইলে নকল সহজ।
5. Type-এরও test হয়।

## নিজেকে যাচাই করুন

**১. কত শতাংশ coverage?**

::: details উত্তর
সংখ্যার পেছনে নয়। টাকা, সীমা, ভুলের পথ: এগুলো আগে। দেখতে `node --test --experimental-test-coverage`।
:::

**২. সময় (`Date`) নিয়ে test?**

::: details উত্তর
`mock.timers`, বা function-এ `now: Date` parameter নিন। দ্বিতীয়টি সহজ।
:::

**৩. API test?**

::: details উত্তর
Server চালু করে `fetch` দিন, [Project: API](./project-api)-তে করব।
:::

## হাতে-কলমে

`makeUser` লিখুন যা একটি পূর্ণ `User` দেয়, আর যেকোনো ঘর বদলানো যায়।

::: details সমাধান
```ts
type User = { id: number; name: string; role: "admin" | "viewer" };

const makeUser = (changes: Partial<User> = {}): User => ({
  id: 1,
  name: "Test User",
  role: "viewer",
  ...changes,
});
console.log(makeUser({ role: "admin" }));
```

```text [আউটপুট]
{ id: 1, name: 'Test User', role: 'admin' }
```
:::

## রিভিশন

- TypeScript আর test, কে কী ধরে?
- `{} as User` কেন খারাপ?
- Type-এর test-এর দুটি কৌশল কী?
