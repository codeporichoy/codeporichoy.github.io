# ২৩. পাঁচটি workflow-এর গড়ন

> **এই অধ্যায় শেষে পারবেন:** পাঁচটি চেনা গড়ন চিনতে ও লিখতে, আর একটি কাজ শুনে বলতে কোনটি (বা কোন দুটির মিশেল) মানায়।
>
> **আগে জানা দরকার:** [Agent কখন লাগে](./when-agent)

## গল্প দিয়ে শুরু

করিম প্রতিটি নতুন কাজে শূন্য থেকে ভাবতেন। এক বছর পর পেছনে তাকিয়ে দেখলেন, ২৩টি কাজ আসলে **পাঁচটি নকশার** ঘুরেফিরে আসা। দর্জিও তাই করেন: হাজার জামা, কিন্তু pattern কয়েকটি।

## সহজ করে ভাবুন: রান্নাঘরের পাঁচ নিয়ম

| গড়ন | রান্নাঘরে | কাজে |
| --- | --- | --- |
| **১. শিকল** | কাটা, ভাজা, সাজানো | খসড়া, যাচাই, অনুবাদ |
| **২. রাস্তা বাছা** | চা এক চুলায়, বিরিয়ানি আরেকটায় | প্রশ্নের ধরন দেখে পথ |
| **৩. পাশাপাশি** | তিনজন একসাথে তিন তরকারি | তিন দিক থেকে যাচাই, বা ভোট |
| **৪. সর্দার ও কর্মী** | সর্দার order দেখে কাজ ভাগ করেন | কয় ভাগ, আগে জানা নেই |
| **৫. রাঁধুনি ও চাখনদার** | চেখে বলেন "নুন কম", আবার | লেখা, সমালোচনা, আবার লেখা |

পাঁচটিতেই **পথটি code-এ**। Model শুধু ভেতরের কাজগুলো করে।

## কোডে দেখি

মহড়ার জন্য model-কে একটি function ধরে নিই: লেখা ঢোকে, লেখা বেরোয়। তাতে গড়নটি পরীক্ষা হয় model ছাড়াই, পরে আসল `ask` বসালেই চলে।

### ১. শিকল, মাঝে দরজা

```python
def chain(text, *steps):
    """Each step is (name, function, gate). The gate returns None or the reason to stop."""
    for name, function, gate in steps:
        text = function(text)
        reason = gate(text) if gate else None
        if reason:
            return {"stopped_at": name, "reason": reason, "text": text}
    return {"text": text}

def too_long(limit):
    return lambda text: f"{len(text)} letters, limit {limit}" if len(text) > limit else None

print(chain("tea", ("draft", lambda t: f"New {t} at Rina's!", too_long(40)), ("shout", str.upper, None)))
print(chain("tea with ginger, honey, lemon and mint", ("draft", lambda t: f"New {t} at Rina's!", too_long(40)), ("shout", str.upper, None)))
```

```text [আউটপুট]
{'text': "NEW TEA AT RINA'S!"}
{'stopped_at': 'draft', 'reason': '53 letters, limit 40', 'text': "New tea with ginger, honey, lemon and mint at Rina's!"}
```

দরজাটি (gate) সাধারণ code। ভুল হলে শুরুতেই ধরা পড়ে, পরের তিন ধাপের টাকা বাঁচে।

### ২. রাস্তা বাছা

```python
from llm import ask

ROUTES = {"refund": lambda text: "-> refund desk (a person must confirm)", "order": lambda text: "-> order lookup, no model needed",
          "other": lambda text: "-> general helper"}

def route(text, classify):
    label = classify(text).strip().lower().strip(".")
    return ROUTES.get(label, ROUTES["other"])(text)

def classify(text):
    return ask(f"""Which desk should read this message of a guest?
refund: wants money back or got something wrong or broken
order: asks where an order is or when it comes
other: everything else
Answer with one word.

Message: {text}""")

for text in ("My cake arrived upside down.", "When will my buns come?", "Do you have a table near the window?"):
    print(text, route(text, classify))
```

```text [নমুনা আউটপুট]
My cake arrived upside down. -> refund desk (a person must confirm)
When will my buns come? -> order lookup, no model needed
Do you have a table near the window? -> general helper
```

অচেনা label এলে `other`, কখনো `KeyError` নয়।

### ৩. পাশাপাশি

দুই রকম: কাজ **ভাগ** করা, বা একই প্রশ্ন কয়েকজনকে করে **ভোট**:

```python
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

def side_by_side(jobs, workers=4):
    """jobs: name -> function. One failure does not kill the others."""
    def safe(function):
        try:
            return function()
        except Exception as problem:
            return f"failed: {problem}"
    with ThreadPoolExecutor(workers) as pool:
        return dict(zip(jobs, pool.map(safe, jobs.values())))

def slow(answer, seconds=0.3):
    def work():
        time.sleep(seconds)
        if answer is None:
            raise RuntimeError("no answer")
        return answer
    return work

start = time.perf_counter()
print(side_by_side({"price": slow("ok"), "allergy": slow("contains nuts"), "tone": slow(None)}))
print("about", round(time.perf_counter() - start, 1), "seconds, not 0.9")

def vote(answers, needed):
    word, count = Counter(answers).most_common(1)[0]
    return word if count >= needed else "no agreement, ask a person"

print(vote(["safe", "safe", "unsafe"], needed=2), "|", vote(["safe", "unsafe", "unsure"], needed=2))
```

```text [আউটপুট]
{'price': 'ok', 'allergy': 'contains nuts', 'tone': 'failed: no answer'}
about 0.3 seconds, not 0.9
safe | no agreement, ask a person
```

### ৪. সর্দার ও কর্মী

কয়টি ভাগ হবে তা আগে জানা নেই, সর্দার ঠিক করেন। তবে তাঁর কথা **নির্দিষ্ট আকারে** নিন, আর সীমা দিন:

```python
from pydantic import BaseModel, Field

class Split(BaseModel):
    parts: list[str] = Field(min_length=1, max_length=4)

def lead(task, plan, work, join):
    parts = Split.model_validate_json(plan(task)).parts
    results = side_by_side({part: (lambda part=part: work(part)) for part in parts})
    return join(task, results)

print(lead("Compare tea, coffee and juice for the fair",
           plan=lambda task: '{"parts": ["tea", "coffee", "juice"]}',
           work=lambda part: f"{part} costs {len(part) * 5} taka",
           join=lambda task, results: "; ".join(results.values())))
```

```text [আউটপুট]
tea costs 15 taka; coffee costs 30 taka; juice costs 25 taka
```

`lambda part=part` না লিখলে সব কর্মী শেষ ভাগটিই পেত, Python-এর একটি পুরোনো ফাঁদ।

### ৫. রাঁধুনি ও চাখনদার

```python
def polish(task, write, taste, rounds=3):
    text, notes, best = write(task, None), [], None
    for _ in range(rounds):
        score, note = taste(text)
        notes.append((score, note))
        if best is None or score > best[0]:
            best = (score, text)
        if note is None:
            break
        text = write(task, f"Your last text: {text}\nProblem: {note}")
    return best[1], notes

LIMIT, WORDS = 60, ("samosa", "4 pm")

def taste(text):
    problems, extra = [f"must contain '{word}'" for word in WORDS if word not in text.lower()], max(0, len(text) - LIMIT)
    if extra:
        problems.append(f"{extra} letters too long, write only {LIMIT // 7} words and no emoji")
    return -10 * len(problems) - extra, "; ".join(problems) or None

def write(task, feedback):
    return ask(f"{task}\n{feedback or ''}\nAnswer with the message only, on one line.")

text, notes = polish("Write an SMS: hot samosas are ready every day at 4 pm at Rina's stall. Make it warm and fun.", write, taste)
print(notes)
print(text)
```

```text [নমুনা আউটপুট]
[(-95, '85 letters too long, write only 8 words and no emoji'), (-10, "must contain '4 pm'"), (-52, '42 letters too long, write only 8 words and no emoji')]
Hot samosas ready daily at Rina's stall.
```

চাখনদার এখানে code, তাই সস্তা আর কঠোর। বার্তাটিও খেয়াল করুন: "৬০ অক্ষর" নয়, "৮টি শব্দ, emoji নয়"। Model অক্ষর গুনতে পারে না, শব্দ মোটামুটি পারে। প্রথমে আমরা শুধু অক্ষরের সংখ্যা জানিয়েছিলাম, আর তিন চেষ্টাতেও সে ৯৯-এর নিচে নামেনি। **সমালোচনা এমন ভাষায় দিন যা দিয়ে কিছু করা যায়।**

আর `best` রাখা জরুরি: এখানে দ্বিতীয় চেষ্টাটি সবচেয়ে কাছের, তৃতীয়টি আবার লম্বা হয়ে গেছে। তবু সেরাটিতেও **"4 pm" নেই**, মানে তিন দফায় একটিও পাস করেনি। তাই পাঠানোর আগে শেষ `note` দেখুন: পাস না করলে SMS যাবে না, মানুষের কাছে যাবে।

## মিশিয়ে নেওয়া

আসল system-এ দুই-তিনটি জোড়া লাগে: আগে **রাস্তা বাছা**, এক রাস্তায় **শিকল**, আরেকটিতে **agent**। কিন্তু প্রতিটি জোড়ার জন্য একটি কারণ বলতে পারা চাই, "আধুনিক দেখায়" কারণ নয়।

## বলুন তো, কোন গড়ন?

(ক) চুক্তিপত্র তিনজন আলাদা বিশেষজ্ঞের চোখে: আইন, টাকা, তারিখ। (খ) যেকোনো বিষয়ে research, কয় দিক দেখতে হবে অজানা। (গ) পণ্যের বর্ণনা লিখে দুই ভাষায় অনুবাদ। (ঘ) কবিতা, যতক্ষণ না মাত্রা মেলে।

::: details উত্তর দেখুন
(ক) পাশাপাশি, ভাগ আগে থেকে জানা। (খ) সর্দার ও কর্মী। (গ) শিকল, শেষ ধাপ দুটি পাশাপাশি। (ঘ) রাঁধুনি ও চাখনদার, আর মাত্রা গোনা code-এ।
:::

## সাধারণ ভুল

**১. চাখনদার ও রাঁধুনি একই প্রশ্নে একই model।** তিনি নিজের রান্নাকে ভালোই বলবেন। মাপকাঠি বাইরে থেকে দিন, সম্ভব হলে code।

**২. একজন ব্যর্থ হলে সবাই মরা।** `side_by_side`-এ একজনের ভুল লেখা হয়ে ফেরে, বাকিরা বাঁচে।

**৩. সর্দারের সীমা না দেওয়া।** "৪০টি ভাগ" মানে ৪০ গুণ বিল। `max_length=4`।

## পাঁচ লাইনে সারাংশ

1. শিকল, রাস্তা, পাশাপাশি, সর্দার, চাখনদার।
2. পথ code-এ, model ভেতরের কাজে।
3. শিকলের মাঝে দরজা, শুরুতেই ভুল ধরুন।
4. অচেনা উত্তরের জন্য সবসময় একটি "other"।
5. সবচেয়ে ভালোটি রাখুন, শেষেরটি নয়।

## নিজেকে যাচাই করুন

**১. "পাশাপাশি" আর "সর্দার ও কর্মী"-র তফাত?**

::: details উত্তর
ভাগগুলো কে ঠিক করে। আগে থেকে code-এ লেখা থাকলে পাশাপাশি, model কাজ দেখে ঠিক করলে সর্দার।
:::

**২. ভোটে তিনটির বদলে একই model তিনবার, temperature ০। লাভ?**

::: details উত্তর
শূন্য, তিনটি প্রায় একই উত্তর। আলাদা প্রশ্ন, আলাদা model, বা একটু temperature চাই, যাতে ভুলগুলো আলাদা হয়।
:::

## হাতে-কলমে

`chain`-এর দরজায় ভুল হলে থামার বদলে একবার আবার চেষ্টা করুন, কারণটি জানিয়ে। Function-টি `feedback` নেয়।

::: details সমাধান
```python
def chain_retry(text, *steps, tries=2):
    for name, function, gate in steps:
        feedback = None
        for _ in range(tries):
            result = function(text, feedback)
            feedback = gate(result) if gate else None
            if feedback is None:
                break
        else:
            return {"stopped_at": name, "reason": feedback}
        text = result
    return {"text": text}

def draft(text, feedback):
    return f"New {text.split()[0]} at Rina's!" if feedback else f"New {text} at Rina's!"

print(chain_retry("tea with ginger, honey, lemon and mint", ("draft", draft, too_long(40))))
print(chain_retry("tea", ("draft", lambda text, feedback: "x" * 50, too_long(40))))
```

```text [আউটপুট]
{'text': "New tea at Rina's!"}
{'stopped_at': 'draft', 'reason': '50 letters, limit 40'}
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- পাঁচ গড়ন, রান্নাঘরের উদাহরণসহ?
- দরজা কোথায় বসে, কেন?
- ভোট কখন অর্থহীন?
