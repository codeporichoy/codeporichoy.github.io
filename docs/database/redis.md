# ৫৪. Redis: স্মৃতিতে রাখা

> **এই অধ্যায় শেষে পারবেন:** Redis-এর পাঁচটি গড়ন ঠিক কাজে লাগাতে, PostgreSQL-এর সামনে cache বসাতে, আর জানতে Redis মরলে কী হারায়।
>
> **আগে জানা দরকার:** [Python থেকে](./from-app)
>
> **শুরু:** `play shop`

## গল্প দিয়ে শুরু

রিনার গুদামে সব আছে, নিয়ম মেনে, তালা দেওয়া তাকে। কিন্তু চা বানাতে প্রতিবার গুদামে যাওয়া যায় না। তাই চুলার পাশে একটি ছোট **ট্রে**: চিনি, চা পাতা, চামচ। হাত বাড়ালেই।

ট্রে ছোট। পড়ে গেলে গুদাম থেকে আবার সাজানো যায়। কেউ **গুদাম তুলে দিয়ে** শুধু ট্রে রাখে না।

## সহজ করে ভাবুন

Redis সব রাখে RAM-এ, আর প্রতিটি নামের (key) পেছনে একটি গড়ন:

| গড়ন | যেমন | দোকানে |
| --- | --- | --- |
| **String** | একটি মান, বা গণনা | cache, "আজ কতজন" |
| **Hash** | ছোট একটি সারি | session |
| **List** | লাইন | শেষ ১০টি কাজ |
| **Set** | অনন্য জিনিসের থলে | আজ কারা এলেন |
| **Sorted set** | নম্বরসহ, সবসময় সাজানো | সেরা ক্রেতা |

কমান্ড চলে **একজনের হাতে, একটির পর একটি**। তাই প্রতিটি কমান্ড এক শ্বাসে (atomic)।

## কোডে দেখি

```bash
docker run -d --name cache -p 6379:6379 redis:8 > /dev/null
until docker exec cache redis-cli ping 2> /dev/null | grep -q PONG; do sleep 0.2; done
pip install redis > /dev/null 2>&1; echo ready
```

```text [আউটপুট]
ready
```

### ১. পাঁচ গড়ন

```python
import redis

cache = redis.from_url("redis://localhost:6379", decode_responses=True)

cache.set("shop:open", "yes", ex=60)
print(cache.get("shop:open"), cache.ttl("shop:open"), cache.incr("visits"), cache.incr("visits"))

cache.hset("session:abc", mapping={"guest": 1, "name": "Mitu"})
print(cache.hgetall("session:abc"))

cache.lpush("recent", "tea", "bun", "cake")
cache.ltrim("recent", 0, 1)
print(cache.lrange("recent", 0, -1))

cache.sadd("today", "Mitu", "Karim", "Mitu")
print(cache.scard("today"))

for guest, taka in [("Mitu", 120), ("Karim", 80), ("Bhola", 200), ("Mitu", 100)]:
    cache.zincrby("spent", taka, guest)
print(cache.zrevrange("spent", 0, 1, withscores=True), "Karim is number", cache.zrevrank("spent", "Karim") + 1)
```

```text [আউটপুট]
yes 60 1 2
{'guest': '1', 'name': 'Mitu'}
['cake', 'bun']
2
[('Mitu', 220.0), ('Bhola', 200.0)] Karim is number 3
```

`ex=60`: ৬০ সেকেন্ড পরে নিজে মুছে যাবে। Cache-এ সময়সীমা **সবসময়** দিন।

### ২. গুদামের সামনে ট্রে (cache-aside)

```python
import json
import time
import psycopg

URL = "postgresql://postgres:secret@localhost/play"

def menu(db):
    if (ready := cache.get("menu:v1")) is not None:
        return json.loads(ready), "from the tray"
    rows = db.execute("SELECT name, price FROM items ORDER BY id").fetchall()
    cache.set("menu:v1", json.dumps(rows), ex=300)
    return json.loads(json.dumps(rows)), "from the store room"

def new_price(db, name, price):
    with db.transaction():
        db.execute("UPDATE items SET price = %s WHERE name = %s", [price, name])
    cache.delete("menu:v1")                          # after the commit, never before

with psycopg.connect(URL, autocommit=True) as db:
    print(menu(db)[1], "|", menu(db)[1])
    new_price(db, "milk tea", 22)
    rows, where = menu(db)
    print(rows[0], where)
```

```text [আউটপুট]
from the store room | from the tray
['milk tea', 22] from the store room
```

বদলালে cache-এ নতুন মান **বসাবেন না, মুছুন**। দুজন একসাথে বসালে পুরোনোটি পরে বসতে পারে। মুছলে পরের পাঠক গুদাম থেকে টাটকা আনে। তবু একটি ছোট ফাঁক থাকে, সেজন্যই ৩০০ সেকেন্ডের সীমা। আরও গভীরে: [cache সমস্যা](/system-design/cache-problems)।

### ৩. সীমা বেঁধে দেওয়া (rate limit)

"মিনিটে ৩ বারের বেশি OTP নয়":

```python
def allowed(phone, limit=3, seconds=60):
    key = f"otp:{phone}"
    with cache.pipeline() as steps:                  # MULTI ... EXEC: together or not at all
        steps.set(key, 0, ex=seconds, nx=True)
        steps.incr(key)
        return steps.execute()[1] <= limit

print([allowed("0170") for _ in range(5)])
```

```text [আউটপুট]
[True, True, True, False, False]
```

`INCR` আর তারপর আলাদা `EXPIRE` লিখলে, মাঝে app মরলে গণনাটি **চিরকাল** থেকে যেত, আর অতিথি চিরকাল আটকে।

### ৪. এক এক করে, না একসাথে

```python
began = time.perf_counter()
for n in range(2000):
    cache.set(f"n:{n}", n, ex=60)
one_by_one = time.perf_counter() - began

began = time.perf_counter()
with cache.pipeline(transaction=False) as steps:
    for n in range(2000):
        steps.set(f"n:{n}", n, ex=60)
    steps.execute()
together = time.perf_counter() - began
print(f"one by one {one_by_one * 1000:.0f} ms, in one trip {together * 1000:.0f} ms")
```

```text [নমুনা আউটপুট]
one by one 226 ms, in one trip 17 ms
```

Redis দ্রুত। যাওয়া-আসা দ্রুত নয়। একই শিক্ষা, [N+1](./orm)।

### ৫. ট্রে ভরে গেলে

```bash
docker exec cache redis-cli CONFIG SET maxmemory 3mb
docker exec cache redis-cli CONFIG SET maxmemory-policy noeviction
docker exec cache redis-cli SET big "$(head -c 100000 /dev/zero | tr '\0' x)" 
docker exec cache bash -c "for n in \$(seq 1 40); do redis-cli SET big:\$n \"\$(head -c 100000 /dev/zero | tr '\0' x)\"; done | grep . | sort | uniq -c"
docker exec cache redis-cli CONFIG SET maxmemory-policy allkeys-lru
docker exec cache bash -c "for n in \$(seq 1 40); do redis-cli SET big:\$n \"\$(head -c 100000 /dev/zero | tr '\0' x)\"; done | grep . | sort | uniq -c"
```

```text [নমুনা আউটপুট]
OK
OK
OK
      7 OK
     33 OOM command not allowed when used memory > 'maxmemory'.
OK
     40 OK
```

ডিফল্ট (`noeviction`)-এ ভরলে **লেখা বন্ধ**। Cache হলে `allkeys-lru` বা `allkeys-lfu`: অনেকদিন না ছোঁয়াটি ফেলে জায়গা করে।

## মরলে কী থাকে

- **RDB**: মাঝে মাঝে পুরো ছবি। মরলে শেষ কয়েক মিনিট যায়।
- **AOF**: প্রতিটি লেখা টুকে রাখা ([WAL](./wal)-এর মতো)। `everysec`-এ বড়জোর এক সেকেন্ডের মতো।
- কোনোটি চালু না থাকলে: সব শূন্য।

Replica আছে, কিন্তু পাঠায় async। তাই টাকা, অর্ডার, একমাত্র কপি: PostgreSQL-এ। Redis-এ সেটিই, যা **হারালে আবার বানানো যায়**, বা হারালে কেউ কাঁদবে না।

(২০২৪-এ Redis-এর licence বদলালে **Valkey** নামে একটি খোলা শাখা হয়, কমান্ড প্রায় একই। Redis 8 থেকে AGPL-ও আছে। অনেক cloud-এ এখন Valkey।)

## বলুন তো, কোন গড়ন?

(ক) খেলার প্রথম ১০০ জন। (খ) একটি পোস্ট কে কে পছন্দ করেছেন, দুবার গোনা যাবে না। (গ) এক কোটি অতিথির মধ্যে "আজ আলাদা কতজন", প্রায় হলেই চলে।

::: details উত্তর দেখুন
**ক: sorted set। খ: set। গ: HyperLogLog** (`PFADD`, `PFCOUNT`): মাত্র ১২ KB-তে, এক শতাংশের কম ভুলে।
:::

## সাধারণ ভুল

**১. `KEYS *`।** সবাই দাঁড়িয়ে থাকে, যতক্ষণ কোটি নাম পড়া হয়। `SCAN` নিন।

**২. সময়সীমা ছাড়া cache।** কোনোদিন পুরোনো হয় না, কোনোদিন জায়গা ছাড়ে না।

**৩. Cache ছাড়া app চলেই না।** Redis মরলে সব চাপ PostgreSQL-এ, সে-ও মরে। Redis ছাড়া কতটা সামলায়, একবার মেপে রাখুন।

**৪. Port খোলা, password ছাড়া।** ইন্টারনেটে খোলা Redis কয়েক মিনিটে দখল হয়।

## পাঁচ লাইনে সারাংশ

1. Redis ট্রে, গুদাম নয়।
2. ঠিক গড়নটি বাছুন, sorted set বিশেষ করে।
3. বদলালে cache মুছুন, commit-এর পরে।
4. সময়সীমা আর `maxmemory-policy` সবসময়।
5. যা হারানো যায় না, তা এখানে একা নয়।

## নিজেকে যাচাই করুন

**১. ৫০ MB মেনু-জাতীয় তথ্য, সেকেন্ডে ২০টি অনুরোধ। Redis লাগবে?**

::: details উত্তর
সম্ভবত না। PostgreSQL নিজেই তা memory থেকে এক মিলিসেকেন্ডের কমে দেয়। আরেকটি server, আরেকটি ভুলের জায়গা, আরেকটি "পুরোনো দাম দেখাচ্ছে"। আগে মাপুন।
:::

**২. জনপ্রিয় একটি key-র সময় ফুরাল, ঠিক তখনই হাজার অনুরোধ। কী হয়?**

::: details উত্তর
হাজারজন একসাথে গুদামে ছোটে (stampede)। একজনকে আনতে দিন (`SET lock ... NX EX 10`), বাকিরা একটু দাঁড়াক বা পুরোনোটি নিক। আর সময়সীমায় একটু এলোমেলো যোগ করুন, যেন সব একসাথে না ফুরায়।
:::

## হাতে-কলমে

একটি lock লিখুন: `SET key token NX EX`, আর খোলার সময় **শুধু নিজের** token হলে মুছবে। দেখান অন্যের lock খোলা যায় না।

::: details সমাধান
```python
import secrets

UNLOCK = cache.register_script("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end")

def lock(name, seconds=10):
    token = secrets.token_hex(8)
    return token if cache.set(f"lock:{name}", token, nx=True, ex=seconds) else None

mine = lock("nightly-report")
print("second try:", lock("nightly-report"))
print("somebody else unlocks:", UNLOCK(keys=["lock:nightly-report"], args=["wrong"]), "| I unlock:", UNLOCK(keys=["lock:nightly-report"], args=[mine]))
```

```text [আউটপুট]
second try: None
somebody else unlocks: 0 | I unlock: 1
```

মেলানো আর মোছা এক শ্বাসে হওয়া চাই, তাই ছোট Lua script। তবু সময়সীমা ফুরিয়ে দুজন ঢুকে পড়তে পারে, তাই এটি **দুবার কাজ কমানোর** জন্য, টাকা বাঁচানোর জন্য নয় ([distributed lock](/system-design/distributed-locks))।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ট্রে আর গুদামের গল্পে কোনটি কে?
- বদলালে cache-এ বসাবেন, না মুছবেন? কেন?
- `noeviction`-এ ভরে গেলে কী হয়?
