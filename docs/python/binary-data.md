# ১৮. bytes ও Binary Data

> **এই অধ্যায় শেষে পারবেন:** লেখা আর bytes-এর পার্থক্য ধরতে, ছবির মতো ফাইল পড়তে ও বদলাতে, আর নিজের binary ফরম্যাট বানাতে।
>
> **আগে জানা দরকার:** [String](./strings), [File, JSON ও CSV](./file-handling)

## গল্প দিয়ে শুরু

একটি ওয়েবসাইটে ছবি আপলোড হচ্ছে। একজন `virus.exe`-এর নাম বদলে `cat.png` রেখে তুলে দিল। নাম দেখে বোঝার উপায় নেই। কিন্তু প্রতিটি সত্যিকারের PNG ফাইল একই ৮টি সংখ্যা দিয়ে শুরু হয়। ফাইলের ভেতরের **কাঁচা সংখ্যা** পড়তে জানলে এক লাইনেই ধরা যায়।

## সহজ করে ভাবুন: চিঠি আর টেলিগ্রাফ

টেলিগ্রাফের তারে অক্ষর যায় না, যায় শুধু সংকেত। দুই পাশের লোক একই কোডবই মেনে চলে বলেই লেখা ঠিকঠাক পৌঁছায়।

- `str` হলো **চিঠি**, মানুষের পড়ার জন্য।
- `bytes` হলো **সংকেত**: ০ থেকে ২৫৫ পর্যন্ত সংখ্যার সারি। ফাইল আর নেটওয়ার্কে আসলে এটিই চলে।
- UTF-8 হলো **কোডবই**। চিঠি → সংকেত হলো `encode`, সংকেত → চিঠি হলো `decode`।

## কোডে দেখি

### ১. encode আর decode

```python
text = "চা ok"
data = text.encode("utf-8")

print(len(text), len(data))
print(data)
print(data.decode("utf-8") == text)
```

```text [আউটপুট]
5 9
b'\xe0\xa6\x9a\xe0\xa6\xbe ok'
True
```

প্রতিটি বাংলা অক্ষর-চিহ্ন UTF-8-এ ৩ byte নেয়, ইংরেজি ১ byte। `\xe0` মানে ওই byte-এর মান, ১৬-ভিত্তিক সংখ্যায়।

### ২. bytes মানে ছোট সংখ্যার সারি

```python
data = b"ABC"

print(data[0], data[:2])
print(list(data))
print(bytes([72, 105]), data.hex(" "))
```

```text [আউটপুট]
65 b'AB'
[65, 66, 67]
b'Hi' 41 42 43
```

একটি ঘর নিলে **সংখ্যা**, টুকরো নিলে আবার `bytes`। String-এর মতোই `split`, `replace`, `startswith` সবই আছে।

### ৩. ফাইল সত্যিই PNG কি না

```python
from pathlib import Path

PNG = b"\x89PNG\r\n\x1a\n"

def is_png(path):
    with open(path, "rb") as file:
        return file.read(8) == PNG

Path("real.png").write_bytes(PNG + b"...")
Path("fake.png").write_bytes(b"MZ\x90 I am an exe")
print(is_png("real.png"), is_png("fake.png"))
```

```text [আউটপুট]
True False
```

`"rb"` মানে কোনো অনুবাদ ছাড়া কাঁচা bytes। শুরুর এই চিহ্নকে বলে **magic number**: PDF শুরু হয় `%PDF` দিয়ে, zip শুরু হয় `PK` দিয়ে। (চিহ্ন মিললেই ফাইল নিরাপদ, তা কিন্তু নয়।)

### ৪. বদলানো যায় যেটি: bytearray

`bytes` tuple-এর মতো, বদলায় না। বদলাতে চাইলে `bytearray`:

```python
buffer = bytearray(b"cat")
buffer[0] = ord("b")
buffer.extend(b"s!")
print(buffer, bytes(buffer))

try:
    b"cat"[0] = 98
except TypeError as error:
    print(error)
```

```text [আউটপুট]
bytearray(b'bats!') b'bats!'
'bytes' object does not support item assignment
```

নেটওয়ার্ক থেকে টুকরো টুকরো ডেটা এলে `bytearray`-তে জমান। বারবার `bytes + bytes` করলে প্রতিবার পুরোটা কপি হয়।

### ৫. নির্দিষ্ট মাপের ঘর: struct

ভাবুন একটি যন্ত্র প্রতি মাপ ৭ byte-এ পাঠায়: ২ byte আইডি, ৪ byte তাপমাত্রা, ১ byte ব্যাটারি। `struct` এই ঘরগুলো ভরে ও খোলে:

```python
import struct

FORMAT = "<HfB"
packet = struct.pack(FORMAT, 501, 36.5, 87)
print(len(packet), packet.hex(" "))

sensor, temperature, battery = struct.unpack(FORMAT, packet)
print(sensor, temperature, battery)
```

```text [আউটপুট]
7 f5 01 00 00 12 42 57
501 36.5 87
```

| চিহ্ন | মানে | byte |
| --- | --- | --- |
| `B` | ০ থেকে ২৫৫ | ১ |
| `H` | ০ থেকে ৬৫৫৩৫ | ২ |
| `I`, `i` | বড় পূর্ণ সংখ্যা; `i`-তে ঋণাত্মকও | ৪ |
| `f`, `d` | দশমিক সংখ্যা | ৪, ৮ |
| `4s` | ৪ byte লেখা | ৪ |

শুরুর `<` মানে ছোট অংশ আগে (little-endian), `>` বা `!` মানে বড় অংশ আগে; নেটওয়ার্কে সাধারণত দ্বিতীয়টি। **চিহ্নটি সবসময় দিন।** না দিলে Python মাঝখানে ফাঁকা byte ঢোকাতে পারে, আর এক কম্পিউটারের ফাইল অন্যটিতে মেলে না।

```python
print(struct.calcsize("<HfB"), struct.calcsize("HfB"))
print((1000).to_bytes(2, "big"), int.from_bytes(b"\x03\xe8", "big"))
```

```text [আউটপুট]
7 9
b'\x03\xe8' 1000
```

একটিমাত্র সংখ্যার জন্য `to_bytes` ও `from_bytes`-ই যথেষ্ট।

### ৬. কপি না করে দেখা: memoryview

১০০ MB ডেটার টুকরো কাটলে (`data[10:]`) নতুন কপি তৈরি হয়। `memoryview` হলো ডেটার উপর একটি **জানালা**: দেখায়, কপি করে না।

```python
data = bytearray(b"HEAD" + b"." * 6)
window = memoryview(data)[4:]

window[0] = ord("X")
print(data, len(window))
print(window.obj is data)
```

```text [আউটপুট]
bytearray(b'HEADX.....') 6
True
```

জানালা দিয়ে বদলালে আসলটিই বদলেছে। বড় ফাইল বা ভিডিও ছাড়া সাধারণত লাগবে না।

### ৭. Binary-কে লেখার ভেতরে পাঠানো: base64

JSON-এ bytes রাখা যায় না। তাই ৬৪টি নিরাপদ অক্ষরে লিখে নেওয়া হয়:

```python
import base64

packed = base64.b64encode(b"\x00\xffdata").decode("ascii")
print(packed, base64.b64decode(packed))
```

```text [আউটপুট]
AP9kYXRh b'\x00\xffdata'
```

আকার প্রায় এক-তৃতীয়াংশ বাড়ে। আর মনে রাখুন, base64 **গোপন করা নয়**, যে কেউ উল্টো করে পড়তে পারে।

## বলুন তো, আউটপুট কী?

```python
data = "আম".encode("utf-8")
print(len(data))
print(b"5" == "5")
print(b"abc"[0] == b"a")
```

::: details উত্তর দেখুন
```text [আউটপুট]
6
False
False
```
দুটি চিহ্ন, প্রতিটি ৩ byte। `bytes` আর `str` কখনো সমান নয়, error-ও আসে না, তাই ভুলটি চুপচাপ থেকে যায়। আর `b"abc"[0]` হলো সংখ্যা ৯৭, `b"a"` নয়।
:::

## সাধারণ ভুল

**১. ভুল কোডবই দিয়ে খোলা।**

```python
data = "চা".encode("utf-8")
print(repr(data.decode("latin-1")))

try:
    b"\xff\xfe".decode("utf-8")
except UnicodeDecodeError as error:
    print(error.reason)
```

```text [আউটপুট]
'à¦\x9aà¦¾'
invalid start byte
```

প্রথমটিতে error নেই, শুধু হিজিবিজি। তাই encoding আন্দাজ করবেন না, জেনে নিন।

**২. `str(data)` দিয়ে লেখা বানানো।** `str(b"hi")` দেয় `"b'hi'"`, উদ্ধৃতি চিহ্নসহ! `data.decode("utf-8")` লিখুন।

**৩. ছবি `"r"` দিয়ে খোলা।** ছবি, অডিও, PDF সবসময় `"rb"` ও `"wb"`।

**৪. `errors="ignore"` দিয়ে error চাপা দেওয়া।** অক্ষর চুপচাপ হারিয়ে যায়।

## পাঁচ লাইনে সারাংশ

1. `str` মানুষের জন্য, `bytes` যন্ত্রের জন্য।
2. যাওয়ার সময় `encode`, আসার সময় `decode`, দুই পাশে একই encoding।
3. একটি ঘর সংখ্যা, টুকরো `bytes`।
4. বদলাতে `bytearray`, কপি এড়াতে `memoryview`।
5. নির্দিষ্ট মাপের ঘরে `struct`, শুরুতে `<` বা `>` দিয়ে।

## নিজেকে যাচাই করুন

**১. একটি SMS-এ ১৪০ byte ধরে। শুধু `len(text)` দেখে সিদ্ধান্ত নেওয়া ভুল কেন?**

::: details উত্তর
`len(text)` গোনে অক্ষর-চিহ্ন, byte নয়। বাংলায় একটি চিহ্নে একাধিক byte লাগে। যে encoding-এ পাঠাবেন, সেটিতে `encode` করে তারপর গুনুন।
:::

**২. API-র JSON উত্তরে ছবি পাঠাতে হবে। কী করবেন?**

::: details উত্তর
base64 করে string হিসেবে দেওয়া যায়, তবে আকার বাড়ে। বড় ছবিতে JSON-এ শুধু ছবির link দেওয়া ভালো।
:::

## হাতে-কলমে

একটি PNG ফাইলের চওড়া ও লম্বা বের করুন, কোনো লাইব্রেরি ছাড়া। সংখ্যা দুটি থাকে ১৬ নম্বর byte থেকে, পরপর দুটি ৪ byte-এর পূর্ণ সংখ্যা, বড় অংশ আগে।

::: details সমাধান
```python
def png_size(data):
    if not data.startswith(PNG):
        raise ValueError("PNG নয়")
    return struct.unpack(">II", data[16:24])

sample = PNG + b"\x00\x00\x00\rIHDR" + struct.pack(">II", 1200, 630)
print(png_size(sample))
```

```text [আউটপুট]
(1200, 630)
```
আপনার কম্পিউটারের একটি আসল ছবি দিয়েও দেখুন: `png_size(Path("photo.png").read_bytes())`।
:::

## রিভিশন

- চিঠি, সংকেত আর কোডবই কোনটি কী?
- `b"abc"[0]` কেন `b"a"` নয়?
- `struct`-এ শুরুর `<` না দিলে কী বিপদ?
