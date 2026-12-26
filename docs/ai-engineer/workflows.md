# ৩৬. Workflow, agent ও মানুষের অনুমতি

> **এই অধ্যায় শেষে পারবেন:** কাজের জন্য সবচেয়ে সরল গড়নটি বাছতে, আর টাকা ফেরতের মতো কাজে মানুষের "হ্যাঁ" ছাড়া এগোতে না দিতে।
>
> **আগে জানা দরকার:** [Agent loop](./agent-loop), [উদাহরণ ও ভাগ করা](./examples-chaining)

## গল্প দিয়ে শুরু

করিম support-এর পুরোটা একটি agent-কে দিলেন: ৯টি tool, "যা দরকার করো।" সে বেশিরভাগ সময় পারে। কিন্তু কখনো আগে refund করে, পরে অর্ডার দেখে।

মিতু বললেন, "রিনাদির তো নিয়ম আছে: আগে অর্ডার দেখো, তারপর নিয়ম মেলাও, ৫০০ টাকার বেশি হলে আমাকে জিজ্ঞেস করো। **জানা নিয়ম কেন আন্দাজ করতে দিচ্ছেন?**"

## সহজ করে ভাবুন: ট্রেন আর ট্যাক্সি

ট্রেন চলে পাতা লাইনে: সস্তা, সময়মতো, ভুল পথে যায় না। ট্যাক্সি যেকোনো জায়গায় যায়, কিন্তু দামি, আর চালকের ওপর ভরসা করতে হয়। গন্তব্য জানা থাকলে ট্রেন নিন।

| গড়ন | পথ কে ঠিক করে | কখন |
| --- | --- | --- |
| এক ডাক | কেউ না | এক কাজ |
| **Chain** | code | ধাপ জানা, একটার পর একটা |
| **Router** | model একবার বাছে | কয়েক ধরনের কাজ |
| **Parallel** | code | স্বাধীন অংশ, একসাথে |
| **লেখক-পরীক্ষক** | code, model যাচাই করে | মান মাপার স্পষ্ট নিয়ম আছে |
| **Agent** | model, প্রতি ধাপে | পথ আগে জানা যায় না |

ওপর থেকে নিচে যত যাবেন, স্বাধীনতা বাড়ে, আর বাড়ে খরচ, দেরি ও চমক।

## কোডে দেখি

### ১. Router: model বাছে, code চালায়

```python
from typing import Literal
from pydantic import BaseModel, Field
from llm import MODEL, client

class Route(BaseModel):
    kind: Literal["refund", "order status", "question", "other"]
    order_id: int | None = Field(description="only if the customer wrote a number")

def route(text):
    reply = client.chat.completions.parse(model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=Route,
        messages=[{"role": "system", "content": """Sort the message of a tea stall customer.
refund: wants money back for an order.
order status: asks where an order is.
question: anything about the menu, prices, hours or rules.
other: everything else."""}, {"role": "user", "content": text}])
    return reply.choices[0].message.parsed

for text in ("My cake in order 1042 was broken, I want my money back", "1042 কোথায়?", "Is green tea sugar free?", "Can you do my homework?"):
    print(text, "->", route(text))
```

```text [নমুনা আউটপুট]
My cake in order 1042 was broken, I want my money back -> kind='refund' order_id=1042
1042 কোথায়? -> kind='order status' order_id=1042
Is green tea sugar free? -> kind='question' order_id=None
Can you do my homework? -> kind='other' order_id=None
```

### ২. Refund: ট্রেনের লাইন

Model শুধু বুঝল **কী** চাওয়া হয়েছে। **কী হবে** ঠিক করে code:

```python
from dataclasses import dataclass, field

ORDERS = {1042: {"taka": 120, "days_ago": 2, "refunded": False}, 1050: {"taka": 900, "days_ago": 3, "refunded": False},
          1051: {"taka": 200, "days_ago": 30, "refunded": False}}

@dataclass
class Desk:
    limit: int = 500
    waiting: dict = field(default_factory=dict)
    paid: list = field(default_factory=list)

    def refund(self, order_id):
        order = ORDERS.get(order_id)
        if not order:
            return "Please check the order number."
        if order["refunded"]:
            return "This order was already refunded."
        if order["days_ago"] > 7:
            return "Refunds are possible within 7 days only."
        if order["taka"] > self.limit:
            self.waiting[order_id] = order["taka"]
            return "Rina will look at this today and write to you."
        return self._pay(order_id)

    def approve(self, order_id, by):
        del self.waiting[order_id]              # only something that waits can be approved, and only once
        return f"{by}: {self._pay(order_id)}"

    def _pay(self, order_id):
        ORDERS[order_id]["refunded"] = True
        self.paid.append((order_id, ORDERS[order_id]["taka"]))
        return f"{ORDERS[order_id]['taka']} taka is on its way back."

desk = Desk()
for order_id in (1042, 1042, 1050, 1051, 7):
    print(order_id, desk.refund(order_id))
print("waiting:", desk.waiting)
print(desk.approve(1050, by="rina"))
print("paid:", desk.paid)
```

```text [আউটপুট]
1042 120 taka is on its way back.
1042 This order was already refunded.
1050 Rina will look at this today and write to you.
1051 Refunds are possible within 7 days only.
7 Please check the order number.
waiting: {1050: 900}
rina: 900 taka is on its way back.
paid: [(1042, 120), (1050, 900)]
```

৭ দিন, ৫০০ টাকা, একবারই: তিনটি নিয়মই code-এ। কোনো চতুর বার্তা এগুলো ভাঙতে পারবে না, কারণ বার্তাটি এখানে **পৌঁছায়ই না**, পৌঁছায় শুধু একটি নম্বর।

### ৩. একই জিনিস, একসাথে

স্বাধীন কাজ পাশাপাশি চালান। এখানে নকল কাজ, আধা সেকেন্ড করে:

```python
import asyncio, time

async def check(name, seconds, ok=True):
    await asyncio.sleep(seconds)
    if not ok:
        raise TimeoutError(name)
    return name

async def everything():
    start = time.perf_counter()
    results = await asyncio.gather(check("order", 0.5), check("weather", 0.5, ok=False), check("rules", 0.5), return_exceptions=True)
    good = [r for r in results if not isinstance(r, Exception)]
    print(good, f"{time.perf_counter() - start:.1f} s")

asyncio.run(everything())
```

```text [আউটপুট]
['order', 'rules'] 0.5 s
```

তিনটি আধা সেকেন্ডের কাজ, মোট আধা সেকেন্ড। `return_exceptions=True` থাকায় আবহাওয়া ফেল করলেও বাকি দুটি হাতে আছে।

### ৪. অনুমতি চাওয়ার ভালো উপায়

"আমি কি কিছু একটা করতে পারি?" এমন প্রশ্নে সবাই না পড়েই "হ্যাঁ" চাপেন। ভালো অনুরোধে থাকে:

```python
def approval_card(action, facts, why, undo):
    return "\n".join([f"DO: {action}", *(f"  {k}: {v}" for k, v in facts.items()), f"WHY: {why}", f"CAN IT BE UNDONE: {undo}", "[ Yes ]  [ No, because... ]"])

print(approval_card("Send 900 taka back for order 1050", {"customer": "Mitu, 14 orders, 0 refunds before", "ordered": "3 days ago"},
                    "Photo shows a broken cake. Rule: refund within 7 days.", "no"))
```

```text [আউটপুট]
DO: Send 900 taka back for order 1050
  customer: Mitu, 14 orders, 0 refunds before
  ordered: 3 days ago
WHY: Photo shows a broken cake. Rule: refund within 7 days.
CAN IT BE UNDONE: no
[ Yes ]  [ No, because... ]
```

আর কোন কাজে অনুমতি লাগবে:

| কাজ | অনুমতি |
| --- | --- |
| পড়া, খোঁজা | না |
| খসড়া লেখা | না |
| ছোট, ফেরানো যায় এমন বদল | না, তবে log |
| টাকা, বাইরে পাঠানো, মোছা | **হ্যাঁ** |

মানুষ কাল উত্তর দিতে পারেন। তাই অপেক্ষার অবস্থা memory-তে নয়, **database-এ** রাখুন, যাতে server বন্ধ হলেও হারায় না।

## একাধিক agent?

"গবেষক agent, লেখক agent, manager agent..." শুনতে ভালো। কিন্তু প্রতিটি হস্তান্তরে কথা হারায়, আর খরচ কয়েক গুণ। আলাদা agent নিন দুটি কারণে: কাজগুলো **সত্যিই স্বাধীন** (দশটি document একসাথে পড়া), বা একজনের গাদা গাদা মাঝপথের লেখা অন্যজনের দরকার নেই। নাহলে একটি agent, ভালো tool। বিস্তারিত [AI Agent Engineer](/ai-agent-engineer/) বইয়ে।

## বলুন তো, কোন গড়ন?

(ক) প্রতিটি অভিযোগ বাংলা থেকে ইংরেজি, তারপর সারাংশ। (খ) ২০টি CV একই নিয়মে যাচাই। (গ) "Website-এ কাল থেকে অর্ডার আসছে না, কারণ বের করো"।

::: details উত্তর দেখুন
(ক) Chain। (খ) Parallel, প্রতিটি আলাদা ডাক, একই নিয়ম। (গ) Agent, শুধু **পড়ার** ক্ষমতাসহ।
:::

## সাধারণ ভুল

**১. Agent দিয়ে শুরু।** আগে এক ডাক, তারপর chain, তারপর router। প্রতিটি ধাপে eval দেখে ওপরে উঠুন।

**২. নিয়ম prompt-এ, code-এ নয়।** "৫০০-র বেশি ফেরত দিও না" prompt-এ লেখা মানে অনুরোধ, `if` মানে নিয়ম।

**৩. সব কিছুতে অনুমতি।** দিনে ২০০টি card এলে মানুষ রবার স্ট্যাম্প হয়ে যান। কম চান, স্পষ্ট চান।

## পাঁচ লাইনে সারাংশ

1. পথ জানা থাকলে ট্রেন (workflow), না জানলে ট্যাক্সি (agent)।
2. Model বোঝে কী চাওয়া হলো, code ঠিক করে কী হবে।
3. স্বাধীন কাজ একসাথে।
4. টাকা, বাইরে পাঠানো, মোছা: মানুষের অনুমতি।
5. অপেক্ষার অবস্থা database-এ।

## নিজেকে যাচাই করুন

**১. Router ভুল ঘরে পাঠালে?**

::: details উত্তর
`other` ঘরটি রাখুন, আর প্রতিটি ঘর যেন বলতে পারে "এটি আমার নয়"। Router-এর জন্য আলাদা eval বানান, এটি মাপা সবচেয়ে সহজ: একটি শব্দ মেলানো।
:::

**২. মানুষ "না" বললেন। তারপর?**

::: details উত্তর
কারণটি নিন, গ্রাহককে ভদ্রভাবে জানান, আর কারণগুলো জমান। একই কারণে দশবার "না" মানে নিয়মটি code-এ তোলার সময় হয়েছে।
:::

## হাতে-কলমে

**লেখক-পরীক্ষক** loop লিখুন: লেখা পাস না করা পর্যন্ত, বেশি হলে ৩ বার, পরীক্ষকের মন্তব্যসহ আবার লেখানো।

::: details সমাধান
```python
def improve(write, check, most=3):
    note = None
    for attempt in range(1, most + 1):
        text = write(note)
        note = check(text)
        if note is None:
            return text, attempt
    return None, most                       # give it to a human

def write(note):
    return "Sorry your cake was broken. A new one comes today." if note else "Thank you for your feedback!"

def check(text):
    return None if "sorry" in text.lower() else "Say sorry for the exact problem."

print(improve(write, check))
print(improve(lambda note: "Thank you!", check))
```

```text [আউটপুট]
('Sorry your cake was broken. A new one comes today.', 2)
(None, 3)
```

পরীক্ষক যতটা পারেন code হোক। দুই model পরস্পরকে "দারুণ!" বলতে থাকলে কোনো লাভ নেই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ছয়টি গড়ন, সরল থেকে জটিল?
- কোন কাজে মানুষের অনুমতি?
- `if` আর prompt-এর নিয়মে তফাত কী?
