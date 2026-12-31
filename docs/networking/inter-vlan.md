# ৩৫. ঘর থেকে ঘরে: inter-VLAN routing

> **এই অধ্যায় শেষে পারবেন:** আলাদা VLAN-এর মাঝে রাউটার দিয়ে পথ খুলতে, সেই পথে "কে কোথায় যেতে পারবে" তার নিয়ম বসাতে, প্রতিটি ঘরে আলাদা DHCP দিতে, আর রাউটারের তারটি সরু হয়ে গেলে কী করতে হয় বলতে।
>
> **আগে জানা দরকার:** [VLAN](./vlans), [Port forwarding ও nftables](./port-forwarding), [DHCP](./dhcp-basics)

## ঘটনাটি: রবিবার সকালে ক্যামেরা অন্ধ

শনিবার রাতে রাফি দোকানটিকে তিন ঘরে ভাগ করলেন। অফিস ১০, অতিথি ৩০, ক্যামেরা ৪০। আলাদা করা গেল, রাফি খুশি।

রবিবার সকালে মিতু বললেন, "ক্যামেরার ছবি আসছে না।" ঠিকই তো, কাউন্টার ১০ নম্বর ঘরে, ক্যামেরা ৪০-এ, আর মাঝে দেয়াল। রাফি রাউটারে তিনটি ঘরের দরজা খুলে দিলেন। ছবি এলো, internet এলো, সবাই খুশি।

সোমবার বিকেলে একজন অতিথি, কলেজের ছাত্র, হাসিমুখে নিজের phone রিনাকে দেখালেন। পর্দায় দোকানের cash box, ওপর থেকে, সরাসরি।

"আমি কিছু করিনি আপা," তিনি বললেন, "শুধু ঠিকানাটা লিখেছি।"

আগের অধ্যায়ে এই কাজটি করতে তাঁকে অন্তত নিজের ঠিকানা বদলাতে হতো। দেয়াল তোলার **পরে** কাজটি আরও সহজ হয়ে গেছে!

## সহজ উপমা: ঘরের মাঝে একজন দারোয়ান

তিনটি ঘর, মাঝে দেয়াল। এক ঘরের মানুষ আরেক ঘরে যেতে চাইলে বারান্দার দারোয়ানের কাছে আসতে হয়। তিনি তিনটি ঘরই চেনেন, আর প্রতিটির সাথে তাঁর একটি দরজা।

শুরুতে দারোয়ানের কাজ একটাই: **পথ দেখানো**। "ক্যামেরার ঘর? ওই দরজা।" তিনি জিজ্ঞেস করেন না আপনি কে। কারণ তাঁকে কেউ জিজ্ঞেস করতে বলেনি।

রাউটার এমনই দারোয়ান। পথ দেখানো তার স্বভাব, আটকানো তার স্বভাব নয়। আটকাতে হলে হাতে একটি তালিকা ধরিয়ে দিতে হয়।

## ল্যাবে: ঘর আছে, দরজা নেই

```bash
lab stick
on counter curl -s -m 2 http://192.168.40.90:8080/ || echo "counter cannot see the camera"
```

```text [আউটপুট]
upper    manager 10.20    visitor 30.60
  |
ground   counter 10.10    guest 30.50    camera 40.90
  |      (one cable: VLAN 10, 30 and 40)
router --- isp --- the internet            (every address starts with 192.168.)
counter cannot see the camera
```

রবিবার সকাল। দুই তলা, তিন ঘর, আর রাউটার **একটি মাত্র তারে** নিচের switch-এর সাথে। তিন ঘরের জন্য রাউটারের তিনটি তার লাগবে? না, আগের অধ্যায়ের কৌশলটিই এখানে চলে: তারটি trunk, আর রাউটার নিজেই টিকিট পড়তে জানে। প্রথম ঘরের দরজাটি হাতে বানাই:

```bash
ip -n router link add link lan name lan.10 type vlan id 10
ip -n router addr add 192.168.10.1/24 dev lan.10
ip -n router link set dev lan.10 up
on counter ping -c 1 -W 1 192.168.10.1 | grep loss
```

```text [আউটপুট]
1 packets transmitted, 1 received, 0% packet loss, time 0ms
```

`lan.10` একটি **subinterface**: আসল কোনো socket নয়, বরং `lan` তারে `vlan 10` টিকিট নিয়ে যা আসে তার জন্য একটি কাল্পনিক card। বাকি দুটি একই ভাবে। ল্যাবের `_legs` তিনটিই বানিয়ে দেয়:

```bash
ip -n router link del lan.10
_legs
ip -n router -br addr | grep 'lan\.' | tr -s ' '
on counter curl -s -m 2 http://192.168.40.90:8080/
```

```text [আউটপুট]
lan.10@lan UP 192.168.10.1/24
lan.30@lan UP 192.168.30.1/24
lan.40@lan UP 192.168.40.1/24
camera 1: the cash desk
```

ক্যামেরা ফিরে এলো। প্রতিটি ঘরের দরজার ঠিকানা `.1`, আর ওই ঘরের সবার **default gateway** সেটিই। এই সাজের মজার নাম **router on a stick**: রাউটার যেন একটি কাঠির আগায় ঝুলছে।

### একই তারে গিয়ে একই তারে ফেরা

কাঠির ওপরে কান পাতলে দেখা যায় কী অদ্ভুত পথ:

```bash
spy router lan "-e -c 4 vlan and icmp" on counter ping -c 1 -W 1 192.168.40.90 > /tmp/seen
grep 'vlan' /tmp/seen | sed -E 's/, ethertype 802.1Q[^:]*: / /; s/, p 0, ethertype[^,]*,/ /; s/, id.*//; s/02:00:00:00://g'
```

```text [আউটপুট]
01:10 > 01:01 vlan 10  192.168.10.10 > 192.168.40.90: ICMP echo request
01:01 > 01:90 vlan 40  192.168.10.10 > 192.168.40.90: ICMP echo request
01:90 > 01:01 vlan 40  192.168.40.90 > 192.168.10.10: ICMP echo reply
01:01 > 01:10 vlan 10  192.168.40.90 > 192.168.10.10: ICMP echo reply
```

(লম্বা লাইনগুলো ছেঁটে MAC-এর শেষ দুই ভাগ রেখেছি।) একটি ping, চারটি লাইন:

১. কাউন্টার (`01:10`) চিঠি দিল রাউটারকে (`01:01`), টিকিট `vlan 10`।

২. রাউটার **একই চিঠি একই তারে** ফেরত পাঠাল ক্যামেরাকে (`01:90`), এবার টিকিট `vlan 40`।

৩ আর ৪. উত্তর, উল্টো পথে।

IP address দুটি চারবারই এক, বদলাচ্ছে MAC আর টিকিট। এটিই routing-এর সংজ্ঞা: ঠিকানা একই থাকে, প্রতি ধাপে বাহক বদলায়। অথচ কাউন্টার আর ক্যামেরা একই switch-এ, পাশাপাশি দুই port-এ!

## রহস্যের সমাধান: পথ দেখানো বনাম পাহারা

এবার অতিথি:

```bash
on guest curl -s -m 3 http://rinacafe.example/
on guest curl -s -m 2 http://192.168.40.90:8080/
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
camera 1: the cash desk
```

Internet পেলেন, যেমন চাই। Cash box-ও পেলেন। তিনি কোনো তালা ভাঙেননি, দারোয়ানকে জিজ্ঞেস করেছেন, আর দারোয়ান ভদ্রভাবে পথ দেখিয়েছেন।

তাই নিয়ম লিখতে হবে। আগে কাগজে, সাধারণ ভাষায়। এক ঘর থেকে আরেক ঘরে কাকে যেতে দেব?

| কোথা থেকে ↓ কোথায় → | অফিস (১০) | অতিথি (৩০) | ক্যামেরা (৪০) | Internet |
|---|---|---|---|---|
| **অফিস** | | না | হ্যাঁ, শুধু ছবি (৮০৮০) | হ্যাঁ |
| **অতিথি** | না | | না | হ্যাঁ |
| **ক্যামেরা** | না | না | | **না** |

শেষ ঘরটি অনেকে ভুলে যান। ক্যামেরার internet লাগে কেন? সাধারণত লাগে না, আর হাতছাড়া হওয়া ক্যামেরা বাইরের সাথে কথা বলতে না পারলে ক্ষতি অনেক কম।

তারপর টেবিলটি হুবহু nftables-এ। নীতি: **সব বন্ধ, তারপর একটি একটি করে খোলা**।

```text [rooms.nft]
table inet rooms
delete table inet rooms
table inet rooms {
  chain between {
    type filter hook forward priority filter; policy drop;
    ct state established,related accept
    iifname { "lan.10", "lan.30" } oifname "wan" accept
    iifname "lan.10" oifname "lan.40" tcp dport 8080 accept
  }
}
```

```bash
on router nft -f rooms.nft
try() { on $1 curl -s -m 2 -o /dev/null $2 && echo "$1 -> $2 yes" || echo "$1 -> $2 no"; }
try counter http://192.168.40.90:8080/
try guest http://192.168.40.90:8080/
try guest http://rinacafe.example/
try camera http://198.51.100.80/
```

```text [আউটপুট]
counter -> http://192.168.40.90:8080/ yes
guest -> http://192.168.40.90:8080/ no
guest -> http://rinacafe.example/ yes
camera -> http://198.51.100.80/ no
```

`ct state established,related accept` লাইনটি না থাকলে কাউন্টারের প্রশ্ন ক্যামেরায় যেত, কিন্তু **উত্তর** ফিরত না, কারণ ক্যামেরা থেকে অফিসে যাওয়া নিষেধ। রাউটার মনে রাখে কে আগে কথা শুরু করেছে, আর উত্তরকে পথ দেয়। ([NAT-এর তালিকা](./nat) একই স্মৃতি।)

প্রথম দুটি লাইন (`table …`, `delete table …`) একটি ছোট কৌশল: file-টি যতবার চালান, আগের নিয়ম মুছে নতুন করে বসে, দুবার জমে না।

### একটি ফাঁক রয়ে গেল

অতিথি এবার রাউটারকেই খোঁজেন:

```bash
on guest ping -c 1 -W 1 192.168.10.1 | grep loss
```

```text [আউটপুট]
1 packets transmitted, 1 received, 0% packet loss, time 0ms
```

অফিস ঘরের দরজার ঠিকানা, `192.168.10.1`, অতিথির কাছে সাড়া দিচ্ছে! আমাদের নিয়ম তো অফিসে যাওয়া আটকায়?

আটকায় **পেরিয়ে যাওয়া** (`forward`)। কিন্তু রাউটারের নিজের নামে আসা চিঠি পেরোয় না, সে রাউটারেই থামে। তার আলাদা তালিকা, `input`। রাউটারের তিনটি ঠিকানাই রাউটার নিজে, তাই অতিথি রাউটারের setting-এর পাতা খুলতে পারেন, `10.1` দিয়েও, `30.1` দিয়েও। প্রতিকার:

```text [door.nft]
table inet door
delete table inet door
table inet door {
  chain in {
    type filter hook input priority filter; policy accept;
    iifname { "lan.30", "lan.40" } ct state new udp dport 67 accept
    iifname { "lan.30", "lan.40" } ct state new drop
  }
}
```

```bash
on router nft -f door.nft
on guest ping -c 1 -W 1 192.168.10.1 | grep loss
on counter ping -c 1 -W 1 192.168.10.1 | grep loss
try guest http://rinacafe.example/
```

```text [আউটপুট]
1 packets transmitted, 0 received, 100% packet loss, time 0ms
1 packets transmitted, 1 received, 0% packet loss, time 0ms
guest -> http://rinacafe.example/ yes
```

অতিথিদের জন্য রাউটারে খোলা শুধু ৬৭ নম্বর, DHCP, যা ছাড়া তাঁরা ঠিকানাই পাবেন না। (আমাদের দোকানে নামের server বাইরে। রাউটার নিজেই DNS দিলে ৫৩-ও খুলতে হতো।) আর অতিথির website চলছে, কারণ সেটি রাউটারকে **পেরিয়ে** যায়।

## প্রতিটি ঘরে নিজের DHCP

DHCP-র প্রথম ডাকটি broadcast, আর broadcast ঘরের বাইরে যায় না। তাই এক ঘরের DHCP server আরেক ঘরের ডাক শুনতে পায় না। রাউটারের পা যেহেতু সব ঘরেই, সে-ই কাজটি নিতে পারে, প্রতি ঘরের জন্য আলাদা খাতা:

```bash
cat > /etc/lab/dhcp.conf <<'CONF'
port=0
interface=lan.10
interface=lan.30
dhcp-range=192.168.10.100,192.168.10.150,12h
dhcp-range=192.168.30.100,192.168.30.150,2h
dhcp-option=option:dns-server,198.51.100.53
dhcp-sequential-ip
no-ping
CONF
dhcpd
dhcp manager
dhcp visitor
```

```text [আউটপুট]
broadcasting discover
broadcasting select for 192.168.10.100, server 192.168.10.1
lease of 192.168.10.100 obtained from 192.168.10.1, lease time 43200
broadcasting discover
broadcasting select for 192.168.30.100, server 192.168.30.1
lease of 192.168.30.100 obtained from 192.168.30.1, lease time 7200
```

দোতলার দুজন, পাশাপাশি দুই port, দুই ঘরের দুই ঠিকানা। যন্ত্র দুটি একই প্রশ্ন করেছিল। কোন ঘর থেকে প্রশ্নটি এলো, রাউটার সেটি জেনেছে টিকিট থেকে (`lan.10` না `lan.30`)। অতিথিদের ধার মাত্র দুই ঘণ্টার (`2h`), তাঁরা তো আসেন আর যান।

বড় অফিসে DHCP server একটি আলাদা ঘরে থাকে। তখন প্রতিটি ঘরের রাউটার ডাক শুনে সেটি একটি সাধারণ চিঠি বানিয়ে server-এর কাছে পৌঁছে দেয়, সাথে লিখে দেয় "এটি ৩০ নম্বর ঘর থেকে"। এর নাম **DHCP relay** (Cisco-তে কমান্ড `ip helper-address`)।

## কাঠিটি সরু হয়ে গেলে

এই সাজের একটি দুর্বলতা আছে। দুই ঘরের প্রতিটি কথা কাঠি বেয়ে ওপরে ওঠে, আবার নামে। আমাদের কাঠিটি ২০ Mbps:

```bash
on router nft delete table inet rooms
speed() { on $1 iperf3 -c $2 -t 2 -f m | awk '/receiver/ {print int($(NF-2)) " Mbps"}'; }
on camera iperf3 -s -D > /dev/null; sleep 0.3
speed counter 192.168.40.90
```

```text [নমুনা আউটপুট]
18 Mbps
```

একই switch-এর দুই port, দুটিই দ্রুত, অথচ গতি আটকে আছে রাউটারের তারে। আর এই তারেই অতিথিদের internet, ক্যামেরার ছবি, সব। বাস্তবে তারটি ১ Gbps হয়, কিন্তু সবাই সেটি ভাগ করেন, আর ছোট রাউটারের নিজের processor-ও আছে।

বড় switch-রা তাই নিজেরাই রাউটারের কাজটি শিখে নিয়েছে, নাম **L3 switch**। Switch-এর ভেতরেই প্রতিটি ঘরের একটি কাল্পনিক দরজা (**SVI**, switch virtual interface), চিঠি আর কাঠি বেয়ে ওঠে না। আমাদের নিচের switch-কে তাই বানাই, আর দুজনকে বলি একে অপরের ঘরে যেতে নতুন দরজা ধরতে:

```bash
for v in 10 40; do
  on ground bridge vlan add dev br0 vid $v self
  ip -n ground link add link br0 name room$v type vlan id $v
  ip -n ground addr add 192.168.$v.2/24 dev room$v
  ip -n ground link set dev room$v up
done
on ground sysctl -qw net.ipv4.ip_forward=1
ip -n counter route add 192.168.40.0/24 via 192.168.10.2
ip -n camera route add 192.168.10.0/24 via 192.168.40.2
speed counter 192.168.40.90
```

```text [নমুনা আউটপুট]
3329 Mbps
```

২০-এর নিচ থেকে হাজারের ঘরে। (ল্যাবের ভেতরে সত্যিকারের তার নেই, তাই সংখ্যাটি আপনার কম্পিউটারের গতি। দেখার বিষয় হলো, কাঠি আর বাধা নয়।)

কিন্তু দাম আছে: এখন অফিস আর ক্যামেরার মাঝের চিঠি রাউটার **দেখেই না**। আমাদের যত্নের `rooms.nft` সেখানে নেই। পাহারা বসাতে হবে switch-এ, আর switch-এর নিয়ম ([ACL](./acls)) সাধারণত সরল, কে আগে কথা শুরু করেছে তা মনে রাখে না। তাই অনেক অফিসে নিয়ম:

- যাদের অনেক কথা আর একই বিশ্বাস (অফিস আর file server), তাদের মাঝে L3 switch।
- যাদের বিশ্বাস করা যায় না (অতিথি, ক্যামেরা), তাদের দরজা firewall-এ।

## বলুন তো, কী হয়েছে?

১. রিনার laptop থেকে ক্যামেরার পাতা খোলে, অথচ ক্যামেরা থেকে তাঁর laptop-এর কোনো কিছুই খোলে না। নিয়ম ভুল?

::: details উত্তর
না, এমনই হওয়ার কথা। অফিস কথা শুরু করলে উত্তর ফেরে (`established`)। ক্যামেরা নিজে শুরু করলে নিষেধ। "এক দিক থেকে চলে, অন্য দিক থেকে নয়" আলাদা ঘরের মাঝে সাধারণত ভুল নয়, বরং পাহারা ঠিক থাকার লক্ষণ। (আমাদের নিয়মে অফিস থেকেও শুধু ৮০৮০ খোলা। তাই `ping` দিয়ে পরীক্ষা করলে দুই দিকেই "ব্যর্থ" দেখাবে, আর ভুল সিদ্ধান্তে পৌঁছাবেন। যা খোলা, সেটি দিয়েই পরীক্ষা করুন।)
:::

২. Phone থেকে TV-তে ছবি পাঠানো (cast) চলত। Phone অতিথি ঘরে আর TV অফিস ঘরে যাওয়ার পর phone আর TV-কে **খুঁজেই পায় না**, নিয়মে সব খুলে দিলেও না। কেন?

::: details উত্তর
খোঁজার কাজটি হয় "এই ঘরে কোনো TV আছে?" বলে ডাক দিয়ে (mDNS, একটি multicast), আর সেই ডাক ঘরের বাইরে যায় না। এটি নিষেধ নয়, স্বভাব। উপায়: রাউটারে mDNS repeater (reflector) চালানো, অথবা TV-কে phone-এর ঘরে রাখা। Printer খুঁজে না পাওয়ার নালিশের পেছনেও প্রায়ই এটি। ঠিকানা লিখে যোগ করলে তখন চলে।
:::

## সাধারণ ভুল

১. **VLAN বানিয়ে নিয়ম না লেখা।** রাউটার চালু হওয়া মাত্র সব ঘর আবার জোড়া। VLAN আর নিয়মকে একটি কাজ ভাবুন, দুটি নয়।

২. **শুধু `forward` আটকে রাউটারকে খোলা রাখা।** অতিথির ঘর থেকে রাউটারের **সব** ঠিকানায় একবার চেষ্টা করে দেখুন।

৩. **নিয়ম লিখে শুধু "যা চলার কথা" পরীক্ষা করা।** `try`-এর মতো ছোট একটি তালিকা রাখুন, যেখানে "যা **চলার কথা নয়**" তাও থাকে। সোমবারের ছাত্রটি সেটিই করেছিলেন।

## পাঁচ লাইনে সারাংশ

- আলাদা VLAN-এর মাঝে কথা মানেই routing: IP একই, MAC আর টিকিট বদলায়।
- Router on a stick: এক তার, প্রতি ঘরের জন্য একটি subinterface, প্রতি ঘরের gateway।
- রাউটার পথ দেখায়, আটকায় না। সব বন্ধ করে একটি একটি করে খুলুন, `forward` আর `input` দুটিতেই।
- DHCP ঘরের বাইরে যায় না: প্রতি ঘরে আলাদা খাতা, অথবা relay।
- কাঠি সরু হলে L3 switch, কিন্তু সেখানে পাহারাও আলাদা করে লাগে।

## নিজেকে যাচাই করুন

১. ping-এর চার লাইনে কাউন্টারের চিঠি একই তারে দুবার গেল। সাধারণ রাউটারে (আলাদা দুই তার) কী আলাদা হতো?

::: details উত্তর
একই চার ধাপ, শুধু ১ আর ২ আলাদা দুই তারে দেখা যেত, টিকিট ছাড়া। Subinterface রাউটারের কাছে সত্যিকারের card-এর মতোই। Routing-এর যুক্তিতে কিছু বদলায় না, বদলায় শুধু তারের সংখ্যা।
:::

২. ক্যামেরাকে internet দেওয়া হয়নি। কিন্তু তার ঘড়ি ভুল হয়ে যাচ্ছে (NTP পায় না)। পুরো internet না খুলে কী করবেন?

::: details উত্তর
রাউটারে (বা অফিসের কোনো server-এ) একটি NTP server চালিয়ে শুধু সেটি খুলুন: `iifname "lan.40" udp dport 123 accept`, `input` তালিকায়। একই নিয়মে প্রতিটি "একটু লাগবে"-কে একটি নির্দিষ্ট ঠিকানা আর port-এ বেঁধে দিন।
:::

## হাতে-কলমে

ওপরের টেবিলটিকেই পরীক্ষা বানান। `check.py` টেবিলের প্রতিটি ঘর (কে, কোথায়, হ্যাঁ বা না) চালিয়ে দেখবে বাস্তব মেলে কি না। তারপর ইচ্ছে করে একটি নিয়ম ঢিলা করে দেখুন ধরা পড়ে কি না।

::: details সমাধান
```python [check.py]
import subprocess

CAMERA, WEB = "192.168.40.90:8080", "198.51.100.80"
WANTED = [
    ("counter", CAMERA, True),
    ("counter", WEB, True),
    ("guest", WEB, True),
    ("guest", CAMERA, False),
    ("visitor", CAMERA, False),
    ("camera", WEB, False),
]
wrong = 0
for who, where, wanted in WANTED:
    done = subprocess.run(["ip", "netns", "exec", who, "curl", "-s", "-m", "1", "-o", "/dev/null", f"http://{where}/"])
    works = done.returncode == 0
    if works != wanted:
        wrong += 1
        print(f"WRONG: {who} -> {where} is {'open' if works else 'closed'}")
print(f"{len(WANTED)} checks, {wrong} wrong")
```

```bash
lab stick > /dev/null; _legs
on router nft -f rooms.nft; python3 check.py
echo "-- somebody opens it for a moment, to test something"
on router nft add rule inet rooms between iifname "lan.30" accept
python3 check.py
```

```text [আউটপুট]
6 checks, 0 wrong
-- somebody opens it for a moment, to test something
WRONG: guest -> 192.168.40.90:8080 is open
WRONG: visitor -> 192.168.40.90:8080 is open
6 checks, 2 wrong
```

"একটু পরীক্ষা করার জন্য" খোলা নিয়মই বছরের পর বছর থেকে যায়। এই ছয় লাইনের পরীক্ষা প্রতি রাতে চললে পরদিন সকালেই ধরা পড়ে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দেয়াল তোলার পরে অতিথির কাজ সহজ হলো কেন?
- একটি ping-এর চিঠি কাঠিতে কয়বার চলে, আর প্রতিবার কী বদলায়?
- `forward` আর `input`-এর তফাত কী?
- L3 switch কী দেয়, আর কী কেড়ে নেয়?

---

**পরের অধ্যায়:** [STP: একটি বাড়তি তার, পুরো দোকান অচল](./stp)
