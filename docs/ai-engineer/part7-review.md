# Part 7 রিভিশন

> আসল মানুষের সামনে নেওয়ার আটটি অধ্যায়, মিশিয়ে।

**১. Stream-এর মাঝপথে model ভেঙে গেল। কীভাবে জানাবেন?**

::: details উত্তর
একটি `error` event। Status 200 আগেই চলে গেছে ([অধ্যায় ৩৮](./api))।
:::

**২. "System prompt-এ লিখেছি কাউকে বলবে না।" নিরাপদ?**

::: details উত্তর
না, অনুরোধ মাত্র। গোপন জিনিস model-কে দেবেনই না, আর ক্ষমতা code-এ বাঁধুন ([৩৯](./prompt-injection))।
:::

**৩. কোন তিনটি একসাথে হলে চুরির পথ খোলে?**

::: details উত্তর
গোপন তথ্য, অচেনা লেখা, বাইরে পাঠানোর উপায় ([৩৯](./prompt-injection))।
:::

**৪. "মঙ্গলবার থেকে খারাপ।" কোন ঘর দেখবেন?**

::: details উত্তর
Prompt, model আর index-এর version ([৪০](./observability))।
:::

**৫. Prompt-এর প্রথম লাইনে আজকের সময়। ক্ষতি?**

::: details উত্তর
প্রতি মিনিটে শুরুটা বদলায়, তাই prompt cache কাজ করে না। শেষে সরান ([৪১](./cost-latency))।
:::

**৬. মিনিটে ১২০ প্রশ্ন, প্রতিটি ৫ সেকেন্ড। একসাথে কত?**

::: details উত্তর
২ × ৫ = ১০টি ([৪২](./scaling))।
:::

**৭. রসিদের ছবি পড়ে মোট মিলছে না।**

::: details উত্তর
Model-কে "আবার দেখো" একবার, তবু না মিললে মানুষের কাছে ([৪৩](./multimodal))।
:::

**৮. দাম প্রতি সপ্তাহে বদলায়, fine-tune করবেন?**

::: details উত্তর
না। Fine-tuning স্বভাব শেখায়, তথ্য নয় ([৪৪](./fine-tuning))।
:::

**৯. API key GitHub-এ চলে গেছে। প্রথম কাজ?**

::: details উত্তর
Provider-এ গিয়ে বাতিল। তারপর বাকি সব ([৪৫](./deploy))।
:::

## ছোট project: পাহারাদার

প্রতিটি প্রশ্ন model-এর কাছে যাওয়ার আগে একটি দরজা পেরোয়: bot চালু?, দিনের খরচ?, মানুষ প্রতি সীমা?, cache-এ আছে? আর পরে: খাতায় লেখা। সব এক জায়গায়, model বাইরে থেকে।

::: details সমাধান
```python
from collections import defaultdict

class Gate:
    def __init__(self, model, day_dollars, user_calls):
        self.model, self.day_dollars, self.user_calls = model, day_dollars, user_calls
        self.on, self.spent, self.calls, self.cache, self.book = True, 0.0, defaultdict(int), {}, []

    def ask(self, user, question):
        why, text, cost = self._answer(user, question)
        self.spent += cost
        self.book.append((user, why, round(cost, 3)))
        return text

    def _answer(self, user, question):
        busy = "Rina will write to you soon."
        if not self.on:
            return "off", busy, 0
        if question in self.cache:
            return "cache", self.cache[question], 0
        if self.calls[user] >= self.user_calls:
            return "user limit", "Please come back tomorrow.", 0
        if self.spent >= self.day_dollars:
            return "day limit", busy, 0
        self.calls[user] += 1
        try:
            text, cost = self.model(question)
        except Exception:
            return "error", busy, 0
        self.cache[question] = text
        return "model", text, cost

def model(question):
    if question == "crash":
        raise TimeoutError
    return f"answer to {question}", 0.04

gate = Gate(model, day_dollars=0.10, user_calls=3)
for user, question in [("mitu", "hours"), ("karim", "hours"), ("mitu", "crash"), ("mitu", "price"), ("mitu", "cake"), ("karim", "cake"), ("karim", "milk")]:
    gate.ask(user, question)
print(*gate.book, sep="\n")
print(f"spent ${gate.spent:.2f}")
```

```text [আউটপুট]
('mitu', 'model', 0.04)
('karim', 'cache', 0)
('mitu', 'error', 0)
('mitu', 'model', 0.04)
('mitu', 'user limit', 0)
('karim', 'model', 0.04)
('karim', 'day limit', 0)
spent $0.12
```

শেষটিতে দিনের সীমা কাজ করেছে। আসল app-এ `calls`, `spent` আর `cache` থাকবে Redis বা database-এ।
:::
