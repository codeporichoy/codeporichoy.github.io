# ২৭. মানুষের অনুমতি

> **এই অধ্যায় শেষে পারবেন:** ঠিক জায়গায় agent-কে থামিয়ে মানুষের হ্যাঁ নিতে, এমনভাবে যে মানুষটি আসলে কীসে হ্যাঁ বলছেন তা বোঝেন, আর হ্যাঁ-টি অন্য কিছুতে ব্যবহার হয় না।
>
> **আগে জানা দরকার:** [পুরো loop](./the-loop)-এর `guard`, [মাঝপথে মরলেও](./durable)

## গল্প দিয়ে শুরু

করিম নিয়ম করলেন: agent প্রতিটি কাজে রিনার অনুমতি নেবে। প্রথম দিন রিনা মন দিয়ে পড়লেন। তৃতীয় দিনে, ৮০তম বার্তায়, না পড়েই "হ্যাঁ" চাপছেন। সেদিনই গেল ৪,০০০ টাকার ভুল refund, রিনার অনুমতিসহ।

খুব কম অনুমতি বিপজ্জনক। **খুব বেশিও**, কারণ তখন মানুষটি আর পাহারাদার নন, একটি button।

## সহজ করে ভাবুন: ডাক্তারের সই

Nurse প্রতিবার থার্মোমিটার দিতে সই চান না। কিন্তু অপারেশনের আগে কাগজে লেখা থাকে: কোন রোগী, **কোন হাঁটু**, কী ঝুঁকি। সই হয় **সেই** কাগজে, সেই দিনের জন্য। বাঁ হাঁটুর সই দিয়ে ডান হাঁটু কাটা যায় না।

## কোন কাজে লাগবে

| | ফেরানো যায় | ফেরানো যায় না |
| --- | --- | --- |
| **ছোট ক্ষতি** | নিজে করুক | নিজে করুক, দিনে সীমা |
| **বড় ক্ষতি** | করুক, সঙ্গে সঙ্গে জানাক, ফেরানোর button | **আগে অনুমতি** |

বেশিরভাগ কাজকে প্রথম সারিতে নামানোই কৌশল: সরাসরি পাঠানোর বদলে **খসড়া**, মোছার বদলে trash, টাকার বদলে coupon।

## কোডে দেখি

### ১. নীতি একটি table

```python
import json

POLICY = {"get_order": "free", "draft_email": "free", "give_coupon": "limit", "refund": "limit", "delete_customer": "ask"}
LIMITS = {"give_coupon": 50, "refund": 200}

def needs_human(name, arguments):
    """Returns the reason to ask, or None. A tool that nobody listed always asks."""
    rule = POLICY.get(name, "ask")
    if rule == "free":
        return None
    if rule == "limit" and json.loads(arguments).get("taka", 10**9) <= LIMITS[name]:
        return None
    return f"over the limit of {LIMITS[name]} taka" if rule == "limit" else "this action always needs a person"

for name, arguments in (("get_order", '{"id": 1}'), ("refund", '{"taka": 120}'), ("refund", '{"taka": 900}'), ("refund", "{}"), ("new_tool", "{}")):
    print(f"{name:10} {arguments:14} {needs_human(name, arguments)}")
```

```text [আউটপুট]
get_order  {"id": 1}      None
refund     {"taka": 120}  None
refund     {"taka": 900}  over the limit of 200 taka
refund     {}             over the limit of 200 taka
new_tool   {}             this action always needs a person
```

দুটি খুঁটিনাটি: টাকার পরিমাণ না থাকলে ধরে নেওয়া হয় বিশাল, আর অচেনা tool সবসময় জিজ্ঞেস করে। **না জানলে থামো**, ছেড়ে দিও না।

### ২. কাগজ: নির্দিষ্ট, একবারের, মেয়াদসহ

```python [approval.py]
import hashlib
import json

def print_of(name, arguments):
    """The same action always gives the same print, whatever the order of the keys."""
    return hashlib.sha256(f"{name}|{json.dumps(json.loads(arguments), sort_keys=True)}".encode()).hexdigest()[:12]

class Desk:
    """Papers that wait for a person."""

    def __init__(self, clock, minutes=60):
        self.clock, self.minutes, self.papers = clock, minutes, {}

    def ask(self, name, arguments, why):
        key = print_of(name, arguments)
        self.papers.setdefault(key, {"name": name, "arguments": arguments, "why": why, "answer": None, "by": None})
        return key

    def answer(self, key, yes, by):
        self.papers[key] |= {"answer": "yes" if yes else "no", "by": by, "at": self.clock()}

    def take(self, name, arguments):
        """yes, no or None. A yes works once, for exactly this action, for a limited time."""
        key = print_of(name, arguments)
        paper = self.papers.get(key)
        if not paper or paper["answer"] is None:
            return None
        del self.papers[key]
        if self.clock() - paper["at"] > self.minutes * 60:
            return None
        return paper["answer"]
```

### ৩. Loop-এ বসানো

`run`-এর `guard` দরজাটি মনে আছে? সেখানে বসবে। অনুমতি না থাকলে কাজটি **থামবে**, পুরো আলোচনা জমা থাকবে:

```python
from agent import run
from approval import Desk
from script import script
from toolkit import tool

class NeedsHuman(Exception):
    pass

now = [0]
desk, done = Desk(clock=lambda: now[0]), []

@tool
def refund(order_id: int, taka: int) -> str:
    """Give money back to a guest."""
    done.append((order_id, taka))
    return "paid"

def guard(name, arguments):
    why = needs_human(name, arguments)
    if why is None:
        return None
    answer = desk.take(name, arguments)
    if answer == "yes":
        return None
    if answer == "no":
        return '{"error": "Rina said no. Do not try again, offer something else or stop."}'
    raise NeedsHuman(desk.ask(name, arguments, why))

def start(task, *moves):
    messages = [{"role": "system", "content": "You help guests."}, {"role": "user", "content": task}]
    try:
        return run(messages, [refund], model=script(*moves), guard=guard).answer
    except NeedsHuman as paper:
        return f"waiting for paper {paper}"

big = ("refund", {"order_id": 1050, "taka": 900})
print(start("Refund 1050.", big, "done"), "| paid:", done)
[key] = desk.papers
desk.answer(key, yes=True, by="rina")
print("other amount: ", start("Refund 1050.", ("refund", {"order_id": 1050, "taka": 950}), "done"), "| paid:", done)
print("exact action: ", start("Refund 1050.", big, "Paid back."), "| paid:", done)
print("a second time:", start("Refund 1050.", big, "Paid back."), "| paid:", done)
```

```text [আউটপুট]
waiting for paper 2d611e4e6d2d | paid: []
other amount:  waiting for paper a6b61035f030 | paid: []
exact action:  Paid back. | paid: [(1050, 900)]
a second time: waiting for paper 2d611e4e6d2d | paid: [(1050, 900)]
```

৯০০ টাকার হ্যাঁ দিয়ে ৯৫০ যায়নি, আর একই হ্যাঁ দুবার খাটেনি। Model যদি অনুমতির পর মত বদলে অন্য কিছু পাঠায়, সেটি নতুন কাগজ।

::: tip সরল রেখেছি
এখানে অনুমতির পর কাজটি শুরু থেকে আবার চালিয়েছি। আসলে আলোচনা জমা রেখে ঠিক ওই ধাপ থেকে চলে: [খাতা](./durable) বা [LangGraph-এর interrupt](./langgraph) দিয়ে।
:::

### ৪. যে কাগজটি মানুষ দেখেন

```python
ORDERS = {1050: {"guest": "Karim", "item": "wedding cake", "taka": 900, "day": "2026-12-24"}}

def paper_text(name, arguments, why, said):
    """Built by code from the database, not written by the model."""
    data = json.loads(arguments)
    order = ORDERS[data["order_id"]]
    lines = [f"Give {data['taka']} taka back to {order['guest']}?",
             f"Order {data['order_id']}: {order['item']}, {order['taka']} taka, {order['day']}",
             f"Why you are asked: {why}",
             f"The guest wrote: \"{said[:80]}\"",
             "After yes: the money leaves at once and cannot be called back."]
    if data["taka"] > order["taka"]:
        lines.insert(1, "WARNING: this is more than the guest paid.")
    return "\n".join(lines)

print(paper_text("refund", '{"order_id": 1050, "taka": 950}', "over the limit of 200 taka", "The cake fell apart before the guests came."))
```

```text [আউটপুট]
Give 950 taka back to Karim?
WARNING: this is more than the guest paid.
Order 1050: wedding cake, 900 taka, 2026-12-24
Why you are asked: over the limit of 200 taka
The guest wrote: "The cake fell apart before the guests came."
After yes: the money leaves at once and cannot be called back.
```

লেখাটি বানায় **code**, model নয়। Model-কে সারাংশ লিখতে দিলে সে ভুল করে, বা কারও প্ররোচনায়, "ছোট একটি refund" লিখতে পারে।

## তিনটি উত্তর, দুটি নয়

মানুষকে শুধু হ্যাঁ-না দেবেন না। তৃতীয় button: **"বদলে দাও"** (৯০০ নয়, ৪৫০) বা "এটি বলো"। সেটি ফল হিসেবে model-এর কাছে যায়, আর সে মানিয়ে নেয়।

## বলুন তো, কী করবেন?

রিনা দিনে ৬০টি অনুমতি পান, ৫৯টিতে হ্যাঁ।

::: details উত্তর দেখুন
৫৯টির ধরন দেখুন। যেগুলো সবসময় হ্যাঁ, সেগুলোর সীমা বাড়িয়ে "free" করুন, দিনশেষে একটি তালিকা পাঠান। রিনার সামনে থাকুক তিন-চারটি, যেগুলোতে "না" সত্যিই সম্ভব। অনুমতির হার ১০০% মানে অনুমতিটি অর্থহীন।
:::

## সাধারণ ভুল

**১. Prompt-এ "আগে জিজ্ঞেস করবে"।** দশবারে নয়বার করবে। `guard` দশবারই।

**২. আলোচনার ভেতরের "হ্যাঁ"-কে অনুমতি ধরা।** গ্রাহকও লিখতে পারেন, "Rina says yes"। অনুমতি আসবে আলাদা পথে, যেখানে জানা যায় **কে** চাপলেন।

**৩. উত্তর না এলে হ্যাঁ ধরা।** সময় পেরোলে কাজটি **হবে না**, আর গ্রাহককে জানানো হবে।

## পাঁচ লাইনে সারাংশ

1. অনুমতি চান যেখানে ক্ষতি বড় আর ফেরানো যায় না।
2. বেশি চাইলে মানুষ button হয়ে যান।
3. হ্যাঁ মানে ঠিক এই কাজ, একবার, এই সময়ে।
4. কাগজ লেখে code, model নয়।
5. অচেনা হলে থামো, উত্তর না এলে না।

## নিজেকে যাচাই করুন

**১. ছাপে (print) `sort_keys=True` কেন?**

::: details উত্তর
`{"a":1,"b":2}` আর `{"b":2,"a":1}` একই কাজ, লেখা আলাদা। না সাজালে model ক্রম বদলালেই অনুমতি হারাত।
:::

**২. যিনি agent-কে কাজ দিয়েছেন, তিনিই কি অনুমতি দেবেন?**

::: details উত্তর
সাধারণ কাজে হ্যাঁ। টাকা বা অন্যের তথ্যে না, আলাদা একজন। নয়তো চুরি করা একটি account দিয়েই পুরো পথ পার হওয়া যায়।
:::

## হাতে-কলমে

দিনের সীমা যোগ করুন: এক এক করে ২০০-র নিচে, কিন্তু দিনে মোট ৫০০-র বেশি refund হলে অনুমতি লাগবে।

::: details সমাধান
```python
class DayLimit:
    def __init__(self, most):
        self.most, self.used = most, {}

    def check(self, day, taka):
        if self.used.get(day, 0) + taka > self.most:
            return f"today {self.used.get(day, 0)} taka went out already, limit {self.most}"
        self.used[day] = self.used.get(day, 0) + taka
        return None

limit = DayLimit(500)
for taka in (190, 190, 190, 100):
    print(taka, "->", limit.check("2026-12-26", taka))
print(limit.check("2026-12-27", 190))
```

```text [আউটপুট]
190 -> None
190 -> None
190 -> today 380 taka went out already, limit 500
100 -> None
None
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চার ঘরের table-এ কোন ঘরে অনুমতি?
- একটি হ্যাঁ-র তিন সীমা?
- কাগজটি কে লেখে, কেন?
