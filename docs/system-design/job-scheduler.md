# ৭৩. Job Scheduler: ঠিক সময়ে, একবার

> **এই অধ্যায় শেষে পারবেন:** "প্রতিদিন রাত ২টায় এটি চালাও" ধরনের service নকশা করতে, যেখানে worker মরলেও কাজ হয়, আর দুই server থাকলেও দুবার নয়।
>
> **আগে জানা দরকার:** [Distributed lock](./distributed-locks), [Idempotency](./idempotency), [Message queue](./message-queues)

## গল্প দিয়ে শুরু

রিনার server-এ একটি cron: রাত ২টায় সবাইকে মাসের বিল পাঠাও। এক বছর নিখুঁত।

ভিড় বাড়ায় দ্বিতীয় server এল, হুবহু copy। সেই রাতে সবাই বিল পেলেন **দুটি করে**। পরের মাসে মিতু একটি server-এ cron বন্ধ করলেন, আর ঠিক সেই রাতেই অন্য server-টি মরল। এবার বিল **একটিও না**, আর কেউ জানলেনও না, ২০ তারিখ পর্যন্ত।

## সহজ করে ভাবুন: স্কুলের ঘণ্টা

দপ্তরি একজন হলে অসুস্থ হলে ঘণ্টা বাজে না। দুজন হলে দুবার বাজে। সমাধান দুজনই থাকা, আর দেয়ালে একটি **খাতা**: "৯টার ঘণ্টা, বাজিয়েছি, স্বাক্ষর"। ঘণ্টার আগে খাতা দেখা। একটি ঘরে দুটি স্বাক্ষরের জায়গাই নেই।

```mermaid
flowchart LR
  J[(Jobs: কী, কখন)] --> P[Planner x2]
  P -->|unique: job + সময়| R[(Runs)]
  R --> Q[[Worker-রা টেনে নেয়]]
  Q --> W1[Worker] & W2[Worker]
  W1 -->|heartbeat, ফলাফল| R
```

**মাপ:** ১ কোটি job, দিনে গড়ে ৫ কোটি run (~৬০০/s)। কিন্তু মানুষ ৯:০০ আর ১২:০০ ভালোবাসে: সেই মুহূর্তে লাখ লাখ। দেরি ১–২ সেকেন্ড চলে, **হারানো চলে না**।

## কোডে দেখি

### ১. দুই ভাগ: কখন, আর কে

এক program-এ দুটি কাজ মেশাবেন না। **Planner** শুধু লেখে "এই job-এর এই সময়ের একটি run দরকার"। **Worker** সেগুলো নিয়ে চালায়।

```python
import sqlite3

db = sqlite3.connect(":memory:", isolation_level=None)
db.executescript("""
CREATE TABLE jobs (id TEXT PRIMARY KEY, every INT, next_at INT);
CREATE TABLE runs (
  job TEXT, run_at INT, state TEXT DEFAULT 'WAITING',
  worker TEXT, lease_until INT DEFAULT 0, attempt INT DEFAULT 0,
  PRIMARY KEY (job, run_at)
);
INSERT INTO jobs VALUES ('bill', 100, 100), ('backup', 60, 60);
""")

def plan(now):
    made = 0
    for job, every, next_at in db.execute("SELECT * FROM jobs WHERE next_at <= ?", (now,)).fetchall():
        db.execute("BEGIN IMMEDIATE")
        made += db.execute("INSERT OR IGNORE INTO runs (job, run_at) VALUES (?, ?)", (job, next_at)).rowcount
        db.execute("UPDATE jobs SET next_at = ? WHERE id = ? AND next_at = ?", (next_at + every, job, next_at))
        db.execute("COMMIT")
    return made

print("planner A made", plan(now=100), "runs")
print("planner B made", plan(now=100), "runs")
db.execute("UPDATE jobs SET next_at = 100 WHERE id = 'bill'")
print("a confused planner made", plan(now=100), "runs")
```

```text [আউটপুট]
planner A made 2 runs
planner B made 0 runs
a confused planner made 0 runs
```

`PRIMARY KEY (job, run_at)`: এটিই দেয়ালের খাতা। ঘড়ি ভুল হোক, planner দুটি হোক, একজন মাঝপথে মরে আবার শুরু করুক, **একটি সময়ের জন্য দ্বিতীয় সারি জন্মাতেই পারে না**।

### ২. Worker: ইজারা নিয়ে কাজ

```python
LEASE = 30

def claim(worker, now):
    row = db.execute("""
        UPDATE runs SET state = 'RUNNING', worker = ?, lease_until = ?, attempt = attempt + 1
        WHERE (job, run_at) = (
          SELECT job, run_at FROM runs
          WHERE state = 'WAITING' OR (state = 'RUNNING' AND lease_until <= ?)
          ORDER BY run_at LIMIT 1)
        RETURNING job, run_at, attempt""", (worker, now + LEASE, now)).fetchone()
    return row

def heartbeat(run, now):
    return db.execute("UPDATE runs SET lease_until = ? WHERE job = ? AND run_at = ? AND attempt = ? AND state = 'RUNNING'",
                      (now + LEASE, *run)).rowcount == 1

def finish(run):
    return db.execute("UPDATE runs SET state = 'DONE' WHERE job = ? AND run_at = ? AND attempt = ? AND state = 'RUNNING'", run).rowcount == 1

one = claim("w1", now=100)
two = claim("w2", now=101)
print(one, two, claim("w3", now=102))
print("w2 finished:", finish(two))

print("w1 still busy at 125:", heartbeat(one, now=125))
print("w3 at 140 gets:", claim("w3", now=140))
again = claim("w3", now=160)
print("w1 went silent, w3 at 160 gets:", again)
print("w1 wakes up and says done:", finish(one), "| w3:", finish(again))
```

```text [আউটপুট]
('backup', 60, 1) ('bill', 100, 1) None
w2 finished: True
w1 still busy at 125: True
w3 at 140 gets: None
w1 went silent, w3 at 160 gets: ('backup', 60, 2)
w1 wakes up and says done: False | w3: True
```

- **Lease:** ৩০ সেকেন্ডের জন্য "আমার"। মরলে নিজে নিজে খালি। তাই আটকে থাকা কাজ কাউকে হাতে ছাড়াতে হয় না।
- **Heartbeat:** লম্বা কাজে মেয়াদ বাড়ানো। W1 ১২৫-এ বলেছিল "আছি", তাই ১৪০-এ কেউ নিতে পারেনি।
- **`attempt`:** [fencing token](./distributed-locks)। পুরোনো W1 জেগে উঠে নতুনজনের ফল নষ্ট করতে পারল না।

PostgreSQL-এ ভেতরের `SELECT`-এ `FOR UPDATE SKIP LOCKED` দিন, তাহলে শত worker একে অন্যের জন্য দাঁড়াবে না।

### ৩. "ঠিক একবার"?

কাজটি যদি বাইরের কিছু ছোঁয় (SMS, টাকা), "ঠিক একবার" কেউ কথা দিতে পারে না: W1 SMS পাঠিয়ে `finish`-এর আগে মরলে W3 আবার পাঠাবে। Scheduler দেয় **অন্তত একবার**, বাকিটা কাজের নিজের দায়িত্ব, আর তার জন্য একটি তৈরি চাবি আছে:

```python
sent = {}
def send_bill(customer, run_at):
    key = f"bill:{customer}:{run_at}"
    if key in sent:
        return "already sent"
    sent[key] = True
    return "sent"

print(send_bill("mitu", 100), "|", send_bill("mitu", 100), "|", send_bill("mitu", 200))
```

```text [আউটপুট]
sent | already sent | sent
```

`attempt` নয়, **`run_at`** দিয়ে চাবি। একই মাসের দ্বিতীয় চেষ্টা একই চাবি, পরের মাস নতুন।

### ৪. কোটি টাইমার: heap আর চাকা

"১০ মিনিট পরে অর্ডার বাতিল করো", এমন ছোট কাজ কোটি হলে database-এ বারবার খোঁজা ভারী। RAM-এ **timing wheel**: ঘড়ির মতো গোল, প্রতি ঘর এক সেকেন্ড:

```python
class Wheel:
    def __init__(self, slots=60):
        self.slots, self.now = [[] for _ in range(slots)], 0
    def after(self, seconds, name):
        rounds, place = divmod(self.now + seconds, len(self.slots))
        self.slots[place].append((rounds, name))
    def tick(self):
        self.now += 1
        rounds, place = divmod(self.now, len(self.slots))
        due = [n for r, n in self.slots[place] if r <= rounds]
        self.slots[place] = [x for x in self.slots[place] if x[0] > rounds]
        return due

w = Wheel()
w.after(3, "cancel order 7"); w.after(63, "remind mitu"); w.after(3, "cancel order 8")
for _ in range(70):
    if (due := w.tick()):
        print(w.now, due)
```

```text [আউটপুট]
3 ['cancel order 7', 'cancel order 8']
63 ['remind mitu']
```

যোগ করা `O(1)`, heap-এ `O(log n)`। তবে RAM মরলে সব শেষ, তাই আসল তালিকা database-এ, আর wheel-এ শুধু **আগামী কয়েক মিনিট**।

## সময়ের ফাঁদ

- **রাত ২:৩০ কখনো আসে না।** যেসব দেশে ঘড়ি এক ঘণ্টা এগোয়, সেদিন ২:০০ থেকে সোজা ৩:০০। আর ফেরার দিন ২:৩০ আসে দুবার। সময় জমা রাখুন **মানুষের এলাকাসহ** (`Asia/Dhaka, 02:30`), পরের বারটি প্রতিবার হিসাব করুন, আর ঠিক করুন এমন দিনে কী হবে।
- **ঠিক ৯:০০:০০-এ সবাই।** জরুরি না হলে job-এর id ধরে ০–৬০ সেকেন্ড ছড়িয়ে দিন। একই job প্রতিদিন একই সেকেন্ডে, তাই মানুষ অবাক হয় না।
- **দুই ঘণ্টা সব বন্ধ ছিল।** "প্রতি মিনিটের" job-এর ১২০টি জমা run কি সব চলবে? Report-এ শুধু শেষেরটি, বিলে সবগুলো। এটি job-এর একটি setting।
- **আগেরটি শেষ হয়নি, নতুনটির সময় হলো।** চালাব, বাদ দেব, না অপেক্ষা? আবার একটি setting (Kubernetes CronJob-এ `concurrencyPolicy`)।

## বলুন তো, কেন কেউ জানল না?

রিনার গল্পের শেষ অংশ: রাতে বিলের job চলেইনি, জানা গেল ২০ তারিখ। সব error-এ alert বসানো ছিল। কারণ কী, আর কী বসাবেন?

::: details উত্তর দেখুন
যা **চলেইনি** তা error দেয় না। দরকার উল্টো রকম পাহারা: job সফল হলে কোথাও টিক দেয়, আর আলাদা একজন দেখে "শেষ টিক ২৫ ঘণ্টার বেশি পুরোনো?" তাহলে alert (**dead man's switch**)। পাহারাদার থাকুক **অন্য** জায়গায়, নাহলে দুজন একসাথে মরবে।
:::

## সাধারণ ভুল

**১. `SELECT` করে, তারপর `UPDATE`।** মাঝে আরেকজন একই সারি নেয়। এক statement-এ দাবি করুন।

**২. Lease কাজের চেয়ে ছোট, heartbeat নেই।** ৫ মিনিটের কাজ ৩০ সেকেন্ডে "মৃত" ধরা হয়, দশজন একসাথে একই কাজ করে।

**৩. বিষাক্ত job অনন্তকাল।** প্রতিবার worker মেরে ফেলে, আবার নেওয়া হয়। `attempt > 5` হলে DEAD, আর alert।

## পাঁচ লাইনে সারাংশ

1. কখন (planner) আর কে (worker) আলাদা।
2. `(job, run_at)` unique, তাই দ্বিতীয় সারি জন্মায় না।
3. Lease + heartbeat + attempt।
4. অন্তত একবার, বাকিটা idempotency।
5. না-চলা job-এর জন্য উল্টো alert।

## নিজেকে যাচাই করুন

**১. এক server, তিনটি job?**

::: details উত্তর
`cron` বা systemd timer, আর একটি dead man's switch। এত কিছু লাগবে না।
:::

**২. Redis-এর lock দিয়ে "একজনই চালাবে"?**

::: details উত্তর
কাছাকাছি, কিন্তু lock মেয়াদে হারাতে পারে, আর ইতিহাস থাকে না। Unique সারি দুটোই দেয়।
:::

**৩. Job একে অন্যের ওপর নির্ভর করলে?**

::: details উত্তর
একটি DAG: আগেরগুলো DONE হলে পরেরটির সারি তৈরি। Airflow, Temporal ঠিক এটিই ([topological sort](/dsa/topological-sort))।
:::

## হাতে-কলমে

`fail(run, now)` লিখুন: ব্যর্থ কাজ ১০, ২০, ৪০ সেকেন্ড পরে আবার, আর তৃতীয়বারের পরে `DEAD`। (ইশারা: `lease_until` আর `RUNNING`-ই যথেষ্ট, নতুন কলাম লাগে না।)

::: details সমাধান
```python
def fail(run, now, most=3):
    job, run_at, attempt = run
    if attempt >= most:
        db.execute("UPDATE runs SET state = 'DEAD' WHERE job = ? AND run_at = ? AND attempt = ?", run)
        return "DEAD, wake someone up"
    wait = 10 * 2 ** (attempt - 1)
    db.execute("UPDATE runs SET lease_until = ? WHERE job = ? AND run_at = ? AND attempt = ?", (now + wait, *run))
    return f"again after {wait}s"

db.execute("INSERT INTO runs (job, run_at) VALUES ('report', 200)")
now = 200
while (run := claim("w1", now)):
    print("attempt", run[2], "at", now, "->", fail(run, now))
    now += 10 * 2 ** (run[2] - 1)
```

```text [আউটপুট]
attempt 1 at 200 -> again after 10s
attempt 2 at 210 -> again after 20s
attempt 3 at 230 -> DEAD, wake someone up
```

"এত সময় পর্যন্ত ধরে রাখা" আর "এত সময় পরে আবার" আসলে একই কথা।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দুই planner থাকলেও দুটি run হয় না কেন?
- `attempt` কলামটি কী বাঁচায়?
- না-চলা job কীভাবে ধরবেন?
