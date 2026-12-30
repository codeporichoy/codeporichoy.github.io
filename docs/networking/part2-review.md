# Part 2 রিভিশন: আরও ছয়টি বিকল দোকান

> **এই পাতা শেষে পারবেন:** ঠিকানা, DHCP, NAT, route আর IPv6-এর ভুল আলাদা করে চিনতে, যখন কেউ বলে দেয় না কোনটি ভুল।
>
> **আগে জানা দরকার:** অধ্যায় [৯](./subnetting) থেকে [১৪](./ipv6)

## এক পাতায় পুরো Part

একটি নতুন tablet দোকানে ঢুকল। তার প্রথম এক মিনিটের গল্পে পুরো Part ২ আছে:

1. সে চেঁচাল, "ঠিকানা চাই।" রাউটারের খাতা থেকে চারটি জিনিস পেল: ঠিকানা, mask, gateway, DNS ([অধ্যায় ১১](./dhcp-basics))।
2. Mask বলে দিল তার **ঘর** কোথা থেকে কোথায়। ঘরটির মাপ কেউ আগে হিসাব করে কেটেছেন ([অধ্যায় ৯](./subnetting), [১০](./advanced-subnetting))।
3. সে website চাইল। রাউটার তালিকা দেখে **সবচেয়ে লম্বা prefix**-এর লাইনটি বেছে নিল ([অধ্যায় ১০](./advanced-subnetting))।
4. বেরোনোর সময় রাউটার ঠিকানা বদলে নিজেরটি বসাল, আর **খাতায়** লিখে রাখল ([অধ্যায় ১২](./nat))।
5. রিনা বাসা থেকে camera দেখলেন, কারণ খাতায় হাতে একটি লাইন লেখা ছিল ([অধ্যায় ১৩](./port-forwarding))।
6. আর এই পুরো সময় পাশে আরেকটি পথ খোলা ছিল, যেখানে NAT-ই লাগে না ([অধ্যায় ১৪](./ipv6))।

## Project: ছয়টি ফোন

[Part 1-এর](./part1-review) মতোই নিয়ম: আগে অনুমান লিখুন, তারপর প্রমাণ, তারপর এক বাক্যে কারণ, তারপর সারান। `lab.sh` খুলে দেখবেন না।

### Case ৭: রান্নাঘরের নতুন পর্দা

```bash
lab case7
```

```text [আউটপুট]
Case 7. Kitchen: a new screen, cable and card are fine, but it reaches nobody.
```

দোকান চার ঘরে ভাগ করা ([অধ্যায় ৯](./subnetting)-এর মতো)। তার ঠিক, card ঠিক, তবু কারও সাথে কথা হয় না, gateway-র সাথেও না।

::: details ইঙ্গিত
পর্দাটির ঠিকানা কোন ঘরের, আর সে বসে আছে কোন ঘরে? রাউটারের রান্নাঘরের card-এর ঠিকানা মিলিয়ে দেখুন।
:::

::: details সমাধান
```bash
on kitchen ip -br addr show eth0
on kitchen ip route
on router ip -br addr show kitchen
```

```text [নমুনা আউটপুট]
eth0@if3         UP             192.168.1.60/26
192.168.1.0/26 dev eth0 proto kernel scope link src 192.168.1.60
kitchen@if2      UP             192.168.1.65/26
```

পর্দার ঠিকানা `192.168.1.60/26`। আকার ৬৪, তাই ঘর ০ থেকে ৬৩, মানে **অফিসের** ঘর। কিন্তু তার লাগানো রান্নাঘরে, যেখানে রাউটার আছে `.65`-তে, ঘর ৬৪ থেকে ১২৭। Default route-ও নেই: Linux `.65`-কে gateway মানতে রাজি হয়নি, কারণ সেটি "অন্য পাড়ায়"।

```bash
on kitchen ip addr flush dev eth0
on kitchen ip addr add 192.168.1.80/26 dev eth0
on kitchen ip route add default via 192.168.1.65
on kitchen curl -s http://rinacafe.example/menu.json
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
```

**এক বাক্যে:** যন্ত্রটি এক ঘরে বসে আরেক ঘরের ঠিকানা পরে আছে।
:::

### Case ৮: গুদামের internet

```bash
lab case8
```

```text [আউটপুট]
Case 8. Godown (192.168.2.10): orders reach the kitchen, no website opens.
```

::: details ইঙ্গিত
Packet কি রাউটারের বাইরের card পর্যন্ত যায়? গেলে তার গায়ে কোন ঠিকানা লেখা?
:::

::: details সমাধান
```bash
on godown ping -c 1 -W 1 192.168.1.11 | grep -o '[0-9]*% packet loss'
spy router wan "icmp" on godown ping -c 1 -W 1 198.51.100.80 | grep ICMP
on router nft list chain ip nat out | grep masquerade
```

```text [নমুনা আউটপুট]
0% packet loss
IP 192.168.2.10 > 198.51.100.80: ICMP echo request, id 349, seq 1, length 64
                ip saddr 192.168.1.0/24 oifname "wan" masquerade
```

ভেতরে সব ঠিক। Packet বাইরের card-এও পৌঁছেছে, কিন্তু পাঠানোর ঠিকানা এখনও `192.168.2.10`। কেরানি ঠিকানা বদলাননি! নিয়মে লেখা `ip saddr 192.168.1.0/24`, শুধু পুরোনো ঘরের জন্য। গুদাম পরে খোলা হয়েছে, নিয়মে তার নাম ওঠেনি। Internet-এ `192.168.2.10`-কে কেউ উত্তর পাঠাতে পারে না।

```bash
on router nft add rule ip nat out ip saddr 192.168.2.0/24 oifname "wan" masquerade
on godown curl -s http://rinacafe.example/menu.json
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
```

**এক বাক্যে:** নতুন ঘরটির জন্য NAT-এর নিয়ম নেই।
:::

### Case ৯: যাঁরাই restart দিচ্ছেন

```bash
lab case9
```

```text [আউটপুট]
Case 9. Whoever has restarted since last night opens no website. Counter, never restarted, is fine.
```

::: details ইঙ্গিত
ভালো যন্ত্র আর খারাপ যন্ত্র পাশাপাশি রেখে চারটি ঘর মেলান: ঠিকানা, mask, gateway, DNS।
:::

::: details সমাধান
```bash
for name in counter laptop; do echo "== $name"; on $name ip -br addr show eth0; on $name ip route | head -1; on $name cat /etc/resolv.conf; done
on laptop ping -c 1 198.51.100.80 | grep -o '[0-9]*% packet loss'
grep dns-server /etc/lab/dhcp.conf
```

```text [আউটপুট]
== counter
eth0@if3         UP             192.168.1.100/24
default via 192.168.1.1 dev eth0
nameserver 198.51.100.53
== laptop
eth0@if5         UP             192.168.1.101/24
default via 192.168.1.1 dev eth0
nameserver 192.168.1.1
0% packet loss
dhcp-option=option:dns-server,192.168.1.1
```

তিনটি ঘর একই রকম, শুধু DNS আলাদা: কাউন্টারের `198.51.100.53`, laptop-এর `192.168.1.1`। সংখ্যায় `ping` চলে, নামে চলে না। গতরাতে কেউ রাউটারের DHCP খাতায় DNS বদলে রাউটারের নিজের ঠিকানা লিখেছেন, অথচ রাউটার DNS-এর কাজ করে না। কাউন্টারের কাছে পুরোনো lease-এর তথ্য আছে, তাই সে এখনও ভালো। মেয়াদ নবায়ন হলেই সে-ও যাবে।

```bash
sed -i 's/dns-server,192.168.1.1/dns-server,198.51.100.53/' /etc/lab/dhcp.conf
dhcpd
dhcp laptop > /dev/null
on laptop curl -s http://rinacafe.example/menu.json
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
```

**এক বাক্যে:** DHCP ভুল DNS server বিলি করছে, তাই ভুলটি ছড়াচ্ছে এক এক করে।
:::

### Case ১০: শুধু করিমকে পাওয়া যায় না

```bash
lab case10
```

```text [আউটপুট]
Case 10. Head office cannot reach Karim (10.47.1.130). His guest room and kitchen answer.
```

::: details ইঙ্গিত
ঢাকার রাউটারকে জিজ্ঞেস করুন দুটি ঠিকানার জন্য সে কোন পথ নেবে: করিমের, আর রান্নাঘরের (`10.47.1.200`)।
:::

::: details সমাধান
```bash
on counter traceroute -n -w 1 -q 1 -m 3 10.47.1.130
on router ip route get 10.47.1.200
on router ip route get 10.47.1.130
on router ip route | grep 10.47.1
```

```text [নমুনা আউটপুট]
traceroute to 10.47.1.130 (10.47.1.130), 3 hops max, 60 byte packets
 1  10.47.0.1  0.105 ms
 2  203.0.113.1  20.130 ms !N
10.47.1.200 via 10.47.1.242 dev ctg src 10.47.1.241 uid 0
    cache
10.47.1.130 via 203.0.113.1 dev wan src 203.0.113.10 uid 0
    cache
10.47.1.0/24 via 10.47.1.242 dev ctg
10.47.1.128/26 via 203.0.113.1 dev wan
10.47.1.240/30 dev ctg proto kernel scope link src 10.47.1.241
```

রান্নাঘরের পথ চট্টগ্রামের দিকে (`via 10.47.1.242`), কিন্তু করিমের পথ **internet-এর দিকে** (`via 203.0.113.1`)! শেষ লাইনগুলোতে কারণ: `10.47.1.0/24` ঠিক আছে, কিন্তু পাশে আরেকটি বেশি নির্দিষ্ট লাইন, `10.47.1.128/26 via 203.0.113.1`। ২৬ লম্বা, তাই সে জেতে। কোনো পুরোনো পরীক্ষার লাইন হয়তো কেউ মুছতে ভুলেছেন।

```bash
on router ip route del 10.47.1.128/26
on counter ping -c 1 10.47.1.130 | grep -o '[0-9]*% packet loss'
```

```text [আউটপুট]
0% packet loss
```

**এক বাক্যে:** একটি ভুল কিন্তু বেশি নির্দিষ্ট route ঠিক route-টিকে হারিয়ে দিচ্ছে।
:::

### Case ১১: বিদ্যুৎ যাওয়ার পর camera নেই

```bash
lab case11
```

```text [আউটপুট]
Case 11. Home: the camera page (203.0.113.10:8080) is gone since last night's power cut.
```

::: details ইঙ্গিত
রিনার packet রাউটারের `wan`-এ আসে কি? `lan`-এ বেরোয় কি? বেরোলে কাকে খোঁজে?
:::

::: details সমাধান
```bash
spy router wan "tcp port 8080" on home curl -s -m 1 http://203.0.113.10:8080/ | grep -c '> 203.0.113.10.8080'
on router ip neigh flush all
spy counter eth0 "arp" on home curl -s -m 2 http://203.0.113.10:8080/ | grep who-has | head -1
on router nft list chain ip nat in | grep dnat
on counter nmap -n -p 8080 --open 192.168.1.0/24 | grep -E "report|open"
```

```text [নমুনা আউটপুট]
1
ARP, Request who-has 192.168.1.90 tell 192.168.1.1, length 28
                iifname "wan" tcp dport 8080 dnat to 192.168.1.90
Nmap scan report for 192.168.1.104
8080/tcp open  http-proxy
```

বাইরের দিক ঠিক, packet আসছে। রাউটার ঘরের ভেতরে চেঁচাচ্ছে `who-has 192.168.1.90`, আর কেউ সাড়া দিচ্ছে না। নিয়মে লেখা `.90`, অথচ port ৮০৮০ খোলা এখন `192.168.1.104`-এ। বিদ্যুৎ ফেরার পর camera DHCP থেকে নতুন ঠিকানা নিয়েছে।

```bash
on router nft flush chain ip nat in
on router nft add rule ip nat in iifname "wan" tcp dport 8080 dnat to 192.168.1.104
on home curl -s -m 3 http://203.0.113.10:8080/
```

```text [আউটপুট]
camera 1: the cash desk
```

এটি আজকের সমাধান, স্থায়ী নয়। স্থায়ী হলো camera-র জন্য DHCP-তে reservation। আর আরও ভালো, [অধ্যায় ১৩](./port-forwarding)-এর কথামতো, port forward-ই না রাখা।

**এক বাক্যে:** port forward পুরোনো ঠিকানায় পাঠাচ্ছে, যন্ত্রটি ঠিকানা বদলেছে।
:::

### Case ১২: এক program দ্রুত, আরেকটি ধীর

```bash
lab case12
```

```text [আউটপুট]
Case 12. Laptop: our site opens at once in one program, after a long pause in another.
```

::: details ইঙ্গিত
[অধ্যায় ১৪](./ipv6)-এর মতো লাগছে? সাবধান: এবার IPv6 কি পুরোটাই ভাঙা, নাকি শুধু এই site-এর জন্য?
:::

::: details সমাধান
```bash
on laptop curl -4 -s -o /dev/null -m 5 -w "IPv4 %{http_code}\n" http://rinacafe.example/
on laptop curl -6 -sS -o /dev/null -m 5 -w "IPv6 %{http_code}\n" http://rinacafe.example/
on laptop ping -6 -c 1 2001:db8:80::53 | grep -o '[0-9]*% packet loss'
on laptop dig +short rinacafe.example AAAA
on web ip -6 -br addr show eth0 | tr -s ' ' | cut -d' ' -f3
```

```text [নমুনা আউটপুট]
IPv4 200
curl: (7) Failed to connect to rinacafe.example port 80 after 3155 ms: Could not connect to server
IPv6 000
0% packet loss
2001:db8:80::99
2001:db8:80::80/64
```

IPv4 চলে, IPv6 এই site-এ চলে না। কিন্তু DNS server-কে IPv6-এ `ping` করা যাচ্ছে, `0% packet loss`। তাই লাইনের IPv6 **ঠিক আছে**, ISP-কে ফোন দেওয়ার কিছু নেই। দোষ নামের খাতায়: `AAAA` বলছে `::99`, আর website-এর যন্ত্র আছে `::80`-তে। Server বদলানোর সময় কেউ `A` ঠিক করেছেন, `AAAA` ভুলে গেছেন।

```bash
sed -i 's/::99 rina/::80 rina/' /etc/lab/names
kill -HUP $(cat /run/dns.pid); sleep 0.3
on laptop curl -6 -s -m 5 http://rinacafe.example/menu.json
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
```

**এক বাক্যে:** নামের IPv6 ঠিকানাটি (`AAAA`) পুরোনো, আর browser সেটি IPv4 দিয়ে ঢেকে রাখছে।
:::

## কত পেলেন?

| ঠিক | মানে |
| --- | --- |
| ৬ | Part ৩-এর জন্য তৈরি। ছোট অফিসের ঠিকানার খাতা এখন আপনার হাতে নিরাপদ |
| ৪-৫ | যেটি আটকেছে শুধু সেই অধ্যায়টি আবার পড়ুন, আর case-টি পরশু আবার করুন |
| ০-৩ | [অধ্যায় ৯](./subnetting) থেকে আবার, এবার প্রতিটি কমান্ড নিজে লিখে। পড়ে বোঝা আর হাতে পারা আলাদা জিনিস |

## মিশ্র প্রশ্ন

উত্তর না দেখে, জোরে বলে।

**১. `172.20.5.77/28` যন্ত্রটির ঘর, gateway-র সম্ভাব্য ঠিকানা আর broadcast বলুন।**

::: details উত্তর
আকার ১৬, ৭৭-এর আগের নামতা ৬৪। ঘর `172.20.5.64/28`, ৬৪ থেকে ৭৯। Gateway সাধারণত প্রথমটি, `172.20.5.65`। Broadcast `172.20.5.79`।
:::

**২. একটি অফিসে ৫০০টি phone Wi-Fi-তে, DHCP pool `/24`। কী নালিশ আসবে, আর দুটি আলাদা সমাধান কী?**

::: details উত্তর
আড়াইশোর মতো phone ঠিকানা পাবে, বাকিরা `169.254` নিয়ে ঝুলবে বা Wi-Fi থেকে ছিটকে যাবে। এক, মেয়াদ কমানো, যদি সবাই একসাথে না থাকেন। দুই, ঘর বড় করা: `/23` (৫১০টি), আর সামনের কথা ভেবে `/22`। বড় করার আগে খাতায় দেখে নিন পাশের ঘরটি খালি কি না।
:::

**৩. SSH-এ ঢুকে চা খেতে গেলেন, ফিরে দেখলেন জানালা জমে আছে। নতুন জানালায় আবার ঢোকা যায়। কেন?**

::: details উত্তর
চুপ থাকায় মাঝের কোনো NAT বা firewall-এর খাতা থেকে লাইন মুছে গেছে। নতুন জানালা নতুন লাইন লিখেছে। `~/.ssh/config`-এ `ServerAliveInterval 60` দিন।
:::

**৪. এক বন্ধু নিজের বাসায় game server চালাচ্ছেন। Port forward করেছেন, তবু কেউ ঢুকতে পারে না। তাঁর রাউটারের WAN ঠিকানা `10.114.7.20`।**

::: details উত্তর
`10.` ঘরোয়া ঠিকানা, মানে মাঝে আরেকটি NAT: ISP-র CGNAT, বা তাঁর নিজের দ্বিতীয় রাউটার। Port forward বৃথা। ISP থেকে public IP, একটি tunnel, বা IPv6।
:::

**৫. রাউটারের তালিকায় `10.0.0.0/8 via A` আর `10.20.0.0/16 via B`। `10.20.3.4` কোথায় যাবে? B-র তার ছিঁড়ে গেলে?**

::: details উত্তর
B, কারণ `/16` লম্বা। B-র card-এর তার ছিঁড়লে Linux সেই লাইনটি সাধারণত আর ব্যবহার করে না, তখন packet A-র দিকে যাবে। এটি কখনো চাওয়া (বিকল্প পথ), কখনো বিপদ (গোপন packet ভুল দিকে)।
:::

**৬. নতুন server-এ IPv4 firewall দেখলেন, সব ঠিক। আর কোন একটি জিনিস দেখা বাকি?**

::: details উত্তর
IPv6। বাইরে থেকে `nmap -6` বা `curl -6` দিয়ে দেখুন। আলাদা খাতা, আলাদা নিয়ম।
:::

## রিভিশনের খাতা

[Part 1-এর](./part1-review) ছকটির পাশে এটি রাখুন।

| লক্ষণ | প্রথম সন্দেহ | প্রথম কমান্ড |
| --- | --- | --- |
| ঠিকানা `169.254` | DHCP নেই বা pool খালি | রাউটারের DHCP log |
| ঠিকানা অচেনা পাড়ার | বাড়তি DHCP server | `ip route`, তারপর `ip neigh` |
| যারা restart দেয় তারাই ভোগে | DHCP ভুল কিছু বিলি করছে | ভালো আর খারাপ যন্ত্রের চার ঘর মেলানো |
| ঘরের কিছু ঠিকানা মৃত, বাকিরা ভালো | ঘর গায়ে গায়ে (overlap) | `ip route get <ঠিকানা>` |
| নতুন ঘরে শুধু internet নেই | NAT-এর নিয়মে নাম নেই | বাইরের card-এ `tcpdump` |
| চুপ থাকলে connection মরে | NAT বা firewall-এর মেয়াদ | `conntrack -L`, heartbeat |
| Forward বাইরে থেকে চলে, ভেতরে না | Hairpin | mobile data দিয়ে পরীক্ষা |
| Forward কোথাও চলে না | CGNAT | WAN ঠিকানা আর "what is my IP" |
| Browser দ্রুত, program ধীর | ভাঙা IPv6 বা ভুল `AAAA` | `curl -4` আর `curl -6` |

পরের Part-এ খামের ভেতরের খামটি খুলব: port, UDP আর TCP। একটি packet হারালে কে টের পায়, কে আবার পাঠায়, আর "connection" জিনিসটি আসলে কী দিয়ে তৈরি।
