# ৪১. Browser ও DOM: পর্দার জিনিসের type

> **এই অধ্যায় শেষে পারবেন:** `querySelector`, event আর form নিয়ে TypeScript-এ কাজ করতে, `as` ছিটিয়ে না দিয়ে।
>
> **আগে জানা দরকার:** [Narrowing](./narrowing), [Null Safety](./null-safety)

## গল্প দিয়ে শুরু

অন্ধকার ঘরে হাতড়ে switch খুঁজছেন। হাতে কিছু ঠেকল। ওটি switch, না দরজার হাতল? **নাও থাকতে পারে, আর থাকলেও কী তা জানা নেই।** TypeScript ঠিক এই দুটি প্রশ্নই করে।

## সহজ করে ভাবুন: দুটি প্রশ্ন

১. **আছে তো?** (`null` হতে পারে) ২. **কোন জিনিস?** (`HTMLElement`, না `HTMLInputElement`)

DOM-এর type আসে `lib`-এর `dom` থেকে, আলাদা install লাগে না।

## কোডে দেখি

### ১. খোঁজা

```ts
const box = document.querySelector("#name");
//    ^? Element | null
box.value;

const input = document.querySelector("input");
//    ^? HTMLInputElement | null
```

```text [tsc]
main.ts(3,1): error TS18047: 'box' is possibly 'null'.
main.ts(3,5): error TS2339: Property 'value' does not exist on type 'Element'.
```

TypeScript আপনার HTML পড়েনি। `"#name"` দেখে শুধু জানে "কোনো element, বা কিছুই না"। Tag-এর নাম দিলে (`"input"`) ধরনটি জানে।

### ২. ঠিকভাবে জিজ্ঞেস করা

```ts
const box = document.querySelector("#name");
if (box instanceof HTMLInputElement) {
  box.value = "Rina";
}
```

এক প্রশ্নেই দুটি উত্তর: আছে, **এবং** input। বারবার লাগলে ছোট function:

```ts [dom-find.ts]
export function find<T extends Element>(selector: string, type: new () => T, root: ParentNode = document): T {
  const element = root.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`${selector} is not a ${type.name}`);
  return element;
}
```

```ts
import { find } from "./dom-find.ts";

const name = find("#name", HTMLInputElement);
//    ^? HTMLInputElement
const save = find("#save", HTMLButtonElement);
save.disabled = name.value === "";
```

HTML-এ `id` বদলালে page খুলতেই স্পষ্ট error, অনেক পরে "Cannot read properties of null" নয়।

### ৩. Event

```ts
const button = document.querySelector("button");
button?.addEventListener("click", (event) => {
  //                               ^? PointerEvent
  console.log(event.clientX);
});
document.addEventListener("keydown", (event) => {
  //                                  ^? KeyboardEvent
  if (event.key === "Escape") console.log("closing");
});
```

নাম থেকেই event-এর type আসে, নিজে লিখতে হয় না।

`target` আর `currentTarget` আলাদা:

```ts
document.querySelector("ul")?.addEventListener("click", (event) => {
  event.target.closest("li");

  if (event.target instanceof Element) {
    const row = event.target.closest("li");
    console.log(row?.dataset.id);
  }
});
```

```text [tsc]
main.ts(2,3): error TS18047: 'event.target' is possibly 'null'.
main.ts(2,16): error TS2339: Property 'closest' does not exist on type 'EventTarget'.
```

`target` হলো যেখানে আসলে click পড়েছে: ভেতরের যেকোনো কিছু, এমনকি element না-ও হতে পারে।

### ৪. Form: `FormData` আর Zod

```ts
import { z } from "zod";

const Order = z.object({
  item: z.string().min(1),
  count: z.coerce.number().int().min(1),
});

document.querySelector("form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!(event.currentTarget instanceof HTMLFormElement)) return;
  const result = Order.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
  if (!result.success) return console.log(z.flattenError(result.error).fieldErrors);
  console.log(result.data.count + 1);
});
```

প্রতিটি input আলাদা করে খোঁজার দরকার নেই, `name="count"` থাকলেই হলো। চেষ্টা করুন, `FormData` Node-এও আছে:

```ts
const form = new FormData();
form.set("item", "tea");
form.set("count", "3");
const count = form.get("count");
//    ^? FormDataEntryValue | null
console.log(Object.fromEntries(form), typeof count);
```

```text [আউটপুট]
{ item: 'tea', count: '3' } string
```

### ৫. Storage আর fetch

```ts
import { z } from "zod";

const Settings = z.object({ dark: z.boolean(), size: z.number() });
const normal = { dark: false, size: 16 };

function readSettings(saved: string | null): z.infer<typeof Settings> {
  if (saved === null) return normal;
  try {
    return Settings.parse(JSON.parse(saved));
  } catch {
    return normal;
  }
}
console.log(readSettings('{"dark":true,"size":18}'), readSettings('{"dark":"yes"}'), readSettings(null));
```

```text [আউটপুট]
{ dark: true, size: 18 } { dark: false, size: 16 } { dark: false, size: 16 }
```

`readSettings(localStorage.getItem("settings"))`। User নিজেই storage বদলাতে পারে, আর গত বছরের পুরোনো আকারও পড়ে থাকতে পারে।

## বলুন তো, কোন লাইন লাল?

```ts
const items = document.querySelectorAll(".item");
for (const item of items) {
  item.textContent = "tea";
  item.style.color = "green";
}
```

::: details উত্তর দেখুন
```text [tsc]
main.ts(4,8): error TS2339: Property 'style' does not exist on type 'Element'.
```

`style`। `.item` দিয়ে খোঁজা জিনিসের type `Element`, আর `Element` SVG-ও হতে পারে। `querySelectorAll<HTMLElement>(".item")` লিখলে চলে, তবে এটি যাচাই নয়, আপনার **কথা**।
:::

## সাধারণ ভুল

**১. `document.querySelector("#x") as HTMLInputElement`।** `null`-ও লুকিয়ে গেল। `instanceof`, বা ওপরের `find`।

**২. `event.target.value`।** `event.currentTarget` নিন, `instanceof` দিয়ে।

**৩. `innerHTML`-এ user-এর লেখা।** Type ঠিক, কিন্তু XSS! `textContent`।

## পাঁচ লাইনে সারাংশ

1. আছে তো? কোন জিনিস? দুটিই জিজ্ঞাসা।
2. `instanceof` এক টানে দুটি উত্তর।
3. Event-এর নাম থেকেই type।
4. Form মানে `FormData` + schema।
5. Storage-ও বাইরের ডেটা।

## নিজেকে যাচাই করুন

**১. `.ts` ফাইল কি সরাসরি browser-এ চলে?**

::: details উত্তর
না। Vite দিয়ে: `npm create vite@latest`।
:::

**২. `setTimeout`-এর ফল `number` না `Timeout`?**

::: details উত্তর
Browser-এ `number`, Node-এ object। `ReturnType<typeof setTimeout>` দুই জায়গায় চলে।
:::

**৩. jQuery-র `$`?**

::: details উত্তর
`@types/jquery`। নতুন কোডে লাগে না।
:::

## হাতে-কলমে

একটি গণনার বোতাম: `#count` (span) আর `#plus` (button)। ওপরের `find` ব্যবহার করে লিখুন, একটিও `as` বা `!` ছাড়া।

::: details সমাধান
```ts
import { find } from "./dom-find.ts";

const label = find("#count", HTMLSpanElement);
const plus = find("#plus", HTMLButtonElement);
let count = 0;
plus.addEventListener("click", () => {
  count += 1;
  label.textContent = String(count);
});
```
:::

## রিভিশন

- `querySelector("#x")`-এর type কী, কেন?
- `target` আর `currentTarget`-এর পার্থক্য?
- `find` function-টি না দেখে লিখুন?
