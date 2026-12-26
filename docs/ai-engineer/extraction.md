# ১২. লেখা থেকে তথ্য তোলা

> **এই অধ্যায় শেষে পারবেন:** অগোছালো লেখা থেকে তথ্য তুলে, প্রতিটি তথ্য সত্যিই লেখায় আছে কি না code দিয়ে মিলিয়ে নিতে।
>
> **আগে জানা দরকার:** [Structured output](./structured-output)

## গল্প দিয়ে শুরু

করিমের কাজ: supplier-দের ৪০০টি message থেকে দাম তুলে টেবিলে বসানো। Model দুই মিনিটে শেষ করল। টেবিল চমৎকার।

রিনা একটি সারি দেখে থামলেন। "চিনি ১৩০? রহিম তো দাম **লেখেইনি**, শুধু লিখেছে 'আগের দামেই'।" Model খালি ঘর দেখে মানানসই একটি সংখ্যা বসিয়েছে। বাকি ৩৯৯টির কয়টিতে এমন, কে জানে?

## সহজ করে ভাবুন: পাতা নম্বরসহ নোট

ভালো ছাত্র নোটে লেখে "দাম ১৩০ (পাতা ৭)"। শিক্ষক পাতা ৭ খুলে মিলিয়ে নেন। আমরাও তাই চাইব: প্রতিটি তথ্যের সঙ্গে **লেখার হুবহু অংশ**। তারপর মিলিয়ে দেখবে code, কারণ "এই অংশটুকু কি লেখায় আছে?" প্রশ্নের জন্য model লাগে না।

## কোডে দেখি

### ১. তথ্য আর প্রমাণ একসাথে

```python
from pydantic import BaseModel, Field
from llm import MODEL, client

class Price(BaseModel):
    sentence: str = Field(description="The full sentence that shows the price, copied exactly")
    product: str
    taka: int | None = Field(description="Price in taka if a number is written, else null")
    unit: str | None

class Prices(BaseModel):
    prices: list[Price]

def extract(text):
    reply = client.chat.completions.parse(
        model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Prices,
        messages=[{"role": "system", "content": "List every product and its price from this supplier message. Never guess a price."},
                  {"role": "user", "content": text}])
    return reply.choices[0].message.parsed.prices

message = "Salam bhai. Sugar now 135 per kg. Milk 90 a litre if you take 20. Tea leaves same price as before."
rows = extract(message)
for row in rows:
    print(row)
```

```text [নমুনা আউটপুট]
sentence='Sugar' product='Sugar' taka=135 unit='per kg'
sentence='Milk' product='Milk' taka=90 unit='a litre if you take 20'
```

### ২. Code দিয়ে মেলানো

```python
import re

def plain(text):
    return re.sub(r"\s+", " ", text.lower()).strip(" .")

def check(row, source):
    if plain(row.sentence) not in plain(source):
        return "sentence is not in the message"
    if row.taka is not None and str(row.taka) not in re.findall(r"\d+", row.sentence):
        return "number is not in the sentence"
    return "ok"

for row in rows:
    print(f"{check(row, message):30} {row.product}: {row.taka}")

invented = Price(sentence="Tea leaves same price as before", product="tea leaves", taka=400, unit="kg")
print(f"{check(invented, message):30} {invented.product}: {invented.taka}")
```

```text [নমুনা আউটপুট]
ok                             Sugar: 135
ok                             Milk: 90
number is not in the sentence  tea leaves: 400
```

বানানো ৪০০ ধরা পড়ল, কোনো model ছাড়াই। এই পরীক্ষা প্রতিটি সারিতে, প্রতিবার, ফ্রি চলে।

### ৩. তিন ঝুড়ি

সব মানুষ দেখবেন না, আবার কেউ দেখবেন না, তা-ও নয়:

```python
def basket(row, source, usual):
    problem = check(row, source)
    if problem != "ok":
        return "person", problem
    if row.taka is None:
        return "person", "no price written"
    old = usual.get(row.product.lower())
    if old and abs(row.taka - old) / old > 0.3:
        return "person", f"was {old}, now {row.taka}"
    return "automatic", ""

USUAL = {"sugar": 130, "milk": 45}
tests = [
    Price(sentence="Sugar now 135 per kg", product="Sugar", taka=135, unit="kg"),
    Price(sentence="Milk 90 a litre", product="Milk", taka=90, unit="litre"),
    Price(sentence="Tea leaves same price as before", product="tea leaves", taka=None, unit=None),
]
for row in tests:
    print(row.product, basket(row, message, USUAL))
```

```text [আউটপুট]
Sugar ('automatic', '')
Milk ('person', 'was 45, now 90')
tea leaves ('person', 'no price written')
```

দুধের দাম দ্বিগুণ: হয়তো সত্যি, হয়তো ভুল পড়া। যন্ত্র জানে না, তাই রিনাকে দেখায়। বাকি ৯০% রিনার ছোঁয়াই লাগে না।

::: tip "তুমি কতটা নিশ্চিত, ০ থেকে ১?"
Model-কে জিজ্ঞেস করলে সংখ্যা দেবে, প্রায়ই ০.৯-এর ওপরে, ভুল হলেও। নিজের যাচাই (উদ্ধৃতি, আগের দাম, যোগফল মেলে কি না) অনেক ভালো সংকেত।
:::

### ৪. লম্বা লেখা

৫০ পাতার লেখায় একবারে সব চাইলে মাঝের কিছু বাদ পড়ে। ভাগ করে তুলুন, তারপর একই জিনিস দুবার এলে মেশান:

```python
def merge(batches):
    best = {}
    for batch in batches:
        for product, taka in batch:
            best.setdefault(product.lower(), set()).add(taka)
    return {p: v.pop() if len(v) == 1 else f"conflict {sorted(v)}" for p, v in best.items()}

print(merge([[("Sugar", 135), ("Milk", 90)], [("sugar", 135), ("Milk", 95)]]))
```

```text [আউটপুট]
{'sugar': 135, 'milk': 'conflict [90, 95]'}
```

দুই জায়গায় দুই দাম হলে চুপচাপ শেষেরটি নেবেন না, **দেখান**।

## কতটা ভালো হলো

দুটি আলাদা প্রশ্ন, দুটি আলাদা সংখ্যা:

```python
def score(found, truth):
    right = len(found & truth)
    return f"precision {right / len(found):.2f}, recall {right / len(truth):.2f}"

truth = {("sugar", 135), ("milk", 90), ("flour", 60), ("eggs", 12)}
print("careful:", score({("sugar", 135), ("milk", 90)}, truth))
print("greedy: ", score({("sugar", 135), ("milk", 90), ("flour", 60), ("eggs", 12), ("tea", 400), ("salt", 40)}, truth))
```

```text [আউটপুট]
careful: precision 1.00, recall 0.50
greedy:  precision 0.67, recall 1.00
```

**Precision:** যা তুলেছি তার কতটা ঠিক। **Recall:** যা ছিল তার কতটা তুলেছি। কোনটি বেশি দরকার, কাজ বলবে: টাকা পাঠাতে precision, রোগের ইতিহাস খুঁজতে recall।

## বলুন তো, ধরা পড়বে?

লেখায় আছে "Sugar 135, but from Sunday 150"। Model দিল `sentence="Sugar 135"`, `taka=135`। আমাদের `check` কী বলবে?

::: details উত্তর দেখুন
`ok`। উদ্ধৃতি আছে, সংখ্যাও আছে, তবু অর্থ অর্ধেক। যাচাই **বানানো** ধরে, **ভুল বোঝা** ধরে না। সেটির জন্য আসল উদাহরণে eval আর মাঝে মাঝে মানুষের চোখ।
:::

## সাধারণ ভুল

**১. "Never guess" লিখেই নিশ্চিন্ত।** ঘর বাধ্যতামূলক হলে আন্দাজ আসবেই।

**২. Model দিয়ে যোগফল।** সংখ্যা তুলুক model, যোগ করুক `sum`।

**৩. Regex-এ হয় এমন কাজে LLM।** একই গড়নের ১০,০০০ লাইনে regex দ্রুত, ফ্রি আর নির্ভুল।

## পাঁচ লাইনে সারাংশ

1. প্রতিটি তথ্যের সঙ্গে হুবহু উদ্ধৃতি চান।
2. উদ্ধৃতি লেখায় আছে কি না, code দেখবে।
3. সন্দেহ হলে মানুষের ঝুড়ি, বাকিটা নিজে নিজে।
4. দ্বন্দ্ব লুকাবেন না।
5. Precision আর recall আলাদা মাপুন।

## নিজেকে যাচাই করুন

**১. বাংলা সংখ্যা "১৩৫" লেখা থাকলে `check` কী করবে?**

::: details উত্তর
Python-এর `\d` বাংলা অঙ্কও ধরে, কিন্তু `"135" == "১৩৫"` নয়, তাই ঠিক সারিও বাতিল হবে। আগে বাংলা অঙ্ক ইংরেজিতে বদলে নিন।
:::

**২. মানুষের ঝুড়িতে ৭০% যাচ্ছে। কী করবেন?**

::: details উত্তর
কারণ ধরে গুনুন। একটি নিয়ম হয়তো বেশি কড়া, বা এক supplier-এর লেখার ধরন model বোঝে না। সবচেয়ে বড় কারণটি আগে।
:::

## হাতে-কলমে

`same_digits(text)` লিখে বাংলা অঙ্ক ইংরেজিতে আনুন, আর `check`-কে সেটি দিয়ে চালান।

::: details সমাধান
```python
def same_digits(text):
    return text.translate(str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789"))

row = Price(sentence="চিনি ১৩৫ টাকা", product="sugar", taka=135, unit="kg")
print(check(row, "আজ চিনি ১৩৫ টাকা কেজি"))
row.sentence = same_digits(row.sentence)
print(check(row, same_digits("আজ চিনি ১৩৫ টাকা কেজি")))
```

```text [আউটপুট]
number is not in the sentence
ok
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- উদ্ধৃতি চাওয়ার লাভ কী, সীমা কী?
- তিন ঝুড়ির নিয়ম কীভাবে ঠিক করবেন?
- Precision আর recall-এর তফাত?
