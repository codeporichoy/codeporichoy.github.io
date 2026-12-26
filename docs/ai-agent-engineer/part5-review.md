# Part 5 রিভিশন

> কয়েকজন agent-কে একসাথে চালানো, আর সবচেয়ে জরুরি, কখন চালাবেন না।

## এক পাতায় Part 5

| অধ্যায় | এক লাইনে |
| --- | --- |
| [২৯. একটি, না কয়েকটি](./one-or-many) | অনেকে পড়ুক, একজন লিখুক |
| [৩০. Subagent](./subagents) | আলাদা টেবিল, প্রমাণসহ এক লাইন |
| [৩১. Handoff](./handoff) | হাতবদল মানে কাগজসহ |
| [৩২. একসাথে](./parallel-agents) | ভিড়, সময়, অমিল |
| [৩৩. দলের ভুল](./team-failures) | নকশা, মিল, যাচাই |

## মিশ্র প্রশ্ন

**১. "এই ৩০টি PDF-এর প্রতিটিতে চুক্তির শেষ তারিখ বের করো।" কোন গড়ন?**

::: details উত্তর
৩০টি আলাদা, একই রকম কাজ, পাশাপাশি, ভিড়ের সীমাসহ। Agent-ও হয়তো লাগে না: এক ডাকে তারিখ আর যে বাক্য থেকে নেওয়া, তারপর code-এ মেলানো।
:::

**২. Helper বলল, "হ্যাঁ, পেয়েছি!" কিন্তু `where` ফাঁকা।**

::: details উত্তর
প্রমাণ নেই, তাই "পাইনি" ধরুন। আবার পাঠালে চিরকুটে বলুন কোথায় খোঁজা হয়নি।
:::

**৩. Handoff-এর পর গ্রাহককে আবার অর্ডার নম্বর জিজ্ঞেস করা হলো। দোষ কোথায়?**

::: details উত্তর
`facts` ঘরে নম্বরটি যায়নি। নম্বরের মতো জিনিস model-এর লেখার ভরসায় না রেখে আলাদা ঘরে নিন, code-ই বার্তা থেকে তুলে দিক।
:::

**৪. পাঁচ helper-এর একজন আসেননি। Report-এ কী লিখবেন?**

::: details উত্তর
কতজনের তথ্যে তৈরি আর কে বাদ। তারপর আগে থেকে ঠিক করা সংখ্যার কম হলে report-ই নয়।
:::

**৫. দলের খরচ একার ৮ গুণ, ফল সমান। কী করবেন?**

::: details উত্তর
একজনে ফিরে যান। আর কোন সদস্য আসলে কিছু যোগ করছিলেন তা `drop_one` দিয়ে দেখে নিন, হয়তো শুধু তাঁকে subagent হিসেবে রাখবেন।
:::

## ছোট project: বাজারের দল

`crowd` আর একটি report-এর আকার দিয়ে একটি দল বানান: ৪ জন helper দাম আনেন, একজন ভুল প্রমাণ দেন, একজন দেরি করেন। শেষ উত্তরে সবচেয়ে সস্তা দাম আর কতজনের তথ্য, দুটোই থাকবে।

::: details সমাধান
```python
import asyncio
from crowd import crowd
from helper import Report

PAGES = {"Milk House": "Price: 90 taka", "Green Farm": "Price: 84 taka", "Sun Farm": "Price: 81 taka", "Old Town": "Price: 92 taka"}

def helper(name, seconds, says):
    async def work():
        await asyncio.sleep(seconds)
        report = Report(found=True, answer=str(says), where=[f"{name}: Price: {says} taka"])
        place, _, quote = report.where[0].partition(": ")
        if quote not in PAGES[place]:                      # code checks the proof
            raise ValueError("the page does not say that")
        return int(report.answer)
    return work

async def market():
    results = await crowd({"Milk House": helper("Milk House", 0.01, 90), "Green Farm": helper("Green Farm", 0.01, 48),
                           "Sun Farm": helper("Sun Farm", 0.02, 81), "Old Town": helper("Old Town", 5, 92)}, seconds=0.3)
    good = {result.name: result.value for result in results if result.state == "ok"}
    if len(good) < 2:
        return "Not enough answers, ask again later."
    best = min(good, key=good.get)
    missing = ", ".join(f"{result.name} ({result.state})" for result in results if result.state != "ok")
    return f"Cheapest: {best}, {good[best]} taka. Based on {len(good)} of {len(results)}. Missing: {missing}."

print(asyncio.run(market()))
```

```text [আউটপুট]
Cheapest: Sun Farm, 81 taka. Based on 2 of 4. Missing: Green Farm (failed), Old Town (late).
```

৪৮ টাকার লোভনীয় ভুলটি প্রমাণের দরজাতেই আটকে গেছে।
:::

## নিজেকে জিজ্ঞেস করুন

- আমার দলের একজনকে সরালে কিছু বদলায়?
- চিরকুটে "কোনটি তোমার কাজ নয়" লেখা আছে?
- একা agent-এর সেরা ফলটি মেপেছি?

এবার [Part 6](./fake-world): এতক্ষণ যা বানালাম তা সত্যিই কাজ করে কি না, মাপা।
