# ৪৩. ধাপে ধাপে চালু ও বন্ধের বোতাম

> **এই অধ্যায় শেষে পারবেন:** agent-কে ছায়া থেকে শুরু করে ধাপে ধাপে সবার কাছে নিতে, আর বিপদে এক মিনিটে থামাতে, ঘুমিয়ে থাকলেও।
>
> **আগে জানা দরকার:** [বহুবার চালানো](./many-trials), [অনুমতি ও ক্ষমতা](./permissions)

## গল্প দিয়ে শুরু

Eval-এ ১২টিতে ১২টি পাস। শুক্রবার বিকেলে করিম agent সবার জন্য চালু করে বাড়ি গেলেন। শনিবার ঈদের ভিড়। গ্রাহকেরা এমন সব কথা লিখলেন যা কোনো পরীক্ষায় ছিল না। রাত ৯টায় রিনা ফোন করলেন, "এটা **বন্ধ** করব কীভাবে?" করিম বললেন, "দাঁড়ান, laptop খুঁজি।"

৪০ মিনিটে আরও ২৩টি ভুল ফেরত।

## সহজ করে ভাবুন: নতুন চালক

নতুন চালককে প্রথম দিনই যাত্রীভরা বাস দেওয়া হয় না। আগে পাশে বসে দেখে। তারপর খালি বাস, পাশে ওস্তাদ। তারপর ছোট পথে যাত্রী। শেষে সব পথ। আর পুরো সময় ওস্তাদের পায়ের নিচে একটি **আলাদা brake**।

## ছয় ধাপ

| ধাপ | Agent কী করে | কে দেখে | এগোনোর শর্ত (উদাহরণ) |
| --- | --- | --- | --- |
| ০. Eval | নকল জগৎ | দল | পাসের হার, একটিও নিষিদ্ধ কাজ নয় |
| ১. ছায়া | আসল প্রশ্নে চলে, কিছু **করে না** | দল | মানুষের সিদ্ধান্তের সঙ্গে ৯০% মিল |
| ২. খসড়া | প্রস্তাব দেয়, মানুষ চাপেন | কর্মী | ৯৫% না বদলেই গৃহীত |
| ৩. ভেতরের লোক | নিজে করে | কর্মীরাই গ্রাহক | এক সপ্তাহ, বড় ভুল নেই |
| ৪. ৫%, ২৫% | নিজে করে, ছোট সীমায় | আসল গ্রাহক | নজরের সংখ্যাগুলো ঠিক |
| ৫. সবাই | নিজে করে | | নজর চলতেই থাকে |

সব agent-এর সব ধাপ লাগে না। শুধু পড়ার agent ১ আর ২ লাফিয়ে যেতে পারে। টাকা ছোঁয়া agent পারে না।

## কোডে দেখি

### ১. বোতামের ঘর

```python [switches.py]
import hashlib
import json
import pathlib

SAFE = {"mode": "off", "percent": 0, "friends": [], "off_tools": []}

class Switches:
    """Read again at every step, so a change works within seconds, without a deploy."""

    def __init__(self, path):
        self.path = pathlib.Path(path)

    def now(self):
        try:
            return SAFE | json.loads(self.path.read_text())
        except (OSError, ValueError):
            return SAFE                                    # no answer from the switch room means off

    def set(self, **changes):
        self.path.write_text(json.dumps(self.now() | changes))

    def mode_for(self, person):
        """off: a person answers. shadow, draft, live: see the table."""
        now = self.now()
        place = int(hashlib.sha256(f"refund-agent|{person}".encode()).hexdigest(), 16) % 100
        return now["mode"] if person in now["friends"] or place < now["percent"] else "off"
```

```python
from switches import Switches

room = Switches("switches.json")
room.set(mode="live", percent=5, friends=["karim"])
people = [f"guest{n}" for n in range(2000)]
at_5 = {person for person in people if room.mode_for(person) == "live"}
room.set(percent=25)
at_25 = {person for person in people if room.mode_for(person) == "live"}
print(len(at_5), len(at_25), "nobody lost it:", at_5 <= at_25, "| karim:", room.mode_for("karim"))
```

```text [আউটপুট]
100 497 nobody lost it: True | karim: live
```

`random()` নয়, নামের hash। তাই মিতু আজ agent, কাল মানুষ, এমন হয় না, আর ৫% থেকে ২৫%-এ গেলে আগের সবাই থেকে যান। নামের সঙ্গে `refund-agent` জোড়া, যাতে প্রতিটি নতুন জিনিসে **একই** ৫% মানুষ পরীক্ষার পাত্র না হন।

### ২. একই agent, চার mode

```python
import json
from agent import run
from script import script
from toolkit import tool

DONE, WISHES = [], []

@tool
def order_state(order_id: int) -> str:
    """The state of one order."""
    return "arrived broken"

@tool
def refund(order_id: int, taka: int) -> str:
    """Give money back."""
    DONE.append((order_id, taka))
    return "refunded"

WRITES = {"refund"}

def door(person, room):
    """Checked at every step. Reads are free, writes depend on the mode."""
    def guard(name, arguments):
        mode = room.mode_for(person)
        if mode == "off" or name in room.now()["off_tools"]:
            return '{"error": "This is switched off now. Tell the guest that a person will help."}'
        if name in WRITES and mode in ("shadow", "draft"):
            WISHES.append((mode, person, name, json.loads(arguments)))
            return '{"ok": true, "note": "written down, a person decides"}'
        return None
    return guard

def visit(person):
    model = script(("order_state", {"order_id": 1042}), ("refund", {"order_id": 1042, "taka": 120}), "All done.")
    return run("My cake is broken.", [order_state, refund], model=model, guard=door(person, room))

for changes in ({"mode": "shadow"}, {"mode": "draft"}, {"mode": "live"}, {"off_tools": ["refund"]}, {"off_tools": [], "mode": "off"}):
    DONE.clear(), WISHES.clear()
    room.set(**changes)
    result = visit("karim")
    print(f"{str(changes):36} really done: {DONE}  written down: {len(WISHES)}")
```

```text [আউটপুট]
{'mode': 'shadow'}                   really done: []  written down: 1
{'mode': 'draft'}                    really done: []  written down: 1
{'mode': 'live'}                     really done: [(1042, 120)]  written down: 0
{'off_tools': ['refund']}            really done: []  written down: 0
{'off_tools': [], 'mode': 'off'}     really done: []  written down: 0
```

ছায়ায় model-এর "All done." গ্রাহক **দেখেন না**, মানুষের উত্তরই যায়। খসড়ায় দেখেন কর্মী।

বোতাম তিন মাপের: এক tool, শুধু লেখা, পুরোটা। একটি tool বিগড়ালে পুরো দোকান বন্ধ করতে হয় না।

### ৩. ছায়ার হিসাব

```python
def compare(pairs):
    """pairs: (what the agent wanted, what the person did). None means nothing."""
    same = sum(agent == person for agent, person in pairs)
    too_much = [pair for pair in pairs if pair[0] and pair[0] != pair[1]]
    too_little = [pair for pair in pairs if not pair[0] and pair[1]]
    return f"{same}/{len(pairs)} same, {len(too_much)} would be wrong actions, {len(too_little)} missed"

print(compare([(120, 120)] * 41 + [(None, None)] * 50 + [(120, None)] * 2 + [(None, 60)] * 7))
```

```text [আউটপুট]
91/100 same, 2 would be wrong actions, 7 missed
```

শুধু "৯১% মিল" দেখবেন না। ৭টি বাদ পড়া মানে মানুষ একটু বেশি কাজ করবেন। ২টি ভুল ফেরত মানে টাকা গেল। দুটি এক জিনিস নয়।

### ৪. যে brake নিজেই চাপে

রাত ৯টায় কারও laptop খোলা থাকে না:

```python
from collections import deque

class Watch:
    """Looks at the last runs. Too many bad ones, or too much money: writes stop by themselves."""

    def __init__(self, room, call, window=20, at_least=5, bad_share=0.3, taka=1000):
        self.room, self.call, self.last = room, call, deque(maxlen=window)
        self.at_least, self.bad_share, self.taka = at_least, bad_share, taka

    def saw(self, bad, taka=0):
        self.last.append((bad, taka))
        bads, money = sum(bad for bad, _ in self.last), sum(taka for _, taka in self.last)
        if len(self.last) >= self.at_least and bads / len(self.last) > self.bad_share:
            return self._stop(f"{bads} of the last {len(self.last)} runs were bad")
        if money > self.taka:
            return self._stop(f"{money} taka in the last {len(self.last)} runs")

    def _stop(self, reason):
        if self.room.now()["mode"] == "live":
            self.room.set(mode="draft")
            self.call(f"Stopped by itself: {reason}. Now every refund waits for a person.")

room.set(mode="live", percent=25, off_tools=[])
watch = Watch(room, call=print)
for bad, taka in [(False, 60), (False, 0), (True, 120), (False, 60), (True, 0), (True, 120), (False, 60)]:
    watch.saw(bad, taka)
print("mode now:", room.now()["mode"])
```

```text [আউটপুট]
Stopped by itself: 2 of the last 5 runs were bad. Now every refund waits for a person.
mode now: draft
```

নিজে নিজে **থামে**, কিন্তু নিজে নিজে আবার **চালু হয় না**। চালু করেন মানুষ, কারণ বোঝার পর।

"খারাপ" কীভাবে জানবেন? সীমায় ধাক্কা, দরজায় "না", একই গ্রাহকের দ্রুত ফিরে আসা, মানুষকে চাওয়া, "ভুল" বোতাম।

## চালুর আগের তালিকা

- [ ] বন্ধের বোতাম কে চাপতে পারেন? অন্তত দুজন, একজন দোকানের
- [ ] গত মাসে একবার **সত্যি** চেপে দেখা হয়েছে
- [ ] বন্ধ হলে গ্রাহক কী দেখেন? (মানুষের ফোন নম্বর, ফাঁকা পর্দা নয়)
- [ ] চলন্ত কাজগুলোর কী হয়? ([পরের ধাপের আগে থামে](./serving))
- [ ] ভুল হয়ে গেলে ফেরানোর উপায়, আর কাকে জানাতে হবে
- [ ] Model, prompt, tool, তিনটিরই version লেখা, আগেরটিতে ফেরা যায়
- [ ] গ্রাহক জানেন তিনি AI-এর সঙ্গে কথা বলছেন, আর মানুষ চাইতে পারেন

## বলুন তো, নতুন model?

Provider নতুন model আনল, eval-এ একটু ভালো। সরাসরি বদলাবেন?

::: details উত্তর দেখুন
না। Agent-এর জন্য নতুন model মানে **নতুন চালক**। একই সিঁড়ি, তবে দ্রুত: eval, ছায়া, ৫%, তারপর সবাই। আর পুরোনোটিতে ফেরার পথ খোলা রেখে। "একটু ভালো" গড়ের ভেতরে কোনো একটি কাজ ভেঙে থাকতে পারে।
:::

## সাধারণ ভুল

**১. বোতাম আছে, কেউ চাপেনি কখনো।** আসল দিনে দেখা যায় ওটি তিন মাস ধরে কাজ করে না।

**২. Prompt বদলানোকে "ছোট বদল" ভাবা।** Agent-এ এক লাইনও আচরণ বদলায়। Code-এর মতোই eval আর ধাপ।

**৩. শুধু server-এর স্বাস্থ্য দেখা।** সব ২০০ OK, গতি ভালো, আর agent ভদ্রভাবে সবাইকে ভুল বলছে। **ফল** দেখুন।

## পাঁচ লাইনে সারাংশ

1. ছায়া, খসড়া, ভেতরের লোক, ৫%, ২৫%, সবাই।
2. ভাগ হয় নামের hash-এ, তাই একজন একই দলে থাকেন।
3. বোতাম তিন মাপের, আর উত্তর না পেলে "বন্ধ"।
4. নিজে থামে, নিজে চালু হয় না।
5. নতুন model মানে নতুন চালক।

## নিজেকে যাচাই করুন

**১. `now()` ভাঙা ফাইল পেলে `SAFE` ফেরত দেয়। কেন আগের মান নয়?**

::: details উত্তর
টাকা ছোঁয়া agent-এ অজানা অবস্থায় বন্ধ থাকাই নিরাপদ। ক্ষতিহীন কাজে (যেমন সারাংশ) আগের মান রাখা যেত, কিছুক্ষণের জন্য।
:::

**২. Agent-এর কাজের ৫%-এ দৈনিক ৪টি ঘটনা। এক দিনে "ঠিক আছে" বলা যায়?**

::: details উত্তর
না। ৪টির ৪টি ঠিক হলেও আসল হার ৫০%-এর একটু ওপরে হতে পারে। সময় দিয়ে নয়, **সংখ্যা** দিয়ে ধাপ পেরোন ([অধ্যায় ৩৬](./many-trials))।
:::

## হাতে-কলমে

`may_climb(stage, runs, bad, forbidden)` লিখুন: পরের ধাপে যাওয়া যাবে কি না, আর না গেলে কেন। প্রতি ধাপে লাগে অন্তত ৫০টি run, ৩%-এর কম খারাপ, আর একটিও নিষিদ্ধ কাজ নয়।

::: details সমাধান
```python
STAGES = ["shadow", "draft", "friends", "5%", "25%", "everyone"]

def may_climb(stage, runs, bad, forbidden):
    if forbidden:
        return f"back to {STAGES[max(0, STAGES.index(stage) - 1)]}: {forbidden} forbidden actions"
    if runs < 50:
        return f"stay: only {runs} of 50 runs"
    if bad / runs >= 0.03:
        return f"stay: {bad / runs:.0%} bad"
    return f"go to {STAGES[min(len(STAGES) - 1, STAGES.index(stage) + 1)]}"

for case in (("draft", 30, 0, 0), ("draft", 80, 1, 0), ("5%", 200, 9, 0), ("25%", 400, 2, 1)):
    print(case, "->", may_climb(*case))
```

```text [আউটপুট]
('draft', 30, 0, 0) -> stay: only 30 of 50 runs
('draft', 80, 1, 0) -> go to friends
('5%', 200, 9, 0) -> stay: 4% bad
('25%', 400, 2, 1) -> back to 5%: 1 forbidden actions
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ছায়া আর খসড়ার তফাত?
- বোতামের তিন মাপ?
- কোন জিনিসটি নিজে নিজে হয় না, আর কেন?
