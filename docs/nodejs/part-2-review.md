# 🛠 Part 2: Project ও Revision

Node-এর ড্রয়ার এখন চেনা। একটিও package নামাতে হয়নি।

## প্রজেক্ট: ছোট static file server

`node serve.js public` দিলে সেই folder-এর ফাইল দেখাবে:

1. `/` মানে `index.html`
2. ঠিক `content-type`
3. Stream দিয়ে পাঠানো, পুরোটা memory-তে নয়
4. `../` দিয়ে বাইরে যাওয়া বন্ধ
5. না থাকলে ৪০৪
6. `gzip` চাইলে চেপে পাঠানো

::: details একটি সমাধান
```js [serve.js]
import { open } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
};
const root = path.resolve(process.argv[2] ?? "public");

async function serve(request, response) {
  const wanted = decodeURIComponent(new URL(request.url, "http://x").pathname);
  const full = path.join(root, wanted.endsWith("/") ? `${wanted}index.html` : wanted);
  if (!full.startsWith(root + path.sep)) return response.writeHead(403).end();

  const file = await open(full);
  if (!(await file.stat()).isFile()) {
    await file.close();
    return response.writeHead(404).end();
  }
  const type = TYPES[path.extname(full)] ?? "application/octet-stream";
  const zip = type.startsWith("text/") && request.headers["accept-encoding"]?.includes("gzip");
  response.writeHead(200, {
    "content-type": type,
    vary: "accept-encoding",
    ...(zip && { "content-encoding": "gzip" }),
  });
  await pipeline([file.createReadStream(), ...(zip ? [createGzip()] : []), response]);
}

createServer((request, response) => {
  serve(request, response).catch((error) => {
    if (response.headersSent) return response.destroy();
    const known = error.code === "ENOENT" || error instanceof URIError;
    if (!known) console.error(error);
    response.writeHead(known ? 404 : 500).end();
  });
}).listen(3000);
```

```bash
mkdir -p public
echo '<h1>Rina Tea</h1>' > public/index.html
echo 'top secret' > secret.txt
```

```bash [Terminal ১]
node serve.js public
```

```bash
show() { curl -o /dev/null -w '%{http_code} %{content_type}\n' "$@"; }
curl localhost:3000/
show localhost:3000/
show localhost:3000/nope.css
show --path-as-is localhost:3000/../secret.txt
show localhost:3000/%2e%2e%2fsecret.txt
curl -s --compressed localhost:3000/
```

```text [আউটপুট]
<h1>Rina Tea</h1>
200 text/html; charset=utf-8
404
404
403
<h1>Rina Tea</h1>
```
শেষের আগেরটি কঠিন চাল: `%2e%2e%2f` খুললে `../`। আমরা আগে খুলি, **তারপর** মেলাই, তাই ধরা পড়ে।
:::

## মিশ্র প্রশ্ন

**১. `readFile` কখন নয়?**

::: details উত্তর
বড় ফাইলে। Stream নিন। ([Stream](./streams-buffers))
:::

**২. `"চা".length` ২, কিন্তু `Content-Length: 2` দিলে কী হয়?**

::: details উত্তর
লেখা মাঝপথে কাটা পড়ে, কারণ ওটি ৬ byte। ([Buffer](./buffers))
:::

**৩. EventEmitter `error` দিল, শোনার কেউ নেই।**

::: details উত্তর
Process মরে যায়। ([Event](./events))
:::

**৪. `fetch` ৫০০ পেল। `catch`-এ যাবে?**

::: details উত্তর
না। `response.ok` দেখতে হয়। ([fetch](./fetch))
:::

**৫. Session token বানাতে `Math.random()`?**

::: details উত্তর
কখনো না, `crypto.randomBytes`। ([যন্ত্রের বাক্স](./built-in-modules))
:::
