# 🛠 Part 7: Project ও Revision

Test, type আর গঠন: code শুধু আজ চলবে না, আগামী বছরও বদলানো যাবে।

## Project: কুপন, TypeScript আর test-সহ

`coupons/` module লিখুন:

- `apply(code, taka, now)`: ঠিক হলে নতুন দাম, নইলে কারণ
- নিয়ম: মেয়াদ, ন্যূনতম কেনা, শতাংশ বা নির্দিষ্ট টাকা; দাম শূন্যের নিচে নয়
- Type এমন, যাতে ভুল সাজের কুপন লেখাই না যায়
- নিয়মের test আগে, HTTP পরে

::: details একটি সমাধান
```bash
npm install -D typescript @types/node
```

```json [tsconfig.json]
{
  "compilerOptions": {
    "target": "esnext",
    "module": "nodenext",
    "types": ["node"],
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true
  }
}
```

```ts [coupons.ts]
type Off = { kind: "percent"; percent: number } | { kind: "taka"; taka: number };
export type Coupon = { code: string; off: Off; minimum: number; lastDay: Date };
export type Answer = { ok: true; taka: number } | { ok: false; why: "unknown" | "expired" | "too small" };

export const makeCoupons = (find: (code: string) => Coupon | undefined) => ({
  apply(code: string, taka: number, now = new Date()): Answer {
    const coupon = find(code.trim().toUpperCase());
    if (!coupon) return { ok: false, why: "unknown" };
    if (now > coupon.lastDay) return { ok: false, why: "expired" };
    if (taka < coupon.minimum) return { ok: false, why: "too small" };
    const off = coupon.off.kind === "percent" ? (taka * coupon.off.percent) / 100 : coupon.off.taka;
    return { ok: true, taka: Math.max(0, Math.round(taka - off)) };
  },
});
```

```ts [coupons.test.ts]
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Answer, type Coupon, makeCoupons } from "./coupons.ts";

const lastDay = new Date("2026-12-31T23:59:59+06:00");
const all: Coupon[] = [
  { code: "TEA10", off: { kind: "percent", percent: 10 }, minimum: 100, lastDay },
  { code: "GIFT50", off: { kind: "taka", taka: 50 }, minimum: 0, lastDay },
];
const { apply } = makeCoupons((code) => all.find((coupon) => coupon.code === code));

const cases: [string, number, string, Answer][] = [
  ["TEA10", 100, "2026-12-26", { ok: true, taka: 90 }],
  [" tea10 ", 105, "2026-12-26", { ok: true, taka: 95 }],
  ["TEA10", 99, "2026-12-26", { ok: false, why: "too small" }],
  ["TEA10", 100, "2027-01-01", { ok: false, why: "expired" }],
  ["GIFT50", 30, "2026-12-26", { ok: true, taka: 0 }],
  ["FREE", 100, "2026-12-26", { ok: false, why: "unknown" }],
];
for (const [code, taka, day, expected] of cases) {
  test(`${code} on ${taka} at ${day}`, () => assert.deepEqual(apply(code, taka, new Date(day)), expected));
}
```

```bash
npx tsc && node --test coupons.test.ts | grep -E '^. (pass|fail)'
```

```text [আউটপুট]
ℹ pass 6
ℹ fail 0
```

`now` parameter হয়ে আসে, তাই মেয়াদ test করতে ডিসেম্বর পর্যন্ত অপেক্ষা নেই। আর `{ kind: "percent", taka: 50 }` লিখলে `tsc`-ই আটকাবে।
:::

## মিশ্র প্রশ্ন

**১. CI সবুজ, তবু production-এ `Cannot read properties of undefined`। Type তো ছিল!**

::: details উত্তর
বাইরের ডেটায় `as` বা `any`। দরজায় Zod। ([TypeScript](./typescript))
:::

**২. Test আলাদা চালালে পাস, একসাথে ব্যর্থ।**

::: details উত্তর
ভাগাভাগি করা অবস্থা: একই database, port বা global। ([API test](./api-testing))
:::

**৩. Coverage ৯৫%, তবু bug বের হচ্ছে।**

::: details উত্তর
লাইন চলেছে, যাচাই হয়নি। সীমানা আর ব্যর্থতার test কম। ([Test](./testing-quality))
:::

**৪. একটি নিয়ম বদলাতে ছয়টি route-এ হাত দিতে হয়।**

::: details উত্তর
নিয়ম service-এ নেই। ([কাঠামো](./code-structure))
:::

**৫. `node app.ts`-এ `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`।**

::: details উত্তর
`enum`, `namespace` বা constructor-এর `private x`। `erasableSyntaxOnly` দিলে আগেই জানতেন।
:::

**৬. Email পাঠানোর function mock করতে module-এর ভেতরে হাত দিতে হচ্ছে।**

::: details উত্তর
Function-টি parameter দিয়ে আসুক। ([কাঠামো](./code-structure))
:::

## নিজেকে টিক দিন

- [ ] `makeApp` আলাদা রেখে আসল request দিয়ে test করি
- [ ] ব্যর্থতার রাস্তাও test করি
- [ ] CI-তে `tsc` আর `node --test`, দুটিই চলে
- [ ] নিয়ম service-এ, HTTP route-এ, SQL repo-তে
