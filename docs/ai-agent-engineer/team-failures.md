# ৩৩. দলের ভুল ও তার ওষুধ

> **এই অধ্যায় শেষে পারবেন:** একাধিক agent-এর ব্যর্থতা দেখে বলতে দোষ কোথায় (চিরকুটে, মিলে, না যাচাইয়ে), আর সবচেয়ে ছোট বদলটি দিয়ে সারাতে।
>
> **আগে জানা দরকার:** এই Part-এর আগের চারটি অধ্যায়

## গল্প দিয়ে শুরু

করিমের দল ব্যর্থ হলো। পাঁচ agent-এর ২০০ ধাপের log। করিম ভাবলেন, "model-টাই দুর্বল", বড় model নিলেন। আবার ব্যর্থ, তিন গুণ দামে।

মিতু log ধরে পেছন থেকে পড়লেন। দেখলেন, প্রথম চিরকুটেই লেখা ছিল "report বানাও", **কোন মাসের** লেখা ছিল না। পাঁচজনের প্রত্যেকে নিজের মতো একটি মাস ধরে নিয়েছেন। কেউ ভুল করেননি, সবাই মিলে ভুল।

## সহজ করে ভাবুন: নাটকের দল

নাটক ভেস্তে গেলে কারণ তিন জায়গায় থাকে: **চিত্রনাট্যে** (কে কী করবে লেখা নেই), **মঞ্চে** (দুজন একসাথে একই দরজা দিয়ে ঢুকলেন), বা **মহড়ায়** (কেউ শেষ দৃশ্যটি দেখেই নেননি)। অভিনেতা বদলালে তিনটির একটিও সারে না।

| কোথায় | চেনার লক্ষণ | ওষুধ |
| --- | --- | --- |
| **নকশা** | দুজন একই কাজ, একটি কাজ কেউ না | ভূমিকা ও সীমা লেখা |
| **মিল** | তথ্য হারায়, উল্টো বোঝে, বৃত্তে ঘোরে | কাগজের আকার, ঘোরার সীমা |
| **যাচাই** | "শেষ" বলে, শেষ হয়নি | আলাদা, code-এর যাচাই |

## কোডে দেখি

### ১. কাজ ভাগের পরীক্ষা, চালানোর আগে

বেশিরভাগ নকশার ভুল প্রথম টাকা খরচের আগেই ধরা যায়:

```python
def check_split(needed, assigned):
    """needed: the parts of the job. assigned: who -> parts."""
    owners = {}
    for who, parts in assigned.items():
        for part in parts:
            owners.setdefault(part, []).append(who)
    return {"nobody": sorted(set(needed) - set(owners)), "twice": {part: who for part, who in owners.items() if len(who) > 1}, "not asked": sorted(set(owners) - set(needed))}

print(check_split(["prices", "stock", "delivery", "summary"], {"asha": ["prices", "stock"], "bela": ["stock", "history"], "chitra": ["summary"]}))
```

```text [আউটপুট]
{'nobody': ['delivery'], 'twice': {'stock': ['asha', 'bela']}, 'not asked': ['history']}
```

### ২. চিরকুটে ফাঁক

"কোন মাস?" প্রশ্নটি করার আগেই ধরুন। চিরকুট একটি আকার পেলে ফাঁকা ঘর চোখে পড়ে:

```python
from pydantic import BaseModel, Field, ValidationError

class Brief(BaseModel):
    goal: str = Field(min_length=15)
    period: str = Field(pattern=r"^\d{4}-\d{2}$", description="the month, like 2026-12")
    not_my_job: list[str] = Field(min_length=1, description="what the helper must leave alone")
    done_when: str = Field(min_length=10)

for data in ({"goal": "make report"}, {"goal": "Add up the tea sales of the month", "period": "2026-12", "not_my_job": ["cakes"], "done_when": "one number, with the count of rows"}):
    try:
        print("ok:", Brief(**data).period)
    except ValidationError as problem:
        print("cannot send:", [error["loc"][0] for error in problem.errors()])
```

```text [আউটপুট]
cannot send: ['goal', 'period', 'not_my_job', 'done_when']
ok: 2026-12
```

`not_my_job` ঘরটি অদ্ভুত লাগতে পারে, কিন্তু দুজনের একই কাজ করা সবচেয়ে বেশি ঠেকায় এটিই।

### ৩. ভাগ করা কথার খাতা

সবাই যদি একটি জায়গা থেকে **একই সত্য** পড়েন, উল্টো বোঝা কমে। শর্ত: একজনের লেখা আরেকজন না দেখে মুছতে পারবেন না।

```python
class Board:
    """Shared facts. You can change a fact only if you have seen its latest version."""
    def __init__(self):
        self.facts = {}

    def read(self, key):
        return self.facts.get(key, (0, None, None))

    def write(self, key, value, who, seen):
        version, old, owner = self.read(key)
        if version != seen:
            return f"refused: {owner} wrote {old!r} meanwhile, read it first"
        self.facts[key] = (version + 1, value, who)
        return "written"

board = Board()
version, *_ = board.read("month")
print("asha:", board.write("month", "2026-12", "asha", seen=version))
print("bela:", board.write("month", "2026-11", "bela", seen=version))
print("board:", board.read("month"))
```

```text [আউটপুট]
asha: written
bela: refused: asha wrote '2026-12' meanwhile, read it first
board: (1, '2026-12', 'asha')
```

এর নাম optimistic locking, database-এর পুরোনো কৌশল। বেলা এখন জানেন মাস নিয়ে আরেকজন অন্য কথা ভেবেছেন, আর সেটি **এখনই**, report শেষ হওয়ার পরে নয়।

### ৪. প্রথম ভুলটি খোঁজা

২০০ ধাপের log-এ শেষের ভুলগুলো সাধারণত প্রথমটির ফল। প্রতিটি ধাপে একটি সত্য মিলিয়ে দেখলে প্রথমটি বেরোয়:

```python
LOG = [("lead", "report for the shop"), ("asha", "tea 2026-12: 4154"), ("bela", "cakes 2026-11: 790"), ("chitra", "buns 2026-12: 2379"), ("lead", "total 7323")]

def first_break(log, rules):
    for number, (who, text) in enumerate(log):
        for name, holds in rules.items():
            if not holds(who, text):
                return f"step {number}, {who}: {name}"
    return "all fine"

print(first_break(LOG, {"every number names december": lambda who, text: "2026-" not in text or "2026-12" in text}))
print(first_break(LOG, {"the first note names a month": lambda who, text: who != "lead" or "total" in text or "2026" in text}))
```

```text [আউটপুট]
step 2, bela: every number names december
step 0, lead: the first note names a month
```

প্রথম নিয়ম বলে বেলার ভুল। দ্বিতীয়টি আরও পেছনে যায়: ভুল আসলে সর্দারের চিরকুটে। **যেখানে দেখা গেল আর যেখানে জন্মাল, দুটি আলাদা জায়গা।**

## রোগ, আর প্রথমে যা করবেন

| যা দেখছেন | বড় model নেওয়ার আগে |
| --- | --- |
| দুজন একই কাজ করছে | `not_my_job`, `check_split` |
| একজনের জানা তথ্য আরেকজন জানে না | চিরকুটের ঘর, বা ভাগ করা খাতা |
| ঘুরেফিরে একই কথা | হাতবদলের সীমা, তারপর মানুষ |
| একজন ভুল বলল, বাকিরা সায় দিল | স্বাধীনভাবে উত্তর, তারপর তুলনা |
| সবাই বলে শেষ, ফল নেই | একজন যাচাইকারী, যিনি কাজটি করেননি |
| কিছুতেই সারছে না | **একজন agent-এ ফিরে যান**, মাপুন |

## বলুন তো, কেন সবাই ভুল বলল?

তিনজন agent একটি প্রশ্নে "আলোচনা করে" একমত হলো। তিনজনই ভুল। আলাদা করে জিজ্ঞেস করলে দুজন ঠিক বলত।

::: details উত্তর দেখুন
প্রথমজনের আত্মবিশ্বাসী ভুল দেখে বাকিরা টলেছে। মানুষের সভাতেও হয়। আগে প্রত্যেকে **না দেখে** লিখবেন, তারপর মেলানো হবে। আর একমত হওয়াকে প্রমাণ ভাববেন না, একই model হলে ভুলও একই রকম।
:::

## সাধারণ ভুল

**১. আরেকটি agent যোগ করে সারানো।** "ভুল ধরার agent" বসালেন, এখন ছয়জনের ভুল। আগে দেখুন একজন কমালে কী হয়।

**২. শুধু শেষ উত্তর দেখা।** দলের ভুল মাঝখানে জন্মায়। প্রতিটি চিরকুট আর report জমা রাখুন ([trace](./traces))।

**৩. ভূমিকা কথায়, ক্ষমতা সবার সমান।** "তুমি শুধু পড়বে" লেখা, অথচ লেখার tool হাতে। ক্ষমতাটাই সরান।

## পাঁচ লাইনে সারাংশ

1. দলের ভুল তিন জায়গায়: নকশা, মিল, যাচাই।
2. ভাগ আর চিরকুট চালানোর আগেই পরীক্ষা করুন।
3. ভাগ করা খাতায় না দেখে লেখা নয়।
4. প্রথম ভুলটি খুঁজুন, শেষেরটি নয়।
5. সবচেয়ে শক্ত ওষুধ: একজন কমানো।

## নিজেকে যাচাই করুন

**১. যাচাইকারী agent সব পাস করিয়ে দিচ্ছে। কী দেখবেন?**

::: details উত্তর
সে কি কাজটির বর্ণনা পাচ্ছে, না শুধু ফল আর "ঠিক আছে তো?"। তাকে তালিকা, প্রমাণের দাবি আর নিজে চালিয়ে দেখার tool দিন। তারপর ইচ্ছা করে ভুল কাজ দিয়ে দেখুন ধরে কি না।
:::

**২. দলের একটি agent বাদ দিলে ফল একই থাকল। কী করবেন?**

::: details উত্তর
বাদই থাকুক। প্রতিটি agent-এর জন্য এই পরীক্ষাটি করুন: একজন করে সরিয়ে eval চালান। যাঁর অভাব বোঝা যায় না, তাঁর বিলও দরকার নেই।
:::

## হাতে-কলমে

শেষ পরীক্ষাটি code-এ: `drop_one(team, score)` প্রতিটি সদস্য ছাড়া score বের করে, আর বলে কাকে ছাড়া চলে।

::: details সমাধান
```python
def drop_one(team, score, allowed_loss=0.01):
    full = score(team)
    effect = {member: round(full - score([other for other in team if other != member]), 2) for member in team}
    return full, effect, [member for member, loss in effect.items() if loss <= allowed_loss]

WORTH = {"finder": 0.4, "writer": 0.35, "critic": 0.1, "ceo": 0.0}
print(drop_one(list(WORTH), lambda team: round(sum(WORTH[member] for member in team), 2)))
```

```text [আউটপুট]
(0.85, {'finder': 0.4, 'writer': 0.35, 'critic': 0.1, 'ceo': 0.0}, ['ceo'])
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন জায়গা, প্রতিটির একটি লক্ষণ?
- `not_my_job` ঘরটি কেন?
- একমত হওয়া কেন প্রমাণ নয়?
