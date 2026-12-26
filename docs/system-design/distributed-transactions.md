# ৩২. Saga ও Outbox: অনেক জায়গায় এক কাজ

> **এই অধ্যায় শেষে পারবেন:** 2PC কেন কম ব্যবহার হয় তা বলতে, saga দিয়ে মাঝপথের ব্যর্থতা ফেরাতে, আর outbox দিয়ে "লেখা + খবর" একসাথে নিশ্চিত করতে।
>
> **আগে জানা দরকার:** [Transaction](./transactions), [Idempotency](./idempotency)

## গল্প দিয়ে শুরু

একটি বেড়ানোর package: বাস, হোটেল, গাইড, তিনটি আলাদা কোম্পানি। বাস কাটা হলো, হোটেল হলো, গাইড নেই। এখন?

এক database হলে `ROLLBACK` লিখলেই হতো। এখানে তিনটি আলাদা database, তিনজন আলাদা মালিক। কেউ অন্যের খাতা মুছতে পারে না। পারে শুধু ফোন করে বলতে: "বাসটা **বাতিল** করুন।"

## সহজ করে ভাবুন: দুই রকম আয়োজন

- **2PC (two-phase commit):** একজন সবাইকে জিজ্ঞেস করেন, "রাজি তো?" সবাই "রাজি" বললে "তাহলে পাকা!" ততক্ষণ সবাই **হাত তুলে দাঁড়িয়ে**।
- **Saga:** একটির পর একটি পাকা করে এগোও। মাঝে আটকালে আগেরগুলো **উল্টো কাজে** ফেরাও।

## কোডে দেখি

### ১. 2PC, আর তার দুর্বলতা

```python
class Party:
    def __init__(self, name, ok=True):
        self.name, self.ok, self.state = name, ok, "idle"
    def prepare(self):
        self.state = "locked, waiting" if self.ok else "refused"
        return self.ok
    def finish(self, commit):
        self.state = "committed" if commit else "rolled back"

def two_phase(parties, coordinator_dies=False):
    votes = [p.prepare() for p in parties]
    if coordinator_dies:
        return
    for p in parties:
        p.finish(all(votes))

for title, parties, dies in [
    ("all agree", [Party("bus"), Party("hotel")], False),
    ("one refuses", [Party("bus"), Party("hotel", ok=False)], False),
    ("coordinator dies", [Party("bus"), Party("hotel")], True),
]:
    two_phase(parties, dies)
    print(f"{title:17}", {p.name: p.state for p in parties})
```

```text [আউটপুট]
all agree         {'bus': 'committed', 'hotel': 'committed'}
one refuses       {'bus': 'rolled back', 'hotel': 'rolled back'}
coordinator dies  {'bus': 'locked, waiting', 'hotel': 'locked, waiting'}
```

শেষ লাইনটি দেখুন। আয়োজক মরে গেলে সবাই lock ধরে দাঁড়িয়ে, না এগোতে পারে, না ফিরতে। তাই service-এর মাঝে 2PC প্রায় দেখাই যায় না। এক database-এর shard-দের ভেতরে (Spanner) চলে, কারণ সেখানে আয়োজকও consensus দিয়ে বাঁচানো।

### ২. Saga

```python
def saga(steps):
    done = []
    for name, do, undo in steps:
        try:
            do()
            done.append((name, undo))
            print("  did   ", name)
        except Exception as error:
            print("  FAILED", name, "-", error)
            for finished, undo_step in reversed(done):
                undo_step()
                print("  undid ", finished)
            return "cancelled"
    return "done"

booked = []
def book(what):
    return lambda: booked.append(what)
def cancel(what):
    return lambda: booked.remove(what)
def no_guide():
    raise RuntimeError("no guide on that day")

print(saga([
    ("bus", book("bus"), cancel("bus")),
    ("hotel", book("hotel"), cancel("hotel")),
    ("guide", no_guide, None),
]))
print("left behind:", booked)
```

```text [আউটপুট]
  did    bus
  did    hotel
  FAILED guide - no guide on that day
  undid  hotel
  undid  bus
cancelled
left behind: []
```

ফেরানো হয় **উল্টো ক্রমে**, আর ফেরানো মানে মোছা নয়, নতুন একটি কাজ (refund, cancellation)। কিছু জিনিস ফেরানো যায় না: পাঠানো email, বেরিয়ে যাওয়া মাল। তাই সেগুলো **সবার শেষে** রাখুন।

মাঝের অবস্থাও মানুষ দেখতে পারেন (বাস আছে, গাইড নেই), তাই `status: pending` দেখান।

### ৩. কে চালায়: orchestration আর choreography

| | Orchestration | Choreography |
| --- | --- | --- |
| কে চালায় | একজন পরিচালক একের পর এক ডাকেন | প্রত্যেকে আগেরজনের খবর শুনে নিজে নড়ে |
| ভালো | পুরো গল্প এক জায়গায় পড়া যায় | কেন্দ্র নেই, যোগ করা সহজ |
| খারাপ | পরিচালক জটিল হয় | "এখন কোথায় আটকে?" কেউ জানে না |

তিন-চার ধাপের বেশি হলে orchestration। Temporal বা AWS Step Functions ধরনের জিনিস এটি পাকাভাবে করে।

পরিচালককেও কোথায় আছেন তা **লিখে রাখতে** হয়, নাহলে মাঝপথে restart হলে সব ভুলে যান।

### ৪. Dual write: সবচেয়ে সাধারণ ভুল

অর্ডার database-এ লেখো, তারপর queue-তে খবর দাও। মাঝে মরলে?

```python
import json, sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE orders (id INTEGER PRIMARY KEY, item TEXT);
CREATE TABLE outbox (id INTEGER PRIMARY KEY, message TEXT, sent INT DEFAULT 0);
""")
queue = []

def bad_order(item, crash=False):
    with db:
        cursor = db.execute("INSERT INTO orders (item) VALUES (?)", (item,))
    if crash:
        raise SystemError("power cut")
    queue.append({"order": cursor.lastrowid})

try:
    bad_order("tea", crash=True)
except SystemError:
    pass
print("orders:", db.execute("SELECT COUNT(*) FROM orders").fetchone()[0], "| messages:", len(queue))
```

```text [আউটপুট]
orders: 1 | messages: 0
```

অর্ডার আছে, রান্নাঘর জানে না। উল্টো ক্রমে করলে রান্নাঘর জানবে, অর্ডার নেই। দুটোই ভুল।

### ৫. Outbox

খবরটিও **একই database-এ, একই transaction-এ** লিখুন। আলাদা একজন ডাকপিয়ন সেখান থেকে তুলে queue-তে দেবে:

```python
def order(item):
    with db:
        cursor = db.execute("INSERT INTO orders (item) VALUES (?)", (item,))
        db.execute("INSERT INTO outbox (message) VALUES (?)", (json.dumps({"order": cursor.lastrowid}),))

def postman(crash_before_marking=False):
    for row_id, message in db.execute("SELECT id, message FROM outbox WHERE sent = 0 ORDER BY id").fetchall():
        queue.append(json.loads(message))
        if crash_before_marking:
            return
        with db:
            db.execute("UPDATE outbox SET sent = 1 WHERE id = ?", (row_id,))

order("samosa")
postman(crash_before_marking=True)
postman()
print("queue:", queue)
```

```text [আউটপুট]
queue: [{'order': 2}, {'order': 2}]
```

খবর হারায়নি, কিন্তু **দুবার গেছে**, কারণ ডাকপিয়ন দাগ দেওয়ার আগে মরেছিল। এটি স্বাভাবিক, নাম **at-least-once**। গ্রহীতাকে তাই idempotent হতেই হবে:

```python
cooked, seen = [], set()
for message in queue:
    if message["order"] not in seen:
        seen.add(message["order"])
        cooked.append(message["order"])
print("cooked once:", cooked)
```

```text [আউটপুট]
cooked once: [2]
```

ডাকপিয়নের বদলে database-এর নিজের log পড়েও (Debezium ধরনের **CDC**) একই কাজ হয়।

**Outbox + idempotent গ্রহীতা** জোড়াটি মুখস্থ রাখুন। Microservice-এর জগতে এর চেয়ে কাজের জোড়া কম।

## বলুন তো, কোন ক্রম?

অর্ডারের ধাপ: (ক) দোকান থেকে মাল বের করা, (খ) টাকা কাটা, (গ) stock ধরে রাখা, (ঘ) "অর্ডার নিশ্চিত" SMS। Saga-তে কোন ক্রমে?

::: details উত্তর দেখুন
**গ → খ → ঘ → ক**, বা শেষ দুটি পাশাপাশি। আগে যা বিনা কষ্টে ফেরানো যায় (stock ছেড়ে দেওয়া), তারপর যা ফেরাতে একটু খরচ (refund), সবশেষে যা ফেরে না (SMS, মাল)।
:::

## সাধারণ ভুল

**১. Undo ব্যর্থ হতে পারে ভুলে যাওয়া।** Refund API-ও পড়তে পারে। Undo idempotent করুন, সফল না হওয়া পর্যন্ত চেষ্টা, শেষে মানুষকে ডাকুন।

**২. প্রতিটি HTTP ডাকের পর হাতে লেখা `if failed`।** তৃতীয় ধাপেই জট। ধাপের তালিকা আর একটি চালক রাখুন।

**৩. এক database-এ থাকা জিনিস দুই service-এ ভেঙে তারপর saga লেখা।** সবসময় একসাথে বদলায় এমন জিনিস **এক জায়গায়** রাখুন, সাধারণ transaction-ই সেরা।

## পাঁচ লাইনে সারাংশ

1. আলাদা database-এ এক `ROLLBACK` নেই।
2. 2PC-তে আয়োজক মরলে সবাই আটকে থাকে।
3. Saga: এগোও, আটকালে উল্টো ক্রমে উল্টো কাজ।
4. Database আর queue-তে আলাদা লেখা মানে একদিন অমিল।
5. Outbox + idempotent গ্রহীতা।

## নিজেকে যাচাই করুন

**১. "Exactly once" কি সম্ভব?**

::: details উত্তর
পাঠানো একবারে নিশ্চিত করা যায় না। কিন্তু at-least-once + idempotent = **ফল** একবার। সবাই সেটিকেই exactly-once বলে।
:::

**২. Saga চলার মাঝে অন্য কেউ ডেটা দেখলে?**

::: details উত্তর
দেখবে, isolation নেই। তাই `pending` status, বা আগে "ধরে রাখা" (reserve) তারপর পাকা।
:::

**৩. TCC কী?**

::: details উত্তর
Try-Confirm-Cancel। আগে সবাই ধরে রাখে (মেয়াদসহ), তারপর পাকা বা ছাড়া। Saga-র একটু কঠোর ভাই।
:::

## হাতে-কলমে

`saga`-তে undo ব্যর্থ হলে তিনবার চেষ্টা, তাতেও না হলে "মানুষ ডাকো" তালিকায় রাখুন।

::: details সমাধান
```python
needs_human = []

def undo_safely(name, undo, tries=3):
    for attempt in range(1, tries + 1):
        try:
            undo()
            return f"{name} undone on try {attempt}"
        except Exception:
            pass
    needs_human.append(name)
    return f"{name}: gave up"

answers = iter([False, True])
def flaky():
    if not next(answers):
        raise ConnectionError
def broken():
    raise ConnectionError

print(undo_safely("bus refund", flaky))
print(undo_safely("hotel refund", broken), "->", needs_human)
```

```text [আউটপুট]
bus refund undone on try 2
hotel refund: gave up -> ['hotel refund']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- 2PC-র দুর্বলতা কোথায়?
- Saga-তে কোন কাজ সবার শেষে?
- Dual write-এর সমস্যা আর তার ওষুধ?
