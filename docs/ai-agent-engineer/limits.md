# ৫. থামতে জানা: সীমা ও budget

> **এই অধ্যায় শেষে পারবেন:** ধাপ, token, সময়, টাকা আর ক্ষমতার সীমা বসাতে, আর সীমায় পৌঁছেও মানুষকে কাজের কিছু দিতে।
>
> **আগে জানা দরকার:** [পুরো loop](./the-loop)

## গল্প দিয়ে শুরু

করিমের agent রাতে ৪০টি test ঠিক করছিল। সকালে ৩৮টি সবুজ, আর বিল তিন গুণ। দুটি test-এ একই ভুল ঠিকানায় সে ৬০ বার গেছে। কেউ তাকে বলেনি যে ৬০ বার বেশি।

মানুষ ক্লান্ত হয়, লজ্জা পায়, ঘড়ি দেখে। Agent-এর এসব নেই। **থামার জ্ঞানটি আপনাকে code-এ দিতে হয়।**

## সহজ করে ভাবুন: ভোলা কাকার বাজার

ভোলা কাকাকে বাজারে পাঠান তিনটি কথা বলে: "৫০০ টাকা, দুপুরের আগে, আর না পেলে ফোন কোরো।" প্রথম দুটি সীমা, তৃতীয়টি **সীমায় পৌঁছালে কী হবে**। বেশিরভাগ agent-এ প্রথম দুটি থাকে, তৃতীয়টি থাকে না।

| সীমা | কী ঠেকায় |
| --- | --- |
| ধাপ | অনন্ত ঘোরা |
| একই ডাক | একই দেয়ালে মাথা ঠোকা |
| Token বা টাকা | সকালের চমকে দেওয়া বিল |
| সময় | গ্রাহক phone হাতে বসে |
| অগ্রগতি নেই | নড়ছে, কিন্তু এগোচ্ছে না |

## কোডে দেখি

### ১. আমাদের `run`-এ যা আছে

[আগের অধ্যায়ে](./the-loop) তিনটি সীমা বসানো আছে। মহড়ার model দিয়ে তিন রকম বিপদ বানাই:

```python
from agent import run
from script import script
from toolkit import tool

@tool
def open_page(number: int) -> str:
    """Open one page of the manual."""
    return f"page {number}: " + "nothing useful here. " * 20

stubborn = script(*[("open_page", {"number": 1})] * 50)
wanderer = script(*[("open_page", {"number": n}) for n in range(50)])
for name, model, options in (("stubborn", stubborn, {}), ("wanderer", wanderer, {}), ("spender", script(*[("open_page", {"number": n}) for n in range(50)]), {"max_steps": 50, "max_tokens": 5_000})):
    result = run("Find the oven code.", [open_page], model=model, **options)
    print(f"{name:9} {result.stopped:16} after {len(result.steps):2} calls, {result.tokens:6,} tokens")
```

```text [আউটপুট]
stubborn  same call again  after  2 calls,    468 tokens
wanderer  step limit       after  8 calls,  3,388 tokens
spender   token budget     after 10 calls,  5,305 tokens
```

### ২. কেন token এত দ্রুত বাড়ে

প্রতি পালায় **পুরো আলোচনা আবার** পাঠানো হয়। তাই ধাপ দ্বিগুণ হলে খরচ দ্বিগুণ নয়:

```python
def bill(steps, start=1_500, each=600):
    return sum(start + each * step for step in range(steps))

for steps in (5, 10, 20, 40):
    print(f"{steps:2} steps {bill(steps):8,} tokens  ({bill(steps) / bill(5):.0f}x)")
```

```text [আউটপুট]
 5 steps   13,500 tokens  (1x)
10 steps   42,000 tokens  (3x)
20 steps  144,000 tokens  (11x)
40 steps  528,000 tokens  (39x)
```

৮ গুণ ধাপে প্রায় ৪০ গুণ token। শেষের দিকের ধাপগুলোই সবচেয়ে দামি, আর সাধারণত সেগুলোই সবচেয়ে অকেজো। দাম অবশ্য এতটা চড়ে না: একই শুরু বারবার পাঠালে provider সস্তায় দেয় ([prompt caching](./cost-speed))।

### ৩. সময় ও টাকার সীমা

সময় আর টাকা model-এর আগে-পরে মাপা যায়, তাই model-কেই মোড়কে মুড়ে দিই। `run` ছুঁতে হয় না:

```python
class OutOfBudget(Exception):
    pass

def with_budget(model, taka, seconds, clock, price_in=60, price_out=240):
    """Prices are taka per million tokens."""
    spent, start = [0.0], clock()
    def call(messages, **options):
        if spent[0] >= taka:
            raise OutOfBudget(f"spent {spent[0]:.2f} taka")
        if clock() - start >= seconds:
            raise OutOfBudget(f"{seconds} seconds are over")
        reply = model(messages, **options)
        spent[0] += (reply.usage.prompt_tokens * price_in + reply.usage.completion_tokens * price_out) / 1_000_000
        return reply
    return call

moves = [("open_page", {"number": n}) for n in range(50)]
for taka, seconds in ((0.1, 600), (50, 30)):
    ticks = iter(range(0, 1000, 8))
    try:
        run("Find the oven code.", [open_page], model=with_budget(script(*moves), taka, seconds, clock=lambda: next(ticks)), max_steps=50)
    except OutOfBudget as reason:
        print("stopped:", reason)
```

```text [আউটপুট]
stopped: spent 0.14 taka
stopped: 30 seconds are over
```

ঘড়িটি বাইরে থেকে দেওয়া, তাই পরীক্ষায় ৩০ সেকেন্ড বসে থাকতে হয়নি।

::: warning সময়ের সীমা কখন ধরা পড়ে
এখানে সীমা দেখা হয় **ধাপের মাঝে**। একটি tool নিজেই দশ মিনিট আটকে থাকলে এটি কিছু করতে পারে না। তাই প্রতিটি network ডাকে আলাদা timeout লাগবেই।
:::

### ৪. নড়ছে, কিন্তু এগোচ্ছে কি?

"একই ডাক" ধরা সহজ। চালাক ঘোরা ধরা কঠিন: প্রতিবার একটু আলাদা argument, ফল একই। তাই ডাক নয়, **ফলের** দিকে তাকান:

```python
def stuck(steps, window=3):
    """True when the last results taught us nothing new."""
    results = [result for _, _, result in steps]
    return len(results) > window and set(results[-window:]) <= set(results[:-window])

tests = ["2 failed", "1 failed", "2 failed", "1 failed", "2 failed"]
print(stuck([("test", "", result) for result in tests]))
print(stuck([("test", "", result) for result in ("9 failed", "7 failed", "4 failed", "3 failed")]))
```

```text [আউটপুট]
True
False
```

প্রথমটি একটি সারাতে গিয়ে আরেকটি ভাঙছে, চক্রে। দ্বিতীয়টি ধীরে, কিন্তু এগোচ্ছে।

### ৫. সীমায় পৌঁছে চুপ নয়

"কাজ শেষ হয়নি" বললে মানুষ শূন্য থেকে শুরু করবেন। যা জানা গেছে, তা হাতে তুলে দিন:

```python
def handover(task, result):
    lines = [f"Not finished: {task}", f"Why I stopped: {result.stopped}", "What I tried:"]
    lines += [f"  - {name} {arguments}: {output[:40]}" for name, arguments, output in result.steps[-3:]]
    return "\n".join(lines)

print(handover("Find the oven code.", run("Find the oven code.", [open_page], model=script(*moves), max_steps=4)))
```

```text [আউটপুট]
Not finished: Find the oven code.
Why I stopped: step limit
What I tried:
  - open_page {"number": 1}: page 1: nothing useful here. nothing use
  - open_page {"number": 2}: page 2: nothing useful here. nothing use
  - open_page {"number": 3}: page 3: nothing useful here. nothing use
```

## বলুন তো, কোন সীমাটি আগে ধরবে?

Agent প্রতি ধাপে আলাদা পাতা খুলছে, প্রতিটি পাতা ২০,০০০ token। `max_steps=30`, `max_tokens=60,000`।

::: details উত্তর দেখুন
Token। দ্বিতীয় ধাপেই আলোচনায় ২০ হাজার, তৃতীয়তে ৪০ হাজার, যোগফলে ৬০ হাজার পেরিয়ে যায় চতুর্থ ধাপের আগেই। ধাপের সীমা একা যথেষ্ট নয়, কারণ সব ধাপ সমান নয়।
:::

## সাধারণ ভুল

**১. Prompt-এ লেখা "১০ ধাপের বেশি নেবে না"।** Model গুনতে ভুল করে, ভুলেও যায়। সীমা থাকবে code-এ। Prompt-এ বলা যায় **বাড়তি** হিসেবে, যাতে সে তাড়া বোঝে।

**২. সীমা এত ছোট যে ভালো কাজও মরে।** আন্দাজে নয়: সফল কাজগুলো কত ধাপ নেয় দেখুন, তার সবচেয়ে লম্বাটির দেড়-দুই গুণ দিন।

**৩. শুধু এক কাজের সীমা।** একজন ব্যবহারকারী ২০০টি কাজ একসাথে দিলে? প্রতি মানুষ প্রতি দিনের সীমাও রাখুন।

## পাঁচ লাইনে সারাংশ

1. পাঁচ সীমা: ধাপ, একই ডাক, টাকা, সময়, অগ্রগতি।
2. ধাপ বাড়লে token বাড়ে বর্গের মতো।
3. সীমা code-এ, prompt-এ নয়।
4. একই ফল ঘুরেফিরে আসা মানে আটকে গেছে।
5. থামলে হাতে তুলে দিন: কী চেষ্টা হলো, কেন থামল।

## নিজেকে যাচাই করুন

**১. শেষ ধাপে পৌঁছানোর আগে agent-কে জানানো ভালো?**

::: details উত্তর
হ্যাঁ। "আর দুই ধাপ বাকি, যা জানো তা দিয়ে উত্তর দাও" বললে অনেক সময় আধা কাজের চেয়ে ভালো কিছু মেলে। `prepare` দিয়ে সেই লাইনটি জুড়ে দেওয়া যায়।
:::

**২. `max_same=2` মানে একই ডাক দুবার চলতে পারে। একবারই নয় কেন?**

::: details উত্তর
অনেক সময় দ্বিতীয়বার ন্যায্য: প্রথমবার network ব্যস্ত ছিল, বা ফাইল বদলে আবার test চালানো। শুধু পড়ার tool-এ একবার, test-এর মতো tool-এ বেশি, এভাবে আলাদাও করতে পারেন।
:::

## হাতে-কলমে

`prepare` ব্যবহার করে এমন ব্যবস্থা করুন যাতে ধাপ ৩ হয়ে গেলে model-এর সামনে একটি বাড়তি লাইন যায়: "Answer now with what you have."। আসল `messages` যেন না বদলায়।

::: details সমাধান
```python
def hurry(messages, after=3):
    used = sum(message["role"] == "tool" for message in messages)
    return messages if used < after else messages + [{"role": "user", "content": "Answer now with what you have."}]

def model(messages, tools=None, count=[0]):
    count[0] += 1
    move = "Pages 0 to 2 say nothing about it." if "Answer now" in messages[-1]["content"] else ("open_page", {"number": count[0]})
    return script(move)(messages)

result = run("Find the oven code.", [open_page], model=model, prepare=hurry)
print(len(result.steps), result.stopped, "|", result.answer)
print("our line was saved in the history:", any("Answer now" in message["content"] for message in result.messages))
```

```text [আউটপুট]
3 done | Pages 0 to 2 say nothing about it.
our line was saved in the history: False
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- পাঁচটি সীমা?
- ৪০ ধাপ, ৫ ধাপের কত গুণ token?
- সীমায় পৌঁছে মানুষকে কী কী দেবেন?
