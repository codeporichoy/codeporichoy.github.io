# ৪৭. Project: চালান পড়ার যন্ত্র

> **এই অধ্যায় শেষে পারবেন:** এলোমেলো চালান থেকে নির্ভুল সারি বানাতে, যেখানে যন্ত্র নিশ্চিত হলে নিজে এগোয় আর না হলে মানুষকে ডাকে, আর **কতটা সময় বাঁচল** তা বলতে।
>
> **আগে জানা দরকার:** [তথ্য তোলা](./extraction), [Multimodal](./multimodal), [Eval set](./eval-sets)

## কী বানাচ্ছি

মাসে ৪০০ চালান। মিতু হাতে তোলেন, প্রতিটিতে ৩ মিনিট, মোট ২০ ঘণ্টা। লক্ষ্য ১০০% automation **নয়**। লক্ষ্য: সহজ ৮০% নিজে নিজে, আর বাকি ২০% মিতুর সামনে, সন্দেহের জায়গায় দাগ দিয়ে।

**১. পড়া** → **২. গুছিয়ে তোলা** → **৩. নিয়মে মেলানো** → **৪. নিশ্চিত হলে জমা, নাহলে মানুষ** → **৫. মানুষের সংশোধন থেকে শেখা**

## ১ ও ২. তোলা

```python
from pydantic import BaseModel, Field
from llm import MODEL, client

class Item(BaseModel):
    name: str
    count: float
    each: float
    total: float

class Invoice(BaseModel):
    supplier: str | None
    number: str | None = Field(description="invoice number exactly as written")
    date_text: str | None = Field(description="the whole date, exactly as written")
    items: list[Item]
    discount: float = Field(description="0 when there is none")
    grand_total: float | None

def extract(text):
    reply = client.chat.completions.parse(model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Invoice,
        messages=[{"role": "system", "content": "Copy the facts of one invoice. Never correct, calculate or guess: use null for anything that is not written."},
                  {"role": "user", "content": f"<invoice>\n{text}\n</invoice>"}])
    return reply.choices[0].message.parsed

INVOICES = {
"good": """RAHIM DAIRY        Invoice RD-881      Date 03/12/2026
Milk   20 L  @ 90    1800
Ghee    2 kg @ 1400  2800
Discount 100
TOTAL 4500""",
"wrong sum": """Karwan Bazar Sugar House, bill no 5512, 5-12-26
sugar 10kg x 135 = 1350
salt 4kg x 40 = 160
Total: 1610 taka""",
"no number": """Bhola Kaka brought from the market on 7 December 2026:
eggs 30 pieces, 12 each, 360
total 360""",
}
got = {name: extract(text) for name, text in INVOICES.items()}
for name, invoice in got.items():
    print(name, "->", invoice.supplier, "|", invoice.number, "|", invoice.date_text, "| total", invoice.grand_total, "| discount", invoice.discount)
    for item in invoice.items:
        print("     ", item)
```

```text [নমুনা আউটপুট]
good -> RAHIM DAIRY | RD-881 | 03/12/2026 | total 4500.0 | discount 100.0
      name='Milk' count=20.0 each=90.0 total=1800.0
      name='Ghee' count=2.0 each=1400.0 total=2800.0
wrong sum -> Karwan Bazar Sugar House | 5512 | 5-12-26 | total 1610.0 | discount 0.0
      name='sugar' count=10.0 each=135.0 total=1350.0
      name='salt' count=4.0 each=40.0 total=160.0
no number -> Bhola Kaka | None | 7 December 2026 | total 360.0 | discount 0.0
      name='eggs' count=30.0 each=12.0 total=360.0
```

একটি ছোট শিক্ষা, যা আমাদের দুবার চালিয়ে পেতে হয়েছে: তারিখের ঘরের নাম প্রথমে ছিল `day`, আর model শুধু "03" লিখত, যত বর্ণনাই দিই। নাম `date_text` করতেই পুরো তারিখ এলো। **ঘরের নামও prompt।** আর তারিখ বোঝার কাজটি নিচে, code-এ।

ছবি হলে `extract`-এ লেখার বদলে ছবি যাবে, [অধ্যায় ৪৩](./multimodal)-এর মতো। বাকি সব একই থাকে।

## ৩. নিয়মে মেলানো

Model-কে "তুমি কতটা নিশ্চিত?" জিজ্ঞেস করে লাভ কম, প্রায় সব সময় বলবে "৯৫%"। বরং **সংখ্যাগুলোকে জেরা করুন**:

```python
from datetime import date, datetime

SUPPLIERS = {"rahim dairy": {"milk": 90, "ghee": 1400}, "karwan bazar sugar house": {"sugar": 135}}
SEEN = {("rahim dairy", "RD-880")}

def read_day(text):
    """Day first, as people write it here."""
    for shape in ("%d/%m/%Y", "%d/%m/%y", "%d-%m-%Y", "%d-%m-%y", "%d %B %Y"):
        try:
            return datetime.strptime((text or "").strip(), shape).date()
        except ValueError:
            pass

def problems(v, today=date(2026, 12, 26)):
    found = []
    for item in v.items:
        if abs(item.count * item.each - item.total) > 0.5:
            found.append(f"{item.name}: {item.count} x {item.each} is not {item.total}")
    if v.grand_total is None:
        found.append("no total")
    elif abs(sum(i.total for i in v.items) - v.discount - v.grand_total) > 0.5:
        found.append(f"items give {sum(i.total for i in v.items) - v.discount:.0f}, paper says {v.grand_total:.0f}")
    name = (v.supplier or "").lower()
    if name not in SUPPLIERS:
        found.append(f"unknown supplier: {v.supplier}")
    if not v.number:
        found.append("no invoice number")
    elif (name, v.number) in SEEN:
        found.append("this invoice was already entered")
    day = read_day(v.date_text)
    if not day:
        found.append(f"no clear date: {v.date_text}")
    elif not 0 <= (today - day).days <= 90:
        found.append(f"strange date {day}")
    for item in v.items:
        usual = SUPPLIERS.get(name, {}).get(item.name.lower())
        if usual and abs(item.each - usual) / usual > 0.2:
            found.append(f"{item.name} costs {item.each}, usually {usual}")
    return found

for name, invoice in got.items():
    found = problems(invoice)
    print(f"{name:10} {'SAVE' if not found else 'ASK MITU'}", *found, sep="\n     " if found else " ")
```

```text [নমুনা আউটপুট]
good       SAVE
wrong sum  ASK MITU
     items give 1510, paper says 1610
no number  ASK MITU
     unknown supplier: Bhola Kaka
     no invoice number
```

দ্বিতীয়টিতে ভুলটি model-এর নয়, **দোকানির**: যোগে ১০০ টাকা বেশি। যন্ত্রটি প্রথম সপ্তাহেই নিজের খরচ তুলে ফেলল।

## ৪. কত ভালো?

ঘর ধরে মাপুন, আর সবচেয়ে জরুরি সংখ্যাটি হলো **চুপচাপ ভুল**: যন্ত্র নিশ্চিত হয়ে জমা দিল, অথচ ভুল।

```python
def score(rows):
    """rows: (saved by itself, really right)"""
    alone = [right for saved, right in rows if saved]
    return {"by itself": f"{len(alone) / len(rows):.0%}", "silent mistakes": f"{alone.count(False) / len(alone):.1%}",
            "hours saved a month": round(400 * len(alone) / len(rows) * 3 / 60, 1)}

careless = [(True, True)] * 188 + [(True, False)] * 12
careful = [(True, True)] * 163 + [(True, False)] * 1 + [(False, True)] * 25 + [(False, False)] * 11
print("saves everything:", score(careless))
print("with the rules:  ", score(careful))
```

```text [আউটপুট]
saves everything: {'by itself': '100%', 'silent mistakes': '6.0%', 'hours saved a month': 20.0}
with the rules:   {'by itself': '82%', 'silent mistakes': '0.6%', 'hours saved a month': 16.4}
```

"১০০% automation" শুনতে ভালো, কিন্তু প্রতি ১৭টিতে একটি চুপচাপ ভুল মানে মিতুকে আবার **সবগুলো** দেখতে হবে। ৮২% automation আর প্রায়-শূন্য ভুলই আসলে সময় বাঁচায়।

## ৫. মিতুর পর্দা

বাঁয়ে আসল কাগজ, ডানে ঘরগুলো, সন্দেহের ঘরে হলুদ দাগ আর কারণ। Enter চাপলে পরেরটি। আর মিতু যা বদলান তা রাখুন:

```python
def changed(machine, person):
    return {key: (machine[key], person[key]) for key in machine if machine[key] != person[key]}

fixes = [changed({"supplier": "Rahim Dary", "total": 4500}, {"supplier": "Rahim Dairy", "total": 4500}),
         changed({"supplier": "Rahim Dary", "total": 900}, {"supplier": "Rahim Dairy", "total": 900}),
         changed({"supplier": "Bhola", "total": 360}, {"supplier": "Bhola", "total": 360})]
print(fixes)
```

```text [আউটপুট]
[{'supplier': ('Rahim Dary', 'Rahim Dairy')}, {'supplier': ('Rahim Dary', 'Rahim Dairy')}, {}]
```

একই সংশোধন বারবার এলে একটি নাম-মেলানোর তালিকা বানান, code-এ। আর প্রতিটি সংশোধন একটি নতুন **eval উদাহরণ**, বিনা পয়সায়।

## এবার নিজে বাড়ান

- আসল ৩০টি চালান (নাম ঢেকে) দিয়ে eval, ঘর ধরে নম্বর
- ছবি আর PDF, দুই পথ
- জমা দেওয়ার আগে "একই চালান দুবার?" database-এর `UNIQUE` দিয়ে
- মাস শেষে report: কত সময় বাঁচল, কত ভুল ধরা পড়ল, কত টাকার

শেষেরটিই মালিককে দেখাবেন। "Vision model ব্যবহার করেছি" নয়, "মাসে ১৬ ঘণ্টা আর ৩,২০০ টাকা"।

## নিজেকে যাচাই করুন

**১. Model-কে মোট হিসাব করতে মানা কেন?**

::: details উত্তর
তাহলে কাগজের ভুল সে চুপচাপ "ঠিক" করে দেবে, আর আমরা কখনো জানব না দোকানি বেশি চেয়েছেন। তোলার কাজ তোলা, মেলানো code-এর।
:::

**২. ৪০০ চালান দেখে মিতু ক্লান্ত, না দেখেই Enter চাপেন। কী করবেন?**

::: details উত্তর
শুধু সন্দেহেরগুলো দেখান, দাগসহ। আর মাঝে মাঝে জানা-ভুল একটি মিশিয়ে দেখুন ধরছেন কি না। ধরা না পড়লে পর্দার দোষ, মিতুর নয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- পাঁচটি ধাপ?
- "চুপচাপ ভুল" কেন সবচেয়ে জরুরি সংখ্যা?
- নিশ্চয়তা model-কে জিজ্ঞেস না করে কীভাবে জানবেন?
