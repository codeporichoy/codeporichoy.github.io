# ৬৬. নিজের রাউটার: আশি লাইনে

> **এই অধ্যায় শেষে পারবেন:** একটি রাউটার প্রতিটি চিঠিতে ঠিক কোন পাঁচটি কাজ করে তা নিজের লেখা code-এ দেখাতে, "চিঠি পৌঁছায়, তবু কেউ সাড়া দেয় না" রোগে checksum পড়তে, আর kernel-এর তৈরি রাউটার কেন এত দ্রুত তা মেপে বলতে।
>
> **আগে জানা দরকার:** [ARP](./mac-addressing), [খামের ভেতর খাম](./tcp-ip-model), [Routing](./routing-basics). একটু [Python](/python/)

## ঘটনাটি: পৌঁছায়, তবু পৌঁছায় না

আটটি Part ধরে রাউটার ছিল একটি বাক্স, যার ভেতরে কী হয় আমরা বাইরে থেকে আন্দাজ করেছি। এক ছুটির রাতে রাফির জেদ চাপল: "আমি নিজে একটা লিখব।"

তুহিন হেসে বললেন, "লেখো। রাউটারের কাজ তো মোটে পাঁচটা।"

মাঝরাতে রাফির program দাঁড়াল। এক ঘরের কম্পিউটার থেকে `ping` ছাড়া হলো অন্য ঘরে। রাফির পর্দায় লেখা উঠছে: চিঠি এল, পথ পেলাম, পাঠালাম। ওপারের যন্ত্রে `tcpdump` বসিয়ে দেখা গেল, চিঠি সত্যিই **পৌঁছাচ্ছে**। ঠিকানা ঠিক, ভেতরের লেখা ঠিক।

অথচ ওপারের যন্ত্র একটি উত্তরও দেয় না। কোনো error নেই, কোনো অভিযোগ নেই। যেন চিঠি পড়েই ছিঁড়ে ফেলে দিচ্ছে।

"আমার রাউটার তো সব ঠিক করছে!" রাফি message পাঠালেন।

তুহিনের উত্তর এল এক লাইনে: "চারটা কাজ করছ। পাঁচ নম্বরটা কী ছিল?"

## সহজ উপমা: ডাকঘরের বাছাই টেবিল

একটি বড় ডাকঘরের বাছাই টেবিলে একজন কর্মী বসে আছেন। প্রতিটি খামে তাঁর কাজ:

1. **বাইরের খাম খোলা।** Van থেকে নামানোর জন্য যে মোড়ক, সেটি তাঁর নাম লেখা কি না দেখা, তারপর ফেলে দেওয়া। (Ethernet-এর খাম, MAC ঠিকানা।)
2. **গায়ের ঘর থেকে এক কাটা।** খামে লেখা আছে "আর কতবার হাত বদল হতে পারব"। এক কমিয়ে লেখা, শূন্য হলে ফেলে দেওয়া। (TTL।)
3. **খাতা দেখা।** এই ঠিকানা কোন van-এ যাবে? (Routing table।)
4. **পরের হাতের নাম জানা, আর নতুন মোড়ক পরানো।** (ARP, আর নতুন Ethernet খাম।)
5. **যোগফল নতুন করে লেখা।** খামের কোণে একটি ছোট সংখ্যা থাকে: গায়ের সব সংখ্যার যোগফল। পথে ভিজে কোনো অক্ষর বদলে গেলে যোগফল মিলবে না, আর যে পাবে সে খাম ফেলে দেবে।

পাঁচ নম্বরটি ভোলা সহজ, কারণ সেটির কথা মনে পড়ে শুধু যখন কিছু বদলানো হয়। আর দুই নম্বর কাজে আমরা একটি সংখ্যা **বদলেছি**।

রহস্যের উত্তর হয়তো ধরে ফেলেছেন। তবু প্রমাণ করব, কারণ আসল জীবনে এই রোগের চেহারা চিনতে হয় বাইরে থেকে।

## ল্যাবে: যে বাক্স কিছুই করে না

```bash
lab bench
ip -n box -br link | grep -v "^lo" | cut -d@ -f1 | sort
on counter ping -c 1 -W 1 10.9.0.80 | grep -o "[0-9]* received"
```

```text [আউটপুট]
counter 192.168.1.10 --- [lan] box [far] --- server 10.9.0.80
The box has two cards, no address, and forwards nothing. The router is for you to write.
far
lan
0 received
```

`box` যন্ত্রটির দুটি card, একটিও ঠিকানা নেই, আর তার kernel-কে বলা আছে কোনো চিঠি এগিয়ে না দিতে। এই বাক্সে যা ঘটবে, সবটুকু আমাদের লেখা।

সাধারণ program চিঠির ভেতরটুকু পায়, খাম খোলে kernel। আমাদের চাই পুরো খাম, যেমন তারে আসে। তার জন্য Linux-এ একটি বিশেষ দরজা আছে, `AF_PACKET`। `tcpdump`-ও এই দরজা দিয়েই শোনে।

প্রথম file: একটি card, আর তার প্রতিবেশীদের খাতা।

```python [cards.py]
import ipaddress
import socket
import struct

ARP, IP = 0x0806, 0x0800

class Card:
    def __init__(self, name, address):
        self.name, self.ip = name, ipaddress.ip_address(address)
        self.line = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.htons(3))
        self.line.bind((name, 0))
        self.mac = self.line.getsockname()[4]
        self.neighbours, self.waiting = {}, {}

    def send(self, to, kind, body):
        self.line.send(to + self.mac + struct.pack("!H", kind) + body)

    def arp(self, what, mac, ip):
        body = struct.pack("!HHBBH6s4s6s4s", 1, IP, 6, 4, what, self.mac, self.ip.packed, mac, ip.packed)
        self.send(mac if any(mac) else b"\xff" * 6, ARP, body)

    def hear_arp(self, body):
        what, mac, ip, _, wanted = struct.unpack("!6xH6s4s6s4s", body[:28])
        ip = ipaddress.ip_address(ip)
        self.neighbours[ip] = mac
        if what == 1 and wanted == self.ip.packed:
            self.arp(2, mac, ip)
        for letter in self.waiting.pop(ip, []):
            self.send(mac, IP, letter)

    def deliver(self, hop, letter):
        if hop in self.neighbours:
            self.send(self.neighbours[hop], IP, letter)
        else:
            self.waiting.setdefault(hop, []).append(letter)
            self.arp(1, bytes(6), hop)
```

`struct.pack("!H", ...)` মানে "সংখ্যাটিকে দুই byte-এ লেখো, network যে ক্রমে পড়ে সেই ক্রমে"। `H` দুই byte, `B` এক byte, `6s` ছয় byte যেমন আছে তেমন।

চারটি কাজ আলাদা করে দেখুন:

- `send`: নতুন মোড়ক। প্রথমে প্রাপকের MAC, তারপর নিজেরটি, তারপর ভেতরে কী (ARP না IP), তারপর জিনিসটি। একটি Ethernet খাম সত্যিই এটুকুই।
- `arp`: "কে এই ঠিকানা?" (`1`) বা "আমি" (`2`) লেখা।
- `hear_arp`: কেউ কিছু বললে তার ঠিকানা আর MAC খাতায় তোলা। আমাকে খুঁজলে উত্তর দেওয়া। আর কেউ অপেক্ষায় থাকলে তাকে ছেড়ে দেওয়া।
- `deliver`: MAC জানা থাকলে সঙ্গে সঙ্গে পাঠানো। না থাকলে চিঠিটি `waiting`-এ রেখে আগে প্রশ্ন করা। আসল kernel-ও ঠিক এটিই করে, তাই নতুন কারও কাছে প্রথম `ping`-টি প্রায়ই একটু ধীর।

দ্বিতীয় file: রাউটারের খাতা, আর মূল চাকা।

```python [router.py]
import ipaddress
import select
import socket

from cards import ARP, IP, Card
from forward import forward

cards = {"lan": Card("lan", "192.168.1.1"), "far": Card("far", "10.9.0.1")}
BOOK = [
    ("192.168.1.0/24", "lan", None),
    ("10.9.0.0/24", "far", None),
    ("10.0.0.0/8", "far", "10.9.0.80"),
]
book = sorted(((ipaddress.ip_network(net), cards[card], via) for net, card, via in BOOK), key=lambda line: -line[0].prefixlen)

def route(address):
    address = ipaddress.ip_address(address)
    for net, card, via in book:
        if address in net:
            return card, ipaddress.ip_address(via) if via else address
    return None, None

print("ready", flush=True)
while True:
    for line in select.select([card.line for card in cards.values()], [], [])[0]:
        frame, info = line.recvfrom(2000)
        card = next(c for c in cards.values() if c.line is line)
        if info[2] == socket.PACKET_OUTGOING:
            continue
        kind, body = int.from_bytes(frame[12:14]), frame[14:]
        if kind == ARP:
            card.hear_arp(body)
        elif kind == IP and frame[:6] == card.mac:
            size = int.from_bytes(body[2:4])
            forward(body[:size], route)
```

`route`-এর দিকে তাকান। খাতাটি আগেই সাজানো, **সবচেয়ে নির্দিষ্ট লাইনটি উপরে** (`-prefixlen`)। তাই প্রথম যে লাইন মেলে, সেটিই জেতে। [Routing-এর অধ্যায়ের](./routing-basics) longest prefix match, এক লাইনের `sorted`-এ। ফেরত আসে দুটি জিনিস: কোন card, আর **পরের হাত**। `via` লেখা থাকলে পরের হাত সেই রাউটার, না থাকলে গন্তব্য নিজেই, একই ঘরে।

মূল চাকায় `select` দুটি card-এ একসাথে কান পাতে। `frame[:6] == card.mac` হলো এক নম্বর কাজ: মোড়কে আমার নাম না থাকলে হাত দেব না। `PACKET_OUTGOING` বাদ দেওয়া হয়, কারণ এই দরজায় নিজের পাঠানো চিঠিও ফিরে শোনা যায়।

আর তৃতীয় file, রাফির মাঝরাতের লেখা:

```python [forward.py]
def forward(letter, route):
    letter = bytearray(letter)
    source, target = letter[12:16], letter[16:20]
    if letter[8] <= 1:
        print("too old", flush=True)
        return
    letter[8] -= 1
    card, hop = route(bytes(target))
    if card is None:
        print("no road", flush=True)
        return
    card.deliver(hop, bytes(letter))
```

IP খামের নবম ঘর (`letter[8]`, গোনা শূন্য থেকে) TTL, ১২ থেকে ১৫ প্রেরক, ১৬ থেকে ১৯ প্রাপক। চালাই:

```bash
(on box python3 router.py >/tmp/router.log 2>&1 &); sleep 1
on counter ping -c 2 -W 1 10.9.0.80 | grep -o "[0-9]* received"
cat /tmp/router.log
```

```text [আউটপুট]
0 received
ready
```

শূন্য। আর রাউটার কিছু ফেলেও দেয়নি, ফেললে লিখত।

## রহস্যের সমাধান: কোণের ছোট সংখ্যাটি

চিঠি **শেষ কোথায় দেখা গেছে**, সেটিই প্রথম প্রশ্ন। ওপারের card-এ কান পাতি, এবার `-v` দিয়ে, যেন `tcpdump` খামের গা-ও পড়ে:

```bash
spy server eth0 "-v icmp" on counter ping -c 1 -W 1 10.9.0.80 | grep -oE "ttl [0-9]+|bad cksum|ICMP echo re[a-z]+"
on server nstat -az IpInHdrErrors | awk '/Ip/ {print $1, ($2 > 0 ? "more than zero" : "zero")}'
```

```text [আউটপুট]
ttl 63
bad cksum
ICMP echo request
IpInHdrErrors more than zero
```

দুটি সাক্ষী, একই কথা:

1. `bad cksum`: খামের গায়ের যোগফল মেলে না।
2. `IpInHdrErrors`: ওপারের kernel গুনছে, "এতগুলো চিঠির খামেই গোলমাল ছিল, ফেলে দিয়েছি।" এই গোনা চুপচাপ হয়, কোনো program জানতে পারে না।

`tcpdump` চিঠি দেখায় card-এর মুখে, kernel যাচাই করে **তার পরে**। তাই "tcpdump-এ দেখা যায়" মানে "যন্ত্রটি নিয়েছে" নয়। এই একটি বাক্য আপনার বহু রাত বাঁচাবে।

কেন মিলছে না, এখন স্পষ্ট। TTL ছিল ৬৪, আমরা লিখেছি ৬৩। কোণের যোগফল রয়ে গেছে ৬৪-এর সময়কার। পাঁচ নম্বর কাজ বাকি ছিল।

যোগফলের নিয়মটি ১৯৮০-এর দশকের, আর এত সরল যে মুখে বলা যায়: খামের গায়ের বিশ byte-কে দুই byte করে দশটি সংখ্যা ভাবুন। যোগ করুন। যোগফল দুই byte ছাড়িয়ে গেলে উপচানো অংশ আবার নিচে যোগ করুন। শেষে সব ০-কে ১ আর ১-কে ০ করুন। হিসাবের সময় যোগফলের নিজের ঘরটি শূন্য থাকে।

```python [forward.py]
import struct

def checksum(data):
    total = sum(struct.unpack(f"!{len(data) // 2}H", data))
    while total > 0xFFFF:
        total = (total & 0xFFFF) + (total >> 16)
    return struct.pack("!H", ~total & 0xFFFF)

def forward(letter, route):
    letter = bytearray(letter)
    source, target = letter[12:16], letter[16:20]
    if letter[8] <= 1:
        print("too old", flush=True)
        return
    letter[8] -= 1
    letter[10:12] = b"\0\0"
    letter[10:12] = checksum(letter[:20])
    card, hop = route(bytes(target))
    if card is None:
        print("no road", flush=True)
        return
    card.deliver(hop, bytes(letter))
```

```bash
pkill -f router.py; sleep 0.3
(on box python3 router.py >/tmp/router.log 2>&1 &); sleep 1
on counter ping -c 2 -W 1 10.9.0.80 | grep -o "[0-9]* received"
on counter curl -s -m 3 http://10.9.0.80/
```

```text [আউটপুট]
2 received
hello from the other room
```

আশি লাইনের মতো Python, আর একটি website এক ঘর থেকে অন্য ঘরে খুলল। TCP-র handshake, HTTP, সব গেল, অথচ আমাদের code এই দুটির নামও জানে না। **রাউটার শুধু বাইরের খাম পড়ে।** ভেতরে কী আছে তা দুই প্রান্তের ব্যাপার, আর এই অজ্ঞতার জন্যই internet নতুন জিনিস (HTTP/3, WireGuard) পুরোনো রাউটারের উপর দিয়ে চালাতে পারে।

::: details IPv6-এর খামে এই যোগফল নেই। কেন?
কারণ প্রতিটি রাউটারকে প্রতিটি চিঠিতে এই হিসাব নতুন করে করতে হয়, শুধু TTL বদলেছে বলে। IPv6-এর নকশাকাররা দেখলেন, তারের নিজের যোগফল (Ethernet-এর শেষে) আর ভেতরের চিঠির যোগফল (TCP, UDP) তো আছেই। মাঝেরটি বাদ। রাফির এই ভুলটি IPv6-এ করাই যেত না।
:::

## কত দ্রুত, আর কেন kernel বেশি দ্রুত

একই বাক্সে দুই রাউটারের দৌড়। প্রথমে আমাদেরটি, তারপর তাকে থামিয়ে kernel-কে সেই একই কাজ:

```bash
(on server iperf3 -s -D >/dev/null 2>&1); sleep 0.5
speed() { on counter iperf3 -c 10.9.0.80 -t 3 -f m | awk '/receiver/ {print $7, $8}'; }
echo "ours:   $(speed)"
pkill -f router.py; sleep 0.3
ip -n box addr add 192.168.1.1/24 dev lan; ip -n box addr add 10.9.0.1/24 dev far
on box sysctl -qw net.ipv4.conf.all.arp_ignore=0 net.ipv4.ip_forward=1
echo "kernel: $(speed)"
```

```text [নমুনা আউটপুট]
ours:   439 Mbits/sec
kernel: 4968 Mbits/sec
```

আমাদেরটি মোটেই লজ্জার নয়, বেশির ভাগ দোকানের internet লাইনের চেয়ে দ্রুত। তবু kernel অনেক এগিয়ে। কারণ আমাদের প্রতিটি চিঠি kernel থেকে program-এ ওঠে, আবার program থেকে kernel-এ নামে: দুবার সীমানা পেরোনো, দুবার নকল করা। Kernel-এর নিজের রাউটার সীমানা পেরোয়ই না। আর [eBPF-এর](./ebpf) XDP আরও এক ধাপ আগে, card-এর মুখেই, কাজ সেরে ফেলে। কোম্পানির বড় রাউটারে তো এই পাঁচটি কাজ করে বিশেষ chip, software নয়।

শেষ দুই লাইন খেয়াল করুন: `ip addr add` আর `ip_forward=1`। আমাদের আশি লাইনের কাজ kernel-কে দিয়ে করাতে এই দুটি লাইনই লাগে। **পরের অধ্যায়ে সেই পথেই দোকানের আসল রাউটার বানাব।**

## বলুন তো, কী হবে?

১. `letter[8] -= 1` লাইনটি (আর যোগফলের দুই লাইন) মুছে দিলে `ping` চলবে?

::: details উত্তর
চলবে! কিছু বদলানো হয়নি, তাই পুরোনো যোগফল ঠিকই আছে। দুই ঘরের মাঝে কেউ তফাত টেরও পাবে না। বিপদ সেদিন, যেদিন দুটি রাউটার ভুল করে একে অপরকে পথ দেখাবে। TTL না কমলে সেই চিঠি **চিরকাল** ঘুরবে, আর প্রতিটি নতুন চিঠি ভিড় বাড়াবে। TTL হলো সেই দুর্ঘটনার বিমা।
:::

২. `10.20.0.5`-এ চিঠি এলে এই রাউটার কোন লাইন বাছবে, আর কার MAC খুঁজবে?

::: details উত্তর
`10.0.0.0/8` লাইনটি, কারণ `10.9.0.0/24`-এ এই ঠিকানা পড়ে না। `via` লেখা `10.9.0.80`, তাই ARP-এ খোঁজা হবে **`10.9.0.80`-কে**, `10.20.0.5`-কে নয়। IP খামে প্রাপক কিন্তু `10.20.0.5`-ই থাকবে। পরের হাত বদলায় মোড়কে, গন্তব্য থাকে চিঠিতে।
:::

## সাধারণ ভুল

১. **"tcpdump-এ দেখেছি, তাই যন্ত্রটি পেয়েছে" ধরা।** Card দেখেছে, এটুকুই প্রমাণ। তারপরেও যোগফল, firewall, আর শোনার মতো program, তিনটি জায়গায় মরতে পারে। `nstat -az` দেখুন।

২. **নিজের পাঠানো চিঠিতে `bad cksum` দেখে ভয় পাওয়া।** আসল কম্পিউটারে যোগফল অনেক সময় card নিজে লেখে, `tcpdump`-এর **পরে** (checksum offload)। তাই পাঠানোর দিকে `bad` স্বাভাবিক। প্রমাণ নিন **যে পাচ্ছে** তার দিকে। আমাদের ল্যাবে এই offload বন্ধ রাখা।

৩. **এই program সত্যিকারের দোকানে বসানো।** এতে firewall নেই, NAT নেই, আর `waiting`-এর কোনো সীমা নেই: ভুয়া ঠিকানায় চিঠি পাঠিয়ে কেউ memory ভরে দিতে পারে। এটি শেখার যন্ত্র।

## পাঁচ লাইনে সারাংশ

- রাউটারের পাঁচ কাজ: মোড়ক খোলা, TTL কমানো, খাতা দেখা, যোগফল লেখা, নতুন মোড়ক।
- TTL বদলালে যোগফলও বদলাতে হয়, নইলে ওপারের kernel চুপচাপ ফেলে দেয়।
- `tcpdump` দেখে card-এর মুখে, যাচাই হয় তার পরে।
- খাতা সবচেয়ে নির্দিষ্ট লাইন আগে পড়ে, ARP খোঁজে পরের হাতকে।
- রাউটার ভেতরের চিঠি পড়ে না, তাই নতুন protocol-ও তার উপর দিয়ে চলে।

## নিজেকে যাচাই করুন

১. প্রথম `ping`-এর সময় ২.১ ms, পরেরগুলো ০.৪ ms। আমাদের code-এর কোন অংশ এর জন্য দায়ী?

::: details উত্তর
`deliver`-এর `else`। প্রথমবার পরের হাতের MAC অজানা, তাই চিঠিটি `waiting`-এ বসে থাকে আর আগে ARP-এর প্রশ্ন-উত্তর হয়। দ্বিতীয়বার খাতায় নাম আছে।
:::

২. রাউটারের দুই পাশের তারে একই চিঠি ধরলেন। কোন ঘরগুলো বদলেছে, কোনগুলো বদলায়নি?

::: details উত্তর
বদলেছে: দুটি MAC, TTL, IP-র যোগফল। বদলায়নি: দুটি IP ঠিকানা, port, ভেতরের সব। IP ঠিকানাও বদলালে বুঝবেন মাঝে [NAT](./nat) আছে।
:::

## হাতে-কলমে

`traceroute` চালালে আমাদের রাউটার নিজের নাম বলে না, শুধু `*`। কারণ বুড়ো চিঠি ফেলে দিয়ে সে চুপ থাকে। আসল রাউটার প্রেরককে লেখে "তোমার চিঠি আমার হাতে মরেছে" (ICMP, ধরন ১১)। সেটুকু যোগ করুন। সূত্র: নতুন খামের ভেতরে থাকে আট byte-এর ICMP মাথা, তারপর মরা চিঠির প্রথম ২৮ byte।

::: details সমাধান
```python [forward.py]
import struct

def checksum(data):
    total = sum(struct.unpack(f"!{len(data) // 2}H", data))
    while total > 0xFFFF:
        total = (total & 0xFFFF) + (total >> 16)
    return struct.pack("!H", ~total & 0xFFFF)

def too_old(letter, route):
    source = bytes(letter[12:16])
    card, hop = route(source)
    if card is None:
        return
    news = b"\x0b\0\0\0\0\0\0\0" + bytes(letter[:28])
    news = news[:2] + checksum(news) + news[4:]
    head = struct.pack("!BBHHHBBH4s4s", 0x45, 0, 20 + len(news), 0, 0, 64, 1, 0, card.ip.packed, source)
    head = head[:10] + checksum(head) + head[12:]
    card.deliver(hop, head + news)

def forward(letter, route):
    letter = bytearray(letter)
    if letter[8] <= 1:
        too_old(letter, route)
        return
    letter[8] -= 1
    letter[10:12] = b"\0\0"
    letter[10:12] = checksum(letter[:20])
    card, hop = route(bytes(letter[16:20]))
    if card is not None:
        card.deliver(hop, bytes(letter))
```

```bash
lab bench >/dev/null
(on box python3 router.py >/tmp/router.log 2>&1 &); sleep 1
way counter 10.9.0.80
```

```text [আউটপুট]
192.168.1.1 > 10.9.0.80
```

`192.168.1.1`, আমাদের রাউটার, এবার নিজের নাম বলল। লক্ষ করুন, খবরটি যায় সেই card-এর ঠিকানা থেকে, যে card প্রেরকের দিকে। তাই `traceroute` রাউটারের **আপনার দিকের** মুখটি দেখায়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রাউটারের পাঁচটি কাজ, ক্রমে।
- যোগফল ভুল হলে কে টের পায়, কোথায় লেখা থাকে?
- "সবচেয়ে নির্দিষ্ট লাইন" code-এ কীভাবে লিখলাম?
- `via` থাকলে ARP কাকে খোঁজে?

---

**পরের অধ্যায়:** [দোকানের রাউটার: load-shedding-এর পরের সকাল](./shop-router)
