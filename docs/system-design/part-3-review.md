# 🛠 Part 3: Project ও Revision

Database-এর ভেতরটা দেখলেন টুকরো টুকরো। এবার নিজে একটি বানান: disk-এ লেখে, বিদ্যুৎ গেলেও বাঁচে, আর নিজেই পুরোনো আবর্জনা সরায়।

## Project: ছোট একটি key-value database

### ধাপ ১: শুধু শেষে যোগ, আর একটি সূচি

```python
import json, os

class TinyDB:
    def __init__(self, path):
        self.path, self.index = path, {}
        self.file = open(path, "ab+")
        self.recover()

    def recover(self):
        self.file.seek(0)
        position = 0
        for line in self.file:
            try:
                record = json.loads(line)
            except ValueError:
                break
            self._remember(record, position)
            position += len(line)
        self.file.truncate(position)

    def _remember(self, record, position):
        if record.get("deleted"):
            self.index.pop(record["key"], None)
        else:
            self.index[record["key"]] = position

    def _append(self, record):
        position = self.file.seek(0, os.SEEK_END)
        self.file.write(json.dumps(record).encode() + b"\n")
        self.file.flush()
        os.fsync(self.file.fileno())
        self._remember(record, position)

    def set(self, key, value):
        self._append({"key": key, "value": value})

    def delete(self, key):
        self._append({"key": key, "deleted": True})

    def get(self, key):
        if key not in self.index:
            return None
        self.file.seek(self.index[key])
        return json.loads(self.file.readline())["value"]

db = TinyDB("tea.db")
db.set("tea", 8)
db.set("cake", 40)
db.set("tea", 10)
db.delete("cake")
print(db.get("tea"), db.get("cake"), "| file:", os.path.getsize("tea.db"), "bytes")
```

```text [আউটপুট]
10 None | file: 117 bytes
```

`fsync` ছাড়া "লেখা হয়েছে" মানে শুধু "operating system-কে বলেছি"। Durability-র D আসলে ওই এক লাইন, আর database ধীর হওয়ার বড় কারণও সেটি।

মোছাও একটি **লেখা**, তার নাম tombstone।

### ধাপ ২: লেখার মাঝপথে বিদ্যুৎ গেল

```python
db.file.close()
with open("tea.db", "ab") as f:
    f.write(b'{"key": "bun", "val')

db = TinyDB("tea.db")
print("after the crash:", db.get("tea"), db.get("bun"))
db.set("bun", 15)
print("and it still works:", db.get("bun"))
```

```text [আউটপুট]
after the crash: 10 None
and it still works: 15
```

আধা লেখা লাইনটি ফেলে দেওয়া হলো, আগের কিছু হারায়নি। "শুধু শেষে যোগ" নিয়মের সবচেয়ে বড় লাভ এটিই: পুরোনো লেখায় কেউ হাত দেয় না।

### ধাপ ৩: Compaction

```python
def compact(db):
    fresh = TinyDB(db.path + ".new")
    for key in list(db.index):
        fresh.set(key, db.get(key))
    fresh.file.close()
    db.file.close()
    os.replace(db.path + ".new", db.path)
    return TinyDB(db.path)

for n in range(200):
    db.set("counter", n)
before = os.path.getsize("tea.db")
db = compact(db)
print(before, "->", os.path.getsize("tea.db"), "bytes, counter =", db.get("counter"))
```

```text [আউটপুট]
6635 -> 89 bytes, counter = 199
```

`os.replace` এক ধাপে নাম বদলায়, তাই মাঝপথে থামলে হয় পুরোনো ফাইল, নয় নতুনটি, কখনো আধা নয়।

### ধাপ ৪: একটি follower

```python
class Follower:
    def __init__(self, leader_path, path):
        self.leader_path, self.path = leader_path, path
        open(path, "wb").close()
    def pull(self):
        have = os.path.getsize(self.path)
        with open(self.leader_path, "rb") as source, open(self.path, "ab") as mine:
            source.seek(have)
            return mine.write(source.read())

follower = Follower("tea.db", "copy.db")
follower.pull()
db.set("samosa", 12)
print("before pull:", TinyDB("copy.db").get("samosa"))
follower.pull()
print("after pull :", TinyDB("copy.db").get("samosa"))
```

```text [আউটপুট]
before pull: None
after pull : 12
```

Replication মানে log-এর বাকিটুকু পাঠানো। এতটাই সরল। (Compaction-এর পরে জায়গার হিসাব বদলে যায়, তাই আসল system-এ log-এর একটি নিজস্ব নম্বর থাকে।)

### নিজে বাড়ান

- প্রতি ৪ MB-তে নতুন ফাইল শুরু করুন, আর পুরোনোগুলো পেছনে compact করুন।
- `scan("a", "f")`: দুই key-র মাঝের সব। সূচি এখন dict, তাই পারে না। কী লাগবে? (সাজানো সূচি, [অধ্যায় ১৬](./indexing))
- [Hash ring](./consistent-hashing) দিয়ে তিনটি `TinyDB`-তে ভাগ করুন।

## মিশ্র প্রশ্ন

**১. পাঁচটি read replica দিয়েও লেখা ধীর। কেন?**

::: details উত্তর
প্রতিটি replica সব লেখাই লেখে। Replica পড়া ভাগ করে, লেখা নয়। আগে ধীর index আর lock দেখুন, শেষে shard।
:::

**২. `WHERE date(created_at) = '2026-01-01'` ধীর, অথচ index আছে। কেন?**

::: details উত্তর
কলামের ওপর function, তাই index কাজে লাগে না। লিখুন `created_at >= '2026-01-01' AND created_at < '2026-01-02'`।
:::

**৩. Concert-এর একই seat দুজন কিনলেন। সবচেয়ে ছোট সারাই?**

::: details উত্তর
`UNIQUE (concert_id, seat)`। দ্বিতীয়জনের `INSERT` ব্যর্থ হবে, তাঁকে 409 দিন।
:::

**৪. User ধরে shard করা হয়েছে। Admin "আজকের মোট বিক্রি" চান। কীভাবে?**

::: details উত্তর
সব shard-এ জিজ্ঞেস করে মেলানো চলে, তবে ধীর। ভালো: অর্ডারের ঘটনা একটি আলাদা analytics জায়গায় পাঠিয়ে সেখানে হিসাব ([অধ্যায় ৩৭](./batch-processing))।
:::

**৫. একটি cache server মরতেই database পড়ে গেল। কী বদলাবেন?**

::: details উত্তর
`% n`-এর বদলে consistent hashing, সাথে virtual node, যেন মরা server-এর ভার সবার মাঝে ভাগ হয়।
:::

**৬. (Part 2 থেকে) Upload মাঝপথে কাটলে ২ GB আবার শুরু থেকে। কী করবেন?**

::: details উত্তর
টুকরো করে পাঠান, প্রতিটির fingerprint-সহ। Server জানাক কোনগুলো আছে, বাকিগুলো পাঠান। একই টুকরো আবার এলেও ক্ষতি নেই, কাজটি idempotent।
:::

**৭. (Part 1 থেকে) দিনে ১ কোটি অর্ডার, প্রতিটি ১ KB, তিন copy। দুই বছরে কত?**

::: details উত্তর
১০ GB × ৩ × ৭৩০ ≈ ২২ TB। এক machine-এ কষ্ট, তাই পুরোনো মাস আলাদা করুন বা shard ভাবুন।
:::

## রিভিশন

- [ ] সন্দেহে কোন database, আর কেন, বলতে পারি
- [ ] `EXPLAIN` পড়ে SCAN আর SEARCH চিনতে পারি
- [ ] Lost update-এর তিন ওষুধ জানি
- [ ] Replica আর shard কোনটি কী ভাগ করে, বলতে পারি
- [ ] Hash ring কাগজে আঁকতে পারি

সবগুলো পারলে [Part 4: Cache ও CDN](./caching)।
