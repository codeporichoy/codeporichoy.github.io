# 🛠 Part 1: Project ও Revision

এখন JavaScript আপনার computer-এ খোলা আকাশে।

## প্রজেক্ট: `wc`, নিজের হাতে

Linux-এর `wc` ফাইলের লাইন, শব্দ আর অক্ষর গোনে। নিজেরটি বানান:

1. `node wc.js file.txt` তিনটি সংখ্যা দেবে
2. `--lines` দিলে শুধু লাইন
3. ফাইলের নাম না দিলে পাইপ থেকে পড়বে
4. ফাইল না থাকলে `stderr`-এ ছোট কথা, exit code 1
5. গোনার কাজ আলাদা module-এ

::: details একটি সমাধান
```js [count.js]
export function count(text) {
  return {
    lines: text.split("\n").length - 1,
    words: text.split(/\s+/).filter(Boolean).length,
    letters: [...text].length,
  };
}
```

```js [wc.js]
import { readFile } from "node:fs/promises";
import { text } from "node:stream/consumers";
import { parseArgs } from "node:util";
import { count } from "./count.js";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { lines: { type: "boolean", short: "l" } },
});
const [file] = positionals;

try {
  const input = file ? await readFile(file, "utf8") : await text(process.stdin);
  const result = count(input);
  console.log(values.lines ? result.lines : Object.values(result).join(" "));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  console.error(`no such file: ${file}`);
  process.exitCode = 1;
}
```

```bash
printf 'tea and cake\nচা\n' > menu.txt
node wc.js menu.txt
node wc.js -l menu.txt
cat menu.txt | node wc.js
node wc.js nothing.txt; echo "code $?"
```

```text [আউটপুট]
2 4 16
2
2 4 16
no such file: nothing.txt
code 1
```

`"চা"`-তে ২টি অক্ষর কেন? `চ` আর আ-কার আলাদা গোনে। চোখে যা একটি, তা গুনতে `Intl.Segmenter` লাগে।
:::

## মিশ্র প্রশ্ন

**১. Node.js আর browser-এর JavaScript, কোথায় আলাদা?**

::: details উত্তর
ভাষা এক, হাতের জিনিস আলাদা: Node-এ ফাইল ও network, browser-এ `document`। ([অধ্যায় ১](./prerequisites))
:::

**২. `count ?? 5` আর `count || 5`, `count = 0` হলে?**

::: details উত্তর
`0` আর `5`। ([আধুনিক JavaScript](./es6-advanced))
:::

**৩. সহকর্মীর computer-এ একই কোড ভাঙছে, version আলাদা। কী ভুলেছেন?**

::: details উত্তর
Lock ফাইল Git-এ নেই, বা `npm ci`-এর বদলে `npm install`। ([npm](./npm))
:::

**৪. `process.env.DEBUG = "false"`, `if (process.env.DEBUG)` চলবে?**

::: details উত্তর
চলবে, কারণ খালি নয় এমন লেখা সত্যি। ([Process](./process-env))
:::

**৫. একটি request-এ ৫ সেকেন্ডের হিসাব। অন্য খদ্দেরের কী হয়?**

::: details উত্তর
সবাই ৫ সেকেন্ড দাঁড়িয়ে থাকে। ([ভেতরে কীভাবে চলে](./core-concepts))
:::
