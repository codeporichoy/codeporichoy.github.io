# ৩৫. Kafka-র মতো Log: পড়লেও মোছে না

> **এই অধ্যায় শেষে পারবেন:** Queue আর log-এর তফাত বলতে, partition ও consumer group চালিয়ে দেখাতে, আর কোনটি কখন তা বাছতে।
>
> **আগে জানা দরকার:** [Message queue](./message-queues)

## গল্প দিয়ে শুরু

পেরেকের চিরকুট একজন তুললেই শেষ। কিন্তু এখন অর্ডারের খবর চান তিনজন: রান্নাঘর, হিসাবরক্ষক, আর যিনি "আজ কী বেশি বিক্রি হলো" বোর্ড লেখেন। তিনটি চিরকুট লেখা হবে?

রিনা উপায় বদলালেন। একটি **খাতা**: সব অর্ডার পরপর লেখা, কেউ ছেঁড়ে না। তিনজনে নিজের নিজের **বুকমার্ক** রাখেন। নতুন কেউ এলে প্রথম পাতা থেকেও পড়তে পারেন।

## সহজ করে ভাবুন: চিরকুট, না খাতা

| | Queue (RabbitMQ, SQS) | Log (Kafka, Redpanda) |
| --- | --- | --- |
| পড়ার পরে | মুছে যায় | থাকে, মেয়াদ পর্যন্ত |
| কে মনে রাখে কোথায় ছিলাম | Broker | পাঠক নিজে (offset) |
| একাধিক দল | প্রতিটির আলাদা queue | এক খাতা, আলাদা বুকমার্ক |
| পুরোনো আবার পড়া | না | হ্যাঁ, বুকমার্ক পেছান |
| ক্রম | কঠিন | এক partition-এর ভেতরে নিশ্চিত |
| ভালো | কাজ ভাগ করা | ঘটনা ছড়ানো, ইতিহাস, বিশাল পরিমাণ |

## কোডে দেখি

### ১. খাতা আর বুকমার্ক

```python
import zlib
from collections import defaultdict

class Topic:
    def __init__(self, partitions):
        self.partitions = [[] for _ in range(partitions)]
        self.offsets = defaultdict(int)
    def send(self, key, value):
        p = zlib.crc32(key.encode()) % len(self.partitions)
        self.partitions[p].append((key, value))
        return p, len(self.partitions[p]) - 1
    def poll(self, group, p, limit=100):
        start = self.offsets[group, p]
        return self.partitions[p][start:start + limit]
    def commit(self, group, p, count):
        self.offsets[group, p] += count

orders = Topic(partitions=3)
for key, value in [("order1", "created"), ("order2", "created"), ("order1", "paid"), ("order3", "created"), ("order1", "cancelled")]:
    orders.send(key, value)

for n, records in enumerate(orders.partitions):
    print("partition", n, records)
```

```text [আউটপুট]
partition 0 [('order1', 'created'), ('order1', 'paid'), ('order1', 'cancelled')]
partition 1 [('order2', 'created')]
partition 2 [('order3', 'created')]
```

একই চাবি **সব সময় একই partition-এ**, তাই `order1`-এর তিন ঘটনা ঠিক ক্রমে। আলাদা অর্ডারের মধ্যে ক্রমের কোনো প্রতিশ্রুতি নেই, আর লাগেও না।

### ২. দুই দল, একই খাতা

```python
def drain(group):
    seen = []
    for p in range(len(orders.partitions)):
        records = orders.poll(group, p)
        seen += records
        orders.commit(group, p, len(records))
    return seen

print("kitchen   :", len(drain("kitchen")), "events, then", len(drain("kitchen")))
print("accounting:", len(drain("accounting")), "events")
for p in range(3):
    orders.offsets["accounting", p] = 0
print("replay    :", len(drain("accounting")), "events again")
```

```text [আউটপুট]
kitchen   : 5 events, then 0
accounting: 5 events
replay    : 5 events again
```

হিসাবের code-এ bug ছিল? সারিয়ে বুকমার্ক শুরুতে নিন, সব আবার হিসাব। Queue-তে এটি অসম্ভব।

### ৩. Consumer group: এক দলে ভাগ করে পড়া

```python
def assign(partitions, members):
    plan = {m: [] for m in members}
    for p in range(partitions):
        plan[members[p % len(members)]].append(p)
    return plan

print(assign(6, ["a", "b"]))
print(assign(6, ["a", "b", "c", "d"]))
print(assign(3, ["a", "b", "c", "d"]))
```

```text [আউটপুট]
{'a': [0, 2, 4], 'b': [1, 3, 5]}
{'a': [0, 4], 'b': [1, 5], 'c': [2], 'd': [3]}
{'a': [0], 'b': [1], 'c': [2], 'd': []}
```

এক partition এক সময়ে দলের **একজনই** পড়ে, তাই ক্রম থাকে। শেষ লাইনে `d` বেকার: **partition-এর চেয়ে বেশি পাঠক দিলে লাভ নেই।** তাই partition একটু বেশি নিয়েই শুরু করা হয় (যেমন ১২ বা ২৪), পরে বাড়ালে চাবির ঠিকানা বদলে যায়।

কেউ এলে বা মরলে আবার ভাগ হয়, নাম **rebalance**। তখন অল্প সময় পড়া থামে।

### ৪. আগে commit, না আগে কাজ?

```python
def consume(commit_first):
    t = Topic(1)
    for n in range(4):
        t.send("k", n)
    done = []
    for attempt in ("crash at 2", "after restart"):
        while batch := t.poll("g", 0, 1):
            value = batch[0][1]
            crash = attempt == "crash at 2" and value == 2
            if commit_first:
                t.commit("g", 0, 1)
                if crash: break
                done.append(value)
            else:
                done.append(value)
                if crash: break
                t.commit("g", 0, 1)
    return done

print("commit first:", consume(True), "<- 2 is lost")
print("work first  :", consume(False), "<- 2 twice")
```

```text [আউটপুট]
commit first: [0, 1, 3] <- 2 is lost
work first  : [0, 1, 2, 2, 3] <- 2 twice
```

হারানোর চেয়ে দুবার ভালো, কারণ দুবার সামলানো যায়।

### ৫. Kafka এত দ্রুত কেন

শুধু শেষে যোগ, পরপর পড়া (disk পরপর পড়ায় দারুণ), অনেকগুলো একসাথে পাঠানো, আর প্রতি message-এর আলাদা হিসাব না রাখা। একটি মাঝারি cluster সেকেন্ডে লাখ লাখ ঘটনা নেয়।

প্রতিটি partition-এর copy কয়েক broker-এ থাকে। `acks=all` + `min.insync.replicas=2` মানে অন্তত দুজন না পেলে "হয়েছে" নয় ([অধ্যায় ১৮](./replication)-এর semi-sync মনে করুন)।

## Pub/Sub: খবর ছড়ানো

একজন বলেন, যতজন আগ্রহী সবাই শোনেন, আর বক্তা জানেনই না কে শুনছেন। এটি **ধরন**, যন্ত্র নয়:

| যন্ত্র | অনুপস্থিত থাকলে খবর পাবেন? |
| --- | --- |
| Redis Pub/Sub | না, শুধু যাঁরা এখন শুনছেন |
| RabbitMQ (fanout exchange) | হ্যাঁ, আপনার queue-তে জমে |
| Kafka | হ্যাঁ, বুকমার্ক থেকে |
| SNS → SQS | হ্যাঁ |

## বলুন তো, কোনটি?

(ক) ছবি ছোট করার কাজ, ১০ জন worker, প্রতিটি একবার। (খ) প্রতিটি click, পড়বে analytics, recommendation, fraud, তিন দল। (গ) Chat server-দের মাঝে "এই মেসেজটি পৌঁছাও", হারালে client আবার আনবে। (ঘ) পাঁচ বছরের অর্ডারের ঘটনা, নতুন হিসাব চালাতে হবে।

::: details উত্তর দেখুন
ক: **queue**। খ: **log**। গ: **Redis Pub/Sub**, সবচেয়ে হালকা। ঘ: **log** লম্বা মেয়াদে, বা সস্তা object storage-এ জমানো ঘটনা।
:::

## সাধারণ ভুল

**১. চাবি না দিয়ে পাঠানো, তারপর ক্রম আশা করা।** চাবি ছাড়া যেকোনো partition-এ যায়। যাদের ক্রম লাগবে তাদের একই চাবি।

**২. একটি জনপ্রিয় চাবি।** বিশাল এক দোকান এক partition ডুবিয়ে দেবে। [অধ্যায় ১৯](./sharding)-এর hot spot, একই ওষুধ।

**৩. ছোট app-এ Kafka।** চালানো, পাহারা দেওয়া, শেখা, সবই ভারী। দিনে কয়েক লাখ message-এ সাধারণ queue বা PostgreSQL যথেষ্ট।

## পাঁচ লাইনে সারাংশ

1. Queue: কাজ ভাগ, পড়লে মোছে।
2. Log: ঘটনা জমে, প্রত্যেকের নিজের বুকমার্ক।
3. একই চাবি = একই partition = ক্রম ঠিক।
4. দলে পাঠক partition-এর চেয়ে বেশি হলে বাকিরা বেকার।
5. আগে কাজ, পরে commit।

## নিজেকে যাচাই করুন

**১. Consumer lag কী?**

::: details উত্তর
খাতার শেষ আর বুকমার্কের তফাত। বাড়তেই থাকলে পাঠক পেরে উঠছে না, alert দিন।
:::

**২. Log কতদিন রাখব?**

::: details উত্তর
সাধারণত ৭ দিন, দরকারে চিরকাল। "Compacted" topic প্রতিটি চাবির শুধু সবশেষ মান রাখে।
:::

**৩. Partition বাড়ানো যায়?**

::: details উত্তর
যায়, কমানো যায় না। আর বাড়ালে একই চাবির নতুন ঘটনা অন্য partition-এ, মাঝের কিছুক্ষণ ক্রম ভাঙতে পারে।
:::

## হাতে-কলমে

তিনটি partition-এর `Topic`-এ তিনটি অর্ডারের ঘটনা পাঠান, আর প্রমাণ করুন প্রতিটি অর্ডারের ক্রম ঠিক আছে, যদিও মোট ক্রম বদলেছে।

::: details সমাধান
```python
t = Topic(3)
sent = [(f"order{n % 3}", step) for step in ("created", "paid", "sent") for n in range(3)]
for key, value in sent:
    t.send(key, value)
read = [r for p in t.partitions for r in p]
only = lambda events, key: [v for k, v in events if k == key]
print("same overall order :", read == sent)
print("same order per key :", all(only(read, k) == only(sent, k) for k, _ in sent))
```

```text [আউটপুট]
same overall order : False
same order per key : True
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চিরকুট আর খাতার চারটি তফাত?
- Partition আর পাঠকের সংখ্যার সম্পর্ক?
- Redis Pub/Sub-এ অনুপস্থিত থাকলে কী হয়?
