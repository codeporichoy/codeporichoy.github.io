# ৩৪. VLAN: এক switch, কয়েকটি ঘর

> **এই অধ্যায় শেষে পারবেন:** একটি switch-কে কয়েকটি আলাদা ঘরে ভাগ করতে, দুই তলার মাঝে একটি মাত্র তার দিয়ে সব ঘর নিয়ে যেতে, আর "দোতলায় শুধু অতিথিদের Wi-Fi চলে না" শুনে দুই কমান্ডে কারণ দেখাতে।
>
> **আগে জানা দরকার:** [Switch](./switching), [Subnetting](./subnetting)

## ঘটনাটি: দোতলার অতিথিরা

রিনার দোকান বড় হয়েছে, এখন দোতলাও আছে। নিচে একটি switch, ওপরে একটি, মাঝে একটি তার। তুহিন দোকানটিকে তিনটি ঘরে ভাগ করে দিয়েছেন: অফিস, অতিথি আর ক্যামেরা।

উদ্বোধনের দিন দোতলার অতিথিরা বললেন, "Wi-Fi-তে ঢোকা যাচ্ছে, কিন্তু কিছুই খুলছে না।" নিচতলার অতিথিদের সব চলে। আর দোতলাতেই বসে manager-এর সব চলে।

রাফি একে একে সন্দেহ করলেন: Wi-Fi-র যন্ত্র নষ্ট? বদলে দেখলেন, একই অবস্থা। দুই তলার মাঝের তার খারাপ? কিন্তু manager-এর কথা তো ওই একই তারে যাচ্ছে! দোতলার switch নষ্ট? সেখানেও তো manager।

একই switch, একই তার, একজনের চলে আরেকজনের চলে না। তার যদি ভালো হয়, তবে তারের **ভেতরে** কী আলাদা?

## সহজ উপমা: রঙিন খাম

একটি অফিস বাড়িতে তিনটি বিভাগ, কিন্তু চিঠির ঘর একটিই। গোপনীয়তার জন্য পিয়ন একটি নিয়ম করলেন। প্রতিটি টেবিলের একটি রং আছে। নীল টেবিলের চিঠি শুধু নীল টেবিলে যায়। কেউ "সবাই শুনুন" বললে শুধু তাঁর রঙের টেবিলগুলো শোনে। টেবিলের মানুষেরা রঙের কথা **জানেনই না**। তাঁরা সাদা খামে লেখেন, সাদা খামে পান। রং থাকে শুধু পিয়নের মাথায়।

এবার দোতলায় দ্বিতীয় পিয়ন। দুজনের মাঝে একটি মাত্র লিফট। সাদা খাম লিফটে তুললে ওপরের পিয়ন কীভাবে বুঝবেন কোনটি কোন রঙের? তাই লিফটে তোলার আগে নিচের পিয়ন খামে একটি **রঙিন টিকিট** সেঁটে দেন। ওপরের জন টিকিট দেখে রং বোঝেন, টিকিটটি খুলে ফেলেন, আর সাদা খামটি টেবিলে পৌঁছে দেন।

আর লিফটের দরজায় একটি তালিকা ঝোলে: "এই লিফটে নীল আর সবুজ চলবে।" লাল খাম এলে? চুপচাপ ফেলে দেওয়া হয়। কেউ জানতেও পারে না।

ঘরের রং হলো **VLAN**। টেবিলের তার হলো **access port**, লিফট হলো **trunk**।

## আগে দেখি, ভাগ না থাকলে কী হয়

"অতিথিদের `192.168.30.x` দিলাম, ক্যামেরাকে `192.168.40.x`, তাহলে তো আলাদাই", অনেকে এখানেই থেমে যান। দেখা যাক:

```bash
lab floors
on guest curl -s -m 2 http://192.168.40.90:8080/ || echo "guest cannot reach the camera"
on guest ip addr add 192.168.40.66/24 dev eth0
on guest curl -s -m 2 http://192.168.40.90:8080/
```

```text [আউটপুট]
upper    manager 192.168.10.20    visitor 192.168.30.60
  |      (one cable)
ground   counter 192.168.10.10    guest 192.168.30.50    camera 192.168.40.90
guest cannot reach the camera
camera 1: the cash desk
```

প্রথম চেষ্টা ব্যর্থ, আর মনে হয় সব নিরাপদ। তারপর অতিথি নিজের laptop-এ **নিজেই** ক্যামেরাদের পাড়ার একটি ঠিকানা বসালেন, আর ক্যামেরার পাতা খুলে গেল। কারও অনুমতি লাগেনি।

কারণ ঠিকানা আলাদা হলেও **তার একটিই**। Switch IP address পড়ে না, তার কাছে সবাই এক ঘরের মানুষ। আলাদা subnet মানে আলাদা *নাম*, আলাদা *ঘর* নয়। এই কথাটিই এই অধ্যায়ের বীজ।

Switch-এর চোখে এখনকার ছবি:

```bash
on ground bridge vlan show | grep -v br0
```

```text [আউটপুট]
port              vlan-id
counter           1 PVID Egress Untagged
camera            1 PVID Egress Untagged
guest             1 PVID Egress Untagged
upper             1 PVID Egress Untagged
```

সবাই `1` নম্বরে। নতুন switch বাক্স থেকে এভাবেই আসে।

## প্রতিটি port-কে একটি ঘর দিই

ল্যাবে `access <switch> <port> <vlan>` লিখলে ওই port সেই ঘরে যায়। ভেতরে সে Linux-এর `bridge vlan add dev counter vid 10 pvid untagged` চালায়।

```bash
access ground counter 10
access ground guest 30
access ground camera 40
on ground bridge vlan show | grep -v br0
on guest curl -s -m 2 http://192.168.40.90:8080/ || echo "guest cannot reach the camera"
```

```text [আউটপুট]
port              vlan-id
counter           10 PVID Egress Untagged
camera            40 PVID Egress Untagged
guest             30 PVID Egress Untagged
upper             1 PVID Egress Untagged
guest cannot reach the camera
```

অতিথির laptop-এ এখনও সেই চালাক ঠিকানা (`40.66`) বসানো। তবু আর কাজ হলো না। তিনি "৪০.৯০ কে?" বলে ডাক দিচ্ছেন, কিন্তু সেই ডাক ৩০ নম্বর ঘরের বাইরে যাচ্ছে না।

লাইনের শব্দ দুটি চিনে রাখুন:

- **PVID** (Port VLAN ID): এই port দিয়ে সাদা খাম **ঢুকলে** তাকে কোন ঘরের ধরব।
- **Egress Untagged**: এই port দিয়ে **বের হওয়ার** সময় টিকিট খুলে সাদা খাম দেব।

দুটি একসাথে মানেই access port। যন্ত্রটি কিছুই টের পায় না, তার কোনো setting বদলাতে হয় না।

আগের অধ্যায়ের একটি ঋণও শোধ হলো: অচেনার চিঠি বা broadcast এখন শুধু নিজের ঘরে ছড়ায়। ক্যামেরার ছবি আর মিতুর laptop-এ পৌঁছাবে না।

### কোন নম্বর নেব

VLAN-এর নম্বর ১ থেকে ৪০৯৪। নম্বরের নিজের কোনো মানে নেই, তবে একটি অভ্যাস অনেক সময় বাঁচায়: **ঠিকানার সাথে মেলান**। VLAN 10 মানে `192.168.10.x`, VLAN 30 মানে `192.168.30.x`। তখন কোনো ঠিকানা দেখলেই ঘরটি চেনা যায়।

## দুই তলার মাঝের তার

এবার দোতলা। Manager অফিসের মানুষ, তাই তিনিও ১০ নম্বরে:

```bash
access upper manager 10
access upper visitor 30
on counter ping -c 1 -W 1 192.168.10.20 | grep loss
```

```text [আউটপুট]
1 packets transmitted, 0 received, 100% packet loss, time 0ms
```

দুজনেই ১০ নম্বরে, তবু কথা হচ্ছে না। কারণ দুই switch-এর মাঝের তারটি এখনও ১ নম্বর ঘরে। ১০ নম্বরের চিঠি সেই দরজা দিয়ে বের হতেই পারে না।

একটি বোকা সমাধান আছে: প্রতি ঘরের জন্য একটি করে তার টানা। তিনটি ঘর, তিনটি তার, দশটি ঘর হলে দশটি। এর বদলে একটি তারকেই বানাই **trunk**, আর বলে দিই কারা চলতে পারবে:

```bash
trunk ground upper 10
trunk upper ground 10
spy ground upper "-e icmp or vlan" on counter ping -c 1 -W 1 192.168.10.20 > /tmp/seen
grep loss /tmp/seen; grep -m 1 request /tmp/seen | cut -d, -f1-4
```

```text [আউটপুট]
1 packets transmitted, 1 received, 0% packet loss, time 0ms
02:00:00:00:01:10 > 02:00:00:00:01:20, ethertype 802.1Q (0x8100), length 102: vlan 10, p 0
```

চলছে, আর তারের ভেতরের টিকিটটি এবার চোখের সামনে। `ethertype 802.1Q (0x8100)` মানে "সাবধান, এর পরে একটি টিকিট আছে", তারপর `vlan 10`। টিকিটের নিয়মটির নাম **IEEE 802.1Q**, উচ্চারণে "ডট ওয়ান কিউ"। আকার মাত্র ৪ byte: frame ছিল ৯৮, হয়েছে `102`।

একই চিঠি কাউন্টারের তারে কেমন দেখায়?

```bash
spy ground counter "-e icmp or vlan" on counter ping -c 1 -W 1 192.168.10.20 | grep request | cut -d, -f1-3
```

```text [আউটপুট]
02:00:00:00:01:10 > 02:00:00:00:01:20, ethertype IPv4 (0x0800), length 98: 192.168.10.10 > 192.168.10.20: ICMP echo request
```

৯৮ byte, টিকিট নেই। একই চিঠি, দুই তার, দুই চেহারা। টিকিট শুধু switch থেকে switch-এর পথে।

```mermaid
flowchart LR
  C[counter] -- "সাদা খাম" --> G[ground]
  G -- "vlan 10 টিকিটসহ" --> U[upper]
  U -- "সাদা খাম" --> M[manager]
```

টিকিটে আরও ৩ bit আছে (output-এর `p 0`), জরুরি চিঠির চিহ্ন। Desk phone-এর কথা যেন বড় file-এর পেছনে না আটকায়, সেই কাজে লাগে।

## রহস্যের সমাধান

এবার উদ্বোধনের দিনটি বানাই। দোতলার switch-এ তুহিন ঠিকই ১০ আর ৩০ দুটি লিখেছেন। নিচেরটিতে ৩০ লিখতে ভুলে গেছেন:

```bash
trunk upper ground 10 30
on manager ping -c 1 -W 1 192.168.10.10 | grep loss
on visitor ping -c 1 -W 1 192.168.30.50 | grep loss
```

```text [আউটপুট]
1 packets transmitted, 1 received, 0% packet loss, time 0ms
1 packets transmitted, 0 received, 100% packet loss, time 0ms
```

Manager-এর চলে, অতিথির চলে না। একই switch, একই তার। ঠিক রাফির ধাঁধা।

চিঠিটি কোথায় মরছে? দুই তলার মাঝের তারে কান পাতি, তারপর নিচের অতিথির তারে:

```bash
spy ground upper "-e vlan and arp" on visitor ping -c 1 -W 1 192.168.30.50 | grep who-has | cut -d, -f3-5
echo "-- and behind it"
spy ground guest arp on visitor ping -c 1 -W 1 192.168.30.50 | grep -c who-has
```

```text [আউটপুট]
 length 46: vlan 30, p 0, ethertype ARP (0x0806)
-- and behind it
0
```

ডাকটি `vlan 30` টিকিট নিয়ে নিচের switch-এর দরজা পর্যন্ত **পৌঁছেছে**। তার ভালো, দোতলা নির্দোষ। কিন্তু ভেতরে ঢুকে অতিথির port-এ কিছুই যায়নি (`0`)। নিচের switch দরজাতেই ফেলে দিয়েছে, কারণ তার তালিকায় ৩০ নেই। কোনো error নেই, log-এ একটি লাইনও নেই। VLAN-এর বেশির ভাগ ভুল এমনই নীরব।

প্রমাণ দুই দিকের তালিকা **পাশাপাশি** রাখলে:

```bash
on ground bridge vlan show dev upper
on upper bridge vlan show dev ground
```

```text [আউটপুট]
port              vlan-id
upper             10
port              vlan-id
ground            10
                  30
```

এক তারের দুই মাথায় দুই রকম তালিকা। মিলিয়ে দিই:

```bash
trunk ground upper 10 30
on visitor ping -c 1 -W 1 192.168.30.50 | grep loss
```

```text [আউটপুট]
1 packets transmitted, 1 received, 0% packet loss, time 0ms
```

এই অধ্যায় থেকে একটি অভ্যাস নিলে এটি নিন: **"এক ঘরের চলে, আরেক ঘরের চলে না, অথচ একই তার" শুনলে trunk-এর দুই মাথার তালিকা মেলান।** Cisco-তে কমান্ডটি `show interfaces trunk`, কম দামের switch-এ web পাতার "802.1Q VLAN" টেবিল।

উল্টো ভুলও হয়: "ঝামেলা কমাতে সব VLAN সব trunk-এ চালু"। তখন অতিথিদের প্রতিটি broadcast ক্যামেরার switch পর্যন্ত ঘোরে, আর চক্র হলে (দুই অধ্যায় পরে) সব ঘর একসাথে ডোবে। শুধু যা লাগে তা দিন।

## টিকিট ছাড়া খাম লিফটে উঠলে: native VLAN

Trunk-এ যদি একটি সাদা খাম আসে? পুরোনো নিয়মে তাকে একটি ঠিক করে রাখা ঘরে ধরা হয়, যার নাম **native VLAN**। বেশির ভাগ switch-এ শুরুতে সেটি ১ নম্বর।

দুই মাথায় native আলাদা হলে এক ঘরের চিঠি আরেক ঘরে গিয়ে ঢোকে, নীরবে। আর এর চেয়ে মজার একটি ফাঁক আছে, **VLAN hopping**। শর্ত দুটি: trunk-এর native ১ নম্বর, আর একজন দুষ্ট অতিথির port-ও ১ নম্বরে (বাক্স থেকে বের করে কেউ বদলায়নি)। তিনি একটি খামে **দুটি টিকিট** সাঁটেন: ওপরে ১, নিচে ১০।

```python [hop.py]
import socket
import struct

wire = socket.socket(socket.AF_PACKET, socket.SOCK_RAW)
wire.bind(("eth0", 0))
everybody, me = b"\xff" * 6, bytes.fromhex("020000000150")


def ticket(vlan):
    return struct.pack("!HH", 0x8100, vlan)


text = b"hello from the guest room".ljust(46)
wire.send(everybody + me + ticket(1) + ticket(10) + b"\x88\xb5" + text)
```

```bash
lab floors > /dev/null
access upper manager 10
for side in "ground upper" "upper ground"; do set -- $side; trunk $1 $2 10 30; on $1 bridge vlan add dev $2 vid 1 pvid untagged; done
spy manager eth0 "-A ether proto 0x88b5" on guest python3 hop.py | grep -o 'hello from.*room'
```

```text [আউটপুট]
hello from the guest room
```

১ নম্বর ঘরের অতিথির চিঠি ১০ নম্বর ঘরের manager-এর কাছে! কী হলো ধাপে ধাপে:

১. নিচের switch ওপরের টিকিট দেখল: `1`। অতিথির port-ও ১-এ, তাই ঢুকতে দিল।

২. Trunk দিয়ে বের করার সময় ১ হলো native, তাই ওপরের টিকিটটি **খুলে ফেলল**।

৩. নিচ থেকে বেরিয়ে এলো দ্বিতীয় টিকিট, `10`। দোতলার switch সেটিই পড়ল, আর ভাবল অফিসের চিঠি।

উত্তর কিন্তু ফেরে না, কারণ manager-এর চিঠিতে কেউ দুটি টিকিট সাঁটে না। তবু একমুখী একটি চিঠিও ক্ষতির জন্য যথেষ্ট হতে পারে। প্রতিকার সহজ, **১ নম্বর ঘরে কাউকে রাখবেন না**:

```bash
access ground guest 30
spy manager eth0 "-A ether proto 0x88b5" on guest python3 hop.py | grep -c hello
```

```text [আউটপুট]
0
```

অতিথির port ৩০-এ যেতেই নিচের switch `1` লেখা টিকিট নিয়ে তাঁকে ঢুকতেই দিল না। সাধারণ নিয়মগুলো এক জায়গায়:

- ব্যবহারের সব port-কে নিজের ঘর দিন, ১ নম্বর খালি রাখুন।
- Trunk-এর native একটি **অব্যবহৃত** নম্বরে দিন (যেমন ৯৯৯), বা টিকিট ছাড়া খাম একেবারেই নেবেন না।
- যে port ব্যবহার হয় না, তা বন্ধ রাখুন।
- Cisco-তে access port-কে স্পষ্ট করে `switchport mode access` লিখুন, যাতে অতিথির laptop কথা বলে নিজের port-কে trunk বানিয়ে নিতে না পারে।

## VLAN কী নয়

VLAN একটি দেয়াল, কিন্তু দেয়ালে একটি দরজা থাকবেই, না হলে অতিথিরা internet পাবেন কীভাবে? সেই দরজা হলো রাউটার, আর দরজায় পাহারা না বসালে সবাই সব ঘরে যেতে পারবেন। অনেকে VLAN বানিয়ে "এখন নিরাপদ" ভেবে থেমে যান। [পরের অধ্যায়ে](./inter-vlan) দেখব, ঠিক তখনই অতিথি আবার ক্যামেরার পাতা খুলতে পারেন, এবার কোনো চালাকি ছাড়াই।

## বলুন তো, কী হয়েছে?

১. নতুন desk phone-এর গায়ে দুটি socket: একটি দেয়ালে যায়, অন্যটিতে কম্পিউটার লাগে। দেয়ালের একটি port, অথচ phone আর কম্পিউটার দুই ঘরে থাকা চাই। সম্ভব?

::: details উত্তর
সম্ভব, আর খুব চালু ব্যবস্থা। Phone টিকিট বোঝে, সে নিজের চিঠিতে নিজেই `vlan 50` সাঁটে। কম্পিউটার বোঝে না, তার সাদা খাম port-এর PVID (ধরুন ১০) অনুযায়ী অফিসে যায়। Cisco-তে এর নাম **voice VLAN**। অর্থাৎ একটি port একই সাথে একটি ঘর সাদা খামে আর আরেকটি টিকিটসহ নিতে পারে।
:::

২. একজন নতুন কর্মী কাউন্টারের কম্পিউটার পাশের socket-এ লাগালেন। তার আলো জ্বলে, অথচ সে ঠিকানা পায় `192.168.30.104`, আর অফিসের কিছুই খোলে না। কারণ?

::: details উত্তর
ওই socket অতিথিদের ঘরের access port। কম্পিউটার ঠিক আছে, তার ঘর বদলে গেছে। **পাওয়া ঠিকানাটিই ঘরের নাম বলে দিল**, কারণ নম্বর মিলিয়ে রাখা হয়েছিল। সমাধান: তার আগের socket-এ ফেরানো, বা port-টিকে ১০-এ আনা।
:::

## সাধারণ ভুল

১. **শুধু আলাদা subnet দিয়ে "আলাদা network" ভাবা।** শুরুতেই দেখলাম, একটি ঠিকানা বদলালেই পার হওয়া যায়। Subnet আর VLAN সব সময় জোড়ায়।

২. **Trunk-এর এক মাথা বদলে অন্য মাথা ভুলে যাওয়া।** ফল নীরব। নতুন VLAN যোগ করার সময় পথের **প্রতিটি** switch-এর **প্রতিটি** trunk-এর তালিকা হাতে নিয়ে বসুন।

৩. **মাঝে একটি unmanaged switch বসানো।** সে টিকিট বোঝে না, তাই সব ঘর তার কাছে এক। কারও কম দামের switch trunk-এর মাঝে পড়লে দেয়ালগুলো সেখানেই শেষ। (Access port-এর পেছনে বসালে ক্ষতি নেই, তার পেছনের সবাই একই ঘরে থাকেন।)

## পাঁচ লাইনে সারাংশ

- VLAN মানে এক switch-এ কয়েকটি আলাদা ঘর। Broadcast ঘরের বাইরে যায় না।
- Access port: একটি ঘর, টিকিট নেই, যন্ত্র কিছু জানে না। Trunk: কয়েকটি ঘর, প্রতিটি frame-এ ৪ byte-এর 802.1Q টিকিট।
- Trunk-এর তালিকায় না থাকা VLAN নীরবে ফেলে দেওয়া হয়। দুই মাথা মেলান।
- ১ নম্বর ঘরে কাউকে রাখবেন না, native VLAN খালি রাখুন।
- VLAN দেয়াল দেয়, পাহারা দেয় না।

## নিজেকে যাচাই করুন

১. রাফি প্রমাণ করলেন মাঝের তার ভালো, কারণ manager-এর কথা চলছে। এই যুক্তিতে কী বাদ পড়েছে?

::: details উত্তর
তার ভালো প্রমাণ হয়েছে, কিন্তু "এই তারে **সব ঘর** চলে" প্রমাণ হয়নি। Manager ১০ নম্বরের, অতিথি ৩০ নম্বরের। Trunk থাকলে একটি তারকে কয়েকটি তার ভাবতে হয়, আর প্রতিটি আলাদা করে পরীক্ষা করতে হয়।
:::

২. VLAN-এর নম্বর কেন ৪০৯৪-তে শেষ?

::: details উত্তর
টিকিটে নম্বরের জায়গা ১২ bit, মানে ৪০৯৬টি সংখ্যা। ০ আর ৪০৯৫ আলাদা কাজের জন্য তুলে রাখা। দোকানের জন্য যথেষ্ট, কিন্তু হাজার হাজার ক্রেতার cloud-এর জন্য নয়, তাই সেখানে **VXLAN** নামে বড় টিকিট (২৪ bit, এক কোটি ষাট লাখের বেশি) ব্যবহার হয়।
:::

## হাতে-কলমে

একটি ছোট পরীক্ষক লিখুন, `trunks.py`: দুটি switch-এর মাঝের তারের দুই মাথার VLAN তালিকা পড়ে শুধু অমিলগুলো বলবে। উদ্বোধনের দিনের আগের রাতে এটি চালালে কী দাঁড়াত?

::: details সমাধান
```python [trunks.py]
import json
import subprocess


def allowed(switch, port):
    out = subprocess.run(["ip", "netns", "exec", switch, "bridge", "-j", "vlan", "show", "dev", port], capture_output=True, text=True).stdout
    return {row["vlan"] for row in json.loads(out)[0]["vlans"]}


for one, two in [("ground", "upper")]:  # add every cable between two switches
    here, there = allowed(one, two), allowed(two, one)
    for vlan in sorted(here ^ there):
        guilty = two if vlan in here else one
        print(f"VLAN {vlan}: {guilty} does not allow it on the cable {one}-{two}")
    if here == there:
        print(f"{one}-{two}: both ends agree on {sorted(here)}")
```

```bash
lab floors > /dev/null
trunk ground upper 10; trunk upper ground 10 30
python3 trunks.py
trunk ground upper 10 30
python3 trunks.py
```

```text [আউটপুট]
VLAN 30: ground does not allow it on the cable ground-upper
ground-upper: both ends agree on [10, 30]
```

বিশটি switch-এর অফিসে এমন একটি ছোট script প্রতি রাতে চললে "নীরব" ভুলগুলো আর নীরব থাকে না।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Access port আর trunk-এর তফাত রঙিন খামের গল্পে বলুন।
- PVID কী, আর Egress Untagged কী?
- দুটি টিকিটের চালাকিটি কোন দুই শর্তে কাজ করে?
- একই তার, এক ঘরের চলে, আরেক ঘরের চলে না। প্রথম কমান্ড কী?

---

**পরের অধ্যায়:** [ঘর থেকে ঘরে: inter-VLAN routing](./inter-vlan)
