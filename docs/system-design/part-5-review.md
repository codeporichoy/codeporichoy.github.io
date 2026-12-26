# 🛠 Part 5: Project ও Revision

এবার একটি ছোট **leaderless database** বানাই: পাঁচ node, quorum, মরা node, পিছিয়ে থাকা copy, সব আপনার হাতের মুঠোয়। Dynamo-র মূল ভাবনা দেড়শো লাইনের কমে।

## Project: মরলেও চলে

### ধাপ ১: Node আর version

```python
import hashlib

class Down(Exception):
    pass

class Node:
    def __init__(self, name):
        self.name, self.data, self.up, self.hints = name, {}, True, []
    def put(self, key, version, value):
        if not self.up:
            raise Down(self.name)
        if version > self.data.get(key, ((0, ""), None))[0]:
            self.data[key] = (version, value)
    def get(self, key):
        if not self.up:
            raise Down(self.name)
        return self.data.get(key, ((0, ""), None))
```

Version হলো `(সংখ্যা, কে লিখেছে)`, একটি Lamport সময়। সমান হলে নাম দিয়ে ঠিক হয়, তাই সব node একই সিদ্ধান্তে আসে।

### ধাপ ২: Cluster

```python
class Cluster:
    def __init__(self, names, n=3, w=2, r=2):
        self.nodes = {x: Node(x) for x in names}
        self.n, self.w, self.r = n, w, r

    def owners(self, key):
        score = lambda name: hashlib.md5((name + key).encode()).digest()
        return [self.nodes[x] for x in sorted(self.nodes, key=score)]

    def get(self, key):
        answers = []
        for node in self.owners(key)[:self.n]:
            try:
                answers.append((node, node.get(key)))
            except Down:
                pass
        if len(answers) < self.r:
            raise Down(f"only {len(answers)} answers, need {self.r}")
        version, value = max((a for _, a in answers), key=lambda a: a[0])
        for node, (seen, _) in answers:
            if seen < version:
                node.put(key, version, value)
        return version, value

    def put(self, key, value, writer="app"):
        version = (self.get(key)[0][0] + 1, writer)
        ranked = self.owners(key)
        spare = [x for x in ranked[self.n:] if x.up]
        acks = 0
        for node in ranked[:self.n]:
            try:
                node.put(key, version, value)
                acks += 1
            except Down:
                if spare:
                    spare.pop(0).hints.append((node.name, key, version, value))
        if acks < self.w:
            raise Down(f"only {acks} copies, need {self.w}")
        return version

    def recover(self, name):
        self.nodes[name].up = True
        for helper in self.nodes.values():
            for target, *write in [h for h in helper.hints if h[0] == name]:
                self.nodes[target].put(*write)
            helper.hints = [h for h in helper.hints if h[0] != name]

db = Cluster("ABCDE")
db.put("tea", 10)
home = [n.name for n in db.owners("tea")[:3]]
print("tea lives on", home, "->", db.get("tea"))
```

```text [আউটপুট]
tea lives on ['A', 'E', 'B'] -> ((1, 'app'), 10)
```

`owners` হলো [rendezvous hashing](./consistent-hashing), সাথে পরের দুজন অতিরিক্ত।

### ধাপ ৩: একজন মরল

```python
first = home[0]
db.nodes[first].up = False
db.put("tea", 12)
print("one dead :", db.get("tea"))
print("hints kept for it:", [(n.name, len(n.hints)) for n in db.nodes.values() if n.hints])

db.recover(first)
print(first, "is back and has", db.nodes[first].data["tea"])
```

```text [আউটপুট]
one dead : ((2, 'app'), 12)
hints kept for it: [('D', 1)]
A is back and has ((2, 'app'), 12)
```

মরা node-এর লেখা পাশের একজন টুকে রেখেছিল (**hinted handoff**), ফিরতেই বুঝিয়ে দিল।

### ধাপ ৪: দুজন মরল

```python
for name in home[:2]:
    db.nodes[name].up = False
for action in (lambda: db.get("tea"), lambda: db.put("tea", 15)):
    try:
        action()
    except Down as error:
        print("stopped:", error)
for name in home[:2]:
    db.recover(name)
print("back again:", db.get("tea"))
```

```text [আউটপুট]
stopped: only 1 answers, need 2
stopped: only 1 answers, need 2
back again: ((2, 'app'), 12)
```

তিন copy-র দুজন নেই, quorum হয় না। সে **ভুল উত্তরের বদলে না** বেছেছে। `Cluster(..., w=1, r=1)` করে আবার চালান: এবার চলবে, কিন্তু কী ঝুঁকিতে?

### নিজে বাড়ান

- `w=1, r=1` দিয়ে পুরোনো মান পড়ার একটি উদাহরণ ইচ্ছা করে বানান।
- `value`-র বদলে [G-counter](./consistency) রাখুন, যাতে দুজন একসাথে লিখলেও কিছু না হারায়।
- `recover` না ডেকে শুধু পড়ে পড়ে node সারে কি না দেখুন (read repair)।

## মিশ্র প্রশ্ন

**১. "আমাদের database CA।" কী জিজ্ঞেস করবেন?**

::: details উত্তর
"তার কাটলে কী করে: উত্তর দেয়, না থামে?" যা-ই বলুন, সেটিই আসল উত্তর, C বা A।
:::

**২. N=3, W=2, R=1। সব সময় নতুনটি পাব?**

::: details উত্তর
না, ২ + ১ = ৩, N-এর চেয়ে বড় নয়। যে একজনকে জিজ্ঞেস করলেন তিনিই হয়তো পাননি।
:::

**৩. Server A-র log-এ ঘটনা ১০:০০:০১, B-র log-এ ১০:০০:০০। কোনটি আগে?**

::: details উত্তর
বলা যায় না, ঘড়ি আলাদা। একটি অন্যটির ফল হলে নিশ্চিত হওয়া যেত (request id, Lamport সময়)।
:::

**৪. Raft-এ পুরোনো leader লেখা নিচ্ছে, এ কি বিপদ?**

::: details উত্তর
নিলেও বেশির ভাগের সম্মতি পায় না, তাই পাকা হয় না, "হয়েছে"-ও বলে না। তবে তার কাছ থেকে **পড়লে** পুরোনো দেখাতে পারে, তাই ভালো system পড়ার আগেও নেতৃত্ব যাচাই করে।
:::

**৫. Payment হলো, তারপর অর্ডার service মরে গেল। টাকা কাটা, অর্ডার নেই।**

::: details উত্তর
অর্ডার আগে `pending` লিখুন, outbox দিয়ে payment-এর খবর পাঠান, ব্যর্থ হলে saga-র উল্টো ধাপে refund। আর রাতে দুই খাতা মেলান (reconciliation)।
:::

**৬. (Part 4 থেকে) Cache-এ নেই এমন ভুয়া id-র বন্যা। Bloom filter বসালে কী নিশ্চিত হয়?**

::: details উত্তর
"নেই" বললে সত্যিই নেই, তাই database-এ না গিয়েই ফেরত। প্রায় ১% ভুয়া তবু ঢুকবে, সেটি সহ্য হয়। নতুন আসল id বানানোর সময় filter-এ যোগ করতে ভুলবেন না!
:::

**৭. (Part 2 থেকে) Queue একই খবর দুবার দিল। এটি কি bug?**

::: details উত্তর
না, at-least-once-এর স্বাভাবিক আচরণ। গ্রহীতাকে idempotent করুন।
:::

## রিভিশন

- [ ] কাটা ফোনলাইনের গল্পে CAP বলতে পারি
- [ ] R + W > N কাগজে এঁকে দেখাতে পারি
- [ ] Lamport আর vector clock-এর তফাত জানি
- [ ] Fencing token কেন লাগে বলতে পারি
- [ ] Outbox + idempotent গ্রহীতা আঁকতে পারি

কঠিন পাহাড়টি পেরিয়ে এলেন। এবার [Part 6: Queue, Event ও Big Data](./message-queues)।
