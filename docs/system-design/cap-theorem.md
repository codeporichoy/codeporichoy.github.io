# ২৭. CAP আর PACELC

> **এই অধ্যায় শেষে পারবেন:** Network কাটলে consistency আর availability-র মধ্যে কেন বাছতেই হয় তা দেখাতে, আর কোন কাজে কোনটি তা বলতে।
>
> **আগে জানা দরকার:** [Replication](./replication)

## গল্প দিয়ে শুরু

রিনার দুটি দোকান, দুই খাতা। প্রতিটি বিক্রির পরে ফোনে একে অন্যকে জানায়। একদিন ফোনের লাইন কাটা।

এক গ্রাহক এসে বললেন, "আমার জমা ৫০০ টাকা তুলব।" এখানকার খাতায় ৫০০ আছে। কিন্তু অন্য দোকান থেকে একটু আগে তুলে নেননি তো? জানার উপায় নেই। রিনার সামনে ঠিক দুটি পথ:

- **"এখন দেওয়া যাবে না, লাইন আসুক।"** ভুল হবে না, কিন্তু গ্রাহক ফিরে গেলেন।
- **"নিন।"** গ্রাহক খুশি, কিন্তু হয়তো দুবার দেওয়া হলো।

তৃতীয় পথ নেই। এটিই CAP theorem, পুরোটা।

## সহজ করে ভাবুন: তিন অক্ষর

| অক্ষর | মানে |
| --- | --- |
| **C**onsistency | সবাই সব সময় **একই, সবশেষ** জিনিস দেখে |
| **A**vailability | জীবিত প্রতিটি node উত্তর **দেয়**, error নয় |
| **P**artition tolerance | মাঝের তার কাটলেও system চলে |

লোকে বলে "তিনটির দুটি বাছুন"। কথাটি একটু ভুল পথে নেয়। তার কাটবেই, আপনি না চাইলেও, তাই **P বাছার জিনিস নয়**। আসল কথা: **তার কাটলে C, না A?** তার ঠিক থাকলে দুটোই পান।

## কোডে দেখি

### ১. নিজে দেখুন

```python
class Shop:
    def __init__(self, name, mode):
        self.name, self.mode, self.balance, self.peer, self.line_ok = name, mode, 500, None, True
    def withdraw(self, amount):
        if not self.line_ok and self.mode == "CP":
            return f"{self.name}: refused, try later"
        if self.balance < amount:
            return f"{self.name}: not enough"
        self.balance -= amount
        if self.line_ok:
            self.peer.balance = self.balance
        return f"{self.name}: gave {amount}"

def day(mode):
    a, b = Shop("A", mode), Shop("B", mode)
    a.peer, b.peer = b, a
    a.line_ok = b.line_ok = False
    results = [a.withdraw(500), b.withdraw(500)]
    return results

print("CP:", day("CP"))
print("AP:", day("AP"))
```

```text [আউটপুট]
CP: ['A: refused, try later', 'B: refused, try later']
AP: ['A: gave 500', 'B: gave 500']
```

CP-তে কেউ টাকা পেল না, কিন্তু হিসাব ঠিক। AP-তে দুজনেই দিল, ৫০০ জমায় ১০০০ বেরিয়ে গেল।

### ২. AP মানে "ভুল" নয়, মানে "পরে মেলাব"

ঝুড়িতে জিনিস রাখা AP-র কাজ। লাইন ফিরলে দুই copy মেলাতে হয়:

```python
shop_a = {"tea", "cake"}
shop_b = {"tea", "samosa"}
print("merged cart:", sorted(shop_a | shop_b))
```

```text [আউটপুট]
merged cart: ['cake', 'samosa', 'tea']
```

যোগ করা মেলানো সহজ। কিন্তু A-তে `cake` মুছে থাকলে? মেলানোর পরে সেটি ফিরে আসবে, মরা জিনিস জেগে উঠল। তাই মোছাকেও একটি **ঘটনা** হিসেবে লিখতে হয় ([অধ্যায় ২৮](./consistency)-এ CRDT)।

### ৩. PACELC: তার ঠিক থাকলেও বাছাই আছে

CAP শুধু দুর্দিনের কথা বলে। বছরের ৩৬৪ দিন তার ঠিক থাকে, তখনও বাছতে হয়: **দ্রুত উত্তর, না সবশেষ উত্তর?**

> **P** হলে **A** না **C**; **E**lse (নাহলে) **L**atency না **C**onsistency।

```python
def read_ms(wait_for, copies_ms=(1, 70, 140)):
    return sorted(copies_ms)[wait_for - 1]

print("ask the nearest copy :", read_ms(1), "ms, may be old")
print("ask a majority       :", read_ms(2), "ms, up to date")
print("ask everybody        :", read_ms(3), "ms")
```

```text [আউটপুট]
ask the nearest copy : 1 ms, may be old
ask a majority       : 70 ms, up to date
ask everybody        : 140 ms
```

| System | তার কাটলে | এমনি দিনে |
| --- | --- | --- |
| Cassandra, DynamoDB (ডিফল্ট) | A | L, দ্রুত |
| Spanner, CockroachDB, etcd | C | C, একটু ধীর |
| MongoDB (ডিফল্ট) | C ঘেঁষা | নির্ভর করে সেটিংয়ে |

অনেক system-এ এটি **প্রতি query-তে** বাছা যায়, তাই "Cassandra AP" কথাটিও মোটা দাগের।

### ৪. প্রতি অংশের জন্য আলাদা

```python
features = {
    "withdraw money": "CP: a wrong answer costs money",
    "last seat on a bus": "CP: or sell and apologise",
    "shopping cart": "AP: merge later",
    "like count": "AP: nobody counts",
    "login": "AP for reading the profile, CP for changing the password",
}
for name, choice in features.items():
    print(f"{name:19} {choice}")
```

```text [আউটপুট]
withdraw money      CP: a wrong answer costs money
last seat on a bus  CP: or sell and apologise
shopping cart       AP: merge later
like count          AP: nobody counts
login               AP for reading the profile, CP for changing the password
```

বাসের seat-এর লাইনটি খেয়াল করুন। বিমান কোম্পানি ইচ্ছা করে বেশি টিকিট বেচে, পরে ক্ষমা চায় আর টাকা দেয়। **কখনো "ভুল + ক্ষতিপূরণ" ব্যবসার জন্য "না"-র চেয়ে সস্তা।** সেই সিদ্ধান্ত engineer একা নেন না।

## বলুন তো, CP না AP?

(ক) Username অনন্য হতে হবে। (খ) Online/offline সবুজ বিন্দু। (গ) DNS। (ঘ) কোন server এখন leader, সেই খাতা।

::: details উত্তর দেখুন
ক: **CP**, দুজনকে এক নাম দিলে পরে ফেরানো যায় না। খ: **AP**। গ: **AP**, পুরোনো ঠিকানা উত্তর না থাকার চেয়ে ভালো, তাই এত TTL। ঘ: **CP**, দুজন leader মানে [split brain](./replication)।
:::

## সাধারণ ভুল

**১. "আমরা CA বেছেছি।"** এক machine-এ সম্ভব, দুই machine হলেই তার আছে, আর তার কাটে।

**২. CAP-এর C আর ACID-এর C এক ভাবা।** CAP-এর C: সব copy একই দেখায়। ACID-এর C: ডেটার নিয়ম ভাঙে না। দুই আলাদা জিনিস, এক অক্ষর।

**৩. পুরো কোম্পানির জন্য একটি বাছাই।** ঝুড়ি AP, payment CP, একই app-এ।

## পাঁচ লাইনে সারাংশ

1. তার কাটবেই, তাই P বাছাই নয়, বাস্তবতা।
2. তার কাটলে: ভুল হওয়ার ঝুঁকি (A), না "পরে আসুন" (C)।
3. PACELC: এমনি দিনেও দ্রুত না সবশেষ, বাছতে হয়।
4. AP মানে পরে মেলানোর দায় আপনার।
5. প্রতি feature-এ আলাদা সিদ্ধান্ত।

## নিজেকে যাচাই করুন

**১. Partition কত ঘন ঘন হয়?**

::: details উত্তর
এক data center-এ কম, region-এর মাঝে বেশি। আর মনে রাখুন, খুব ধীর network বা এক মিনিট জমে যাওয়া server বাইরে থেকে partition-এর মতোই দেখায়।
:::

**২. CP system কি পুরো বন্ধ হয়ে যায়?**

::: details উত্তর
না। যে পাশে **বেশির ভাগ** node আছে তারা চলতেই থাকে, শুধু সংখ্যালঘু পাশ থামে।
:::

**৩. AP system-এ ডেটা হারায়?**

::: details উত্তর
হারাতেই হবে এমন নয়। Copy-রা পরে মেলে (eventual consistency), কিন্তু মেলানোর নিয়ম ভালো না হলে একটি লেখা চাপা পড়ে।
:::

## হাতে-কলমে

`Shop`-এ তৃতীয় একটি mode বানান: `"limit"`। লাইন কাটা থাকলে শুধু ১০০ টাকা পর্যন্ত দেয়। সবচেয়ে বেশি কত ক্ষতি হতে পারে?

::: details সমাধান
```python
class LimitShop(Shop):
    def withdraw(self, amount):
        if not self.line_ok and amount > 100:
            return f"{self.name}: only up to 100 today"
        return super().withdraw(amount)

a, b = LimitShop("A", "AP"), LimitShop("B", "AP")
a.line_ok = b.line_ok = False
print([a.withdraw(500), a.withdraw(100), b.withdraw(100)])
```

```text [আউটপুট]
['A: only up to 100 today', 'A: gave 100', 'B: gave 100']
```

প্রতিবার সর্বোচ্চ ১০০ ঝুঁকি (দিনের সীমা দিলে আরও শক্ত)। ATM network পড়লে ঠিক এমনটিই করে: বাস্তবের উত্তর প্রায়ই দুই চরমের মাঝখানে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রিনার কাটা লাইনের গল্পটি বলুন, C আর A কোথায়?
- "তিনটির দুটি" কথাটি কেন পুরো ঠিক নয়?
- PACELC-এর E কী যোগ করে?
