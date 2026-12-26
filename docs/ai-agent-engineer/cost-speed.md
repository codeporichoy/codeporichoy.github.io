# ৪১. খরচ ও গতি

> **এই অধ্যায় শেষে পারবেন:** একটি agent-কাজের আসল দাম বের করতে, আর cache, ছোট model, কম ধাপ দিয়ে তা কমাতে, মান না কমিয়ে।
>
> **আগে জানা দরকার:** [সীমা ও budget](./limits), [Context-এর ভিড়](./context-budget)

## গল্প দিয়ে শুরু

মাসের শেষে বিল এলো তিন গুণ। করিম ভাবলেন গ্রাহক বেড়েছে। বাড়েনি। দুই সপ্তাহ আগে তিনি system prompt-এর **প্রথম লাইনে** যোগ করেছিলেন: "এখন সময় ১০:৪২:০৭"। নিরীহ এক লাইন। কিন্তু প্রতিবার আলাদা হওয়ায় provider-এর জমানো কিছুই আর কাজে লাগছিল না।

## সহজ করে ভাবুন: একই চিঠির ওপরের অংশ

একজন টাইপিস্ট প্রতিদিন ৫০ পাতার চিঠি টাইপ করেন, যার প্রথম ৪৯ পাতা একই। তিনি সেগুলো তুলে রাখেন, শুধু শেষ পাতা টাইপ করেন, আর দামও নেন এক পাতার। কিন্তু আপনি যদি **প্রথম** পাতায় একটি অক্ষর বদলান, তাঁর হিসাবে পুরো চিঠিটাই নতুন।

এটিই prompt caching: শুরু থেকে যতদূর হুবহু একই, ততদূর সস্তা।

## কোডে দেখি

### ১. একটি কাজের দাম

```python
def task_cost(turns, start=3_000, each=800, out=150, price_in=100, price_cached=10, price_out=500, cache=True):
    """Prices are taka per million tokens, only an example. Everything that was sent last turn is cached this turn."""
    total = seen = 0
    for turn in range(turns):
        size = start + each * turn
        cached = seen if cache else 0
        total += cached * price_cached + (size - cached) * price_in + out * price_out
        seen = size
    return total / 1_000_000

for turns in (3, 10, 30):
    plain, saved = task_cost(turns, cache=False), task_cost(turns)
    print(f"{turns:2} turns: {plain:6.2f} taka, with cache {saved:5.2f} ({saved / plain:.0%})")
```

```text [আউটপুট]
 3 turns:   1.36 taka, with cache  0.75 (55%)
10 turns:   7.35 taka, with cache  2.33 (32%)
30 turns:  46.05 taka, with cache  8.99 (20%)
```

দামগুলো উদাহরণ, আপনার provider-এর পাতা দেখে বসান। কিছু provider cache-এ **লেখার** জন্যও একটু বেশি নেয়, আর কিছুক্ষণ ব্যবহার না হলে মুছে ফেলে। তবু লম্বা কাজে cache-ই সবচেয়ে বড় সাশ্রয়।

### ২. Cache ভাঙে কীসে

```python
import json

def same_start(old, new):
    """How much of the new request is exactly the start of the old one."""
    a, b = (json.dumps(messages, ensure_ascii=False) for messages in (old, new))
    count = next((n for n, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
    return count / len(b)

rules = "You help guests of the tea stall. " * 60
talk = [{"role": "user", "content": "Where is my tea?"}, {"role": "assistant", "content": "On the way."}]
more = talk + [{"role": "user", "content": "And my cake?"}]
system = lambda text: [{"role": "system", "content": text}]

print(f"nothing changed:          {same_start(system(rules) + talk, system(rules) + more):.0%}")
print(f"clock in the first line:  {same_start(system('Now: 10:42:07. ' + rules) + talk, system('Now: 10:42:31. ' + rules) + more):.0%}")
print(f"clock in the last message:{same_start(system(rules) + talk, system(rules) + more + [{'role': 'user', 'content': 'Now: 10:42:31'}]):.0%}")
```

```text [আউটপুট]
nothing changed:          98%
clock in the first line:  2%
clock in the last message:96%
```

Cache ভাঙার সাধারণ কারণ: শুরুতে সময় বা এলোমেলো ID, প্রতিবার আলাদা ক্রমে tool, মাঝপথে tool বদলানো, আর প্রতি পালায় [পুরোনো ফল মোছা](./context-budget)। Provider-এর `usage`-এ cached token-এর সংখ্যা আসে। সেটি **রোজ দেখুন**, শূন্য হলে কোথাও ভেঙেছে।

### ৩. ছোট model আগে

সব ধাপে সেরা model লাগে না। আগে ছোটটি, যাচাইয়ে না টিকলে বড়টি:

```python
def ladder(task, models, check):
    """models: (name, price, function) from cheap to strong. check(answer) says if the answer is good enough."""
    paid = 0
    for name, price, function in models:
        answer = function(task)
        paid += price
        if check(answer):
            return name, answer, paid
    return "person", None, paid

SMALL = ("small", 1, lambda task: "1042" if "1042" in task else "maybe 10?")
LARGE = ("large", 12, lambda task: "1044")
TASKS = ["Where is 1042?", "Is 1042 late?", "The order after my cake, the one with buns", "1042 please", "1042?"]
total = 0
for task in TASKS:
    name, answer, paid = ladder(task, [SMALL, LARGE], check=lambda answer: answer.isdigit())
    total += paid
print("ladder:", total, "| always large:", 12 * len(TASKS))
```

```text [আউটপুট]
ladder: 17 | always large: 60
```

এটি কাজ করে শুধু যদি `check` **নির্ভরযোগ্য** হয়। আর ছোটটি প্রায়ই ব্যর্থ হলে দুটিরই দাম দিচ্ছেন। তাছাড়া একই আলোচনার মাঝে model বদলালে cache-ও যায়, তাই বদলান কাজের শুরুতে, বা [subagent](./subagents)-এ।

### ৪. গতি: কোথায় সময় যায়

```python
def run_time(turns, first_word=1.2, words=150, words_per_second=60, tool=0.8, together=1):
    """together: how many tool calls the model asks for in one turn."""
    model_turns = -(-turns // together)
    return model_turns * (first_word + words / words_per_second) + model_turns * tool

print(f"8 calls one by one:        {run_time(8):.0f} s")
print(f"8 calls, 4 in one turn:    {run_time(8, together=4):.0f} s")
print(f"half the words:            {run_time(8, words=75):.0f} s")
print(f"tools twice as fast:       {run_time(8, tool=0.4):.0f} s")
```

```text [আউটপুট]
8 calls one by one:        36 s
8 calls, 4 in one turn:    9 s
half the words:            26 s
tools twice as fast:       33 s
```

সবচেয়ে বড় লাভ **পালা কমানোয়**: একসাথে কয়েকটি ডাক, জোড়া লাগানো tool। তারপর কম লেখা। দ্রুত tool সবার শেষে (যদি না সেটি ১৮ সেকেন্ড আটকে থাকে)।

`agent.py`-এ এক পালার ডাকগুলো পরপর চলে। শুধু-পড়ার tool হলে `ThreadPoolExecutor`-এ একসাথে চালানো যায়, লেখার tool নয়।

### ৫. যে দামটি আসলে জরুরি

```python
def per_success(price, passes, person=40):
    """Failures go to a person, who costs money too."""
    return price + (1 - passes) * person

for name, price, passes in (("cheap", 0.5, 0.70), ("strong", 4.0, 0.95)):
    print(f"{name:6} {price:.1f} taka a try, {passes:.0%} pass -> {per_success(price, passes):.1f} taka for a finished job")
```

```text [আউটপুট]
cheap  0.5 taka a try, 70% pass -> 12.5 taka for a finished job
strong 4.0 taka a try, 95% pass -> 6.0 taka for a finished job
```

আট গুণ দামি agent-টি আসলে অর্ধেকেরও কম দামে কাজ শেষ করে। তাই মাপুন **শেষ হওয়া কাজ প্রতি** খরচ, token প্রতি নয়।

## কোনটি আগে

1. `usage` দেখে cache কাজ করছে কি না
2. অকেজো ধাপ: একই ডাক, দুইয়ের বদলে এক tool
3. বড় tool-ফল
4. সহজ কাজগুলো ছোট model বা code-এ
5. যা অপেক্ষা করতে পারে, তা provider-এর batch-এ (প্রায়ই অর্ধেক দামে)

প্রতিটির পর eval। সস্তা কিন্তু ভুল agent সবচেয়ে দামি।

## বলুন তো, কেন ধীর?

গ্রাহক বলেন agent ধীর। মোট সময় ১২ সেকেন্ড, কিন্তু ৯ সেকেন্ড পর্যন্ত পর্দা ফাঁকা।

::: details উত্তর দেখুন
মানুষ মাপেন **প্রথম কিছু দেখা পর্যন্ত** সময়। মোট ১২ সেকেন্ডই থাক, শুরুতেই দেখান "আপনার অর্ডার খুঁজছি", তারপর "delivery দেখছি"। [পরের অধ্যায়ে](./serving) এই ঘটনাগুলো পাঠাব।
:::

## সাধারণ ভুল

**১. না মেপে prompt ছোট করা।** ৩০০ token-এর নির্দেশ কমিয়ে ৫০ বাঁচালেন, tool-ফলে ৮,০০০ পড়ে রইল।

**২. দাম কমাতে যাচাই বাদ দেওয়া।** যাচাই সাধারণত code, প্রায় বিনা পয়সার।

**৩. গড় দেখা।** ৯৫ জনের ৪ সেকেন্ড, ৫ জনের ৯০। গড় ৮, কেউ ৮ পাননি। ৯৫তম মানটি দেখুন।

## পাঁচ লাইনে সারাংশ

1. শুরু হুবহু একই থাকলে cache, আর সেটিই বড় সাশ্রয়।
2. বদলানো জিনিস শেষে।
3. পালা কমান, লেখা কমান।
4. ছোট model আগে, ভরসার যাচাই থাকলে।
5. মাপুন শেষ হওয়া কাজ প্রতি।

## নিজেকে যাচাই করুন

**১. একজন গ্রাহকের নাম system prompt-এর শুরুতে। সমস্যা?**

::: details উত্তর
একজনের আলোচনার ভেতরে নয়, কিন্তু সবার মধ্যে ভাগ করা অংশটি আর এক থাকে না। সাধারণ নিয়ম আগে, গ্রাহকের তথ্য পরে।
:::

**২. "ভাবার" (reasoning) পরিমাণ বাড়ালে দাম বাড়ে। কখন তবু লাভ?**

::: details উত্তর
যখন তাতে ধাপ বা ভুল কমে। একবার ভালো করে ভেবে পাঁচ ধাপ বাঁচলে মোট খরচ কমে। কাজ প্রতি মেপে ঠিক করুন।
:::

## হাতে-কলমে

`cache_check(usages)` লিখুন: প্রতি পালার prompt ও cached token দেখে বলে মোট কত ভাগ cache থেকে এলো, আর প্রথম পালার পরে কোথাও শূন্য হলে সতর্ক করে।

::: details সমাধান
```python
def cache_check(usages):
    share = sum(cached for _, cached in usages) / sum(prompt for prompt, _ in usages)
    broken = [n for n, (_, cached) in enumerate(usages) if n > 0 and cached == 0]
    return f"{share:.0%} from cache" + (f", cache broke at turn {broken}" if broken else "")

print(cache_check([(3000, 0), (3800, 3000), (4600, 3800)]))
print(cache_check([(3000, 0), (3800, 3000), (4600, 0), (5400, 4600)]))
```

```text [আউটপুট]
60% from cache
45% from cache, cache broke at turn [2]
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- করিমের এক লাইন কেন তিন গুণ বিল?
- গতি বাড়াতে প্রথমে কী কমাবেন?
- সস্তা agent কখন দামি?
