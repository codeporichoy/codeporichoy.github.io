# ২৮. Consistency-র স্তর ও Quorum

> **এই অধ্যায় শেষে পারবেন:** Strong থেকে eventual পর্যন্ত স্তরগুলো উদাহরণে চিনতে, R + W > N কেন কাজ করে দেখাতে, আর CRDT দিয়ে copy মেলাতে।
>
> **আগে জানা দরকার:** [CAP](./cap-theorem)

## গল্প দিয়ে শুরু

Facebook-এ মিতু লিখল, "হারিয়ে গেছে আমার বিড়াল!" দশ মিনিট পরে: "পেয়ে গেছি!" করিম মন্তব্য করল, "দারুণ খবর!"

ভোলা কাকার ফোনে আগে পৌঁছাল প্রথম পোস্ট আর করিমের মন্তব্য। তিনি পড়লেন: "হারিয়ে গেছে আমার বিড়াল!", নিচে করিম: "দারুণ খবর!" করিমের সাথে কথা বন্ধ।

ডেটা শেষমেশ সব জায়গায় ঠিকই পৌঁছাবে। কিন্তু **কোন ক্রমে, কতক্ষণে**, তা-ও একটি প্রতিশ্রুতি, আর তার দাম আছে।

## সহজ করে ভাবুন: প্রতিশ্রুতির মই

| স্তর | প্রতিশ্রুতি | দাম |
| --- | --- | --- |
| **Strong** (linearizable) | লেখা হয়ে গেলে সবাই সাথে সাথে সেটিই দেখে | ধীর, তার কাটলে থামে |
| **Causal** | কারণ আগে, ফল পরে। উত্তর কখনো প্রশ্নের আগে নয় | মাঝারি |
| **Read-your-writes** | নিজের লেখা নিজে দেখি | সস্তা |
| **Monotonic reads** | একবার নতুন দেখলে আর পুরোনোতে ফিরি না | সস্তা |
| **Eventual** | লেখা থামলে একদিন সবাই মিলবে | সবচেয়ে দ্রুত |

ওপরেরটি সব সময় "ভালো" নয়। **যতটুকু লাগে ততটুকু কিনুন।**

## কোডে দেখি

### ১. Monotonic reads ভাঙলে

```python
replicas = [{"score": 3}, {"score": 1}]
print("refresh, refresh:", [replicas[n % 2]["score"] for n in range(4)])

def sticky(user):
    return replicas[len(user) % 2]["score"]

print("always the same replica:", [sticky("mitu") for _ in range(4)])
```

```text [আউটপুট]
refresh, refresh: [3, 1, 3, 1]
always the same replica: [3, 3, 3, 3]
```

Score ৩ থেকে ১-এ নামল! একই মানুষকে একই replica-তে পাঠালেই সারে। পুরোনো দেখতে পারেন, পেছনে যাবেন না।

### ২. Quorum: বেশির ভাগের জাদু

N টি copy। লেখা "হয়েছে" যখন W জন পেয়েছে, পড়া হয় R জনের কাছ থেকে, আর সবচেয়ে নতুনটি নিই।

```python
from itertools import combinations

def always_sees_latest(n, w, r):
    nodes = range(n)
    return all(set(ws) & set(rs) for ws in combinations(nodes, w) for rs in combinations(nodes, r))

for n, w, r in [(3, 2, 2), (3, 1, 1), (3, 3, 1), (3, 1, 3), (5, 3, 3), (5, 2, 3)]:
    print(f"N={n} W={w} R={r}: R+W={r + w} {'>' if r + w > n else '<='} N -> {'always overlaps' if always_sees_latest(n, w, r) else 'can miss the write'}")
```

```text [আউটপুট]
N=3 W=2 R=2: R+W=4 > N -> always overlaps
N=3 W=1 R=1: R+W=2 <= N -> can miss the write
N=3 W=3 R=1: R+W=4 > N -> always overlaps
N=3 W=1 R=3: R+W=4 > N -> always overlaps
N=5 W=3 R=3: R+W=6 > N -> always overlaps
N=5 W=2 R=3: R+W=5 <= N -> can miss the write
```

R + W > N হলে লেখার দল আর পড়ার দলে **অন্তত একজন একই লোক** থাকবেনই, আর তিনি নতুনটি জানেন। কবুতরের খোপের যুক্তি, কোনো জাদু নয়।

- `W=2, R=2` (N=3): সাধারণ পছন্দ, একজন অসুস্থ হলেও চলে
- `W=3, R=1`: পড়া দ্রুত, কিন্তু একজন মরলেই লেখা বন্ধ
- `W=1, R=1`: সবচেয়ে দ্রুত, শুধু eventual

### ৩. পড়তে পড়তে সারানো

```python
nodes = [{"v": 5, "t": 9}, {"v": 5, "t": 9}, {"v": 2, "t": 4}]

def quorum_read(asked):
    newest = max((nodes[i] for i in asked), key=lambda n: n["t"])
    for i in asked:
        if nodes[i]["t"] < newest["t"]:
            nodes[i] = dict(newest)
            print("  repaired node", i)
    return newest["v"]

print(quorum_read([1, 2]))
print(nodes[2])
```

```text [আউটপুট]
  repaired node 2
5
{'v': 5, 't': 9}
```

এর নাম **read repair**। যা কেউ পড়ে না, তা সারাতে পেছনে আলাদা মেলানো চলে (anti-entropy)।

### ৪. একসাথে দুটি লেখা: কে জিতবে?

Last write wins সহজ, কিন্তু একটি লেখা হারায়, আর ঘড়ি ভুল হলে ([অধ্যায় ২৯](./clocks)) **নতুনটিই** হারাতে পারে। তাই চেষ্টা থাকে এমন গড়নের, যা **যেভাবেই মেলান, একই ফল** দেয়। নাম **CRDT**:

```python
class Counter:
    """each node only ever adds in its own slot"""
    def __init__(self, me):
        self.me, self.slots = me, {}
    def add(self, n=1):
        self.slots[self.me] = self.slots.get(self.me, 0) + n
    def merge(self, other):
        for node, value in other.slots.items():
            self.slots[node] = max(self.slots.get(node, 0), value)
    @property
    def value(self):
        return sum(self.slots.values())

dhaka, london = Counter("dhaka"), Counter("london")
dhaka.add(3); london.add(4)
dhaka.merge(london); dhaka.merge(london)
london.merge(dhaka)
print(dhaka.value, london.value)
```

```text [আউটপুট]
7 7
```

`dhaka.merge(london)` দুবার হলো, তবু ৭। যোগ করলে ১১ হয়ে যেত। Merge যেন **ক্রম, দল আর পুনরাবৃত্তি**, কোনোটিরই পরোয়া না করে: এটিই CRDT-র পুরো কৌশল। Google Docs ধরনের app, Redis-এর multi-region, নোট নেওয়ার offline app এতে চলে ([অধ্যায় ৭০](./google-docs))।

## কোন অংশে কোনটি

| কাজ | যথেষ্ট স্তর |
| --- | --- |
| টাকা, শেষ seat, username | Strong |
| Chat, মন্তব্যের উত্তর | Causal |
| নিজের profile বদলানো | Read-your-writes |
| Feed, live score | Monotonic |
| View সংখ্যা | Eventual |

## বলুন তো, পড়া কি নতুনটি পাবে?

N=5, W=3। একজন node মরে আছে, পড়া R=3। তারপর দুজন মরলে?

::: details উত্তর দেখুন
একজন মরলে চারজন আছেন, ৩ জন লেখেন, ৩ জন পড়েন, ৩ + ৩ > ৫, ঠিক আছে। দুজন মরলেও তিনজন আছেন, লেখা-পড়া দুটোই চলে। **তিনজন** মরলে আর quorum হয় না, system থামে (C-কে বেছেছে)। ৫ copy তাই ২ জনের মৃত্যু সয়, ৩ copy সয় ১ জনের।
:::

## সাধারণ ভুল

**১. Eventual মানে "কয়েক ঘণ্টা" ভাবা।** সাধারণত কয়েক ms। কিন্তু **কোনো সীমার প্রতিশ্রুতি নেই**, তাই code লিখুন যেন এক মিনিট হলেও অদ্ভুত কিছু না হয়।

**২. R + W > N মানেই transaction ভাবা।** শুধু এক key-তে সবশেষ মান। দুজন একসাথে পড়ে-ভেবে-লিখলে lost update তখনও হয়।

**৩. জোড় সংখ্যার node।** ৪ জনে বেশির ভাগ ৩, তাই মাত্র একজনের মৃত্যু সয়, ৩ জনের সমান। বাড়তি খরচ, বাড়তি লাভ নেই।

## পাঁচ লাইনে সারাংশ

1. Consistency একটি মই, হ্যাঁ/না নয়।
2. বিড়ালের গল্পের ওষুধ causal।
3. R + W > N হলে দুই দলে একজন মিলবেই।
4. বিজোড় সংখ্যার node রাখুন।
5. CRDT: যেভাবেই মেলান, একই ফল।

## নিজেকে যাচাই করুন

**১. Linearizable আর serializable এক?**

::: details উত্তর
না। Linearizable: একটি জিনিসে সবশেষ মান, আসল সময় ধরে। Serializable: অনেক জিনিসের transaction যেন একের পর এক চলেছে। দুটো একসাথে হলে "strict serializable"।
:::

**২. Sloppy quorum কী?**

::: details উত্তর
আসল মালিক মরা থাকলে পাশের কাউকে ধরে রাখতে দেওয়া (hinted handoff)। লেখা চলে, কিন্তু R + W-র গ্যারান্টি দুর্বল হয়।
:::

**৩. Counter-এ বিয়োগ করবেন কীভাবে?**

::: details উত্তর
দুটি counter রাখুন, একটি যোগের, একটি বিয়োগের। মান = তফাত।
:::

## হাতে-কলমে

একটি "শুধু যোগ আর একবার মোছা" set বানান (2P-Set): যোগের set আর মোছার set আলাদা। দুই copy-র ঝুড়ি মেলান যাতে মোছা জিনিস ফিরে না আসে।

::: details সমাধান
```python
class Cart:
    def __init__(self):
        self.added, self.removed = set(), set()
    def merge(self, other):
        self.added |= other.added
        self.removed |= other.removed
    @property
    def items(self):
        return sorted(self.added - self.removed)

phone, laptop = Cart(), Cart()
phone.added |= {"tea", "cake"}
laptop.merge(phone)
laptop.removed.add("cake")
phone.added.add("samosa")
phone.merge(laptop); laptop.merge(phone)
print(phone.items, laptop.items)
```

```text [আউটপুট]
['samosa', 'tea'] ['samosa', 'tea']
```

সীমা: একবার মুছলে সেই জিনিস আর যোগ করা যায় না। আসল library প্রতিটি যোগকে আলাদা id দিয়ে এটি সারায় (OR-Set)।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- বিড়ালের গল্পে কোন প্রতিশ্রুতি ভেঙেছে?
- R + W > N কেন কাজ করে, এক বাক্যে?
- CRDT-র merge-এর তিন গুণ?
