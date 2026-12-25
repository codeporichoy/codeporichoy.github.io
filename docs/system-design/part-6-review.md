# 🛠 Part 6: Project ও Revision

পাঁচ অধ্যায় জুড়ে একটি ছোট event platform: অর্ডারের খাতা, তিন দল পাঠক, মাঝপথে মরা, দুবার আসা, আর শেষে নিজের হিসাব নিজে মেলানো।

## Project: রিনার event platform

### ধাপ ১: Disk-এ একটি log

```python
import json, os

class Log:
    def __init__(self, folder):
        self.folder = folder
        os.makedirs(folder, exist_ok=True)
        self.path = os.path.join(folder, "events.jsonl")
        open(self.path, "a").close()
    def append(self, event):
        with open(self.path, "a") as f:
            f.write(json.dumps(event) + "\n")
    def read(self, group):
        done = self.offset(group)
        with open(self.path) as f:
            for number, line in enumerate(f):
                if number >= done:
                    yield number, json.loads(line)
    def offset(self, group):
        try:
            with open(os.path.join(self.folder, group)) as f:
                return int(f.read())
        except FileNotFoundError:
            return 0
    def commit(self, group, number):
        temporary = os.path.join(self.folder, group + ".new")
        with open(temporary, "w") as f:
            f.write(str(number + 1))
        os.replace(temporary, os.path.join(self.folder, group))

log = Log("shop")
menu = [("tea", 10), ("samosa", 12), ("tea", 10), ("cake", 40), ("tea", 10), ("POISON", None)]
for n, (item, price) in enumerate(menu, 1):
    log.append({"id": n, "minute": n * 20, "item": item, "price": price})
print("events:", sum(1 for _ in log.read("anyone")))
```

```text [আউটপুট]
events: 6
```

### ধাপ ২: পাঠক, retry আর DLQ-সহ

```python
def consume(log, group, handler, dead, tries=3, die_after=None):
    handled = 0
    for number, event in log.read(group):
        for attempt in range(1, tries + 1):
            try:
                handler(event)
                break
            except Exception as error:
                if attempt == tries:
                    dead.append((group, event["id"], type(error).__name__))
        handled += 1
        if handled == die_after:
            return f"died after event {event['id']}, before the commit"
        log.commit(group, number)
    return f"up to date at {log.offset(group)}"

dead, cooked = [], []

def kitchen(event):
    if event["item"] == "POISON":
        raise ValueError("no such item")
    cooked.append(event["id"])

print(consume(log, "kitchen", kitchen, dead, die_after=3))
print(consume(log, "kitchen", kitchen, dead))
print("cooked:", cooked, "| dead letters:", dead)
```

```text [আউটপুট]
died after event 3, before the commit
up to date at 6
cooked: [1, 2, 3, 3, 4, 5] | dead letters: [('kitchen', 6, 'ValueError')]
```

৩ নম্বর অর্ডার **দুবার** রান্না হলো! কারণ কাজের পরে, commit-এর আগে মরেছিল।

### ধাপ ৩: Idempotent পাঠক

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE sales (event_id INTEGER PRIMARY KEY, hour INT, item TEXT, price INT)")

def accounting(event):
    with db:
        db.execute("INSERT OR IGNORE INTO sales VALUES (?, ?, ?, ?)",
                   (event["id"], event["minute"] // 60, event["item"], event["price"]))

print(consume(log, "accounting", accounting, dead, die_after=3))
print(consume(log, "accounting", accounting, dead))
print(db.execute("SELECT COUNT(*), SUM(price) FROM sales").fetchone())
```

```text [আউটপুট]
died after event 3, before the commit
up to date at 6
(6, 82)
```

এবারও মাঝপথে মরেছে, এবারও ৩ নম্বর দুবার এসেছে, কিন্তু হিসাব ঠিক। তফাত শুধু `event_id PRIMARY KEY`।

### ধাপ ৪: Window, আর শুরু থেকে আবার

```python
print("per hour:", db.execute("SELECT hour, COUNT(*), SUM(price) FROM sales WHERE price IS NOT NULL GROUP BY hour").fetchall())

db.execute("DELETE FROM sales")
os.remove(os.path.join("shop", "accounting"))
consume(log, "accounting", accounting, dead)
print("rebuilt :", db.execute("SELECT COUNT(*), SUM(price) FROM sales").fetchone())
```

```text [আউটপুট]
per hour: [(0, 2, 22), (1, 3, 60)]
rebuilt : (6, 82)
```

টেবিল মুছে, বুকমার্ক মুছে, আবার চালিয়ে হুবহু একই ফল। Read model তাই ভয় ছাড়া ভাঙা যায়।

### নিজে বাড়ান

- দুটি partition করুন (`events-0.jsonl`, `events-1.jsonl`), চাবি `item`।
- Lag ছাপান: `মোট − offset`, প্রতিটি দলের।
- DLQ-র ঘটনা সারিয়ে আবার চালানোর একটি function লিখুন।

## মিশ্র প্রশ্ন

**১. Queue-তে ৫০ হাজার message জমে আছে। এ কি বিপদ?**

::: details উত্তর
সংখ্যা দেখে বলা যায় না। সবচেয়ে পুরোনোটির বয়স দেখুন, আর বাড়ছে না কমছে। ২ সেকেন্ডের পুরোনো আর কমছে, তাহলে শান্তি।
:::

**২. OTP আসতে দশ মিনিট লাগছে, যেদিন marketing SMS পাঠায়।**

::: details উত্তর
এক queue-তে সব। জরুরির আলাদা queue আর worker দিন।
:::

**৩. ৬ partition, ১০ consumer। কতজন কাজ করে?**

::: details উত্তর
৬ জন। বাকি ৪ জন বসে আছেন, কেউ মরলে জায়গা নেবেন।
:::

**৪. Dashboard-এ বিক্রি আসল হিসাবের চেয়ে সামান্য বেশি। প্রথম সন্দেহ?**

::: details উত্তর
কোনো event দুবার গোনা হয়েছে। Event id দিয়ে idempotent করুন, তারপর log শুরু থেকে চালিয়ে আবার বানান।
:::

**৫. (Part 5 থেকে) অর্ডার লেখা আর Kafka-য় পাঠানো, মাঝে app মরল। কী করবেন?**

::: details উত্তর
Outbox: খবরটি একই transaction-এ database-এ, আলাদা ডাকপিয়ন পাঠাবে। বা CDC।
:::

**৬. (Part 3 থেকে) Boss-এর রিপোর্ট চলার সময় checkout ধীর। দুটি সমাধান, সস্তাটি আগে।**

::: details উত্তর
আগে রিপোর্ট read replica-তে। তারপরও কষ্ট হলে কলাম ধরা warehouse।
:::

**৭. (Part 4 থেকে) View গোনা প্রতি সেকেন্ডে লাখ বার, database কাঁদছে।**

::: details উত্তর
Write-back: memory বা Redis-এ গুনে কয়েক সেকেন্ড পরপর একবার লিখুন। বা event stream-এ ফেলে window ধরে যোগ।
:::

## রিভিশন

- [ ] কোন কাজ queue-তে যাবে এক প্রশ্নে বলতে পারি
- [ ] চিরকুট আর খাতার তফাত বলতে পারি
- [ ] At-least-once + idempotent কেন যথেষ্ট, বোঝাতে পারি
- [ ] Map, shuffle, reduce একটি গল্পে বলতে পারি
- [ ] Watermark কেন বাজি, বলতে পারি

সবগুলো পারলে [Part 7: Architecture ও নির্ভরযোগ্যতা](./microservices)।
