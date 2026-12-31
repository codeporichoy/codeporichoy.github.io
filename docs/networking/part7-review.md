# Part 7 রিভিশন: ছয়টি ভাঙা পাহারা

> **এই পাতা শেষে পারবেন:** "কাজ করছে না" নালিশের পেছনে পাহারাদার নিজেই দোষী কি না তা বের করতে, কোন স্তরের পাহারাদার সেটি বলতে, আর পাহারা **না তুলে** দোষটুকু সারাতে।
>
> **আগে জানা দরকার:** অধ্যায় [৪৮](./acls) থেকে [৫৬](./zero-trust)

## এক পাতায় পুরো Part

একজন অচেনা মানুষ রিনার দোকানের network-এ ঢুকতে চান। একেকটি পাহারা তাঁকে একেক জায়গায় থামায়:

1. তিনি সব দরজায় টোকা দিলেন। বেশির ভাগ বন্ধ, খোলাটিতে password-এর আগেই চাবি চায়, আর বারবার চেষ্টা করলে ঠিকানাটিই আটকায় ([অধ্যায় ৫২](./exposed-doors))।
2. রাগ করে তিনি ভিড় পাঠালেন। Cookie-ওয়ালা server বেঞ্চ না ভরে সামলাল, আর বড় ঢেউ সামলানোর ভার আরও সামনের কারও ([অধ্যায় ৫৩](./ddos))।
3. Website-এর একটি ফুটো দিয়ে তিনি server-এ ঢুকলেন। কিন্তু সেটি উঠানে, ভেতরের ঘরের দিকে তার দরজা একটিই ([অধ্যায় ৫০](./dmz))।
4. সেখান থেকে নতুন আলাপ খুলতে গেলেন, firewall-এর খাতায় প্রশ্ন নেই, তাই না ([অধ্যায় ৪৯](./firewall))। ঘরের মাঝের মোটা দাগের নিষেধ রাখে তালিকা ([অধ্যায় ৪৮](./acls))।
5. দোকানে এসে Wi-Fi-তে বসলেন, "আমিই রাউটার" বললেন। Switch খাতা মিলিয়ে কথাটি ফেলে দিল ([অধ্যায় ৫১](./arp-spoofing))।
6. দুই অফিসের মাঝের তারে কান পাতলেন, পেলেন শুধু এলোমেলো UDP ([অধ্যায় ৫৪](./vpn), [৫৫](./vpn-remote))।
7. শেষে একটি ভেতরের কম্পিউটারই দখল করলেন। তবু বেতনের পাতা জিজ্ঞেস করল, "আপনার card?" ([অধ্যায় ৫৬](./zero-trust))

সাতটির কোনোটিই একা যথেষ্ট নয়। একসাথে তারা সময় কেনে, আর শব্দ করে।

কিন্তু পাহারার একটি দাম আছে: সে ভালো মানুষকেও আটকাতে পারে। এই পাতার ছয়টি রোগই সেই জাতের। কে আটকাচ্ছে, লক্ষণ দেখে আন্দাজ:

| যা দেখেন | আগে দেখুন |
|---|---|
| নিয়ম লিখেছি, কিছুই বদলায়নি | তার গুনতি। শূন্য হলে উপরের কেউ আগে মিলেছে |
| চিঠি যায়, উত্তর রাউটার পর্যন্ত এসে মরে | `established` নিয়মটি |
| একই ঘরে সব চলে, শুধু একটি যন্ত্র অদৃশ্য | Switch-এর পাহারার খাতা |
| একটি জায়গার **সবাই** আটকে, বাকি পৃথিবী নয় | ঠিকানা ধরে নিষেধ, আর NAT |
| সুড়ঙ্গ আছে, handshake নেই | চাবি, ঠিকানা, UDP দরজা |
| কেউ কিছু বদলায়নি, তবু আজ থেকে বন্ধ | মেয়াদ |

## Project: ছয়টি ফোন

[আগের মতোই](./part1-review) নিয়ম: অনুমান লিখুন, প্রমাণ জোগাড় করুন, এক বাক্যে কারণ বলুন, তারপর সারান। `lab.sh` খুলে দেখবেন না। এবার একটি বাড়তি শর্ত: **পাহারাটি পুরো তুলে দিয়ে সারানো চলবে না।** "Firewall বন্ধ করে দেখলাম চলে" প্রমাণ হতে পারে, সমাধান কখনো নয়।

### Case ৩৭: হিসাবরক্ষকের কাগজ

```bash
lab case37
```

```text [আউটপুট]
Case 37. The accountant sits in the guest room today (guest, 192.168.1.130) and must print (192.168.1.20, port 9100). Rafi added a rule for it. Nothing is printed.
```

::: details ইঙ্গিত
নিয়মটি আছে কি না নয়, নিয়মটি কেউ **ছুঁয়েছে** কি না দেখুন।
:::

::: details সমাধান
```bash
echo "the salaries" | on guest nc -N -w 1 192.168.1.20 9100; sleep 0.3; echo "printed: $(cat /tmp/printed)"
on router nft list table ip rooms | grep -o "packets.*"
```

```text [নমুনা আউটপুট]
printed:
packets 1 bytes 60 drop comment "guests stay out of our rooms"
packets 0 bytes 0 accept comment "the accountant may print"
```

নিষেধের গায়ে গুনতি আছে, রাফির নতুন অনুমতির গায়ে শূন্য। Printer-এর ঠিকানা `192.168.1.20` তো `192.168.1.0/24`-এর ভেতরেই, তাই প্রথম লাইনেই রায় হয়ে গেছে। এবার [অধ্যায় ৪৮-এর](./acls) উল্টো দিক: সেখানে একটি "হ্যাঁ" একটি "না"-কে ঢেকেছিল, এখানে "না" ঢেকেছে "হ্যাঁ"-কে।

`insert` লেখে তালিকার শুরুতে, `add` লেখে শেষে। রাফি `add` করেছিলেন।

```bash
on router nft insert rule ip rooms between iifname "guest" ip saddr 192.168.1.130 ip daddr 192.168.1.20 tcp dport 9100 counter accept
echo "the salaries" | on guest nc -N -w 1 192.168.1.20 9100; sleep 0.3; echo "printed: $(cat /tmp/printed)"
on guest ping -c 1 -W 1 192.168.1.10 | grep -o "[0-9]* received"
```

```text [আউটপুট]
printed: the salaries
0 received
```

ছাপা হলো, আর শেষ লাইনটি সমান জরুরি: অতিথির ঘর থেকে কাউন্টার **এখনো** বন্ধ। (নিচের পুরোনো অকেজো লাইনটি মুছে দিন, আর হিসাবরক্ষক চলে গেলে উপরেরটিও। আজকের ব্যতিক্রম কালকের ফুটো।)

**এক বাক্যে:** ব্যতিক্রমটি লেখা হয়েছে নিষেধের নিচে, তাই কোনো দিন পড়াই হয়নি।
:::

### Case ৩৮: কড়া firewall-এর পরে

```bash
lab case38
```

```text [আউটপুট]
Case 38. Last night the firewall on the router was made stricter. Since then no site opens, for anybody. The line of the company is fine.
```

::: details ইঙ্গিত
রাউটারের দুই দরজায় আলাদা করে `spy` বসান। চিঠি কোন দরজা পর্যন্ত আসে, আর কোনটি পেরোয় না?
:::

::: details সমাধান
```bash
for door in wan lan; do
  spy router $door "tcp port 80" on counter curl -s -m 2 http://198.51.100.80/ > /tmp/$door
  echo "$door: the question $(grep -c 'Flags \[S\]' /tmp/$door | sed 's/^[1-9].*/yes/; s/^0/no/'), the answer $(grep -c 'Flags \[S\.\]' /tmp/$door | sed 's/^[1-9].*/yes/; s/^0/no/')"
done
on router nft list chain inet shop between | grep -o "iifname.*state [a-z,]*"
```

```text [আউটপুট]
wan: the question yes, the answer yes
lan: the question yes, the answer no
iifname "lan" ct state established,related
iifname "lan" oifname "wan" ct state new
```

বাইরের দরজায় (`wan`) প্রশ্ন আর উত্তর দুটিই আছে। ভেতরের দরজায় (`lan`) শুধু প্রশ্ন। উত্তর তাহলে মরছে রাউটারের **ভেতরে**, দুই দরজার মাঝখানে। কোম্পানির লাইন সত্যিই নির্দোষ।

নিয়মে `established` তো আছে! কিন্তু তার আগে একটি বাড়তি শর্ত: `iifname "lan"`। সিল দেখিয়ে ঢুকতে পারে শুধু ভেতর থেকে আসা চিঠি, অথচ উত্তর আসে `wan` থেকে। "আরও কড়া" করতে গিয়ে কেউ দুই লাইনেই একই শর্ত বসিয়েছেন।

```bash
on router nft insert rule inet shop between ct state established,related counter accept
try counter http://rinacafe.example/
```

```text [আউটপুট]
counter -> http://rinacafe.example/ yes
```

বাইরে থেকে **নতুন** আলাপ এখনো বন্ধ, কারণ শেষের `policy drop` আর `new`-এর নিয়ম আগের মতোই আছে।

**এক বাক্যে:** `established`-এর নিয়মটি শুধু ভেতরের দরজার জন্য লেখা, তাই বাইরের সব উত্তর রাউটারে এসে মরেছে।
:::

### Case ৩৯: হুবহু একই রাউটার

```bash
lab case39
```

```text [আউটপুট]
Case 39. The old router died and a new one took its place, with exactly the same settings. Nobody has internet. Counter and kitchen still reach each other.
```

::: details ইঙ্গিত
"হুবহু একই setting"। যন্ত্র বদলালে কোন জিনিসটি setting-এ লেখা থাকে না, গায়ে ছাপা থাকে?
:::

::: details সমাধান
```bash
on counter arping -c 2 -I eth0 192.168.1.1 | tail -n 1
spy router lan "arp" on counter arping -c 1 -I eth0 192.168.1.1 | grep "^ARP" | cut -d' ' -f2-5
on sw nft list set bridge inspect book | grep -o '"router".*:01'
```

```text [আউটপুট]
Received 0 response(s)
192.168.1.1 from 192.168.1.10 eth0
Request who-has 192.168.1.1 (ff:ff:ff:ff:ff:ff)
Reply 192.168.1.1 is-at 02:00:00:00:01:99,
"router" . 192.168.1.1 . 02:00:00:00:01:01
```

কাউন্টার জিজ্ঞেস করে, "১.১ কে?", উত্তর পায় না। অথচ রাউটারের নিজের দরজায় দাঁড়ালে দেখা যায়, সে **উত্তর দিচ্ছে**: `is-at 02:00:00:00:01:99`। দুজনের মাঝে আছে শুধু switch, আর switch-এর খাতায় রাউটারের MAC এখনো পুরোনোটি, `…01:01`। নতুন রাউটারের সত্যি কথাটিকে সে মিথ্যা ভেবে ফেলে দিচ্ছে।

পাহারা তুলব না, খাতা শুধরাব। আগে নিশ্চিত হয়ে নিন যে `…01:99` সত্যিই নতুন যন্ত্রটির গায়ে লেখা, কারণ অচেনা কেউ হলেও ঠিক এই চেহারাই হতো:

```bash
ip -n router link show lan | grep ether | xargs | cut -d' ' -f1-2
on sw nft delete element bridge inspect book '{ "router" . 192.168.1.1 . 02:00:00:00:01:01 }'
on sw nft add element bridge inspect book '{ "router" . 192.168.1.1 . 02:00:00:00:01:99 }'
try counter http://rinacafe.example/
```

```text [আউটপুট]
link/ether 02:00:00:00:01:99
counter -> http://rinacafe.example/ yes
```

**এক বাক্যে:** switch-এর ARP পাহারার খাতায় মৃত রাউটারের MAC রয়ে গেছে, তাই নতুনটির উত্তর মিথ্যা বলে বাদ যাচ্ছে।
:::

### Case ৪০: রান্নাঘরের নতুন পর্দা

```bash
lab case40
```

```text [আউটপুট]
Case 40. Since the kitchen got a new screen that shows the orders, our own site opens for nobody in the shop. Customers at home (home) open it at once.
```

::: details ইঙ্গিত
দোকানের সবাই পারেন না, বাসার গ্রাহক পারেন। Server-এর চোখে "দোকানের সবাই" কয়জন মানুষ?
:::

::: details সমাধান
```bash
try counter http://rinacafe.example/; try home http://rinacafe.example/
on web nft list set inet patience tired_of | grep -o "203[0-9.]*"
on router conntrack -L -d 198.51.100.80 -p tcp --dport 80 2> /dev/null | grep -o "src=192[0-9.]*" | sort | uniq -c | sort -rn | head -n 1 | awk '{print ($1 > 5 ? "many" : "few"), $2}'
```

```text [আউটপুট]
counter -> http://rinacafe.example/ no
home -> http://rinacafe.example/ yes
203.0.113.10
many src=192.168.1.11
```

Server-এর "বিরক্ত হয়েছি" খাতায় একটি ঠিকানা, `203.0.113.10`, আর সেটি রিনার **নিজের দোকান**। [NAT-এর](./nat) কারণে ভেতরের সবাই বাইরে একজনই। একজনের দোষে সবার নিষেধ।

দোষী কে, server জানে না, কিন্তু রাউটারের খাতা জানে: `192.168.1.11`, রান্নাঘর। নতুন পর্দাটি প্রতি সেকেন্ডে কয়েকবার order জিজ্ঞেস করে, মিনিটে ৩০-এর সীমা কয়েক সেকেন্ডেই শেষ।

তিনটি কাজ, এই ক্রমে: পর্দাটি থামানো (আসলে দশ সেকেন্ডে একবার জিজ্ঞেস করানো), খাতা থেকে ঠিকানাটি তোলা, আর নিজের দোকানকে এই সীমার বাইরে রাখা:

```bash
on kitchen pkill -f order_screen.sh; sleep 1
on web nft delete element inet patience tired_of '{ 203.0.113.10 }'
on web nft insert rule inet patience in ip saddr 203.0.113.10 tcp dport 80 counter accept
try counter http://rinacafe.example/
```

```text [আউটপুট]
counter -> http://rinacafe.example/ yes
```

ক্রম উল্টালে, মানে আগে খাতা মুছলে, পর্দাটি কয়েক সেকেন্ডে আবার সবাইকে আটকে দিত। আর মনে রাখুন, একই ফাঁদে আপনার **গ্রাহকরাও** পড়েন: একটি mobile কোম্পানির হাজারো মানুষ এক ঠিকানায় আসতে পারেন। ঠিকানা ধরে সীমা দিলে সেটি উদার রাখুন, আর login-এর মতো জায়গায় ঠিকানার সাথে নামও গুনুন।

**এক বাক্যে:** রান্নাঘরের পর্দা এত ঘন ঘন জিজ্ঞেস করেছে যে server NAT-এর একটিমাত্র ঠিকানা, মানে পুরো দোকান, আটকে দিয়েছে।
:::

### Case ৪১: নতুন disk, পুরোনো বন্ধু

```bash
lab case41
```

```text [আউটপুট]
Case 41. The router in Dhaka was set up again after a broken disk. Since then Karim (karim) does not reach the orders (10.47.0.10:8080). Both routers have internet.
```

::: details ইঙ্গিত
`wg show wg0 latest-handshakes` আর `transfer`, দুই পাশেই। কে বলছে, কে শুনছে না? তারপর চাবি মেলান, প্রকাশ্যটি।
:::

::: details সমাধান
```bash
on karim curl -s -m 3 http://10.47.0.10:8080/ || echo "karim gets nothing"
for r in dhaka ctg; do echo "$r: last handshake $(on $r wg show wg0 latest-handshakes | cut -f2), received $(on $r wg show wg0 transfer | cut -f2)"; done
spy isp dhaka "udp" on karim curl -s -m 2 http://10.47.0.10:8080/ | grep UDP | cut -d' ' -f2-4 | sort | uniq
[ "$(on dhaka wg show wg0 public-key)" = "$(on ctg wg show wg0 peers)" ] && echo "ctg knows dhaka" || echo "ctg knows somebody else as dhaka"
[ "$(on ctg wg show wg0 public-key)" = "$(on dhaka wg show wg0 peers)" ] && echo "dhaka knows ctg" || echo "dhaka knows somebody else as ctg"
```

```text [আউটপুট]
karim gets nothing
dhaka: last handshake 0, received 0
ctg: last handshake 0, received 0
192.0.2.10.51820 > 203.0.113.10.51820:
ctg knows somebody else as dhaka
dhaka knows ctg
```

Handshake `0` মানে কোনো দিন হয়নি। তারে চিঠি এক দিকেই যাচ্ছে, চট্টগ্রাম থেকে ঢাকা, উত্তর নেই। লাইন ঠিক, দরজাও ঠিক, কিন্তু ঢাকা চুপ। WireGuard অচেনা বা ভুল চাবির চিঠিতে "না"-ও বলে না, [অধ্যায় ৫৪-এর](./vpn) সেই স্বভাব, ভালো পাহারা আর কঠিন রোগ দুটিই।

শেষ দুই লাইনে কারণ: disk ভাঙার পরে ঢাকার নতুন **চাবি** হয়েছে। ঢাকা চট্টগ্রামকে চেনে, চট্টগ্রাম চেনে পুরোনো ঢাকাকে।

```bash
new=$(on dhaka wg show wg0 public-key)
on ctg wg set wg0 peer "$(on ctg wg show wg0 peers)" remove
on ctg wg set wg0 peer "$new" endpoint 203.0.113.10:51820 allowed-ips 10.9.0.1/32,10.47.0.0/24
on karim curl -s -m 5 http://10.47.0.10:8080/
```

```text [আউটপুট]
today: 214 orders
```

পুরোনো চাবিটি মুছেও ফেললাম (`remove`), শুধু নতুনটি যোগ করিনি। ভাঙা disk কোথায় গেছে কে জানে, তাতে পুরোনো গোপন চাবিটি আছে। আর নতুন প্রকাশ্য চাবি হাতে পেলে phone করে শেষ কয়েকটি অক্ষর মিলিয়ে নিন: "চাবি বদলেছে, এটি বসান" লেখা একটি email ঠিক সেই জিনিস, যা একজন চোরও পাঠাতে পারে।

**এক বাক্যে:** ঢাকার রাউটারের নতুন চাবি হয়েছে, আর চট্টগ্রাম এখনো পুরোনো চাবিকে ঢাকা বলে চেনে।
:::

### Case ৪২: আজ সকাল থেকে

```bash
lab case42
```

```text [আউটপুট]
Case 42. Since this morning Mitu (badge mitu) opens no staff page, from the counter or from home. Bhola (badge bhola) sees the orders. Nobody changed anything.
```

::: details ইঙ্গিত
`visit` দুজনের card নিয়েই। সংখ্যাটি `403`, নাকি `400`? "কেউ কিছু বদলায়নি" কথাটি সত্যি হলে নিজে নিজে বদলায় কোন জিনিস?
:::

::: details সমাধান
```bash
echo "Mitu, counter: $(visit counter mitu /orders)"
echo "Mitu, home:    $(visit home mitu /orders)"
echo "Bhola:         $(visit kitchen bhola /orders)"
for b in mitu bhola; do echo "$b: $(openssl x509 -in /etc/certs/$b.crt -noout -checkend 0)"; done
```

```text [আউটপুট]
Mitu, counter: The SSL certificate error  400
Mitu, home:    The SSL certificate error  400
Bhola:         today: 214 orders 200
mitu: Certificate will expire
bhola: Certificate will not expire
```

`403` হলে server মিতুকে চিনত, কিন্তু দরজাটি তাঁর হতো না। এটি `400`: card-ই গ্রহণ হয়নি। দুই জায়গা থেকেই, তাই network নয়। ভোলা কাকার জন্য server ঠিক, তাই server-ও নয়। বাকি থাকে card-টি, আর তার মেয়াদ শেষ (`-checkend 0` জিজ্ঞেস করে, "এই মুহূর্তের মধ্যে কি মেয়াদ ফুরায়?" `will expire` মানে হ্যাঁ, ফুরিয়েছে)।

```bash
badge mitu office
echo "Mitu: $(visit counter mitu /salaries)"
```

```text [আউটপুট]
Mitu: salaries: Mitu 22000, Bhola 25000 200
```

আজকের জন্য সারল। আসল সারানো হলো card নিজে নিজে নতুন হওয়ার ব্যবস্থা, আর মেয়াদের দশ দিন আগে খবর। [Website-এর certificate-এর](./certificates) বেলায় যে শিক্ষা, এখানেও সেটিই।

**এক বাক্যে:** মিতুর card-এর মেয়াদ রাতে শেষ হয়েছে, তাই server তাঁর পরিচয়ই মানছে না।
:::

## কত পেলেন?

| ঠিক | মানে |
| --- | --- |
| ৬ | আপনি পাহারা বসাতেও পারেন, পাহারাদারের ভুল ধরতেও। [Part ৮-এর](./namespaces) জন্য তৈরি |
| ৪-৫ | যেটি আটকেছে সেই অধ্যায়টি আবার পড়ুন, case-টি পরশু আবার করুন |
| ০-৩ | [অধ্যায় ৪৮](./acls) থেকে আবার, এবার প্রতিটি নিয়মের গুনতি আগে নিজে অনুমান করে |

## মিশ্র প্রশ্ন

উত্তর না দেখে, জোরে বলে।

**১. ACL, stateful firewall আর zero trust-এর পাতা: একই চিঠি দেখে তিনজন কোন তিনটি আলাদা প্রশ্ন করে?**

::: details উত্তর
ACL: "এই ঠিকানা আর port কি তালিকায় আছে?" Firewall: "এই আলাপ কে শুরু করেছিল?" Zero trust: "তুমি কে, আর এই পাতাটি কি তোমার?" প্রথম দুজন চিঠির খাম দেখে, তৃতীয়জন মানুষটির প্রমাণ।
:::

**২. বাইরে থেকে একজন বলছেন, "আপনাদের server-এ ping যায় না, তাই server মরা।" কেন এটি প্রমাণ নয়, আর কী করলে প্রমাণ হতো?**

::: details উত্তর
Firewall ping (ICMP) আটকাতে পারে, অথচ website দিব্যি চলে। যে সেবাটির কথা হচ্ছে, সেটির দরজাতেই টোকা দিন: `curl` বা `nc` দিয়ে ওই port-এ। "চুপ" আর "না"-ও আলাদা: refused মানে যন্ত্র জেগে আছে, চুপ মানে সাধারণত মাঝে কেউ ফেলে দিচ্ছে।
:::

**৩. রিনার বাসার laptop VPN-এ যুক্ত। এতে কোন কোন বিপদ কমল, আর কোনটি একটুও কমল না?**

::: details উত্তর
কমল: পথে কেউ পড়া বা বদলানো, আর ভেতরের পাতা internet-এ খোলা রাখার দরকার। কমল না: laptop-টিতেই virus থাকা। বরং সুড়ঙ্গ দিয়ে সেটি এখন অফিসের ভেতরে। তাই VPN-এর ঘরের জন্যও আলাদা নিয়ম, আর পাতায় পাতায় পরিচয়।
:::

**৪. ভিড়ের আক্রমণে দোকানের firewall-এ আক্রমণকারীদের ঠিকানা একটি একটি করে আটকানো কেন প্রায় বৃথা?**

::: details উত্তর
দুটি কারণ। ঠিকানা হাজারে হাজারে, আর অনেকগুলো বানানো, তাই তালিকা কখনো শেষ হয় না। আর তার চেয়ে বড়: চিঠিগুলো আপনার firewall-এ পৌঁছানোর **আগেই** সরু লাইনটি ভরে গেছে। দরজার ভেতরে দাঁড়িয়ে গলির ভিড় কমানো যায় না, সেটি থামাতে হয় আরও সামনে, কোম্পানির বা CDN-এর জায়গায়।
:::

**৫. ARP-এর মিথ্যা দিয়ে কেউ মাঝখানে বসে গেছে। তবু সে bank-এর password পেল না। কোন জিনিস বাঁচাল, আর কোন ভুলে সেটিও হারাত?**

::: details উত্তর
`https`। মাঝের মানুষ চিঠি বয়, কিন্তু খুলতে পারে না, আর নিজের certificate দিলে browser লাল পর্দা দেখায়। হারাত, যদি ব্যবহারকারী সেই লাল পর্দায় "তবু এগিয়ে যাও" চাপতেন।
:::

**৬. একটি নতুন অফিস, হাতে এক দিন। নিরাপত্তার কোন পাঁচটি কাজ, কোন ক্রমে?**

::: details উত্তর
একটি যুক্তিসঙ্গত উত্তর: (১) রাউটার, ক্যামেরা, printer-এর কারখানার password বদল আর update। (২) বাইরে থেকে কোন দরজা খোলা তা দেখা, অদরকারিগুলো বন্ধ। (৩) Email আর admin-এ দ্বিতীয় প্রমাণ। (৪) অতিথি আর ক্যামেরা আলাদা ঘরে। (৫) Backup, আর সেটি একবার ফিরিয়ে এনে দেখা। আপনার ক্রম আলাদা হতে পারে, কিন্তু "দামি firewall কেনা" প্রথমে এলে আবার ভাবুন।
:::

## রিভিশনের খাতা

| কবে | কী করবেন |
| --- | --- |
| আজ | ছয়টি case, নোটসহ |
| ৩ দিন পরে | case ৩৮, ৪০ ও ৪১ আবার, নোট না দেখে, প্রতিটি পাঁচ মিনিটে |
| ৭ দিন পরে | নিজের বাসার বা অফিসের রাউটার খুলে তার তালিকা পড়ুন: কোন নিয়ম কেন আছে, পাশে লিখুন |
| ৩০ দিন পরে | কাউকে "ভেতরে থাকাই পরিচয় নয়" কথাটি দুর্গ আর হোটেল দিয়ে বোঝান, পাঁচ মিনিটে |

| অধ্যায় | এক প্রশ্নে মনে করুন |
| --- | --- |
| [৪৮. ACL](./acls) | গুনতি শূন্য মানে কী? |
| [৪৯. Firewall](./firewall) | নিয়ম বদলেও চলতি আলাপ চলে কেন? |
| [৫০. DMZ](./dmz) | উঠান থেকে ভেতরে কোন দরজা, কয়টি? |
| [৫১. ARP spoofing](./arp-spoofing) | মিথ্যাটি কে ধরতে পারে, আর কেন সে-ই? |
| [৫২. খোলা দরজা](./exposed-doors) | Password-এর বদলে চাবি কেন? |
| [৫৩. DDoS](./ddos) | বেঞ্চ ভরে কোন চিঠিতে? |
| [৫৪. VPN](./vpn) | `AllowedIPs`-এর দুটি কাজ কী কী? |
| [৫৫. বাইরে থেকে অফিস](./vpn-remote) | Split আর full tunnel-এর তফাত? |
| [৫৬. Zero trust](./zero-trust) | "তুমি কে"-র পরের প্রশ্নটি কী? |

---

দোকান এখন পাহারায়। কিন্তু এত দিন "server" বলতে আমরা একটি যন্ত্র বুঝেছি, যার গায়ে একটি তার। আজকের server-রা থাকে অন্যের দালানে, একটি যন্ত্রের ভেতরে কুড়িটি হয়ে, আর তাদের তারগুলোও শুধু software। Part ৮-এ সেই জগৎ: Linux-এর ভেতরের network, container আর cloud।

**পরের অধ্যায়:** [৫৭. Namespace: এক যন্ত্রের ভেতরে অনেক ঘর](./namespaces)
