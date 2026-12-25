# ৪৮. Interview: যা সত্যিই জিজ্ঞেস করে

> **এই অধ্যায় শেষে পারবেন:** TypeScript-এর ৩০টি সাধারণ প্রশ্নের উত্তর নিজের ভাষায়, উদাহরণসহ দিতে।
>
> **আগে জানা দরকার:** পুরো বই। যেখানে আটকাবেন, সেই অধ্যায়ে ফিরে যান।

## গল্প দিয়ে শুরু

Interviewer জিজ্ঞেস করলেন, "`unknown` কী?" একজন মুখস্থ সংজ্ঞা বলল। আরেকজন বলল, "বন্ধ parcel। না খুলে ব্যবহার করা যায় না।" তারপর দুই লাইন কোড লিখল। চাকরি কে পেল?

## সহজ করে ভাবুন: উত্তরের ছাঁচ

১. এক বাক্যে কী ২. ছোট উদাহরণ ৩. **কখন নেবেন, কখন নেবেন না**। তৃতীয়টিই আপনাকে আলাদা করে।

আগে নিজে মুখে বলুন, তারপর উত্তর খুলুন।

## ভিত্তি

**১. TypeScript কী, আর কেন?**

::: details উত্তর
JavaScript, সাথে type। চালানোর **আগে** ভুল ধরে, editor-এ সাহায্য দেয়, বড় কোড বদলানো নিরাপদ করে। চলার সময় type থাকে না, তাই বাইরের ডেটা যাচাই করে না। ([শুরু](./getting-started))
:::

**২. Type কি app-কে ধীর বা দ্রুত করে?**

::: details উত্তর
কোনোটিই না, সব মুছে যায়। ব্যতিক্রম `enum`, parameter property, decorator: এগুলো কোড তৈরি করে।
:::

**৩. `any` ও `unknown`-এর পার্থক্য?**

::: details উত্তর
`any` পাহারা বন্ধ করে, আর ছড়ায়। `unknown` বলে "জানি না, আগে যাচাই করো"। বাইরের ডেটায় `unknown`। ([অধ্যায়](./any-unknown-never))
:::

**৪. `never` কোথায় লাগে?**

::: details উত্তর
যা কখনো হয় না: সবসময় ছুড়ে মারা function-এর ফেরত, আর `switch`-এ সব ধরন সামলানো হলো কি না দেখতে (`x satisfies never`)।
:::

**৫. `interface` না `type`?**

::: details উত্তর
Object-এ দুটিই। `interface` জোড়া লাগে (augmentation) আর `extends`-এ দ্রুত; union, tuple, mapped type-এ `type` লাগবেই। দলে একটি নিয়ম থাকাই আসল। ([অধ্যায়](./type-vs-interface))
:::

**৬. `null`, `undefined` আর `?`: সম্পর্ক কী?**

::: details উত্তর
`strictNullChecks`-এ দুটি আলাদা type, না লিখলে কোথাও ঢুকতে পারে না। `x?: T` মানে ঘরটি না-ও থাকতে পারে; `x: T | undefined` মানে ঘর আছে, মান না-ও থাকতে পারে। `exactOptionalPropertyTypes` এই পার্থক্য কড়া করে।
:::

**৭. `const x = "a"` আর `let x = "a"`: type কী কী?**

::: details উত্তর
`"a"` আর `string`। `let` বদলাতে পারে, তাই চওড়া হয় (widening)। Object-এর ভেতরে `const`-ও চওড়া, আটকাতে `as const`।
:::

**৮. Structural typing কী?**

::: details উত্তর
নাম নয়, আকৃতি মিললেই চলে। Java-তে নাম লাগে। ফল: ভুল করে মিলে যাওয়াও সম্ভব, সেখানে brand। ([অধ্যায়](./compatibility))
:::

## মাঝারি

**৯. Narrowing কী কী উপায়ে হয়?**

::: details উত্তর
`typeof`, `instanceof`, `in`, `===`, truthiness, tag, আর নিজের `x is T` function। ([অধ্যায়](./narrowing))
:::

**১০. Discriminated union উদাহরণ দিন।**

::: details উত্তর
`{ status: "loading" } | { status: "ready"; items: Item[] }`। অসম্ভব অবস্থা (loading, আবার items-ও) লেখাই যায় না।
:::

**১১. `as`, `!`, `satisfies`: পার্থক্য?**

::: details উত্তর
`as` ও `!` TypeScript-কে চুপ করায়, কিছু যাচাই করে না। `satisfies` যাচাই করে, কিন্তু নিজের নিখুঁত type রেখে দেয়। ([অধ্যায়](./assertions))
:::

**১২. `enum` নেবেন?**

::: details উত্তর
সাধারণত না: কোড তৈরি করে, Node সরাসরি চালায় না। `as const` object + `keyof typeof`। পুরোনো codebase-এ থাকলে মানিয়ে নেব। ([অধ্যায়](./enums))
:::

**১৩. Generic কখন লাগে?**

::: details উত্তর
যখন ঢোকা আর বেরোনোর মধ্যে **সম্পর্ক** রাখতে হয়। `T` এক জায়গায়ই থাকলে লাগে না। ([অধ্যায়](./generics))
:::

**১৪. `Partial`, `Pick`, `Omit`, `Record` কী করে?**

::: details উত্তর
সব ঘর ঐচ্ছিক; কিছু ঘর নেওয়া; কিছু বাদ; চাবি থেকে মান। Union-এ `Omit` সাবধানে, চেপে ফেলে। ([অধ্যায়](./utility-types))
:::

**১৫. Overload না union?**

::: details উত্তর
Union দিয়ে হলে union। কী ঢুকলে কী বেরোবে তা আলাদা হলে overload বা generic। ([অধ্যায়](./functions-advanced))
:::

**১৬. `private` আর `#`?**

::: details উত্তর
`private` শুধু লেখার সময়, চলার সময় খোলা। `#` JavaScript-এর নিজের, সত্যিই বন্ধ। ([অধ্যায়](./classes))
:::

**১৭. `catch (e)`-তে `e`-র type?**

::: details উত্তর
`unknown` (strict-এ), কারণ যেকোনো কিছু ছোড়া যায়। `instanceof Error` দেখে তবেই `message`। ([অধ্যায়](./error-handling))
:::

**১৮. `import type` কেন?**

::: details উত্তর
চলার সময় কিছু import হয় না, ঘুরপাক (circular) আর অকারণ bundle কমে। `verbatimModuleSyntax` থাকলে লিখতেই হয়।
:::

**১৯. `Object.keys(user)` কেন `string[]`?**

::: details উত্তর
আকৃতি মিললে বাড়তি ঘরও থাকতে পারে, তাই `keyof User` বললে মিথ্যা হতো।
:::

**২০. `readonly` কি সত্যিই আটকায়?**

::: details উত্তর
শুধু লেখার সময়, শুধু এক স্তর। চলার সময় `Object.freeze`, গভীরে নিজের `DeepReadonly`।
:::

## গভীর

**২১. `infer` দিয়ে `ReturnType` লিখুন।**

::: details উত্তর
```ts
type MyReturn<F> = F extends (...args: never[]) => infer R ? R : never;
type A = MyReturn<(n: number) => string>;
//   ^? string
```
:::

**২২. Distributive conditional type কী?**

::: details উত্তর
Union দিলে প্রতিটি সদস্যে আলাদা চলে। থামাতে `[T] extends [U]`। ([অধ্যায়](./conditional-types))
:::

**২৩. Covariance ও contravariance, এক মিনিটে?**

::: details উত্তর
ফেরতে নির্দিষ্টটি চলে (আম দিলে ফল পাওয়া হলো), parameter-এ উল্টো (সব ফল কাটতে পারে এমন কাউকে চাই)। ([অধ্যায়](./compatibility))
:::

**২৪. `DeepPartial` লিখুন।**

::: details উত্তর
```ts
type DeepPartial<T> = T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;
const change: DeepPartial<{ shop: { name: string; open: boolean } }> = { shop: { open: false } };
console.log(change);
```

```text [আউটপুট]
{ shop: { open: false } }
```
পরের প্রশ্ন হবে: "Date বা function এলে?" উত্তর: আগে সেগুলো আলাদা ধরে যেমন আছে তেমন ফেরত দিতে হবে।
:::

**২৫. দুটি id গুলিয়ে যাওয়া ঠেকাবেন কীভাবে?**

::: details উত্তর
Branded type, আর বানানোর একটিই function। ([অধ্যায়](./advanced-patterns))
:::

**২৬. TypeScript 7-এ কী বদলেছে?**

::: details উত্তর
Compiler এখন Go-তে লেখা native program, প্রায় ৮ থেকে ১২ গুণ দ্রুত, একাধিক thread-এ। ভাষা একই। `strict` default, `es5`, `baseUrl`, পুরোনো `moduleResolution` বাদ। পুরোনো compiler API নেই, তাই কিছু যন্ত্র (typescript-eslint) পাশে 6 রাখে। ([Tooling](./tooling))
:::

## বাস্তব পরিস্থিতি

**২৭. ৩০০ ফাইলের JavaScript project-এ TypeScript আনবেন কীভাবে?**

::: details উত্তর
`allowJs`, পাতা থেকে গোড়ায়, নাম বদল আলাদা commit, নতুন ফাইল `.ts`, `@ts-expect-error`-এ TODO। কাজ থামে না। ([অধ্যায়](./js-to-ts))
:::

**২৮. API বলছে `User` দেবে, কিন্তু মাঝে মাঝে ভাঙে। কী করবেন?**

::: details উত্তর
দরজায় schema (`safeParse`), ব্যর্থ হলে কোন ঘর কী ছিল log-এ, user-কে ভদ্র message। শুধু type বদলালে সমস্যা লুকাবে। ([অধ্যায়](./runtime-validation))
:::

**২৯. `tsc` ২ মিনিট নেয়। কোথা থেকে শুরু?**

::: details উত্তর
`--extendedDiagnostics`: ফাইল বেশি, না check ধীর? তারপর `skipLibCheck`, `types`, `incremental`, আর TypeScript 7। ([অধ্যায়](./performance))
:::

**৩০. সহকর্মী বলল, "`any` দিয়ে দাও, পরে দেখব।"**

::: details উত্তর
তাড়া থাকলে `unknown` বা এক লাইনের `@ts-expect-error` কারণসহ, কারণ দুটিই এক জায়গায় থাকে। `any` চুপচাপ ছড়ায়, আর "পরে" আসে না। Linter-এ `no-explicit-any` থাকলে তর্কই লাগে না।
:::

## হাতে লিখতে দেয়

**ক.** `groupBy(list, fn)`, type-সহ।

::: details সমাধান
```ts
function groupBy<T, K extends PropertyKey>(list: readonly T[], keyOf: (item: T) => K): Partial<Record<K, T[]>> {
  const out: Partial<Record<K, T[]>> = {};
  for (const item of list) (out[keyOf(item)] ??= []).push(item);
  return out;
}
const groups = groupBy([15, 40, 10], (n) => (n > 20 ? "big" : "small"));
//    ^? { big?: number[]; small?: number[]; }
console.log(groups);
```

```text [আউটপুট]
{ small: [ 15, 10 ], big: [ 40 ] }
```
`Partial` কেন? `"big"`-এর একটিও না থাকতে পারে। এটি বললেই interviewer খুশি।
:::

**খ.** `debounce`, যেন মূল function-এর parameter-এর type থাকে।

::: details সমাধান
```ts
function debounce<Args extends unknown[]>(fn: (...args: Args) => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: Args): void => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}
const search = debounce((text: string) => console.log("searching", text), 20);
search("t");
search("te");
search("tea");
```

```text [আউটপুট]
searching tea
```
:::

**গ.** `pipe` নয়, আগে জিজ্ঞেস করুন: "কয়টি function পর্যন্ত?" প্রশ্ন করাও উত্তরের অংশ।

## পাঁচ লাইনে সারাংশ

1. এক বাক্য, উদাহরণ, তারপর কখন নয়।
2. না জানলে বলুন, তারপর কীভাবে খুঁজবেন বলুন।
3. হাতে লেখায় আগে signature।
4. `as` লিখলে কেন, নিজেই বলুন।
5. আসল project-এর গল্প সংজ্ঞার চেয়ে দামি।

## হাতে-কলমে

আজ থেকে সাত দিন, রোজ পাঁচটি প্রশ্ন মুখে বলুন, phone-এ record করে। সপ্তম দিনে প্রথম দিনের record-টি শুনুন।

## রিভিশন

- কোন পাঁচটি প্রশ্নে আটকেছেন? সেই অধ্যায়গুলো লিখে রাখুন।
- এক মাস পর সেই পাঁচটিই আবার বলুন।
- এখন কী বানাবেন? [শুরুর পাতায়](/typescript/) ফিরে একটি বেছে নিন।
