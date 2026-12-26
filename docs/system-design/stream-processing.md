# ৩৮. Stream Processing: চলতে চলতে হিসাব

> **এই অধ্যায় শেষে পারবেন:** Tumbling আর sliding window লিখতে, দেরিতে আসা ঘটনা watermark দিয়ে সামলাতে, আর batch না stream তা বাছতে।
>
> **আগে জানা দরকার:** [Event log](./event-log), [Batch](./batch-processing)

## গল্প দিয়ে শুরু

রাতের রিপোর্টে জানা গেল, দুপুর ১টা থেকে ৩টা চিনি ছিল না, ৪০ জন ফিরে গেছেন। জেনে লাভ কী, এখন তো রাত!

রিনা চান **চলতে চলতে** জানতে: "গত পাঁচ মিনিটে কতজন ফিরে গেলেন?" নদীর জল পুরোটা জমিয়ে মাপা নয়, বয়ে যেতে যেতেই মাপা।

## সহজ করে ভাবুন: নদীতে বালতি

নদী শেষ হয় না, তাই "মোট কত?" প্রশ্নের মানে নেই। মানে আছে "প্রতি মিনিটে কত?"-র। এই মিনিটের বালতির নাম **window**।

| Window | কেমন | উদাহরণ |
| --- | --- | --- |
| Tumbling | পাশাপাশি বালতি, ফাঁক নেই, ওপরে ওঠে না | প্রতি মিনিটের বিক্রি |
| Sliding | সরতে থাকা বালতি | "গত ৫ মিনিটে", প্রতি মুহূর্তে |
| Session | মানুষ থামলে শেষ | একজনের এক বারের ঘোরাঘুরি |

## কোডে দেখি

### ১. Tumbling window

```python
from collections import Counter, deque

events = [(3, "left"), (12, "left"), (15, "paid"), (61, "left"), (75, "left"), (119, "left"), (130, "paid")]

def tumbling(events, size):
    counts = Counter()
    for second, kind in events:
        if kind == "left":
            counts[second // size * size] += 1
    return dict(counts)

print(tumbling(events, 60))
```

```text [আউটপুট]
{0: 2, 60: 3}
```

### ২. Sliding window, আর alarm

```python
class LastSeconds:
    def __init__(self, size):
        self.size, self.times = size, deque()
    def add(self, now):
        self.times.append(now)
        while self.times[0] <= now - self.size:
            self.times.popleft()
        return len(self.times)

window = LastSeconds(60)
for second, kind in events:
    if kind == "left":
        count = window.add(second)
        print(f"{second:3} s: {count} left in the last minute" + (" <- ALARM" if count >= 3 else ""))
```

```text [আউটপুট]
  3 s: 1 left in the last minute
 12 s: 2 left in the last minute
 61 s: 3 left in the last minute <- ALARM
 75 s: 2 left in the last minute
119 s: 3 left in the last minute <- ALARM
```

Tumbling-এ ৫৯ আর ৬১ সেকেন্ডের দুটি ঘটনা আলাদা বালতিতে পড়ে যেত। Sliding তা ধরে, বদলে সব ঘটনা মনে রাখতে হয়।

### ৩. ঘটনার সময়, না পৌঁছানোর সময়

মিতু মেট্রোর সুড়ঙ্গে বসে ১২:০০-তে অর্ডার বাতিল করল, ফোন সেটি পাঠাল ১২:০৭-এ। কোন মিনিটে গুনব? **ঘটনার সময়ে** (event time)। কিন্তু তাহলে ১২:০০-র বালতি **বন্ধ** করব কখন?

**Watermark** হলো একটি বাজি: "যা দেখেছি তার সবচেয়ে নতুনটির চেয়ে ৩০ সেকেন্ডের বেশি পুরোনো আর আসবে না।"

```python
def windows(arrivals, size=60, patience=30):
    open_windows, closed, late, newest = Counter(), {}, [], 0
    for event_time in arrivals:
        newest = max(newest, event_time)
        start = event_time // size * size
        if start in closed:
            late.append(event_time)
        else:
            open_windows[start] += 1
        for s in [s for s in open_windows if s + size <= newest - patience]:
            closed[s] = open_windows.pop(s)
            print(f"  at {newest}: window {s}-{s + size} closed with {closed[s]}")
    return dict(open_windows), late

arrivals = [5, 40, 62, 58, 80, 95, 50, 130]
print("still open, too late:", windows(arrivals))
```

```text [আউটপুট]
  at 95: window 0-60 closed with 3
still open, too late: ({60: 3, 120: 1}, [50])
```

৫৮ দেরিতে এসেও ঢুকেছে, কারণ ধৈর্য ছিল। ৫০ এসেছে বালতি বন্ধের পরে।

ধৈর্য বাড়ালে ঠিক, কিন্তু উত্তর দেরিতে। কমালে দ্রুত, কিন্তু কিছু বাদ। দেরিতে আসাদের কী করবেন তা-ও ঠিক করুন: ফেলে দেওয়া, আলাদা জমানো, বা আগের উত্তরটি **শুধরে** আবার পাঠানো।

### ৪. মাঝপথে মরলে

গোনাটি থাকে memory-তে। মরলে? মাঝে মাঝে **checkpoint**: "এই offset পর্যন্ত পড়েছি, আর তখন গোনা ছিল এত", দুটি **একসাথে** লেখা।

```python
stream = list(range(1, 11))

def run(checkpoint=None, die_at=None):
    offset, total = checkpoint or (0, 0)
    saved = (offset, total)
    while offset < len(stream):
        if offset == die_at:
            return "died", saved
        total += stream[offset]
        offset += 1
        if offset % 4 == 0:
            saved = (offset, total)
    return "finished", (offset, total)

state, saved = run(die_at=7)
print(state, "last checkpoint", saved)
print(run(saved), "| the right answer is", sum(stream))
```

```text [আউটপুট]
died last checkpoint (4, 10)
('finished', (10, 55)) | the right answer is 55
```

Offset আর গোনা একসাথে জমে, তাই মাঝের তিনটি আবার পড়া হলেও দুবার যোগ হয় না। Flink ধরনের system-এর "exactly-once"-এর রহস্য এটুকুই। তবে বাইরে পাঠানো SMS তবু দুবার যেতে পারে।

## Batch, stream, না দুটোই

| | Batch | Stream |
| --- | --- | --- |
| উত্তর আসে | ঘণ্টা পরে | সেকেন্ডে |
| ভুল সারানো | আবার চালান | কঠিন, log পেছাতে হয় |
| চালানো | সহজ | সব সময় জেগে থাকতে হয় |
| মানায় | হিসাব, রিপোর্ট | জালিয়াতি ধরা, alert, live গোনা |

আগে দুটো পাশাপাশি রাখত (**Lambda architecture**): দ্রুত আন্দাজ + রাতে ঠিক হিসাব, কিন্তু একই যুক্তি দুবার লিখতে হয়। এখন অনেকে শুধু stream রাখেন, আর নতুন করে হিসাব লাগলে log শুরু থেকে চালান (**Kappa**)।

জিজ্ঞেস করুন: **"দশ মিনিট পরে জানলে কেউ কি অন্য কিছু করত?"** না হলে batch।

## বলুন তো, কোন window?

(ক) প্রতি ঘণ্টার মোট বিক্রি, বোর্ডে লেখা হবে। (খ) এক IP গত ৬০ সেকেন্ডে ১০০-র বেশি চেষ্টা করলে আটকাও। (গ) একজন মানুষ একবারে গড়ে কত মিনিট app-এ থাকেন।

::: details উত্তর দেখুন
ক: tumbling, ১ ঘণ্টা। খ: sliding, ৬০ সেকেন্ড ([অধ্যায় ৪২](./rate-limiting))। গ: session, ধরুন ৩০ মিনিট চুপ থাকলে শেষ।
:::

## সাধারণ ভুল

**১. পৌঁছানোর সময় ধরে গোনা।** একদিন network আটকে গেলে "১২:৩০-এ বিক্রি শূন্য, ১২:৪০-এ পাহাড়", যা কখনো ঘটেনি।

**২. একটি চুপ থাকা partition।** তার watermark এগোয় না, তাই কোনো বালতিই বন্ধ হয় না। চুপ থাকলে তাকে বাদ দিয়ে হিসাব।

**৩. State-এর সীমা না রাখা।** প্রতিটি user-এর জন্য চিরকাল কিছু মনে রাখলে memory শেষ। মেয়াদ দিন।

## পাঁচ লাইনে সারাংশ

1. নদীর মোট হয় না, বালতির মোট হয়।
2. Tumbling পাশাপাশি, sliding সরে, session থামলে শেষ।
3. ঘটনার সময় ধরুন, পৌঁছানোর নয়।
4. Watermark: কতক্ষণ দেরি সহ্য করবেন, সেই বাজি।
5. Offset আর গোনা একসাথে জমান।

## নিজেকে যাচাই করুন

**১. Flink, Kafka Streams, Spark, তফাত?**

::: details উত্তর
Kafka Streams আপনার app-এর ভেতরের library। Flink আলাদা cluster, বড় state আর সময়ে সেরা। Spark ছোট ছোট batch করে, তাই একটু বেশি দেরি।
:::

**২. দুটি stream মেলানো (join)?**

::: details উত্তর
দুটোই একটি সময় পর্যন্ত মনে রাখে: "click-এর ১০ মিনিটের মধ্যে কেনা"।
:::

**৩. ছোট app-এ কী করব?**

::: details উত্তর
Redis-এ মিনিট ধরে counter (`INCR views:12:05`, মেয়াদসহ)। বেশির ভাগ "real-time dashboard" এতেই হয়।
:::

## হাতে-কলমে

Session window লিখুন: একজনের click-এর সময়গুলো থেকে, ৩০ মিনিটের বেশি চুপ থাকলে নতুন session।

::: details সমাধান
```python
def sessions(minutes, gap=30):
    out = []
    for m in minutes:
        if out and m - out[-1][-1] <= gap:
            out[-1].append(m)
        else:
            out.append([m])
    return [(s[0], s[-1], len(s)) for s in out]

print(sessions([0, 5, 12, 70, 75, 200]))
```

```text [আউটপুট]
[(0, 12, 3), (70, 75, 2), (200, 200, 1)]
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন রকম window আর একটি করে কাজ?
- সুড়ঙ্গের মিতুর ঘটনাটি কোন মিনিটে, আর কেন সমস্যা?
- কখন stream নয়, batch?
