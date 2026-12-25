# ৩৪. Message Queue: পরে করব, ভুলব না

> **এই অধ্যায় শেষে পারবেন:** কখন কাজ queue-তে দেবেন তা বলতে, আর ack, retry, dead letter queue ও backpressure দিয়ে একটি নির্ভরযোগ্য queue বানাতে।
>
> **আগে জানা দরকার:** [Idempotency](./idempotency)

## গল্প দিয়ে শুরু

দুপুরের ভিড়ে রিনা অর্ডার শুনে নিজেই চা বানাতে যেতেন, আর লাইন দাঁড়িয়ে থাকত। এখন তিনি অর্ডার একটি **চিরকুটে** লিখে পেরেকে গেঁথে দেন, আর বলেন, "হয়ে যাচ্ছে, বসুন!" পেছনে করিম একটি একটি করে চিরকুট তোলে।

ভিড় বাড়লে চিরকুট জমে, কিন্তু কেউ ফিরে যায় না। করিম অসুস্থ হলে চিরকুট হারায় না। ভিড় কমলে সে ধরে ফেলে। পেরেকটিই queue।

## সহজ করে ভাবুন: কোন কাজ চিরকুটে যায়

জিজ্ঞেস করুন: **"মানুষটির কি ফলের জন্য এখনই দাঁড়াতে হবে?"**

| এখনই (সরাসরি) | পরে (queue) |
| --- | --- |
| দাম দেখানো | SMS, email |
| Password মেলানো | ছবি ছোট করা, ভিডিও বদলানো |
| Seat আছে কি না | মাসের রিপোর্ট |
| | অন্য service-কে খবর দেওয়া |

```mermaid
flowchart LR
  A[App] -- অর্ডার ৪২ --> Q[[Queue]]
  Q --> W1[Worker ১]
  Q --> W2[Worker ২]
  W2 -. বারবার ব্যর্থ .-> D[[Dead letter queue]]
```

## কোডে দেখি

### ১. ভিড় সমান করা

```python
def run(arrivals, per_minute):
    waiting, worst, finished_at = 0, 0, 0
    for minute, arrive in enumerate(arrivals + [0] * 100):
        waiting = max(0, waiting + arrive - per_minute)
        worst = max(worst, waiting)
        if waiting:
            finished_at = minute + 1
    return worst, finished_at

lunch = [20, 20, 100, 100, 100, 20, 20]
for speed in (100, 60, 30):
    worst, done = run(lunch, speed)
    print(f"worker does {speed:3}/min: longest queue {worst:3}, all done by minute {done}")
```

```text [আউটপুট]
worker does 100/min: longest queue   0, all done by minute 0
worker does  60/min: longest queue 120, all done by minute 7
worker does  30/min: longest queue 210, all done by minute 13
```

Queue ছাড়া ১০০-র জন্য লোক রাখতে হতো, সারাদিন। Queue দিয়ে ৬০-এই চলে, শুধু ভিড়ের কাজ একটু দেরিতে শেষ হয়। একে বলে **load leveling**।

### ২. Ack: "হাতে নিয়েছি" নয়, "শেষ করেছি"

```python
from collections import deque

class Queue:
    def __init__(self, visibility=30, max_tries=3):
        self.ready, self.taken, self.dead = deque(), {}, []
        self.now, self.visibility, self.max_tries = 0, visibility, max_tries
        self.tries = {}
    def send(self, message):
        self.ready.append(message)
    def receive(self):
        for message, deadline in list(self.taken.items()):
            if self.now >= deadline:
                del self.taken[message]
                (self.dead if self.tries[message] >= self.max_tries else self.ready).append(message)
        if not self.ready:
            return None
        message = self.ready.popleft()
        self.tries[message] = self.tries.get(message, 0) + 1
        self.taken[message] = self.now + self.visibility
        return message
    def ack(self, message):
        self.taken.pop(message, None)

q = Queue()
q.send("order 1")
print("worker A takes:", q.receive(), "... and dies")
print("worker B sees :", q.receive())
q.now = 31
print("after 30 s B  :", q.receive())
q.ack("order 1")
q.now = 100
print("after the ack :", q.receive())
```

```text [আউটপুট]
worker A takes: order 1 ... and dies
worker B sees : None
after 30 s B  : order 1
after the ack : None
```

Message তুললে সেটি মোছা হয় না, শুধু **লুকানো** হয়। Ack না এলে আবার বেরোয়। তাই worker মরলে কাজ হারায় না।

উল্টো পিঠ: worker কাজ শেষ করে ack-এর ঠিক আগে মরলে কাজটি **দুবার** হবে। Queue-র স্বাভাবিক প্রতিশ্রুতি **at-least-once**, তাই worker-কে [idempotent](./idempotency) হতেই হবে।

| প্রতিশ্রুতি | কীভাবে | কোথায় |
| --- | --- | --- |
| At-most-once | আগে ack, পরে কাজ | হারালে চলে (মাপ, log) |
| **At-least-once** | আগে কাজ, পরে ack | প্রায় সব জায়গায় |
| "Exactly-once" | at-least-once + idempotent | টাকা |

### ৩. বিষাক্ত message আর DLQ

একটি অর্ডারের ঠিকানা ভাঙা, যতবার তোলা হয় worker crash করে:

```python
q = Queue(visibility=10, max_tries=3)
for m in ("ok 1", "BROKEN", "ok 2"):
    q.send(m)

done = []
while q.ready or q.taken:
    message = q.receive()
    if message is None:
        q.now += 10
        continue
    if message == "BROKEN":
        continue
    done.append(message)
    q.ack(message)

print("done:", done, "| dead letters:", q.dead, "after", q.tries["BROKEN"], "tries")
```

```text [আউটপুট]
done: ['ok 1', 'ok 2'] | dead letters: ['BROKEN'] after 3 tries
```

**Dead letter queue** না থাকলে ভাঙা চিরকুটটি অনন্তকাল ঘুরত। DLQ-তে কিছু এলে alert দিন, কারণ সেটি হয় bug, নয় হারানো অর্ডার।

### ৪. Backpressure: পেরেক ভরে গেলে

আসছে ১০০, শেষ হয় ৮০। Queue সমস্যাটি **লুকায়**, সারায় না:

```python
class Bounded:
    def __init__(self, limit):
        self.items, self.limit = deque(), limit
    def offer(self, item):
        if len(self.items) >= self.limit:
            return False
        self.items.append(item)
        return True

box, refused = Bounded(limit=500), 0
for minute in range(60):
    for n in range(100):
        refused += not box.offer(n)
    for _ in range(min(80, len(box.items))):
        box.items.popleft()
print("waiting:", len(box.items), "| told 'try later':", refused)
print("a new item waits about", round(len(box.items) / 80, 1), "minutes")
```

```text [আউটপুট]
waiting: 420 | told 'try later': 780
a new item waits about 5.2 minutes
```

সীমা না থাকলে ১২০০ জমত, আর প্রত্যেকে অপেক্ষা করত আরও বেশি। সীমায় পৌঁছে "পরে আসুন" বলা, কম জরুরি কাজ ফেলে দেওয়া, বা worker বাড়ানো: তিনটিই চুপচাপ জমার চেয়ে ভালো।

**একটি মাপ চোখে রাখুন: সবচেয়ে পুরোনো message-টির বয়স।** সংখ্যা ১০ হাজার হলেও বয়স ২ সেকেন্ড হলে সব ঠিক।

## ক্রম আর অগ্রাধিকার

Worker একজনের বেশি হলেই ক্রম ভাঙে: "অর্ডার বাতিল" আগে শেষ, "অর্ডার নতুন" পরে। সবার ক্রম লাগে না, লাগে **একই অর্ডারের** ক্রম। তাই একই চাবির সব এক worker-এ ([অধ্যায় ৩৫](./event-log))।

জরুরি আর সাধারণ কাজ এক queue-তে মেশাবেন না। OTP-র SMS দশ হাজার প্রচারের SMS-এর পেছনে দাঁড়ালে কেউ login-ই করতে পারবেন না। আলাদা queue, আলাদা worker।

## বলুন তো, কোনটি queue-তে?

(ক) Signup-এর স্বাগত email। (খ) Card-এর payment, ফল দেখে টিকিট দিতে হবে। (গ) ভিডিও ৫ রকম আকারে বদলানো। (ঘ) ঝুড়ির মোট দাম।

::: details উত্তর দেখুন
ক, গ: queue। ঘ: সরাসরি। **খ:** দুভাবেই হয়। সাধারণত সরাসরি, timeout আর idempotency key-সহ। খুব ভিড়ে (concert টিকিট): queue-তে রেখে "আপনার অনুরোধ চলছে" দেখানো, ফল আসে [SSE](./realtime)-তে।
:::

## সাধারণ ভুল

**১. Message-এ পুরো ছবি ভরা।** Queue ছোট চিরকুটের জন্য। ছবি object storage-এ, message-এ চাবি।

**২. কাজ শুরুর আগেই ack।** Worker মরলে কাজ হাওয়া।

**৩. Visibility timeout কাজের চেয়ে ছোট।** ৩০ সেকেন্ডের সময়সীমা, কাজ ৬০ সেকেন্ডের: দ্বিতীয় worker-ও একই কাজ ধরবে। সীমা বড় করুন বা চলতে চলতে বাড়ান।

## পাঁচ লাইনে সারাংশ

1. "এখনই ফল লাগবে?" না হলে queue।
2. Queue ভিড় সমান করে, আর মরা worker-এর কাজ বাঁচায়।
3. কাজ শেষে ack, আর worker idempotent।
4. বারবার ব্যর্থ হলে DLQ, সাথে alert।
5. সীমা দিন, আর সবচেয়ে পুরোনোটির বয়স দেখুন।

## নিজেকে যাচাই করুন

**১. Database-কে queue বানানো যায়?**

::: details উত্তর
ছোট পরিসরে বেশ ভালো: `SELECT ... FOR UPDATE SKIP LOCKED`। আরেকটি system চালাতে হয় না, আর অর্ডার লেখা ও কাজ রাখা এক transaction-এ হয়।
:::

**২. RabbitMQ, SQS, Redis, কোনটি?**

::: details উত্তর
Cloud-এ থাকলে SQS (কিছু চালাতে হয় না)। জটিল পথ-ভাগ চাইলে RabbitMQ। আগে থেকে Redis থাকলে হালকা কাজে সেটিই।
:::

**৩. Producer কি জানবে কাজ শেষ হলো?**

::: details উত্তর
সরাসরি নয়। একটি job id দিন, status আলাদা জায়গায় লেখা থাকুক, client সেটি দেখুক।
:::

## হাতে-কলমে

`Queue` দিয়ে এমন worker লিখুন যেটি একই অর্ডারের SMS একবারই পাঠায়, message দুবার এলেও।

::: details সমাধান
```python
q = Queue(visibility=10)
sent, already = [], set()

def worker(die_before_ack=False):
    message = q.receive()
    if message is None:
        return
    if message not in already:
        already.add(message)
        sent.append(message)
    if not die_before_ack:
        q.ack(message)

q.send("sms for order 7")
worker(die_before_ack=True)
q.now = 11
worker()
print(sent, "| left in the queue:", len(q.ready) + len(q.taken))
```

```text [আউটপুট]
['sms for order 7'] | left in the queue: 0
```

আসল জীবনে `already` থাকে database-এ, unique চাবি দিয়ে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- পেরেক আর চিরকুটের গল্পে তিনটি লাভ বলুন।
- Ack কখন, আর আগে দিলে কী হয়?
- DLQ কেন, আর backpressure কেন?
