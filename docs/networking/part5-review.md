# Part 5 রিভিশন: ছয়টি বিকল অফিস

> **এই পাতা শেষে পারবেন:** "অফিসের network চলে না" নালিশ শুনে কে কে পায় না সেই তালিকা থেকেই রোগের দিক ঠিক করতে, আর switch-এর খাতা, VLAN-এর তালিকা, port-এর অবস্থা আর তারের জোড়া দেখে প্রমাণ দিতে।
>
> **আগে জানা দরকার:** অধ্যায় [৩৩](./switching) থেকে [৩৯](./wifi-roaming)

## এক পাতায় পুরো Part

একজন অতিথি দোতলায় phone খুলে দোকানের Wi-Fi-তে ঢুকলেন, আর একটি website চাইলেন। কেবল অফিসের ভেতরেই কত কিছু ঘটল:

1. Phone সবচেয়ে ভালো access point-টি বাছল, তারপর নিজের পালার জন্য বাতাস খালি হওয়ার অপেক্ষা করল ([অধ্যায় ৩৮](./wifi-air))।
2. নামটি ছিল "অতিথি", তাই access point চিঠিতে ৩০ নম্বর টিকিট সেঁটে তারে দিল ([অধ্যায় ৩৯](./wifi-roaming))।
3. দোতলার switch প্রেরকের MAC দেখে টুকে রাখল, "এই phone, এই port-এ" ([অধ্যায় ৩৩](./switching))।
4. দুই তলার মাঝের তারের তালিকায় ৩০ আছে, তাই চিঠি নামল ([অধ্যায় ৩৪](./vlans))।
5. মাঝের তারটি আসলে দুটি, এক দড়িতে বাঁধা; hash বলল কোনটিতে যাবে ([অধ্যায় ৩৭](./etherchannel))। আরেকটি বাড়তি পথ ঘুমিয়ে আছে, যাতে চক্র না হয় ([অধ্যায় ৩৬](./stp))।
6. রাউটার টিকিট খুলে দেখল ৩০ নম্বর ঘর, নিয়ম মিলিয়ে দেখল internet-এ যেতে পারে, ক্যামেরার ঘরে পারে না ([অধ্যায় ৩৫](./inter-vlan))।

এই Part-এর প্রায় সব রোগ **নীরব**: কোনো error নেই, আলো জ্বলে। তাই প্রথম প্রশ্ন সব সময়: **কে পায়, কে পায় না?** তালিকাটির আকারই অর্ধেক উত্তর:

| কারা পায় না | আগে দেখুন |
|---|---|
| একজন | তাঁর port: কোন VLAN, খোলা না বন্ধ |
| এক ঘরের সবাই, এক তলায় | মাঝের trunk-এর তালিকা |
| স্থির অর্ধেক | জোড়া তারের একটি আধমরা |
| সবাই, এক মুহূর্তে | চক্র |
| কেউ না, শুধু সবাই ধীর | পথ (STP-র নেতা), flooding, বা বাতাস |

## Project: ছয়টি ফোন

[আগের মতোই](./part1-review) নিয়ম: অনুমান লিখুন, প্রমাণ জোগাড় করুন, এক বাক্যে কারণ বলুন, তারপর সারান। `lab.sh` খুলে দেখবেন না। ল্যাবের switch-গুলোর নাম `ground` আর `upper`, অথবা case-এর লেখায় যা আছে। `doors <switch>` দেখায় port-এর অবস্থা।

### Case ২৫: জানালার পাশের টেবিল

```bash
lab case25
```

```text [আউটপুট]
Case 25. Mitu moved her desk to the window this morning. The light of her socket is on, but nothing opens.
```

::: details ইঙ্গিত
মিতুর কম্পিউটার বদলায়নি, তার ঠিকানাও (`192.168.10.10`) না। বদলেছে কোন socket। সেই socket কোন ঘরের?
:::

::: details সমাধান
```bash
on counter ping -c 1 -W 1 192.168.10.1 | grep loss
on ground bridge vlan show | grep -E "counter|guest"
```

```text [আউটপুট]
1 packets transmitted, 0 received, 100% packet loss, time 0ms
counter           30 PVID Egress Untagged
guest             30 PVID Egress Untagged
```

মিতু আর অতিথি একই ঘরে, ৩০ নম্বরে! জানালার পাশের socket-টি অতিথিদের জন্য সাজানো ছিল। মিতু "১০.১ কে?" বলে ডাকছেন, আর সেই ঘরে ১০.১ নামে কেউ নেই। তাঁর ঠিকানা হাতে লেখা, তাই ভুলটি আরও লুকিয়ে ছিল। DHCP থাকলে নতুন ঠিকানা `192.168.30.x` দেখেই ঘরটি চেনা যেত।

```bash
access ground counter 10
on counter curl -s -m 3 http://rinacafe.example/
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
```

**এক বাক্যে:** নতুন socket-টি অতিথিদের VLAN-এর।
:::

### Case ২৬: সবাই, এক সেকেন্ডে

```bash
lab case26
```

```text [আউটপুট]
Case 26. Everybody, both floors: it all stopped in the same second. Somebody was tidying up under the desk.
```

::: details ইঙ্গিত
কেউ কিছু পাঠাচ্ছে না, তবু `kitchen`-এর card-এ সেকেন্ডে কয়টি frame ঢুকছে গুনে দেখুন। দুই switch-এর মাঝে কয়টি তার?
:::

::: details সমাধান
```bash
frames() { local x=$(on kitchen cat /sys/class/net/eth0/statistics/rx_packets); sleep 1; echo $(( $(on kitchen cat /sys/class/net/eth0/statistics/rx_packets) - x )); }
[ $(frames) -gt 1000 ] && echo "a storm: thousands of frames a second, and nobody is talking"
doors ground upper | grep -vE "counter|kitchen"
on ground cat /sys/class/net/br0/bridge/stp_state
```

```text [আউটপুট]
a storm: thousands of frames a second, and nobody is talking
ground   upper      forwarding
ground   spare      forwarding
upper    ground     forwarding
upper    spare      forwarding
0
```

দুটি তার, চারটি দরজাই `forwarding`, আর `stp_state` শূন্য, মানে STP বন্ধ। একটি পুরোনো ARP প্রশ্ন অনন্তকাল ঘুরছে। আগে আগুন নেভান (তার খুলুন), তারপর কারণ সারান (STP চালু), তারপর তারটি ফেরত দিন, কারণ বাড়তি তার আসলে ভালো জিনিস:

```bash
spare out; sleep 1
for s in ground upper; do ip -n $s link set dev br0 type bridge stp_state 1; done
spare in; settled ground upper
doors ground upper | grep blocking
on counter ping -c 1 -W 1 192.168.1.11 | grep loss
```

```text [আউটপুট]
upper    spare      blocking
1 packets transmitted, 1 received, 0% packet loss, time 0ms
```

**এক বাক্যে:** বাড়তি তারে চক্র হয়েছে, আর STP বন্ধ থাকায় কেউ থামায়নি।
:::

### Case ২৭: তৃতীয় তলার পুরোনো যন্ত্র

```bash
lab case27
```

```text [আউটপুট]
Case 27. The kitchen (floor1) copies files from the counter (core) four times slower, since an old switch (floor2) was added for a third floor.
```

::: details ইঙ্গিত
`core` থেকে `floor1`-এ সরাসরি দ্রুত তার আছে। চিঠি কি সেটি দিয়েই যাচ্ছে? কোন তারটি ঘুমিয়ে, আর নেতা কে?
:::

::: details সমাধান
```bash
speed() { on counter pkill iperf3; (on counter iperf3 -s -D > /dev/null); sleep 0.3; on kitchen iperf3 -c 192.168.1.10 -t 3 -R -f m | awk '/receiver/ {printf "%.0f Mbps\n", $(NF-2)}'; }
speed
doors core floor1 floor2 | grep blocking
for s in core floor1 floor2; do echo "$s $(on $s cat /sys/class/net/br0/bridge/bridge_id)"; done
echo "root: $(on core cat /sys/class/net/br0/bridge/root_id)"
```

```text [নমুনা আউটপুট]
2 Mbps
core     floor1     blocking
core 8000.02000000cc30
floor1 8000.02000000cc20
floor2 8000.02000000cc10
root: 8000.02000000cc10
```

ঘুমিয়ে আছে সবচেয়ে **ভালো** তারটিই, `core` আর `floor1`-এর মাঝেরটি। কারণ নতুন আসা পুরোনো switch-টির MAC সবচেয়ে ছোট, তাই সে-ই নেতা, আর সবাই তার কাছে যাওয়ার পথটি খোলা রেখেছে। রান্নাঘরের file এখন তৃতীয় তলা ঘুরে, দুটি ধীর তার পেরিয়ে আসে।

```bash
ip -n core link set dev br0 type bridge priority 4096
sleep 3; settled core floor1 floor2
doors core floor1 floor2 | grep blocking
```

```text [আউটপুট]
floor1   floor2     blocking
```

Switch-দের খাতায় এখনো পুরোনো পথের MAC লেখা। নিজে থেকে ভুলতে তারা আধা মিনিট বা তার বেশি নেয়, আর ততক্ষণ চিঠি ভুল দরজায় যায়। আমরা অপেক্ষা না করে খাতা মুছে দিই (`fdb_flush`), তারপর আবার মাপি:

```bash
for s in core floor1 floor2; do ip -n $s link set dev br0 type bridge fdb_flush; done
speed
```

```text [নমুনা আউটপুট]
7 Mbps
```

**এক বাক্যে:** পুরোনো switch-টি STP-র নেতা হয়ে সবাইকে ধীর পথে ঘোরাচ্ছে।
:::

### Case ২৮: জোড় আর বিজোড়

```bash
lab case28
```

```text [আউটপুট]
Case 28. pc2 and pc4 cannot find the backup server (nas, 192.168.1.9). pc1 and pc3 can. All the lights are on.
```

::: details ইঙ্গিত
চারজনের ঠিক অর্ধেক, আর সব সময় একই দুজন। Server পর্যন্ত কয়টি পথ? `/proc/net/bonding/bond0` পড়ুন, আর দেখুন কোন তারে কিছু **আসছে**।
:::

::: details সমাধান
```bash
for pc in pc1 pc2 pc3 pc4; do on $pc ping -c 1 -W 1 192.168.1.9 > /dev/null && echo "$pc yes" || echo "$pc no"; done
on nas grep -E "Mode|Interface|MII Status" /proc/net/bonding/bond0
for c in cable1 cable2; do
  x=$(on nas cat /sys/class/net/$c/statistics/rx_packets); for pc in pc1 pc2 pc3 pc4; do on $pc ping -c 2 -i 0.2 -W 1 192.168.1.9 > /dev/null; done
  [ $(on nas cat /sys/class/net/$c/statistics/rx_packets) -gt $x ] && echo "$c: something arrives" || echo "$c: silence"
done
```

```text [আউটপুট]
pc1 yes
pc2 no
pc3 yes
pc4 no
Bonding Mode: load balancing (xor)
MII Status: up
Slave Interface: cable1
MII Status: up
Slave Interface: cable2
MII Status: up
cable1: something arrives
cable2: silence
```

দুটি তারেরই `MII Status: up`, কিন্তু `cable2` দিয়ে কিছুই আসছে না। ধরনটি `load balancing (xor)`, মানে static: কেউ কারও খোঁজ নেয় না। জোড় MAC-এর দুজন ওই তারের ভাগে পড়েছেন। এখনই কাজ চালাতে মরা তারটি নামিয়ে দিন, তাহলে সবাই ভালোটিতে যাবেন। তারপর তার সারিয়ে দুই পাশে LACP:

```bash
for m in nas sw; do ip -n $m link set dev cable2 down; done; sleep 1
for pc in pc1 pc2 pc3 pc4; do on $pc ping -c 1 -W 1 192.168.1.9 > /dev/null && echo "$pc yes" || echo "$pc no"; done
```

```text [আউটপুট]
pc1 yes
pc2 yes
pc3 yes
pc4 yes
```

**এক বাক্যে:** জোড়া তারের একটি আলো জ্বালিয়ে মরে আছে, আর static জোড়া তা জানে না।
:::

### Case ২৯: নিয়ম ঠিক, তবু

```bash
lab case29
```

```text [আউটপুট]
Case 29. The rules on the router are right, and still a guest opened the camera's page. The laptop of the guest has a second address now, 192.168.40.66.
```

::: details ইঙ্গিত
রাউটারের নিয়ম সত্যিই ঠিক। তাহলে অতিথির চিঠি কি রাউটার হয়েই যাচ্ছে? Switch-কে জিজ্ঞেস করুন, ক্যামেরার MAC (`...01:90`) সে **কোন কোন ঘরে** চেনে।
:::

::: details সমাধান
```bash
on guest curl -s -m 2 http://192.168.40.90:8080/
spy router lan "-e vlan and tcp" on guest curl -s -m 2 http://192.168.40.90:8080/ | grep -c 8080
on ground bridge fdb show br br0 dynamic | grep 01:90 | cut -d' ' -f1-5 | sort
on ground bridge vlan show | grep -E "port7|port8"
```

```text [আউটপুট]
camera 1: the cash desk
0
02:00:00:00:01:90 dev camera vlan 40
02:00:00:00:01:90 dev port7 vlan 30
port8             40 PVID Egress Untagged
port7             30 PVID Egress Untagged
```

পাতাটি খুলেছে, অথচ রাউটার একটি packet-ও দেখেনি (`0`)। ক্যামেরার MAC **দুই** ঘরে: ৪০ নম্বরে তার নিজের port-এ, আর ৩০ নম্বরে `port7`-এ! একটি যন্ত্রের দুই ঘরে থাকার কথা নয়। `port7` ৩০ নম্বরের, `port8` ৪০ নম্বরের, আর কেউ দুটিকে একটি ছোট তার দিয়ে জুড়ে দিয়েছেন। দুই ঘরের মাঝের দেয়ালে একটি ফুটো।

VLAN আছে switch-এর মাথায়, তারের জগৎ তা জানে না। টিকিট খোলা সাদা খাম এক ঘর থেকে বেরিয়ে তার বেয়ে আরেক ঘরে ঢুকলে switch তাকে নতুন ঘরের চিঠিই ভাবে।

```bash
for x in port7 port8; do ip -n ground link set dev $x down; done
on guest curl -s -m 2 http://192.168.40.90:8080/ || echo "guest cannot reach the camera"
```

```text [আউটপুট]
guest cannot reach the camera
```

ব্যবহার না হওয়া port বন্ধ রাখলে এই তারটি কোনো দিন কাজই করত না।

**এক বাক্যে:** একটি ছোট তার ৩০ আর ৪০ নম্বর ঘরকে রাউটার ছাড়াই জুড়ে দিয়েছে।
:::

### Case ৩০: দ্বিতীয় socket

```bash
lab case30
```

```text [আউটপুট]
Case 30. The manager put a small switch (desk) between the wall and the computer, to get a second socket. Since then the manager has no network at all.
```

::: details ইঙ্গিত
দেয়ালের দিকের port-টির অবস্থা দেখুন। তার লাগানো, তবু বন্ধ? কে বন্ধ করল, আর ছোট switch-টি কী বলছিল?
:::

::: details সমাধান
```bash
doors ground
on ground bridge -d link show dev desk | grep -o 'guard [a-z]*' | head -1
sleep 7; spy desk ground stp sleep 3 | grep -q 'STP 802.1d' && echo "the small switch speaks STP"
```

```text [আউটপুট]
ground   counter    forwarding
ground   desk       disabled
guard on
the small switch speaks STP
```

`guard on` আর `disabled` পাশাপাশি: BPDU guard তার কাজ করেছে। Manager-এর ছোট switch STP-র চিঠি পাঠাচ্ছিল, আর মানুষের port-এ সেটি আসা মানা। (একা হয়ে গেলে কয়েক সেকেন্ড পরে সে নিজেকেই নেতা ভেবে আবার চিঠি পাঠাতে থাকে, তাই `sleep 7`।)

লোভ হবে guard তুলে দেওয়ার। করবেন না, তাহলে পরের জনের চক্রও ঢুকে পড়বে। ভালো পথ: তাঁকে দ্বিতীয় একটি socket দিন। আপাতত ছোট switch-টির STP বন্ধ করে (বা এমন switch দিয়ে, যা STP বলেই না) port-টি হাতে খুলুন:

```bash
ip -n desk link set dev br0 type bridge stp_state 0
ip -n ground link set dev desk down; ip -n ground link set dev desk up
sleep 1; settled ground; sleep 1
doors ground | grep desk
on manager ping -c 1 -W 1 192.168.1.10 | grep loss
```

```text [আউটপুট]
ground   desk       forwarding
1 packets transmitted, 1 received, 0% packet loss, time 0ms
```

**এক বাক্যে:** ছোট switch-এর BPDU দেখে BPDU guard port-টি বন্ধ করে দিয়েছে।
:::

## কত পেলেন?

| ঠিক | মানে |
| --- | --- |
| ৬ | অফিসের ভেতরের network এখন আপনার হাতের তালু। এবার দূরের পথে, [Part ৬](./routing-basics)-এর জন্য তৈরি |
| ৪-৫ | যেটি আটকেছে সেই অধ্যায়টি আবার পড়ুন, case-টি পরশু আবার করুন |
| ০-৩ | [অধ্যায় ৩৩](./switching) থেকে আবার, এবার প্রতিটি আউটপুট নিজে জোরে পড়ে |

## মিশ্র প্রশ্ন

উত্তর না দেখে, জোরে বলে।

**১. একই MAC একবার `port 2`-এ, একবার `port 9`-এ। তিনটি আলাদা কারণ বলুন, যার একটি একেবারে স্বাভাবিক।**

::: details উত্তর
স্বাভাবিক: phone এক access point থেকে আরেকটিতে গেছে (একবার বদলায়, বারবার নয়)। অস্বাভাবিক: চক্র, আর এক পাশে জোড়া তার অন্য পাশে জোড়া নয়। কতবার বদলাচ্ছে, সেটিই তফাত।
:::

**২. নতুন VLAN 50 বানালেন। দোতলার যন্ত্রগুলো `169.254.…` ঠিকানা পাচ্ছে। পথে কোন কোন জায়গা দেখবেন, ক্রমে?**

::: details উত্তর
যন্ত্রের access port কি ৫০-এ? দোতলা থেকে নিচতলার trunk-এর **দুই** মাথায় ৫০ আছে? রাউটারের দিকের trunk-এ? রাউটারে `lan.50` আছে, চালু? DHCP-র খাতায় ওই ঘরের পাতা আছে? রাউটারের `input` নিয়ম ওই ঘর থেকে ৬৭ নম্বর নেয়? `spy … "-e vlan 50"` নিয়ে এক ধাপ করে এগোলে কোথায় মরছে বেরিয়ে আসে।
:::

**৩. দুটি তার: একটি অফিসে STP একটিকে ঘুম পাড়িয়েছে, আরেক অফিসে দুটি LACP-তে জোড়া। একটি তার কাটলে দুই অফিসে কে কতক্ষণ থামে?**

::: details উত্তর
LACP: তারের আলো নিভলে এক সেকেন্ডের কম, আলো জ্বলা মরা তার হলে তিন সেকেন্ড (fast) বা দেড় মিনিট (slow)। পুরোনো STP: প্রায় ৩০ সেকেন্ড। RSTP: সাধারণত এক সেকেন্ডের কম।
:::

**৪. অতিথিরা ক্যামেরা পান না, নিয়ম ঠিক। কিন্তু অতিথির laptop থেকে `ping 192.168.40.1` চলে। চিন্তার কিছু?**

::: details উত্তর
`40.1` ক্যামেরা নয়, রাউটার নিজে। `forward` ঠিক, `input` খোলা। Ping-এ ক্ষতি নেই, কিন্তু একই পথে রাউটারের setting-এর পাতাও খোলে। `input`-এও নিয়ম দিন।
:::

**৫. দোকানে দাগ পুরো, `signal: -48 dBm`, তবু সবাই ধীর। আর কোন দুটি সংখ্যা চাইবেন?**

::: details উত্তর
Channel কত ভাগ সময় ব্যস্ত (busy ÷ active), আর একই channel-এ কয়টি access point আর নাম। Signal বলে কত জোরে শোনা যাচ্ছে, কথা বলার পালা কত ঘন ঘন আসছে তা বলে না।
:::

**৬. কেউ বললেন, "VLAN দিয়েছি, তাই network নিরাপদ।" এক মিনিটে তিনটি প্রশ্ন করুন, যা এই বাক্যটি পরীক্ষা করবে।**

::: details উত্তর
রাউটারে ঘর থেকে ঘরে যাওয়ার নিয়ম কী? ১ নম্বর (native) ঘরে কারা আছে, আর অব্যবহৃত port কি বন্ধ? অফিস আর অতিথি Wi-Fi-র password কি আলাদা?
:::

## রিভিশনের খাতা

| অধ্যায় | নিজেকে যে প্রশ্নটি করবেন |
|---|---|
| [৩৩. Switch](./switching) | পাঁচ মিনিট চুপ থাকলে কী হয়? |
| [৩৪. VLAN](./vlans) | Trunk-এর দুই মাথার তালিকা না মিললে কে টের পায়? |
| [৩৫. Inter-VLAN](./inter-vlan) | দারোয়ান পথ দেখায়, আটকায় কে? |
| [৩৬. STP](./stp) | কোন তার ঘুমাবে, আগে থেকে বলতে পারেন? |
| [৩৭. EtherChannel](./etherchannel) | একজনের copy দ্রুত হয় না কেন? |
| [৩৮. Wi-Fi-র বাতাস](./wifi-air) | যন্ত্র বাড়ালে কখন খারাপ হয়? |
| [৩৯. Wi-Fi-তে হাঁটা](./wifi-roaming) | সিঁড়িতে call কাটলে প্রথম কী দেখবেন? |

---

অফিসের ভেতরটি শেষ। এবার দরজা পেরিয়ে: এক শহর থেকে আরেক শহরে চিঠি পথ চেনে কীভাবে, আর একটি পথ ভেঙে গেলে নতুন পথ কে খোঁজে? সেটি **Part ৬: দূরের পথ**।

**পরের অধ্যায়:** [৪০. Routing: প্রতিটি মোড়ে শুধু পরের মোড়](./routing-basics)
