# ৪২. React-এ TypeScript: Props, State ও Hook

> **এই অধ্যায় শেষে পারবেন:** React component-এর props, state, event আর নিজের hook-এ ঠিক type দিতে।
>
> **আগে জানা দরকার:** [Discriminated Union](./discriminated-unions), [Generics](./generics)। React-এর প্রাথমিক ধারণা থাকলে ভালো।

## গল্প দিয়ে শুরু

চায়ের দোকানে order slip: "আইটেম: ___, কাপ: ___, চিনি: হ্যাঁ/না"। Slip-এ ঘর ঠিক করা থাকলে রাঁধুনি কখনো "কত কাপ?" চিৎকার করে না। Component হলো রাঁধুনি, **props হলো slip**।

## সহজ করে ভাবুন: Component একটি function

তাই নতুন কিছু শেখার প্রায় নেই: props মানে parameter-এর type। JSX আছে বলে ফাইল `.tsx`, আর install:

```bash [চালাবেন না]
npm create vite@latest my-app -- --template react-ts
```

এখানে React 19। নিচের উদাহরণগুলো `renderToStaticMarkup` দিয়ে HTML বের করে দেখায়, যাতে browser ছাড়াই চালানো যায়।

## কোডে দেখি

### ১. Props

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";

type CardProps = {
  title: string;
  price?: number;
  children: ReactNode;
};
function Card({ title, price = 0, children }: CardProps) {
  return (
    <section>
      <h2>{title}</h2>
      {price > 0 && <b>{price} taka</b>}
      {children}
    </section>
  );
}
console.log(renderToStaticMarkup(<Card title="Tea" price={15}>hot</Card>));
```

```text [আউটপুট]
<section><h2>Tea</h2><b>15 taka</b>hot</section>
```

- `children`-এর জন্য `ReactNode`: লেখা, element, তালিকা, কিছুই না, সব চলে
- `React.FC` লাগে না, সাধারণ function-ই চল
- ফেরতের type নিজে থেকেই আসে

ভুল করলে:

```tsx
type CardProps = { title: string; price?: number };
function Card({ title, price = 0 }: CardProps) {
  return <h2>{title} {price}</h2>;
}
const a = <Card price={15} />;
const b = <Card title="Tea" price="15" />;
```

```text [tsc]
main.tsx(5,12): error TS2741: Property 'title' is missing in type '{ price: number; }' but required in type 'CardProps'.
main.tsx(6,29): error TS2322: Type 'string' is not assignable to type 'number'.
```

### ২. HTML element-এর সব props নেওয়া

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button"> & { look?: "main" | "plain" };

function Button({ look = "main", ...rest }: ButtonProps) {
  return <button type="button" className={look} {...rest} />;
}
console.log(renderToStaticMarkup(<Button look="plain" disabled aria-label="save">Save</Button>));
```

```text [আউটপুট]
<button type="button" class="plain" disabled="" aria-label="save">Save</button>
```

`onClick`, `disabled`, `aria-*`, `ref`: সব বিনা খরচে।

### ৩. যে props একসাথে চলে না

```tsx
type Props =
  | { kind: "link"; href: string }
  | { kind: "button"; onClick: () => void };

function Action(props: Props) {
  return props.kind === "link" ? <a href={props.href}>go</a> : <button onClick={props.onClick}>go</button>;
}
const ok = <Action kind="link" href="/menu" />;
const bad = <Action kind="link" onClick={() => {}} />;
```

```text [tsc]
main.tsx(9,33): error TS2322: Type '{ kind: "link"; onClick: () => void; }' is not assignable to type 'IntrinsicAttributes & Props'.
  Property 'onClick' does not exist on type 'IntrinsicAttributes & { kind: "link"; href: string; }'.
```

চারটি ঐচ্ছিক prop-এর জটের বদলে দুটি স্পষ্ট অবস্থা।

### ৪. State

```tsx
import { useState } from "react";

type Item = { id: number; name: string };
type State =
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "ready"; items: Item[] };

export function Menu() {
  const [count, setCount] = useState(0);
  //     ^? number
  const [picked, setPicked] = useState<Item | null>(null);
  //     ^? Item | null
  const [state] = useState<State>({ status: "loading" });

  if (state.status === "loading") return <p>wait...</p>;
  if (state.status === "failed") return <p>{state.message}</p>;
  return (
    <ul>
      {state.items.map((item) => (
        <li key={item.id} onClick={() => { setPicked(item); setCount(count + 1); }}>
          {item.name} {picked?.id === item.id && "✓"}
        </li>
      ))}
    </ul>
  );
}
```

শুরুর মান থেকে type আসে। শুরু `null` বা `[]` হলে **নিজে লিখুন**। আর `isLoading`, `error`, `data` তিনটি আলাদা state-এর বদলে একটি union।

### ৫. Event, ref, reducer

```tsx
import { useReducer, useRef, type ChangeEvent } from "react";

type Action = { type: "add"; name: string } | { type: "clear" };
function reducer(items: string[], action: Action): string[] {
  switch (action.type) {
    case "add":
      return [...items, action.name];
    case "clear":
      return [];
  }
}

export function Cart() {
  const [items, send] = useReducer(reducer, []);
  const input = useRef<HTMLInputElement>(null);
  const onChange = (event: ChangeEvent<HTMLInputElement>) => console.log(event.currentTarget.value);

  return (
    <div>
      <input ref={input} onChange={onChange} />
      <button onClick={() => input.current && send({ type: "add", name: input.current.value })}>add</button>
      <button onClick={() => send({ type: "clear" })}>clear {items.length}</button>
    </div>
  );
}
```

Event সরাসরি JSX-এ লিখলে (`onChange={(e) => ...}`) type নিজে থেকেই আসে। আলাদা function হলে তবেই লিখতে হয়।

### ৬. নিজের hook, আর generic component

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import { useState, type ReactNode } from "react";

function useToggle(start = false) {
  const [on, setOn] = useState(start);
  return [on, () => setOn((now) => !now)] as const;
}

type ListProps<T> = {
  items: readonly T[];
  keyOf: (item: T) => string | number;
  render: (item: T) => ReactNode;
};
function List<T>({ items, keyOf, render }: ListProps<T>) {
  const [open] = useToggle(true);
  return open ? <ul>{items.map((i) => <li key={keyOf(i)}>{render(i)}</li>)}</ul> : null;
}

const menu = [{ id: 1, name: "tea" }, { id: 2, name: "cake" }];
console.log(renderToStaticMarkup(<List items={menu} keyOf={(i) => i.id} render={(i) => i.name} />));
```

```text [আউটপুট]
<ul><li>tea</li><li>cake</li></ul>
```

`as const` ছাড়া hook-টি `(boolean | (() => void))[]` দিত, আর `on` কী তা বোঝা যেত না।

### ৭. Context

```tsx
import { renderToStaticMarkup } from "react-dom/server";
import { createContext, use } from "react";

type User = { name: string };
const UserContext = createContext<User | null>(null);

function useUser(): User {
  const user = use(UserContext);
  if (!user) throw new Error("useUser needs <UserContext>");
  return user;
}
const Hello = () => <p>hi {useUser().name}</p>;

console.log(renderToStaticMarkup(<UserContext value={{ name: "Rina" }}><Hello /></UserContext>));
```

```text [আউটপুট]
<p>hi Rina</p>
```

`null` প্রতিবার যাচাই করতে হয় না, `useUser` একবারই করে।

## বলুন তো, কী দেখাবে?

```tsx
import { renderToStaticMarkup } from "react-dom/server";
const items: string[] = [];
console.log(renderToStaticMarkup(<p>{items.length && <b>{items[0]}</b>}</p>));
```

::: details উত্তর দেখুন
```text [আউটপুট]
<p>0</p>
```

`<p>0</p>`: `0` falsy, কিন্তু React সংখ্যা দেখায়! TypeScript-ও চুপ, কারণ `0` বৈধ `ReactNode`। `items.length > 0 &&` লিখুন।
:::

## সাধারণ ভুল

**১. `useState([])`।** TypeScript 7-এ type হয় `never[]`, কিছুই রাখা যায় না। `useState<Item[]>([])`।

**২. Props-এ `any`।** Component-এর পুরো লাভ শেষ। না জানলে `ComponentProps<typeof Other>`।

**৩. API-র ডেটা `useState<Item[]>`-এ `as` দিয়ে।** [Schema](./runtime-validation) দিয়ে দরজায়।

**৪. বের করা যায় এমন জিনিসও state-এ।** `const total = items.length`, state নয়।

## পাঁচ লাইনে সারাংশ

1. Props মানে parameter-এর type।
2. `ComponentProps<"button">`-এ সব বিনা খরচে।
3. একটি union state, তিনটি boolean নয়।
4. শুরু `null`/`[]` হলে type লিখুন।
5. Hook-এ tuple ফেরত দিলে `as const`।

## নিজেকে যাচাই করুন

**১. `type` না `interface` props-এ?**

::: details উত্তর
দুটিই চলে। Union লাগলে `type`।
:::

**২. `.tsx`-এ generic arrow `<T>(x: T) =>` লাল কেন?**

::: details উত্তর
JSX tag ভাবে। `<T,>(x: T) =>` বা `function` লিখুন।
:::

**৩. Server থেকে ডেটা?**

::: details উত্তর
TanStack Query, বা framework-এর নিজের পথ; `queryFn`-এর ফেরত থেকে type আসে।
:::

## হাতে-কলমে

`Select<T extends string>` component: `options`, `value`, `onPick`। `onPick` যেন ঠিক option-গুলোর একটিই পায়।

::: details সমাধান
```tsx
import { renderToStaticMarkup } from "react-dom/server";

type SelectProps<T extends string> = {
  options: readonly T[];
  value: T;
  onPick: (value: T) => void;
};
function Select<T extends string>({ options, value, onPick }: SelectProps<T>) {
  return (
    <div>
      {options.map((o) => (
        <button key={o} aria-pressed={o === value} onClick={() => onPick(o)}>{o}</button>
      ))}
    </div>
  );
}
const sizes = ["small", "big"] as const;
let picked: (typeof sizes)[number] = "small";
const ui = <Select options={sizes} value={picked} onPick={(size) => { picked = size; }} />;
console.log(renderToStaticMarkup(ui));
```

```text [আউটপুট]
<div><button aria-pressed="true">small</button><button aria-pressed="false">big</button></div>
```
:::

## রিভিশন

- `children`-এর type কী?
- কখন `useState`-এ type লিখতেই হয়?
- `{items.length && ...}` কেন বিপদ?
