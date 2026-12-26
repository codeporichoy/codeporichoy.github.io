# ৩১. Distributed Lock: এক সময়ে একজন

> **এই অধ্যায় শেষে পারবেন:** Redis ধরনের lock ঠিকভাবে লিখতে, মেয়াদ শেষ হলে কী ভাঙে দেখাতে, আর fencing token দিয়ে সারাতে।
>
> **আগে জানা দরকার:** [Consensus](./consensus)

## গল্প দিয়ে শুরু

রাত ১২টায় সবার বিল পাঠানোর কাজ। Server তিনটি, তাই তিনজনেই জেগে উঠে বিল পাঠাল। ভোলা কাকা তিনটি বিল পেয়ে তিনবার টাকা দিতে যাচ্ছিলেন।

"এক সময়ে একজন" কথাটি এক machine-এ এক লাইনের কাজ (`threading.Lock`)। তিন machine-এ তা নয়, কারণ তাদের কোনো ভাগ করা memory নেই, আর যার হাতে চাবি সে **চাবিসহ মরে যেতে পারে**।

## সহজ করে ভাবুন: Toilet-এর চাবি

একটিই চাবি, দোকানের কাউন্টারে। নিয়ে গেলে অন্যরা অপেক্ষা করেন। কিন্তু কেউ চাবি নিয়ে পেছনের দরজা দিয়ে বাড়ি চলে গেলে? তাই চাবির **মেয়াদ**: ১০ মিনিট পরে তালা বদলে নতুন চাবি।

নতুন সমস্যা: ভেতরের জন যদি ১১ মিনিট ধরে ভেতরেই থাকেন? এই অধ্যায়ের আসল গল্প সেটিই।

## কোডে দেখি

### ১. একটি ঠিকঠাক lock

```python
import uuid, itertools

class LockServer:
    """like Redis: SET key token NX PX ttl"""
    def __init__(self):
        self.now, self.locks = 0, {}
    def acquire(self, name, ttl):
        token, expires = self.locks.get(name, (None, 0))
        if token and self.now < expires:
            return None
        mine = uuid.uuid4().hex
        self.locks[name] = (mine, self.now + ttl)
        return mine
    def release(self, name, token):
        if self.locks.get(name, (None, 0))[0] == token:
            del self.locks[name]
            return True
        return False

server = LockServer()
karim = server.acquire("bills", ttl=10)
print("karim got it:", karim is not None, "| rina got it:", server.acquire("bills", ttl=10) is not None)
server.now = 11
rina = server.acquire("bills", ttl=10)
print("after the ttl rina got it:", rina is not None)
print("karim wakes up and releases:", server.release("bills", karim))
```

```text [আউটপুট]
karim got it: True | rina got it: False
after the ttl rina got it: True
karim wakes up and releases: False
```

তিনটি নিয়ম এখানে লুকানো:

1. **দেখা আর নেওয়া এক ধাপে** (`NX`), নাহলে দুজনেই "ফাঁকা" দেখবেন
2. **মেয়াদ**, নাহলে মরা মালিকের lock চিরকাল
3. **নিজের token মিলিয়ে ছাড়া**, নাহলে করিম রিনার lock খুলে দিত

### ২. তবু ভাঙে

করিম lock নিয়ে লিখতে গিয়ে ১৫ সেকেন্ড **জমে** গেল (garbage collection, ধীর disk, ঘুমন্ত laptop)। সে জানেই না সময় গেছে:

```python
file = []

def write(who, text):
    file.append(f"{who}: {text}")

server = LockServer()
karim = server.acquire("bills", ttl=10)
server.now += 15
rina = server.acquire("bills", ttl=10)
write("rina", "bill 500")
write("karim", "bill 300")
print(file)
```

```text [আউটপুট]
['rina: bill 500', 'karim: bill 300']
```

দুজনেই ভাবলেন চাবি তাঁর হাতে। লেখার ঠিক আগে "আমার lock আছে তো?" জিজ্ঞেস করলেও বাঁচে না, কারণ জিজ্ঞেস আর লেখার **মাঝেও** জমে যাওয়া যায়।

### ৩. Fencing token: শেষ দরজায় পাহারা

প্রতিবার lock দেওয়ার সময় একটি **বাড়তে থাকা নম্বর** দিন। যেখানে লেখা হচ্ছে সে-ই পুরোনো নম্বর ফিরিয়ে দেবে:

```python
class FencedLock(LockServer):
    def __init__(self):
        super().__init__()
        self.numbers = itertools.count(33)
    def acquire(self, name, ttl):
        if super().acquire(name, ttl):
            return next(self.numbers)

class Storage:
    def __init__(self):
        self.highest, self.rows = 0, []
    def write(self, fence, text):
        if fence < self.highest:
            return f"refused {text}: token {fence} is older than {self.highest}"
        self.highest = fence
        self.rows.append(text)
        return f"saved {text} with token {fence}"

lock, storage = FencedLock(), Storage()
karim = lock.acquire("bills", ttl=10)
lock.now += 15
rina = lock.acquire("bills", ttl=10)
print(storage.write(rina, "rina's bill"))
print(storage.write(karim, "karim's bill"))
```

```text [আউটপুট]
saved rina's bill with token 34
refused karim's bill: token 33 is older than 34
```

Lock বলে "সম্ভবত আপনি একা"। **নিশ্চিত** করে শেষ দরজার এই নম্বর মেলানো। Database-এ এটি এক লাইনের শর্ত: `UPDATE ... WHERE fence <= ?`।

### ৪. Lease নবায়ন

মেয়াদ ছোট রাখলে মরা মালিকের জায়গা দ্রুত খালি হয়, কিন্তু লম্বা কাজ আটকায়। তাই কাজ চলতে চলতে মেয়াদ বাড়ানো হয়:

```python
def run(job_seconds, ttl, renew_every, dies_at=None):
    expires = ttl
    for now in range(job_seconds + 1):
        if dies_at is not None and now >= dies_at:
            return f"died at {dies_at}, lock is free again at {expires}"
        if now >= expires:
            return f"lost the lock at {now}"
        if now and now % renew_every == 0:
            expires = now + ttl
    return "finished"

print(run(60, ttl=10, renew_every=100))
print(run(60, ttl=10, renew_every=3))
print(run(60, ttl=10, renew_every=3, dies_at=20))
```

```text [আউটপুট]
lost the lock at 10
finished
died at 20, lock is free again at 28
```

## আগে ভাবুন, lock কি লাগবেই?

Lock দুই কারণে নেওয়া হয়, দুটিকে আলাদা করুন:

- **সময় বাঁচাতে:** একই রিপোর্ট দুজন বানালে শুধু অপচয়। সাধারণ Redis lock যথেষ্ট।
- **ভুল আটকাতে:** দুবার হলে টাকা যায়। Lock একা কখনো যথেষ্ট নয়, fencing বা database-এর নিয়ম লাগবেই।

আর অনেক সময় lock ছাড়াই ভালো পথ আছে:

| চাই | Lock-এর বদলে |
| --- | --- |
| একই বিল দুবার নয় | `UNIQUE (user, month)` |
| Stock ঋণাত্মক নয় | `UPDATE ... WHERE stock > 0` |
| একটি কাজ একজন worker নিক | `SELECT ... FOR UPDATE SKIP LOCKED`, বা queue |
| এক user-এর ঘটনা ক্রমে | এক partition-এ ([অধ্যায় ৩৫](./event-log)) |

## বলুন তো, কোথায় ভুল?

```python [চালাবেন না]
if redis.get("lock") is None:
    redis.set("lock", "1")
    send_bills()
    redis.delete("lock")
```

::: details উত্তর দেখুন
চারটি: (১) `get` আর `set`-এর মাঝে ফাঁক, দুজনেই ঢুকবেন। (২) মেয়াদ নেই, `send_bills`-এ মরলে চিরকাল বন্ধ। (৩) সবার মান `"1"`, তাই অন্যের lock মুছে ফেলা যায়। (৪) Error হলে `delete` চলেই না, `finally` নেই।

ঠিকটি: `SET lock <token> NX PX 30000`, আর ছাড়ার সময় token মিলিয়ে (ছোট Lua script-এ, এক ধাপে)।
:::

## সাধারণ ভুল

**১. Lock ধরে বাইরের API ডাকা।** তারা ৩০ সেকেন্ড নিলে সবাই দাঁড়িয়ে, মেয়াদও শেষ।

**২. মেয়াদ "যথেষ্ট বড়" দিয়ে নিশ্চিন্ত হওয়া।** Server জমে যাওয়ার কোনো সর্বোচ্চ সময় নেই। ভুল আটকাতে হলে fencing।

**৩. একটি Redis-এ lock, আর replica-তে failover।** Lock copy হওয়ার আগেই leader মরলে নতুন leader সেটি আবার দেবে। কঠোর দরকারে etcd বা ZooKeeper।

## পাঁচ লাইনে সারাংশ

1. নেওয়া এক ধাপে, মেয়াদসহ, নিজের token-এ ছাড়া।
2. মেয়াদ শেষ হলেও পুরোনো মালিক জেগে উঠতে পারে।
3. Fencing token শেষ দরজায় পুরোনোকে ফেরায়।
4. সময় বাঁচানো আর ভুল আটকানো: দুই আলাদা চাহিদা।
5. পারলে lock নয়, database-এর নিয়ম।

## নিজেকে যাচাই করুন

**১. Redlock কী?**

::: details উত্তর
কয়েকটি স্বাধীন Redis-এর বেশির ভাগে lock নেওয়া। ঘড়ি আর জমে-যাওয়া নিয়ে বিতর্ক আছে, fencing-এর প্রয়োজন তাতেও যায় না।
:::

**২. ZooKeeper-এ মেয়াদ কীভাবে?**

::: details উত্তর
Client-এর session থাকে, সাড়া বন্ধ হলে তার ephemeral node নিজে মুছে যায়।
:::

**৩. Cron কাজের সবচেয়ে সহজ সমাধান?**

::: details উত্তর
`INSERT INTO runs (job, day)` unique সহ। যে ঢোকাতে পারল সে-ই চালাবে।
:::

## হাতে-কলমে

শেষ উত্তরটি code-এ দেখান: তিন server একসাথে "রাত ১২টার বিল" চালাতে চায়, চালাবে একজন, কোনো lock ছাড়া।

::: details সমাধান
```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE runs (job TEXT, day TEXT, server TEXT, PRIMARY KEY (job, day))")

def try_run(server, day):
    try:
        with db:
            db.execute("INSERT INTO runs VALUES ('bills', ?, ?)", (day, server))
        return f"{server} sends the bills"
    except sqlite3.IntegrityError:
        return f"{server} goes back to sleep"

for server in ("s1", "s2", "s3"):
    print(try_run(server, "2026-01-01"))
```

```text [আউটপুট]
s1 sends the bills
s2 goes back to sleep
s3 goes back to sleep
```

বাকি প্রশ্ন: s1 মাঝপথে মরলে? তখন `status` আর `started_at` কলাম, অনেকক্ষণ আটকে থাকলে অন্য কেউ নেবে, আর প্রতিটি বিল নিজে [idempotent](./idempotency)। পুরোটা [অধ্যায় ৭৩](./job-scheduler)-এ।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Lock-এর তিন নিয়ম?
- মেয়াদ থাকলেও কেন দুজন ঢুকতে পারে?
- Fencing token কে যাচাই করে?
