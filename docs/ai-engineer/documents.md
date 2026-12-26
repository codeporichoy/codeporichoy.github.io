# ১৯. PDF, টেবিল ও নোংরা document

> **এই অধ্যায় শেষে পারবেন:** আসল অফিসের PDF আর web page থেকে পরিষ্কার লেখা বের করতে, আর কোন পাতাগুলো পড়াই যায়নি তা ধরতে।
>
> **আগে জানা দরকার:** [Chunking](./chunking)

## গল্প দিয়ে শুরু

করিম ২০০টি PDF ঢোকালেন, কোনো error নেই। এক মাস পরে ধরা পড়ল, ৪০টি PDF থেকে বেরিয়েছে **শূন্য অক্ষর**। সেগুলো scan করা ছবি। Bot এতদিন ভদ্রভাবে বলে গেছে, "এ বিষয়ে তথ্য নেই।"

RAG-এর সবচেয়ে বড় ভুলগুলো হয় সবার আগে, এই ধাপে, আর চুপচাপ।

## সহজ করে ভাবুন

PDF আসলে লেখার ফাইল নয়, **ছাপার নির্দেশ**: "এই অক্ষরটি এই জায়গায় বসাও।" অনুচ্ছেদ, টেবিল, শিরোনাম, এসব আমাদের চোখ বানিয়ে নেয়। তাই PDF থেকে লেখা বের করা মানে ছাপা পাতা দেখে আন্দাজ করা।

## কোডে দেখি

### ১. নিজে একটি PDF বানিয়ে পড়া

(`pip install pypdf reportlab`) পাতা তিনটি: লেখা, টেবিল, আর একটি "scan"।

```python
from pypdf import PdfReader
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

page = canvas.Canvas("rules.pdf", pagesize=A4)

def header_and_footer(number):
    page.drawString(50, 810, "Rina's Tea Stall - internal")
    page.drawString(280, 30, f"Page {number}")

header_and_footer(1)
for n, line in enumerate(["Refunds", "Cake can be returned within 7 days. Opened tea can-", "not be returned."]):
    page.drawString(50, 760 - n * 18, line)
page.showPage()

header_and_footer(2)
for n, row in enumerate([("Item", "Price", "Stock"), ("Chocolate cake", "120", "15"), ("Samosa", "10", "80")]):
    for x, cell in zip((50, 200, 300), row):
        page.drawString(x, 760 - n * 18, cell)
page.showPage()

page.rect(50, 400, 300, 200)          # a picture, no letters
page.showPage()
page.save()

pages = [p.extract_text() for p in PdfReader("rules.pdf").pages]
for number, text in enumerate(pages, 1):
    print(f"[{number}]", repr(text))
```

```text [আউটপুট]
[1] "Rina's Tea Stall - internal\nPage 1\nRefunds\nCake can be returned within 7 days. Opened tea can-\nnot be returned."
[2] "Rina's Tea Stall - internal\nPage 2\nItem Price Stock\nChocolate cake 120 15\nSamosa 10 80"
[3] ''
```

তিনটি সমস্যা একসাথে: প্রতি পাতায় একই header-footer, লাইনের শেষে ভাঙা শব্দ (`can-` / `not`), আর তৃতীয় পাতা **খালি**, কোনো error ছাড়াই।

### ২. পরিষ্কার করা

```python
import re
from collections import Counter

def clean(pages):
    def shape(line):
        return re.sub(r"\d+", "#", line.strip())
    seen = Counter(shape(line) for text in pages for line in set(text.splitlines()))
    repeated = {line for line, count in seen.items() if count >= 2 and line}
    result = []
    for text in pages:
        kept = "\n".join(line for line in text.splitlines() if shape(line) not in repeated)
        result.append(re.sub(r"(\w)-\n(\w)", r"\1\2", kept).strip())
    return result

for number, text in enumerate(clean(pages), 1):
    print(f"[{number}]", repr(text))
```

```text [আউটপুট]
[1] 'Refunds\nCake can be returned within 7 days. Opened tea cannot be returned.'
[2] 'Item Price Stock\nChocolate cake 120 15\nSamosa 10 80'
[3] ''
```

"can-not" জোড়া লেগেছে। না লাগলে "Opened tea can" দিয়ে শেষ হওয়া টুকরোটি উল্টো অর্থ দিত।

### ৩. পাহারাদার: কতটা পড়া গেল

```python
def report(name, pages, least=20):
    empty = [n for n, text in enumerate(pages, 1) if len(text.strip()) < least]
    strange = [n for n, text in enumerate(pages, 1) if text and sum(c == "\ufffd" or "\ue000" <= c <= "\uf8ff" for c in text) / len(text) > 0.02]
    return {"file": name, "pages": len(pages), "almost empty": empty, "broken letters": strange, "ok": not empty and not strange}

print(report("rules.pdf", clean(pages)))
```

```text [আউটপুট]
{'file': 'rules.pdf', 'pages': 3, 'almost empty': [3], 'broken letters': [], 'ok': False}
```

`ok` না হলে index-এ ঢোকাবেন না, একটি তালিকায় দিন যেটি কেউ দেখেন। এই ছয় লাইন থাকলে করিমের এক মাস বাঁচত।

::: warning বাংলা PDF
পুরোনো বাংলা PDF-এ (Bijoy ধরনের font) চোখে "আমি" দেখা গেলেও ভেতরে থাকে `Avwg`-র মতো অক্ষর। আবার Unicode PDF-এও যুক্তাক্ষর আর কার উল্টে যেতে পারে। বের করা লেখা **নিজে পড়ে** দেখুন। ভাঙা হলে converter বা OCR লাগবে।
:::

### ৪. Scan আর জটিল পাতা

| উপায় | কখন | সাবধান |
| --- | --- | --- |
| `pypdf`-এর মতো library | ভেতরে আসল লেখা আছে | টেবিল, দুই কলাম গুলিয়ে যায় |
| OCR (Tesseract, PaddleOCR) | Scan, সোজা পাতা | হাতের লেখা, বাঁকা ছবি |
| Layout বোঝা tool (Docling, Unstructured) | টেবিল, কলাম, শিরোনাম | ধীর, মাঝে মাঝে ভুল |
| ছবি বোঝা LLM ([অধ্যায় ৪৩](./multimodal)) | জটিল ফর্ম, chart, নোংরা scan | দাম, আর **বানিয়ে বলতে পারে** |

সস্তাটি দিয়ে শুরু, `report` যেগুলোকে `ok` বলেনি শুধু সেগুলো দামিটিতে।

### ৫. Web page

```python
from html.parser import HTMLParser

class Text(HTMLParser):
    SKIP, NEW_LINE = {"script", "style", "nav", "footer"}, {"p", "li", "h1", "h2", "tr", "br"}
    def __init__(self):
        super().__init__()
        self.out, self.hidden = [], 0
    def handle_starttag(self, tag, attrs):
        self.hidden += tag in self.SKIP
        if tag in ("h1", "h2"): self.out.append("\n# ")
        elif tag in self.NEW_LINE: self.out.append("\n")
    def handle_endtag(self, tag):
        self.hidden -= tag in self.SKIP
    def handle_data(self, data):
        if not self.hidden: self.out.append(data)

def html_to_text(html):
    reader = Text()
    reader.feed(html)
    return "\n".join(line.strip() for line in "".join(reader.out).splitlines() if line.strip())

print(html_to_text("<nav>Home | Login</nav><h1>Hours</h1><p>Open <b>7 to 9</b>.</p><script>track()</script><ul><li>Friday closed</li></ul><footer>2026</footer>"))
```

```text [আউটপুট]
# Hours
Open 7 to 9.
Friday closed
```

শিরোনামগুলো `#` হয়ে থাকল, তাই [আগের অধ্যায়ের](./chunking) `by_headings` সোজা কাজ করবে। আসল কাজে `trafilatura`-র মতো library নিন। আর লুকানো লেখাও বেরিয়ে আসে, যেটি আক্রমণের একটি পথ ([অধ্যায় ৩৯](./prompt-injection))।

## বলুন তো, কোনটি আগে সারাবেন?

২০০ PDF: ৪০টি scan, ১০টিতে টেবিল ভাঙা, ৩টিতে password। গ্রাহকের ৭০% প্রশ্ন দাম নিয়ে, আর দাম আছে টেবিলে।

::: details উত্তর দেখুন
টেবিলের ১০টি। সংখ্যায় কম, কিন্তু প্রশ্নের বেশিরভাগ সেখানে। Document গুনবেন না, **প্রশ্ন** গুনুন।
:::

## সাধারণ ভুল

**১. "Error আসেনি" মানেই "পড়া গেছে"।** অক্ষর গুনুন।

**২. একই document-এর পাঁচ version।** নিয়ম-final, নিয়ম-final2। কোনটি চলতি, জেনে শুধু সেটি।

**৩. অনুমতির তথ্য ফেলে আসা।** Drive-এ যিনি দেখতে পান না, bot-এর মাধ্যমে পেয়ে গেলেন। অনুমতিও সঙ্গে তুলুন।

## পাঁচ লাইনে সারাংশ

1. PDF ছাপার নির্দেশ, লেখার ফাইল নয়।
2. Header, footer আর ভাঙা শব্দ সারান।
3. খালি আর ভাঙা পাতা গুনে জানান।
4. সস্তা উপায় আগে, দামি শুধু বাকিগুলোয়।
5. কোনটি আগে, ঠিক করবে গ্রাহকের প্রশ্ন।

## নিজেকে যাচাই করুন

**১. দুই কলামের PDF-এ সমস্যা কী?**

::: details উত্তর
লেখা আড়াআড়ি পড়লে বাম কলামের আধা লাইন আর ডান কলামের আধা লাইন জুড়ে যায়। Layout বোঝা tool লাগবে।
:::

**২. LLM দিয়ে PDF পড়ালে কী যাচাই করবেন?**

::: details উত্তর
সংখ্যাগুলো। যোগফল মেলে কি না, আর OCR-এর লেখার সঙ্গে তুলনা। Model অস্পষ্ট সংখ্যাকে "মানানসই" সংখ্যায় বদলে দিতে পারে।
:::

## হাতে-কলমে

একই document দুবার ঢুকলে ধরুন: ফাঁকা আর ছোট-বড় অক্ষর বাদ দিয়ে hash।

::: details সমাধান
```python
import hashlib

def fingerprint(text):
    return hashlib.sha256(re.sub(r"\s+", " ", text.lower()).strip().encode()).hexdigest()[:10]

files = {"rules.pdf": "Cake: 7 days.", "rules-copy.pdf": "cake:  7 days.\n", "rules-new.pdf": "Cake: 10 days."}
seen = {}
for name, text in files.items():
    first = seen.setdefault(fingerprint(text), name)
    print(name, "->", "keep" if first == name else f"same as {first}")
```

```text [আউটপুট]
rules.pdf -> keep
rules-copy.pdf -> same as rules.pdf
rules-new.pdf -> keep
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- PDF থেকে লেখা বের করা কেন কঠিন?
- কোন তিনটি জিনিস প্রতিবার দেখবেন?
- Scan পেলে কী করবেন?
