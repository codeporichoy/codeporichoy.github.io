# ৪০. Test লেখা: node:test দিয়ে

> **এই অধ্যায় শেষে পারবেন:** কোনো package ছাড়াই test লিখতে, সময় ও বাইরের জিনিস নকল করতে, আর কী test করবেন তা ঠিক করতে।
>
> **আগে জানা দরকার:** [ES6+](./es6-advanced), [Error handling](./error-handling)

## গল্প দিয়ে শুরু

রিনার রান্নাঘরে নতুন চা বানালে আগে **এক চামচ চেখে** দেখা হয়। পুরো হাঁড়ি পরিবেশনের পরে জানা গেল লবণ পড়েছে, তা চলে না! আর রেসিপি একটু বদলালেই আবার চাখা, কারণ চিনি কমাতে গিয়ে আদা বাদ পড়তে পারে। Test হলো সেই চামচ, শুধু সে ক্লান্ত হয় না, আর এক সেকেন্ডে পাঁচশো হাঁড়ি চাখে।

## সহজ করে ভাবুন: পিরামিড

| স্তর | কী চাখে | কত | গতি |
| --- | --- | --- | --- |
| Unit | একটি function | অনেক | মিলিসেকেন্ড |
| Integration | API + database একসাথে | বেশ কিছু | কয়েক দশ ms |
| End-to-end | Browser থেকে পুরো পথ | হাতে গোনা, সবচেয়ে দামি রাস্তাগুলো | সেকেন্ড |

Backend-এ সবচেয়ে লাভ মাঝের স্তরে ([পরের অধ্যায়](./api-testing))।

## কোডে দেখি

### ১. প্রথম test

```js [price.js]
export function total(lines, { discount = 0 } = {}) {
  if (lines.length === 0) throw new RangeError("empty order");
  const sum = lines.reduce((all, line) => all + line.taka * line.count, 0);
  return Math.round(sum * (1 - discount));
}
```

```js [price.test.js]
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { total } from "./price.js";

describe("total", () => {
  const lines = [{ taka: 15, count: 2 }, { taka: 40, count: 1 }];

  it("adds every line", () => {
    assert.equal(total(lines), 70);
  });

  it("rounds after the discount", () => {
    assert.equal(total([{ taka: 15, count: 1 }], { discount: 0.1 }), 14);
  });

  it("refuses an empty order", () => {
    assert.throws(() => total([]), { name: "RangeError", message: "empty order" });
  });
});
```

```bash
node --test price.test.js
```

```text [আউটপুট]
▶ total
  ✔ adds every line (0.645767ms)
  ✔ rounds after the discount (0.115329ms)
  ✔ refuses an empty order (0.425268ms)
✔ total (2.237751ms)
ℹ tests 3
ℹ suites 1
ℹ pass 3
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 60.276451
```

`node --test` একা লিখলে `*.test.js` আর `test/` folder নিজেই খোঁজে। `--watch` দিলে save-এ আবার চলে।

- `assert.equal`: সরল মান; `assert.deepEqual`: object ও array
- সবসময় `node:assert/strict`, নইলে `1 == "1"` পাস করে
- Test-এর নাম পড়ে যেন নিয়মটি জানা যায়

### ২. ব্যর্থ হলে

```js [broken.test.js]
import assert from "node:assert/strict";
import { it } from "node:test";

it("keeps the order of the menu", () => {
  assert.deepEqual(["tea", "cake"].toSorted(), ["tea", "cake"]);
});
```

```bash
node --test broken.test.js 2>&1 | grep -A9 'strictly deep-equal' | head -10
```

```text [আউটপুট]
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  + actual - expected

    [
  +   'cake',
      'tea',
  -   'cake'
    ]

      at TestContext.<anonymous> (file:///home/rina/app/broken.test.js:5:10)
```

`+` হলো যা পেলাম, `-` যা চেয়েছিলাম।

### ৩. সময় ও বাইরের জগৎ নকল

```js [reminder.js]
export function makeReminder({ send, wait = 60_000 }) {
  const timers = new Map();
  return {
    ordered(phone) {
      timers.set(phone, setTimeout(() => send(phone, "Your tea is getting cold"), wait));
    },
    pickedUp(phone) {
      clearTimeout(timers.get(phone));
      timers.delete(phone);
    },
  };
}
```

```js [reminder.test.js]
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { makeReminder } from "./reminder.js";

describe("reminder", () => {
  let send, reminder;
  beforeEach((t) => {
    send = t.mock.fn();
    t.mock.timers.enable({ apis: ["setTimeout"] });
    reminder = makeReminder({ send });
  });

  it("sends one message after a minute", (t) => {
    reminder.ordered("01711");
    t.mock.timers.tick(59_999);
    assert.equal(send.mock.callCount(), 0);
    t.mock.timers.tick(1);
    assert.deepEqual(send.mock.calls[0].arguments, ["01711", "Your tea is getting cold"]);
  });

  it("stays quiet when the tea was picked up", (t) => {
    reminder.ordered("01711");
    reminder.pickedUp("01711");
    t.mock.timers.tick(60_000);
    assert.equal(send.mock.callCount(), 0);
  });
});
```

```bash
node --test reminder.test.js | grep '✔'
```

```text [আউটপুট]
  ✔ sends one message after a minute (2.025618ms)
  ✔ stays quiet when the tea was picked up (0.319487ms)
✔ reminder (3.679379ms)
```

এক মিনিট অপেক্ষা হলো এক মিলিসেকেন্ডে। `send` বাইরে থেকে এসেছে বলেই নকল দেওয়া গেল। **যা নকল করা কঠিন, তার গঠনেই সমস্যা** ([কাঠামো](./code-structure))।

## কতটা ঢাকা পড়ল

```bash
node --test --experimental-test-coverage price.test.js reminder.test.js | grep -E 'file  |price.js|reminder.js'
```

```text [আউটপুট]
ℹ file        | line % | branch % | funcs % | uncovered lines
ℹ price.js    | 100.00 |   100.00 |  100.00 |
ℹ reminder.js | 100.00 |   100.00 |  100.00 |
```

Coverage বলে কোন লাইন **একবারও চলেনি**। ১০০% মানে bug নেই, তা নয়: assert ছাড়া test-ও লাইন চালায়। ফাঁকা জায়গা খুঁজতে ব্যবহার করুন, লক্ষ্য হিসেবে নয়।

| চাই | হাতিয়ার |
| --- | --- |
| বাড়তি কিছু ছাড়া | `node:test` |
| Vite project, browser component, সুন্দর UI | Vitest (`expect(...)`) |
| Browser দিয়ে পুরো পথ | Playwright |
| ভুল ধরা (না-ব্যবহৃত variable, ভোলা `await`) | ESLint বা oxlint |
| সাজানো | Prettier বা oxfmt, তর্ক শেষ |

## বলুন তো, পাস করবে?

```js [quiz.test.js]
import assert from "node:assert/strict";
import { it } from "node:test";
const save = async () => { throw new Error("disk full"); };

it("rejects", () => {
  assert.rejects(save(), /no such error/);
});
```
```bash
node --test quiz.test.js | grep -E '^. (pass|fail) '
```

::: details উত্তর দেখুন
```text [আউটপুট]
ℹ pass 1
ℹ fail 1
```

`await` নেই। Test শেষ হয়ে গেল, পরে promise ব্যর্থ হলো। Node ভাগ্যিস ধরেছে, অনেক হাতিয়ার চুপচাপ পাস দেখায়। সবসময় `async () => { await assert.rejects(...) }`।
:::

## সাধারণ ভুল

**১. Test একে অন্যের ওপর নির্ভর করে।** একটি বাদ দিলে সব ভাঙে। প্রতিটি নিজে শুরু করুক, `beforeEach`।

**২. সব mock।** তখন আপনার mock-এর test হয়, code-এর নয়। শুধু যা বাইরের: সময়, email, payment।

**৩. ভেতরের কাজের ধরন test করা।** "কী দিল" দেখুন, "কীভাবে করল" নয়; নইলে প্রতি refactor-এ test ভাঙে।

**৪. মাঝেমধ্যে ভাঙে (flaky) এমন test রেখে দেওয়া।** সবাই লাল দেখা উপেক্ষা করতে শেখে। আজই সারান বা মুছুন।

## পাঁচ লাইনে সারাংশ

1. `node --test`, কোনো package নয়।
2. নাম পড়ে যেন নিয়ম বোঝা যায়।
3. সময় ও বাইরের কাজ নকল, বাকিটা আসল।
4. Async-এ await ভুলবেন না।
5. Bug পেলে আগে test, পরে সারাই।

## নিজেকে যাচাই করুন

**১. আগে test না আগে code (TDD)?**

::: details উত্তর
Bug সারাতে আর হিসাবের নিয়মে আগে test দারুণ। বাকিতে যা সুবিধা, কিন্তু একই commit-এ।
:::

**২. কী test করব না?**

::: details উত্তর
Library-র নিজের কাজ, আর একদম সরল getter।
:::

**৩. `it` আর `test`?**

::: details উত্তর
একই জিনিস।
:::

## হাতে-কলমে

`isOpen(date)`: দোকান সকাল ৮টা থেকে রাত ৯টা (৮ ঢোকে, ২১ ঢোকে না), শুক্রবার বন্ধ। সীমানাগুলো ধরে test লিখুন।

::: details সমাধান
```js [open.test.js]
import assert from "node:assert/strict";
import { test } from "node:test";

const isOpen = (date) => date.getDay() !== 5 && date.getHours() >= 8 && date.getHours() < 21;

for (const [when, expected] of [
  ["2026-12-26T07:59", false],
  ["2026-12-26T08:00", true],
  ["2026-12-26T20:59", true],
  ["2026-12-26T21:00", false],
  ["2026-12-25T12:00", false],
]) {
  test(`${when} -> ${expected}`, () => assert.equal(isOpen(new Date(when)), expected));
}
```

```bash
node --test open.test.js | grep -E '^. (pass|fail)'
```

```text [আউটপুট]
ℹ pass 5
ℹ fail 0
```

Bug থাকে **সীমানায়**: ঠিক ৮টা, ঠিক ৯টা, খালি তালিকা, শূন্য।
:::

## রিভিশন

- পিরামিডের তিন স্তর, backend-এ কোনটিতে জোর?
- `mock.timers` কী বাঁচায়?
- ভোলা `await`-এ কী হয়?
