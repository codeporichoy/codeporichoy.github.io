# ৬৮. নিজের DNS server: দশ সেকেন্ডে একবার

> **এই অধ্যায় শেষে পারবেন:** একটি DNS চিঠি byte ধরে ধরে পড়তে, ঘরের নিজস্ব নাম, উপরওয়ালা আর স্মৃতি (cache) সহ একটি ছোট DNS server লিখতে, আর "প্রথমবার খোলে, তারপর আর খোলে না" রোগের কারণ দেখাতে।
>
> **আগে জানা দরকার:** [DNS](./dns-basics), [TTL ও cache](./dns-ttl), [UDP](./udp), [দোকানের রাউটার](./shop-router)

## ঘটনাটি: দশ সেকেন্ডে একবার

আগের অধ্যায়ের রাউটারে DNS-এর কাজ করত `dnsmasq`। রাফি এবার সেটিও নিজে লিখলেন: দোকানের যন্ত্রদের নাম (`printer.shop.internal`), বাইরের নাম হলে কোম্পানির server-কে জিজ্ঞেস, আর একই প্রশ্ন বারবার না করতে উত্তর দশ সেকেন্ড মনে রাখা।

দুপুরে চালু হলো। প্রথম পরীক্ষায় সব নিখুঁত। বিকেলে মিতু বললেন, "Website অদ্ভুত। একবার চট করে খোলে, তারপর refresh দিলে ঘোরে আর ঘোরে। খানিক পরে আবার একবার খোলে।"

রাফি স্মৃতির অংশটি বন্ধ করলেন, রোগ উধাও। চালু করলেন, রোগ হাজির। কিন্তু log বলছে, স্মৃতি থেকে উত্তর যাচ্ছে, সঙ্গে সঙ্গে, আর উত্তরের ঠিকানাটিও **ঠিক**।

ঠিক উত্তর, ঠিক সময়ে, ঠিক মানুষের কাছে। তবু মানুষটি শোনে না। কেন?

## সহজ উপমা: token নম্বর

ব্যাংকের enquiry জানালায় একসাথে অনেকে প্রশ্ন ছোড়েন। তাই প্রত্যেকে প্রশ্নের কাগজে একটি **token নম্বর** লেখেন। উত্তরের কাগজে সেই নম্বর ফেরত না এলে মানুষটি কাগজ নেন না: "এটা আমার নয়।"

নিয়মটি শুধু গোলমাল এড়াতে নয়। বাইরের কেউ যেন ভুয়া উত্তর গুঁজে দিতে না পারে, সেজন্যও। নম্বরটি এলোমেলো, বাইরের কেউ আন্দাজ করতে পারে না।

এখন ভাবুন, জানালার লোকটি আলসেমি করে সকালের একটি উত্তরের কাগজ photocopy করে রাখলেন, আর একই প্রশ্ন এলে সেই copy ধরিয়ে দেন। উত্তর ঠিক। কাগজের কোণে কার নম্বর?

## একটি DNS চিঠির শরীর

DNS চিঠি UDP-তে যায়, আর শরীরটি আশ্চর্য ছোট:

| অংশ | কত বড় | কী |
| --- | --- | --- |
| নম্বর | ২ byte | token। উত্তরে হুবহু ফেরত যায় |
| পতাকা | ২ byte | প্রশ্ন না উত্তর, আমি মালিক কি না, ফল কী (০ ঠিক আছে, ৩ এমন নাম নেই) |
| চারটি গোনা | ৮ byte | কয়টি প্রশ্ন, কয়টি উত্তর, আর বাকি দুই ভাগ |
| প্রশ্ন | নামের সমান | নাম, ধরন (A হলো ১, AAAA হলো ২৮), জাত |
| উত্তর | | নাম, ধরন, জাত, TTL, মাপ, ঠিকানা |

নাম লেখার ঢংটি মজার, ফোঁটা নেই। প্রতিটি টুকরোর আগে তার দৈর্ঘ্য, শেষে শূন্য: `7printer4shop8internal0`।

একটি আসল প্রশ্ন ধরে দেখি:

```bash
lab shop >/dev/null
cat > look.py <<'CODE'
import socket
door = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
door.bind(("192.168.1.1", 53))
letter = door.recv(512)
print("counts  ", [int.from_bytes(letter[i:i + 2]) for i in range(4, 12, 2)])
print("question", letter[12:])
CODE
(on router timeout 5 python3 look.py &); sleep 0.5
on counter dig +noedns +tries=1 +time=1 printer.shop.internal @192.168.1.1 >/dev/null; sleep 0.2
```

```text [আউটপুট]
counts   [1, 0, 0, 0]
question b'\x07printer\x04shop\x08internal\x00\x00\x01\x00\x01'
```

একটি প্রশ্ন, শূন্য উত্তর। আর নামটি যেমন বললাম: `\x07`, মানে সাত, তারপর `printer`। একদম শেষে `\x00\x01\x00\x01`: ধরন ১ (A), জাত ১ (internet)।

## ল্যাবে: ষাট লাইনের server

```python [dns.py]
import socket
import struct
import time

BOOK = {"printer.shop.internal": "192.168.1.20", "camera.shop.internal": "192.168.1.90"}
BOSS = ("198.51.100.53", 53)
KEEP = 10
A = 1
memory = {}

def read_question(letter):
    parts, at = [], 12
    while size := letter[at]:
        parts.append(letter[at + 1:at + 1 + size].decode())
        at += size + 1
    kind = int.from_bytes(letter[at + 1:at + 3])
    return ".".join(parts).lower(), kind, letter[12:at + 5]

def from_book(number, name, kind, question):
    if name not in BOOK:
        return number + struct.pack("!5H", 0x8583, 1, 0, 0, 0) + question
    if kind != A:
        return number + struct.pack("!5H", 0x8580, 1, 0, 0, 0) + question
    record = b"\xc0\x0c" + struct.pack("!HHIH", A, 1, 60, 4) + socket.inet_aton(BOOK[name])
    return number + struct.pack("!5H", 0x8580, 1, 1, 0, 0) + question + record

def from_boss(letter):
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as line:
        line.settimeout(2)
        line.sendto(letter, BOSS)
        return line.recv(1232)

def reply_to(letter):
    name, kind, question = read_question(letter)
    if name.endswith(".internal"):
        return "book  ", name, from_book(letter[:2], name, kind, question)
    if (name, kind) in memory and memory[name, kind][0] > time.time():
        return "memory", name, memory[name, kind][1]
    reply = from_boss(letter)
    memory[name, kind] = (time.time() + KEEP, reply)
    return "boss  ", name, reply

def serve():
    door = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    door.bind(("192.168.1.1", 53))
    while True:
        letter, who = door.recvfrom(512)
        where, name, reply = reply_to(letter)
        print(where, name, flush=True)
        door.sendto(reply, who)

if __name__ == "__main__":
    serve()
```

`read_question` নামটি টুকরো টুকরো তুলে নেয়: দৈর্ঘ্য পড়ো, ততগুলো অক্ষর নাও, শূন্য পেলে থামো।

`from_book`-এ তিনটি আলাদা উত্তর, আর তফাতটি জরুরি:

- খাতায় নামই নেই: ফল `3`, মানে **NXDOMAIN**, "এমন কেউ নেই"।
- নাম আছে, কিন্তু চেয়েছে IPv6-এর ঠিকানা (AAAA): ফল `0`, উত্তর শূন্যটি। মানে "মানুষটি আছে, তবে তার এই জিনিস নেই"।
- নাম আছে, A চেয়েছে: পুরো উত্তর। `\xc0\x0c` মানে "নামটি আবার লিখলাম না, ১২ নম্বর byte-এ দেখো"। DNS এভাবে জায়গা বাঁচায়।

দ্বিতীয় আর তৃতীয়কে গুলিয়ে AAAA-র প্রশ্নে "এমন কেউ নেই" বলা নিজের হাতে লেখা DNS server-এর খুব চেনা ভুল। কেউ কেউ সেটি শুনে পুরো নামটিকেই মৃত ধরে নেয়, আর printer "মাঝে মাঝে" হারায়।

চালাই, আর `counter`-কে বলি এর কাছেই জিজ্ঞেস করতে:

```bash
echo "nameserver 192.168.1.1" > /etc/netns/counter/resolv.conf
(on router python3 dns.py >/tmp/dns.log 2>&1 &); sleep 0.6
on counter dig +short printer.shop.internal
on counter dig scanner.shop.internal | grep -o "status: [A-Z]*"
on counter dig AAAA printer.shop.internal | grep -oE "status: [A-Z]*|ANSWER: [0-9]"
on counter curl -s -m 3 http://rinacafe.example/
```

```text [আউটপুট]
192.168.1.20
status: NXDOMAIN
status: NOERROR
ANSWER: 0
<h1>Rina Cafe</h1>
```

ঘরের নাম, না-থাকা নাম, থাকা নামের না-থাকা জিনিস, আর বাইরের website: চারটিই ঠিক। রাফির দুপুরটি এমনই ছিল।

::: details `.internal` কেন? `.local` নয় কেন?
নিজের বানানো শেষাংশ (`printer.shop`) কাল সত্যিকারের domain হয়ে যেতে পারে, তখন আপনার প্রশ্ন বাইরে চলে যাবে। `.local`-ও নয়, সেটি আরেক ব্যবস্থার (mDNS) দখলে, আর তাতে অদ্ভুত দেরি হয়। `.internal` নামটি ঘরের ভেতরের ব্যবহারের জন্যই আলাদা করে রাখা, কেউ কিনতে পারবে না। নিজের কেনা domain-এর একটি অংশও ভালো: `printer.office.rinacafe.example`।
:::

## রহস্যের সমাধান: photocopy-র কোণে কার নম্বর

এবার বিকেল। একই নাম পরপর দুবার:

```bash
sleep 10.5
on counter dig +tries=1 +time=1 +short rinacafe.example
on counter dig +tries=1 +time=1 rinacafe.example | grep -oE "ID mismatch|no servers could be reached"
tail -n 2 /tmp/dns.log
```

```text [আউটপুট]
198.51.100.80
ID mismatch
no servers could be reached
boss   rinacafe.example
memory rinacafe.example
```

(শুরুর অপেক্ষাটুকু শুধু আগের পরীক্ষার স্মৃতি মুছতে।)

প্রথমবার উত্তর। দ্বিতীয়বার `ID mismatch`: উত্তর এসেছে, কিন্তু তার গায়ে **অন্য প্রশ্নের নম্বর**। `memory`-তে আমরা পুরো চিঠি রেখেছিলাম, প্রথম প্রশ্নের token সহ। দ্বিতীয় প্রশ্নকর্তা নিজের token না দেখে কাগজ ফেলে দিলেন, আর আসল উত্তরের অপেক্ষায় বসে রইলেন।

Browser-এর দিক থেকে দেখতে কেমন?

```bash
sleep 10.5
for i in 1 2; do on counter curl -s -m 4 -o /dev/null -w '%{http_code}\n' http://rinacafe.example/ || echo "gave up"; done
```

```text [আউটপুট]
200
000
gave up
```

`200`, তারপর `000`। একবার খোলে, তারপর ঘোরে। দশ সেকেন্ডে স্মৃতি মুছলে আবার একবার। মিতুর বর্ণনা অক্ষরে অক্ষরে ঠিক ছিল, শুধু কেউ "দশ সেকেন্ড" সংখ্যাটি code-এর `KEEP = 10`-এর সাথে মেলায়নি। **রোগের সময়ের ছন্দ মাপুন। প্রায়ই সংখ্যাটি কোনো সেটিং-এ হুবহু লেখা থাকে।**

ওষুধ: স্মৃতি থেকে দেওয়ার সময় **এবারের** নম্বরটি বসানো। আর বসেই যখন আছি, আরেকটি চুপচাপ মিথ্যাও সারাই। Boss বলেছিল TTL ৩০০। নয় সেকেন্ড পরে আমরা আবার বলছি ৩০০, যেন এইমাত্র জেনেছি। সৎ উত্তর ২৯১:

```python [better.py]
import struct
import time

import dns

def aged(reply, seconds):
    letter = bytearray(reply)
    name, kind, question = dns.read_question(reply)
    at = 12 + len(question)
    for _ in range(int.from_bytes(reply[6:8])):
        while letter[at] and letter[at] < 0xC0:
            at += letter[at] + 1
        at += 2 if letter[at] else 1
        ttl, size = struct.unpack("!IH", letter[at + 4:at + 10])
        letter[at + 4:at + 8] = struct.pack("!I", max(0, ttl - seconds))
        at += 10 + size
    return bytes(letter)

def reply_to(letter):
    name, kind, question = dns.read_question(letter)
    known = dns.memory.get((name, kind))
    if name.endswith(".internal") or not known or known[0] < time.time():
        return old_reply_to(letter)
    age = int(dns.KEEP - (known[0] - time.time()))
    return "memory", name, letter[:2] + aged(known[1], age)[2:]

old_reply_to, dns.reply_to = dns.reply_to, reply_to

if __name__ == "__main__":
    dns.serve()
```

`better.py` পুরোনো server-টিই চালায়, শুধু তার `reply_to`-র জায়গায় নিজেরটি বসিয়ে দেয়:

```bash
pkill -f dns.py; sleep 0.3
(on router python3 better.py >/tmp/dns.log 2>&1 &); sleep 0.6
for i in 1 2 3; do on counter dig rinacafe.example | awk '/^rinacafe/ {ttl = $2} /Query time/ {print "ttl", ttl, ($4 > 5 ? "slow, from the boss" : "at once, from memory")}'; sleep 2; done
```

```text [নমুনা আউটপুট]
ttl 300 slow, from the boss
ttl 298 at once, from memory
ttl 296 at once, from memory
```

প্রথমটি দূর থেকে, পরের দুটি সঙ্গে সঙ্গে, আর TTL সৎভাবে কমছে। `letter[:2] + ...[2:]`: এবারের নম্বর, আগের বাকিটুকু। দুই byte-এর একটি ভুল পুরো দোকানকে দশ সেকেন্ডে একবারের internet দিয়েছিল।

## যা এখনো বাকি, আর কেন আসলটি ব্যবহার করবেন

আমাদের server কাজ করে, কিন্তু আসল `dnsmasq` বা `unbound` যা জানে তার অনেক কিছু জানে না। তালিকাটি নিজেই একটি শিক্ষা:

- **একবারে একজন।** Boss দুই সেকেন্ড চুপ থাকলে পুরো দোকান দুই সেকেন্ড দাঁড়িয়ে। আসলগুলো একসাথে হাজার প্রশ্ন সামলায়। (আর আমাদেরটি তখন মরেই যায়: `timeout` কেউ ধরে না।)
- **শুধু UDP।** উত্তর বড় হলে DNS বলে "TCP-তে এসো"। আমাদের সেই দরজা নেই।
- **স্মৃতির সীমা নেই।** কেউ লাখ লাখ নতুন নাম চাইলে memory ভরে যাবে।
- **ভুয়া উত্তর।** Boss-কে জিজ্ঞেস করার সময় আমরা প্রশ্নকর্তার নম্বরই পাঠাই, আর উত্তর কে পাঠাল দেখি না। আসল resolver নিজের এলোমেলো নম্বর আর এলোমেলো port নেয়, আর উত্তরদাতাকে মেলায়।
- **শুধু ঘরের মানুষের জন্য।** আমরা শুনছি `192.168.1.1`-এ, ভেতরের দিকে। `0.0.0.0`-তে শুনলে বাইরের দুনিয়াও জিজ্ঞেস করতে পারত, আর খোলা resolver দিয়ে [অন্যকে ভিড়ে ডোবানো](./ddos) হয়।

তাই দোকানে `dnsmasq`-ই থাকবে। কিন্তু এখন তার প্রতিটি সেটিং-এর পেছনের কারণ আপনি জানেন।

## বলুন তো, কী হবে?

১. রাফি printer-এর ঠিকানা `BOOK`-এ বদলে server নতুন করে চালালেন। `counter` সঙ্গে সঙ্গে নতুনটি পাবে?

::: details উত্তর
`dig` পাবে, কারণ সে সরাসরি আমাদের জিজ্ঞেস করে। কিন্তু browser বা operating system আগেরটি মনে রেখে থাকলে সর্বোচ্চ ৬০ সেকেন্ড পুরোনোটি চলবে, কারণ আমরা TTL বলেছিলাম ৬০। আমাদের server ভুলেছে, অন্যদের স্মৃতি নয়।
:::

২. `KEEP` বাড়িয়ে ৩৬০০ করলে, আর boss-এর TTL ৩০০ হলে, কোন বিপদ?

::: details উত্তর
পাঁচ মিনিটের কথা এক ঘণ্টা ধরে বলব। Website বাসা বদলালে মালিক ৩০০ দেখে ভাববেন পাঁচ মিনিটেই সবাই জানবে, অথচ আমাদের দোকান এক ঘণ্টা [পুরোনো বাড়িতে](./dns-ttl) কড়া নাড়বে। ঠিক নিয়ম: উত্তরের TTL যত, তার বেশি কখনো নয়।
:::

## সাধারণ ভুল

১. **পুরো চিঠি মনে রাখা, শুধু তথ্যটুকু নয়।** চিঠিতে তথ্যের সাথে এবারের আলাপের জিনিসও থাকে (token, সময়)। HTTP cache-এ একজনের cookie আরেকজনকে দেওয়াও [একই জাতের ভুল](./http-cache)।

২. **"নেই" আর "এই জিনিসটি নেই" এক করা।** NXDOMAIN শুধু তখন, যখন নামটিই নেই।

৩. **দোকানের সব যন্ত্রকে একটিমাত্র হাতে-লেখা server-এর উপর দাঁড় করানো।** DNS মরলে মানুষ বলে "internet নেই"। পরের অধ্যায়গুলোতে আমরা দুটি রাখব।

## পাঁচ লাইনে সারাংশ

- DNS চিঠি: দুই byte নম্বর, পতাকা, চারটি গোনা, প্রশ্ন, উত্তর।
- নম্বর না মিললে উত্তর যত ঠিকই হোক, ফেলে দেওয়া হয়।
- স্মৃতি থেকে দিলে নম্বর নতুন, TTL কমানো।
- নাম নেই মানে NXDOMAIN; নাম আছে জিনিস নেই মানে শূন্য উত্তর।
- রোগের ছন্দ (দশ সেকেন্ড, ত্রিশ সেকেন্ড) সেটিং-এর সংখ্যার দিকে আঙুল তোলে।

## নিজেকে যাচাই করুন

১. একই ঘরের দুটি কম্পিউটার। একটি নাম প্রথমটিতে খোলে, দ্বিতীয়টিতে `ID mismatch`। কোথায় খুঁজবেন?

::: details উত্তর
মাঝের যে জায়গা উত্তর মনে রাখে, সেখানে। প্রথমজনের প্রশ্নে উত্তর বাইরে থেকে এসেছে, দ্বিতীয়জন পেয়েছেন copy। যন্ত্র দুটি নির্দোষ। (অন্য সম্ভাবনা: পথে কেউ ভুয়া উত্তর গুঁজছে। তাই `dig` নম্বর না মিললে চুপচাপ মেনে নেয় না।)
:::

২. `dig` উত্তর দেয়, কিন্তু program বলে "name not found"। দুজন কি একই জনকে জিজ্ঞেস করে?

::: details উত্তর
সব সময় নয়। `dig` পড়ে `/etc/resolv.conf`-এর server, আর সোজা তাকেই জিজ্ঞেস করে। Program যায় operating system-এর পথে: আগে `/etc/hosts`, হয়তো নিজের স্মৃতি, তারপর DNS। Program-এর পথ পরীক্ষা করতে `getent hosts নাম`।
:::

## হাতে-কলমে

`block.py` লিখুন: একটি তালিকার নাম (আর তার ভেতরের সব নাম) চাইলে server বলবে NXDOMAIN, বাকি সব আগের মতো। বিজ্ঞাপন আটকানোর জনপ্রিয় ঘরোয়া server-গুলো ঠিক এভাবেই চলে।

::: details সমাধান
```python [block.py]
import struct

import better
import dns

BLOCKED = {"example"}

def blocked(name):
    parts = name.split(".")
    return any(".".join(parts[i:]) in BLOCKED for i in range(len(parts)))

def reply_to(letter):
    name, kind, question = dns.read_question(letter)
    if blocked(name):
        return "block ", name, letter[:2] + struct.pack("!5H", 0x8183, 1, 0, 0, 0) + question
    return old_reply_to(letter)

old_reply_to, dns.reply_to = dns.reply_to, reply_to
dns.serve()
```

```bash
pkill -f better.py; sleep 0.3
(on router python3 block.py >/tmp/dns.log 2>&1 &); sleep 0.6
on counter dig www.rinacafe.example | grep -o "status: [A-Z]*"
on counter dig +short camera.shop.internal
cat /tmp/dns.log
```

```text [আউটপুট]
status: NXDOMAIN
192.168.1.90
block  www.rinacafe.example
book   camera.shop.internal
```

`BLOCKED`-এ `example` লেখা, তাই `www.rinacafe.example`-ও আটকাল। তুলনাটি ফোঁটা ধরে টুকরো করে, অক্ষর ধরে নয়: নইলে `example` আটকাতে গিয়ে `notexample`-ও আটকাত।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- DNS চিঠির প্রথম দুই byte কী, আর কেন এলোমেলো?
- Photocopy-র দুটি ভুল, দুটি ওষুধ।
- NXDOMAIN আর শূন্য উত্তরের তফাত।
- খোলা resolver কার ক্ষতি করে?

---

**পরের অধ্যায়:** [কোম্পানির network: আগে কাগজে](./company-plan)
