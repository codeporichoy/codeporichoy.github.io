# ৪৩. ছবি বোঝা: multimodal

> **এই অধ্যায় শেষে পারবেন:** ছবি, scan আর screenshot model-কে দেখাতে, খরচ আন্দাজ করতে, আর কোথায় চোখ বুজে বিশ্বাস করা যাবে না জানতে।
>
> **আগে জানা দরকার:** [তথ্য তোলা](./extraction), [PDF ও টেবিল](./documents)

## গল্প দিয়ে শুরু

ভোলা কাকা প্রতিদিন বাজারের রসিদের ছবি তুলে পাঠান। মিতু দেখে দেখে খাতায় তোলেন, আধা ঘণ্টা। একদিন মিতু ছবিটি bot-কে দিলেন। দশ সেকেন্ডে পুরো তালিকা। দারুণ!

শুধু ৮৫০ টাকার জায়গায় ৩৫০।

## সহজ করে ভাবুন: দূর থেকে সাইনবোর্ড

ছবিকে model ছোট ছোট **চৌকো টুকরো**য় (patch) কেটে প্রতিটিকে token বানায়, ঠিক লেখার token-এর মতো। তাই:

- বড় ছবি মানে বেশি token, বেশি টাকা।
- ছবি ছোট করে ফেললে ছোট অক্ষর ঝাপসা, যেন দূর থেকে সাইনবোর্ড পড়া।
- সে "দেখে" আর "আন্দাজ" করে একসাথে। ঝাপসা সংখ্যায় আত্মবিশ্বাস নিয়েই ভুল বলে।

## কোডে দেখি

### ১. একটি রসিদ বানাই

```python
import base64, io
from PIL import Image, ImageDraw, ImageFont

LINES = ["RAHIM STORE", "24/12/2026", "Milk    5 x 90   450", "Sugar   2 x 135  270", "Tea     1 x 130  130", "TOTAL            850"]

def receipt(scale=1.0):
    picture = Image.new("RGB", (460, 270), "white")
    draw = ImageDraw.Draw(picture)
    font = ImageFont.load_default(size=24)
    for number, line in enumerate(LINES):
        draw.text((20, 15 + number * 40), line, fill="black", font=font)
    return picture.resize((round(460 * scale), round(270 * scale)))

def as_url(picture):
    box = io.BytesIO()
    picture.save(box, "PNG")
    return "data:image/png;base64," + base64.b64encode(box.getvalue()).decode()

picture = receipt()
print(picture.size, len(as_url(picture)), "letters as base64")
```

```text [নমুনা আউটপুট]
(460, 270) 19666 letters as base64
```

### ২. পড়তে দেওয়া, আর হিসাব মেলানো

```python
from pydantic import BaseModel
from llm import MODEL, client

class Line(BaseModel):
    item: str
    count: int
    each: int
    taka: int

class Receipt(BaseModel):
    shop: str
    lines: list[Line]
    total: int

def read(picture):
    reply = client.chat.completions.parse(model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Receipt,
        messages=[{"role": "user", "content": [
            {"type": "image_url", "image_url": {"url": as_url(picture)}},
            {"type": "text", "text": "Copy this receipt exactly. Do not correct or guess numbers."}]}])
    return reply.choices[0].message.parsed, reply.usage.prompt_tokens

def check(r):
    problems = [f"{x.item}: {x.count} x {x.each} is not {x.taka}" for x in r.lines if x.count * x.each != x.taka]
    if sum(x.taka for x in r.lines) != r.total:
        problems.append(f"lines give {sum(x.taka for x in r.lines)}, total says {r.total}")
    return problems or "numbers agree"

for scale in (1.0, 0.25):
    got, tokens = read(receipt(scale))
    print(f"scale {scale}, {tokens} tokens")
    for line in got.lines:
        print("   ", line)
    print("    total", got.total, "|", check(got))
```

```text [নমুনা আউটপুট]
scale 1.0, 143 tokens
    item='Milk' count=5 each=90 taka=450
    item='Sugar' count=2 each=135 taka=270
    item='Tea' count=1 each=130 taka=130
    total 850 | numbers agree
scale 0.25, 39 tokens
    item='MILK' count=1 each=500 taka=450
    item='SUGAR' count=2 each=135 taka=270
    item='TOMATO' count=1 each=100 taka=100
    total 850 | ['MILK: 1 x 500 is not 450', 'lines give 820, total says 850']
```

পুরো মাপে নিখুঁত। ছবিটি চার ভাগের এক ভাগ করতেই দুধের দাম ৫০০, আর Tea হয়ে গেল **TOMATO**! Model একবারও বলেনি "পড়তে পারছি না"। ধরেছে `check`।

`check`-ই আসল বীর। রসিদে সংখ্যাগুলো **একে অন্যের সাক্ষী**: গুণ মেলে, যোগ মেলে। না মিললে মানুষের কাছে। মিলে গেলেও খুব বড় অঙ্কে একবার চোখ বোলান।

### ৩. খরচ আন্দাজ

প্রতিটি provider-এর নিয়ম আলাদা। একটি চেনা ধরনের আন্দাজ, ৩২ pixel-এর এক টুকরোয় এক token:

```python
def tokens(width, height, patch=32, longest=None):
    if longest and max(width, height) > longest:
        shrink = longest / max(width, height)
        width, height = width * shrink, height * shrink
    return round(width / patch) * round(height / patch)

for name, size in {"phone photo": (4000, 3000), "same, longest side 1500": (1500, 1125), "small icon": (256, 256)}.items():
    print(f"{name:24} {tokens(*size):6,} tokens")
```

```text [আউটপুট]
phone photo              11,750 tokens
same, longest side 1500   1,645 tokens
small icon                   64 tokens
```

ফোনের ছবি সরাসরি পাঠানো মানে টাকা আর সময়, দুটোরই অপচয়। আগে সোজা করুন (EXIF অনুযায়ী ঘোরানো), বাড়তি অংশ ছাঁটুন, লম্বা দিকটি ১,৫০০ pixel-এর কাছে আনুন, তারপর **ছোট অক্ষর নিজে পড়তে পারছেন কি না** দেখুন।

## কোন কাজে কোন যন্ত্র

| কাজ | আগে ভাবুন |
| --- | --- |
| PDF-এ লেখা আছে (scan নয়) | [লেখা সরাসরি তুলুন](./documents), ছবি নয় |
| পরিষ্কার ছাপা, লাখ লাখ পাতা | OCR, সস্তা ও স্থির |
| টেবিল, form, হাতের লেখা, এলোমেলো রসিদ | Vision model |
| একই জিনিস গোনা, ঠিক মাপ | আলাদা ছবির model (detection), LLM নয় |
| একই রকম ছবি খোঁজা | Image embedding |

শব্দের জগৎ আলাদা: [Voice AI Engineer](/voice-ai-engineer/)।

## ছবিও অচেনা লেখা

ছবির ভেতরেও আদেশ লেখা থাকতে পারে, চোখে-প্রায়-না-পড়া হালকা ধূসরে। [Prompt injection](./prompt-injection)-এর সব নিয়ম এখানেও চলে। আর ছবিতে থাকে মানুষের মুখ, NID, পেছনের ঠিকানা। দরকারি অংশটুকু রেখে বাকি ছেঁটে তবেই পাঠান।

## বলুন তো, বিশ্বাস করবেন?

Model কে দেখানো হলো ৪৭টি বিস্কুটের ছবি। "কয়টি?" উত্তর: "৫০টি"।

::: details উত্তর দেখুন
না। বেশি জিনিস গোনা, ঠিক দূরত্ব, ঘড়ির কাঁটা, কোনটি বাঁয়ে: এসবে vision model প্রায়ই ভুল করে, আর গোল সংখ্যা বলে। গোনার জন্য detection model, অথবা ছবি ভাগ করে ভাগে ভাগে।
:::

## সাধারণ ভুল

**১. এক ছবিতে ১০ পাতা।** প্রতি পাতা আলাদা, শেষে জোড়া।

**২. "পড়তে না পারলে?" না বলা।** পড়া না গেলে `null` দেওয়ার সুযোগ রাখুন ([অধ্যায় ১২](./extraction)), নাহলে বানাবে।

**৩. শুধু সুন্দর ছবি দিয়ে পরীক্ষা।** ভোলা কাকার ছবি বাঁকা, ছায়া পড়া, চায়ের দাগসহ। Eval set-এ সেগুলোই রাখুন।

## পাঁচ লাইনে সারাংশ

1. ছবি টুকরো হয়ে token হয়, মাপ মানেই দাম।
2. ছোট করলে সস্তা, কিন্তু ছোট অক্ষর হারায়।
3. সংখ্যাকে সংখ্যা দিয়ে মেলান।
4. লেখা তোলা গেলে ছবি পাঠাবেন না।
5. ছবিও অচেনা লেখা, গোপন তথ্যও।

## নিজেকে যাচাই করুন

**১. ১০০ পাতার scan করা চুক্তি থেকে একটি তারিখ চাই। সব পাতা model-কে?**

::: details উত্তর
না। আগে সস্তা OCR দিয়ে সব পাতার লেখা, তাতে খুঁজে ঠিক ১-২টি পাতা, তারপর শুধু সেগুলোর ছবি vision model-কে।
:::

**২. কীভাবে বুঝবেন ছবিটি পড়ার অযোগ্য?**

::: details উত্তর
আগেই code দিয়ে: মাপ খুব ছোট, খুব অন্ধকার বা ঝাপসা হলে গ্রাহককে বলুন "আবার তুলুন"। ভুল পড়ার চেয়ে দশ সেকেন্ডের একটি নতুন ছবি ভালো।
:::

## হাতে-কলমে

খুব ঝাপসা ছবি আগেই ধরুন: পাশাপাশি pixel-এর তফাত মেপে।

::: details সমাধান
```python
import numpy as np
from PIL import ImageFilter

def sharp(picture):
    grey = np.asarray(picture.convert("L"), dtype=float)
    return round(float(np.abs(np.diff(grey, axis=1)).mean()), 1)

clear = receipt()
for name, p in {"clear": clear, "a bit blurred": clear.filter(ImageFilter.GaussianBlur(2)), "very blurred": clear.filter(ImageFilter.GaussianBlur(8))}.items():
    print(f"{name:14} {sharp(p)}", "" if sharp(p) > 2 else "<- please take the photo again")
```

```text [আউটপুট]
clear          6.0 
a bit blurred  1.6 <- please take the photo again
very blurred   0.3 <- please take the photo again
```

সীমাটি (এখানে ২) নিজের আসল ছবি দেখে ঠিক করুন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ছবির দাম কীসের ওপর নির্ভর করে?
- রসিদের সংখ্যা কীভাবে "একে অন্যের সাক্ষী"?
- কোন তিনটি কাজে vision model-কে বিশ্বাস করবেন না?
