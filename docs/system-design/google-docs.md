# ৭০. Google Docs: একসাথে একই লাইনে

> **এই অধ্যায় শেষে পারবেন:** একই document-এ অনেকের একসাথে লেখা নকশা করতে, আর OT ও CRDT, দুই উপায়ই ছোট করে লিখতে।
>
> **আগে জানা দরকার:** [Consistency](./consistency), [Clocks](./clocks), [Chat](./chat)

## গল্প দিয়ে শুরু

রিনা আর মিতু একই মেনু লিখছেন, দুই বাড়ি থেকে। পাতায় আছে `cha`। রিনা সামনে বসালেন `1 `, মিতু ঠিক তখনই শেষে বসালেন `!`, অর্থাৎ "৩ নম্বর জায়গায় `!`"।

রিনার পর্দায় এখন `1 cha`। মিতুর খবর এল: "৩ নম্বর জায়গায় `!`"। ফল `1 c!ha`। মিতুর পর্দায় `1 cha!`। দুজন দুই মেনু দেখছেন, আর কেউ জানেন না।

## সহজ করে ভাবুন: লাইনে দাঁড়ানো মানুষ

"লাইনের তৃতীয়জনকে চা দাও" বলার পরে কেউ সামনে ঢুকলে তৃতীয়জন বদলে যায়। দুই উপায়:

- **OT (Operational Transformation):** খবরটি **শুধরে নাও**। "সামনে দুজন ঢুকেছে, তাই তৃতীয় এখন পঞ্চম।"
- **CRDT:** জায়গা দিয়ে নয়, **নাম দিয়ে** বলো। "করিমের পরেরজন"। লাইন যতই বদলাক, করিম করিমই।

**প্রশ্ন করে নেওয়া:** এক document-এ একসাথে ১০০ জনের বেশি নয়; নিজের লেখা সঙ্গে সঙ্গে দেখা যাবে; offline-এ লেখা চলবে; পুরোনো version ফেরানো যাবে।

```mermaid
flowchart LR
  A[রিনা] <-->|WebSocket| S[Document server<br/>এক document এক server]
  B[মিতু] <-->|WebSocket| S
  S --> L[(Operation log)]
  S -->|মাঝে মাঝে| P[(Snapshot)]
```

## কোডে দেখি

### ১. সমস্যাটি ঘটানো

```python
def apply(text, op):
    kind, at, letter = op
    if kind == "insert":
        return text[:at] + letter + text[at:]
    if kind == "delete":
        return text[:at] + text[at + 1:]
    return text

start = "cha"
rina, mitu = ("insert", 0, "1"), ("insert", 3, "!")
print("rina sees:", apply(apply(start, rina), mitu))
print("mitu sees:", apply(apply(start, mitu), rina))
```

```text [আউটপুট]
rina sees: 1ch!a
mitu sees: 1cha!
```

### ২. OT: জায়গা শুধরে নেওয়া

`transform(op, other)` মানে: "`other` আগেই ঘটে গেছে, এখন `op`-এর জায়গা কত?"

```python
def transform(op, other, wins):
    kind, at, letter = op
    o_kind, o_at, _ = other
    if kind == "none" or o_kind == "none":
        return op
    if o_kind == "insert":
        if o_at < at or (o_at == at and (kind == "delete" or not wins)):
            return kind, at + 1, letter
        return op
    if o_at < at:
        return kind, at - 1, letter
    if o_at == at and kind == "delete":
        return "none", 0, ""
    return op

print("rina sees:", apply(apply(start, rina), transform(mitu, rina, wins=False)))
print("mitu sees:", apply(apply(start, mitu), transform(rina, mitu, wins=True)))
```

```text [আউটপুট]
rina sees: 1cha!
mitu sees: 1cha!
```

দুজন এক জায়গায় লিখলে (`o_at == at`) কে আগে, তা ঠিক করে `wins`, যেমন যাঁর id ছোট। **কোনটি তা জরুরি নয়, দুজনের এক উত্তর হওয়াটাই জরুরি।** আর দুজন একই অক্ষর মুছলে একজনেরটি `none` হয়ে যায়, নাহলে পাশের অক্ষরও মুছত।

কত রকম জোড়া হতে পারে? সব চালিয়ে দেখি:

```python
ops = [("insert", i, x) for i in range(4) for x in "XY"] + [("delete", i, "") for i in range(3)]
same = 0
for a in ops:
    for b in ops:
        left = apply(apply("cha", a), transform(b, a, wins=False))
        right = apply(apply("cha", b), transform(a, b, wins=True))
        same += left == right
print(same, "of", len(ops) ** 2, "pairs end the same")
```

```text [আউটপুট]
121 of 121 pairs end the same
```

### ৩. Server-ই ক্রম ঠিক করে

তিনজন, চারজন হলে OT খুব জটিল হয়। Google Docs-এর উপায় সরল করে: একজন server **সবার জন্য একটিই ক্রম** বানায়। প্রতিটি খবরে থাকে "আমি version কত দেখে লিখেছি":

```python
class DocumentServer:
    def __init__(self, text):
        self.text, self.log = text, []

    def submit(self, op, seen):
        for other in self.log[seen:]:
            op = transform(op, other, wins=False)
        self.log.append(op)
        self.text = apply(self.text, op)
        return op, len(self.log)

s = DocumentServer("cha")
print(s.submit(("insert", 0, "1"), seen=0))
print(s.submit(("insert", 3, "!"), seen=0))
print(s.submit(("delete", 1, ""), seen=1))
print(s.text)
```

```text [আউটপুট]
(('insert', 0, '1'), 1)
(('insert', 4, '!'), 2)
(('delete', 1, ''), 3)
1ha!
```

দ্বিতীয়জন version ০ দেখে লিখেছেন, server মাঝের একটি বদল ধরে ৩-কে ৪ করল। তৃতীয়জন version ১ দেখেছেন, তাই শুধু দ্বিতীয়টি ধরা হলো।

**এক document, এক server।** লাখ document লাখ আলাদা জায়গায় ছড়ানো যায়, কিন্তু একটির সব খবর এক জায়গায়। Server মরলে log থেকে অন্য একজন দায়িত্ব নেয় ([lease ও fencing](./distributed-locks))।

### ৪. CRDT: নাম ধরে

প্রতিটি অক্ষরের চিরস্থায়ী নাম (`(সংখ্যা, লেখক)`), আর "কার পরে" কথাটি:

```python
class Doc:
    def __init__(self, user):
        self.user, self.clock = user, 0
        self.letters, self.gone = {}, set()

    def order(self):
        children = {}
        for name, (after, _) in self.letters.items():
            children.setdefault(after, []).append(name)
        out, stack = [], sorted(children.get(None, []))
        while stack:
            name = stack.pop()
            out.append(name)
            stack += sorted(children.get(name, []))
        return out

    def visible(self):
        return [n for n in self.order() if n not in self.gone]

    def text(self):
        return "".join(self.letters[n][1] for n in self.visible())

    def insert(self, at, words):
        after = self.visible()[at - 1] if at else None
        for letter in words:
            self.clock += 1
            name = (self.clock, self.user)
            self.letters[name] = (after, letter)
            after = name

    def delete(self, at):
        self.gone.add(self.visible()[at])

    def merge(self, other):
        self.letters |= other.letters
        self.gone |= other.gone
        self.clock = max(self.clock, other.clock)

a = Doc("rina")
a.insert(0, "cha")
b = Doc("mitu")
b.merge(a)

a.insert(0, "1 ")
b.delete(2)
b.insert(2, "ai and samosa")

a.merge(b); b.merge(a)
print(a.text())
print("same everywhere:", a.text() == b.text())
```

```text [আউটপুট]
1 chai and samosa
same everywhere: True
```

`merge` মানে শুধু দুটি set-এর যোগ। তাই যে ক্রমেই আসুক, যতবারই আসুক, ফল এক ([Part 5-এর G-Counter](./consistency)-এর মতো)। কোনো server ছাড়াই চলে, offline-এ এক সপ্তাহ লিখলেও মেলে।

দাম: মোছা অক্ষরও থেকে যায় (tombstone), প্রতি অক্ষরে বাড়তি নাম। Yjs, Automerge-এর মতো library এগুলো খুব চাপিয়ে রাখে, নিজে বানাবেন না।

### ৫. কোনটি নেবেন

| | OT | CRDT |
| --- | --- | --- |
| মাঝে server | লাগে, ক্রম সে-ই দেয় | না থাকলেও চলে |
| Offline লম্বা | কষ্টকর | স্বাভাবিক |
| বাড়তি জায়গা | কম | বেশি |
| ঠিকঠাক লেখা | কঠিন, অনেক কোনা | কঠিন, তবে library ভালো |
| উদাহরণ | Google Docs | Yjs দিয়ে বানানো editor, নোটের app |

## বাকি অংশ

- **নিজের লেখা সঙ্গে সঙ্গে:** পর্দায় আগে, server-এ পরে। উত্তর এলে শুধরে নেওয়া।
- **Cursor:** অন্যের দাগ কোথায়, তা [presence](./chat), হারালে ক্ষতি নেই, log-এ যায় না। তবে জায়গাটিও transform করতে হয়।
- **ইতিহাস:** log-ই ইতিহাস। কিন্তু ১০ লাখ operation চালিয়ে document খোলা চলে না, তাই প্রতি কয়েকশোতে একটি **snapshot** ([অধ্যায় ৩৬](./event-driven))।
- **অনুমতি:** প্রতিটি operation-এ দেখা, শুধু সংযোগের সময় নয়। মাঝপথে "শুধু দেখা"-য় নামানো হতে পারে।

## বলুন তো, কী হবে?

দুজন offline-এ `cha` শব্দটির পুরোটা মুছে যথাক্রমে `tea` আর `coffee` লিখলেন। CRDT দিয়ে মেলালে দুজনের পর্দায় এক জিনিস দেখা যাবে। সেটি কী?

::: details উত্তর দেখুন
`teacoffee` বা `coffeetea`। দুজনেই দেখেন **একই** জিনিস, কিন্তু কেউ যা চেয়েছিলেন তা নয়। CRDT আর OT কথা দেয় **এক হওয়ার**, অর্থ ঠিক থাকার নয়। তাই editor-এ অন্যের বদল রঙ দিয়ে দেখানো হয়, আর শেষ বিচার মানুষের।
:::

## সাধারণ ভুল

**১. পুরো document প্রতিবার পাঠানো, "শেষেরটি থাকবে"।** একজনের এক পাতা লেখা নীরবে উধাও। বদলটুকু পাঠান।

**২. লেখার সময় document-এ lock।** একজন চা খেতে গেলে সবাই বসে। এক অনুচ্ছেদে lock তবু কিছু app-এ চলে।

**৩. এক document দুই server-এ।** দুটি আলাদা ক্রম তৈরি হবে। Document id ধরে একই server-এ পাঠান।

## পাঁচ লাইনে সারাংশ

1. জায়গার নম্বর নড়ে, তাই অন্ধভাবে চালানো যায় না।
2. OT খবর শুধরে নেয়, server ক্রম দেয়।
3. CRDT নাম ধরে বলে, মেলানো মানে যোগ।
4. Log + snapshot = ইতিহাস আর দ্রুত খোলা।
5. এক হওয়া মানেই অর্থ ঠিক থাকা নয়।

## নিজেকে যাচাই করুন

**১. প্রতি অক্ষরে একটি খবর?**

::: details উত্তর
না, ৫০–২০০ ms জমিয়ে একসাথে। মানুষ তফাত টের পান না, খবর কমে দশ ভাগের এক ভাগ।
:::

**২. ৫ হাজার জন একসাথে দেখলে?**

::: details উত্তর
লেখেন কয়েকজন, দেখেন বাকিরা। দর্শকদের আলাদা, শুধু-পড়া পথে, একটু দেরিতে দিন।
:::

**৩. Undo কেন কঠিন?**

::: details উত্তর
শেষ বদলটি হয়তো অন্যের। Undo মানে **নিজের** শেষ বদলের উল্টোটি, এখনকার অবস্থায় শুধরে নিয়ে, একটি নতুন operation হিসেবে।
:::

## হাতে-কলমে

CRDT-টি পরীক্ষা করুন: তিনজন এলোমেলো লিখবেন আর মুছবেন, তারপর এলোমেলো ক্রমে মেলাবেন। ৩০০ বারে একবারও কি আলাদা হয়?

::: details সমাধান
```python
import random

def trial(seed):
    rng = random.Random(seed)
    docs = [Doc(u) for u in ("rina", "mitu", "karim")]
    for _ in range(12):
        d = rng.choice(docs)
        size = len(d.visible())
        if size and rng.random() < 0.3:
            d.delete(rng.randrange(size))
        else:
            d.insert(rng.randint(0, size), rng.choice("abcdef"))
        if rng.random() < 0.3:
            d.merge(rng.choice(docs))
    pairs = [(x, y) for x in docs for y in docs for _ in range(2)]
    rng.shuffle(pairs)
    for x, y in pairs + pairs:
        x.merge(y)
    return len({d.text() for d in docs}) == 1

print(all(trial(seed) for seed in range(300)))
```

```text [আউটপুট]
True
```

এমন এলোমেলো পরীক্ষাই এই ধরনের code-এর আসল test। হাতে ভাবা তিনটি উদাহরণে bug ধরা পড়ে না।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- OT আর CRDT এক বাক্যে করে?
- Server কেন ক্রম দেয়?
- মোছা অক্ষর কেন রাখতে হয়?
