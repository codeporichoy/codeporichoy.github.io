# 🛠 Part 5: Project ও Revision

Type-এর জগতে এখন আপনার নিজের `map`, `if`, আর লেখার ছাঁচ আছে।

## প্রজেক্ট: Type-নিরাপদ setting

`"theme.color"` জাতীয় পথ দিয়ে যেকোনো ভেতরের setting পড়া ও বদলানো:

1. `Paths<T>`: সব সম্ভাব্য পথের union
2. `ValueAt<T, P>`: ওই পথে কী type আছে
3. `get(settings, path)` আর `set(settings, path, value)`; `set` মূলটি না বদলে নতুন কপি দেবে

::: details একটি সমাধান
```ts [path.ts]
type Obj = Record<string, unknown>;

export type Paths<T> = {
  [K in keyof T & string]: T[K] extends Obj ? K | `${K}.${Paths<T[K]>}` : K;
}[keyof T & string];

export type ValueAt<T, P extends string> =
  P extends `${infer Head}.${infer Tail}`
    ? Head extends keyof T ? ValueAt<T[Head], Tail> : never
    : P extends keyof T ? T[P] : never;

export function get<T extends Obj, P extends Paths<T>>(object: T, path: P): ValueAt<T, P> {
  const value = path.split(".").reduce<unknown>((o, key) => (o as Obj)[key], object);
  return value as ValueAt<T, P>;
}

export function set<T extends Obj, P extends Paths<T>>(object: T, path: P, value: ValueAt<T, P>): T {
  const [head = "", ...rest] = path.split(".");
  const inner = rest.length ? set(object[head] as Obj, rest.join("."), value as never) : value;
  return { ...object, [head]: inner };
}
```

```ts
import { get, set, type Paths } from "./path.ts";

const settings = {
  shop: "Rina Tea",
  theme: { color: "green", font: { size: 16 } },
};
type P = Paths<typeof settings>;
//   ^? "shop" | "theme" | "theme.color" | "theme.font" | "theme.font.size"
const size = get(settings, "theme.font.size");
//    ^? number
const next = set(settings, "theme.font.size", size + 2);
console.log(next.theme.font.size, settings.theme.font.size, get(next, "theme.color"));
```

```text [আউটপুট]
18 16 green
```

ভুল করে দেখুন:

```ts
import { get, set } from "./path.ts";
const settings = { theme: { color: "green", font: { size: 16 } } };

get(settings, "theme.colour");
set(settings, "theme.font.size", "big");
```

```text [tsc]
main.ts(4,15): error TS2345: Argument of type '"theme.colour"' is not assignable to parameter of type '"theme" | "theme.color" | "theme.font" | "theme.font.size"'.
main.ts(5,34): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
```
`as` আছে `path.ts`-এর ভেতরে, চারটি জায়গায়, আর test দিয়ে আগলানো যায়। যে ব্যবহার করছে তার কোডে একটিও নেই। **জটিলতা এক জায়গায় বন্দি রাখাই** ভালো library-র লক্ষণ।
:::

## মিশ্র প্রশ্ন

**১. `const list = ["a", "b"]`; `(typeof list)[number]` কী?**

::: details উত্তর
`string`। `as const` থাকলে `"a" | "b"`। ([keyof ও typeof](./keyof-typeof))
:::

**২. সব ঘর ঐচ্ছিক করার type নিজে লিখুন।**

::: details উত্তর
`{ [K in keyof T]?: T[K] }`। ([Mapped type](./mapped-types))
:::

**৩. `T extends unknown ? Omit<T, K> : never`: অদ্ভুত শর্তটি কেন?**

::: details উত্তর
Union-এর প্রতিটি সদস্যে আলাদা করে চালাতে। ([Conditional](./conditional-types))
:::

**৪. `userId` আর `orderId` দুটিই `number`। গুলিয়ে যাওয়া ঠেকাবেন কীভাবে?**

::: details উত্তর
Brand। ([ছাঁদ](./advanced-patterns))
:::

**৫. `(m: Mango) => void` কি `(f: Fruit) => void`-এর জায়গায় বসে?**

::: details উত্তর
না। Parameter-এ উল্টো দিক। ([Compatibility](./compatibility))
:::
