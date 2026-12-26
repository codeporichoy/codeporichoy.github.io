# ২৯. একটি agent, না কয়েকটি?

> **এই অধ্যায় শেষে পারবেন:** "Multi-agent বানাব?" প্রশ্নের উত্তর সংখ্যা দিয়ে দিতে, আর তিনটি ভালো কারণ ও পাঁচটি খারাপ কারণ চিনতে।
>
> **আগে জানা দরকার:** [Context-এর ভিড়](./context-budget), [পাঁচটি গড়ন](./patterns)

## গল্প দিয়ে শুরু

করিম একটি "কোম্পানি" বানালেন: CEO agent, manager agent, লেখক, সমালোচক, পরীক্ষক। একটি SMS লিখতে তাঁরা এগারোবার আলোচনা করলেন। SMS-টি হলো ভালো, খরচ হলো চল্লিশ গুণ, আর মাঝে manager সমালোচকের একটি কথা ভুল করে লেখককে উল্টো বললেন।

মিতু একটি agent-কে একই কাজ দিলেন, সাথে একটি তালিকা: ১৬০ অক্ষর, সময় আর জায়গা থাকবে। SMS হলো প্রায় একই।

## সহজ করে ভাবুন: রান্নাঘরে লোক বাড়ানো

এক রাঁধুনি এক হাঁড়ি বিরিয়ানি রাঁধেন। তিনজন দিলে তিন গুণ দ্রুত হয় না, একজন নুন দেন, আরেকজন জানেন না, তিনিও দেন।

কিন্তু **তিনটি আলাদা পদ** থাকলে তিনজন সত্যিই কাজের। আর বাজারে গিয়ে কুড়িটি দোকান ঘুরে দাম আনা? একজনকে পাঠান, তিনি ফিরে এসে শুধু বলুন, "সবচেয়ে কম ৮০।" কুড়ি দোকানের গল্প রান্নাঘরে লাগে না।

## তিনটি ভালো কারণ

| কারণ | উদাহরণ | অধ্যায় |
| --- | --- | --- |
| **আলাদা টেবিল:** একটি নোংরা কাজের ভিড় মূল আলোচনায় ঢুকবে না | ২০০ ফাইল খুঁজে একটি উত্তর | [৩০](./subagents) |
| **আলাদা ক্ষমতা:** একজন internet পড়ে, আরেকজন টাকা ছোঁয়, একসাথে নয় | নিরাপত্তা | [৩১](./handoff), [৪০](./injection) |
| **সত্যিই পাশাপাশি:** একে অন্যের অপেক্ষা নেই | পাঁচ সরবরাহকারীর তথ্য | [৩২](./parallel-agents) |

পাঁচটি খারাপ কারণ: "মানুষের দলও তো এমন", "নাম দিলে ভালো কাজ করে", "demo দেখেছি", "একটি পারছে না" (আগে tool আর নির্দেশ ঠিক করুন), "ভবিষ্যতে লাগবে"।

## কোডে দেখি

### ১. কথা বলার দাম

দুজনের একটি পথ, পাঁচজনের দশটি:

```python
def paths(people):
    return people * (people - 1) // 2

def right_after(handovers, each=0.95):
    return each ** handovers

for people in (1, 2, 3, 5, 8):
    print(f"{people} agents: {paths(people):2} paths to talk, message still right after {people - 1} handovers: {right_after(people - 1):.0%}")
```

```text [আউটপুট]
1 agents:  0 paths to talk, message still right after 0 handovers: 100%
2 agents:  1 paths to talk, message still right after 1 handovers: 95%
3 agents:  3 paths to talk, message still right after 2 handovers: 90%
5 agents: 10 paths to talk, message still right after 4 handovers: 81%
8 agents: 28 paths to talk, message still right after 7 handovers: 70%
```

প্রতিটি হাতবদলে কিছু হারায়, ঠিক কানাকানি খেলার মতো। ৯৫% একটি ধরে নেওয়া সংখ্যা, তবে শূন্য ক্ষতির হাতবদল নেই।

### ২. একই কাজ, দুইভাবে, মাপা

একটি কাজ: ৬টি সরবরাহকারীর লম্বা পাতা পড়ে সবচেয়ে সস্তা দুধ খুঁজতে হবে। প্রথমে একজন সব পড়েন, তারপর একজন সর্দার ছয়জনকে পাঠান:

```python
from agent import run
from script import script
from toolkit import tool

PRICES = {"Milk House": 90, "Green Farm": 84, "City Dairy": 95, "River Milk": 88, "Sun Farm": 81, "Old Town": 92}
NAMES = list(PRICES)

@tool
def read_page(supplier: str) -> str:
    """Read the web page of a supplier."""
    return f"{supplier}. Our history begins in 1987. " + "We love cows and green fields. " * 120 + f"Price: {PRICES[supplier]} taka a litre."

reads = [("read_page", {"supplier": name}) for name in NAMES]
alone = run("Find the cheapest milk.", [read_page], model=script(*reads, "Sun Farm, 81 taka"), max_steps=10)
print(f"one agent:   {alone.tokens:6,} tokens, 7 turns, one after another")

spent = []

@tool
def ask_helper(supplier: str) -> str:
    """Send a helper to one supplier. You get back one line."""
    helper = run(f"What does a litre cost at {supplier}?", [read_page], model=script(("read_page", {"supplier": supplier}), f"{supplier}: {PRICES[supplier]} taka"))
    spent.append(helper.tokens)
    return helper.answer

leader = run("Find the cheapest milk.", [ask_helper], model=script([("ask_helper", {"supplier": name}) for name in NAMES], "Sun Farm, 81 taka"))
print(f"leader + 6:  {leader.tokens + sum(spent):6,} tokens, 2 turns for the leader, the helpers can work at the same time")
print(f"the leader himself saw only {leader.tokens} tokens")
```

```text [আউটপুট]
one agent:   20,207 tokens, 7 turns, one after another
leader + 6:   6,437 tokens, 2 turns for the leader, the helpers can work at the same time
the leader himself saw only 127 tokens
```

এখানে দল জিতেছে, আর কারণটি স্পষ্ট: ছয়টি পাতা একে অন্যের সঙ্গে জড়িত নয়, আর একা পড়লে প্রতিটি পাতা বারবার পাঠানো হয়। এবার এমন কাজ, যেখানে জড়িত:

```python
def talk_cost(agents, rounds, message=150, instructions=400):
    """Everybody reads everything that was said so far."""
    said = total = 0
    for _ in range(rounds):
        for _ in range(agents):
            total += instructions + said + message
            said += message
    return total

print("one agent writes an SMS, checks it, fixes it:", talk_cost(1, 3), "tokens")
print("a company of 5, three rounds of talk:       ", f"{talk_cost(5, 3):,}", "tokens")
```

```text [আউটপুট]
one agent writes an SMS, checks it, fixes it: 2100 tokens
a company of 5, three rounds of talk:        24,000 tokens
```

### ৩. সিদ্ধান্তের যন্ত্র

```python
def team_or_not(parts_independent, dirty_reading, must_separate_powers, one_writer):
    if must_separate_powers:
        return "separate agents, for safety"
    if dirty_reading:
        return "one agent + helpers that read and report"
    if parts_independent and one_writer:
        return "helpers side by side, one agent writes the result"
    return "one agent"

print("search 200 files, fix 1:", team_or_not(False, True, False, True))
print("write a story together: ", team_or_not(False, False, False, False))
print("read web, pay bills:    ", team_or_not(True, False, True, True))
```

```text [আউটপুট]
search 200 files, fix 1: one agent + helpers that read and report
write a story together:  one agent
read web, pay bills:     separate agents, for safety
```

## সবচেয়ে কাজের নিয়ম

**অনেকে পড়ুক, একজন লিখুক।** পড়ার কাজ ভাগ করা যায়, কারণ দুজনের পড়া একে অন্যকে নষ্ট করে না। লেখার প্রতিটি সিদ্ধান্তে লুকানো সিদ্ধান্ত থাকে (ভাষার ঢং, নামের নিয়ম), আলাদা হাতে লিখলে জোড়া লাগে না।

## বলুন তো, কয়জন?

(ক) একটি বইয়ের ১২টি অধ্যায়ের বানান দেখা। (খ) একটি জটিল bug খুঁজে সারানো। (গ) একটি website-এর design, code আর লেখা।

::: details উত্তর দেখুন
(ক) ১২ জন পাশাপাশি, অধ্যায়গুলো আলাদা, নিয়মের তালিকা একই। (খ) একজন সারাবেন, খোঁজার জন্য সাহায্যকারী পাঠাতে পারেন। (গ) একজন দিয়ে শুরু। তিনজনকে দিলে button-এর রং আর লেখা মিলবে না। আলাদা করলে আগে লিখিত একটি নকশা চাই।
:::

## সাধারণ ভুল

**১. চরিত্র দেওয়াকে ভাগ করা ভাবা।** "তুমি CEO" বললে নতুন তথ্য আসে না। আলাদা **tool**, আলাদা **context** বা আলাদা **সময়** না থাকলে সেটি একই agent, টুপি আলাদা।

**২. একা কতটা পারে না মেপেই দল।** আগে একজনের সেরাটি মাপুন, তারপর দলের। তুলনা ছাড়া "কাজ করছে" অর্থহীন।

**৩. মোট খরচ না দেখা।** Leader-এর বিল ছোট দেখায়, helper-দেরটি আলাদা জায়গায় জমে।

## পাঁচ লাইনে সারাংশ

1. একজন দিয়ে শুরু।
2. তিন ভালো কারণ: আলাদা টেবিল, আলাদা ক্ষমতা, সত্যিই পাশাপাশি।
3. প্রতি হাতবদলে কিছু হারায়।
4. অনেকে পড়ুক, একজন লিখুক।
5. একার সঙ্গে তুলনা করে মাপুন, মোট খরচসহ।

## নিজেকে যাচাই করুন

**১. দলের ফল একার চেয়ে ৪% ভালো, খরচ ৬ গুণ। নেবেন?**

::: details উত্তর
কাজের দাম দেখে। চিকিৎসার report-এ হয়তো, SMS-এ না। আর ৪% মাপা হয়েছে কয়টি কাজে? ২০টিতে হলে সেটি নিছক ভাগ্যও হতে পারে ([অধ্যায় ৩৬](./many-trials))।
:::

**২. একা agent ৪০টি tool নিয়ে গুলিয়ে ফেলছে। দল বানাব?**

::: details উত্তর
আগে tool কমান, জুড়ুন, [খোঁজার ব্যবস্থা](./many-tools) দিন। তারপরও বিভাগগুলো পরিষ্কার আলাদা হলে [router ও বিশেষজ্ঞ](./handoff)।
:::

## হাতে-কলমে

একা করলে কত সময়, দল করলে কত? প্রতিটি অংশের সময় আর শেষে জোড়ার সময় দিয়ে `times(parts, join, workers)` লিখুন।

::: details সমাধান
```python
import heapq

def times(parts, join, workers):
    free = [0] * workers
    for part in sorted(parts, reverse=True):
        heapq.heappush(free, heapq.heappop(free) + part)
    return sum(parts), max(free) + join

for parts in ([30] * 6, [150, 10, 10, 10]):
    alone, team = times(parts, join=20, workers=3)
    print(parts, f"alone {alone} s, three helpers {team} s")
```

```text [আউটপুট]
[30, 30, 30, 30, 30, 30] alone 180 s, three helpers 80 s
[150, 10, 10, 10] alone 180 s, three helpers 170 s
```

একটি অংশ বাকি সবার চেয়ে লম্বা হলে লোক বাড়িয়ে লাভ সামান্য।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিনটি ভালো কারণ?
- "অনেকে পড়ুক, একজন লিখুক" কেন?
- দল মাপবেন কীসের সঙ্গে তুলনা করে?
