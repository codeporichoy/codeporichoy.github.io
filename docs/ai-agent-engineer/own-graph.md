# ২৪. নিজের ছোট graph

> **এই অধ্যায় শেষে পারবেন:** ধাপ, শাখা আর ফেরার পথওয়ালা কাজকে graph হিসেবে আঁকতে, আর ৩০ লাইনে তা চালানোর যন্ত্র বানাতে।
>
> **আগে জানা দরকার:** [পাঁচটি গড়ন](./patterns)

## গল্প দিয়ে শুরু

করিমের refund-এর code: প্রথমে তিনটি `if`, তারপর একটির ভেতরে `while`, তার ভেতরে আরেকটি `if`, কারণ গ্রাহক মাঝপথে ছবি পাঠাতে পারেন। দুই মাস পরে মিতু জিজ্ঞেস করলেন, "ছবি না দিলে কী হয়?" করিম আধ ঘণ্টা code পড়ে বললেন, "মনে হয়..."।

মিতু whiteboard-এ আঁকলেন: পাঁচটি ঘর, সাতটি তীর। এক মিনিটে সবাই দেখলেন, একটি ঘর থেকে **বেরোনোর কোনো তীর নেই**।

## সহজ করে ভাবুন: লুডুর ছক

লুডুতে তিনটি জিনিস: **ঘর** (কোথায় আছেন), **নিয়ম** (এখান থেকে কোথায় যাওয়া যায়), আর **গুটির অবস্থা**। খেলা মাঝপথে থামিয়ে ছবি তুলে রাখলে কাল ঠিক সেখান থেকেই শুরু করা যায়।

- ঘর = **node**: একটি ছোট function
- তীর = **edge**: এরপর কোথায়
- গুটির অবস্থা = **state**: একটি dict

## কোডে দেখি

### ১. যন্ত্রটি

```python [graph.py]
END = "END"

class Graph:
    def __init__(self, start):
        self.start, self.nodes, self.ways = start, {}, {}

    def node(self, name, function, to):
        """to: the next node, or {label: node} together with a node that returns `go` in its update."""
        self.nodes[name], self.ways[name] = function, to if isinstance(to, dict) else {None: to}
        return self

    def check(self):
        """Find broken arrows before anything runs."""
        targets = {target for ways in self.ways.values() for target in ways.values()}
        reached, todo = set(), [self.start]
        while todo:
            name = todo.pop()
            if name in reached or name not in self.ways:
                continue
            reached.add(name)
            todo += self.ways[name].values()
        return {"missing": sorted(targets - set(self.nodes) - {END}), "never reached": sorted(set(self.nodes) - reached), "can end": END in targets}

    def run(self, state, at=None, most_steps=20, on_step=None):
        """Yields nothing, returns (state, where). A node may return {"wait": "..."} to stop here until somebody continues."""
        at = at or self.start
        for _ in range(most_steps):
            if at == END:
                return state, END
            update = dict(self.nodes[at](state) or {})
            go, wait = update.pop("go", None), update.pop("wait", None)
            state = state | update
            if wait:
                return state | {"waiting_for": wait}, at
            if go not in self.ways[at]:
                raise ValueError(f"{at} said '{go}', but knows only {list(self.ways[at])}")
            if on_step:
                on_step(at, state)
            at = self.ways[at][go]
        raise RuntimeError(f"still running after {most_steps} steps, last node: {at}")

    def draw(self):
        lines = [f"  {name} -->{'|' + label + '|' if label else ''} {target}" for name, ways in self.ways.items() for label, target in ways.items()]
        return "flowchart TB\n" + "\n".join(lines)
```

নিয়ম তিনটি: node পায় পুরো state, ফেরায় শুধু **বদলটুকু**, আর কোথায় যাবে তা বলে একটি label দিয়ে, ঘরের নাম দিয়ে নয়।

### ২. Refund আঁকা

```python
from graph import END, Graph

ORDERS = {1042: {"taka": 120, "baked": True}, 1050: {"taka": 900, "baked": True}}

def read(state):
    return {"order": ORDERS.get(state["order_id"])}

def judge(state):
    if state["order"] is None:
        return {"reason": "no such order", "go": "no"}
    if state["why"] != "broken":
        return {"reason": "only broken items", "go": "no"}
    if "photo" not in state:
        return {"go": "need photo"}
    return {"go": "big" if state["order"]["taka"] > 500 else "small"}

def ask_photo(state):
    return {} if "photo" in state else {"wait": "a photo from the guest"}

def ask_rina(state):
    if "rina" not in state:
        return {"wait": "yes or no from Rina"}
    return {"go": state["rina"], "reason": "Rina said no"}

def pay(state):
    return {"paid": state["order"]["taka"]}

def refuse(state):
    return {"answer": f"Sorry, no refund: {state['reason']}."}

refund = (Graph("read")
    .node("read", read, "judge")
    .node("judge", judge, {"no": "refuse", "need photo": "ask_photo", "small": "pay", "big": "ask_rina"})
    .node("ask_photo", ask_photo, "judge")
    .node("ask_rina", ask_rina, {"yes": "pay", "no": "refuse"})
    .node("pay", pay, END)
    .node("refuse", refuse, END))

print(refund.check())
print(refund.draw())
```

```text [আউটপুট]
{'missing': [], 'never reached': [], 'can end': True}
flowchart TB
  read --> judge
  judge -->|no| refuse
  judge -->|need photo| ask_photo
  judge -->|small| pay
  judge -->|big| ask_rina
  ask_photo --> judge
  ask_rina -->|yes| pay
  ask_rina -->|no| refuse
  pay --> END
  refuse --> END
```

`draw()`-এর লেখাটি mermaid। বসালে ছবিটি এমন:

```mermaid
flowchart TB
  read --> judge
  judge -->|no| refuse
  judge -->|need photo| ask_photo
  judge -->|small| pay
  judge -->|big| ask_rina
  ask_photo --> judge
  ask_rina -->|yes| pay
  ask_rina -->|no| refuse
  pay --> END
  refuse --> END
```

ছবি আর code এক জায়গা থেকে, তাই ছবি কখনো পুরোনো হয় না।

### ৩. থামা, আর পরদিন চলা

```python
import json

state, at = refund.run({"order_id": 1050, "why": "broken"})
print("day 1:", at, "waits for", state["waiting_for"])

saved = json.dumps({"state": state, "at": at})          # to a file or a database, the program may die now

loaded = json.loads(saved)
state, at = refund.run(loaded["state"] | {"photo": "cake.jpg"}, at=loaded["at"])
print("day 2:", at, "waits for", state["waiting_for"])
state, at = refund.run(state | {"rina": "yes"}, at=at)
print("day 3:", at, "paid", state["paid"])
```

```text [আউটপুট]
day 1: ask_photo waits for a photo from the guest
day 2: ask_rina waits for yes or no from Rina
day 3: END paid 900
```

তিন দিন, মাঝে program বন্ধ, কিছুই হারায়নি। কারণ state-এ আছে শুধু সাধারণ data, কোনো খোলা সংযোগ বা function নয়।

### ৪. ভাঙা ছবি আগেই ধরা

```python
broken = Graph("a").node("a", lambda state: {}, "b").node("b", lambda state: {}, "a").node("c", lambda state: {}, "d")
print(broken.check())
try:
    broken.run({})
except RuntimeError as problem:
    print(problem)
```

```text [আউটপুট]
{'missing': ['d'], 'never reached': ['c'], 'can end': False}
still running after 20 steps, last node: a
```

`check()` একটি unit test-এ বসান। মিতুর whiteboard এবার নিজেই কথা বলে।

## Model কোথায়?

এই graph-এ model নেই, আর তাতে দোষ নেই। যেখানে ভাষা বুঝতে হবে সেখানে একটি node-এর ভেতরে ঢুকবে: গ্রাহকের লেখা থেকে `why` বের করা। পুরো একটি **agent-ও একটি node** হতে পারে: "কারণ খুঁজে বের করো", তার নিজের সীমাসহ।

## বলুন তো, কী বাদ গেছে?

একটি node-এর তীর: `{"yes": "pay", "no": "refuse"}`। রিনা লিখলেন, "আগে গ্রাহককে phone দাও।"

::: details উত্তর দেখুন
তৃতীয় একটি পথ। আসল মানুষ হ্যাঁ-না-র বাইরে কথা বলেন। `"talk": "call_guest"` জুড়ুন, নয়তো রিনা "no" চাপবেন, আর গ্রাহক ভুল উত্তর পাবেন। Graph আঁকার লাভই এটি: বাদ পড়া পথ চোখে পড়ে।
:::

## সাধারণ ভুল

**১. State-এ সবকিছু।** দশ MB-র ছবি state-এ রাখলে প্রতি ধাপে দশ MB লেখা। ছবি থাকুক storage-এ, state-এ তার নাম।

**২. Node-এর ভেতরে লুকানো পথ।** একটি node-এ পাঁচটি কাজ করলে ছবিটি মিথ্যা বলে। এক node, এক কাজ।

**৩. Prompt-এ পথ লেখা।** "আগে ছবি চাও, তারপর..." লেখা agent একদিন ধাপ বাদ দেবে। যে পথ মানতেই হবে, তা তীর দিয়ে আঁকুন।

## পাঁচ লাইনে সারাংশ

1. ঘর, তীর, অবস্থা।
2. Node ফেরায় বদলটুকু আর একটি label।
3. State সাধারণ data, তাই জমা রেখে পরে চলা যায়।
4. চালানোর আগেই ভাঙা তীর ধরুন।
5. বাধ্যতামূলক পথ code-এ, ভাষা model-এ।

## নিজেকে যাচাই করুন

**১. `pay` শেষ হওয়ার ঠিক পরে, state জমা হওয়ার আগে program মরল। আবার চালালে?**

::: details উত্তর
টাকা দুবার যাবে। Graph জানে না কাজটি হয়েছিল। এই ফাঁকটিই [অধ্যায় ২৬](./durable)-এর বিষয়।
:::

**২. `most_steps` কেন, তীর তো আঁকাই আছে?**

::: details উত্তর
`judge` আর `ask_photo`-র মতো চক্র থাকলে, আর কোনো node ভুলে একই label ফেরালে, অনন্ত ঘোরা। চক্র দরকারি, তাই সীমাও।
:::

## হাতে-কলমে

`on_step` ব্যবহার করে একটি পথের তালিকা জমান, আর তিনটি input দিয়ে দেখুন কোনটি কোন পথে গেল।

::: details সমাধান
```python
def path(**state):
    seen = []
    _, at = refund.run(state, on_step=lambda name, _: seen.append(name))
    return " > ".join([*seen, at])

print(path(order_id=1042, why="broken", photo="a.jpg"))
print(path(order_id=9999, why="broken"))
print(path(order_id=1050, why="broken", photo="a.jpg", rina="no"))
```

```text [আউটপুট]
read > judge > pay > END
read > judge > refuse > END
read > judge > ask_rina > refuse > END
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- লুডুর তিন জিনিস?
- State-এ কী রাখবেন না?
- `check()` কী কী ধরে?
