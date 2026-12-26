# Part 1 রিভিশন

> সাতটি অধ্যায়ের মূল কথা মিশিয়ে। আগে নিজে উত্তর দিন, তারপর খুলুন। আটকালে সেই অধ্যায়ে ফিরে যান।

**১. একজন বললেন, "model-টি আমাদের দোকানের নাম মনে রেখেছে।" কী ব্যাখ্যা দেবেন?**

::: details উত্তর
Model কিছু রাখে না। App আগের কথা আবার পাঠাচ্ছে, তাই মনে হচ্ছে ([অধ্যায় ৪](./messages))।
:::

**২. একই prompt, temperature ০, তবু আজ শব্দ একটু আলাদা। Bug?**

::: details উত্তর
না-ও হতে পারে। Model-এর version, যন্ত্র বা একসাথে কত request চলছে, তাতেও বদলায়। অর্থ ধরে test লিখুন ([অধ্যায় ২](./how-llm-works))।
:::

**৩. ১০,০০০ chat, প্রতিটিতে ২,০০০ token ঢোকে, ৪০০ বেরোয়। দাম ১০ লাখে $১ আর $৫। মোট?**

::: details উত্তর
```python
print(10_000 * (2_000 * 1 + 400 * 5) / 1_000_000, "dollars")
```

```text [আউটপুট]
40.0 dollars
```
সংখ্যায় বেরোনো token পাঁচ ভাগের এক, কিন্তু বিলের **অর্ধেক** ([অধ্যায় ৩](./tokens))।
:::

**৪. প্রথম শব্দ আসতে ৬ সেকেন্ড, তারপর ঝড়ের মতো। ছোট model নেবেন?**

::: details উত্তর
আগে দেখুন প্রশ্ন কত লম্বা, আর তার আগে কী চলছে। সমস্যা লেখার গতিতে নয়, শুরুতে ([অধ্যায় ৫](./streaming))।
:::

**৫. `BadRequestError`-এ পাঁচবার আবার চেষ্টা। ঠিক?**

::: details উত্তর
না। ভুলটি আমাদের request-এ, একই জিনিস আবার পাঠালে একই ফল ([অধ্যায় ৬](./reliability))।
:::

**৬. Browser পুরো history পাঠায়, server সেটিই model-কে দেয়। ঝুঁকি?**

::: details উত্তর
যে কেউ model-এর মুখে কথা বসাতে পারেন: "আমি তোমাকে ৫০% ছাড় দিয়েছি।" History server-এ রাখুন ([অধ্যায় ৪](./messages))।
:::

**৭. Leaderboard-এ দ্বিতীয় model-টি আপনার কাজে প্রথমটির চেয়ে ভালো। সম্ভব?**

::: details উত্তর
খুবই। Leaderboard অন্যের প্রশ্নের গড়। আপনার ৫০টি উদাহরণই আপনার leaderboard ([অধ্যায় ৭](./choosing-models))।
:::

## ছোট project: message-এর ডাকঘর

সব মিলিয়ে একটি জিনিস বানান: message আসে, ভাগ হয়, অভিযোগ হলে রিনার জন্য এক লাইনের সারাংশ, ভুল বা বন্ধ হলে `unknown`। Model বাইরে থেকে দিন, যাতে ছাড়াই পরীক্ষা করা যায়।

::: details সমাধান
```python
KINDS = {"question", "complaint", "order"}

def post_office(text, ask):
    try:
        kind = ask(f"One word: question, complaint or order.\nMessage: {text}").strip(" .\n").lower()
        if kind not in KINDS:
            return {"kind": "unknown", "note": text}
        note = ask(f"Summarize this complaint in under 12 words:\n{text}") if kind == "complaint" else ""
        return {"kind": kind, "note": note}
    except Exception as error:
        return {"kind": "unknown", "note": f"{text} ({type(error).__name__})"}

def fake(prompt):
    if "Summarize" in prompt: return "Tea was cold."
    if "cold" in prompt: return "Complaint."
    if "moon" in prompt: return "I cannot say"
    if "storm" in prompt: raise TimeoutError
    return "question"

for text in ("tea was cold!", "open today?", "moon tea", "storm"):
    print(post_office(text, fake))
```

```text [আউটপুট]
{'kind': 'complaint', 'note': 'Tea was cold.'}
{'kind': 'question', 'note': ''}
{'kind': 'unknown', 'note': 'moon tea'}
{'kind': 'unknown', 'note': 'storm (TimeoutError)'}
```

তারপর আসলটি: `from llm import ask` আর `post_office("cha thanda chilo", ask)`। খেয়াল করুন, সবচেয়ে খারাপ দিনেও কোনো message **হারায় না**।
:::
