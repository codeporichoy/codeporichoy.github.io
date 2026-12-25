# 🛠 Part 3: Project ও Revision

সময় এখন আপনার বন্ধু: একসাথে, সীমায়, বাতিল করে।

## প্রজেক্ট: Link পরীক্ষক

একটি তালিকার প্রতিটি link বেঁচে আছে কি না দেখুন:

1. একসাথে সর্বোচ্চ ৩টি
2. প্রতিটিতে ৩০০ ms timeout
3. ৫xx বা network-এর ভুলে একবার আবার চেষ্টা
4. একটি link ভাঙলেও বাকিগুলো চলবে
5. Ctrl+C চাপলে নতুন কাজ বন্ধ, আর এ পর্যন্ত যা হলো তা দেখাবে
6. একটিও ভাঙা থাকলে exit code 1

::: details একটি সমাধান
```js [site.js]
import { createServer } from "node:http";
let tries = 0;
createServer((request, response) => {
  if (request.url === "/slow") return setTimeout(() => response.end(), 2000);
  if (request.url === "/moody") return response.writeHead(++tries % 2 ? 500 : 200).end();
  response.writeHead(request.url === "/gone" ? 404 : 200).end();
}).listen(4000);
```

```js [check.js]
export async function checkOne(url, { signal, timeout = 300, tries = 2 }) {
  for (let left = tries; ; left--) {
    let result;
    try {
      const both = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
      const { status } = await fetch(url, { method: "HEAD", signal: both });
      result = { url, ok: status < 400, note: String(status), again: status >= 500 };
    } catch (error) {
      if (signal.aborted) return { url, ok: false, note: "skipped" };
      result = { url, ok: false, note: error.cause?.code ?? error.name, again: true };
    }
    const { again, ...rest } = result;
    if (!again || left === 1) return rest;
  }
}

export async function checkAll(urls, { limit = 3, signal }) {
  const results = [];
  const queue = urls.values();
  await Promise.all(
    Array.from({ length: limit }, async () => {
      for (const url of queue) {
        if (signal.aborted) return;
        results.push(await checkOne(url, { signal }));
      }
    }),
  );
  return results;
}
```

```js [links.js]
import { checkAll } from "./check.js";

const stop = new AbortController();
process.once("SIGINT", () => stop.abort());

const base = "http://localhost:4000";
const urls = ["/", "/gone", "/moody", "/slow", "/about"].map((p) => base + p);
const results = await checkAll([...urls, "http://localhost:4999/"], { signal: stop.signal });

for (const { url, ok, note } of results.toSorted((a, b) => a.url.localeCompare(b.url))) {
  console.log(ok ? "ok  " : "DEAD", url, note);
}
if (results.some((r) => !r.ok)) process.exitCode = 1;
```

```bash [Terminal ১]
node site.js
```

```bash
node links.js; echo "code $?"
```

```text [আউটপুট]
ok   http://localhost:4000/ 200
ok   http://localhost:4000/about 200
DEAD http://localhost:4000/gone 404
ok   http://localhost:4000/moody 200
DEAD http://localhost:4000/slow TimeoutError
DEAD http://localhost:4999/ ECONNREFUSED
code 1
```
:::

## মিশ্র প্রশ্ন

**১. `list.forEach(async (x) => await save(x)); console.log("saved")`: ভুল কোথায়?**

::: details উত্তর
"saved" আগে ছাপে, আর ভুল হলে process মরে। `await Promise.all(list.map(save))`। ([অধ্যায় ১৫](./async-programming))
:::

**২. `setTimeout(f, 0)` আর `Promise.resolve().then(g)`, কে আগে?**

::: details উত্তর
`g`। চিরকুট আগে। ([Event Loop](./event-loop))
:::

**৩. এক thread, তবু ব্যালান্স ভুল। কেন?**

::: details উত্তর
`await`-এর আগে পড়া মান পরে বাসি। ([অধ্যায় ১৭](./concurrency))
:::

**৪. `uncaughtException` ধরে app চালিয়ে যাওয়া কেন খারাপ?**

::: details উত্তর
ভেতরের অবস্থা আর বিশ্বাসযোগ্য নয়। Log করে মরুক, নতুন করে চালু হোক। ([ভুল সামলানো](./error-handling))
:::

**৫. Memory শুধু বাড়ছে। প্রথম সন্দেহ?**

::: details উত্তর
Global Map/array, না সরানো listener, না থামানো timer। ([Debugging](./debugging))
:::
