# ৮. ফাইল ও Folder

> **এই অধ্যায় শেষে পারবেন:** ফাইল পড়া, লেখা, খোঁজা আর নিরাপদে বদলানো, সবই server না আটকিয়ে করতে।
>
> **আগে জানা দরকার:** [Node ভেতরে কীভাবে চলে](./core-concepts)

## গল্প দিয়ে শুরু

দোকানের হিসাবের খাতা। কেউ পাতা ছিঁড়ে নতুন করে লিখতে গেল, মাঝপথে বিদ্যুৎ চলে গেল: পুরোনো পাতাও নেই, নতুনটিও অর্ধেক। বুদ্ধিমান দোকানি আগে **আলাদা কাগজে** পুরোটা লেখেন, তারপর এক টানে পুরোনোটির জায়গায় বসান।

## সহজ করে ভাবুন: তিন ধরনের দরজা

| লেখা | কখন |
| --- | --- |
| `node:fs/promises` | প্রায় সবসময়, `await` দিয়ে |
| `...Sync` | চালুর সময়, ছোট script-এ |
| Stream | বড় ফাইল ([অধ্যায় ১২](./streams-buffers)) |

## কোডে দেখি

### ১. পড়া, লেখা, যোগ করা

```js
import { appendFile, readFile, writeFile } from "node:fs/promises";

await writeFile("sales.txt", "tea,15\n");
await appendFile("sales.txt", "cake,40\n");

const text = await readFile("sales.txt", "utf8");
console.log(text.trim().split("\n"));
console.log(await readFile("sales.txt"));
```

```text [আউটপুট]
[ 'tea,15', 'cake,40' ]
<Buffer 74 65 61 2c 31 35 0a 63 61 6b 65 2c 34 30 0a>
```

`"utf8"` না দিলে লেখা নয়, কাঁচা byte ([Buffer](./buffers))। আর `writeFile` আগের সব **মুছে** লেখে।

### ২. না থাকলে?

```js
import { readFile } from "node:fs/promises";

async function readOr(path, fallback) {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}
console.log(await readOr("nothing.txt", "(empty)"));
```

```text [আউটপুট]
(empty)
```

আগে "আছে কি না" দেখে তারপর পড়বেন না: মাঝখানে কেউ মুছে দিতে পারে। সরাসরি পড়ুন, ভুল হলে `code` দেখুন। চেনা code: `ENOENT` (নেই), `EACCES` (অনুমতি নেই), `EEXIST` (আগে থেকেই আছে)।

### ৩. JSON

```js
import { readFile, writeFile } from "node:fs/promises";

await writeFile("shop.json", JSON.stringify({ name: "Rina Tea", tables: 8 }, null, 2));
const shop = JSON.parse(await readFile("shop.json", "utf8"));
shop.tables += 1;
console.log(shop);
```

```text [আউটপুট]
{ name: 'Rina Tea', tables: 9 }
```

### ৪. নিরাপদে বদলানো

```js [safe.js]
import { rename, writeFile } from "node:fs/promises";

export async function save(path, data) {
  const temporary = `${path}.${process.pid}.tmp`;
  await writeFile(temporary, data);
  await rename(temporary, path);
}
```

একই disk-এ `rename` হয় পুরো, নয় একেবারেই না। মাঝামাঝি কিছু নেই।

### ৫. Folder

```js
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";

await mkdir("photos/2026", { recursive: true });
await writeFile("photos/2026/tea.jpg", "x".repeat(2048));
await writeFile("photos/list.txt", "one");

for (const entry of await readdir("photos", { recursive: true, withFileTypes: true })) {
  console.log(entry.isDirectory() ? "folder" : "file  ", entry.name);
}
const info = await stat("photos/2026/tea.jpg");
console.log(info.size, info.isFile());

await rm("photos", { recursive: true, force: true });
```

```text [আউটপুট]
folder 2026
file   list.txt
file   tea.jpg
2048 true
```

`rm`-এ `recursive`: Recycle Bin নেই, গেল তো গেল। পথটি user-এর লেখা থেকে এলে কখনো সরাসরি দেবেন না।

### ৬. নকশা দিয়ে খোঁজা

```js
import { glob, mkdir, writeFile } from "node:fs/promises";

await mkdir("notes/old", { recursive: true });
for (const name of ["a.md", "b.txt", "old/c.md"]) await writeFile(`notes/${name}`, "");

const found = await Array.fromAsync(glob("notes/**/*.md"));
console.log(found.toSorted());
```

```text [আউটপুট]
[ 'notes/a.md', 'notes/old/c.md' ]
```

### ৭. User-এর দেওয়া পথ থেকে সাবধান

```js
import path from "node:path";

const root = path.resolve("public");
function safePath(name) {
  const full = path.resolve(root, name);
  if (!full.startsWith(root + path.sep)) throw new Error(`not allowed: ${name}`);
  return path.relative(".", full);
}
console.log(safePath("img/tea.png"));
try {
  safePath("../../etc/passwd");
} catch (error) {
  console.log(error.message);
}
```

```text [আউটপুট]
public/img/tea.png
not allowed: ../../etc/passwd
```

না আটকালে কেউ `../../.env` চেয়ে আপনার password নিয়ে যাবে। এই আক্রমণের নাম **path traversal**।

## বলুন তো, কী থাকবে ফাইলে?

```js
import { readFile, writeFile } from "node:fs/promises";
await Promise.all([writeFile("x.txt", "first"), writeFile("x.txt", "second")]);
const text = await readFile("x.txt", "utf8");
console.log(["first", "second"].includes(text) || text.length > 0);
```

::: details উত্তর দেখুন
```text [আউটপুট]
true
```

বলা যায় না! দুটি একসাথে লিখছে, কে আগে শেষ করবে ঠিক নেই, এমনকি মিশেও যেতে পারে (`secondt`?)। একই ফাইলে লেখা একটির পর একটি `await` দিয়ে।
:::

## সাধারণ ভুল

**১. `readFile("data.json")` চলে না অন্য folder থেকে চালালে।** পথ ধরা হয় **যেখান থেকে চালালেন** সেখান থেকে। `path.join(import.meta.dirname, "data.json")`।

**২. ৫ GB-র log `readFile` দিয়ে।** পুরোটা memory-তে। Stream নিন।

**৩. `fs.exists`।** বাদ পড়া জিনিস। সরাসরি কাজটি করুন, ভুল ধরুন।

## পাঁচ লাইনে সারাংশ

1. `fs/promises` আর `await`।
2. `error.code` দেখে সিদ্ধান্ত।
3. আগে নতুন নামে, তারপর `rename`।
4. `glob`, `readdir` Node-এই আছে।
5. User-এর পথ সবসময় মিলিয়ে নিন।

## নিজেকে যাচাই করুন

**১. ফাইল বদলালে জানতে?**

::: details উত্তর
`fs.watch`, বা সহজে `node --watch-path=./src app.js`।
:::

**২. একসাথে ১০ হাজার ফাইল পড়লে?**

::: details উত্তর
"too many open files" আসতে পারে। একসাথে ২০টি করে ([অধ্যায় ১৭](./concurrency))।
:::

**৩. Database কখন নেবেন?**

::: details উত্তর
একাধিক জন একসাথে লিখলে, বা খুঁজতে হলে। শুরু করুন [SQLite](./database) দিয়ে।
:::

## হাতে-কলমে

একটি folder-এর সব `.md` ফাইলের মোট শব্দ সংখ্যা বের করুন।

::: details সমাধান
```js
import { glob, mkdir, readFile, writeFile } from "node:fs/promises";

await mkdir("docs", { recursive: true });
await writeFile("docs/one.md", "tea is hot");
await writeFile("docs/two.md", "cake");

let words = 0;
for await (const file of glob("docs/*.md")) {
  words += (await readFile(file, "utf8")).split(/\s+/).filter(Boolean).length;
}
console.log(words);
```

```text [আউটপুট]
4
```
:::

## রিভিশন

- `ENOENT` মানে কী?
- নিরাপদে ফাইল বদলানোর দুই ধাপ?
- Path traversal কী, কীভাবে আটকাবেন?
