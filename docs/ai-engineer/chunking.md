# ১৮. Chunking: লেখা টুকরো করা

> **এই অধ্যায় শেষে পারবেন:** লম্বা document এমনভাবে ভাগ করতে, যাতে প্রতিটি টুকরো একা পড়েও অর্থ বোঝা যায়।
>
> **আগে জানা দরকার:** [Vector search](./vector-search)

## গল্প দিয়ে শুরু

করিম ৩০ পাতার নিয়মের বই ঠিক ৫০০ অক্ষর পরপর কাটলেন। Bot বলল, "হ্যাঁ, খোলা চা ফেরত দেওয়া যায়।"

বইয়ে ছিল: "খোলা চা ফেরত দেওয়া যায় | না।" কাটা পড়েছিল ঠিক "যায়" আর "না"-এর মাঝখানে।

## সহজ করে ভাবুন: নোটের card

পরীক্ষার আগে বই থেকে card বানান। এক card-এ এক বিষয়, ওপরে শিরোনাম। আধখানা বাক্যের card কাজে লাগে না, আবার পুরো অধ্যায় এক card-এ লিখলে সেটি আর card নয়।

ভালো টুকরোর পরীক্ষা একটাই: **অচেনা কাউকে শুধু এই card-টি দিলে তিনি বুঝবেন কি?**

## কোডে দেখি

### ১. একই লেখা, তিন ভাবে কাটা

```python
BOOK = """# Refunds
Cake can be returned within 7 days. Bring the receipt.
Opened tea cannot be returned. Money comes back in 3 days.

# Delivery
Delivery is free above 500 taka. It takes 45 minutes inside Dhaka.
Outside Dhaka we do not deliver. This also applies to birthday cakes.
"""

def by_letters(text, size):
    return [text[i:i + size] for i in range(0, len(text), size)]

for piece in by_letters(BOOK, 90)[:3]:
    print(repr(piece))
```

```text [আউটপুট]
'# Refunds\nCake can be returned within 7 days. Bring the receipt.\nOpened tea cannot be retu'
'rned. Money comes back in 3 days.\n\n# Delivery\nDelivery is free above 500 taka. It takes 45'
' minutes inside Dhaka.\nOutside Dhaka we do not deliver. This also applies to birthday cake'
```

বাক্যের মাঝখানে, শব্দেরও মাঝখানে। এবার বাক্য ধরে:

```python
import re

def sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.?!।])\s+", text.strip()) if s.strip()]

def by_sentences(text, most_words, overlap=0):
    pieces, now = [], []
    for sentence in sentences(text):
        if now and sum(len(s.split()) for s in now) + len(sentence.split()) > most_words:
            pieces.append(" ".join(now))
            now = now[-overlap:] if overlap else []
        now.append(sentence)
    return pieces + [" ".join(now)]

for piece in by_sentences(BOOK.replace("# ", "").replace("\n", " "), most_words=16, overlap=1):
    print("-", piece)
```

```text [আউটপুট]
- Refunds Cake can be returned within 7 days. Bring the receipt. Opened tea cannot be returned.
- Opened tea cannot be returned. Money comes back in 3 days.
- Money comes back in 3 days. Delivery Delivery is free above 500 taka.
- Delivery Delivery is free above 500 taka. It takes 45 minutes inside Dhaka.
- It takes 45 minutes inside Dhaka. Outside Dhaka we do not deliver.
- Outside Dhaka we do not deliver. This also applies to birthday cakes.
```

`overlap` মানে আগের টুকরোর শেষ বাক্যটি পরেরটিতেও। সীমানার কাছের অর্থ তাতে বাঁচে। তবু দেখুন, এক টুকরোয় ফেরত আর delivery মিশে গেছে।

### ২. শিরোনাম ধরে, শিরোনামসহ

লেখক নিজেই লেখাটি ভাগ করে রেখেছেন। সেটি ব্যবহার করুন:

```python
def by_headings(text, book, most_words=20):
    pieces = []
    for part in re.split(r"^# ", text, flags=re.M)[1:]:
        title, body = part.split("\n", 1)
        for n, piece in enumerate(by_sentences(body.replace("\n", " "), most_words)):
            pieces.append({"id": f"{title.lower()}-{n}", "text": f"{book} > {title}: {piece}"})
    return pieces

for piece in by_headings(BOOK, "Shop rules"):
    print(piece)
```

```text [আউটপুট]
{'id': 'refunds-0', 'text': 'Shop rules > Refunds: Cake can be returned within 7 days. Bring the receipt. Opened tea cannot be returned.'}
{'id': 'refunds-1', 'text': 'Shop rules > Refunds: Money comes back in 3 days.'}
{'id': 'delivery-0', 'text': 'Shop rules > Delivery: Delivery is free above 500 taka. It takes 45 minutes inside Dhaka. Outside Dhaka we do not deliver.'}
{'id': 'delivery-1', 'text': 'Shop rules > Delivery: This also applies to birthday cakes.'}
```

`Shop rules > Delivery:` কয়েকটি শব্দ মাত্র, কিন্তু "Outside Dhaka we do not deliver"-এর টুকরো এখন একা দাঁড়াতে পারে।

### ৩. লাভ হলো কি না, মেপে

```python
import numpy as np
from llm import embed

QUESTIONS = [("Can I return an opened box of tea?", "Opened tea cannot"), ("Will you bring a birthday cake to Sylhet?", "Outside Dhaka"), ("How fast do I get the money?", "3 days"), ("Is delivery free for 600 taka?", "500 taka")]

def finds(pieces):
    table, missed = np.array(embed(pieces)), []
    for question, needed in QUESTIONS:
        best = pieces[int((table @ np.array(embed([question], query=True)[0])).argmax())]
        if needed not in best:
            missed.append(question)
    return f"{len(QUESTIONS) - len(missed)}/{len(QUESTIONS)}, missed: {missed}"

print("60 letters:", finds(by_letters(BOOK, 60)))
print("sentences: ", finds(by_sentences(BOOK, 12)))
print("headings:  ", finds([p["text"] for p in by_headings(BOOK, "Shop rules")]))
```

```text [নমুনা আউটপুট]
60 letters: 2/4, missed: ['Will you bring a birthday cake to Sylhet?', 'How fast do I get the money?']
sentences:  2/4, missed: ['Will you bring a birthday cake to Sylhet?', 'How fast do I get the money?']
headings:   3/4, missed: ['Will you bring a birthday cake to Sylhet?']
```

::: tip এই পরীক্ষাটি রেখে দিন
Chunking নিয়ে তর্কের শেষ নেই। নিজের ৩০টি প্রশ্নে এই `finds` চালালে তর্ক থেমে যায়।
:::

## কত বড়?

| ছোট টুকরো | বড় টুকরো |
| --- | --- |
| খোঁজা নিখুঁত | প্রেক্ষাপট বেশি |
| একা পড়ে অর্থ নাও থাকতে পারে | কয়েকটি বিষয় মিশে vector ঝাপসা |

শুরুর জন্য ২০০ থেকে ৫০০ token, শিরোনাম ধরে। FAQ হলে এক প্রশ্ন-উত্তর এক টুকরো, আইন হলে এক ধারা, code হলে এক function।

### ছোট দিয়ে খোঁজা, বড় দিয়ে উত্তর

দুটোই পেতে পারেন: vector বানান ছোট টুকরোর, কিন্তু model-কে দিন তার **পুরো অংশটি** (parent):

```python
PARENTS = dict(part.split("\n", 1) for part in re.split(r"^# ", BOOK, flags=re.M)[1:])
small = [(sentence, title) for title, body in PARENTS.items() for sentence in sentences(body.replace("\n", " "))]
table = np.array(embed([s for s, _ in small]))

def parent_search(question):
    sentence, title = small[int((table @ np.array(embed([question], query=True)[0])).argmax())]
    return sentence, f"{title}: " + PARENTS[title].replace("\n", " ").strip()

hit, given = parent_search("birthday cake to Sylhet?")
print("matched:", hit)
print("given:  ", given)
```

```text [নমুনা আউটপুট]
matched: This also applies to birthday cakes.
given:   Delivery: Delivery is free above 500 taka. It takes 45 minutes inside Dhaka. Outside Dhaka we do not deliver. This also applies to birthday cakes.
```

"This also applies to birthday cakes": একা অর্থহীন, পুরো অংশসহ পরিষ্কার।

## বলুন তো, টেবিল কাটলে কী হয়?

একটি দামের টেবিল ৪০ সারির। টুকরো করার পরে দ্বিতীয় টুকরোয় আছে শুধু `CK-310 | 120 | 15`।

::: details উত্তর দেখুন
১২০ কী, ১৫ কী, কেউ জানে না। শিরোনামের সারিটি প্রতি টুকরোয় আবার বসান, বা প্রতি সারিকে বাক্য বানান: "Chocolate cake (CK-310): price 120 taka, stock 15" ([পরের অধ্যায়](./documents))।
:::

## সাধারণ ভুল

**১. সব document-এ এক নিয়ম।** Chat, আইন আর code আলাদা জিনিস।

**২. টুকরো চোখে না দেখা।** এলোমেলো ২০টি টুকরো পড়ুন। পাঁচ মিনিটেই অর্ধেক সমস্যা চোখে পড়বে।

**৩. উৎস হারানো।** প্রতি টুকরোয় document, শিরোনাম, পাতা নম্বর রাখুন, নাহলে উদ্ধৃতি দেবেন কীভাবে?

## পাঁচ লাইনে সারাংশ

1. ভালো টুকরো একা পড়ে বোঝা যায়।
2. অক্ষর গুনে নয়, শিরোনাম আর বাক্য ধরে।
3. শিরোনামটি টুকরোর গায়ে লিখে দিন।
4. ছোট দিয়ে খুঁজে বড়টি দেওয়া যায়।
5. আকার নিয়ে তর্ক নয়, মাপুন।

## নিজেকে যাচাই করুন

**১. Overlap ৫০% করলে ক্ষতি?**

::: details উত্তর
টুকরো প্রায় দ্বিগুণ, খরচও, আর ফলের প্রথম পাঁচটি প্রায় একই লেখা হয়ে জায়গা নষ্ট করে। ১০-১৫% দিয়ে শুরু, বা শিরোনাম ধরে কাটলে শূন্য।
:::

**২. Document মাত্র ৩ পাতার। Chunking লাগবে?**

::: details উত্তর
হয়তো না। পুরোটা prompt-এ দিন। সবচেয়ে ভালো RAG অনেক সময় RAG না করা।
:::

## হাতে-কলমে

একটি টেবিলকে বাক্যে বদলান: প্রতি সারি একটি টুকরো, ঘরের নামসহ।

::: details সমাধান
```python
def rows_to_text(table, name):
    head, _, *rows = [[cell.strip() for cell in line.strip("|").split("|")] for line in table.strip().splitlines()]
    return [f"{name}: " + ", ".join(f"{h} {c}" for h, c in zip(head, row)) for row in rows]

for line in rows_to_text("""| item | price | stock |
| --- | --- | --- |
| Chocolate cake | 120 taka | 15 |
| Samosa | 10 taka | 80 |""", "Shop prices"):
    print(line)
```

```text [আউটপুট]
Shop prices: item Chocolate cake, price 120 taka, stock 15
Shop prices: item Samosa, price 10 taka, stock 80
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ভালো টুকরোর পরীক্ষা কী?
- Parent কৌশলটি কীভাবে কাজ করে?
- টেবিল নিয়ে কী করবেন?
