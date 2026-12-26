# ৬. ভুলকে তথ্য বানানো

> **এই অধ্যায় শেষে পারবেন:** কোন ভুলটি code সারাবে, কোনটি model, কোনটি মানুষ, তা আলাদা করতে, আর এমন error বার্তা লিখতে যা পরের ধাপটি বলে দেয়।
>
> **আগে জানা দরকার:** [Function থেকে tool](./toolkit), [সীমা](./limits)

## গল্প দিয়ে শুরু

মিতু agent-কে বললেন, "শুক্রবার বিকেল ৪টায় ৮ জনের টেবিল রাখো।" Tool ফেরাল: `Error 409`। Agent ভাবল, আবার চেষ্টা করি। আবার 409। তারপর মিতুকে বলল, "দুঃখিত, system-এ সমস্যা।"

আসলে শুক্রবার দোকান বন্ধ। Tool-টি যদি বলত, "শুক্রবার বন্ধ, শনিবার ৪টা খালি আছে", agent এক ধাপেই ঠিক প্রশ্নটি মিতুকে করত।

## সহজ করে ভাবুন: রাস্তা জিজ্ঞেস করা

দুজন পথচারী। একজন বলেন, "না, এদিকে না।" আরেকজন বলেন, "এদিকে রাস্তা কাটা, মসজিদের পাশ দিয়ে যান।" দুজনেই সত্যি বলেছেন, কিন্তু দ্বিতীয়জন আপনাকে পৌঁছে দিয়েছেন। Tool-এর error হোক দ্বিতীয়জনের মতো।

## চার রকম ভুল, চারজন ডাক্তার

| ভুল | উদাহরণ | কে সারাবে |
| --- | --- | --- |
| সাময়িক | Network কাটা, server ব্যস্ত | **Code**: একটু থেমে আবার, model জানবেও না |
| ভুল argument | নম্বরের জায়গায় নাম | **Model**: বার্তা পড়ে শুধরাবে |
| জগৎ অন্যরকম | টেবিল খালি নেই, ফাইল নেই | **Model**: অন্য পথ, নয়তো মানুষকে প্রশ্ন |
| অনুমতি নেই, bug | চাবি ভুল, আমাদের code ভাঙা | **মানুষ**: agent থামবে |

সবচেয়ে বেশি টাকা নষ্ট হয় চতুর্থটিকে প্রথমটি ভেবে।

## কোডে দেখি

### ১. দুই ধরনের ভুলের দুটি নাম

```python
import random
import time

class TryAgain(Exception):
    """Temporary. The code repeats it, the model never sees it."""

class AskHuman(Exception):
    """The agent cannot fix this. Stop the run."""

def patient(function, tries=4, base=0.5, sleep=time.sleep, dice=random.random):
    def call(*args, **kwargs):
        for turn in range(1, tries + 1):
            try:
                return function(*args, **kwargs)
            except TryAgain as problem:
                if turn == tries:
                    return {"error": f"{problem}. Tried {tries} times. Do not repeat it now, tell the user."}
                sleep(base * 2 ** (turn - 1) * (0.5 + dice() / 2))
    return call

waits, answers = [], iter([TryAgain("busy"), TryAgain("busy"), "table 4"])

def flaky():
    answer = next(answers)
    if isinstance(answer, Exception):
        raise answer
    return answer

print(patient(flaky, sleep=waits.append, dice=lambda: 1.0)(), "after waiting", waits)

def dead():
    raise TryAgain("the booking server does not answer")

print(patient(dead, sleep=waits.append)())
```

```text [আউটপুট]
table 4 after waiting [0.5, 1.0]
{'error': 'the booking server does not answer. Tried 4 times. Do not repeat it now, tell the user.'}
```

অপেক্ষা দ্বিগুণ হচ্ছে, আর একটু এলোমেলো (jitter), যাতে একশো agent ঠিক একই মুহূর্তে আবার ধাক্কা না দেয়।

### ২. পথ দেখানো বার্তা

একই ঘটনা, দুই ভাষায়:

```python
from toolkit import tool

FREE = {"saturday": ["16:00", "18:00"], "sunday": ["16:00"], "friday": []}
BOOKED = []

@tool
def book_blunt(day: str, time: str, people: int) -> dict:
    """Book a table at the tea stall."""
    if time not in FREE.get(day.lower(), []):
        return {"error": "409"}
    BOOKED.append((day.lower(), time, people))
    return {"booked": f"{day} {time}"}

@tool
def book_kind(day: str, time: str, people: int) -> dict:
    """Book a table at the tea stall."""
    day = day.lower()
    if day not in FREE:
        return {"error": f"Unknown day '{day}'. Use one of {list(FREE)}."}
    if not FREE[day]:
        return {"error": f"We are closed on {day}. Nothing was booked. Free: saturday 16:00, saturday 18:00, sunday 16:00. Ask the user which one."}
    if time not in FREE[day]:
        return {"error": f"{time} is taken on {day}. Free that day: {FREE[day]}. Ask the user."}
    BOOKED.append((day, time, people))
    return {"booked": f"{day} {time}"}
```

```python
from agent import run

for one in (book_blunt, book_kind):
    result = run("Book a table for 8 people on Friday at 16:00.", [one])
    result.show(width=170)
```

```text [নমুনা আউটপুট]
  book_blunt {"day":"Friday","time":"16:00","people":8} -> {"error": "409"}
  [done] I was unable to book the table for 8 people on Friday at 16:00. The request resulted in an error, likely indicating that the requested time slot is not available or there is a system issue. Please try again with different parameters or check availability elsewhere.
  book_kind {"day":"Friday","time":"16:00","people":8} -> {"error": "We are closed on friday. Nothing was booked. Free: saturday 16:00, saturday 18:00, sunday 16:00. Ask the user which one."}
  [done] We are closed on Friday. Would you like to book for Saturday at 16:00 or Sunday at 16:00?
```

ভালো বার্তার চারটি অংশ: **কী হলো**, **কিছু বদলেছে কি না**, **কী কী সম্ভব**, **এখন কী করা উচিত**। "Nothing was booked" অংশটি অনেকে ভোলেন, অথচ ওটি ছাড়া model জানে না আবার চাইলে দুবার বুকিং হবে কি না।

### ৩. যে ভুলে থামতেই হবে

`Tool` সব exception গিলে লেখা বানায়। কিন্তু `AskHuman` গিললে চলবে না। একটি পাতলা মোড়ক:

```python
from agent import run
from script import script
from toolkit import Tool

class StrictTool(Tool):
    """Like Tool, but a problem for people stops the whole run."""
    def __call__(self, arguments):
        saved = []
        original = self.function
        def watched(**kwargs):
            try:
                return original(**kwargs)
            except AskHuman as problem:
                saved.append(problem)
                raise
        self.function = watched
        try:
            text = super().__call__(arguments)
        finally:
            self.function = original
        if saved:
            raise saved[0]
        return text

def pay(taka: int) -> str:
    """Pay the supplier."""
    raise AskHuman("the bank key has expired")

try:
    run("Pay 500 taka.", [StrictTool(pay)], model=script(*[("pay", {"taka": 500})] * 5))
except AskHuman as problem:
    print("run stopped, message to Karim:", problem)
```

```text [আউটপুট]
run stopped, message to Karim: the bank key has expired
```

মেয়াদ শেষ হওয়া চাবি দিয়ে পাঁচবার চেষ্টা করলে bank account-ই আটকে দিতে পারে।

### ৪. সবচেয়ে ভয়ের ভুল: নীরব ভুল

Error এলে তো জানা গেল। বিপদ যখন tool **খালি তালিকা** ফেরায়, আর agent বলে "কোনো অর্ডার নেই", অথচ আসলে search-ই চলেনি:

```python
def search(rows, word, complete=True):
    found = [row for row in rows if word in row]
    if found:
        return {"found": found}
    if not complete:
        return {"error": "The index is half built, so an empty result means nothing. Try again after 10 minutes."}
    return {"found": [], "note": f"Searched all {len(rows)} orders. None has '{word}'."}

rows = ["1042 cake mitu", "1043 tea karim"]
print(search(rows, "samosa"))
print(search(rows, "samosa", complete=False))
```

```text [আউটপুট]
{'found': [], 'note': "Searched all 2 orders. None has 'samosa'."}
{'error': 'The index is half built, so an empty result means nothing. Try again after 10 minutes.'}
```

"নেই" আর "জানি না" আলাদা কথা। Tool যেন দুটোকে আলাদা করে বলে।

## বলুন তো, কে সারাবে?

(ক) `429 Too Many Requests`। (খ) `customer: Field required`। (গ) `permission denied for table refunds`। (ঘ) `file report.csv not found`।

::: details উত্তর দেখুন
(ক) Code, অপেক্ষা করে। (খ) Model, পরের পালায়। (গ) মানুষ, আর সম্ভবত সেটি ইচ্ছাকৃত সীমা, তাই agent-কে "অন্য পথ" খুঁজতে দেবেন না। (ঘ) Model, বার্তায় কাছাকাছি নামের ফাইলগুলো দেখালে এক ধাপেই।
:::

## সাধারণ ভুল

**১. সব ভুলে retry।** ভুল argument হাজারবার পাঠালেও ভুল।

**২. লেখার কাজে অন্ধ retry।** "টাকা পাঠাও"-এর উত্তর এলো না মানে টাকা যায়নি, তা নয়। আগে চাই একবারই-ঘটার চাবি ([অধ্যায় ২৬](./durable))।

**৩. Model-কে সব ভুল জানানো।** সাময়িক ভুলগুলো code-ই সামলাক। প্রতিটি বাড়তি বার্তা context-এ ভিড় বাড়ায়।

## পাঁচ লাইনে সারাংশ

1. ভুল চার রকম: সাময়িক, argument, জগৎ, অনুমতি।
2. সাময়িকটি code সারায়, থেমে থেমে।
3. ভালো বার্তা: কী হলো, কিছু বদলাল কি না, কী সম্ভব, এখন কী।
4. অনুমতির ভুলে থামুন, ঘুরপথ নয়।
5. "নেই" আর "জানি না" আলাদা।

## নিজেকে যাচাই করুন

**১. Agent-এর ভেতরে তিন স্তরে retry: HTTP library ৩ বার, tool ৩ বার, model ৩ বার। মোট কত ডাক হতে পারে?**

::: details উত্তর
৩ × ৩ × ৩ = ২৭। মরা server-এ ২৭ বার ধাক্কা। Retry থাকবে **এক** স্তরে।
:::

**২. Error বার্তায় কি অন্য গ্রাহকের তথ্য ঢুকে যেতে পারে?**

::: details উত্তর
পারে: "১৬:০০ নিয়েছেন করিম, ০১৭..."। Error-ও একটি output, সেটিও model হয়ে মানুষের কাছে যায়। অনুমতির নিয়ম সেখানেও খাটে।
:::

## হাতে-কলমে

`near(name, names)` লিখুন, যা না-পাওয়া নামের জন্য কাছাকাছি নামসহ বার্তা দেয়। Python-এর `difflib` ব্যবহার করুন।

::: details সমাধান
```python
from difflib import get_close_matches

def near(name, names):
    close = get_close_matches(name, names, n=2, cutoff=0.5)
    hint = f"Did you mean {' or '.join(close)}?" if close else f"There are {len(names)} files, list them first."
    return f"No file '{name}'. {hint}"

files = ["report_2026.csv", "stock.csv", "menu.md"]
print(near("report.csv", files))
print(near("zzz", files))
```

```text [আউটপুট]
No file 'report.csv'. Did you mean report_2026.csv or stock.csv?
No file 'zzz'. There are 3 files, list them first.
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চার রকম ভুল, চারজন ডাক্তার?
- ভালো error বার্তার চার অংশ?
- তিন স্তরে retry-র বিপদ?
