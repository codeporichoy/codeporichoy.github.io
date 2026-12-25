# ২৫. File Upload: ছবি নেওয়া, নিরাপদে

> **এই অধ্যায় শেষে পারবেন:** User-এর পাঠানো ফাইল নিতে, আসল পরিচয় যাচাই করতে, আর ঠিক জায়গায় রাখতে।
>
> **আগে জানা দরকার:** [Middleware](./advanced-express), [Buffer](./buffers)

## গল্প দিয়ে শুরু

Courier অফিসে পার্সেল এলো। গায়ে লেখা "বই"। কর্মী লেখা দেখে তাকে তুলে রাখল, ভেতরে ছিল বোলতার চাক। বুদ্ধিমান কর্মী তিনটি কাজ করে: **ওজন** দেখে (বেশি ভারী নয় তো?), **খুলে** দেখে (সত্যিই বই?), আর নিজের **নতুন নম্বর** লাগায় (বাক্সের গায়ের নাম নয়)।

## সহজ করে ভাবুন: তিন পাহারা

১. **মাপ**: সীমা না থাকলে ১০ GB পাঠিয়ে disk ভরে দেবে ২. **আসল পরিচয়**: নাম বা `content-type` user-এর মুখের কথা, প্রথম byte দেখুন ৩. **নতুন নাম**: `../../app.js` নামে ফাইল এলে?

## কোডে দেখি

### ১. Multer দিয়ে নেওয়া

```bash
npm install express multer
```

Browser ফাইল পাঠায় `multipart/form-data` হিসেবে, `express.json()` এটি পড়ে না।

```js [upload.js]
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import express from "express";
import multer from "multer";

const KINDS = [
  { ext: "png", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { ext: "jpg", bytes: [0xff, 0xd8, 0xff] },
];
const kindOf = (buffer) => KINDS.find((k) => k.bytes.every((byte, i) => buffer[i] === byte));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100_000, files: 1 },
});
await mkdir("photos", { recursive: true });

const app = express();
app.post("/photos", upload.single("photo"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "photo is missing" });
  const kind = kindOf(req.file.buffer);
  if (!kind) return res.status(415).json({ error: "only png or jpg" });

  const name = `${randomUUID()}.${kind.ext}`;
  await writeFile(`photos/${name}`, req.file.buffer);
  res.status(201).json({ was: req.file.originalname, kind: kind.ext, url: `/photos/${name}` });
});
app.use("/photos", express.static("photos", { immutable: true, maxAge: "1y" }));

app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: error.message });
  }
  next(error);
});
app.listen(3000);
```

```bash
printf '\x89PNG\r\n\x1a\n rest of the picture' > tea.png
echo '<script>alert(1)</script>' > evil.png
head -c 200000 /dev/zero > huge.png
```

```bash [Terminal ১]
node upload.js
```

```bash
send() { curl -w ' [%{http_code}]\n' -F "photo=@$1" localhost:3000/photos; }
send tea.png
send evil.png
send huge.png
```

```text [আউটপুট]
{"was":"tea.png","kind":"png","url":"/photos/4b262cfa-1f5a-4441-a330-bcc075ef79d5.png"} [201]
{"error":"only png or jpg"} [415]
{"error":"File too large"} [413]
```

`evil.png`-এর নাম ঠিক, browser-এর বলা type-ও ঠিক, তবু ভেতর দেখেই ধরা।

### ২. বড় ফাইল: memory-তে নয়

`memoryStorage` ছোট ছবির জন্য। ২০ জন ১০০ MB পাঠালে ২ GB memory। বড় হলে stream:

```js [big.js]
import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import express from "express";

const LIMIT = 5_000_000;
const app = express();

app.put("/videos", async (req, res) => {
  const path = `${randomUUID()}.part`;
  let size = 0;
  async function* measured(source) {
    for await (const chunk of source) {
      size += chunk.length;
      if (size > LIMIT) throw Object.assign(new Error("too big"), { status: 413 });
      yield chunk;
    }
  }
  try {
    await pipeline(req, measured, createWriteStream(path), { end: true });
    res.status(201).json({ size });
  } catch (error) {
    if (!res.destroyed) res.status(error.status ?? 500).json({ error: error.message });
  } finally {
    await rm(path, { force: true });
  }
});
app.listen(3001);
```

```bash [Terminal ২]
node big.js
```

```bash
head -c 3000000 /dev/zero | curl -T - localhost:3001/videos; echo
```

```text [আউটপুট]
{"size":3000000}
```

(উদাহরণে শেষে মুছে ফেলছি। আসলে নাম বদলে জায়গামতো রাখবেন।)

### ৩. কোথায় রাখবেন?

| | কখন |
| --- | --- |
| Server-এর disk | শেখা, একটিমাত্র server |
| **Object storage** (S3, Cloudflare R2, MinIO) | প্রায় সব আসল project |
| Database | প্রায় কখনো না, শুধু ঠিকানাটি রাখুন |

দুটি server হলে এক disk-এর ছবি অন্যটি পায় না, আর container মুছলে ছবিও যায়।

### ৪. সবচেয়ে ভালো: server-এর ভেতর দিয়েই না আনা

```mermaid
sequenceDiagram
  Browser->>আপনার API: ছবি দেব, ২ MB, png
  আপনার API->>Browser: এই নাও ৫ মিনিটের বিশেষ link
  Browser->>S3: সোজা এখানে পাঠাল
  Browser->>আপনার API: হয়ে গেছে, key এই
```

```js [চালাবেন না]
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const s3 = new S3Client({ region: "ap-southeast-1" });
const url = await getSignedUrl(
  s3,
  new PutObjectCommand({ Bucket: "shop-photos", Key: `uploads/${randomUUID()}`, ContentType: "image/png" }),
  { expiresIn: 300 },
);
```

আপনার server একটি byte-ও ছোঁয় না। যাচাই হয় পরে, পেছনের একটি [job](./jobs-queues)-এ।

### ৫. ছবি ছোট করা

```js [চালাবেন না]
import sharp from "sharp";
await sharp(buffer).rotate().resize(800, 800, { fit: "inside" }).webp({ quality: 80 }).toFile("photos/x.webp");
```

৪ MB-র phone-এর ছবি হয় ৮০ KB। নতুন করে আঁকায় ভেতরে লুকানো কোড আর তোলার জায়গার GPS-ও (EXIF) ঝরে যায়। বোনাস নিরাপত্তা!

## বলুন তো, কোনটি বিপদ?

```js [চালাবেন না]
app.post("/upload", upload.single("file"), async (req, res) => {
  await writeFile(`public/${req.file.originalname}`, req.file.buffer);
  res.send("saved");
});
```

::: details উত্তর দেখুন
অন্তত তিনটি: নামে `../` দিয়ে বাইরের ফাইল বদলানো; `evil.html` রেখে আপনার domain থেকেই script চালানো (XSS); আর একই নামে অন্যের ফাইল মুছে দেওয়া।
:::

## সাধারণ ভুল

**১. `req.file.mimetype` বিশ্বাস করা।** ওটি browser-এর, অর্থাৎ user-এর লেখা।

**২. `express.static`-এ upload-এর folder আর কোডের folder এক।** আলাদা রাখুন, সম্ভব হলে আলাদা domain।

**৩. অনাথ ফাইল।** Database-এ লেখা ব্যর্থ হলে ফাইল পড়ে থাকে। মাঝে মাঝে মিলিয়ে মোছার job রাখুন।

## পাঁচ লাইনে সারাংশ

1. মাপের সীমা দিন।
2. প্রথম byte দেখে চিনুন।
3. নাম দিন নিজে, UUID।
4. রাখুন object storage-এ।
5. বড় ফাইল: signed link।

## নিজেকে যাচাই করুন

**১. একসাথে অনেক ফাইল?**

::: details উত্তর
`upload.array("photos", 5)`, বা আলাদা ঘরে `upload.fields([...])`।
:::

**২. Virus?**

::: details উত্তর
ClamAV জাতীয় scanner দিয়ে পেছনের job-এ, তার আগে পর্যন্ত ফাইল "অপেক্ষমাণ"।
:::

**৩. ব্যক্তিগত ফাইল (NID)?**

::: details উত্তর
`static` নয়। Route-এ মালিকানা দেখে, তারপর অল্প সময়ের signed link।
:::

## হাতে-কলমে

ওপরের `photos/`-এ শুধু শেষ ৫০টি ছবি রাখার function লিখুন, পুরোনোগুলো মুছে।

::: details সমাধান
```js
import { mkdir, readdir, rm, stat, utimes, writeFile } from "node:fs/promises";
import path from "node:path";

async function keepNewest(folder, count) {
  const files = await Promise.all(
    (await readdir(folder)).map(async (name) => {
      const file = path.join(folder, name);
      return { file, time: (await stat(file)).mtimeMs };
    }),
  );
  const old = files.toSorted((a, b) => b.time - a.time).slice(count);
  await Promise.all(old.map(({ file }) => rm(file)));
  return old.length;
}
await mkdir("album", { recursive: true });
for (let i = 0; i < 6; i++) {
  await writeFile(`album/${i}.png`, "");
  await utimes(`album/${i}.png`, i, i);
}
console.log(await keepNewest("album", 2), await readdir("album"));
```

```text [আউটপুট]
4 [ '4.png', '5.png' ]
```
:::

## রিভিশন

- তিন পাহারা কী কী?
- `originalname` কেন ব্যবহার করবেন না?
- Signed URL-এর সুবিধা কী?
