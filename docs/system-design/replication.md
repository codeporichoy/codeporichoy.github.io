# ১৮. Replication: খাতার copy

> **এই অধ্যায় শেষে পারবেন:** Leader-follower replication চালিয়ে দেখাতে, পুরোনো ডেটা পড়ার সমস্যা চিনে সারাতে, আর failover-এ কী হারাতে পারে বলতে।
>
> **আগে জানা দরকার:** [Availability](./availability), [Transaction](./transactions)

## গল্প দিয়ে শুরু

রিনার খাতা একটিই। চা পড়ে ভিজলে সব শেষ, আর দশজন একসাথে দেখতে চাইলে লাইন। তাই তিনি দুজনকে বসালেন, যাঁরা সারাক্ষণ খাতা দেখে নিজের খাতায় টোকেন।

এখন দেখতে চাইলে যেকোনো খাতা। কিন্তু মিতু এইমাত্র শোধ করে copy-খাতায় দেখল, "বাকি ৫০০"। টুকতে এখনো দুই সেকেন্ড বাকি।

## সহজ করে ভাবুন: মূল খাতা আর নকলনবিশ

```mermaid
flowchart LR
  W[লেখা] --> L[(Leader)]
  L -- log --> F1[(Follower ১)]
  L -- log --> F2[(Follower ২)]
  R1[পড়া] --> F1
  R2[পড়া] --> F2
```

তিন কারণে copy: **বাঁচা** (একটি নষ্ট হলে অন্যটি), **পড়া ভাগ** (দশ copy, দশগুণ পাঠক), আর **কাছে থাকা** (ইউরোপের মানুষের জন্য ইউরোপে)। খেয়াল করুন, **লেখা ভাগ হয় না**, সবাইকে সব লিখতে হয়।

## কোডে দেখি

### ১. Log পাঠানো

```python
class Node:
    def __init__(self, name):
        self.name, self.log, self.data = name, [], {}
    def apply(self, entry):
        self.log.append(entry)
        key, value = entry
        self.data[key] = value

class Leader(Node):
    def __init__(self, followers):
        super().__init__("leader")
        self.followers = followers
    def write(self, key, value):
        self.apply((key, value))
    def ship(self, follower, count=None):
        missing = self.log[len(follower.log):]
        for entry in missing[:count]:
            follower.apply(entry)

f1, f2 = Node("f1"), Node("f2")
leader = Leader([f1, f2])
leader.write("mitu", 500)
leader.ship(f1); leader.ship(f2)
leader.write("mitu", 0)
leader.ship(f1)
print("leader", leader.data, "| f1", f1.data, "| f2", f2.data)
print("f2 is behind by", len(leader.log) - len(f2.log), "entry")
```

```text [আউটপুট]
leader {'mitu': 0} | f1 {'mitu': 0} | f2 {'mitu': 500}
f2 is behind by 1 entry
```

`f2`-র পিছিয়ে থাকাটির নাম **replication lag**। সাধারণত কয়েক ms, ভিড়ে কয়েক সেকেন্ড, দুর্দিনে কয়েক মিনিট।

### ২. "আমার লেখা গেল কোথায়?"

মিতু লিখল leader-এ, পড়ল `f2` থেকে। সমাধান **read-your-writes**: এইমাত্র যে লিখেছে, তাকে কিছুক্ষণ leader থেকে, অথবা যে copy তার লেখা পর্যন্ত পৌঁছেছে সেখান থেকে:

```python
def read(key, need_position=0):
    for node in (f2, f1, leader):
        if len(node.log) >= need_position:
            return node.data[key], node.name

my_write = len(leader.log)
print("anyone   :", read("mitu"))
print("the writer:", read("mitu", my_write))
```

```text [আউটপুট]
anyone   : (500, 'f2')
the writer: (0, 'f1')
```

`need_position` user-এর session বা cookie-তে রাখা হয়। বাকি পৃথিবী দুই সেকেন্ড পুরোনো দেখলে ক্ষতি নেই, **নিজের** লেখা না দেখলেই মানুষ ঘাবড়ায় আর আবার চাপে।

### ৩. Sync না async

```python
def write_latency(mode, followers_ms):
    local = 1
    if mode == "async":
        return local
    ordered = sorted(followers_ms)
    return local + (ordered[0] if mode == "semi-sync" else ordered[-1])

for mode in ("async", "semi-sync", "sync"):
    normal, sick = write_latency(mode, [2, 5]), write_latency(mode, [2, 4000])
    print(f"{mode:9} normal {normal} ms, one follower sick {sick} ms")
```

```text [আউটপুট]
async     normal 1 ms, one follower sick 1 ms
semi-sync normal 3 ms, one follower sick 3 ms
sync      normal 6 ms, one follower sick 4001 ms
```

| | "হয়েছে" বলে কখন | Leader মরলে | দাম |
| --- | --- | --- | --- |
| Async | নিজে লিখেই | শেষ কয়েকটি লেখা **হারাতে পারে** | সবচেয়ে দ্রুত |
| Semi-sync | অন্তত একজন পেলে | হারায় না | একটু ধীর |
| Sync | সবাই পেলে | হারায় না | একজন অসুস্থ মানে সবাই থেমে |

টাকায় semi-sync, like-এ async।

### ৪. Failover, আর যা হারায়

```python
leader.write("bhola", 900)
print("leader dies with", len(leader.log), "entries")

new_leader = max((f1, f2), key=lambda n: len(n.log))
print("new leader:", new_leader.name, "with", len(new_leader.log), "entries")
print("bhola's 900:", new_leader.data.get("bhola", "LOST"))
```

```text [আউটপুট]
leader dies with 3 entries
new leader: f1 with 2 entries
bhola's 900: LOST
```

সবচেয়ে এগিয়ে থাকা follower-ই নতুন leader, তবু ভোলার লেখাটি কোনো copy-তে পৌঁছায়নি। Client-কে "হয়েছে" বলা হয়েছিল!

আরও ভয়ংকর **split brain**: পুরোনো leader আসলে মরেনি, শুধু net কেটেছিল। ফিরে এসে সেও লেখা নিচ্ছে, এখন দুই খাতা দুই কথা বলে। তাই পুরোনোটিকে জোর করে থামাতে হয় (fencing, [অধ্যায় ৩১](./distributed-locks)), আর নতুন leader বাছতে লাগে **বেশির ভাগের ভোট** ([অধ্যায় ৩০](./consensus))।

### ৫. একাধিক leader, বা leader-ই নেই

- **Multi-leader:** দুই শহরে দুজন লেখেন। কাছে লেখা যায়, কিন্তু একই জিনিস দুজন বদলালে মেলাতে হয়। "শেষেরটি থাকুক" (last write wins) সহজ, তবে একটি লেখা চুপচাপ হারায়।
- **Leaderless** (Dynamo, Cassandra): একসাথে কয়েকজনকে লেখা, কয়েকজনের কাছ থেকে পড়া, সংখ্যা মিলিয়ে সত্য বের করা। এর নাম quorum, [অধ্যায় ২৮](./consistency)-তে।

## Copy মানে backup নয়

কেউ ভুলে `DELETE FROM orders` চালালে সেটিও copy হয়ে যায়, এক সেকেন্ডে সব জায়গায়। Backup মানে **পুরোনো সময়ে** ফেরার ক্ষমতা, আলাদা জায়গায় রাখা, আর ফিরিয়ে দেখে পরখ করা।

## বলুন তো, কোথা থেকে পড়বেন?

Leader আর দুটি follower। (ক) নিজের profile বদলে সাথে সাথে দেখা। (খ) অন্যের profile। (গ) রাতের বিক্রির রিপোর্ট। (ঘ) টাকা তোলার আগে balance।

::: details উত্তর দেখুন
ক: leader (বা যে copy এগিয়ে)। খ: follower। গ: follower, সবচেয়ে ভালো একটি আলাদা রিপোর্টের copy, যেন ভারী query অন্যদের না জ্বালায়। ঘ: **leader-এ, transaction-এর ভেতরে**। পুরোনো balance দেখে টাকা দেওয়া যায় না।
:::

## সাধারণ ভুল

**১. Replica দিয়ে লেখার চাপ কমানোর চেষ্টা।** প্রতিটি copy সব লেখাই লেখে। লেখা ভাগ করতে [sharding](./sharding)।

**২. Lag না মাপা।** একদিন follower তিন ঘণ্টা পিছিয়ে থাকবে, আর আপনি জানবেন গ্রাহকের কাছ থেকে। Lag-এ alert দিন।

**৩. Failover কখনো চালিয়ে না দেখা।** প্রথমবার যেন রাত তিনটায় না হয়। দিনে, ইচ্ছা করে, মহড়া দিন।

## পাঁচ লাইনে সারাংশ

1. লেখা leader-এ, পড়া follower-এ।
2. Copy বাঁচায়, পড়া ভাগ করে, কাছে আনে; লেখা ভাগ করে না।
3. নিজের লেখা নিজেকে দেখান।
4. Async-এ দ্রুত কিন্তু failover-এ শেষটুকু হারাতে পারে।
5. Replication backup নয়।

## নিজেকে যাচাই করুন

**১. কয়টি copy সাধারণত?**

::: details উত্তর
তিন। একটি নষ্ট হলে দুটি থাকে, আর ভোটে বেশির ভাগ হয়।
:::

**২. Cascading replication কী?**

::: details উত্তর
Follower-এর নিজেরও follower। Leader-কে অনেককে পাঠাতে হয় না, দাম বেশি lag।
:::

**৩. Logical আর physical replication?**

::: details উত্তর
Physical হুবহু disk-এর বদল পাঠায়। Logical পাঠায় "এই সারি বদলেছে", তাই আলাদা version বা শুধু কিছু টেবিলও সম্ভব।
:::

## হাতে-কলমে

`Leader.write`-কে semi-sync করুন: অন্তত একজন follower না পেলে "হয়েছে" বলবে না। তারপর leader মেরে দেখান কিছু হারায়নি।

::: details সমাধান
```python
class SafeLeader(Leader):
    def write(self, key, value):
        super().write(key, value)
        self.ship(self.followers[0])
        return "ok"

a, b = Node("a"), Node("b")
safe = SafeLeader([a, b])
print(safe.write("bhola", 900))
best = max((a, b), key=lambda n: len(n.log))
print("after the leader dies:", best.name, best.data)
```

```text [আউটপুট]
ok
after the leader dies: a {'bhola': 900}
```

বাস্তবে "যেকোনো একজন" যথেষ্ট, নির্দিষ্ট একজন নয়, নাহলে সেই একজনই নতুন দুর্বল জায়গা।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Copy রাখার তিন কারণ, আর যা copy পারে না?
- Read-your-writes কীভাবে দেবেন?
- Split brain কী?
