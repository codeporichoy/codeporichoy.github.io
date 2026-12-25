# ২৩. লেখার সময় Cache: চার নিয়ম

> **এই অধ্যায় শেষে পারবেন:** চারটি write policy-র কোনটি কখন তা বলতে, আর update-এর বদলে delete কেন নিরাপদ তা দেখাতে।
>
> **আগে জানা দরকার:** [Cache](./caching)

## গল্প দিয়ে শুরু

চায়ের দাম ১০ থেকে ১২। রিনা খাতায় বদলালেন, কিন্তু দরজার বোর্ডে এখনো ১০। গ্রাহক বোর্ড দেখিয়ে ঝগড়া করছেন।

দাম এখন দুই জায়গায় লেখা, আর **দুই জায়গায় একসাথে লেখার কোনো নিখুঁত উপায় নেই**। আছে চারটি অভ্যাস, প্রতিটির আলাদা ঝুঁকি।

## সহজ করে ভাবুন: বোর্ড আর খাতা

| নিয়ম | দোকানে | ঝুঁকি |
| --- | --- | --- |
| **Cache-aside** + delete | খাতায় লেখো, বোর্ড মুছে দাও | পরের জন একটু দাঁড়ায় |
| **Write-through** | দুটোতেই লেখো, তারপর "হয়েছে" | লেখা ধীর |
| **Write-back** | বোর্ডে লেখো, রাতে খাতায় | বোর্ড ভাঙলে লেখা হারায় |
| **Write-around** | শুধু খাতায়, বোর্ড নিজের সময়ে | মেয়াদ পর্যন্ত বাসি |

## কোডে দেখি

### ১. চারটি একসাথে মাপা

```python
class Store:
    def __init__(self):
        self.db, self.cache, self.dirty = {}, {}, set()
        self.ms = 0
    def to_db(self, k, v):
        self.db[k] = v; self.ms += 10
    def to_cache(self, k, v):
        self.cache[k] = v; self.ms += 1
    def read(self, k):
        if k not in self.cache:
            self.ms += 10
            self.cache[k] = self.db.get(k)
        self.ms += 1
        return self.cache[k]

class Aside(Store):
    def write(self, k, v):
        self.to_db(k, v); self.cache.pop(k, None)

class Through(Store):
    def write(self, k, v):
        self.to_db(k, v); self.to_cache(k, v)

class Back(Store):
    def write(self, k, v):
        self.to_cache(k, v); self.dirty.add(k)
    def flush(self):
        for k in self.dirty:
            self.to_db(k, self.cache[k])
        self.dirty.clear()

class Around(Store):
    def write(self, k, v):
        self.to_db(k, v)

for policy in (Aside, Through, Back, Around):
    s = policy()
    s.write("tea", 10); s.read("tea")
    s.ms = 0
    for value in range(100):
        s.write("tea", value)
    ms, seen = s.ms, s.read("tea")
    print(f"{policy.__name__:8} 100 writes {ms:5} ms | reader sees {seen:3} | database has {s.db.get('tea')}")
```

```text [আউটপুট]
Aside    100 writes  1000 ms | reader sees  99 | database has 99
Through  100 writes  1100 ms | reader sees  99 | database has 99
Back     100 writes   100 ms | reader sees  99 | database has None
Around   100 writes  1000 ms | reader sees  10 | database has 99
```

তিনটি জিনিস চোখে পড়ে:

- `Back` দশগুণ দ্রুত, কিন্তু database কিছুই জানে না। এখন বিদ্যুৎ গেলে ১০০টি লেখাই শেষ।
- `Around`-এ পাঠক এখনো ১০ দেখছেন।
- `Aside` আর `Through`-এ দুই জায়গা মেলে।

```python
s = Back()
for value in range(100):
    s.write("tea", value)
s.ms = 0
s.flush()
print("100 writes became", s.ms // 10, "database write, value", s.db["tea"])
```

```text [আউটপুট]
100 writes became 1 database write, value 99
```

এটিই write-back-এর জাদু: একশোটি বদল এক লেখায়। Like গোনা, ভিডিওর view গোনায় দারুণ। টাকায় কখনো নয়।

### ২. Update নয়, delete

দাম বদলালে cache-এ নতুন মান বসিয়ে দিলেই তো হয়? দুজন একসাথে লিখলে দেখুন:

```python
db, cache = {}, {}
db["tea"] = 12
db["tea"] = 15
cache["tea"] = 15
cache["tea"] = 12
print("update:", "db", db["tea"], "cache", cache["tea"], "<- wrong until the TTL")

db["tea"] = 12
db["tea"] = 15
cache.pop("tea", None)
cache.pop("tea", None)
print("delete:", "db", db["tea"], "cache", cache.get("tea", "empty, will be read again"))
```

```text [আউটপুট]
update: db 15 cache 12 <- wrong until the TTL
delete: db 15 cache empty, will be read again
```

করিম লিখলেন ১২, রিনা ১৫। Database-এ ক্রম ঠিক, কিন্তু cache-এর লেখা দুটি network-এ জায়গা বদল করেছে। **মোছার কোনো ক্রম নেই**: আগে-পরে যেভাবেই হোক ফল এক। এটি [idempotent](./idempotency)।

### ৩. আগে database, তারপর delete

উল্টোটা করলে কী হয়:

```python
db, cache = {"tea": 10}, {"tea": 10}
cache.pop("tea")
reader_saw = db["tea"]
db["tea"] = 12
cache["tea"] = reader_saw
print("delete first: db", db["tea"], "cache", cache["tea"])
```

```text [আউটপুট]
delete first: db 12 cache 10
```

মোছা আর লেখার মাঝের ফাঁকে একজন পাঠক পুরোনো দাম আবার বসিয়ে দিলেন। তাই **আগে database, পরে delete**। সেখানেও একটি খুব ছোট ফাঁক থাকে, সেজন্যই TTL।

### ৪. Delete-টাই যদি ব্যর্থ হয়?

App database-এ লিখল, তারপর মরল, cache মোছা হলো না। TTL না থাকলে চিরকাল বাসি। পাকা উপায়: database-এর বদলের log নিজে পড়ে (change data capture) একটি আলাদা worker মুছবে, ব্যর্থ হলে আবার। Facebook-এর memcache-এর পেছনে এমনই কিছু।

## বলুন তো, কোন নিয়ম?

(ক) পণ্যের দাম। (খ) ভিডিওর view সংখ্যা। (গ) প্রতি সেকেন্ডে হাজার log লাইন, পরে কেউ কেউ পড়ে। (ঘ) Profile, যেটি বদলানোর সাথে সাথে সবাই পড়ে।

::: details উত্তর দেখুন
ক: **cache-aside + delete**, সাথে TTL। খ: **write-back**, কয়েক সেকেন্ডের গোনা হারালে কেউ কাঁদে না। গ: **write-around**, লেখার সময় cache ভরিয়ে লাভ নেই, বেশির ভাগ কেউ পড়বেই না। ঘ: **write-through**, প্রথম পাঠকও যেন না দাঁড়ান।
:::

## সাধারণ ভুল

**১. Write-back-এ টাকার হিসাব।** Redis একবার restart, আর কয়েক সেকেন্ডের টাকা হাওয়া।

**২. Cache আর database একই transaction-এ আছে ভাবা।** নেই। দুটি আলাদা জায়গা, মাঝখানে সব সময় মরা যায়।

**৩. এক জিনিস দশ চাবিতে, মোছা একটিতে।** `tea`, `menu`, `home`, `top10` সবখানে দাম আছে। কোন বদলে কোন কোন চাবি যায় তার একটি তালিকা এক জায়গায় রাখুন।

## পাঁচ লাইনে সারাংশ

1. Cache-aside + delete: ডিফল্ট পছন্দ।
2. Write-through: সব সময় তাজা, লেখা ধীর।
3. Write-back: ঝড়ের মতো লেখায়, হারালে চললে।
4. আগে database, তারপর delete, update নয়।
5. TTL সব সময়, শেষ জাল হিসেবে।

## নিজেকে যাচাই করুন

**১. Read-through কী?**

::: details উত্তর
App শুধু cache-এর সাথে কথা বলে, না থাকলে cache নিজেই database থেকে আনে। ফল cache-aside-এর মতোই, code অন্য জায়গায়।
:::

**২. TTL কত দেব?**

::: details উত্তর
জিজ্ঞেস করুন "কতক্ষণ বাসি হলে কেউ রাগবে না?" মেনু ৫ মিনিট, score ২ সেকেন্ড, দেশের তালিকা এক দিন।
:::

**৩. চাবিতে version রাখা কেমন?**

::: details উত্তর
চমৎকার: `menu:v7`। বদলালে version বাড়ান, পুরোনোগুলো নিজে মরে, মোছার দরকারই নেই।
:::

## হাতে-কলমে

`menu:v{n}` কৌশলটি লিখুন: মেনুর যেকোনো কিছু বদলালে version বাড়বে, পড়া সব সময় নতুনটি।

::: details সমাধান
```python
cache, version, menu = {}, 1, {"tea": 10}

def read_menu():
    key = f"menu:v{version}"
    if key not in cache:
        cache[key] = dict(menu)
    return key, cache[key]

print(read_menu())
menu["tea"] = 12
version += 1
print(read_menu())
print(len(cache), "keys: the old one dies by its TTL")
```

```text [আউটপুট]
('menu:v1', {'tea': 10})
('menu:v2', {'tea': 12})
2 keys: the old one dies by its TTL
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চার নিয়ম আর প্রতিটির ঝুঁকি?
- Update-এর বদলে delete কেন?
- আগে delete, পরে database: কী ভাঙে?
