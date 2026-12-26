# ২০. Consistent Hashing: কম নড়াচড়ায় ভাগ

> **এই অধ্যায় শেষে পারবেন:** Hash ring লিখে দেখাতে যে একটি server এলে-গেলে শুধু তার ভাগটুকুই নড়ে, আর virtual node কেন লাগে।
>
> **আগে জানা দরকার:** [Sharding](./sharding)

## গল্প দিয়ে শুরু

রিনার চারটি cache server, `hash(key) % 4` দিয়ে ভাগ। শুক্রবার বিকেলে একটি মরল। ভাগশেষ এখন `% 3`, আর চার ভাগের তিন ভাগ key হঠাৎ **ভুল server-এ** খোঁজা হচ্ছে। কোথাও কিছু নেই, সব request একসাথে database-এ। Database-ও পড়ল।

একটি cache মরায় পুরো app গেল। দোষ `%`-এর।

## সহজ করে ভাবুন: গোল টেবিল

একটি গোল টেবিলে চারজন ওয়েটার বসে। গ্রাহকরাও টেবিলের ধারে বসেন, hash যেখানে বলে। নিয়ম: **ঘড়ির কাঁটার দিকে প্রথম যে ওয়েটার, তিনিই আপনার।**

একজন ওয়েটার উঠে গেলে? শুধু **তাঁর** গ্রাহকরা পরের জনের কাছে যান। বাকিরা টেরই পান না।

```mermaid
flowchart LR
  A((Server A)) --> k1[key ১] --> B((Server B)) --> k2[key ২] --> k3[key ৩] --> C((Server C)) --> A
```

## কোডে দেখি

### ১. Ring

```python
import bisect, zlib, hashlib
from collections import Counter

def h(text):
    return int.from_bytes(hashlib.md5(text.encode()).digest()[:4])

class Ring:
    def __init__(self, servers, points=1):
        self.points, self.ring = points, []
        for s in servers:
            self.add(s)
    def add(self, server):
        for n in range(self.points):
            bisect.insort(self.ring, (h(f"{server}#{n}"), server))
    def remove(self, server):
        self.ring = [p for p in self.ring if p[1] != server]
    def owner(self, key):
        i = bisect.bisect(self.ring, (h(key),))
        return self.ring[i % len(self.ring)][1]

keys = [f"user{n}" for n in range(20_000)]
ring = Ring("ABCD")
before = {k: ring.owner(k) for k in keys}
ring.remove("C")
moved = sum(before[k] != ring.owner(k) for k in keys)
print(f"ring: {moved / len(keys):.0%} moved, all of them were on C:", all(before[k] == "C" for k in keys if before[k] != ring.owner(k)))
print(f"hash % n: {sum(h(k) % 4 != h(k) % 3 for k in keys) / len(keys):.0%} moved")
```

```text [আউটপুট]
ring: 40% moved, all of them were on C: True
hash % n: 75% moved
```

`bisect` সাজানো তালিকায় "ঘড়ির কাঁটার দিকে পরের জন" খুঁজে দেয়, আর শেষে পৌঁছালে `%` দিয়ে শুরুতে ফেরে।

### ২. ভাগ সমান হয়নি

```python
def share(ring):
    count = Counter(ring.owner(k) for k in keys)
    return {s: f"{count[s] / len(keys):.0%}" for s in sorted(count)}

print("1 point each  :", share(Ring("ABCD")))
print("10 points each:", share(Ring("ABCD", 10)))
print("200 points    :", share(Ring("ABCD", 200)))
```

```text [আউটপুট]
1 point each  : {'A': '3%', 'B': '1%', 'C': '40%', 'D': '56%'}
10 points each: {'A': '12%', 'B': '41%', 'C': '21%', 'D': '26%'}
200 points    : {'A': '27%', 'B': '26%', 'C': '26%', 'D': '21%'}
```

চারটি এলোমেলো বিন্দু কখনো সমান দূরে পড়ে না। সমাধান **virtual node**: প্রতিটি server টেবিলে একবার নয়, শতবার বসে।

### ৩. Virtual node-এর দ্বিতীয় উপহার

```python
def heirs(points):
    ring = Ring("ABCD", points)
    before = {k: ring.owner(k) for k in keys}
    ring.remove("C")
    return dict(Counter(ring.owner(k) for k in keys if before[k] == "C"))

print("1 point   :", heirs(1))
print("200 points:", heirs(200))
```

```text [আউটপুট]
1 point   : {'A': 7942}
200 points: {'D': 1273, 'B': 2079, 'A': 1798}
```

এক বিন্দুতে C মরলে তার **পুরো** ভার একজনের ঘাড়ে, সে-ও মরতে পারে। দুইশো বিন্দুতে ভার সবার মাঝে ছড়ায়।

বড় machine-কে বেশি বিন্দু দিলে সে বেশি ভাগও পায়।

### ৪. Copy কোথায়

```python
def replicas(ring, key, count=3):
    i, found = bisect.bisect(ring.ring, (h(key),)), []
    while len(found) < count:
        server = ring.ring[i % len(ring.ring)][1]
        if server not in found:
            found.append(server)
        i += 1
    return found

ring = Ring("ABCDE", 200)
print("user7 lives on:", replicas(ring, "user7"))
```

```text [আউটপুট]
user7 lives on: ['E', 'C', 'D']
```

ঘড়ির কাঁটার দিকে পরের তিনজন **আলাদা** server। Cassandra আর DynamoDB-র পেছনের ভাবনা এটিই। প্রথমজন মরলে দ্বিতীয়জনের কাছে copy আগে থেকেই আছে।

## কোথায় পাবেন

- Cache client (memcached-এর "ketama")
- Cassandra, DynamoDB, Riak-এর ডেটা ভাগ
- Load balancer-এ "একই মানুষ একই server-এ"
- CDN-এর কোন machine কোন ফাইল রাখবে

ছোট বিকল্প **rendezvous hashing**: প্রতিটি server-এর জন্য `h(server + key)` হিসাব করে সবচেয়ে বড়টি নিন। Ring লাগে না, কয়েক ডজন server-এ চমৎকার।

## বলুন তো, কত নড়বে?

১০টি server-এর ring-এ (অনেক virtual node) একটি নতুন server যোগ হলো। মোটামুটি কত ভাগ key সরবে?

```python
ring = Ring([f"s{n}" for n in range(10)], 200)
before = {k: ring.owner(k) for k in keys}
ring.add("s10")
changed = [k for k in keys if before[k] != ring.owner(k)]
print(f"{len(changed) / len(keys):.0%} moved, all to the new one:", {ring.owner(k) for k in changed})
```

::: details উত্তর দেখুন
```text [আউটপুট]
10% moved, all to the new one: {'s10'}
```

প্রায় ১/১১। নতুনটি সবার কাছ থেকে একটু একটু নিয়েছে, পুরোনোদের নিজেদের মধ্যে কিছু নড়েনি।
:::

## সাধারণ ভুল

**১. `%` দিয়ে cache ভাগ।** একটি server নড়লেই প্রায় সব cache একসাথে অকেজো।

**২. Virtual node ছাড়া ring।** ভাগ অসমান, আর একজন মরলে পুরো ভার একজনের ওপর।

**৩. সব জায়গায় ring লাগানো।** Server সংখ্যা না বদলালে, বা বালতি-ধরে-ভাগ ([অধ্যায় ১৯](./sharding)) করলে এর দরকার নেই।

## পাঁচ লাইনে সারাংশ

1. `% n`-এ একজন নড়লে প্রায় সবাই নড়ে।
2. Ring-এ নড়ে শুধু ১/n।
3. Key-র মালিক: ঘড়ির কাঁটার দিকে প্রথম server।
4. Virtual node ভাগ সমান করে, আর মরার ভার ছড়ায়।
5. Copy রাখুন পরের কয়েকজন আলাদা server-এ।

## নিজেকে যাচাই করুন

**১. Hot key কি এতে সারে?**

::: details উত্তর
না। এক জনপ্রিয় key এক server-এই যায়। তার ওষুধ [অধ্যায় ২৫](./cache-problems)-এ।
:::

**২. কত virtual node?**

::: details উত্তর
সাধারণত ১০০–২০০। বেশি হলে memory আর খোঁজা একটু বাড়ে, সমানও হয় বেশি।
:::

**৩. সব client-এর ring না মিললে?**

::: details উত্তর
একই key দুই জায়গায় খোঁজা হবে। তাই server-এর তালিকা এক জায়গা থেকে আসে (config service, gossip)।
:::

## হাতে-কলমে

Rendezvous hashing লিখুন, আর দেখান একটি server সরালে শুধু তার key-গুলোই নড়ে।

::: details সমাধান
```python
def rendezvous(key, servers):
    return max(servers, key=lambda s: h(s + key))

before = {k: rendezvous(k, "ABCD") for k in keys}
moved = [k for k in keys if before[k] != rendezvous(k, "ABD")]
print(f"{len(moved) / len(keys):.0%} moved, from:", {before[k] for k in moved})
```

```text [আউটপুট]
25% moved, from: {'C'}
```

তিন লাইন! প্রতি key-তে সব server-এর hash লাগে, তাই হাজার server হলে ring দ্রুততর।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- শুক্রবার বিকেলের দুর্ঘটনাটি নিজের ভাষায় বলুন।
- গোল টেবিলের নিয়ম এক বাক্যে?
- Virtual node-এর দুই উপহার?
