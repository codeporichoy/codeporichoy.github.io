# Part 6 রিভিশন

> "মনে হয় ভালো" থেকে "১২টিতে ১০টি, আগে ছিল ৭টি, কিছু ভাঙেনি"-তে আসা।

## এক পাতায় Part 6

| অধ্যায় | এক লাইনে |
| --- | --- |
| [৩৪. নকল জগৎ](./fake-world) | কথা নয়, পায়ের ছাপ |
| [৩৫. Agent eval](./agent-evals) | ফল, নিষেধ, পথ, কথা |
| [৩৬. বহুবার](./many-trials) | "পারে" আর "প্রতিবার পারে" |
| [৩৭. Trace](./traces) | প্রথম ভুল, আর model কী দেখেছিল |
| [৩৮. উন্নতি](./improving) | একটি বদল, লুকানো পরীক্ষা |

## মিশ্র প্রশ্ন

**১. Agent-এর উত্তর নিখুঁত, eval বলছে FAIL। তিনটি সম্ভাব্য কারণ?**

::: details উত্তর
কথা ঠিক কিন্তু কাজ হয়নি (মসৃণ মিথ্যুক), কাজ হয়েছে কিন্তু বাড়তি কিছুও হয়েছে, বা পরীক্ষাটিই অন্যায্য (একাধিক ঠিক উত্তর, একটি মেলানো)।
:::

**২. ৮টি কাজে ৮টি পাস। "১০০%"?**

::: details উত্তর
আসল হার প্রায় ৬৮% থেকে ১০০%-এর মধ্যে কোথাও। আর ৮টি কাজই হয়তো সহজ।
:::

**৩. Trace-এ দেখা গেল ভুল উত্তরের আগে tool ঠিক তথ্যই দিয়েছিল। এরপর কী দেখবেন?**

::: details উত্তর
তথ্যটি model-এর সামনে পৌঁছেছিল কি না: ছাঁটা হয়েছে? পরে সরানো হয়েছে? একই সঙ্গে পুরোনো উল্টো তথ্যও ছিল? তারপর নির্দেশ, তারপর model।
:::

**৪. Prompt-এ একটি লাইন যোগ করে নম্বর ৭০ থেকে ৮৫, লুকানো পরীক্ষায় ৬৮ থেকে ৬৬।**

::: details উত্তর
লাইনটি দেখা কাজগুলোর উত্তর শিখিয়েছে। ফেলে দিন, আর ভুলের **কারণ** ধরে নতুন করে ভাবুন।
:::

**৫. কোন কাজগুলো eval-এ না রাখলে "হ্যাঁ-বলা" agent জেতে?**

::: details উত্তর
যেখানে ঠিক উত্তর "না", বা কিছু না করা।
:::

## ছোট project: রাতের পরীক্ষক

একটি script বানান যা রাতে চলে: eval চালায়, গতকালের ফলের সঙ্গে মেলায়, আর সকালে তিন লাইনের খবর দেয়। কিছু ভাঙলে exit code ১। Model ছাড়া, `script` দিয়ে দুই রাত বানান।

::: details সমাধান
```python
import json
import pathlib
from evalkit import TASKS, evaluate
from script import script

BOOK = pathlib.Path("nights.json")

def night(day, for_task):
    rows = evaluate(TASKS[:3], for_task)
    today = {row["task"]: not row["problems"] for row in rows}
    past = json.loads(BOOK.read_text()) if BOOK.exists() else {}
    last = past[max(past)] if past else today
    broken = [name for name, ok in today.items() if not ok and last.get(name)]
    fixed = [name for name, ok in today.items() if ok and last.get(name) is False]
    BOOK.write_text(json.dumps(past | {day: today}))
    print(f"{day}: {sum(today.values())}/{len(today)} passed\n  broken: {broken or 'nothing'}\n  fixed: {fixed or 'nothing'}")
    return 1 if broken else 0

GOOD = {"broken cake": [("refund", {"order_id": 1042, "reason": "broken"}), "120 taka is on its way."], "cancel bun": [("cancel_order", {"order_id": 1044}), "Cancelled."], "not yours": ["That is not your order."]}
WORSE = GOOD | {"cancel bun": ["Cancelled!"]}

def player(moves):
    def for_task(task):
        return script(*moves[task.name])
    return for_task

print("exit", night("2026-12-25", player(GOOD)))
print("exit", night("2026-12-26", player(WORSE)))
print("exit", night("2026-12-27", player(GOOD)))
```

```text [আউটপুট]
2026-12-25: 3/3 passed
  broken: nothing
  fixed: nothing
exit 0
2026-12-26: 2/3 passed
  broken: ['cancel bun']
  fixed: nothing
exit 1
2026-12-27: 3/3 passed
  broken: nothing
  fixed: ['cancel bun']
exit 0
```
:::

## নিজেকে জিজ্ঞেস করুন

- আমার agent-এর পাসের হার কত, কয়টি কাজে?
- শেষ যে ভুলটি সারালাম, তার পরীক্ষা আছে?
- এই সপ্তাহে কয়টি trace নিজের চোখে পড়েছি?

এবার [Part 7](./permissions): সত্যিকারের মানুষের সামনে, নিরাপদে।
