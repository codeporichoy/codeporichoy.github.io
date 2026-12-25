# ১১. Buffer: কাঁচা byte নিয়ে কাজ

> **এই অধ্যায় শেষে পারবেন:** ছবি, ফাইল আর network-এর ডেটা যেভাবে আসলে থাকে (byte), সেভাবে দেখতে ও বদলাতে।
>
> **আগে জানা দরকার:** [ফাইল ও Folder](./file-system)

## গল্প দিয়ে শুরু

বাক্সে টাইপরাইটারের সিসার অক্ষর। "চা" লেখা বোঝায় মানুষ, বাক্সের কাছে ওগুলো শুধু ধাতুর টুকরো, সারি করে সাজানো। Computer-ও লেখা, ছবি, গান কিছুই চেনে না। তার কাছে সব ০ থেকে ২৫৫-এর সংখ্যার সারি।

## সহজ করে ভাবুন: সারি করা খোপ

**Buffer** হলো খোপের সারি, প্রতি খোপে এক byte (০–২৫৫)। লেখা হলো সেই সংখ্যাগুলোর **একটি ব্যাখ্যা**, আর ব্যাখ্যার নিয়মের নাম encoding (প্রায় সবসময় `utf8`)।

## কোডে দেখি

### ১. লেখা ↔ byte

```js
const tea = Buffer.from("tea");
console.log(tea, tea.length, tea[0]);

const cha = Buffer.from("চা");
console.log(cha, cha.length, "চা".length);
console.log(cha.toString("utf8"));
```

```text [আউটপুট]
<Buffer 74 65 61> 3 116
<Buffer e0 a6 9a e0 a6 be> 6 2
চা
```

`"চা"` ২টি অক্ষর, কিন্তু ৬ byte। বাংলার প্রতিটি অক্ষর ৩ byte। তাই "১০০ অক্ষর" আর "১০০ byte" এক কথা নয়: `Content-Length`-এ byte লাগে।

### ২. একই byte, নানা পোশাক

```js
const bytes = Buffer.from("tea & cake");
console.log(bytes.toString("hex"));
console.log(bytes.toString("base64"));
console.log(Buffer.from("dGVhICYgY2FrZQ==", "base64").toString());
```

```text [আউটপুট]
74656120262063616b65
dGVhICYgY2FrZQ==
tea & cake
```

**Base64 গোপন করা নয়**, শুধু পোশাক বদল, যাতে byte-কে সাধারণ লেখার ভেতর দিয়ে পাঠানো যায়। আকারে ৩৩% বাড়ে।

### ৩. মাঝখান থেকে কাটলে ভাঙে

```js
const text = Buffer.from("চা খাবো");
console.log(text.subarray(0, 4).toString());

const decoder = new TextDecoder();
let out = "";
for (let i = 0; i < text.length; i += 4) {
  out += decoder.decode(text.subarray(i, i + 4), { stream: true });
}
console.log(out);
```

```text [আউটপুট]
চ�
চা খাবো
```

Network থেকে ডেটা টুকরো টুকরো আসে, একটি অক্ষর দুই টুকরোয় পড়তে পারে। `TextDecoder`-এ `stream: true` বাকি অংশটি মনে রাখে।

### ৪. ফাইলের আসল পরিচয়

```js
const looksLike = (bytes) => {
  if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "png";
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpeg";
  if (bytes.subarray(0, 4).toString() === "%PDF") return "pdf";
  return "unknown";
};
console.log(looksLike(Buffer.from("%PDF-1.7 ...")));
console.log(looksLike(Buffer.from("<script>alert(1)</script>")));
```

```text [আউটপুট]
pdf
unknown
```

নাম `photo.png` হলেই ছবি নয়। প্রথম কয়েকটি byte ("magic number") আসল কথা বলে। [Upload-এ](./file-handling) এটি লাগবে।

### ৫. জোড়া আর ভাগাভাগি

```js
const parts = [Buffer.from("tea "), Buffer.from("and "), Buffer.from("cake")];
console.log(Buffer.concat(parts).toString());

const all = Buffer.from("hello");
const piece = all.subarray(0, 2);
piece[0] = 74;
console.log(all.toString());
```

```text [আউটপুট]
tea and cake
Jello
```

`subarray` কপি নয়, একই খোপের দিকে আরেকটি জানালা। কপি চাইলে `Buffer.from(piece)`।

### ৬. সংখ্যা রাখা

```js
const header = Buffer.alloc(6);
header.writeUInt16BE(1, 0);
header.writeUInt32BE(50_000, 2);
console.log(header, header.readUInt32BE(2));
```

```text [আউটপুট]
<Buffer 00 01 00 00 c3 50> 50000
```

নিজের network নিয়ম বা ফাইলের গঠন পড়তে এমন লাগে।

## বলুন তো, দৈর্ঘ্য কত?

```js
console.log("🍵".length, Buffer.from("🍵").length, [..."🍵"].length);
```

::: details উত্তর দেখুন
```text [আউটপুট]
2 4 1
```

`2 4 1`। JavaScript-এর `length` গোনে UTF-16-এর টুকরো, Buffer গোনে byte, আর `[...]` গোনে (প্রায়) অক্ষর। তিনটিই ঠিক, প্রশ্ন আলাদা।
:::

## সাধারণ ভুল

**১. `data += chunk` দিয়ে টুকরো জোড়া।** বাংলা ভেঙে `�` আসে। `Buffer.concat`, বা `text(stream)`।

**২. `new Buffer(5)`।** বাদ পড়া। `Buffer.alloc(5)`।

**৩. `Buffer.allocUnsafe` না ভেবে।** পুরোনো memory-র জিনিস (হয়তো password) থেকে যায়। পুরোটা সাথে সাথে ভরবেন জানলে তবেই।

## পাঁচ লাইনে সারাংশ

1. সবকিছুই byte, ০ থেকে ২৫৫।
2. Encoding হলো ব্যাখ্যার নিয়ম।
3. Base64 গোপন নয়, পোশাক।
4. টুকরো জুড়তে `Buffer.concat`।
5. প্রথম কয়টি byte আসল পরিচয়।

## নিজেকে যাচাই করুন

**১. `Uint8Array` আর Buffer?**

::: details উত্তর
Buffer আসলে `Uint8Array`, সাথে বাড়তি সুবিধা। Browser-এও চলবে এমন কোডে `Uint8Array`।
:::

**২. JSON-এ ছবি পাঠাব?**

::: details উত্তর
Base64 করে পাঠানো যায়, কিন্তু ৩৩% বড়। ফাইল হিসেবেই পাঠান।
:::

**৩. Buffer-এর memory কোথায়?**

::: details উত্তর
বেশির ভাগ V8-এর heap-এর বাইরে, `process.memoryUsage().external`-এ দেখা যায়।
:::

## হাতে-কলমে

`preview(bytes)` লিখুন: প্রতি byte দুই অঙ্কের hex, আর ডানে পড়ার মতো অক্ষর (না হলে `.`), `xxd`-এর মতো।

::: details সমাধান
```js
function preview(bytes, width = 8) {
  for (let i = 0; i < bytes.length; i += width) {
    const row = bytes.subarray(i, i + width);
    const hex = row.toString("hex").replace(/../g, "$& ").padEnd(width * 3);
    const text = [...row].map((b) => (b > 31 && b < 127 ? String.fromCharCode(b) : ".")).join("");
    console.log(hex, text);
  }
}
preview(Buffer.from("tea\n\u0000চা 15"));
```

```text [আউটপুট]
74 65 61 0a 00 e0 a6 9a  tea.....
e0 a6 be 20 31 35        ... 15
```
:::

## রিভিশন

- "চা" কত byte, কেন?
- Base64 কি নিরাপত্তা দেয়?
- ফাইলের আসল ধরন জানবেন কীভাবে?
