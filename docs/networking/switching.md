# ৩৩. Switch: পাঁচ মিনিট পরে সবাই ধীর কেন

> **এই অধ্যায় শেষে পারবেন:** switch-এর খাতা (MAC table) পড়ে বলতে কে কোন তারে, "চালু করলে ভালো, কিছুক্ষণ পরে ধীর" ধরনের নালিশের কারণ প্রমাণ করতে, আর অচেনা যন্ত্রকে দেয়ালের socket থেকেই আটকে দিতে।
>
> **আগে জানা দরকার:** [MAC address ও ARP](./mac-addressing), [তার, Wi-Fi আর বিদ্যুৎ](./cables)

## ঘটনাটি: ক্যামেরার দিন থেকে

রিনার দোকানে চুরি হয়েছে, ছোট, তবু মন খারাপ করার মতো। পরদিনই একটি ভালো ক্যামেরা এলো, সাথে একটি recorder, যে দিনরাত ছবি জমা রাখে। দুটিই লাগানো হলো দোকানের একমাত্র switch-এ।

সেদিন থেকে মিতুর laptop ধীর। Website খুলতে সময় লাগে, video call-এ গলা কেটে যায়। রাফি switch-এর তার খুলে আবার লাগালেন। সঙ্গে সঙ্গে সব ঝরঝরে! মিতু ধন্যবাদ দিয়ে কাজে বসলেন। পাঁচ মিনিট পরে আবার ধীর।

তিন দিন এভাবেই চলল। কেউ একজন প্রতি ঘণ্টায় switch-এর বিদ্যুৎ খোলেন আর লাগান। রাফির সিদ্ধান্ত: "Switch গরম হয়ে যাচ্ছে, নতুন কিনতে হবে।"

তুহিন ফোনে শুধু একটি প্রশ্ন করলেন, "ঠিক পাঁচ মিনিট?"

"ঘড়ি ধরে দেখিনি, তবে ওরকমই।"

"তাহলে switch গরম হয়নি। সে **ভুলে গেছে**।"

## সহজ উপমা: পিয়নের ছোট খাতা

একটি বড় বাড়িতে নতুন পিয়ন এসেছেন। কে কোন ঘরে থাকেন, কেউ তাঁকে বলে দেয়নি। তিনি একটি কৌশল বের করলেন। যখনই কোনো ঘর থেকে চিঠি **বের হয়**, খামের "প্রেরক" দেখে খাতায় লেখেন: "করিম, ৪ নম্বর ঘর।" পরে করিমের নামে চিঠি এলে সোজা ৪ নম্বরে।

যাঁর নাম খাতায় নেই, তাঁর চিঠি এলে? পিয়ন চিঠিটির নকল করে **সব ঘরে** দিয়ে আসেন। যাঁর চিঠি, তিনি রাখবেন, বাকিরা ফেলে দেবেন।

আর একটি নিয়ম: মানুষ ঘর বদলান। তাই পাঁচ মিনিট ধরে যাঁর কাছ থেকে কোনো চিঠি বের হয়নি, তাঁর নামটি কেটে দেন।

এবার ভাবুন, ৭ নম্বর ঘরে এমন একজন থাকেন, যিনি দিনে হাজার চিঠি **পান**, কিন্তু নিজে একটিও **লেখেন না**। পাঁচ মিনিট পরে কী হবে?

## Switch-এর খাতা, আরেকবার

[MAC address-এর অধ্যায়ে](./mac-addressing) খাতাটি আমরা দেখেছি। তিনটি কাজ মনে করে নিই, কারণ পুরো Part ৫ এদের ওপর দাঁড়িয়ে:

| কাজ | কখন | কী দেখে |
|---|---|---|
| **শেখা** (learning) | frame ঢুকলে | পাঠানোর MAC, আর কোন port দিয়ে ঢুকল |
| **এগিয়ে দেওয়া** (forwarding) | খাতায় প্রাপকের নাম থাকলে | শুধু সেই port |
| **ছড়িয়ে দেওয়া** (flooding) | প্রাপক অচেনা হলে, অথবা চিঠি সবার জন্য (broadcast) হলে | যে port দিয়ে এসেছে সেটি বাদে সব port |

চতুর্থ কাজটি আগে শুধু ছুঁয়ে গিয়েছিলাম: **ভুলে যাওয়া** (aging)। প্রায় সব switch-এ সময়টি ৩০০ সেকেন্ড, মানে পাঁচ মিনিট। ঘড়িটি শূন্য থেকে শুরু হয় প্রতিবার, যখন ওই যন্ত্র নিজে কিছু **পাঠায়**। কেউ তাকে হাজারটি চিঠি পাঠালেও তাতে ঘড়ি বদলায় না।

কেন ভোলা দরকার? Laptop নিয়ে মিতু এক টেবিল থেকে আরেক টেবিলে গেলে পুরোনো লেখা ভুল হয়ে যায়। আর যে যন্ত্র চলে গেছে, তার নাম চিরকাল রাখলে খাতা ভরে যাবে।

## ল্যাবে: দোকানটি বানাই

```bash
lab recorder
hears() {
  local before=$(on $1 cat /sys/class/net/eth0/statistics/rx_bytes); sleep 1
  echo "$1 hears $(( ($(on $1 cat /sys/class/net/eth0/statistics/rx_bytes) - before) * 8 / 1000000 )) Mbps"
}
on counter ping -c 1 192.168.1.12 > /dev/null
film on
hears recorder; hears laptop
```

```text [নমুনা আউটপুট]
one switch: counter .10, laptop .12, camera .90, recorder .95. The camera is still off (film on, film off).
recorder hears 12 Mbps
laptop hears 0 Mbps
```

`hears` আমাদের বানানো ছোট একটি মাপকাঠি: এক সেকেন্ডে ওই যন্ত্রের card-এ কত কিছু ঢুকল। ক্যামেরা চালু (`film on`), recorder ছবি পাচ্ছে, আর laptop-এর কানে কিছুই যাচ্ছে না। Switch ঠিক সেই কাজটিই করছে, যার জন্য তাকে কেনা।

খাতাটি দেখি:

```bash
on sw bridge fdb show br br0 dynamic
ip -n sw -d link show dev br0 | grep -o 'ageing_time [0-9]*'
```

```text [আউটপুট]
02:00:00:00:01:10 dev counter master br0
02:00:00:00:01:12 dev laptop master br0
02:00:00:00:01:90 dev camera master br0
02:00:00:00:01:95 dev recorder master br0
ageing_time 30000
```

চারজনের নাম, চারটি port। শেষ লাইনটি ভোলার সময়, একশ ভাগের এক সেকেন্ডের হিসাবে: `30000` মানে ৩০০ সেকেন্ড। বাজারের switch-এও এই সংখ্যা।

## পাঁচ মিনিট, পাঁচ সেকেন্ডে

পাঁচ মিনিট বসে থাকা যায়, তবে সময়টি কমিয়ে নিলে একই ঘটনা চোখের সামনে ঘটে। ভোলার সময় ৫ সেকেন্ড করি, আর খাতা থেকে recorder-এর নাম মুছে যাওয়া পর্যন্ত অপেক্ষা করি:

```bash
ip -n sw link set dev br0 type bridge ageing_time 500
gone() { while on sw bridge fdb show br br0 dynamic | grep -q "$1"; do sleep 0.2; done; }
gone 02:00:00:00:01:95; sleep 6; gone 02:00:00:00:01:95
on sw bridge fdb show br br0 dynamic | grep -E '01:9[05]'
hears recorder; hears laptop
```

```text [নমুনা আউটপুট]
02:00:00:00:01:90 dev camera master br0
recorder hears 13 Mbps
laptop hears 10 Mbps
```

ক্যামেরার নাম (`...01:90`) আছে, কারণ সে অনবরত পাঠায়। Recorder-এর নাম (`...01:95`) নেই। সে শুধু নেয়, কিছু বলে না। তাই switch তাকে ভুলে গেছে, আর এখন ছবির প্রতিটি frame **সব তারে** যাচ্ছে।

Laptop-এর কানে এখন ছবির বন্যা। সে এর এক বর্ণও চায়নি। তার card প্রতিটি frame-এ দেখে "আমার নাম নয়", আর ফেলে দেয়। কিন্তু ফেলার আগেই তো তার ভরে গেছে। আমাদের ল্যাবে laptop-এর port পুরোনো, ১০ Mbps-এর, আর ছবি তার চেয়ে বেশি। ফল:

```bash
on counter ping -c 10 -i 0.2 -W 1 192.168.1.12 | tail -2
```

```text [নমুনা আউটপুট]
10 packets transmitted, 10 received, 0% packet loss, time 1806ms
rtt min/avg/max/mdev = 78.558/79.738/80.614/0.776 ms
```

একই switch-এর দুই যন্ত্র, মাঝে দশ হাতের তার, তবু গড় সময় কয়েক দশ মিলিসেকেন্ড, যা হওয়ার কথা ০.১-এর কম। Laptop-এর তারে ঢোকার মুখে ছবির frame-রা লাইন দিয়ে আছে, মিতুর চিঠিকে তাদের পেছনে দাঁড়াতে হচ্ছে। এটিই তাঁর "ধীর"। ([Bufferbloat](./tcp-speed) মনে পড়ছে? একই লাইন, অন্য কারণে।)

প্রমাণ একেবারে হাতেনাতে চাইলে laptop-এ কান পাতুন:

```bash
spy laptop eth0 "-e -c 2 udp" sleep 0.2 | cut -d, -f1
```

```text [আউটপুট]
--- laptop:eth0 ---
02:00:00:00:01:90 > 02:00:00:00:01:95
02:00:00:00:01:90 > 02:00:00:00:01:95
```

বাঁয়ে পাঠিয়েছে `...01:90`, ক্যামেরা। ডানে প্রাপক `...01:95`, recorder। আর আমরা শুনছি **laptop-এ বসে**। সুস্থ switch-এ এই দুই লাইন কখনও দেখার কথা নয়। নিজের কম্পিউটারে tcpdump চালিয়ে অন্য দুজনের একমুখী কথা একটানা শুনতে পেলে বুঝবেন, switch প্রাপককে চেনে না।

## রহস্যের সমাধান

এবার সব টুকরো মেলান।

- **চালু করলে ভালো কেন?** তার খুলে লাগালে recorder আবার জেগে উঠে ঘোষণা দিত ("আমি ৯৫, আমার MAC এই"), switch নতুন করে শিখত।
- **ঠিক পাঁচ মিনিট কেন?** খাতার ভোলার সময়।
- **শুধু মিতু কেন?** তাঁর port পুরোনো আর ধীর। অন্যদের gigabit তারে ১৩ Mbps ঢুকলেও টের পাওয়া যেত না। কিন্তু সবাই অকারণে পাচ্ছিল।
- **ছবি তো ঠিক আসছিল!** হ্যাঁ। Flooding-এ চিঠি হারায় না, সবাই পায়, প্রাপকও পায়। তাই recorder কোনো ভুল দেখায়নি, আর কেউ তাকে সন্দেহ করেনি।

সাধারণ TCP-তে এমন হয় না। TCP-র প্রাপক সারাক্ষণ "পেয়েছি" (ACK) পাঠায়, তাতেই switch তাকে মনে রাখে। বিপদ একমুখী UDP-তে: ক্যামেরা, IPTV, log জমানোর server, মাপজোখের যন্ত্র।

### তিনটি প্রতিকার

**এক. প্রাপক মাঝে মাঝে কথা বলুক।** পাঁচ মিনিটের মধ্যে একবার যেকোনো কিছু পাঠালেই যথেষ্ট:

```bash
on recorder ping -c 1 192.168.1.10 > /dev/null
hears laptop
```

```text [নমুনা আউটপুট]
laptop hears 0 Mbps
```

**দুই. খাতায় পাকা কালিতে লিখে দিন** (static entry)। এই লেখা কখনও মোছে না:

```bash
on sw bridge fdb replace 02:00:00:00:01:95 dev recorder master static
sleep 12
on sw bridge fdb show br br0 | grep 01:95 | grep -v vlan
hears laptop
```

```text [নমুনা আউটপুট]
02:00:00:00:01:95 dev recorder master br0 static
laptop hears 0 Mbps
```

১২ সেকেন্ড পার, তবু সে খাতায় আছে, laptop-ও শান্ত। খারাপ দিক: কাল কেউ recorder-কে অন্য port-এ লাগালে ছবি পুরোপুরি বন্ধ, আর কারণটি থাকবে এমন এক জায়গায় যেখানে কেউ তাকায় না।

**তিন. ক্যামেরাদের আলাদা ঘরে নিন।** ছড়ালেও তখন শুধু ওই ঘরে ছড়াবে, মিতুর laptop পর্যন্ত আসবে না। এটিই সবচেয়ে ভালো উত্তর, আর এটিই [পরের অধ্যায়](./vlans)।

::: tip একই রোগ, বড় অফিসে
বড় network-এ রাউটারের ARP স্মৃতি থাকে অনেকক্ষণ, কোনো কোনোটিতে চার ঘণ্টা, আর switch-এর খাতা পাঁচ মিনিট। যাওয়া আর আসার পথ আলাদা হলে একটি switch শুধু এক দিকের চিঠি দেখে, প্রাপকের কথা কখনও শোনে না। রাউটার নিশ্চিন্তে পাঠায়, switch নিশ্চিন্তে সবাইকে ছড়ায়। নাম **unknown unicast flooding**। সমাধান: দুই সময়কে কাছাকাছি আনা।
:::

## যে ইচ্ছে করে খাতা ভরায়

Switch-এর খাতা অসীম নয়। দোকানের ছোট switch-এ কয়েক হাজার নাম ধরে, বড়গুলোতে লাখ। ভরে গেলে নতুন নাম লেখার জায়গা নেই, আর অচেনা মানেই ছড়াও।

একজন দুষ্ট অতিথি এটি জানেন। তিনি নিজের laptop থেকে হাজার হাজার **বানানো প্রেরকের** নামে frame পাঠান। আমাদের খাতাকে ছোট করে (১০০০ নাম) দেখি:

```python [strangers.py]
import socket

wire = socket.socket(socket.AF_PACKET, socket.SOCK_RAW)
wire.bind(("eth0", 0))
everybody = b"\xff" * 6
for n in range(2000):
    me = bytes([2, 0, 0, 0x66, n >> 8, n & 255])  # a new sender every time
    wire.send(everybody + me + b"\x88\xb5" + bytes(46))
```

```bash
lab recorder > /dev/null
ip -n sw link set dev br0 type bridge fdb_max_learned 1000
on laptop python3 strangers.py
ip -n sw -d link show dev br0 | grep -o 'fdb_n_learned [0-9]* fdb_max_learned [0-9]*'
spy laptop eth0 icmp on counter ping -c 1 192.168.1.90 > /tmp/heard; grep ICMP /tmp/heard | cut -d, -f1
```

```text [আউটপুট]
fdb_n_learned 1000 fdb_max_learned 1000
IP 192.168.1.10 > 192.168.1.90: ICMP echo request
IP 192.168.1.90 > 192.168.1.10: ICMP echo reply
```

খাতায় ১০০০ জন, একজনও আসল নয়। এবার কাউন্টার আর ক্যামেরার কথা laptop পুরোটা শুনছে, যাওয়ার চিঠি, ফেরার চিঠি, দুটোই। Switch নেমে গেছে পুরোনো দিনের hub-এ। এর নাম **MAC flooding**।

আজকাল বেশির ভাগ কথা [TLS](./tls)-এর ভেতরে, তাই শুনলেও মানে বোঝা যায় না। কিন্তু কে কার সাথে কথা বলে সেটি দেখা যায়, আর দোকানের পুরোনো printer বা ক্যামেরা অনেক সময় খোলা ভাষাতেই কথা বলে।

::: warning এটি শুধু নিজের ল্যাবে
অন্যের network-এ এই পরীক্ষা করা অপরাধ, আর দেখতেও লুকানো থাকে না: ভালো switch-এ সঙ্গে সঙ্গে সতর্কবার্তা যায়।
:::

## Port security: এই socket-এ শুধু মিতু

প্রতিকার সোজা। কাউন্টারের টেবিলের socket-এ কয়টি যন্ত্র থাকার কথা? একটি। তাহলে switch-কে সেটিই বলে দিই। Managed switch-এ এর নাম **port security**: "এই port-এ সর্বোচ্চ একটি MAC, এর বেশি হলে port বন্ধ।"

Linux-এর bridge-এ একই ধারণার নাম `locked`: যার নাম হাতে খাতায় লেখা, শুধু তার চিঠি ঢুকবে।

```bash
lab recorder > /dev/null
on sw bridge link set dev laptop locked on
on sw bridge fdb replace 02:00:00:00:01:12 dev laptop master static
echo "-- Mitu's laptop"; on laptop ping -c 1 -W 1 192.168.1.10 | grep loss
on laptop python3 strangers.py
echo "strangers in the book: $(on sw bridge fdb show br br0 dynamic | grep -c 02:00:00:66)"
on laptop ip link set dev eth0 address 02:00:00:00:01:77
echo "-- another laptop in the same socket"; on laptop ping -c 1 -W 1 192.168.1.10 | grep loss
```

```text [আউটপুট]
-- Mitu's laptop
1 packets transmitted, 1 received, 0% packet loss, time 0ms
strangers in the book: 0
-- another laptop in the same socket
1 packets transmitted, 0 received, 100% packet loss, time 0ms
```

মিতুর laptop ঢুকছে। দুই হাজার অচেনার একজনও খাতায় ওঠেনি। আর অন্য MAC নিয়ে একই socket-এ লাগলে দরজা বন্ধ।

কিন্তু একটু ভাবুন। MAC তো শুধু একটি লেখা, আমরা এইমাত্র এক কমান্ডে সেটি বদলালাম! দুষ্ট অতিথি printer-এর গায়ে ছাপা MAC পড়ে নিজের laptop-এ বসিয়ে নিতে পারেন। তাই port security আটকায় **ভুল আর অলস** মানুষকে, দক্ষ চোরকে নয়।

দক্ষ চোরের জন্য চাই পরিচয়ের প্রমাণ: **802.1X**। Socket-এ তার লাগালে switch শুরুতে শুধু একটি কথাই শোনে, "আমি কে, এই আমার প্রমাণ" (নাম আর password, অথবা [certificate](./certificates))। সে প্রমাণটি একটি হিসাবরক্ষক server-এর (**RADIUS**) কাছে পাঠায়। "হ্যাঁ" এলে port খোলে। অফিসের Wi-Fi-তে যখন সবার আলাদা নাম আর password থাকে, তখনও পেছনে এই একই ব্যবস্থা। [Wi-Fi-র অধ্যায়ে](./wifi-roaming) আবার দেখব।

## ঠিকভাবে কান পাতা: mirror port

কখনও অন্য যন্ত্রের কথা শোনা আপনার কাজেরই অংশ। "কাউন্টারের কম্পিউটার কোথায় যেন কিছু পাঠাচ্ছে, দেখতে হবে", অথচ ওই কম্পিউটারে tcpdump বসানোর উপায় নেই। সুস্থ switch-এ তো অন্যের কথা শোনা যায় না!

Managed switch-এ এর ভদ্র উপায় আছে, **mirror port** (অনেক জায়গায় নাম SPAN): "৩ নম্বর port-এ যা যায়-আসে, তার নকল ৮ নম্বরে দাও।" Linux-এ:

```bash
lab recorder > /dev/null
on sw tc qdisc add dev counter clsact
for way in ingress egress; do on sw tc filter add dev counter $way matchall action mirred egress mirror dev laptop; done
spy laptop eth0 icmp on counter ping -c 1 192.168.1.90 > /tmp/heard; grep ICMP /tmp/heard | cut -d, -f1
```

```text [আউটপুট]
IP 192.168.1.10 > 192.168.1.90: ICMP echo request
IP 192.168.1.90 > 192.168.1.10: ICMP echo reply
```

ফল দেখতে MAC flooding-এর মতোই, কিন্তু এবার শুধু একটি port-এর, আর switch-এর মালিকের জ্ঞাতসারে। কাজ শেষে বন্ধ করতে ভুলবেন না। আর আগে জানিয়ে নিন: সহকর্মীর কথা না বলে শোনা শুধু অভদ্রতা নয়, অনেক দেশে বেআইনি।

## Switch কেনার আগে

- **Unmanaged** (কম দামের, setting নেই): যা দেখলাম তার শেখা, ছড়ানো, ভোলা, এটুকুই পারে। খাতা পড়া যায় না, ভাগ করা যায় না। বাসার জন্য যথেষ্ট।
- **Managed** বা **smart**: খাতা পড়া যায়, port বন্ধ করা যায়, আর এই Part-এর বাকি সবকিছু (VLAN, STP, LACP) পারে। দোকানে ক্যামেরা, অতিথি আর কাউন্টার একসাথে থাকলে এটিই নিন। দামের তফাত আগের মতো বড় নেই।

বড় data center-এর switch-এর বিজ্ঞাপনে **cut-through** শব্দটি দেখবেন। সাধারণ switch পুরো frame হাতে নিয়ে, ভুল আছে কি না মিলিয়ে, তারপর পাঠায় (**store-and-forward**)। Cut-through প্রাপকের MAC পড়া মাত্র পাঠাতে শুরু করে। ১০০০ Mbps-এ একটি বড় frame হাতে নিতে লাগে প্রায় ১২ মাইক্রোসেকেন্ড, মানে এক সেকেন্ডের আশি হাজার ভাগের এক ভাগ। দোকানের জন্য এটি অর্থহীন তফাত।

## বলুন তো, কী হবে?

১. Switch-এর খাতায় কাউন্টারের MAC একবার `port 3`, এক সেকেন্ড পরে `port 8`, আবার `port 3`। কাউন্টার তো টেবিলেই আছে। কী ঘটছে?

::: details উত্তর
একই প্রেরকের চিঠি দুটি port দিয়ে ঢুকছে। দুটি সম্ভাবনা। এক, দুটি যন্ত্রের একই MAC (যেমন নকল করা virtual machine)। দুই, আর এটিই বেশি ঘটে, switch-দের মধ্যে একটি **চক্র** তৈরি হয়েছে, আর চিঠিটি ঘুরে আবার ফিরে আসছে। Switch-এর log-এ এর নাম **MAC flapping**। দেখলে সঙ্গে সঙ্গে উঠে দাঁড়ান। [চক্রের অধ্যায়](./stp) এরই গল্প।
:::

২. ভোলার সময় ৩০০ সেকেন্ড থেকে বাড়িয়ে ২৪ ঘণ্টা করলে recorder-এর সমস্যা যায়। তাহলে সবাই তা করে না কেন?

::: details উত্তর
Laptop এক ঘর থেকে আরেক ঘরে গিয়ে **চুপ** থাকলে তার চিঠি সারাদিন পুরোনো port-এ যাবে। সে নিজে কিছু পাঠালে অবশ্য সঙ্গে সঙ্গে ঠিক হয়, কারণ নতুন port দেখে switch লেখা বদলায়। তা ছাড়া যেখানে প্রতিদিন হাজার নতুন অতিথির phone আসে, সেখানে খাতা ভরে যাবে।
:::

## সাধারণ ভুল

১. **"Switch থাকলে কেউ অন্যের কথা শুনতে পায় না" ভাবা।** Broadcast সবাই শোনে, অচেনার চিঠি সবাই পায়, আর খাতা ভরিয়ে দিলে সবকিছুই। গোপন কথার ভরসা switch নয়, encryption।

২. **"চালু-বন্ধ করলে ঠিক হয়" দেখে যন্ত্রটিকে নষ্ট ধরা।** চালু-বন্ধ করলে যা যা **ভোলা** হয়, সন্দেহের তালিকা সেখান থেকে শুরু করুন: খাতা, ARP, DHCP, NAT-এর তালিকা। কত মিনিট পরে ফিরে আসে, সেটি সবচেয়ে বড় সূত্র।

৩. **MAC দিয়ে তালা দিয়ে নিশ্চিন্ত থাকা।** MAC গায়ে লেখা থাকে আর এক কমান্ডে বদলায়। ওটি নাম, প্রমাণ নয়।

## পাঁচ লাইনে সারাংশ

- Switch শেখে **প্রেরকের** MAC দেখে, আর পাঁচ মিনিট চুপ থাকলে ভুলে যায়।
- অচেনা প্রাপকের চিঠি সব port-এ যায়। কিছু হারায় না, তাই ভুলটি ধরা কঠিন।
- যে শুধু শোনে আর কিছু বলে না, সে-ই এই রোগের কারণ: ক্যামেরার recorder, log server।
- খাতা ভরিয়ে দিলে switch hub হয়ে যায়। Port security তা আটকায়, 802.1X আটকায় নকল পরিচয়।
- নিজের কম্পিউটারে অন্য দুজনের একমুখী কথা শুনলে switch-এর খাতা দেখুন।

## নিজেকে যাচাই করুন

১. Recorder-এর ছবি ঠিকমতো জমা হচ্ছিল, ক্যামেরাও ঠিক ছিল। তাহলে কোন একটি মাপ সমস্যাটি ধরত?

::: details উত্তর
যার কিছু পাওয়ার কথা নয়, তার card-এ কত ঢুকছে (`hears laptop`)। বাস্তবে managed switch-এর পাতায় প্রতিটি port-এর "বের হচ্ছে" (TX) সংখ্যা দেখুন। প্রায় সব port-এ **একই পরিমাণ** বের হলে সেটি flooding-এর সই।
:::

২. TCP দিয়ে ছবি পাঠালে এই সমস্যা হতো না। কেন?

::: details উত্তর
TCP-র প্রাপক একটু পরপর ACK পাঠায়। প্রতিটি ACK-এর প্রেরক recorder, তাই switch-এর ঘড়ি বারবার শূন্য হয়, নাম কাটা পড়ে না।
:::

## হাতে-কলমে

একটি ছোট পাহারাদার লিখুন, `watch.py`: সে প্রতি আধা সেকেন্ডে switch-এর খাতা পড়বে, আর তিন ধরনের খবর দেবে: নতুন কেউ এলে, কেউ port বদলালে, কেউ ভোলা হলে। পরীক্ষার জন্য laptop-কে কাউন্টারের MAC পরিয়ে দিন।

::: details সমাধান
```python [watch.py]
import subprocess
import time

known = {}
for _ in range(16):  # eight seconds
    book = {}
    out = subprocess.run("ip netns exec sw bridge fdb show br br0 dynamic".split(), capture_output=True, text=True).stdout
    for line in out.splitlines():
        words = line.split()
        book[words[0]] = words[2]
    for mac, port in book.items():
        if mac not in known:
            print("new      ", mac, "on", port, flush=True)
        elif known[mac] != port:
            print("MOVED    ", mac, "from", known[mac], "to", port, flush=True)
    for mac in known.keys() - book.keys():
        print("forgotten", mac, flush=True)
    known = book
    time.sleep(0.5)
```

```bash
lab recorder > /dev/null
ip -n sw link set dev br0 type bridge ageing_time 200
(sleep 1; on counter arping -q -c 1 -A -I eth0 192.168.1.10
 on laptop ip link set dev eth0 address 02:00:00:00:01:10
 sleep 1; on laptop arping -q -c 1 -A -I eth0 192.168.1.12) &
python3 watch.py
```

```text [আউটপুট]
new       02:00:00:00:01:10 on counter
MOVED     02:00:00:00:01:10 from counter to laptop
forgotten 02:00:00:00:01:10
```

`MOVED` লাইনটিই MAC flapping-এর এক ধাপ। বাস্তবের switch এটি log-এ লেখে, আর ভালো অফিসে সেই log থেকে কারও phone-এ খবর যায়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Switch কার MAC দেখে শেখে, প্রেরকের না প্রাপকের?
- Recorder কেন ভোলা পড়ল, ক্যামেরা কেন নয়?
- Unknown unicast flooding-এ চিঠি হারায় না। তাহলে ক্ষতি কী?
- Port security আর 802.1X-এর তফাত এক বাক্যে?

---

**পরের অধ্যায়:** [VLAN: এক switch, কয়েকটি ঘর](./vlans)
