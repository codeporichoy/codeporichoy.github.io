# ১৮. Compaction: পুরোনো কথা গোটানো

> **এই অধ্যায় শেষে পারবেন:** লম্বা আলোচনাকে সারাংশে গুটিয়ে কাজ চালিয়ে যেতে, এমনভাবে যে লক্ষ্য, সিদ্ধান্ত আর ব্যর্থ চেষ্টাগুলো হারায় না।
>
> **আগে জানা দরকার:** [Context-এর ভিড়](./context-budget)

## গল্প দিয়ে শুরু

রাতের পালার নার্স চলে যাওয়ার সময় সকালের নার্সকে আট ঘণ্টার সব কথা বলেন না। বলেন: "তিন নম্বর বেডের রোগীর জ্বর ১০২, দুইটায় ওষুধ দিয়েছি, **পেনিসিলিনে allergy**, ছয়টায় আবার মাপতে হবে।"

একদিন এক নার্স ভুলে allergy-র কথাটি বললেন না। বাকি সবই ঠিক বলেছিলেন।

Agent-এর আলোচনা গোটানোও এই পালাবদল। কী **রাখলেন** তার চেয়ে বড় প্রশ্ন, কী **বাদ গেল**।

## সহজ করে ভাবুন: পালাবদলের খাতা

ভালো হাসপাতালে পালাবদল মুখে হয় না, ছাপানো ফর্মে হয়। ঘর ফাঁকা থাকলে চোখে পড়ে। আমাদের ফর্মে পাঁচ ঘর:

| ঘর | না থাকলে কী হয় |
| --- | --- |
| **লক্ষ্য** | অন্য কাজ শুরু করে |
| **সিদ্ধান্ত ও কারণ** | উল্টো সিদ্ধান্ত নেয় |
| **হয়ে গেছে** | আবার করে |
| **ব্যর্থ চেষ্টা** | একই দেয়ালে আবার |
| **পরের ধাপ** | কোথায় ছিল জানে না |

## কোডে দেখি

### ১. কোথায় কাটবেন

শেষের কয়েকটি বার্তা হুবহু থাকবে, আগেরগুলো গুটাবে। কিন্তু যেখানে-সেখানে কাটা যায় না: একটি tool-ফল তার চিরকুট ছাড়া থাকলে API error দেয়।

```python [compact.py]
import json
from context_tools import size
from llm import ask

FORM = """You hand this work over to a colleague who has seen nothing. Fill the form in short, exact lines.
Keep every number, name, file and rule the user gave. Do not add anything that is not in the log.
Answer as JSON with these keys, each a list of short strings:
goal, rules, decisions, done, failed_tries, next_step

Log:
{log}"""

def cut_point(messages, keep):
    """Where the untouched tail starts: at least `keep` messages, never between a call and its result."""
    place = max(len(messages) - keep, 0)
    while place > 0 and messages[place]["role"] == "tool":
        place -= 1
    return place

def as_log(messages):
    lines = []
    for message in messages:
        for call in message.get("tool_calls", []):
            lines.append(f"called {call['function']['name']} {call['function']['arguments']}")
        if message["content"]:
            lines.append(f"{message['role']}: {message['content'][:600]}")
    return "\n".join(lines)

def write_form(messages):
    return json.loads(ask(FORM.format(log=as_log(messages)), response_format={"type": "json_object"}))

def compact(messages, limit, keep=4, summarize=write_form):
    """Return messages unchanged when they are small, otherwise system + form + tail."""
    if sum(size(message["content"] or "") for message in messages) <= limit:
        return messages
    start = 1 if messages[0]["role"] == "system" else 0
    place = cut_point(messages, keep)
    if place <= start:
        return messages
    form = summarize(messages[start:place])
    note = "Notes from the work so far:\n" + "\n".join(f"{key}: {'; '.join(map(str, value)) if isinstance(value, list) else value}" for key, value in form.items() if value)
    return messages[:start] + [{"role": "user", "content": note}] + messages[place:]
```

কাটার জায়গাটি আগে model ছাড়াই পরীক্ষা করি:

```python
from compact import compact, cut_point

def call(n):
    return [{"role": "assistant", "content": "", "tool_calls": [{"id": f"c{n}", "type": "function", "function": {"name": "look", "arguments": "{}"}}]},
            {"role": "tool", "tool_call_id": f"c{n}", "content": f"result {n}"}]

messages = [{"role": "system", "content": "rules"}, {"role": "user", "content": "task"}, *call(1), *call(2), *call(3)]
print([message["role"] for message in messages])
for keep in (1, 2, 3):
    place = cut_point(messages, keep)
    print(f"keep {keep}: tail starts at {place} ({messages[place]['role']})")
```

```text [আউটপুট]
['system', 'user', 'assistant', 'tool', 'assistant', 'tool', 'assistant', 'tool']
keep 1: tail starts at 6 (assistant)
keep 2: tail starts at 6 (assistant)
keep 3: tail starts at 4 (assistant)
```

### ২. আসল গোটানো

একটি আলোচনা, যার মাঝখানে লুকিয়ে আছে একটি নিয়ম, একটি সিদ্ধান্ত, আর একটি ব্যর্থ চেষ্টা:

```python
def step(name, arguments, result, n=[100]):
    n[0] += 1
    return [{"role": "assistant", "content": "", "tool_calls": [{"id": f"c{n[0]}", "type": "function", "function": {"name": name, "arguments": arguments}}]},
            {"role": "tool", "tool_call_id": f"c{n[0]}", "content": result}]

LONG = [
    {"role": "system", "content": "You plan events for a tea stall. Answer briefly."},
    {"role": "user", "content": "Plan the snacks for the school fair on 9 January. 80 children. Budget 4000 taka. No peanuts at all, two children are allergic."},
    *step("get_price", '{"item": "samosa"}', "samosa: 10 taka each. " + "Kitchen log line. " * 40),
    *step("get_price", '{"item": "peanut bar"}', "peanut bar: 8 taka each. " + "Kitchen log line. " * 40),
    {"role": "assistant", "content": "Peanut bars are out because of the allergy. I choose samosas: 80 x 10 = 800 taka."},
    *step("order_from", '{"supplier": "Dhaka Bakery", "item": "bun"}', "error: Dhaka Bakery is closed until 12 January"),
    {"role": "assistant", "content": "Dhaka Bakery cannot deliver, so I will ask New Oven for the buns."},
    *step("get_price", '{"item": "lemon tea"}', "lemon tea: 15 taka a cup. " + "Kitchen log line. " * 40),
    {"role": "user", "content": "Lemon tea is fine. Go on."},
]
short = compact(LONG, limit=300, keep=2)
print(short[1]["content"])
```

```text [নমুনা আউটপুট]
Notes from the work so far:
goal: Plan snacks for school fair on 9 January; 80 children; Budget 4000 taka; No peanuts due to allergies
decisions: Exclude peanut bars due to allergy; Select samosas at 10 taka each; Order buns from New Oven (Dhaka Bakery closed)
done: Calculated samosa cost: 800 taka; Identified Dhaka Bakery closure
failed_tries: Order from Dhaka Bakery failed due to closure
next_step: Contact New Oven for buns
```

### ৩. যাচাই: allergy-টি আছে তো?

সারাংশ সুন্দর দেখালেই ভালো নয়। যা হারানো চলবেই না, তার তালিকা করে code দিয়ে দেখুন:

```python
MUST_KEEP = {"date": "9 January", "children": "80", "budget": "4000", "allergy": "peanut", "closed bakery": "Dhaka Bakery"}

def lost(messages, must):
    text = " ".join(message["content"] or "" for message in messages).lower()
    return [name for name, words in must.items() if words.lower() not in text]

print("lost by the form: ", lost(short, MUST_KEEP))

def lazy(messages):
    return {"summary": ["The user wants snacks for a school fair. Prices were checked and samosas were chosen."]}

print("lost by one line: ", lost(compact(LONG, 300, 2, summarize=lazy), MUST_KEEP))
```

```text [নমুনা আউটপুট]
lost by the form:  []
lost by one line:  ['date', 'children', 'budget', 'allergy', 'closed bakery']
```

"One line" সারাংশটি ভুল নয়, পড়তেও ভালো। শুধু তাতে allergy নেই।

সবচেয়ে নিরাপদ কৌশল আরও সহজ: **মানুষের নিজের বার্তাগুলো কখনো গুটাবেন না।** সেগুলো ছোট, আর নিয়মগুলো সেখানেই থাকে:

```python
def with_user_words(messages):
    form = {"the user said": [message["content"] for message in messages if message["role"] == "user"]}
    return form | {"done": [message["content"] for message in messages if message["role"] == "assistant" and message["content"]]}

print("lost, no model used:", lost(compact(LONG, 300, 2, summarize=with_user_words), MUST_KEEP))
```

```text [আউটপুট]
lost, no model used: []
```

### ৪. কখন গুটাবেন

| কখন | ভালো-মন্দ |
| --- | --- |
| Window ৭০-৮০% ভরলে | সাধারণ নিয়ম, হঠাৎ থামতে হয় না |
| একটি অংশ শেষ হলে | সবচেয়ে ভালো জায়গা, মাঝকাজে নয় |
| প্রতি পালায় | খারাপ: বারবার সারাংশের সারাংশ, cache-ও ভাঙে |

আর আগে সস্তা কাজটি: [পুরোনো ফল সরানো](./context-budget)। তাতেই যদি জায়গা হয়, গোটাতে হবে না।

## বলুন তো, কী হারাবে?

চারবার গোটানো হয়েছে। প্রতিবার আগের সারাংশসহ নতুন সারাংশ।

::: details উত্তর দেখুন
ফটোকপির ফটোকপি: প্রতিবার কিছু ঝাপসা হয়, আর পুরোনো খুঁটিনাটি আগে যায়। তাই যা স্থায়ী (লক্ষ্য, নিয়ম, সিদ্ধান্ত) তা [ফাইলে](./progress-files) রাখুন, সেখান থেকে হুবহু আবার আসে।
:::

## সাধারণ ভুল

**১. "Summarize the conversation" বলা।** ফর্ম দিন। ফাঁকা ঘর চোখে পড়ে, ফাঁকা বাক্য পড়ে না।

**২. ব্যর্থ চেষ্টা বাদ দেওয়া।** মানুষ সাফল্যের সারাংশ লেখেন। Agent-এর বেশি দরকার "এটি চেষ্টা করেছি, হয়নি, কারণ..."।

**৩. সারাংশে নতুন সিদ্ধান্ত।** Model কখনো কখনো এমন কিছু "হয়ে গেছে" লেখে যা হয়নি। "done" ঘরটি ধাপের তালিকার সঙ্গে মিলিয়ে নিন।

## পাঁচ লাইনে সারাংশ

1. গোটানো মানে পালাবদল।
2. পাঁচ ঘর: লক্ষ্য, সিদ্ধান্ত, হয়ে গেছে, ব্যর্থ চেষ্টা, পরের ধাপ।
3. চিরকুট আর ফলের মাঝে কাটবেন না।
4. মানুষের কথা হুবহু রাখুন।
5. যা হারানো চলবে না, code দিয়ে দেখুন।

## নিজেকে যাচাই করুন

**১. গোটানোর কাজে ছোট, সস্তা model নেওয়া যায়?**

::: details উত্তর
যায়, তবে মেপে। একটি ভুল সারাংশ পরের ৩০ ধাপকে ভুল পথে নেয়, তাই এখানে সস্তা প্রায়ই দামি পড়ে। `MUST_KEEP` ধরনের পরীক্ষা দুটি model-এই চালিয়ে দেখুন।
:::

**২. গোটানোর পর agent একটি পুরোনো ফাইলের হুবহু লেখা চাইল। কী হবে?**

::: details উত্তর
আবার পড়বে, যদি tool থাকে। তাই সারাংশে ফাইলের **নাম** রাখা জরুরি, লেখা নয়। ঠিকানা থাকলে জিনিস হারায় না।
:::

## হাতে-কলমে

`prepare` হিসেবে বসানোর মতো একটি `Compactor` বানান, যা একবার গুটিয়ে সেই ফল মনে রাখে, প্রতি পালায় নতুন করে গোটায় না। কতবার গুটিয়েছে গুনুন।

::: details সমাধান
```python
from agent import run
from script import script
from toolkit import tool

class Compactor:
    def __init__(self, limit, summarize, keep=4):
        self.limit, self.summarize, self.keep = limit, summarize, keep
        self.head, self.used, self.times = None, 0, 0       # head replaces the first `used` messages

    def __call__(self, messages):
        view = (self.head or []) + messages[self.used:]
        smaller = compact(view, self.limit, self.keep, self.summarize)
        if smaller is not view:
            tail = len(view) - cut_point(view, self.keep)
            self.head, self.used, self.times = smaller[:-tail], len(messages) - tail, self.times + 1
        return smaller

@tool
def look(page: int) -> str:
    """Read a page."""
    return f"page {page} " + "blah " * 200

squeeze = Compactor(limit=1500, summarize=with_user_words)
moves = [("look", {"page": n}) for n in range(20)]
seen = []
result = run("Read 20 pages. Never print them.", [look], model=script(*moves, lambda messages: seen.append(messages) or "done"), max_steps=30, max_tokens=10**9, prepare=squeeze)
print(squeeze.times, "times squeezed in", len(result.steps), "steps")
print("last view:", [message["role"] for message in seen[0]], "| rule kept:", "Never print" in seen[0][1]["content"])
```

```text [আউটপুট]
4 times squeezed in 20 steps
last view: ['system', 'user', 'assistant', 'tool', 'assistant', 'tool', 'assistant', 'tool', 'assistant', 'tool'] | rule kept: True
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ফর্মের পাঁচ ঘর?
- কোথায় কাটা যায় না?
- Allergy-টি হারানো ঠেকাবেন কীভাবে?
