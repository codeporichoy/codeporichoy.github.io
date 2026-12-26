# Part 4 রিভিশন

> পথ বাঁধা, মাঝপথে থামা, মরে গিয়েও ফেরা। Demo আর আসল system-এর তফাত এখানেই।

## এক পাতায় Part 4

| অধ্যায় | এক লাইনে |
| --- | --- |
| [২৩. পাঁচ গড়ন](./patterns) | শিকল, রাস্তা, পাশাপাশি, সর্দার, চাখনদার |
| [২৪. নিজের graph](./own-graph) | ঘর, তীর, অবস্থা |
| [২৫. LangGraph](./langgraph) | চেনা জিনিসের নতুন নাম |
| [২৬. টিকে থাকা](./durable) | ফল লেখা, চাবি, জিজ্ঞেস |
| [২৭. অনুমতি](./approval) | ঠিক এই কাজ, একবার, এই সময়ে |
| [২৮. লম্বা কাজ](./background) | রসিদ, ভাড়া, heartbeat |

## মিশ্র প্রশ্ন

**১. "প্রতি review পড়ে ভালো-মন্দ চিহ্ন, তারপর মাসের সারাংশ।" কোন গড়ন?**

::: details উত্তর
পাশাপাশি (প্রতিটি review আলাদা), তারপর শিকলের এক ধাপ (সারাংশ)। Agent লাগে না।
:::

**২. Graph-এ `interrupt`, তার ঠিক আগে একই node-এ email পাঠানো। কী ঘটবে?**

::: details উত্তর
আবার চালু হলে node শুরু থেকে চলে, email দুবার যায়। Email আলাদা node-এ, বা চাবিসহ।
:::

**৩. রিনা ফোনে "হ্যাঁ" চাপলেন, পাঁচ ঘণ্টা পর। দাম এর মধ্যে বদলেছে।**

::: details উত্তর
অনুমতির মেয়াদ থাকা চাই। পেরোলে নতুন তথ্য দিয়ে নতুন কাগজ। আর কাজ করার মুহূর্তে শর্তগুলো আবার মেলান।
:::

**৪. একই কাজ দুই কর্মী করে ফেলেছে, কীভাবে সম্ভব? ক্ষতি ঠেকায় কী?**

::: details উত্তর
প্রথমজনের heartbeat দেরি হওয়ায় ভাড়া শেষ হয়েছিল। খাতার পাহারা (`worker = ?`) ফল লেখা ঠেকায়, আর বাইরের কাজে idempotency key।
:::

**৫. `uuid4()` দিয়ে idempotency key। ভুল কোথায়?**

::: details উত্তর
Restart-এর পর নতুন চাবি হয়, ওপাশ ভাবে নতুন কাজ। কাজের ID আর ধাপের নাম থেকে বানান।
:::

**৬. কোন কাজগুলোয় অনুমতি **চাইবেন না**?**

::: details উত্তর
যা ফেরানো যায় বা ক্ষতি ছোট। বেশি চাইলে মানুষ না পড়েই হ্যাঁ চাপেন, আর তখন বড় কাজের পাহারাও ভাঙে।
:::

## ছোট project: রাতের মিস্ত্রি

একটি কাজ বানান: ঝুড়ি থেকে নেওয়া, তিন ধাপ, দ্বিতীয়টিতে টাকা, মাঝপথে কর্মী মরলে আরেকজন শেষ করে, আর টাকা যায় একবার। `Jobs` আর `Journal` দুটোই ব্যবহার করুন।

::: details সমাধান
```python
import pathlib
from durable import Journal
from jobs import Jobs

class Crash(BaseException):
    pass

now, paid = [0], {}
jobs = Jobs(clock=lambda: now[0])
pathlib.Path("night.db").unlink(missing_ok=True)

def bank(taka, key):
    return paid.setdefault(key, {"taka": taka, "receipt": len(paid) + 1})

def work(worker, die=False):
    job, task = jobs.take(worker)
    journal = Journal("night.db", f"job-{job}")
    bill = journal.step("read", lambda: {"taka": task["taka"]})
    jobs.beat(job, worker, "bill read")
    def pay():
        receipt = bank(bill["taka"], key=f"job-{job}:pay")
        if die:
            raise Crash()
        return receipt
    receipt = journal.step("pay", pay)                 # safe to repeat, the bank knows the key
    return jobs.finish(job, worker, journal.step("tell", lambda: f"receipt {receipt['receipt']}"))

job = jobs.add({"taka": 5000}, key="bill-77")
try:
    work("asha", die=True)
except Crash:
    print("asha died |", jobs.look(job)["state"], "| paid:", len(paid))
now[0] = 100
print("bela:", work("bela"), "|", jobs.look(job)["result"], "| tries:", jobs.look(job)["tries"], "| paid:", len(paid))
```

```text [আউটপুট]
asha died | running | paid: 1
bela: True | "receipt 1" | tries: 2 | paid: 1
```
:::

## নিজেকে জিজ্ঞেস করুন

- আমার agent-কে যেকোনো মুহূর্তে মেরে দেখেছি?
- কোন কাজ দুবার হলে সবচেয়ে ক্ষতি? তার চাবি আছে?
- অনুমতির কতটিতে "না" আসে?

এবার [Part 5](./one-or-many): একজনের বদলে কয়েকজন, আর কখন সেটি বোকামি।
