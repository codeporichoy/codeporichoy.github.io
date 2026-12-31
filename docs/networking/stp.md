# ৩৬. STP: একটি বাড়তি তার, পুরো দোকান অচল

> **এই অধ্যায় শেষে পারবেন:** একটি বাড়তি তার কীভাবে পুরো অফিস অচল করে তা মেপে দেখাতে, চক্র (loop) হয়েছে কি না কয়েক সেকেন্ডে চিনতে, STP কোন তার বন্ধ রাখবে তা আগে থেকে বলে দিতে, আর কারও টেবিলের ছোট switch থেকে পুরো অফিসকে বাঁচাতে।
>
> **আগে জানা দরকার:** [Switch](./switching), [VLAN](./vlans)

## ঘটনাটি: গুছিয়ে রাখা মানুষ

বুধবার বিকেল। দোকানে একজন নতুন সহকারী, খুব গোছানো মানুষ। Switch-এর নিচে একটি নীল তার ঝুলছে দেখলেন, এক মাথা ওপরের switch-এ, অন্য মাথা খোলা। "কেউ খুলে ফেলেছে নিশ্চয়ই," ভেবে তিনি খোলা মাথাটি সামনের একটি খালি socket-এ লাগিয়ে দিলেন। ঠিকঠাক "ক্লিক" শব্দ হলো।

পাঁচ সেকেন্ডের মধ্যে কাউন্টারের কম্পিউটার জমে গেল। তারপর রান্নাঘরের পর্দা। তারপর Wi-Fi। Switch দুটির **সব আলো একসাথে** পাগলের মতো জ্বলতে-নিভতে লাগল।

রাফি রাউটার বন্ধ করে চালু করলেন। কিছু হলো না। Internet-এর লোককে ফোন করলেন। তিনি বললেন, "আমাদের দিকে সব ঠিক।" এক ঘণ্টা পরে হতাশ হয়ে রাফি switch-এর সব তার খুলে একটি একটি করে লাগাতে শুরু করলেন। নীল তারটি আর লাগানো হলো না, আর সব ভালো হয়ে গেল।

তুহিন এসে তারটি হাতে নিয়ে বললেন, "এমন একটি তার একবার আমার চেনা একটি অফিস অর্ধেক দিন বন্ধ রেখেছিল। তারের দোষ নয়। দোষ হলো, কেউ switch-দের **একে অপরের সাথে কথা বলতে** শেখায়নি।"

## সহজ উপমা: দুই পিয়নের অনন্ত নকল

দুই তলা, দুই পিয়ন, মাঝে একটি সিঁড়ি। কেউ বললেন, "এটি সবার জন্য।" নিচের পিয়ন নকল করে নিজের সব ঘরে দিলেন, আর একটি সিঁড়ি দিয়ে ওপরে। ওপরের পিয়ন সেটি তাঁর সব ঘরে দিলেন। শেষ।

এবার দ্বিতীয় একটি সিঁড়ি বানানো হলো। নিচের পিয়ন এখন **দুটি** সিঁড়ি দিয়েই নকল পাঠান। ওপরের পিয়ন প্রথম সিঁড়িতে একটি পেলেন, নিয়মমতো বাকি সব জায়গায় দিলেন, **দ্বিতীয় সিঁড়িতেও**। নিচের পিয়ন সেটি পেয়ে ভাবলেন নতুন চিঠি, আবার সবখানে দিলেন, প্রথম সিঁড়িতেও। দুজনের কেউ ভুল করছেন না। কিন্তু একটি চিঠি আর কোনো দিন শেষ হবে না।

[TTL-এর কথা](./nat) মনে আছে? IP চিঠিতে লেখা থাকে "আর কত হাত ঘুরতে পারব", শূন্য হলে মরে যায়। Switch-এর frame-এ **এমন কিছুই নেই**। ঘুরলে ঘুরতেই থাকে, যতক্ষণ না কেউ তার খোলে।

## ল্যাবে: ঝড় তোলা

ল্যাবে দ্বিতীয় তারটি মেঝেতে পড়ে আছে। আগে সুস্থ অবস্থা মাপি। `heard` বলে এক সেকেন্ডে ওই যন্ত্রের কাছে কয়টি frame এলো।

```bash
lab loop
heard() { local x=$(on $1 cat /sys/class/net/eth0/statistics/rx_packets); sleep 1; echo "$1 heard $(( $(on $1 cat /sys/class/net/eth0/statistics/rx_packets) - x )) frames in a second"; }
on counter ping -c 1 192.168.1.11 | grep loss
heard kitchen
```

```text [নমুনা আউটপুট]
counter --- ground --- upper --- kitchen. A second cable between the switches lies on the floor.
1 packets transmitted, 1 received, 0% packet loss, time 0ms
kitchen heard 0 frames in a second
```

শান্ত দোকান। এবার তারটি লাগাই, আর কাউন্টার থেকে **একটি মাত্র** প্রশ্ন করি, "১১ নম্বর কে?":

```bash
spare in
on counter arping -q -c 1 -w 1 -I eth0 192.168.1.11
heard kitchen
on counter ping -c 5 -i 0.2 -W 1 192.168.1.11 | grep loss
```

```text [নমুনা আউটপুট]
kitchen heard 23924 frames in a second
5 packets transmitted, 0 received, 100% packet loss, time 829ms
```

একটি প্রশ্ন, আর রান্নাঘর এক সেকেন্ডে শুনছে প্রায় চব্বিশ হাজার, তারপরের সেকেন্ডে আবার, তারপর আবার। Ping একটিও ফেরেনি। এর নাম **broadcast storm**। আমাদের ল্যাবের মাঝের তার ইচ্ছে করে ৮ Mbps-এ বাঁধা, তাই সংখ্যাটি "মাত্র" এত। বাস্তবের ১ Gbps তারে সেকেন্ডে পনেরো লাখ ছোট frame ঘুরতে পারে, আর প্রতিটি যন্ত্রের processor-কে প্রতিটি পড়ে দেখতে হয়, কারণ সেগুলো "সবার জন্য"। তাই কম্পিউটারগুলোও জমে যায়।

রান্নাঘর কী শুনছে?

```bash
spy kitchen eth0 "-e -c 3 arp" sleep 0.3 | grep who-has | cut -d, -f1,3-4
```

```text [আউটপুট]
02:00:00:00:01:10 > ff:ff:ff:ff:ff:ff, length 42: Request who-has 192.168.1.11 (ff:ff:ff:ff:ff:ff) tell 192.168.1.10, length 28
02:00:00:00:01:10 > ff:ff:ff:ff:ff:ff, length 42: Request who-has 192.168.1.11 (ff:ff:ff:ff:ff:ff) tell 192.168.1.10, length 28
```

একই প্রশ্ন, একই প্রেরক, বারবার। কাউন্টার কিন্তু অনেক আগেই চুপ।

আর ping কেন মরল, শুধু ভিড়ে? আরও একটি কারণ আছে, খাতায়:

```bash
for n in 1 2 3 4 5 6 7 8; do on upper bridge fdb show br br0 dynamic | awk '/01:10/ {print $3}'; sleep 0.1; done | sort | uniq
on ground bridge fdb show br br0 dynamic | grep 01:10 | cut -d' ' -f1-3
```

```text [নমুনা আউটপুট]
spare
02:00:00:00:01:10 dev upper
```

ওপরের switch-এর কাছে কাউন্টার কখনও `spare`-এর দিকে, কখনও `ground`-এর দিকে (আট বার দেখেছি, আপনার কাছে দুটি নামই আসতে পারে)। আর শেষ লাইনটি নিচের switch-এর। কাউন্টার তার নিজের port-এ লাগানো, অথচ switch ভাবছে সে দোতলার দিকে! কারণ কাউন্টারের নামে চিঠি বারবার দুই তার দিয়ে **ফিরে আসছে**, আর switch প্রতিবার নতুন করে "শিখছে"। এটিই [switch-এর অধ্যায়ের](./switching) MAC flapping। যাঁর উত্তর, তিনি পাশেই বসে, আর চিঠি যাচ্ছে উল্টো দিকে।

তার খুললেই সব থামে:

```bash
spare out; sleep 1
heard kitchen
on counter ping -c 1 -W 1 192.168.1.11 | grep loss
```

```text [নমুনা আউটপুট]
kitchen heard 0 frames in a second
1 packets transmitted, 1 received, 0% packet loss, time 0ms
```

### হাতে-কলমে চেনার লক্ষণ

চক্র হলে পরীক্ষা করার network-ই থাকে না। তাই চোখ আর কান লাগে:

- Switch-এর সব আলো **একই ছন্দে**, একটানা। স্বাভাবিক ভিড়ে আলো জ্বলে এলোমেলো।
- তার-লাগানো সবার একসাথে যায়, কারও একার নয়। এক মুহূর্তে শুরু।
- রাউটার বন্ধ করলেও যায় না, কারণ রাউটার এর অংশই নয়।
- Tcpdump-এ একই ARP প্রশ্ন হাজার বার।

তখন প্রথম কাজ: switch থেকে switch-এ যাওয়া তারগুলো একটি একটি করে খোলা। যেটি খুললে আলো শান্ত হয়, চক্রটি তার ভেতর দিয়ে।

## কিন্তু দ্বিতীয় তার তো দরকারও

সহজ উত্তর হতে পারত, "দুটি তার কখনও লাগাবেন না"। কিন্তু একটিমাত্র তার থাকলে সেটি কাটলেই দোতলা অন্ধ। আমরা চাই বাড়তি তারটি **লাগানো থাকুক, কিন্তু ঘুমিয়ে**, আর প্রথমটি মরলে জেগে উঠুক।

ঠিক এই কাজটি করে **STP** (Spanning Tree Protocol)। Switch-রা প্রতি দুই সেকেন্ডে একে অপরকে ছোট একটি চিঠি পাঠায়, **BPDU**: "আমি অমুক, আমার জানা নেতা তমুক, তাঁর কাছ থেকে আমি এত দূরে।" এই চিঠি মিলিয়ে সবাই একটি **গাছ** আঁকে, যার কোনো চক্র নেই। যে তার গাছে লাগে না, তার এক মাথা বন্ধ।

```bash
for s in ground upper; do ip -n $s link set dev br0 type bridge stp_state 1; done
spare in; settled ground upper
doors ground upper
on counter arping -q -c 1 -w 1 -I eth0 192.168.1.11
heard kitchen
on counter ping -c 1 -W 1 192.168.1.11 | grep loss
```

```text [নমুনা আউটপুট]
ground   counter    forwarding
ground   upper      forwarding
ground   spare      forwarding
upper    kitchen    forwarding
upper    ground     forwarding
upper    spare      blocking
kitchen heard 1 frames in a second
1 packets transmitted, 1 received, 0% packet loss, time 0ms
```

(`settled` অপেক্ষা করে সিদ্ধান্ত শেষ হওয়া পর্যন্ত, `doors` দেখায় প্রতিটি port-এর অবস্থা।) তার দুটিই লাগানো, কিন্তু ওপরের switch-এর `spare` দরজা `blocking`। একটি মাথা বন্ধ হওয়াই যথেষ্ট, চক্র আর নেই। (রান্নাঘর যে এক-আধটি frame শুনছে, সেটি STP-র নিজের চিঠি।) সেই গোছানো সহকারী এবার তার লাগালে কেউ টেরই পেতেন না।

তারে সেই চিঠিটি দেখি:

```bash
spy upper ground "-v -c 1 stp" sleep 2.5 | grep -oE 'root-id [^,]*|root-pathcost [0-9]*|hello-time [0-9.]*s|max-age [0-9.]*s|forwarding-delay [0-9.]*s'
```

```text [আউটপুট]
max-age 8.00s
hello-time 1.00s
forwarding-delay 4.00s
root-id 8000.02:00:00:00:00:01
root-pathcost 0
```

`root-id`-তে নেতার নাম, `root-pathcost`-এ নেতা থেকে দূরত্ব (শূন্য, কারণ নেতা নিজেই লিখেছেন)। সময়গুলো আমরা ল্যাবে ছোট করে রেখেছি, বাস্তবে সেগুলো ২, ২০ আর ১৫ সেকেন্ড। একটু পরে কাজে লাগবে।

## নেতা কে হয়: সবচেয়ে পুরোনো switch

গাছের একটি গোড়া লাগে, **root bridge**। ভোটের নিয়ম একটিই: যার **bridge ID** সবচেয়ে ছোট। সেটি দুই ভাগে, আগে `priority` (বাক্স থেকে সবার সমান, ৩২৭৬৮), তারপর MAC address।

সবার priority সমান হলে সিদ্ধান্ত নেয় MAC। আর কোম্পানিরা MAC দেয় ক্রম মেনে, তাই ছোট MAC মানে প্রায়ই **পুরোনো** যন্ত্র। গুদামের কোণে পড়ে থাকা দশ বছরের switch-টি হয়ে যায় পুরো অফিসের রাজা।

এতে কী আসে যায়? তিন switch-এর একটি বৃত্ত দেখি। `core` নতুন আর দ্রুত, `floor2` সবচেয়ে পুরোনো:

```bash
lab ring
settled core floor1 floor2
for s in core floor1 floor2; do echo "$s  id $(on $s cat /sys/class/net/br0/bridge/bridge_id)  root $(on $s cat /sys/class/net/br0/bridge/root_id)"; done
doors core floor1 floor2 | grep blocking
```

```text [আউটপুট]
core, floor1 and floor2: a ring of three switches. counter is on core, kitchen on floor1, manager on floor2.
core  id 8000.02000000cc30  root 8000.02000000cc10
floor1  id 8000.02000000cc20  root 8000.02000000cc10
floor2  id 8000.02000000cc10  root 8000.02000000cc10
core     floor1     blocking
```

তিনজনই একমত, নেতা `...cc10`, মানে `floor2`। বন্ধ হয়েছে `core` আর `floor1`-এর মাঝের তার। তাই কাউন্টার (`core`-এ) থেকে রান্নাঘরে (`floor1`-এ) যেতে সরাসরি তার থাকতেও চিঠি ঘুরছে পুরোনো `floor2` হয়ে:

```bash
on counter ping -c 1 192.168.1.11 > /dev/null  # let the switches learn first
spy floor2 core icmp on counter ping -c 1 -W 1 192.168.1.11 | grep -c ICMP
```

```text [আউটপুট]
2
```

দুটি packet, যাওয়া আর আসা, দুটিই গেছে তৃতীয় তলার পুরোনো switch-এর ভেতর দিয়ে। কোনো error নেই, শুধু অকারণে ধীর। আর ওই পুরোনো switch-টি কেউ বন্ধ করলে সবার গাছ নতুন করে আঁকতে হয়।

নেতা কে হবেন, তা ভাগ্যের হাতে ছাড়বেন না। যে switch মাঝখানে আর সবচেয়ে ভালো, তার `priority` কমিয়ে দিন (৪০৯৬-এর গুণিতকে):

```bash
ip -n core link set dev br0 type bridge priority 4096
sleep 3; settled core floor1 floor2; sleep 6
echo "root $(on floor1 cat /sys/class/net/br0/bridge/root_id)"
doors core floor1 floor2 | grep blocking
on counter ping -c 1 192.168.1.11 > /dev/null
spy floor2 core icmp on counter ping -c 1 -W 1 192.168.1.11 | grep -c ICMP
```

```text [আউটপুট]
root 1000.02000000cc30
floor1   floor2     blocking
1
```

(`1000` হলো ৪০৯৬-এর hexadecimal।) এখন `core` নেতা, দুই তলার দুটি তারই তার সাথে সোজা, আর ঘুমিয়ে আছে দুই তলার মাঝের তার। Ping আর `floor2`-তে যায় না (`0`)।

শেষের `sleep 6` কেন? গাছ বদলালে switch-দের খাতা এক মুহূর্তে **ভুল** হয়ে যায়: `core` তখনও ভাবে রান্নাঘর `floor2`-এর দিকে, অথচ ওই পথ এইমাত্র বন্ধ হয়েছে। চিঠি তখন কানাগলিতে যায়। তাই গাছ বদলানোর খবর (**topology change**) পেলে সবাই কিছুক্ষণের জন্য পাঁচ মিনিটের বদলে কয়েক সেকেন্ডেই ভুলতে শুরু করে। আমরা সেই ভোলার জন্যই অপেক্ষা করলাম। দরজা খোলা, তবু আরও কয়েক সেকেন্ড কথা হয় না, এমন দেখলে কারণ এটিই।

বাকি port কে খুলবে, তার নিয়মও এক লাইনে: প্রতিটি switch নেতার কাছে যাওয়ার **সবচেয়ে সস্তা** পথটি রাখে। দ্রুত তারের খরচ (cost) কম। সমান হলে ছোট ID জেতে।

## তার কাটলে কী হয়, আর কতক্ষণ

এবার আসল পরীক্ষা। রান্নাঘর থেকে অনবরত ping চলছে, প্রতি সেকেন্ডে দশটি। মাঝপথে `core` আর `floor1`-এর তার কেটে দিই:

```bash
(on kitchen ping -c 120 -i 0.1 -W 1 192.168.1.10 > /tmp/calls &)
sleep 1; ip -n core link set dev floor1 down; sleep 1
doors floor1
sleep 11.5; grep loss /tmp/calls
doors floor1
ip -n core link set dev floor1 up  # and mend the cable again
```

```text [নমুনা আউটপুট]
floor1   kitchen    forwarding
floor1   core       disabled
floor1   floor2     listening
120 packets transmitted, 39 received, 67.5% packet loss, time 12377ms
floor1   kitchen    forwarding
floor1   core       disabled
floor1   floor2     forwarding
```

ঘুমন্ত তারটি (`floor1 floor2`) জেগেছে, কেউ হাত দেয়নি। কিন্তু সঙ্গে সঙ্গে নয়। মাঝে সেটি `listening`-এ ছিল, তারপর `learning`, তারপর `forwarding`। কেন এই দেরি? কারণ তাড়াহুড়ো করে দরজা খুললে, আর অন্য কোথাও খবর পৌঁছাতে দেরি হলে, এক মুহূর্তের জন্য চক্র হতে পারে। আর এক মুহূর্তেই ঝড় যথেষ্ট।

ল্যাবে দুই ধাপ ৪ সেকেন্ড করে, মোট প্রায় ৮। বাস্তবে ১৫ করে, মোট **৩০ সেকেন্ড**, আর তার না কেটে দূরের কোনো switch চুপ হয়ে গেলে আরও ২০ সেকেন্ড, মোট পঞ্চাশের মতো।

১৯৯০-এর জন্য ভালো, আজকের জন্য নয়। তাই ২০০১ সালে এলো **RSTP** (802.1w): switch-রা ঘড়ি দেখে অপেক্ষা না করে সরাসরি একে অপরকে জিজ্ঞেস করে, "আমি খুলি? তুমি বন্ধ আছ তো?" সাধারণত এক সেকেন্ডের কমে শেষ। আজকের প্রায় সব managed switch-এ এটি শুরু থেকেই চালু, নয়তো একটি setting দূরে। কয়েকটি VLAN-এর জন্য আলাদা গাছ চাইলে **MSTP**। (Linux-এর ভেতরের STP পুরোনোটি, তাই ল্যাবে আমরা ধীরটিই দেখছি।)

### সকালের কম্পিউটার, যে ঠিকানা পায় না

এই ৩০ সেকেন্ডের একটি বিখ্যাত ভুক্তভোগী আছে: সাধারণ কম্পিউটার। Switch তো জানে না নতুন লাগানো তারের ওপারে কম্পিউটার নাকি আরেকটি switch। তাই সে সবার জন্যই অপেক্ষা করে:

```bash
ip -n floor2 link set dev manager down; ip -n floor2 link set dev manager up
start=$(date +%s)
until on manager ping -c 1 -W 1 192.168.1.10 > /dev/null; do sleep 0.2; done
echo "manager could speak after $(( $(date +%s) - start )) seconds"
```

```text [নমুনা আউটপুট]
manager could speak after 9 seconds
```

বাস্তবে ত্রিশ। কম্পিউটার চালু হয়ে DHCP-কে ডাকল, কেউ শুনল না, কয়েকবার ডেকে হাল ছেড়ে নিজেকে `169.254.…` ঠিকানা দিল ([DHCP](./dhcp-basics))। তারের আলো জ্বলছে, তবু "network নেই"। এক মিনিট পরে তার খুলে লাগালে আবার একই।

প্রতিকার: যে port-এ শুধু সাধারণ যন্ত্র থাকবে, তাকে **PortFast** (অন্য নাম edge port) বলে দেওয়া, "এখানে অপেক্ষা কোরো না"। Linux-এর ভেতরের STP-তে এই সুবিধা নেই, তাই ল্যাবে দেখাতে পারছি না। কিন্তু প্রায় প্রতিটি managed switch-এ আছে।

## নিজের switch নিয়ে আসা মানুষ

PortFast-এর একটি বিপদ আছে। "এখানে শুধু কম্পিউটার" বলে দিলাম, আর কেউ টেবিলের নিচে নিজের একটি switch লাগিয়ে দিলেন। আরও খারাপ: সেই switch-এর priority যদি খুব ছোট হয়?

```bash
_office box
ip -n box link set dev br0 type bridge stp_state 1 priority 0
_join floor2 box; sleep 2; settled core floor1 floor2 box
echo "root $(on core cat /sys/class/net/br0/bridge/root_id)"
doors core floor1 floor2 | grep blocking
```

```text [আউটপুট]
root 0000.02000000000b
floor1   core       blocking
```

`0000…`, নতুন রাজা একটি অচেনা বাক্স! কোনো password লাগেনি, কেউ জিজ্ঞেস করেনি। আর গাছ বদলে গেছে, বন্ধ তারটিও অন্য জায়গায়। অফিসের কথা এখন অকারণে ঘুরছে। কেউ ইচ্ছে করে করলে সে মাঝপথে বসে সব শুনতেও পারত।

তাই নিয়ম: **যে port-এ মানুষ বসেন, সেখানে BPDU আসা মানেই গোলমাল।** এলেই port বন্ধ, নাম **BPDU guard**:

```bash
on floor2 bridge link set dev box guard on
sleep 2.5; doors floor2 | grep box
sleep 9; settled core floor1 floor2
echo "root $(on core cat /sys/class/net/br0/bridge/root_id)"
```

```text [আউটপুট]
floor2   box        disabled
root 1000.02000000cc30
```

বাক্সের port `disabled`, `core` আবার নেতা। Port-টি নিজে নিজে আর খুলবে না। কেউ এসে কারণ দেখে হাতে খুলবেন। (Cisco-তে অবস্থার নাম `err-disabled`। "আমার socket হঠাৎ মরে গেছে" শুনলে এটি দেখুন।)

ভালো কথা, এই একই পাহারা আরেকটি খুব সাধারণ ঘটনাও ধরে: কারও টেবিলের কম দামের switch-এ একটি তারের **দুই মাথাই** লাগানো। ওই switch নিজে STP জানে না, কিন্তু আমাদের পাঠানো BPDU তার ভেতর ঘুরে আমাদের কাছেই ফিরে আসে। Port দেখে, "এখানে BPDU!", আর বন্ধ। (শেষের "হাতে-কলমে" অংশে এটিই নিজে করে দেখবেন।)

এর এক ভাই আছে, **root guard**: "এই port-এ switch থাকতে পারে, কিন্তু নেতা এদিক থেকে আসতে পারবে না।" যে port-এ অন্য বিভাগের switch আসে, সেখানে এটি।

## রহস্যের সমাধান

বুধবার বিকেলে ফিরে যাই। দুটি switch-ই managed ছিল, STP-ও জানত। কিন্তু কেউ একজন কখনও "কম্পিউটার চালু হতে দেরি হয়" দেখে STP **পুরোটাই বন্ধ** করে দিয়েছিলেন। ৩০ সেকেন্ডের বিরক্তি সারাতে গিয়ে তিনি আগুন নেভানোর যন্ত্রটি ফেলে দিয়েছেন। ঠিক ওষুধ ছিল PortFast।

তুহিন চারটি কাজ করলেন: STP (RSTP) চালু, মাঝের switch-এর priority ৪০৯৬, টেবিলের port-গুলোতে PortFast আর BPDU guard, আর নীল তারটি আবার লাগালেন। সেটি এখন লাগানোই থাকে, ঘুমিয়ে।

## বলুন তো, কী হবে?

১. `core` আর `floor1`-এর মাঝে দুটি তার, STP চালু, দুটিই ১ Gbps। মোট কত গতি পাবেন?

::: details উত্তর
১ Gbps। দ্বিতীয়টি ঘুমিয়ে, শুধু বিপদের জন্য। দুটিকে **একসাথে** খাটাতে হলে switch-দের বোঝাতে হবে যে দুটি তার আসলে একটি। সেটিই [পরের অধ্যায়](./etherchannel)।
:::

২. STP চালু অফিসে নতুন একটি switch যোগ হলো, আর তখনই সবার network কয়েক সেকেন্ড থামল। চক্র তো হয়নি। কী হলো?

::: details উত্তর
সম্ভবত নতুন switch-এর bridge ID সবচেয়ে ছোট, তাই সে নেতা হয়ে গেছে, আর পুরো গাছ নতুন করে আঁকা হয়েছে। যাদের port বদলেছে, তারা listening আর learning পার করেছে। নেতার priority আগে থেকেই ঠিক করা থাকলে নতুন কেউ এভাবে সিংহাসনে বসতে পারত না।
:::

## সাধারণ ভুল

১. **দেরি কমাতে STP বন্ধ করা।** দেরির ওষুধ PortFast আর RSTP।

২. **নেতা ভাগ্যের হাতে ছাড়া।** দুই মিনিটের কাজ, একটি সংখ্যা। দ্বিতীয় সেরা switch-কে ৮১৯২ দিন, যাতে নেতা মরলে কে বসবেন তাও ঠিক থাকে।

৩. **PortFast দেওয়া port-এ BPDU guard না দেওয়া।** দুটি সব সময় জোড়ায়। "এখানে শুধু কম্পিউটার" একটি বিশ্বাস, guard সেই বিশ্বাসের পাহারা।

## পাঁচ লাইনে সারাংশ

- Frame-এর TTL নেই, তাই switch-দের চক্রে একটি broadcast অনন্তকাল ঘোরে আর বাড়ে।
- লক্ষণ: সবার একসাথে যায়, সব আলো এক ছন্দে, একই ARP হাজার বার, MAC এক port থেকে আরেক port-এ লাফায়।
- STP বাড়তি তারকে ঘুম পাড়ায়, দরকারে জাগায়। BPDU হলো switch-দের কথা।
- নেতা হয় সবচেয়ে ছোট bridge ID, না ঠিক করলে প্রায়ই সবচেয়ে পুরোনো switch।
- মানুষের port: PortFast আর BPDU guard। Switch-দের মাঝে: RSTP।

## নিজেকে যাচাই করুন

১. ঝড়ের সময় ping ফেরে না, এর দুটি আলাদা কারণ বলুন।

::: details উত্তর
এক, তার ভরে গেছে, সারিতে জায়গা নেই, তাই চিঠি পড়ে যায়। দুই, switch-এর খাতা ভুল: কাউন্টারের MAC ভুল port-এ লেখা, তাই উত্তর ভুল দিকে যায়। দ্বিতীয়টি কম ভিড়েও ঘটে।
:::

২. STP-তে তারের একটি মাথা `blocking`। সেই মাথা কি BPDU শোনে?

::: details উত্তর
শোনে, আর শুনতেই হবে। Blocking মানে সাধারণ চিঠি নেয় না, দেয়ও না, কিন্তু BPDU শুনতে থাকে। যেদিন BPDU আসা বন্ধ হয়, সেদিনই বোঝে ওপাশে কিছু মরেছে, আর জাগে। শোনার তার একমুখী নষ্ট হলে (fiber-এ হয়) তাই ভুল করে জেগে উঠে চক্র বানাতে পারে।
:::

## হাতে-কলমে

টেবিলের নিচের সেই কম দামের switch-টি বানান, যার একটি তারের দুই মাথাই নিজের গায়ে লাগানো। প্রথমে STP ছাড়া দেখুন কাউন্টারের কী হয়, তারপর STP আর BPDU guard দিয়ে।

::: details সমাধান
```bash
lab loop > /dev/null
_office dumb
ip -n dumb link set dev br0 type bridge vlan_filtering 0
_join ground dumb
_wire dumb x1 02:00:00:00:00:91 dumb x2 02:00:00:00:00:92
both_ends() { for x in x1 x2; do on dumb tc qdisc replace dev $x root tbf rate 8mbit burst 8k limit 40k; ip -n dumb link set dev $x master br0; ip -n dumb link set dev $x $1; done; sleep 1.5; }
both_ends up
on counter arping -q -c 1 -w 1 -I eth0 192.168.1.11; sleep 0.5
echo "-- no STP. The switch believes that counter sits here:"
on ground bridge fdb show br br0 dynamic | grep 01:10 | cut -d' ' -f2-3
both_ends down
ip -n ground link set dev br0 type bridge stp_state 1
on ground bridge link set dev dumb guard on
settled ground
both_ends up; sleep 1.5
echo "-- STP and the guard:"
doors ground | grep dumb
on counter ping -c 5 -i 0.2 -W 1 192.168.1.11 | grep loss | cut -d, -f1-3
```

```text [আউটপুট]
-- no STP. The switch believes that counter sits here:
dev dumb
-- STP and the guard:
ground   dumb       disabled
5 packets transmitted, 5 received, 0% packet loss
```

একজনের টেবিলের ভুল তাঁর টেবিলেই থেমে গেছে। তিনি ফোন করবেন, "আমার network নেই", আর সেটিই হওয়া উচিত: একজনের, সবার নয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একটি broadcast কেন কখনও মরে না?
- তিন switch-এর বৃত্তে কোন তারটি ঘুমাবে, কীভাবে আগে থেকে বলবেন?
- PortFast কাকে বাঁচায়, BPDU guard কাকে?
- "STP বন্ধ করে দিয়েছি, এখন কম্পিউটার তাড়াতাড়ি ওঠে।" আপনি কী বলবেন?

---

**পরের অধ্যায়:** [EtherChannel ও LACP: দুটি তার, একটি দড়ি](./etherchannel)
