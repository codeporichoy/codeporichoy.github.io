# ২৬. মাঝপথে মরলেও কাজ বাঁচে

> **এই অধ্যায় শেষে পারবেন:** এমন agent বানাতে যে যেকোনো মুহূর্তে বন্ধ হলেও আবার চালালে ঠিক জায়গা থেকে এগোয়, আর টাকা, email, order কখনো দুবার যায় না।
>
> **আগে জানা দরকার:** [নিজের graph](./own-graph), [ভুলকে তথ্য বানানো](./errors)

## গল্প দিয়ে শুরু

Agent সরবরাহকারীকে ৫,০০০ টাকা পাঠাল। Bank বলল "হয়েছে"। ঠিক সেই সেকেন্ডে server restart হলো, খাতায় লেখা হলো না। জেগে উঠে agent দেখল কাজটি বাকি, আবার পাঠাল।

করিম বললেন, "আমি তো প্রতি ধাপ save করি!" মিতু জিজ্ঞেস করলেন, "**কাজটি করা** আর **save করার** মাঝে কত সময়?" আধা সেকেন্ড। বছরে লাখো কাজে আধা সেকেন্ডও একদিন আসে।

## সহজ করে ভাবুন: দোকানির বাকির খাতা

ভোলা কাকা বাকি দেওয়ার **আগে** খাতায় লেখেন, "মামা, চা, ২৫, দিচ্ছি", দেওয়ার পরে টিক। মাঝখানে কেউ ডাকলে ফিরে এসে দেখেন টিক ছাড়া একটি লাইন। তিনি আন্দাজ করেন না, মামাকে জিজ্ঞেস করেন, "চা পেয়েছেন?"

তিনটি নিয়ম এখানেই আছে:

1. **ফল লিখে রাখো**, আবার চালালে লেখা ফলটিই নাও।
2. বাইরের কাজে একটি **চাবি** দাও, যাতে ওপাশ দুবার চিনতে পারে।
3. "জানি না"-কে আন্দাজ নয়, **জিজ্ঞেস** করো।

## কোডে দেখি

### ১. ধাপের খাতা

```python [durable.py]
import json
import sqlite3

class Unsure(Exception):
    """The step started, but nobody knows whether it finished."""

class Journal:
    """Remembers the result of every step of a run. Run the same function again and finished steps are not repeated."""

    def __init__(self, path, run_id):
        self.db, self.run_id = sqlite3.connect(path), run_id
        self.db.execute("CREATE TABLE IF NOT EXISTS steps (run_id TEXT, name TEXT, state TEXT, result TEXT, PRIMARY KEY (run_id, name))")

    def step(self, name, work, again_ok=True, find_out=None):
        """again_ok=False: the work changes the world. find_out() returns the result if it already happened, else None."""
        row = self.db.execute("SELECT state, result FROM steps WHERE run_id = ? AND name = ?", (self.run_id, name)).fetchone()
        if row and row[0] == "done":
            return json.loads(row[1])
        if row and not again_ok:                       # we were here before and died in the middle
            if find_out is None:
                raise Unsure(name)
            result = find_out()
            if result is not None:
                return self._done(name, result)
        with self.db:
            self.db.execute("INSERT OR REPLACE INTO steps VALUES (?, ?, 'started', NULL)", (self.run_id, name))
        return self._done(name, work())

    def _done(self, name, result):
        with self.db:
            self.db.execute("INSERT OR REPLACE INTO steps VALUES (?, ?, 'done', ?)", (self.run_id, name, json.dumps(result)))
        return result
```

### ২. ইচ্ছা করে মারা

একটি ছোট কাজ, তিন ধাপ, আর একটি "bank" যে মনে রাখে কী পেয়েছে। আমরা প্রতিটি সম্ভব জায়গায় program-কে মারব:

```python
import pathlib
from durable import Journal, Unsure

class Crash(BaseException):
    pass

BANK, EMAILS, THINKING = [], [], []

def pay_supplier(journal, die_at=None):
    def maybe_die(place):
        if place == die_at:
            raise Crash(place)

    def think():
        THINKING.append(1)                  # a model call: slow and not free
        return {"supplier": "Milk House", "taka": 5000}
    plan = journal.step("plan", think)
    maybe_die("after plan")

    def pay():
        BANK.append(plan)
        maybe_die("paid, not written")
        return {"receipt": len(BANK)}
    paid = journal.step("pay", pay, again_ok=False, find_out=lambda: {"receipt": BANK.index(plan) + 1} if plan in BANK else None)
    maybe_die("after pay")

    return journal.step("email", lambda: EMAILS.append("paid") or f"receipt {paid['receipt']} sent")

for place in ("after plan", "paid, not written", "after pay"):
    BANK.clear(), EMAILS.clear(), THINKING.clear()
    pathlib.Path("journal.db").unlink(missing_ok=True)
    try:
        pay_supplier(Journal("journal.db", "bill-77"), die_at=place)
    except Crash:
        pass
    answer = pay_supplier(Journal("journal.db", "bill-77"))
    print(f"died {place:18} -> {answer} | payments {len(BANK)}, emails {len(EMAILS)}, model calls {len(THINKING)}")
```

```text [আউটপুট]
died after plan         -> receipt 1 sent | payments 1, emails 1, model calls 1
died paid, not written  -> receipt 1 sent | payments 1, emails 1, model calls 1
died after pay          -> receipt 1 sent | payments 1, emails 1, model calls 1
```

তিন জায়গাতেই মরে, তবু সবকিছু ঠিক একবার। Model-ও একবারই ডাকা হয়েছে: তার উত্তরও একটি ফল, আর আবার ডাকলে সে **অন্য** কিছু বলতে পারত।

### ৩. যখন ওপাশকে জিজ্ঞেস করা যায় না

```python
BANK.clear()
pathlib.Path("journal.db").unlink()

def blind_pay(journal, die):
    def pay():
        BANK.append("5000")
        if die:
            raise Crash()
        return "ok"
    return journal.step("pay", pay, again_ok=False)

try:
    blind_pay(Journal("journal.db", "bill-78"), die=True)
except Crash:
    pass
try:
    blind_pay(Journal("journal.db", "bill-78"), die=False)
except Unsure as step:
    print(f"step '{step}' may or may not have happened, a person must look. payments: {len(BANK)}")
```

```text [আউটপুট]
step 'pay' may or may not have happened, a person must look. payments: 1
```

থেমে মানুষ ডাকা এখানে ব্যর্থতা নয়, একমাত্র সৎ উত্তর।

### ৪. চাবি: ওপাশই দুবার চেনে

ভালো payment বা email API একটি **idempotency key** নেয়: একই চাবি দ্বিতীয়বার এলে নতুন কাজ না করে আগের উত্তর দেয়। তাহলে নিশ্চিন্তে আবার চেষ্টা করা যায়:

```python
import hashlib

class GoodBank:
    def __init__(self):
        self.seen = {}
    def pay(self, taka, key):
        if key not in self.seen:
            self.seen[key] = {"receipt": len(self.seen) + 1, "taka": taka}
        return self.seen[key]

def key_for(run_id, step, details):
    return hashlib.sha256(f"{run_id}|{step}|{details}".encode()).hexdigest()[:16]

bank = GoodBank()
key = key_for("bill-79", "pay", 5000)
print(bank.pay(5000, key), bank.pay(5000, key), "payments:", len(bank.seen))
print("same key after a restart:", key == key_for("bill-79", "pay", 5000))
```

```text [আউটপুট]
{'receipt': 1, 'taka': 5000} {'receipt': 1, 'taka': 5000} payments: 1
same key after a restart: True
```

চাবিটি বানাতে হবে **কাজ থেকে**, এলোমেলো `uuid4()` থেকে নয়। এলোমেলো হলে restart-এর পর নতুন চাবি, মানে নতুন টাকা।

### ৫. Agent-এর loop-এ

Agent-এর ধাপ আগে থেকে জানা নেই, তাই নাম দিন ধাপের নম্বর দিয়ে: `model-3`, `tool-3-0`। আবার চালালে খাতা থেকে পুরোনো উত্তরগুলো এসে আলোচনাটি **হুবহু** গড়ে ওঠে, তারপর প্রথম না-হওয়া ধাপ থেকে আসল কাজ:

```python
from agent import run
from script import script
from toolkit import tool

def recorded(model, journal):
    from types import SimpleNamespace as Box
    turn = iter(range(1000))
    def call(messages, tools=None, **options):
        def ask():
            reply = model(messages, tools=tools, **options)
            message = reply.choices[0].message
            return {"content": message.content, "tokens": reply.usage.total_tokens,
                    "calls": [[c.id, c.function.name, c.function.arguments] for c in message.tool_calls or []]}
        saved = journal.step(f"model-{next(turn)}", ask)
        calls = [Box(id=i, function=Box(name=name, arguments=arguments)) for i, name, arguments in saved["calls"]]
        return Box(choices=[Box(message=Box(content=saved["content"], tool_calls=calls or None))], usage=Box(total_tokens=saved["tokens"]))
    return call

reads = []

@tool
def read_bill(number: int) -> str:
    """Read a bill."""
    reads.append(number)
    return f"bill {number}: 500 taka"

pathlib.Path("journal.db").unlink()

def dead(messages):
    raise Crash()

try:
    run("Add bills 1 to 3.", [read_bill], model=recorded(script(("read_bill", {"number": 1}), ("read_bill", {"number": 2}), dead), Journal("journal.db", "sum-1")))
except Crash:
    print("died after reading", reads)
result = run("Add bills 1 to 3.", [read_bill], model=recorded(script(("read_bill", {"number": 3}), "1500 taka"), Journal("journal.db", "sum-1")))
print("answer:", result.answer, "| steps:", len(result.steps), "| bills read:", reads)
```

```text [আউটপুট]
died after reading [1, 2]
answer: 1500 taka | steps: 3 | bills read: [1, 2, 1, 2, 3]
```

দ্বিতীয়বার model-কে নতুন করে মাত্র দুটি চাল দিতে হয়েছে। বিল ১ আর ২ আবার পড়া হয়েছে, কারণ পড়ার tool আমরা খাতায় তুলিনি। পড়া আবার হলে ক্ষতি নেই। লেখার tool হলে `journal.step(..., again_ok=False)` দিয়ে মুড়তেই হতো।

## তৈরি যন্ত্র

Temporal, DBOS, Restate, আর cloud-এর workflow service-গুলো এই খাতাটিই দেয়, অনেক server, সময়সূচি আর পর্দাসহ। নাম **durable execution**। ধারণাটি এই অধ্যায়েই: ফল লেখা, আবার চালানো, আর ধাপের ভেতরেই সব এলোমেলো কাজ।

## বলুন তো, কোথায় ভুল?

```python [চালাবেন না]
if random.random() < 0.5:
    journal.step("coupon", send_coupon)
journal.step("email", send_email)
```

::: details উত্তর দেখুন
`random` খাতার **বাইরে**। প্রথমবার coupon গেল, restart-এর পর হয়তো ওই শাখায় ঢুকলই না। একই কথা `datetime.now()` আর model-এর উত্তরে। যা প্রতিবার আলাদা, তা একটি ধাপের ভেতরে নিয়ে ফল লিখে রাখুন।
:::

## সাধারণ ভুল

**১. শুধু শেষে save।** ৩০ ধাপের কাজ ২৯-এ মরলে ২৯ ধাপের টাকা আবার।

**২. "Exactly once" বিশ্বাস করা।** Network-এ সেটি একা একপাশে সম্ভব নয়। আসলে হয় "অন্তত একবার চেষ্টা" + ওপাশে চাবি = **ফল** একবার।

**৩. Code বদলে পুরোনো খাতা চালানো।** ধাপের নাম বা ক্রম বদলালে পুরোনো কাজ ভুল ফল তুলবে। খাতায় code-এর version রাখুন, পুরোনোগুলো পুরোনো code-এ শেষ করুন।

## পাঁচ লাইনে সারাংশ

1. কাজ করা আর লেখার মাঝেই ফাঁক।
2. প্রতি ধাপের ফল লিখুন, আবার চালালে লেখাটিই নিন।
3. বাইরের কাজে চাবি, চাবি বানান কাজ থেকে।
4. না জানলে জিজ্ঞেস, না পারলে মানুষ।
5. এলোমেলো সবকিছু ধাপের ভেতরে।

## নিজেকে যাচাই করুন

**১. Email API-তে চাবি নেওয়ার ব্যবস্থা নেই। কী করবেন?**

::: details উত্তর
পাঠানোর আগে নিজের database-এ চাবিসহ সারি রাখুন, আর জিজ্ঞেস করার উপায় খুঁজুন ("পাঠানো চিঠির তালিকা")। তা-ও না থাকলে ঠিক করুন কোনটি কম খারাপ: দুবার যাওয়া, না একবারও না যাওয়া। খবরের চিঠিতে দুবার চলে, bill-এর চিঠিতে মানুষ দেখুন।
:::

**২. LangGraph-এর checkpoint থাকলে এই অধ্যায় লাগে?**

::: details উত্তর
লাগে। Checkpoint লেখা হয় node **শেষ হওয়ার পরে**। Node-এর মাঝখানে, টাকা যাওয়ার পর মরলে node আবার চলবে। চাবিটি আপনাকেই দিতে হবে।
:::

## হাতে-কলমে

`recorded`-এর মতো `safe_tool(one, journal)` লিখুন, যা একটি লেখার tool-কে খাতায় মোড়ে, যাতে আবার চালালে কাজটি দ্বিতীয়বার না হয়।

::: details সমাধান
```python
def safe_tool(one, journal):
    count = iter(range(1000))
    def call(arguments):
        return journal.step(f"tool-{one.name}-{next(count)}", lambda: one(arguments), again_ok=False)
    call.name, call.card = one.name, one.card
    return call

sent = []

@tool
def send_sms(text: str) -> str:
    """Send an SMS. This cannot be undone."""
    sent.append(text)
    return "sent"

for attempt in (1, 2):
    journal = Journal("journal.db", "sms-1")
    print(attempt, safe_tool(send_sms, journal)('{"text": "Tea is ready"}'), "| sent:", len(sent))
```

```text [আউটপুট]
1 sent | sent: 1
2 sent | sent: 1
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ভোলা কাকার তিন নিয়ম?
- চাবি এলোমেলো হলে কী হয়?
- Model-এর উত্তরও খাতায় কেন?
