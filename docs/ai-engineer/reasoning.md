# ১০. ভাবতে দেওয়া: reasoning

> **এই অধ্যায় শেষে পারবেন:** কোন কাজে model-কে বেশি ভাবানো লাভজনক আর কোনটিতে শুধু সময় ও টাকা নষ্ট, মেপে ঠিক করতে।
>
> **আগে জানা দরকার:** [ভালো prompt](./prompting), [Token](./tokens)

## গল্প দিয়ে শুরু

"তিনটা চা ৩০ করে, একটা কেক ১২০, ১০০-র ওপরে ১০% ছাড়, delivery ৪০। মোট?" মিতু ছোট model-কে জিজ্ঞেস করলেন, শুধু সংখ্যাটি চাইলেন। এলো ভুল। আবার জিজ্ঞেস করলেন, এবার ধাপে ধাপে লিখতে বললেন। এলো ঠিক।

একই model। বদলাল শুধু একটু **জায়গা**।

## সহজ করে ভাবুন: মুখে মুখে, না খাতায়

৪৭ × ৮৩ মুখে মুখে বলতে গেলে ভুল হয়। খাতা দিলে হয় না। Model প্রতি token-এ সমান সময় ভাবে, তাই প্রথম শব্দেই উত্তর চাইলে সেটি মুখে মুখে অঙ্ক। আগে লিখতে দিলে লেখাটিই তার খাতা। এর পুরোনো নাম **chain-of-thought**।

## কোডে দেখি

### ১. খাতা ছাড়া, খাতাসহ

```python
from llm import ask, chat

problem = "Three teas cost 30 taka each and one cake costs 120. There is 10% off the food if it is above 100 taka. Delivery is 40 taka and has no discount. What is the total?"
real = (3 * 30 + 120) * 0.9 + 40
print("really:  ", real)
print("at once: ", ask(problem + " Answer with only the number."))
print("on paper:", ask(problem + " Work it out step by step, then write the last line as: total = <number>").splitlines()[-1])
```

```text [নমুনা আউটপুট]
really:   229.0
at once:  76
on paper: total = 229
```

### ২. Reasoning model: খাতাটি ভেতরেই

এখনকার অনেক model উত্তর দেওয়ার আগে নিজেই লুকিয়ে ভাবে, এটি তাদের আলাদা করে শেখানো। কতটা ভাববে, সেটি একটি সুইচ। আমাদের `llm.py`-তে সেটি `"none"` করা আছে। খুলে দেখি:

```python
import time

def compare(question, effort):
    start = time.perf_counter()
    reply = chat(question, reasoning_effort=effort)
    return {"answer": reply.choices[0].message.content.strip().splitlines()[-1][:60], "tokens": reply.usage.completion_tokens, "seconds": round(time.perf_counter() - start)}

short = " Answer with only the number."
print("none:", compare(problem + short, "none"))
print("low: ", compare(problem + short, "low"))
```

```text [নমুনা আউটপুট]
none: {'answer': '76', 'tokens': 3, 'seconds': 8}
low:  {'answer': '229', 'tokens': 957, 'seconds': 94}
```

উত্তর একটি সংখ্যা, কিন্তু token-এর ঘরটি দেখুন। **ভাবার token-ও বেরোনো token**: দাম আছে, সময় আছে, আর `max_tokens`-এ ধরা হয়।

### ৩. সহজ কাজে ভাবানো

```python
easy = "Is this message a question, a complaint or an order? One word.\n\nMessage: Do you have lemon tea?"
print("none:", compare(easy, "none"))
print("low: ", compare(easy, "low"))
```

```text [নমুনা আউটপুট]
none: {'answer': 'Question', 'tokens': 2, 'seconds': 4}
low:  {'answer': 'Question', 'tokens': 499, 'seconds': 46}
```

একই উত্তর, বহু গুণ সময়। দোকান খোলা কি না জানতে কেউ খাতা বের করে না।

## কোথায় কোনটি

| কাজ | ভাবানো |
| --- | --- |
| ভাগ করা, তথ্য তোলা, অনুবাদ, ছোট উত্তর | বন্ধ বা সবচেয়ে কম |
| পাতা দেখে উত্তর (RAG) | কম |
| অনেক শর্তের হিসাব, পরিকল্পনা, code, চুক্তি পড়া | মাঝারি বা বেশি |
| হিসাব, যেখানে সূত্র জানা | ভাবানোও নয়, **code** |

শেষ লাইনটি ভুলবেন না। রিনার বিলের হিসাব `real`-এর এক লাইনেই নিখুঁত আর ফ্রি। Model-এর কাজ message থেকে সংখ্যাগুলো **তোলা**, যোগ করা নয়।

## Reasoning model-এর prompt আলাদা

- "ধাপে ধাপে ভাবো" বলার দরকার কমে গেছে, সে এমনিতেই ভাবে। প্রতিটি ধাপ বেঁধে দিলে বরং খারাপ হতে পারে।
- **লক্ষ্য, শর্ত আর যাচাইয়ের উপায়** বলুন: "মোট যেন বিলের নিচের সংখ্যার সঙ্গে মেলে।"
- ভাবার লেখাটি মানুষকে দেখাবেন না, আর প্রমাণ হিসেবেও ধরবেন না। সেটি সব সময় আসল কারণ বলে না। অনেক provider সেটি পুরো দেখায়ও না।

## বলুন তো, কী ঘটবে?

`max_tokens=50`, ভাবা চালু, প্রশ্নটি কঠিন।

```python
stuck = chat(problem, reasoning_effort="low", max_tokens=50)
print(repr(stuck.choices[0].message.content), stuck.choices[0].finish_reason)
```

::: details উত্তর দেখুন
```text [নমুনা আউটপুট]
'' length
```
পুরো ৫০ token ভাবতেই গেছে, উত্তর খালি। কোনো exception নেই। ভাবানো চালু করলে `max_tokens` বাড়ান, আর খালি উত্তরকে ব্যর্থতা ধরুন।
:::

## সাধারণ ভুল

**১. সব জায়গায় সবচেয়ে বেশি ভাবানো**, "ভালো তো হবেই"। Chat-এ মানুষ চলে যান, আর সহজ কাজে মান বাড়েই না।

**২. আগে উত্তর, পরে কারণ চাওয়া।** `answer` আগে লিখলে `reason` শুধু সাফাই। JSON-এও কারণের ঘরটি **আগে** রাখুন।

**৩. একবার ঠিক এলে নিশ্চিন্ত।** ১০ বারে কয়বার ঠিক, সেটি দেখুন।

## পাঁচ লাইনে সারাংশ

1. লেখার জায়গা দিলে কঠিন প্রশ্নে ভুল কমে।
2. Reasoning model নিজেই ভাবে, আপনি ঠিক করেন কতটা।
3. ভাবার token-এর দাম আর সময় আছে।
4. সহজ কাজে বন্ধ, কঠিন কাজে মেপে।
5. জানা সূত্র হলে model নয়, code।

## নিজেকে যাচাই করুন

**১. Model-এর ভাবার লেখায় ভুল আছে, উত্তর ঠিক। সম্ভব?**

::: details উত্তর
হ্যাঁ, উল্টোটাও। ভাবার লেখাকে প্রমাণ নয়, ইঙ্গিত হিসেবে নিন।
:::

**২. "low" আর "high"-এর মধ্যে কীভাবে বাছবেন?**

::: details উত্তর
নিজের eval-এ দুটোই চালান, মান, দেরি আর খরচ পাশাপাশি। মান না বাড়লে কমটি।
:::

## হাতে-কলমে

**Self-consistency:** একই প্রশ্ন কয়েকবার, একটু temperature দিয়ে, তারপর সবচেয়ে বেশিবার আসা উত্তর। কতজন একমত, সেটিও ফেরত দিন।

::: details সমাধান
```python
from collections import Counter

def vote(answers):
    best, count = Counter(answers).most_common(1)[0]
    return best, f"{count}/{len(answers)}"

print(vote(["229", "229", "250", "229", "210"]))
print(vote(["229", "250", "210"]))
```

```text [আউটপুট]
('229', '3/5')
('229', '1/3')
```

দ্বিতীয়টি কাজের সংকেত: সবাই আলাদা বললে model নিশ্চিত নয়, মানুষকে দিন। দাম অবশ্য পাঁচ গুণ, তাই শুধু দামি সিদ্ধান্তে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- "খাতা" দিলে কেন ভালো হয়?
- ভাবার token কোথায় কোথায় খরচ বাড়ায়?
- কোন চার রকম কাজে কতটা ভাবাবেন?
