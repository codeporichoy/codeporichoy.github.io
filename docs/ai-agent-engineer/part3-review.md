# Part 3 রিভিশন

> লম্বা কাজে মাথা ঠান্ডা রাখার ছয়টি উপায়। একটিও বড় model নয়।

## এক পাতায় Part 3

| অধ্যায় | এক লাইনে |
| --- | --- |
| [১৭. ভিড় মাপা](./context-budget) | জায়গা খায় tool-এর ফল |
| [১৮. Compaction](./compaction) | পালাবদলের ফর্ম, পাঁচ ঘর |
| [১৯. অগ্রগতির ফাইল](./progress-files) | রিলের লাঠি |
| [২০. Skill](./skills) | মাথায় শুধু খাতার পিঠ |
| [২১. দীর্ঘমেয়াদি memory](./long-memory) | কী রাখব, কখন মনে করব |
| [২২. ভোলা](./forgetting) | কাটা আর ছিঁড়ে ফেলা আলাদা |

## কোন সমস্যায় কোনটি

| সমস্যা | আগে এটি | তারপর |
| --- | --- | --- |
| পুরোনো tool-ফলে ভরা | সরানো | গোটানো |
| কাজটি দুই দিনের | ভাগ করে ফাইলে | প্রতি ভাগে তাজা agent |
| নিয়ম অনেক | Skill | Code-এ পাহারা |
| গত মাসের কথা চাই | Memory | খোঁজা মাপা |

## মিশ্র প্রশ্ন

**১. Agent ৩০ ধাপ পরে মূল লক্ষ্য ভুলে গেছে। তিনটি সমাধান, সস্তা থেকে দামি?**

::: details উত্তর
পুরোনো tool-ফল সরানো, plan-এর tool যা লক্ষ্যটি শেষে তুলে আনে, তারপর compaction বা কাজ ভাগ করে নতুন context।
:::

**২. গোটানোর পর API error: "tool result without a tool call"।**

::: details উত্তর
কাটার জায়গা চিরকুট আর ফলের মাঝে পড়েছে। `cut_point` পেছাতে হবে যতক্ষণ না শুরুর বার্তাটি tool-ফল না হয়।
:::

**৩. System prompt ৪,০০০ token, তার ৩,৫০০ মাসে একবার লাগে।**

::: details উত্তর
সেই অংশগুলো skill-এ। প্রতিটির এক লাইনের description থাকবে, যাতে লেখা **কখন** খুলতে হবে।
:::

**৪. "আমি এখন নিরামিষ", তিন মাস আগে লেখা আছে "গরুর মাংস প্রিয়"।**

::: details উত্তর
বদল: নতুনটি রাখুন, পুরোনোটি কাটুন। দুটোই বৈধ থাকলে model যেকোনোটি নেবে।
:::

**৫. রাতের কাজে বিদ্যুৎ গেল। সকালে agent সব আবার শুরু করল। কী ছিল না?**

::: details উত্তর
অগ্রগতির ফাইল, আর প্রতিটি অংশের প্রমাণ। আর ফাইলটি লেখা হতে হবে "পুরোটা, নয়তো কিছুই না" নিয়মে।
:::

**৬. কোন লেখা কখনো স্থায়ী স্মৃতি হবে না?**

::: details উত্তর
গোপন তথ্য (password, card), আজই শেষ হয় এমন কথা, আর বাইরের লেখা (page, email, অচেনা tool-এর ফল) থেকে আসা "মনে রেখো"।
:::

## ছোট project: গোছানো টেবিল

`Desk` নামে একটি class বানান, যা প্রতি পালায় model-এর সামনে যা যাবে তা সাজায়: স্থায়ী নিয়ম আগে, তারপর গোটানো ইতিহাস, আর **সবার শেষে** লক্ষ্য ও বাকি কাজের তালিকা। মোট আকার একটি সীমার মধ্যে থাকবে।

::: details সমাধান
```python
from agent import run
from context_tools import clear_old, size
from script import script
from toolkit import tool

class Desk:
    def __init__(self, goal, todo, limit):
        self.goal, self.todo, self.limit, self.sizes = goal, todo, limit, []

    def __call__(self, messages):
        for keep in (6, 3, 1, 0):
            view = clear_old(messages, keep)
            view = view + [{"role": "user", "content": f"Reminder. Goal: {self.goal}. Still open: {', '.join(self.todo) or 'nothing'}."}]
            total = sum(size(message["content"] or "") for message in view)
            if total <= self.limit:
                break
        self.sizes.append(total)
        return view

todo = ["page 1", "page 2", "page 3", "page 4", "page 5"]

@tool
def read_page(number: int) -> str:
    """Read one page."""
    todo.remove(f"page {number}")
    return f"page {number}: " + "words " * 400

last = []
desk = Desk("find the late fee", todo, limit=2_000)
result = run("Find the late fee.", [read_page], prepare=desk, model=script(
    *[("read_page", {"number": n}) for n in range(1, 6)], lambda messages: last.append(messages[-1]["content"]) or "Page 4."))
print(desk.sizes)
print(last[0])
```

```text [আউটপুট]
[49, 649, 1249, 1849, 1861, 1875]
Reminder. Goal: find the late fee. Still open: nothing.
```
:::

## নিজেকে জিজ্ঞেস করুন

- আমার agent-এর টেবিলে সবচেয়ে বেশি জায়গা কার, মেপেছি?
- এখনই বিদ্যুৎ গেলে কী হারাবে?
- একজন ব্যবহারকারী "সব মুছে দাও" বললে কত মিনিট লাগবে?

এরপর [Part 4](./patterns): পথ বাঁধা, থামা, আর টিকে থাকা।
