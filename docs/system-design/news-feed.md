# ৬৫. News Feed: Facebook, Instagram, Twitter

> **এই অধ্যায় শেষে পারবেন:** একটি feed নকশা করতে, push আর pull-এর খরচ গুনে তুলনা করতে, আর কোটি অনুসারীর তারকাকে সামলাতে।
>
> **আগে জানা দরকার:** [Queue](./message-queues), [Sharding](./sharding), [Trade-off](./tradeoffs)

## গল্প দিয়ে শুরু

মহল্লায় খবর পৌঁছানোর দুই উপায়। ভোলা কাকা খবর পেলেই বাড়ি বাড়ি গিয়ে বলে আসেন। দশ বাড়ি, চমৎকার। আর মামা শুধু নিজের দেয়ালে লেখেন, যার দরকার এসে পড়ে যায়।

একদিন মহল্লার ক্রিকেটার জাতীয় দলে সুযোগ পেলেন। এখন তাঁর খবর চান ৮০ লাখ মানুষ। কাকা বাড়ি বাড়ি যেতে শুরু করলেন...

## সহজ করে ভাবুন: ডাকপিয়ন, না দেয়াল

| | Push (fan-out on write) | Pull (fan-out on read) |
| --- | --- | --- |
| Post করার সময় | সব অনুসারীর তালিকায় লেখা | এক জায়গায় লেখা |
| Feed খোলার সময় | তৈরি তালিকা পড়া, দ্রুত | সবার post এনে মেলানো, ধীর |
| ভোগায় কে | যাঁর অনুসারী কোটি | যিনি হাজারজনকে follow করেন |
| অপচয় | যাঁরা app খোলেনই না তাঁদের জন্যও লেখা | একই কাজ বারবার |

**মাপ:** ১০ কোটি দৈনিক মানুষ, দিনে ৫ কোটি post, প্রত্যেকে ১০ বার feed খোলেন। লেখা ~৬০০/s, feed পড়া ~১২,০০০/s, ভিড়ে কয়েক গুণ। Feed আসুক ৩০০ ms-এ। ৫ সেকেন্ড দেরিতে দেখা গেলে ক্ষতি নেই।

```mermaid
flowchart LR
  A[লেখক] --> P[Post service] --> DB[(Posts)]
  P --> Q[[Queue]] --> F[Fan-out worker]
  F --> T[(প্রতি জনের তালিকা<br/>Redis, শুধু id)]
  R[পাঠক] --> S[Feed service]
  S --> T
  S -->|তারকাদের post| DB
```

## কোডে দেখি

### ১. দুটিই লিখি

```python
import heapq
from collections import defaultdict, deque
from itertools import islice

class Network:
    def __init__(self, star_at=1000, keep=500):
        self.followers, self.following = defaultdict(set), defaultdict(set)
        self.posts = defaultdict(list)
        self.timeline = defaultdict(lambda: deque(maxlen=keep))
        self.star_at, self.writes, self.lists_read = star_at, 0, 0

    def follow(self, who, whom):
        self.followers[whom].add(who)
        self.following[who].add(whom)

    def is_star(self, user):
        return len(self.followers[user]) >= self.star_at

    def post(self, author, time, text):
        self.posts[author].append((time, author, text))
        self.writes += 1
        if not self.is_star(author):
            for reader in self.followers[author]:
                self.timeline[reader].appendleft((time, author, text))
                self.writes += 1

    def feed(self, reader, count=3):
        stars = [a for a in self.following[reader] if self.is_star(a)]
        lists = [self.timeline[reader]] + [reversed(self.posts[a]) for a in stars]
        self.lists_read += len(lists)
        return list(islice(heapq.merge(*lists, reverse=True), count))

net = Network(star_at=1000)
for n in range(5000):
    net.follow(f"fan{n}", "cricketer")
for friend in ("bhola", "karim"):
    net.follow("mitu", friend)
net.follow("mitu", "cricketer")

net.post("bhola", 1, "tea is ready")
net.post("cricketer", 2, "we won!")
net.post("karim", 3, "samosa is hot")
print([(author, text) for _, author, text in net.feed("mitu")])
print("writes:", net.writes, "| lists read:", net.lists_read)
```

```text [আউটপুট]
[('karim', 'samosa is hot'), ('cricketer', 'we won!'), ('bhola', 'tea is ready')]
writes: 5 | lists read: 2
```

ভোলা আর করিমের post মিতুর তালিকায় আগেই বসে ছিল (push)। ক্রিকেটারেরটি পড়ার সময় আনা হলো (pull)। তিনটি post-এ মাত্র ৫টি লেখা। শুধু push হলে কত হতো?

```python
def cost(star_at, posts_by_star=10):
    n = Network(star_at=star_at)
    for i in range(5000):
        n.follow(f"fan{i}", "cricketer")
        n.follow(f"fan{i}", f"fan{(i + 1) % 5000}")
    for t in range(posts_by_star):
        n.post("cricketer", t, "hi")
    for i in range(200):
        n.post(f"fan{i}", 100 + i, "hello")
    for i in range(500):
        n.feed(f"fan{i}")
    return n.writes, n.lists_read

for name, star_at in (("push only", 10 ** 9), ("pull only", 0), ("hybrid", 1000)):
    writes, reads = cost(star_at)
    print(f"{name:10} writes {writes:7,}  lists read {reads:6,}")
```

```text [আউটপুট]
push only  writes  50,410  lists read    500
pull only  writes     210  lists read  1,500
hybrid     writes     410  lists read  1,000
```

Hybrid-এ লেখা কম, পড়াও মাঝামাঝি। আসল জগতে একজন মানুষ কয়েকশো সাধারণ জনকে আর **মাত্র কয়েকজন** তারকাকে follow করেন, তাই pull-only-তে কয়েকশো তালিকা, hybrid-এ কয়েকটি। তারকার নতুন post তো cache-এই, সবাই একই জিনিস পড়ে।

### ২. তালিকায় কী থাকবে

শুধু **id আর সময়**, লেখা বা ছবি নয়:

```python
people, posts_kept, bytes_each = 100_000_000, 500, 16
print("ids only   :", people * posts_kept * bytes_each / 1e12, "TB")
print("whole posts:", people * posts_kept * 1000 / 1e12, "TB")
```

```text [আউটপুট]
ids only   : 0.8 TB
whole posts: 50.0 TB
```

০.৮ TB কয়েকটি Redis যন্ত্রে ধরে। আর একজন post সম্পাদনা করলে বদলাতে হয় এক জায়গায়, ৫০০ তালিকায় নয়। Feed দেওয়ার সময় ২০টি id দিয়ে লেখা, নাম, ছবি একবারে cache থেকে আনা হয় (**hydration**)।

যিনি এক মাস app খোলেননি তাঁর তালিকা রাখবেনই না। ফিরে এলে একবার pull করে বানিয়ে নিন।

### ৩. পরের পাতা

"Page 2" মানে "২০টি বাদ দিয়ে পরের ২০টি"? মাঝখানে নতুন post এলে সব সরে যায়:

```python
posts = [f"p{n}" for n in range(100, 80, -1)]
first = posts[:3]
posts = ["p102", "p101"] + posts
print("offset:", first, posts[3:6])

last_seen = 98
print("cursor:", first, [p for p in posts if int(p[1:]) < last_seen][:3])
```

```text [আউটপুট]
offset: ['p100', 'p99', 'p98'] ['p99', 'p98', 'p97']
cursor: ['p100', 'p99', 'p98'] ['p97', 'p96', 'p95']
```

Offset-এ `p99` আর `p98` আবার দেখা গেল। **Cursor** ("৯৮-এর পুরোনোগুলো") নড়ে না, আর database-ও index ধরে সোজা সেখানে যায় ([অধ্যায় ১০](./api-design))।

### ৪. সময়ের ক্রম, না ভালোর ক্রম

Instagram বা Facebook শুধু সময়ে সাজায় না। দুই ধাপে করে:

1. **বাছাই:** কয়েকশো প্রার্থী আনা (follow করা মানুষ + অন্যদের জনপ্রিয় কিছু), সস্তা উপায়ে।
2. **নম্বর দেওয়া:** প্রতিটিতে একটি model নম্বর দেয়, সেরা ২০টি।

```python
def score(post, now, friendship):
    age_hours = now - post["hour"]
    likes = post["likes"] + 3 * post["comments"]
    return friendship.get(post["by"], 0.1) * (1 + likes) / (age_hours + 2) ** 1.5

posts = [
    {"by": "karim", "hour": 9, "likes": 4, "comments": 2},
    {"by": "page", "hour": 9, "likes": 60, "comments": 5},
    {"by": "bhola", "hour": 1, "likes": 30, "comments": 9},
]
ranked = sorted(posts, key=lambda p: -score(p, now=10, friendship={"karim": 1.0, "bhola": 0.9}))
print([p["by"] for p in ranked])
```

```text [আউটপুট]
['karim', 'page', 'bhola']
```

Interview-তে model-এর ভেতরে যেতে হয় না। "প্রার্থী বাছাই আলাদা, নম্বর দেওয়া আলাদা" বলাটাই যথেষ্ট।

## Interviewer-এর পরের প্রশ্ন

- **"নিজে post করে নিজেই দেখছি না!"** Fan-out পেছনে চলে। নিজের post পর্দায় সঙ্গে সঙ্গে জুড়ে দিন, বা নিজেরগুলো সব সময় pull ([read-your-writes](./consistency))।
- **"Post মুছলে লাখ তালিকায় id রয়ে গেল?"** থাক। Hydration-এর সময় post না পেলে বাদ। **তালিকা সংকেত, সত্য থাকে posts টেবিলে।** Block বা private-ও ঠিক এখানে দেখা হয়।
- **"Unfollow?"** একই কথা, পড়ার সময় ছাঁকা, আর পেছনে ঝাড়া।
- **"Like-এর সংখ্যা?"** সেকেন্ডে লাখ like এক সারিতে নয়। ভাগ করা counter, বা [stream](./stream-processing) দিয়ে যোগ করে।
- **"Search?"** আলাদা পথ: post → event → [inverted index](./blob-search)।

## বলুন তো, কোন সীমা?

`star_at` কত রাখবেন? (ক) ১০০, (খ) ১০ হাজার, (গ) ১ কোটি।

::: details উত্তর দেখুন
**খ-এর কাছাকাছি**, তবে মেপে। ১০০ হলে প্রায় সবাই "তারকা", feed খুলতে শত তালিকা, মানে আবার pull। ১ কোটি হলে ৯০ লাখ অনুসারীর একটি post-এ ৯০ লাখ লেখা, queue জমে সাধারণ মানুষের post-ও দেরিতে। দেখুন: সবচেয়ে বড় push কত সেকেন্ডে শেষ হয়। আর যাঁরা সক্রিয় শুধু তাঁদের push করলে সীমাটি অনেক ওপরে নেওয়া যায়।
:::

## সাধারণ ভুল

**১. শুধু SQL join দিয়ে feed।** `posts JOIN follows ORDER BY time`, হাজার মানুষে চমৎকার, আর **সেখান থেকেই শুরু করুন**। কোটিতে প্রতিটি খোলায় লাখ সারি সাজাতে হয়।

**২. তালিকায় পুরো post রাখা।** RAM ৬০ গুণ, আর একটি সম্পাদনা মানে হাজার বদল।

**৩. Offset দিয়ে পাতা।** একই post দুবার, আর গভীর পাতায় ক্রমেই ধীর।

## পাঁচ লাইনে সারাংশ

1. সাধারণে push, তারকায় pull, পড়ার সময় মেলানো।
2. তালিকায় শুধু id, আসল জিনিস cache থেকে।
3. তালিকা সংকেত, সত্য posts টেবিলে।
4. পাতা উল্টান cursor দিয়ে।
5. বাছাই আলাদা, নম্বর দেওয়া আলাদা।

## নিজেকে যাচাই করুন

**১. Redis-এর সব timeline হারালে?**

::: details উত্তর
ক্ষতি নেই, posts আর follows থেকে আবার বানানো যায়। একসাথে সবাই বানাতে গেলে database মরবে, তাই ধীরে, যাঁরা খুলছেন তাঁদেরটি আগে।
:::

**২. Follow করার সঙ্গে সঙ্গে পুরোনো post?**

::: details উত্তর
একবার তাঁর শেষ কয়েকটি post এনে তালিকায় মেশানো হয়, পেছনে।
:::

**৩. Posts কী দিয়ে shard করবেন?**

::: details উত্তর
লেখক ধরে: একজনের সব post এক জায়গায়, pull সহজ। তারকার shard গরম হয়, সেটি cache সামলায়।
:::

## হাতে-কলমে

`Network`-এ `delete(author, time)` যোগ করুন, যেখানে কোনো তালিকায় হাত না দিয়েও মোছা post আর দেখা যায় না, আর feed তবু তিনটিই দেখায়।

::: details সমাধান
```python
class Careful(Network):
    def __init__(self, **options):
        super().__init__(**options)
        self.deleted = set()
    def delete(self, author, time):
        self.deleted.add((author, time))
    def feed(self, reader, count=3):
        ready = super().feed(reader, count * 5)
        return [p for p in ready if (p[1], p[0]) not in self.deleted][:count]

n = Careful()
n.follow("mitu", "bhola")
for t in range(5):
    n.post("bhola", t, f"post {t}")
n.delete("bhola", 4)
n.delete("bhola", 2)
print([text for _, _, text in n.feed("mitu")])
```

```text [আউটপুট]
['post 3', 'post 1', 'post 0']
```

বাড়তি আনা হয় (`count * 5`), কারণ কিছু বাদ পড়বে। না কুলালে আবার আনতে হয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Push কাকে মারে, pull কাকে?
- তালিকায় কেন শুধু id?
- Offset-এ কী সমস্যা?
