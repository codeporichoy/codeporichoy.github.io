# ২৮. লম্বা কাজ: queue, সময়সূচি, বাতিল

> **এই অধ্যায় শেষে পারবেন:** মিনিট-ঘণ্টার agent-কাজ পেছনে চালাতে, কর্মী মরলে অন্যকে দিয়ে শেষ করাতে, মাঝপথে বাতিল করতে, আর সময়মতো ঠিক একবার চালু করতে।
>
> **আগে জানা দরকার:** [মাঝপথে মরলেও কাজ বাঁচে](./durable)

## গল্প দিয়ে শুরু

মিতু website-এ চাপলেন "গত বছরের সব review পড়ে report বানাও"। Page ঘুরছে। ৬০ সেকেন্ডে browser হাল ছাড়ল, মিতু আবার চাপলেন। আবার। পেছনে এখন **তিনটি** agent একই report লিখছে, আর মিতুর পর্দায় error।

দোকানে কেউ বিয়ের কেক order দিয়ে counter-এ দাঁড়িয়ে থাকেন না। **রসিদ** নেন, বাড়ি যান।

## সহজ করে ভাবুন: রসিদ, ঝুড়ি, ঘণ্টা

| রান্নাঘর | System |
| --- | --- |
| রসিদ | Job ID, সঙ্গে সঙ্গে ফেরত |
| Order-এর ঝুড়ি | Queue |
| রাঁধুনি একটি তুলে নিজের নাম লেখেন | কর্মী, আর **ভাড়া** (lease) |
| রাঁধুনি মাঝে মাঝে বলেন "করছি" | Heartbeat |
| চুপ হয়ে গেলে আরেকজন ধরেন | ভাড়ার মেয়াদ শেষ |
| "লাগবে না" | বাতিল |

## কোডে দেখি

### ১. ঝুড়িটি

SQLite দিয়ে, যাতে সব দেখা যায়। PostgreSQL-এ একই ভাবনা, `FOR UPDATE SKIP LOCKED`-সহ:

```python [jobs.py]
import json
import sqlite3

class Jobs:
    def __init__(self, path=":memory:", clock=None, lease=60):
        self.db, self.clock, self.lease = sqlite3.connect(path, isolation_level=None), clock, lease
        self.db.execute("""CREATE TABLE IF NOT EXISTS jobs (
            id INTEGER PRIMARY KEY, key TEXT UNIQUE, task TEXT, state TEXT DEFAULT 'waiting', worker TEXT, until REAL DEFAULT 0,
            tries INTEGER DEFAULT 0, progress TEXT DEFAULT '', result TEXT, cancel INTEGER DEFAULT 0)""")

    def add(self, task, key):
        """The same key gives the same receipt: pressing twice does not start twice."""
        self.db.execute("INSERT INTO jobs (key, task) VALUES (?, ?) ON CONFLICT (key) DO NOTHING", (key, json.dumps(task)))
        return self.db.execute("SELECT id FROM jobs WHERE key = ?", (key,)).fetchone()[0]

    def take(self, worker, max_tries=3):
        """One statement, so two workers can never get the same job."""
        row = self.db.execute("""UPDATE jobs SET state = 'running', worker = ?, until = ?, tries = tries + 1
            WHERE id = (SELECT id FROM jobs WHERE (state = 'waiting' OR (state = 'running' AND until < ?)) AND tries < ? AND cancel = 0 ORDER BY id LIMIT 1)
            RETURNING id, task""", (worker, self.clock() + self.lease, self.clock(), max_tries)).fetchone()
        return row and (row[0], json.loads(row[1]))

    def beat(self, job, worker, progress):
        """Still alive. False means stop: the job was cancelled or another worker has it now."""
        return self.db.execute("UPDATE jobs SET until = ?, progress = ? WHERE id = ? AND worker = ? AND state = 'running' AND cancel = 0",
                               (self.clock() + self.lease, progress, job, worker)).rowcount == 1

    def finish(self, job, worker, result, state="done"):
        return self.db.execute("UPDATE jobs SET state = ?, result = ? WHERE id = ? AND worker = ? AND state = 'running'",
                               (state, json.dumps(result), job, worker)).rowcount == 1

    def cancel(self, job):
        self.db.execute("UPDATE jobs SET cancel = 1, state = CASE state WHEN 'waiting' THEN 'cancelled' ELSE state END WHERE id = ?", (job,))

    def look(self, job):
        names = ("state", "worker", "tries", "progress", "result")
        return dict(zip(names, self.db.execute(f"SELECT {', '.join(names)} FROM jobs WHERE id = ?", (job,)).fetchone()))
```

### ২. তিনবার চাপা, একজন মরা

```python
from jobs import Jobs

now = [0]
jobs = Jobs(clock=lambda: now[0])

print("receipts:", [jobs.add({"report": 2025}, key="mitu-report-2025") for _ in range(3)])

job, task = jobs.take("asha")
print("asha has", job, "| bela gets", jobs.take("bela"))
jobs.beat(job, "asha", "read 40 of 300 reviews")
now[0] = 50
print("at 50 s:", jobs.look(job)["progress"], "| bela gets", jobs.take("bela"))
now[0] = 200                                          # asha is silent, her computer died
print("at 200 s bela gets", jobs.take("bela"))
print("asha comes back and wants to finish:", jobs.finish(job, "asha", "old report"))
print("bela finishes:", jobs.finish(job, "bela", "good report"), jobs.look(job))
```

```text [আউটপুট]
receipts: [1, 1, 1]
asha has 1 | bela gets None
at 50 s: read 40 of 300 reviews | bela gets None
at 200 s bela gets (1, {'report': 2025})
asha comes back and wants to finish: False
bela finishes: True {'state': 'done', 'worker': 'bela', 'tries': 2, 'progress': 'read 40 of 300 reviews', 'result': '"good report"'}
```

আশা মারা যাননি, শুধু network ধীর ছিল। ফিরে এসে তাঁর লেখা **গ্রহণ হয়নি**, কারণ কাজটি আর তাঁর নামে নেই। এই পাহারা না থাকলে পুরোনো report নতুনটিকে মুছে দিত।

### ৩. Agent, যে থামতে শোনে

```python
import json
from agent import run
from script import script
from toolkit import tool

class Cancelled(Exception):
    pass

@tool
def read_reviews(month: int) -> str:
    """Read the reviews of one month."""
    return f"month {month}: 25 reviews, mostly happy"

def work(jobs, worker, make_model):
    taken = jobs.take(worker)
    if not taken:
        return "nothing to do"
    job, task = taken
    steps = [0]
    def between(messages):                                  # called before every model turn
        steps[0] += 1
        if not jobs.beat(job, worker, f"step {steps[0]}"):
            raise Cancelled()
        return messages
    try:
        result = run(json.dumps(task), [read_reviews], model=make_model(job), prepare=between, max_steps=15)
    except Cancelled:
        jobs.finish(job, worker, None, state="cancelled")
        return f"job {job} cancelled at step {steps[0]}"
    except Exception as problem:
        jobs.finish(job, worker, str(problem), state="failed")
        return f"job {job} failed: {problem}"
    jobs.finish(job, worker, result.answer)
    return f"job {job} done"

second = jobs.add({"report": 2026}, key="mitu-report-2026")
third = jobs.add({"report": 2027}, key="mitu-report-2027")

def press_cancel(messages):
    jobs.cancel(second)                                     # mitu presses the button while the agent works
    return ("read_reviews", {"month": 3})

print(work(jobs, "bela", lambda job: script(("read_reviews", {"month": 1}), ("read_reviews", {"month": 2}), press_cancel, "never said")))
print(work(jobs, "bela", lambda job: script(("read_reviews", {"month": 1}), "A happy year.")))
print(jobs.look(second)["state"], "|", jobs.look(third)["state"], jobs.look(third)["result"], "|", work(jobs, "bela", None))
```

```text [আউটপুট]
job 2 cancelled at step 4
job 3 done
cancelled | done "A happy year." | nothing to do
```

বাতিল ধরা পড়ে **দুই ধাপের মাঝে**। Tool-এর ভেতরে মাঝপথে জোর করে থামালে আধা-হওয়া কাজ পড়ে থাকে। তাই ধাপ ছোট রাখুন, আর লম্বা tool-কেও নিজে জিজ্ঞেস করতে দিন।

### ৪. সময়সূচি, ঠিক একবার

"রোজ রাত ১০টায় report।" দুটি server চালু থাকলে দুজনেই ১০টায় জাগে। চাবিতে **তারিখ** দিলে ঝুড়িই সামলায়:

```python
def tick(jobs, name, today, hour, at):
    if hour < at:
        return "too early"
    return jobs.add({"job": name, "day": today}, key=f"{name}:{today}")

print("server A:", tick(jobs, "night-report", "2026-12-26", 22, at=22))
print("server B:", tick(jobs, "night-report", "2026-12-26", 22, at=22))
print("late start, 23:00:", tick(jobs, "night-report", "2026-12-26", 23, at=22))
print("next day:", tick(jobs, "night-report", "2026-12-27", 22, at=22))
```

```text [আউটপুট]
server A: 4
server B: 4
late start, 23:00: 4
next day: 5
```

রাত ১০টায় server বন্ধ ছিল, ১১টায় জাগল? তবু কাজটি হবে, একবারই। `hour == 22` লিখলে সেদিনের report হারাত।

## মানুষকে কী দেখাবেন

| সময় | পর্দায় |
| --- | --- |
| সঙ্গে সঙ্গে | "শুরু হয়েছে, রসিদ ৭" |
| চলছে | "৩০০-র মধ্যে ৪০টি পড়া", বাতিলের button |
| শেষ | খবর (email, SMS), ফল, খরচ |
| ব্যর্থ | কী হয়েছে, কী করা যায় |

শতকরা হিসাব বানিয়ে দেবেন না। Agent-এর কত বাকি কেউ জানে না। সত্যিকারের সংখ্যা ("৪০টি পড়া") বলুন।

## বলুন তো, ভাড়া কত রাখবেন?

একটি model-ডাক কখনো ৯০ সেকেন্ড নেয়। `lease=60`।

::: details উত্তর দেখুন
বিপদ: ডাকের মাঝেই ভাড়া শেষ, আরেকজন একই কাজ ধরবে। ভাড়া হবে সবচেয়ে লম্বা এক ধাপের অন্তত দ্বিগুণ, অথবা heartbeat আলাদা thread থেকে যাবে। তবে আলাদা thread-এ সাবধান: agent আটকে গেলেও সেটি "বেঁচে আছি" বলতে থাকে।
:::

## সাধারণ ভুল

**১. Web request-এর ভেতরেই agent চালানো।** Browser, proxy, server, প্রত্যেকের নিজের ধৈর্যের সীমা আছে।

**২. দুবার ধরা কাজে দুবার ফল।** কর্মী বদলালে ধাপগুলো আবার চলে। লেখার কাজে [চাবি](./durable) লাগবেই।

**৩. বিষাক্ত কাজ।** একটি কাজ প্রতিবার কর্মীকে মেরে ফেলে, আবার ঝুড়িতে ফেরে। `max_tries` পেরোলে আলাদা তালিকায়, মানুষ দেখবেন।

## পাঁচ লাইনে সারাংশ

1. লম্বা কাজে সঙ্গে সঙ্গে রসিদ।
2. একই চাবি, একই কাজ।
3. ভাড়া আর heartbeat: চুপ মানে অন্যজন।
4. পুরোনো কর্মীর ফল নেওয়া হয় না।
5. বাতিল ধাপের মাঝে, সময়সূচিতে তারিখের চাবি।

## নিজেকে যাচাই করুন

**১. `take`-এ আলাদা SELECT, তারপর UPDATE লিখলে সমস্যা?**

::: details উত্তর
দুজন একসাথে SELECT করলে দুজনেই একই কাজ দেখেন। এক statement-এ খোঁজা আর নাম লেখা একসাথে হয়।
:::

**২. একজন ব্যবহারকারী ৫০০ কাজ দিলেন। বাকিরা?**

::: details উত্তর
ঝুড়ির ক্রমে সবাই তাঁর পেছনে। প্রতি মানুষের একসাথে চলার সীমা দিন (যেমন ২টি), আর `take` সেই মানুষদের এড়িয়ে যাক যাঁদের সীমা পূর্ণ।
:::

## হাতে-কলমে

তিনবার ব্যর্থ হওয়া "running" কাজগুলো চিরকাল ঝুলে থাকে। `bury(jobs)` লিখুন, যা মেয়াদ শেষ আর চেষ্টা শেষ হওয়া কাজকে `dead` করে, আর নম্বরগুলো ফেরায়।

::: details সমাধান
```python
def bury(jobs, max_tries=3):
    rows = jobs.db.execute("UPDATE jobs SET state = 'dead' WHERE state = 'running' AND until < ? AND tries >= ? RETURNING id", (jobs.clock(), max_tries))
    return [number for (number,) in rows.fetchall()]

small = Jobs(clock=lambda: now[0])
bad = small.add({"report": "poison"}, key="poison")
for _ in range(4):
    print(small.take("bela"), end=" ")
    now[0] += 100
print("\nburied:", bury(small), small.look(bad)["state"])
```

```text [আউটপুট]
(1, {'report': 'poison'}) (1, {'report': 'poison'}) (1, {'report': 'poison'}) None 
buried: [1] dead
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রসিদ, ঝুড়ি, ভাড়া, heartbeat?
- আশার ফল কেন নেওয়া হলো না?
- দুই server, এক সময়সূচি: কীভাবে একবার?
