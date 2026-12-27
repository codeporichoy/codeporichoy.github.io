# ৩৮. WAL: বিদ্যুৎ গেলেও

> **এই অধ্যায় শেষে পারবেন:** "commit হয়েছে" কথাটির পেছনের প্রতিশ্রুতি বুঝতে, database-কে জোর করে মেরে তথ্য ফিরে পেতে, আর গতি ও নিরাপত্তার দরাদরি জেনে করতে।
>
> **আগে জানা দরকার:** [Transaction](./transactions), [Page](./storage)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

ভোলা কাকা প্রতিটি বিক্রির পর মূল খাতার ঠিক পাতাটি খুঁজে লেখেন না। কাউন্টারে একটি **টুকে রাখার খাতা** আছে, একটার পর একটা লাইন লেখেন, এক সেকেন্ড। অবসরে সেগুলো মূল খাতায় তোলেন।

একদিন মাঝপথে চা পড়ে মূল খাতার পাতা নষ্ট। কাকা হাসলেন। গতকালের ভালো কপি আর টুকে রাখার খাতা মিলিয়ে সব আবার লিখলেন।

## সহজ করে ভাবুন: আগে টুকে রাখা

**১. Page বদলায় memory-তে** → **২. কী বদলাল, WAL-এ এক লাইন** → **৩. `COMMIT`: WAL disk-এ পৌঁছানো নিশ্চিত (`fsync`)** → **৪. অতিথিকে "হয়েছে"** → **৫. অনেক পরে, page-গুলো টেবিলের file-এ**

WAL = write-ahead log, "আগে লেখা খাতা"। মূল file-এ লেখা মানে নানা জায়গায় লাফানো। WAL-এ লেখা মানে শুধু শেষে জোড়া। তাই দ্রুত।

পঞ্চম ধাপটি মাঝে মাঝে সব একসাথে হয়, নাম **checkpoint**। Database হঠাৎ মরলে শেষ checkpoint থেকে WAL আবার পড়ে।

## কোডে দেখি

### ১. একটি UPDATE কত WAL লেখে?

```sql
CREATE TABLE notes (id int PRIMARY KEY, body text);
INSERT INTO notes SELECT n, 'hello' FROM generate_series(1, 1000) n;
CHECKPOINT;
EXPLAIN (ANALYZE, WAL, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF) UPDATE notes SET body = 'world' WHERE id = 1;
EXPLAIN (ANALYZE, WAL, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF) UPDATE notes SET body = 'again' WHERE id = 2;
```

```text [নমুনা আউটপুট]
CREATE TABLE
INSERT 0 1000
CHECKPOINT
                              QUERY PLAN
-----------------------------------------------------------------------
 Update on notes (actual rows=0.00 loops=1)
   WAL: records=4 fpi=3 bytes=19161 fpi bytes=18932
   ->  Index Scan using notes_pkey on notes (actual rows=1.00 loops=1)
         Index Cond: (id = 1)
         Index Searches: 1
         WAL: records=1 fpi=1 bytes=8213 fpi bytes=8164
(6 rows)

                              QUERY PLAN
-----------------------------------------------------------------------
 Update on notes (actual rows=0.00 loops=1)
   WAL: records=2 bytes=129
   ->  Index Scan using notes_pkey on notes (actual rows=1.00 loops=1)
         Index Cond: (id = 2)
         Index Searches: 1
         WAL: records=1 bytes=56
(6 rows)
```

দুটি প্রায় একই কাজ, অথচ প্রথমটি ১৯ KB, দ্বিতীয়টি ১২৯ byte! `fpi` মানে full page image। Checkpoint-এর পর কোনো page **প্রথমবার** ছুঁলে তার পুরো ৮ KB-র কপি WAL-এ যায়, কারণ আধা লেখা page শুধু "কী বদলাল" দিয়ে সারানো যায় না। চা পড়া পাতার গল্পটিই।

### ২. Database-কে মেরে ফেলা

`pg_ctl stop` নয়, সরাসরি `kill -9`-এর মতো, যেন বিদ্যুৎ গেল:

```bash
docker exec db psql -U postgres play -c "INSERT INTO notes VALUES (5000, 'saved just before the crash')"
docker kill db
docker start db
sleep 3
docker exec db psql -U postgres play -c "SELECT * FROM notes WHERE id = 5000"
docker logs db 2>&1 | grep -oE "database system was not properly shut down.*|redo starts|redo done" | tail -3
```

```text [নমুনা আউটপুট]
INSERT 0 1
db
db
  id  |            body
------+-----------------------------
 5000 | saved just before the crash
(1 row)

database system was not properly shut down; automatic recovery in progress
redo starts
redo done
```

(খোলা psql জানালাটিও বন্ধ হয়ে গেছে। `docker exec -it db psql -U postgres play` দিয়ে আবার খুলুন।)

Log-এ পুরো গল্প: "ঠিকমতো বন্ধ হয়নি", তারপর `redo`, মানে খাতা দেখে আবার লেখা। Commit হওয়া সারিটি আছে।

### ৩. নিজে বানাই: ৩০ লাইনের WAL

```python
import json
import os
import tempfile

class Store:
    def __init__(self, folder):
        self.path, self.data = os.path.join(folder, "wal.log"), {}
        if os.path.exists(self.path):
            waiting = {}
            for line in open(self.path):
                try:
                    entry = json.loads(line)
                except json.JSONDecodeError:
                    break                                   # a half-written last line: the crash happened here
                if entry["do"] == "set":
                    waiting[entry["key"]] = entry["value"]
                else:                                       # commit
                    self.data.update(waiting)
                    waiting = {}
        self.log = open(self.path, "a")

    def set(self, key, value):
        self.log.write(json.dumps({"do": "set", "key": key, "value": value}) + "\n")

    def commit(self):
        self.log.write('{"do": "commit"}\n')
        self.log.flush()
        os.fsync(self.log.fileno())                         # only now may we say "done"

folder = tempfile.mkdtemp()
shop = Store(folder)
shop.set("tea", 20)
shop.set("bun", 15)
shop.commit()
shop.set("tea", 999)                                        # never committed
shop.log.write('{"do": "set", "key": "bu')                  # the power goes out in the middle of a line
shop.log.flush()

print("after the crash:", Store(folder).data)
```

```text [আউটপুট]
after the crash: {'tea': 20, 'bun': 15}
```

আধা লাইন আর commit ছাড়া বদল, দুটিই বাদ। আসল WAL-ও ঠিক এই নিয়মে, শুধু প্রতিটি লাইনে একটি checksum থাকে।

### ৪. `fsync`-এর দাম

```sql
\timing on
DO $$ BEGIN FOR i IN 1..1000 LOOP INSERT INTO notes VALUES (10000 + i, 'x'); COMMIT; END LOOP; END $$;
SET synchronous_commit = off;
DO $$ BEGIN FOR i IN 1..1000 LOOP INSERT INTO notes VALUES (20000 + i, 'x'); COMMIT; END LOOP; END $$;
RESET synchronous_commit;
DO $$ BEGIN FOR i IN 1..1000 LOOP INSERT INTO notes VALUES (30000 + i, 'x'); END LOOP; END $$;
\timing off
```

```text [নমুনা আউটপুট]
Timing is on.
DO
Time: 875.917 ms
SET
Time: 0.073 ms
DO
Time: 6.036 ms
RESET
Time: 0.040 ms
DO
Time: 4.539 ms
Timing is off.
```

- প্রথমটি: হাজার commit, হাজারবার disk-এর অপেক্ষা।
- দ্বিতীয়টি: অপেক্ষা নেই। দাম: হঠাৎ মরলে শেষ এক সেকেন্ডের কম সময়ের commit **হারাতে পারে** (কিন্তু তথ্য এলোমেলো হয় না)।
- তৃতীয়টি: হাজার সারি, **এক** commit। কোনো ঝুঁকি ছাড়াই দ্রুত।

## কোন সুইচে কী হারায়

| সেটিং | হঠাৎ মরলে | কখন |
| --- | --- | --- |
| `synchronous_commit = on` | কিছু না | টাকা, অর্ডার, ডিফল্ট |
| `synchronous_commit = off` | শেষ কয়েকশো মিলিসেকেন্ড | click গোনা, log। শুধু ওই transaction-এও দেওয়া যায় |
| `UNLOGGED` টেবিল | **পুরো টেবিল খালি** | আবার বানানো যায় এমন cache |
| `fsync = off` | **পুরো database নষ্ট হতে পারে** | কখনো না (শুধু ফেলে দেওয়ার test-এ) |

## বলুন তো, WAL আর কোথায় কাজে লাগে?

খাতায় প্রতিটি বদল ক্রমে লেখা। এই এক জিনিস দিয়ে আর কী কী করা যায়?

::: details উত্তর দেখুন
**(১) Replica:** খাতাটি আরেক server-এ পাঠান, সেও একই জায়গায় পৌঁছায় ([অধ্যায় ৪৭](./replication))। **(২) সময়ে ফেরা:** পুরোনো backup + খাতা "গতকাল ৩:১৫ পর্যন্ত" ([অধ্যায় ৪৬](./backup))। **(৩) অন্যকে জানানো (CDC):** খাতা পড়ে search বা analytics-এ পাঠানো।
:::

## সাধারণ ভুল

**১. "ধীর" বলে `fsync = off`।** একদিন বিদ্যুৎ যাবে, আর database খুলবেই না।

**২. একটি একটি করে হাজার commit।** একসাথে করুন। গতির সবচেয়ে সস্তা জায়গা এটি।

**৩. `pg_wal` folder ভরে গেছে দেখে হাতে মোছা।** সেটি **আবর্জনা নয়**, মুছলে database শেষ। কারণ খুঁজুন: সাধারণত পড়ে থাকা replication slot, বা backup-এর কমান্ড ব্যর্থ হচ্ছে।

## পাঁচ লাইনে সারাংশ

1. আগে WAL, পরে মূল file।
2. `COMMIT` ফেরে WAL disk-এ পৌঁছালে।
3. মরে গেলে শেষ checkpoint থেকে WAL আবার চলে।
4. ছোট commit জোড়া দিন, `fsync` বন্ধ নয়।
5. একই খাতা দিয়ে replica, সময়ে ফেরা, CDC।

## নিজেকে যাচাই করুন

**১. Checkpoint খুব ঘন হলে কী ক্ষতি? খুব কম হলে?**

::: details উত্তর
ঘন হলে বারবার page লেখা, আর প্রতি checkpoint-এর পর প্রথমবার page-এর পুরো কপি WAL-এ, তাই WAL-ও ফোলে। খুব কম হলে মরার পর অনেক WAL আবার চালাতে হয়, উঠতে দেরি। সাধারণত `max_wal_size` বাড়িয়ে ১৫ মিনিটে একটি।
:::

**২. "Disk বলেছে লিখেছি" মানেই কি লেখা?**

::: details উত্তর
সবসময় না। কিছু সস্তা disk নিজের ছোট memory-তে রেখেই "হয়েছে" বলে। ভালো server-এর disk-এ বিদ্যুৎ যাওয়ার পরও ওই memory বাঁচানোর ব্যবস্থা থাকে। `pg_test_fsync` চালিয়ে অবিশ্বাস্য দ্রুত ফল পেলে সন্দেহ করুন।
:::

## হাতে-কলমে

আমাদের `Store`-এ `checkpoint()` যোগ করুন: `data` একটি আলাদা file-এ নিরাপদে লিখে WAL খালি করে। মাঝপথে মরলেও যেন আগের file ভালো থাকে।

::: details সমাধান
```python
class Store2(Store):
    def __init__(self, folder):
        self.snapshot = os.path.join(folder, "data.json")
        super().__init__(folder)
        if os.path.exists(self.snapshot):
            self.data = {**json.load(open(self.snapshot)), **self.data}

    def set_now(self, key, value):
        self.set(key, value)
        self.commit()
        self.data[key] = value

    def checkpoint(self):
        with open(self.snapshot + ".new", "w") as file:
            json.dump(self.data, file)
            file.flush()
            os.fsync(file.fileno())
        os.replace(self.snapshot + ".new", self.snapshot)   # one step: the old file or the new one, never half
        self.log.close()
        self.log = open(self.path, "w")

folder = tempfile.mkdtemp()
shop = Store2(folder)
for price in range(100):
    shop.set_now("tea", price)
print("wal lines:", len(open(shop.path).readlines()))
shop.checkpoint()
shop.set_now("bun", 15)
print("wal lines:", len(open(shop.path).readlines()), Store2(folder).data)
```

```text [আউটপুট]
wal lines: 200
wal lines: 2 {'tea': 99, 'bun': 15}
```

`os.replace` এক ধাপে নাম বদলায়। আর নতুন file লেখা **তারপর** WAL খালি, এই ক্রমটি উল্টালে তথ্য হারাতে পারে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `COMMIT` থেকে "হয়েছে" পর্যন্ত কী কী ঘটে?
- `synchronous_commit = off` আর `fsync = off`: কোনটিতে কী হারায়?
- WAL-এর আরও তিনটি ব্যবহার?
