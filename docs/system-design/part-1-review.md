# 🛠 Part 1: Project ও Revision

প্রথম সাত অধ্যায় একসাথে: একটি **capacity calculator**, যেটি যেকোনো নতুন system-এর প্রথম পাতার হিসাব করে দেয়। Interview-এর আগের রাতে এটি দিয়ে হাত পাকান।

## Project: এক মিনিটে প্রথম পাতা

মানুষের সংখ্যা আর অভ্যাস দিলে বলবে: QPS, storage, server, আর কোন বাক্সগুলো **সত্যিই** লাগবে।

### ধাপ ১: হিসাব

```python
import math
from dataclasses import dataclass

@dataclass
class System:
    name: str
    users: int
    reads: float
    writes: float
    item_bytes: int
    peak: int = 5
    per_server: int = 1000

    def qps(self, per_user):
        return self.users * per_user / 86_400 * self.peak

    @property
    def storage_tb(self):
        return self.users * self.writes * self.item_bytes * 365 * 3 / 1e12

    @property
    def servers(self):
        total = self.qps(self.reads) + self.qps(self.writes)
        return math.ceil(total / (self.per_server * 0.6)) + 1

tea = System("tea shop", users=2_000, reads=20, writes=1, item_bytes=500)
photos = System("photo app", users=20_000_000, reads=60, writes=0.2, item_bytes=1_000_000)

for s in (tea, photos):
    print(f"{s.name:9} reads {s.qps(s.reads):>8,.0f}/s  writes {s.qps(s.writes):>5,.0f}/s  "
          f"{s.storage_tb:>8,.3f} TB a year  {s.servers} servers")
```

```text [আউটপুট]
tea shop  reads        2/s  writes     0/s     0.001 TB a year  2 servers
photo app reads   69,444/s  writes   231/s  4,380.000 TB a year  118 servers
```

### ধাপ ২: সংখ্যা থেকে সিদ্ধান্ত

```python
def advice(s):
    reads, writes = s.qps(s.reads), s.qps(s.writes)
    out = ["2 app servers behind a load balancer" if s.servers <= 2 else f"{s.servers} stateless app servers"]
    if reads > 5_000:
        out.append("cache in front of the database")
    if reads > 20_000:
        out.append("read replicas")
    if writes > 10_000:
        out.append("shard the database")
    if s.item_bytes > 100_000:
        out.append("object storage and a CDN for the files")
    return out

for s in (tea, photos):
    print(s.name)
    for line in advice(s):
        print("  -", line)
```

```text [আউটপুট]
tea shop
  - 2 app servers behind a load balancer
photo app
  - 118 stateless app servers
  - cache in front of the database
  - read replicas
  - object storage and a CDN for the files
```

চায়ের দোকানে একটি লাইন। **এটিই ঠিক উত্তর**, আলসেমি নয়। আর ছবির app-এ shard আসেনি, কারণ লেখা সেকেন্ডে কয়েকশো মাত্র। সীমাগুলো (৫,০০০, ২০,০০০) মোটা দাগের; নিজের database মেপে বদলে নিন।

### ধাপ ৩: কতটা নির্ভরযোগ্য

```python
def parallel(a, copies):
    return 1 - (1 - a) ** copies

for db_copies in (1, 2):
    total = 0.9999 * parallel(0.99, 3) * parallel(0.999, db_copies)
    print(f"{db_copies} database copies: {total:.3%}, {(1 - total) * 8760:.1f} hours down a year")
```

```text [আউটপুট]
1 database copies: 99.890%, 9.6 hours down a year
2 database copies: 99.990%, 0.9 hours down a year
```

### নিজে বাড়ান

- `per_server` মেপে বসান: নিজের app-এ load test চালিয়ে।
- মাসের খরচ যোগ করুন: server × দাম + TB × দাম।
- ব্যস্ততা ৬০% থেকে ৯০% করলে server কত কমে, আর latency কত বাড়ে? ([অধ্যায় ৫](./latency-throughput)-এর সূত্র)

## মিশ্র প্রশ্ন

বই বন্ধ করে। প্রতিটি আলাদা অধ্যায় থেকে, ইচ্ছা করে মেশানো।

**১. দিনে ৫ কোটি request, ব্যস্ত সময় ৪ গুণ। সেকেন্ডে কত?**

::: details উত্তর
৫ কোটি ÷ ১ লাখ ≈ ৫০০ গড়, ব্যস্ত সময়ে প্রায় ২,০০০ (ঠিক হিসাবে ২,৩১৫)।
:::

**২. গড় latency ৫০ ms, অথচ গ্রাহক রাগ করছেন। কী দেখবেন?**

::: details উত্তর
p95 আর p99। আর দেখবেন এক page কতগুলো ডাক দেয়, কারণ ছোট ধীর অংশ অনেক ডাকে সবাইকে ধরে।
:::

**৩. Server দুটি করার পরে মানুষ বারবার logout হচ্ছেন। কেন?**

::: details উত্তর
Session একটি server-এর memory-তে। Redis বা database-এ সরান, অথবা token ব্যবহার করুন।
:::

**৪. "Site-টি সব সময় চালু থাকতে হবে।" এই requirement ঠিক করে লিখুন।**

::: details উত্তর
যেমন: "মাসে ৯৯.৯% request ৫০০ ms-এর মধ্যে সফল হবে, দুপুর ১২–২টায় পরিকল্পিত বন্ধ নয়।"
:::

**৫. তিনটি service পরপর, প্রতিটি ৯৯.৯%। মোট কত, আর কীভাবে বাড়াবেন?**

::: details উত্তর
প্রায় ৯৯.৭%। বাড়াতে: কোনোটিকে ঐচ্ছিক করুন (বন্ধ থাকলেও মূল কাজ চলে), পাশাপাশি copy দিন, বা মাঝে queue রাখুন।
:::

**৬. Database ধীর হলো, app server-ও আর উত্তর দিচ্ছে না, যদিও তার CPU ফাঁকা। কেন?**

::: details উত্তর
Little's Law: থাকার সময় বাড়ায় ভেতরের সংখ্যা বেড়ে সব thread বা connection ভরে গেছে, সবাই অপেক্ষায়। ওষুধ timeout ([অধ্যায় ৪১](./fault-tolerance))।
:::

**৭. ঢাকার মানুষ, server আমেরিকায়। Code দ্বিগুণ দ্রুত করলে কতটা লাভ?**

::: details উত্তর
সামান্য। প্রতি যাতায়াতে ২০০ ms-এর বেশি রাস্তায় যায়। Server বা CDN কাছে আনুন, যাতায়াত কমান।
:::

## রিভিশন

- [ ] পাঁচটি বাক্সের ছবি না দেখে আঁকতে পারি
- [ ] QPS আর storage মুখে মুখে হিসাব করতে পারি
- [ ] p99 কী, কেন, বলতে পারি
- [ ] Vertical আর horizontal-এর দাম বলতে পারি
- [ ] SPOF খুঁজে বের করতে পারি

পাঁচটিই "হ্যাঁ" হলে চলুন [Part 2: Network ও API](./tcp-udp)।
