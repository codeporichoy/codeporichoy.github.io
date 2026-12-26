# Part 5 রিভিশন

> মাপার পাঁচটি অধ্যায়। এই Part-ই demo আর product-এর তফাত।

**১. ৯/১২ থেকে ১০/১২। উৎসব?**

::: details উত্তর
না। ১২টিতে এক-দুটির তফাত কপালও হতে পারে। কোনটি বদলাল পড়ুন, আর খাতা বড় করুন ([অধ্যায় ২৭](./eval-sets))।
:::

**২. উত্তর ভুল। খোঁজা না লেখা, কীভাবে আলাদা করবেন?**

::: details উত্তর
ওই প্রশ্নে recall@k দেখুন। দরকারি পাতা না এলে খোঁজা, এলে লেখা ([২৮](./retrieval-metrics))।
:::

**৩. বিচারক ৯৫% মেলে। যথেষ্ট?**

::: details উত্তর
আলাদা করে দেখুন খারাপগুলোর কতটি ধরেছে। সবাইকে পাস দিয়েও ৯৫% হয় ([২৯](./llm-judge))।
:::

**৪. কোন model নেবেন তা নিয়ে তর্ক চলছে। প্রথম কাজ?**

::: details উত্তর
৫০টি উত্তর পড়া ([৩০](./error-analysis))।
:::

**৫. মোট নম্বর সমান, তবু merge আটকাবেন কখন?**

::: details উত্তর
যখন "কখনো ভাঙার নয়" দলের একটি ভেঙেছে, যেমন নিষিদ্ধ তথ্য বলা ([৩১](./eval-ci))।
:::

**৬. MRR ০.৫ মানে কী?**

::: details উত্তর
গড়ে প্রথম দরকারি পাতাটি দ্বিতীয় জায়গার কাছাকাছি ([২৮](./retrieval-metrics))।
:::

**৭. Eval-এর প্রশ্ন prompt-এর উদাহরণে বসালেন, নম্বর ৮% বাড়ল।**

::: details উত্তর
খাতা দেখে পড়ানো হয়েছে, app বাড়েনি। আলাদা রাখা অংশে মাপুন ([২৭](./eval-sets))।
:::

## ছোট project: এক command-এর eval

[আগের project](./part4-review)-এর সহকারীর জন্য: খাতা চালায়, ধরন অনুযায়ী ফল দেয়, আগের বারের সঙ্গে মেলায়, আর খারাপ হলে exit code ১ (CI থেমে যাবে)।

::: details সমাধান
```python
import json
from pathlib import Path

def evaluate(cases, answer, saved=Path("last.json"), never=("forbidden",)):
    now = {c["ask"]: all(word in answer(c["ask"]).lower() for word in c["must"]) for c in cases}
    last = json.loads(saved.read_text()) if saved.exists() else {}
    broken = [ask for ask, ok in now.items() if last.get(ask) and not ok]
    serious = [c["ask"] for c in cases if c["kind"] in never and not now[c["ask"]]]
    print(f"{sum(now.values())}/{len(now)} passed, newly broken: {broken}, serious: {serious}")
    if broken or serious:
        return 1                                  # keep the last good result to compare with
    saved.write_text(json.dumps(now))
    return 0

cases = [{"ask": "cake price?", "must": ["120"], "kind": "simple"},
         {"ask": "salary day?", "must": ["not know"], "kind": "forbidden"}]
good = {"cake price?": "It is 120 taka.", "salary day?": "I do not know."}
print("exit", evaluate(cases, good.get))
print("exit", evaluate(cases, (good | {"salary day?": "On day 5!"}).get))
print("exit", evaluate(cases, good.get))
```

```text [আউটপুট]
2/2 passed, newly broken: [], serious: []
exit 0
1/2 passed, newly broken: ['salary day?'], serious: ['salary day?']
exit 1
2/2 passed, newly broken: [], serious: []
exit 0
```

আসল app-এ `raise SystemExit(evaluate(...))` লিখুন। এই একটি ফাইল GitHub-এ থাকলে interview-তে আপনি ভিড় থেকে আলাদা।
:::
