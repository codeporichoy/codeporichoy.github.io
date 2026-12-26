# ৩০. Consensus ও Raft: সবাই একমত

> **এই অধ্যায় শেষে পারবেন:** Raft-এর ভোট আর log copy চালিয়ে দেখাতে, আর বলতে কেন বেশির ভাগের সম্মতি split brain আটকায়।
>
> **আগে জানা দরকার:** [Replication](./replication), [Quorum](./consistency)

## গল্প দিয়ে শুরু

রিনা ছুটিতে। পাঁচ কর্মচারীর মধ্যে একজনকে সর্দার হতে হবে, যিনি দাম ঠিক করবেন। ফোন মাঝে মাঝে কাটে। দুজন একসাথে নিজেকে সর্দার ভাবলে এক চায়ের দুই দাম।

নিয়ম হলো: **পাঁচজনের অন্তত তিনজন যাঁকে মানবেন, তিনিই সর্দার।** দুই দলে ভাগ হলেও দুই দলেই তিনজন থাকা অসম্ভব। অঙ্কই পাহারা দেয়।

## সহজ করে ভাবুন: কোথায় লাগে

"একমত হওয়া" মানে কয়েকজন মিলে একটি সিদ্ধান্ত নেওয়া, যা কয়েকজন মরলেও বদলায় না। লাগে যেখানে দুই রকম উত্তর মানেই বিপদ:

- এখন leader কে?
- এই lock কার হাতে?
- Cluster-এ কোন কোন machine আছে?
- Log-এর ৪২ নম্বর ঘরে কী লেখা?

নিজে লিখবেন না। **etcd**, **ZooKeeper**, **Consul** এই কাজই করে, আর Kubernetes-এর সব স্মৃতি থাকে etcd-তে। কিন্তু ভেতরটা জানলে তাদের আচরণ আর অবাক করে না।

```mermaid
stateDiagram-v2
  [*] --> Follower
  Follower --> Candidate: অনেকক্ষণ leader-এর সাড়া নেই
  Candidate --> Leader: বেশির ভাগের ভোট
  Candidate --> Follower: অন্য কেউ জিতেছে
  Leader --> Follower: আরও নতুন term দেখেছে
```

## কোডে দেখি

### ১. ভোট

প্রতিটি নির্বাচনের একটি নম্বর আছে, নাম **term**। এক term-এ একজন একটিই ভোট দেন।

```python
class Node:
    def __init__(self, name):
        self.name, self.term, self.voted_for = name, 0, None
        self.log, self.alive, self.committed = [], True, 0
    def last(self):
        return (self.log[-1][0] if self.log else 0, len(self.log))
    def vote(self, term, candidate, candidate_last):
        if not self.alive or term < self.term:
            return False
        if term > self.term:
            self.term, self.voted_for = term, None
        if self.voted_for in (None, candidate) and candidate_last >= self.last():
            self.voted_for = candidate
            return True
        return False

def elect(candidate, reachable, total):
    candidate.term += 1
    candidate.voted_for = candidate.name
    votes = 1 + sum(n.vote(candidate.term, candidate.name, candidate.last()) for n in reachable if n is not candidate)
    won = votes > total // 2
    print(f"{candidate.name} asks in term {candidate.term}: {votes} of {total} votes ->", "LEADER" if won else "no")
    return won

nodes = [Node(n) for n in "ABCDE"]
A, B, C, D, E = nodes
elect(A, nodes, 5)
```

```text [আউটপুট]
A asks in term 1: 5 of 5 votes -> LEADER
```

### ২. তার কাটলে

পাঁচজন দুই দলে ভাগ, দুজন আর তিনজন। দুই দলই নেতা বাছতে চায়:

```python
trial = [Node(n) for n in "VWXYZ"]
elect(trial[0], trial[:2], 5)
elect(trial[2], trial[2:], 5)
```

```text [আউটপুট]
V asks in term 1: 2 of 5 votes -> no
X asks in term 1: 3 of 5 votes -> LEADER
```

ছোট দল যত চেষ্টাই করুক, নেতা পাবে না। **দুই পাশে একসাথে বেশির ভাগ হয় না**, তাই একই term-এ দুজন leader অসম্ভব।

### ৩. Log: লেখা কখন "পাকা"

এবার আসল পাঁচজনে ফিরি। নেতা A আর B এক পাশে আটকা। অন্য পাশের তিনজন A-র সাড়া না পেয়ে C-কে নতুন নেতা বানাল। দুই নেতাই এখন লিখছেন:

```python
left, right = [A, B], [C, D, E]
elect(C, right, 5)

def append(leader, value, reachable, total):
    leader.log.append((leader.term, value))
    acks = 1
    for n in reachable:
        if n is not leader and n.alive and n.term <= leader.term:
            n.term, n.log = leader.term, list(leader.log)
            acks += 1
    if acks > total // 2:
        leader.committed = len(leader.log)
        return f"{value}: committed ({acks} copies)"
    return f"{value}: NOT committed ({acks} copies)"

print("old leader A:", append(A, "price 11", left, 5))
print("new leader C:", append(C, "price 12", right, 5))
```

```text [আউটপুট]
C asks in term 2: 3 of 5 votes -> LEADER
old leader A: price 11: NOT committed (2 copies)
new leader C: price 12: committed (3 copies)
```

পুরোনো নেতা A এখনো জানে না তার দিন শেষ, লেখা নিচ্ছেও। কিন্তু **পাকা** করতে পারছে না, তাই client-কে কখনো "হয়েছে" বলেনি। (B এখনো A-কেই মানে, তাই দুই copy। তিনটি আর হয় না।)

### ৪. তার জোড়া লাগল

```python
print("A in term", A.term, "| C in term", C.term)
print(append(C, "price 13", nodes, 5))
print({n.name: [v for _, v in n.log] for n in nodes})
```

```text [আউটপুট]
A in term 1 | C in term 2
price 13: committed (5 copies)
{'A': ['price 12', 'price 13'], 'B': ['price 12', 'price 13'], 'C': ['price 12', 'price 13'], 'D': ['price 12', 'price 13'], 'E': ['price 12', 'price 13']}
```

A দেখল তার চেয়ে নতুন term আছে, নেমে গেল, আর তার আধা-লেখা "price 11" মুছে গেল। কেউ ঠকেনি, কারণ কেউ সেটিকে পাকা শোনেনি।

### ৫. পিছিয়ে থাকা কেউ নেতা হতে পারে না

```python
late = Node("F")
late.term = 5
print("F has", len(late.log), "entries, C has", len(C.log))
elect(late, nodes, 6)
```

```text [আউটপুট]
F has 0 entries, C has 2
F asks in term 6: 1 of 6 votes -> no
```

`vote`-এ একটি শর্ত ছিল: "তোমার log আমার চেয়ে পুরোনো হলে ভোট নেই।" পাকা লেখা বেশির ভাগের কাছে আছে, জিততেও বেশির ভাগের ভোট লাগে, তাই **বিজয়ীর কাছে প্রতিটি পাকা লেখা থাকবেই।** Raft-এর নিরাপত্তার পুরো প্রমাণটি এই এক বাক্যে।

(আসল Raft-এ আরও আছে: heartbeat, এলোমেলো অপেক্ষার সময়, আর শুধু হারানো অংশটুকু পাঠানো।)

## কয়টি node, আর দাম কত

```python
for total in (3, 4, 5, 7):
    majority = total // 2 + 1
    print(f"{total} nodes: majority {majority}, survives {total - majority} dead")
```

```text [আউটপুট]
3 nodes: majority 2, survives 1 dead
4 nodes: majority 3, survives 1 dead
5 nodes: majority 3, survives 2 dead
7 nodes: majority 4, survives 3 dead
```

৪-এ লাভ নেই, ৭-এ লেখা ধীর। প্রায় সবাই ৩ বা ৫। আর প্রতিটি লেখায় বেশির ভাগের উত্তর লাগে, তাই consensus-এ রাখুন শুধু **ছোট, জরুরি** জিনিস, গ্রাহকের ছবি নয়।

## বলুন তো, কে জিতবে?

পাঁচ node। Log-এর দৈর্ঘ্য A=৫, B=৫, C=৩, D=৩, E=৩ (একই term)। A আর B মরে গেল। C কি leader হতে পারে? ৪ আর ৫ নম্বর লেখা দুটির কী হলো?

::: details উত্তর দেখুন
পারে, D আর E-র log সমান, তাই তিন ভোট পায়। ৪ আর ৫ শুধু দুজনের কাছে ছিল, অর্থাৎ **কখনো পাকা হয়নি**, client-ও "হয়েছে" শোনেনি। হারালে তাই প্রতিশ্রুতি ভাঙে না।
:::

## সাধারণ ভুল

**১. দুই data center-এ ৩+২ ভাগ করে নিরাপদ ভাবা।** তিনজনের পাশ মরলে বাকি দুজন কিছুই পারে না। তিনটি আলাদা জায়গায় রাখুন (২+২+১)।

**২. নিজে "সহজ" leader election লেখা: ছোট id যার সে-ই নেতা।** তার কাটলে দুই পাশে দুজন সবচেয়ে ছোট। তৈরি জিনিস নিন।

**৩. etcd-তে সব রাখা।** প্রতি লেখায় সবার disk আর network। কয়েক GB-র বেশি নয়, সেকেন্ডে কয়েক হাজারের বেশি নয়।

## পাঁচ লাইনে সারাংশ

1. Consensus = বেশির ভাগের সম্মতি, যা পরে বদলায় না।
2. দুই দলে একসাথে বেশির ভাগ অসম্ভব, তাই split brain নেই।
3. বেশির ভাগের কাছে পৌঁছালে তবেই লেখা পাকা।
4. Log পিছিয়ে থাকলে নেতা হওয়া যায় না।
5. ৩ বা ৫ node, ছোট জরুরি ডেটা, তৈরি software।

## নিজেকে যাচাই করুন

**১. Raft আর Paxos?**

::: details উত্তর
একই সমস্যা। Paxos আগে আর কুখ্যাতভাবে কঠিন। Raft বানানোই হয়েছিল বোঝা সহজ করতে।
:::

**২. Leader মরলে কতক্ষণ বন্ধ?**

::: details উত্তর
নতুন ভোট পর্যন্ত, সাধারণত কয়েকশো ms থেকে কয়েক সেকেন্ড।
:::

**৩. কেউ মিথ্যা বললে?**

::: details উত্তর
Raft ধরে নেয় node মরে, মিথ্যা বলে না। মিথ্যাবাদী থাকলে Byzantine consensus, blockchain-এর জগৎ, অনেক দামি।
:::

## হাতে-কলমে

সবাই একই মুহূর্তে নির্বাচনে দাঁড়ালে ভোট ভাগ হয়ে কেউ জেতে না। এলোমেলো অপেক্ষায় (১৫০–৩০০ ms) কত কমে মাপুন। ধরুন ১৫ ms-এর মধ্যে দুজন দাঁড়ালে ভোট ভাগ।

::: details সমাধান
```python
import random

def split_votes(spread, rounds=10_000, nodes=5):
    rng = random.Random(1)
    bad = 0
    for _ in range(rounds):
        waits = sorted(150 + rng.uniform(0, spread) for _ in range(nodes))
        bad += waits[1] - waits[0] < 15
    return bad / rounds

for spread in (0, 30, 150, 600):
    print(f"spread {spread:3} ms: {split_votes(spread):.0%} split votes")
```

```text [আউটপুট]
spread   0 ms: 100% split votes
spread  30 ms: 97% split votes
spread 150 ms: 41% split votes
spread 600 ms: 12% split votes
```

আবার সেই jitter। আর ভোট ভাগ হলেও ক্ষতি নেই, নতুন term-এ আবার চেষ্টা।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দুই দলে ভাগ হলে দুজন leader হয় না কেন?
- একটি লেখা কখন "পাকা"?
- ৪টি node কেন ৩টির চেয়ে ভালো নয়?
