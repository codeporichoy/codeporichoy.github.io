# ৩০. Subagent: আলাদা টেবিলে কাজ

> **এই অধ্যায় শেষে পারবেন:** একটি নোংরা, লম্বা খোঁজাকে সাহায্যকারী agent-এর হাতে দিতে, যাতে মূল agent-এর সামনে আসে শুধু যাচাই করা উত্তরটুকু।
>
> **আগে জানা দরকার:** [একটি, না কয়েকটি?](./one-or-many)

## গল্প দিয়ে শুরু

মিতু একটি report লিখছেন। একটি তথ্য দরকার: "২০২৪-এ দোকানে সবচেয়ে বড় order কার ছিল?" তিনি নিজে পুরোনো ৪০টি খাতা ঘাঁটতে বসলে report-এর সুর হারাবেন, টেবিল ভরবে ধুলোয়। তিনি তুহিনকে বললেন। তুহিন এক ঘণ্টা পরে এসে বললেন, "রহমান সাহেব, ৩২,০০০ টাকা, খাতা ১৭, পাতা ৮।"

তিনটি জিনিস লক্ষ করুন: ধুলো মিতুর টেবিলে আসেনি, উত্তর এক লাইনে, আর সঙ্গে **কোথায় পেয়েছেন**।

## সহজ করে ভাবুন: ভালো চিরকুট

তুহিন মিতুর মনের কথা জানেন না। "ওই ব্যাপারটা দেখো তো" বললে ভুল জিনিস আনবেন। Subagent-ও তাই: সে **খালি মাথায়** শুরু করে, মূল আলোচনার কিছুই দেখে না। চিরকুটে চাই চারটি জিনিস:

| | উদাহরণ |
| --- | --- |
| **লক্ষ্য** | ২০২৪-এর সবচেয়ে বড় order কার |
| **যা জানা আছে** | খাতা ১-১২ আগের বছরের, বাদ |
| **ফেরত কী আকারে** | নাম, টাকা, খাতা ও পাতা |
| **সীমা** | এক ঘণ্টা, না পেলে "পাইনি" |

## কোডে দেখি

### ১. ৪০টি খাতা

```python
import random

random.seed(4)
PEOPLE = ["Rahman", "Sultana", "Tuhin", "Nadia", "Karim", "Joya"]
SHELF = {}
for number in range(1, 41):
    year = 2023 if number <= 12 else 2024
    lines = [f"p{page} {year}-{random.randint(1, 12):02}-{random.randint(1, 28):02} {random.choice(PEOPLE)} {random.randrange(200, 9000, 50)} taka" for page in range(1, 26)]
    SHELF[f"book_{number:02}"] = lines
SHELF["book_17"][7] = "p8 2024-06-15 Rahman 32000 taka wedding"
SHELF["book_05"][3] = "p4 2023-02-11 Sultana 45000 taka wedding"
print(len(SHELF), "books, about", f"{sum(len(' '.join(lines)) for lines in SHELF.values()) // 4:,}", "tokens")
```

```text [আউটপুট]
40 books, about 7,715 tokens
```

৪৫,০০০-এর order-টি একটি **ফাঁদ**: বড়, কিন্তু ভুল বছরের।

### ২. `helper.py`

```python [helper.py]
import json
from pydantic import BaseModel, Field, ValidationError
from agent import run
from llm import chat

class Report(BaseModel):
    found: bool
    answer: str = Field(description="the answer in one line, or what is missing")
    where: list[str] = Field(description="the exact places that prove it, for example 'book_03 p2'")

RULES = """You are a helper. You do one small job and report back. You cannot ask questions.
When you are finished, answer only with JSON: {"found": true or false, "answer": "one line", "where": ["exact place", ...]}
If you cannot find it, say found false. Never guess."""

def read_report(text):
    try:
        return Report.model_validate_json(text[text.index("{"): text.rindex("}") + 1])
    except (ValueError, ValidationError):
        return None

def send_helper(goal, known, tools, model=chat, max_steps=8, check=None):
    """Runs in its own empty conversation. Returns (Report, run). check(report) returns a complaint or None."""
    result = run(f"Goal: {goal}\nAlready known: {known}", tools, model=model, system=RULES, max_steps=max_steps)
    if result.stopped != "done":
        return Report(found=False, answer=f"stopped early: {result.stopped}", where=[]), result
    report = read_report(result.answer)
    if report is None:                                       # models forget the form, remind them once
        first = result
        result = run([*first.messages, {"role": "user", "content": "Write your report again: only the JSON with found, answer and where."}], tools, model=model, max_steps=2)
        result.steps, result.tokens = first.steps + result.steps, first.tokens + result.tokens
        report = read_report(result.answer or "")
    if report is None:
        return Report(found=False, answer="the report was not readable", where=[]), result
    complaint = check(report) if check and report.found else None
    return (Report(found=False, answer=f"rejected: {complaint}", where=report.where) if complaint else report), result
```

দুটি পাহারা: ফেরত আসে **নির্দিষ্ট আকারে**, আর `check` প্রমাণটি code দিয়ে মিলিয়ে দেখে। ছোট model কাজ ঠিক করেও প্রায়ই আকারটি ভোলে, তাই একবার মনে করিয়ে দেওয়া হয়, বারবার নয়।

### ৩. তুহিনকে পাঠানো

```python
import re
from helper import Report, send_helper
from toolkit import tool

@tool
def biggest_orders(year: int, count: int = 3) -> list[str]:
    """The biggest orders of one year from all books, as 'book page date name taka'."""
    rows = [(int(line.split()[3]), f"{book} {line}") for book, lines in SHELF.items() for line in lines if line.split()[1].startswith(str(year))]
    return [text for _, text in sorted(rows, reverse=True)[:count]]

@tool
def open_page(book: str, page: str) -> str:
    """Read one line of a book, for example book_03 and p2."""
    return next((line for line in SHELF.get(book, []) if line.split()[0] == page), "no such page")

def proof(year, *_):
    def check(report):
        for place in report.where:
            found = re.search(r"(book_\d\d)\W+p(?:age )?(\d+)", place)
            line = found and next((line for line in SHELF.get(found[1], []) if line.startswith(f"p{found[2]} ")), None)
            if line and str(year) in line and line.split()[2] in report.answer:
                return None
        return "the places do not prove the answer"
    return check

report, details = send_helper("Who made the biggest order of 2024, and how many taka was it?", "Books 1 to 12 are from 2023.", [biggest_orders, open_page], check=proof(2024))
for name, arguments, output in details.steps:
    print(name, arguments, "->", output)
print("raw:", " ".join(details.answer.split()))
print(report)
print(f"the helper used {details.tokens:,} tokens, the main agent gets {len(report.model_dump_json()) // 4}")
```

```text [নমুনা আউটপুট]
biggest_orders {"year":2024,"count":1} -> ["book_17 p8 2024-06-15 Rahman 32000 taka wedding"]
biggest_orders {"year":2024,"count":1} -> ["book_17 p8 2024-06-15 Rahman 32000 taka wedding"]
raw: ```json { "found": true, "answer": "Rahman made the biggest order of 2024 for 32,000 taka.", "where": ["book_17 p8"] } ```
found=True answer='Rahman made the biggest order of 2024 for 32,000 taka.' where=['book_17 p8']
the helper used 2,738 tokens, the main agent gets 25
```

একই ডাক দুবার, একটিই যথেষ্ট ছিল। আর JSON-টি এসেছে ` ```json ` মোড়কে, যদিও চাওয়া হয়েছিল শুধু JSON। তাই `read_report` প্রথম `{` থেকে শেষ `}` পর্যন্ত কেটে নেয়। `check` `book_17 p8` খুলে মিলিয়েছে বলেই `found=True`।

### ৪. ভুল report ধরা পড়ে

মহড়ার model দিয়ে একজন অলস আর একজন হারিয়ে যাওয়া সাহায্যকারী:

```python
import json
from script import script

lazy = script(json.dumps({"found": True, "answer": "Sultana, 45000 taka", "where": ["book_05 p4"]}))
lost = script(*[("open_page", {"book": "book_01", "page": f"p{n}"}) for n in range(1, 20)])
chatty = script("I looked everywhere and I believe it was Rahman!", "As I said, Rahman!")
for name, model in (("lazy", lazy), ("lost", lost), ("chatty", chatty)):
    report, _ = send_helper("Biggest order of 2024?", "", [open_page], model=model, check=proof(2024))
    print(f"{name:7} found={report.found}  {report.answer}")
```

```text [আউটপুট]
lazy    found=False  rejected: the places do not prove the answer
lost    found=False  stopped early: step limit
chatty  found=False  the report was not readable
```

তিনজনই "না" হয়ে ফিরলেন, ভুল "হ্যাঁ" হয়ে নয়। মূল agent এখন জানে তথ্যটি নেই, আবার পাঠাবে বা অন্য পথ ধরবে।

### ৫. মূল agent-এর হাতে

মূল agent-এর কাছে সাহায্যকারী আরেকটি tool মাত্র:

```python
@tool
def ask_archive(goal: str, known: str = "") -> dict:
    """Send a helper into the 40 old order books. It sees nothing of our talk, so put everything it needs into goal and known. You get one line and the places."""
    return send_helper(goal, known, [biggest_orders, open_page])[0].model_dump()

print(ask_archive.card()["function"]["description"][:75])
```

```text [আউটপুট]
Send a helper into the 40 old order books. It sees nothing of our talk, so
```

বর্ণনার "It sees nothing of our talk" বাক্যটি না থাকলে model লেখে "আগের মতো আরেকবার দেখো", আর সাহায্যকারী কিছুই বোঝে না।

## কখন পাঠাবেন না

- এক-দুই ধাপের কাজ। চিরকুট লিখতেই বেশি যায়।
- যে কাজে মাঝপথে মূল আলোচনার খুঁটিনাটি লাগে।
- যখন **পুরো** লেখাটিই মূল agent-এর দরকার, সারাংশ নয়।

## বলুন তো, চিরকুটে কী নেই?

```text
"Look into the login problem and fix it."
```

::: details উত্তর দেখুন
কোন সমস্যা (error-এর লেখা), কোথায় (ফাইল বা পাতা), কী জানা আছে (কী চেষ্টা হয়েছে), কী ছোঁয়া যাবে না, আর কী ফেরত চাই। "খুঁজে বের করো" আর "সারাও" দুটি আলাদা কাজ, প্রথমটির উত্তর দেখে দ্বিতীয়টি ঠিক করুন।
:::

## সাধারণ ভুল

**১. সাহায্যকারীর পুরো আলোচনা ফেরত আনা।** তাহলে আলাদা টেবিলের লাভ শূন্য। পুরোটা রাখুন log-এ, মূল agent পাক report।

**২. সাহায্যকারীর হাতে সব tool।** যে শুধু পড়বে, তাকে শুধু পড়ার tool।

**৩. সাহায্যকারী নিজেও সাহায্যকারী পাঠাতে পারে।** গভীরতা এক স্তরে বাঁধুন, নয়তো বিল গাছের মতো ডালপালা ছড়ায়।

## পাঁচ লাইনে সারাংশ

1. Subagent মানে আলাদা, খালি টেবিল।
2. চিরকুটে: লক্ষ্য, জানা কথা, আকার, সীমা।
3. ফেরত এক লাইন, প্রমাণসহ।
4. প্রমাণ মেলায় code।
5. "পাইনি" একটি ভালো উত্তর, ভুল "পেয়েছি" নয়।

## নিজেকে যাচাই করুন

**১. সাহায্যকারীর জন্য ছোট, সস্তা model?**

::: details উত্তর
প্রায়ই ভালো পছন্দ: কাজ সরু, tool কম, আর প্রমাণ code-এ মেলানো হয়। তবে সর্দারের চিরকুট তখন আরও স্পষ্ট হওয়া চাই।
:::

**২. Report-এ "নিশ্চয়তা: ৯০%" চাইব?**

::: details উত্তর
সংখ্যাটির তেমন মানে নেই, model নিজের ভুল মাপতে দুর্বল। প্রমাণের জায়গা চান, সেটি মেলানো যায়।
:::

## হাতে-কলমে

একই প্রশ্ন দ্বিতীয়বার এলে সাহায্যকারী আবার যাবে কেন? `Archive` বানান যা উত্তর জমা রাখে, তবে শুধু `found=True` হলে।

::: details সমাধান
```python
class Archive:
    def __init__(self, send):
        self.send, self.known, self.trips = send, {}, 0

    def ask(self, goal):
        key = " ".join(goal.lower().split())
        if key not in self.known:
            self.trips += 1
            report = self.send(goal)
            if not report.found:
                return report
            self.known[key] = report
        return self.known[key]

answers = iter([Report(found=False, answer="not found", where=[]), Report(found=True, answer="Rahman, 32000 taka", where=["book_17 p8"])])
archive = Archive(lambda goal: next(answers))
for goal in ("Biggest order of 2024?", "biggest order  of 2024?", "BIGGEST order of 2024?"):
    print(archive.ask(goal).answer, "| trips:", archive.trips)
```

```text [আউটপুট]
not found | trips: 1
Rahman, 32000 taka | trips: 2
Rahman, 32000 taka | trips: 2
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চিরকুটের চার জিনিস?
- Report-এ কী থাকে, আর code কী মেলায়?
- কখন subagent পাঠাবেন না?
