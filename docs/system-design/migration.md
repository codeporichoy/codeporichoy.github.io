# ৪০. না থামিয়ে বদলানো: Strangler, Expand-Contract

> **এই অধ্যায় শেষে পারবেন:** চালু system-এর একটি অংশ বা একটি টেবিল এমনভাবে বদলাতে যাতে কেউ টের না পান, আর যেকোনো ধাপ থেকে ফেরা যায়।
>
> **আগে জানা দরকার:** [Monolith না microservices](./microservices), [Replication](./replication)

## গল্প দিয়ে শুরু

রিনা নতুন রান্নাঘর বানাবেন। দোকান এক মাস বন্ধ রেখে? গ্রাহক সব অন্য দোকানে চলে যাবেন।

তিনি নতুন রান্নাঘর **পাশে** বানালেন। প্রথমে শুধু সিঙ্গারা সেখানে। এক সপ্তাহ ঠিক চলল, তারপর মিষ্টি, তারপর চা। শেষে পুরোনোটিতে কেউ যায় না, তখন ভাঙলেন। কোনো দিন দোকান বন্ধ হয়নি, আর যেদিন নতুন চুলা ধরেনি, সেদিন সিঙ্গারা আবার পুরোনোটিতেই ভাজা হয়েছে।

## সহজ করে ভাবুন: বটগাছ

**Strangler fig** এক রকম লতা-বট: পুরোনো গাছকে ঘিরে বাড়ে, আর একদিন ভেতরের গাছটি আর থাকে না। সামনে একটি দরজা (gateway) রেখে একটি একটি পথ নতুনের দিকে ঘোরানোর নাম তাই strangler pattern।

```mermaid
flowchart LR
  U[মানুষ] --> G{Gateway}
  G -- /samosa --> N[নতুন]
  G -- বাকি সব --> O[পুরোনো]
```

পুরোটা একবারে নতুন করে লেখা (**big bang rewrite**) প্রায় সব সময় ডোবে: মাসের পর মাস কিছুই বেরোয় না, আর ততদিনে পুরোনোটি আরও বদলে গেছে।

## কোডে দেখি

### ১. একটু একটু করে মানুষ পাঠানো

```python
import zlib

def bucket(user):
    return zlib.crc32(user.encode()) % 100

def kitchen(user, percent_new):
    return "new" if bucket(user) < percent_new else "old"

users = [f"user{n}" for n in range(10_000)]
for percent in (1, 10, 50, 100):
    on_new = sum(kitchen(u, percent) == "new" for u in users)
    print(f"{percent:3}% -> {on_new} users on the new one")

stays = all(kitchen(u, 50) == "new" for u in users if kitchen(u, 10) == "new")
print("nobody jumps back when we go from 10 to 50:", stays)
```

```text [আউটপুট]
  1% -> 97 users on the new one
 10% -> 966 users on the new one
 50% -> 5009 users on the new one
100% -> 10000 users on the new one
nobody jumps back when we go from 10 to 50: True
```

এলোমেলো নয়, hash, যেন একজন মানুষ বারবার এপার-ওপার না করেন। গোলমাল হলে সংখ্যাটি ০-তে ফেরান, কয়েক সেকেন্ডে সব আগের মতো। এই সুইচের নাম **feature flag**।

### ২. ছায়ায় চালিয়ে মেলানো

নতুনটি ঠিক উত্তর দেয় কি না, গ্রাহককে ঝুঁকিতে না ফেলে:

```python
def old_total(items):
    return sum(items) - (5 if sum(items) >= 100 else 0)

def new_total(items):
    return sum(items) - (5 if sum(items) > 100 else 0)

differences = []
def total(items):
    answer = old_total(items)
    shadow = new_total(items)
    if shadow != answer:
        differences.append((items, answer, shadow))
    return answer

for basket in ([10, 20], [50, 50], [90, 40], [100]):
    total(basket)
print("the user always got the old answer; differences found:", differences)
```

```text [আউটপুট]
the user always got the old answer; differences found: [([50, 50], 95, 100), ([100], 95, 100)]
```

`>=` আর `>`-এর bug ধরা পড়ল, একজন গ্রাহকও টের পেলেন না। এর নাম **shadow** বা dark launch। শুধু পড়ার কাজে; লেখা দুবার হলে বিপদ।

### ৩. কলামের নাম বদল: expand, migrate, contract

`name` ভেঙে `first` আর `last`। এক ধাপে করলে deploy-এর মাঝে পুরোনো app (এখনো চলছে!) মরে। তাই:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO users (name) VALUES ('Rina Akter'), ('Bhola Mia');")

def old_app():
    return [r[0] for r in db.execute("SELECT name FROM users ORDER BY id")]
def new_app():
    return [f"{a} {b}" for a, b in db.execute("SELECT first, last FROM users ORDER BY id")]

print("1 expand  :", end=" ")
db.executescript("ALTER TABLE users ADD COLUMN first TEXT; ALTER TABLE users ADD COLUMN last TEXT;")
print("old app still works:", old_app())

def write_both(full):
    first, last = full.split(" ", 1)
    db.execute("INSERT INTO users (name, first, last) VALUES (?, ?, ?)", (full, first, last))
write_both("Mitu Roy")

for user_id, name in db.execute("SELECT id, name FROM users WHERE first IS NULL").fetchall():
    db.execute("UPDATE users SET first = ?, last = ? WHERE id = ?", (*name.split(" ", 1), user_id))
print("2 backfill: old == new:", old_app() == new_app())

db.execute("ALTER TABLE users DROP COLUMN name")
print("3 contract:", new_app())
```

```text [আউটপুট]
1 expand  : old app still works: ['Rina Akter', 'Bhola Mia']
2 backfill: old == new: True
3 contract: ['Rina Akter', 'Bhola Mia', 'Mitu Roy']
```

প্রতিটি ধাপ আলাদা deploy, আর শেষেরটি ছাড়া প্রতিটি থেকে ফেরা যায়। `DROP`-এর আগে কয়েক দিন অপেক্ষা করুন। বড় টেবিলে backfill হয় হাজারে হাজারে, মাঝে থেমে থেমে।

### ৪. পুরো database সরানো

1. নতুনটিতে পুরোনো সব copy (snapshot)
2. Copy-র সময় যা বদলেছে তা log থেকে ধরানো (**CDC**), তারপর চলতেই থাকা
3. দুই দিক মেলানো: সংখ্যা, checksum, নমুনা
4. পড়া নতুনে, একটু একটু করে
5. লেখা নতুনে, আর **উল্টো দিকে** copy চালু রাখা, যেন ফেরা যায়
6. কয়েক সপ্তাহ পরে পুরোনোটি বন্ধ

```python
import hashlib

def checksum(rows):
    total = 0
    for row in rows:
        total ^= int.from_bytes(hashlib.sha256(repr(row).encode()).digest()[:8])
    return total

old, new = [(1, "tea"), (2, "cake"), (3, "bun")], [(3, "bun"), (1, "tea"), (2, "cakes")]
print("same count:", len(old) == len(new), "| same content:", checksum(old) == checksum(new))
print("after the fix:", checksum(old) == checksum([(3, "bun"), (1, "tea"), (2, "cake")]))
```

```text [আউটপুট]
same count: True | same content: False
after the fix: True
```

XOR করায় ক্রম আলাদা হলেও মেলে। শুধু সংখ্যা গুনলে ভুলটি ধরা পড়ত না।

## Deploy-এর তিন ধরন

| ধরন | কীভাবে | ভালো | খারাপ |
| --- | --- | --- | --- |
| Rolling | একটি একটি করে server বদল | বাড়তি server লাগে না | কিছুক্ষণ দুই version একসাথে |
| Blue-green | পাশে পুরো নতুন সেট, এক সুইচে বদল | এক মুহূর্তে ফেরা | দ্বিগুণ server |
| Canary | ১% মানুষে আগে | ভুলের ক্ষতি ছোট | ভালো মাপ না থাকলে ধরা পড়ে না |

তিনটিতেই **দুই version একসাথে চলে**, তাই database-এর বদল সব সময় আগের version-এর সাথেও চলতে হবে। Expand-contract ঐচ্ছিক সৌজন্য নয়।

## বলুন তো, কী ভাঙবে?

এক deploy-এ করিম `price` কলামের নাম `amount` করল আর code-ও বদলাল। Rolling deploy, ৪টি server। কী হয়?

::: details উত্তর দেখুন
Migration চলামাত্র এখনো পুরোনো code চালানো ৩টি server `price` খুঁজে 500 দিতে থাকে, যতক্ষণ না সব বদলায়। আর rollback করলে পুরোনো code ফেরে, কলাম ফেরে না, তখন **সবাই** ভাঙে। ঠিক পথ: `amount` যোগ, দুটোতেই লেখা, backfill, পড়া নতুনটিতে, তারপর আরেক দিন `price` মোছা।
:::

## সাধারণ ভুল

**১. চালু লাখো সারির টেবিলে ভারী `ALTER`।** Lock ধরে সব অর্ডার দাঁড় করিয়ে দেয়। আগে দেখুন আপনার database-এ কোন বদলটি তাৎক্ষণিক, বাকিগুলো ধাপে ধাপে।

**২. ফেরার পথ পরখ না করা।** Rollback একবার মহড়ায় চালান। দরকারের সময় প্রথমবার নয়।

**৩. পুরোনোটি কখনো না মোছা।** দুটোই বছরের পর বছর চলে, দুটোরই যত্ন লাগে। মোছার তারিখ শুরুতেই লিখুন।

## পাঁচ লাইনে সারাংশ

1. পাশে বানান, একটু একটু করে ঘোরান, শেষে পুরোনোটি সরান।
2. Hash দিয়ে ভাগ, flag দিয়ে ফেরা।
3. ছায়ায় চালিয়ে মেলান, গ্রাহক পুরোনো উত্তরই পাবেন।
4. Expand → backfill → contract, আলাদা আলাদা deploy।
5. Deploy-এ দুই version একসাথে চলে, সব সময়।

## নিজেকে যাচাই করুন

**১. Feature flag জমে গেলে?**

::: details উত্তর
প্রতিটি একটি `if`, দুই বছরে দুইশো। কাজ শেষে সাত দিনের মধ্যে মোছার নিয়ম রাখুন।
:::

**২. Canary-তে কী দেখব?**

::: details উত্তর
Error হার, p99, আর একটি ব্যবসার সংখ্যা (অর্ডার হচ্ছে তো?)। পুরোনোর সাথে পাশাপাশি তুলনা।
:::

**৩. পুরোনো system-এর অদ্ভুত নিয়মগুলো?**

::: details উত্তর
নতুন আর পুরোনোর মাঝে একটি অনুবাদক স্তর (anti-corruption layer), যেন অদ্ভুতটুকু নতুনে না ঢোকে।
:::

## হাতে-কলমে

`kitchen`-এ যোগ করুন: নতুনটিতে পরপর ৩টি ভুল হলে `percent_new` নিজে ০ হয়ে যাবে।

::: details সমাধান
```python
class Rollout:
    def __init__(self, percent, limit=3):
        self.percent, self.limit, self.errors = percent, limit, 0
    def call(self, user, new, old):
        if bucket(user) >= self.percent:
            return old()
        try:
            result = new()
            self.errors = 0
            return result
        except Exception:
            self.errors += 1
            if self.errors >= self.limit:
                self.percent = 0
            return old()

def broken():
    raise RuntimeError

rollout = Rollout(percent=50)
answers = [rollout.call(u, broken, lambda: "tea") for u in users[:100]]
print("everyone got tea:", set(answers) == {"tea"}, "| percent now:", rollout.percent)
```

```text [আউটপুট]
everyone got tea: True | percent now: 0
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- বটগাছের গল্পে ধাপগুলো বলুন।
- কলামের নাম বদলাতে কয়টি deploy, কেন?
- Shadow চালানো কোন কাজে চলে না?
