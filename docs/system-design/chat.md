# ৬৬. Chat: WhatsApp, Messenger

> **এই অধ্যায় শেষে পারবেন:** একটি chat নকশা করতে: কে কোন server-এ জানা, offline মানুষকে পরে দেওয়া, ক্রম ঠিক রাখা, আর ✓✓-এর মানে।
>
> **আগে জানা দরকার:** [Real-time](./realtime), [Unique id](./unique-id), [Idempotency](./idempotency)

## গল্প দিয়ে শুরু

মিতু লিখলেন, "আজ দোকান বন্ধ।" ফোন তখন লিফটে। একটি ধূসর ঘড়ি। লিফট থেকে বেরোতেই এক টিক। রিনার ফোন চার্জে ছিল না, রাতে চালু হতেই মিতুর পর্দায় দুই টিক। সকালে রিনা পড়লেন, টিক নীল।

চারটি চিহ্ন, আর প্রতিটির পেছনে একটি আলাদা ঘটনা। Chat design মানে এই চারটি ঘটনা ঠিকঠাক ঘটানো।

## সহজ করে ভাবুন: ডাকঘর যেখানে সবাই লাইনে দাঁড়িয়ে

সাধারণ website-এ গ্রাহক আসে, নেয়, চলে যায়। Chat-এ সবাই জানালায় **দাঁড়িয়ে থাকে**, কখন চিঠি আসে। কোটি মানুষ মানে কোটি খোলা সংযোগ, আর চিঠি এলে জানতে হয় কে কোন জানালায়।

**মাপ:** ৫ কোটি দৈনিক মানুষ, প্রত্যেকে ৪০টি বার্তা: ~২৩,০০০/s, ভিড়ে তিন গুণ। একসাথে ১ কোটি সংযোগ। এক server-এ ৫০ হাজার ধরলে ২০০টি **gateway**।

```mermaid
sequenceDiagram
  participant M as মিতু
  participant G1 as Gateway ১
  participant C as Chat service
  participant G2 as Gateway ২
  participant R as রিনা
  M->>G1: বার্তা (client id-সহ)
  G1->>C: জমাও
  C->>C: database-এ লেখা, ক্রম নম্বর
  C-->>M: ✓ পেয়েছি
  C->>G2: রিনা এখানে আছেন
  G2->>R: বার্তা
  R-->>M: ✓✓ পৌঁছেছে
  R-->>M: নীল: পড়েছেন
```

## কোডে দেখি

### ১. পুরোটা এক জায়গায়

```python
from collections import defaultdict

class ChatService:
    def __init__(self):
        self.messages = defaultdict(list)
        self.members = {}
        self.where = {}
        self.gateways = {}
        self.sent_ids = {}
        self.delivered = defaultdict(int)
        self.pushes = []

    def connect(self, user, gateway):
        self.where[user] = gateway
        for chat, people in self.members.items():
            if user in people:
                self._deliver(chat, user)

    def disconnect(self, user):
        self.where.pop(user, None)

    def send(self, chat, sender, client_id, text):
        if sender not in self.members[chat]:
            raise PermissionError("not a member")
        if (sender, client_id) in self.sent_ids:
            return self.sent_ids[sender, client_id]
        number = len(self.messages[chat]) + 1
        self.messages[chat].append((number, sender, text))
        self.sent_ids[sender, client_id] = number
        for user in self.members[chat]:
            if user != sender:
                self._deliver(chat, user)
        return number

    def _deliver(self, chat, user):
        gateway = self.where.get(user)
        if gateway is None:
            self.pushes.append((user, chat))
            return
        for message in self.messages[chat][self.delivered[chat, user]:]:
            if message[1] != user:
                self.gateways[gateway].append((user, message))
            self.delivered[chat, user] = message[0]

s = ChatService()
s.gateways = {"g1": [], "g2": []}
s.members["family"] = ["mitu", "rina"]
s.connect("mitu", "g1")

print("number", s.send("family", "mitu", "a1", "the shop is closed"))
print("number", s.send("family", "mitu", "a1", "the shop is closed"), "(the phone tried again)")
print("rina is offline, push to:", s.pushes)
s.connect("rina", "g2")
s.send("family", "rina", "b1", "ok!")
print("g2 ->", s.gateways["g2"])
print("g1 ->", s.gateways["g1"])
```

```text [আউটপুট]
number 1
number 1 (the phone tried again)
rina is offline, push to: [('rina', 'family')]
g2 -> [('rina', (1, 'mitu', 'the shop is closed'))]
g1 -> [('mitu', (2, 'rina', 'ok!'))]
```

এখানে পুরো chat-এর হাড়গোড় আছে:

- **`client_id`:** ফোন নিজে বানায়। লিফটে উত্তর না পেয়ে আবার পাঠালে দুটি বার্তা হয় না।
- **আগে লেখা, পরে পৌঁছানো।** ✓ মানে "server-এর disk-এ আছে"।
- **`where`:** কে কোন gateway-তে। আসলে Redis-এ, মেয়াদসহ।
- **`delivered`:** প্রতি জনের জন্য একটি সংখ্যা, "এই পর্যন্ত পেয়েছে"। ফিরে এলে তার পর থেকে। প্রতি বার্তায় আলাদা "পেয়েছে" লেখা লাগে না।
- Offline হলে APNs/FCM-এ একটি টোকা ([অধ্যায় ৬৪](./notification-service))।

### ২. ক্রম: কার ঘড়ি?

কারও না। ফোনের ঘড়ি ভুল হতে পারে, দুই server-এর ঘড়িও মেলে না। ক্রম দেয় **conversation-এর নিজের counter** (ওপরে `number`)। এক conversation এক shard-এ, তাই counter-টি সস্তা। গোটা পৃথিবীর ক্রম লাগে না, শুধু **এই কথোপকথনের** ক্রম।

ফোনও এই সংখ্যা দিয়ে ফাঁক ধরে:

```python
def receive(have, number):
    if number <= have:
        return have, "duplicate, ignore"
    if number > have + 1:
        return have, f"gap! ask for {have + 1}..{number}"
    return number, "show"

have = 7
for number in (8, 8, 11):
    have, action = receive(have, number)
    print(number, "->", action)
```

```text [আউটপুট]
8 -> show
8 -> duplicate, ignore
11 -> gap! ask for 9..11
```

### ৩. রাখা

```sql
CREATE TABLE messages (
  chat_id  BIGINT,
  number   BIGINT,
  sender   BIGINT,
  body     BYTEA,
  sent_at  TIMESTAMPTZ,
  PRIMARY KEY (chat_id, number)
);
```

সবচেয়ে বেশি যে প্রশ্ন: "এই chat-এর শেষ ৫০টি"। `(chat_id, number)` ধরে সাজানো থাকলে এক টানে। বছরে শত শত TB, শুধু যোগ হয়, তাই Cassandra বা ScyllaDB-র মতো wide-column মানায়, **partition key = `chat_id`**।

"আমার সব chat" দেখাতে আরেকটি ছোট টেবিল: `user_chats(user_id, chat_id, last_number, read_number)`। না-পড়া সংখ্যা = `last_number − read_number`, আলাদা গোনা লাগে না।

### ৪. দলে ৫০০ জন

বার্তা **একবারই** জমে, পৌঁছানো হয় ৫০০ বার। ছোট দলে এটি চলে। লাখ সদস্যের channel-এ [feed-এর বুদ্ধি](./news-feed): সবাইকে ঠেলা নয়, খোলা থাকলে টেনে আনা।

### ৫. অনলাইন, টাইপ করছেন

Presence বদলায় বারবার, আর হারালে ক্ষতি নেই। তাই database নয়, RAM-এ মেয়াদসহ:

```python
class Presence:
    def __init__(self, ttl=45):
        self.last, self.ttl = {}, ttl
    def heartbeat(self, user, now):
        self.last[user] = now
    def online(self, user, now):
        return now - self.last.get(user, -10 ** 9) < self.ttl

p = Presence()
for now in (0, 30, 60):
    p.heartbeat("rina", now)
print([(now, p.online("rina", now)) for now in (70, 100, 110)])
```

```text [আউটপুট]
[(70, True), (100, True), (110, False)]
```

ফোন ৩০ সেকেন্ডে একবার বলে "আছি"। সুড়ঙ্গে ঢুকলে সংযোগ কাটে, কিন্তু ৪৫ সেকেন্ডের মধ্যে ফিরলে কেউ "offline" দেখেন না। খবরটি যায় শুধু যাঁরা **এখন ওই chat খুলে আছেন** তাঁদের কাছে, নাহলে প্রতিটি সুড়ঙ্গে লাখ বার্তা।

## End-to-end encryption

WhatsApp আর Signal-এ server বার্তা **পড়তে পারে না**। প্রতিটি ফোন নিজের চাবি জোড়া বানায়, [public অংশটি](./encryption) server-এ রাখে। মিতুর ফোন রিনার public চাবি দিয়ে তালা লাগায়, খোলে শুধু রিনার ফোন।

Design-এ যা বদলায়:

- **Server-এ search নেই**, খোঁজা হয় ফোনে।
- **নতুন ফোনে পুরোনো বার্তা** আপনাআপনি আসে না, আলাদা তালা দেওয়া backup লাগে।
- দলে প্রতি সদস্যের জন্য আলাদা করে তালা, বা একটি "দলের চাবি" সবাইকে একবার গোপনে দেওয়া। কেউ বেরোলে নতুন চাবি।
- Push-এ লেখা থাকে না, ফোন নিজে এনে খোলে।
- Server তবু জানে **কে কাকে কখন** (metadata)।

নিজে এই প্রোটোকল লিখবেন না। Signal protocol-এর তৈরি library আছে।

## বলুন তো, কী হবে?

রিনার gateway হঠাৎ মারা গেল। `where`-এ এখনো লেখা "রিনা g2-তে"। এই সময় মিতু একটি বার্তা পাঠালেন। বার্তাটি কি হারাল?

::: details উত্তর দেখুন
**না, যদি `delivered` বাড়ানো হয় রিনার ফোনের ack পেয়ে, পাঠানোর সঙ্গে সঙ্গে নয়।** বার্তা database-এ আছে। রিনার ফোন সংযোগ কাটা টের পেয়ে g3-তে জুড়বে, বলবে "আমার কাছে ৭ পর্যন্ত আছে", আর ৮ পাবে। ওপরের ছোট code পাঠিয়েই `delivered` বাড়ায়, সেটি একটি **ইচ্ছাকৃত সরলতা**, হাতে-কলমে সারাবেন।
:::

## সাধারণ ভুল

**১. দুজনের ফোনে সরাসরি সংযোগ।** একজন offline হলেই শেষ। মাঝে server থাকে, যে জমিয়ে রাখে।

**২. সাধারণ load balancer দিয়ে deploy।** Gateway restart মানে ৫০ হাজার ফোন একসাথে ফিরে আসে। ধীরে ধীরে সংযোগ ছাড়ুন, আর ফোন এলোমেলো একটু অপেক্ষা করে ফিরুক (jitter)।

**৩. ছবি WebSocket দিয়ে।** ছবি যায় [blob storage-এ](./blob-search), বার্তায় শুধু ঠিকানা আর চাবি।

## পাঁচ লাইনে সারাংশ

1. ✓ মানে লেখা হয়েছে, ✓✓ মানে ফোন ack দিয়েছে।
2. ক্রম দেয় conversation-এর counter, ঘড়ি নয়।
3. প্রতি জনে একটি সংখ্যা: এই পর্যন্ত পেয়েছে।
4. `client_id` retry-কে নিরাপদ করে।
5. Presence RAM-এ, মেয়াদসহ।

## নিজেকে যাচাই করুন

**১. একজনের ফোন আর laptop দুটিতেই?**

::: details উত্তর
`where` আর `delivered` হবে device ধরে, মানুষ ধরে নয়। নিজের পাঠানো বার্তাও অন্য device-এ যেতে হবে।
:::

**২. "সবার জন্য মুছুন" কীভাবে?**

::: details উত্তর
আরেকটি বার্তা: "৮ নম্বরটি মুছে দাও"। নিজের ক্রম নম্বরসহ, তাই offline ফোনও পরে পায়। তবে ভদ্র app-ই কথা রাখে, screenshot নয়।
:::

**৩. Kafka লাগবে?**

::: details উত্তর
Chat service থেকে gateway-তে পৌঁছাতে pub/sub দরকার, Redis বা NATS-ও চলে। হারালে ক্ষতি নেই, কারণ সত্য database-এ আর ফোন ফাঁক ধরে।
:::

## হাতে-কলমে

`AckChat` লিখুন: `delivered` বাড়ে শুধু `ack(chat, user, number)` ডাকলে। দেখান gateway মরলেও বার্তা আবার আসে।

::: details সমাধান
```python
class AckChat(ChatService):
    def _deliver(self, chat, user):
        gateway = self.where.get(user)
        if gateway is None:
            self.pushes.append((user, chat))
            return
        for message in self.messages[chat][self.delivered[chat, user]:]:
            if message[1] != user:
                self.gateways[gateway].append((user, message))
    def ack(self, chat, user, number):
        self.delivered[chat, user] = max(self.delivered[chat, user], number)

s = AckChat()
s.gateways = {"g1": [], "g2": [], "g3": []}
s.members["family"] = ["mitu", "rina"]
s.connect("rina", "g2")
s.send("family", "mitu", "a1", "one")
s.ack("family", "rina", 1)
s.send("family", "mitu", "a2", "two")
print("lost with g2:", s.gateways.pop("g2")[-1])
s.connect("rina", "g3")
print("again on g3 :", s.gateways["g3"])
```

```text [আউটপুট]
lost with g2: ('rina', (2, 'mitu', 'two'))
again on g3 : [('rina', (2, 'mitu', 'two'))]
```

দাম: ack হারালে একই বার্তা দুবার আসতে পারে। ফোন ক্রম নম্বর দেখে দ্বিতীয়টি ফেলে দেয়। At-least-once + dedup, আবার সেই পুরোনো বন্ধু।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চারটি চিহ্নের চারটি ঘটনা?
- Offline মানুষ ফিরলে কী কী হয়?
- E2EE-তে কী কী feature হারায়?
