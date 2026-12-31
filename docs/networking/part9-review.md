# শেষ রিভিশন: এক কোম্পানি, ছয় রাত

> **এই পাতা শেষে পারবেন:** নিজের বানানো পুরো একটি network-এ অচেনা রোগ ধরতে আর সারাটি **নকশায়** তুলতে, পুরো বইয়ের নয়টি Part এক পাতায় মনে করতে, আর এরপর কোন দিকে যাবেন তা ঠিক করতে।
>
> **আগে জানা দরকার:** অধ্যায় [৬৬](./own-router) থেকে [৭৪](./interview-table)

## এক পাতায় পুরো Part

এই Part-এ নতুন শব্দ প্রায় শেখানো হয়নি। বানানো হয়েছে:

1. আশি লাইনের একটি রাউটার, যেটি শেখাল চিঠি "দেখা" আর "নেওয়া" এক নয় ([অধ্যায় ৬৬](./own-router))।
2. একটি আসল রাউটার, যেটি বিদ্যুৎ গেলে নিজে ফেরে, আর ভাঙলে বন্ধ দিকে ভাঙে ([অধ্যায় ৬৭](./shop-router))।
3. একটি DNS server, যার দুই byte-এর ভুল দোকানকে দশ সেকেন্ডে একবারের internet দিয়েছিল ([অধ্যায় ৬৮](./own-dns))।
4. একটি কোম্পানির network: কাগজে ([৬৯](./company-plan)), এক রাতে ([৭০](./company-build)), দুই রাউটারে ([৭১](./company-doors)), আর অন্যের হাতে তুলে দেওয়ার মতো করে ([৭২](./company-handover))।
5. আর সেগুলো মুখে বলার অভ্যাস ([৭৩](./interview-questions), [৭৪](./interview-table))।

## Project: ছয় রাতের phone

[আগের মতোই](./part1-review) নিয়ম: অনুমান লিখুন, প্রমাণ জোগাড় করুন, এক বাক্যে কারণ, তারপর সারান। `lab.sh` খুলে দেখবেন না।

এবার দুটি জিনিস নতুন। এক, সব কয়টি **একই কোম্পানিতে**, যেটি আপনি বানিয়েছেন, তাই নকশা আপনার হাতে: `/etc/company/company.plan`। দুই, সারানো মানে শুধু চালু করা নয়। যেখানে দোষ নকশা বা `make.py`-তে, সেখানে সারাটিও **সেখানেই**, নইলে পরের restart-এ রোগ ফিরবে।

### Case ৪৯: ঠিকানা আছে, পথ নেই

```bash
lab case49
```

```text [আউটপুট]
Case 49. Upstairs was cleaned up last night. This morning the phones of the customers join the Wi-Fi and get an address, and nothing opens. The manager, on the same floor, works as always.
```

::: details ইঙ্গিত
ঠিকানা কে দিল, আর gateway কোথায় বসে? দুটি একই যন্ত্র নাও হতে পারে।
:::

::: details সমাধান
```bash
ip -n guest -br addr show dev eth0 | awk '{print $3}'
for a in 10.47.4.3 10.47.4.1; do echo "$a $(on guest ping -c 1 -W 1 $a | grep -o '[0-9]* received')"; done
chief
on upper bridge vlan show dev ground | awk 'NR > 1 {print $NF}' | xargs
```

```text [আউটপুট]
10.47.4.150/23
10.47.4.3 1 received
10.47.4.1 0 received
r1
10 20 40
```

ঠিকানা `.150`, মানে বিলি করেছে `r2` (`r1` দেয় `.100` থেকে)। `r2` দোতলাতেই, একই switch-এ, তাই তাকে পাওয়া যায়। কিন্তু প্রধান `r1`, নিচতলায়, আর `.1` তার কাছে। দোতলা থেকে নিচতলার তারে ঘরগুলো ১০, ২০, ৪০। অতিথিদের **৩০ নেই**। গত রাতের পরিষ্কারে কেউ একটি "অচেনা" নম্বর মুছেছেন।

```bash
on upper bridge vlan add dev ground vid 30
on guest curl -s -m 2 http://rinacafe.example/
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
```

**এক বাক্যে:** ঠিকানা দিয়েছে পাশের রাউটার, gateway নিচতলায়, আর মাঝের তার থেকে সেই ঘরের নম্বর মোছা।
:::

### Case ৫০: একটি না-পড়া চিঠি

```bash
lab case50
```

```text [আউটপুট]
Case 50. Since ten o'clock 'the internet is down' for everybody. The database by its name (db.rina.internal) opens. The provider says: nothing is wrong, and we wrote to you last month.
```

::: details ইঙ্গিত
"Internet নেই" কথাটি বিশ্বাস করবেন না। বাইরের একটি IP-তে সরাসরি যান। তারপর ভাবুন, ভেতরের নাম আর বাইরের নাম কি একই জন বলে?
:::

::: details সমাধান
```bash
on counter curl -s -m 2 http://198.51.100.80/
on counter dig +tries=1 +time=2 rinacafe.example 2>&1 | grep -oE "status: [A-Z]+|timed out" | head -n 1
grep ^server /etc/company/r1/names.conf
on r1 dig +tries=1 +time=1 @198.51.100.53 rinacafe.example | grep -oE "no servers could be reached"
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
timed out
server=198.51.100.53
no servers could be reached
```

Internet আছে, নাম নেই। ভেতরের নাম আমাদের রাউটার নিজে জানে, তাই সেটি চলে। বাইরের নামের জন্য সে জিজ্ঞেস করে `198.51.100.53`-কে, আর সেখানে আর কেউ থাকে না। গত মাসের চিঠিতে লেখা ছিল, নতুন ঠিকানা `.54`।

ঠিকানাটি লেখা `make.py`-র ভেতরে, তাই সারা সেখানে:

```bash
cd /etc/company; sed -i 's/server=198.51.100.53/server=198.51.100.54/' make.py
python3 make.py company.plan; ./apply.sh r2; ./apply.sh r1; waitchief r1; cd /root
on counter curl -s -m 3 http://rinacafe.example/
```

```text [আউটপুট]
4 rooms, 6 permissions, written for r1 and r2
<h1>Rina Cafe</h1>
```

আর যেন আবার না হয়: একটির জায়গায় **দুটি** `server=` লাইন, দুই আলাদা কোম্পানির। একজন চুপ করলে `dnsmasq` অন্যজনকে জিজ্ঞেস করে। সাথে কোম্পানির চিঠি যেন রাফির নিজের email-এ নয়, দলের ঠিকানায় আসে।

**এক বাক্যে:** কোম্পানির DNS server-এর ঠিকানা বদলেছে, আর আমাদের রাউটার পুরোনোটিকেই জিজ্ঞেস করছে।
:::

### Case ৫১: যে রাউটার কাজেই ছিল না

```bash
lab case51
```

```text [আউটপুট]
Case 51. The second router (r2) went out for repair at noon. It was not even in charge. Since then the counter has no internet and no database. The manager, in the same room, has both.
```

::: details ইঙ্গিত
একই ঘরের দুজন, একজন চলে, একজন চলে না। দুজনের একই জিনিস পাশাপাশি রাখুন।
:::

::: details সমাধান
```bash
for m in counter manager; do echo "$m $(ip -n $m route | grep default)"; done
```

```text [আউটপুট]
counter default via 10.47.1.3 dev eth0
manager default via 10.47.1.1 dev eth0
```

`counter`-এর gateway `.3`, যেটি `r2`-এর **নিজের** ঠিকানা, সবার ঠিকানা `.1` নয়। কেউ কোনো এক দিন, হয়তো পরীক্ষার সময়, হাতে বসিয়েছিলেন। এতদিন চলেছে, কারণ `r2` প্রধান না হলেও চিঠি এগিয়ে দিত, ধীর লাইনটি দিয়ে। কাউন্টার হয়তো মাসের পর মাস "একটু ধীর" ছিল, কেউ নালিশ করেনি।

```bash
dhcp counter | grep -o "lease of [0-9.]*"
ip -n counter route | grep default
on counter curl -s -m 2 http://10.47.2.60:5432/
```

```text [আউটপুট]
lease of 10.47.1.100
default via 10.47.1.1 dev eth0
today: 214 orders
```

**এক বাক্যে:** কাউন্টারের gateway হাতে বসানো, দ্বিতীয় রাউটারের নিজের ঠিকানায়, তাই সে দুই রাউটারের সুবিধার বাইরে ছিল।
:::

### Case ৫২: চাবি ঠিক, দরজা চেনে না

```bash
lab case52
```

```text [আউটপুট]
Case 52. r1 lost its power, and r2 took over as in every drill. Dhaka works. Karim in Chattogram sees no orders. The tunnel script is on both routers, and the keys are right.
```

::: details ইঙ্গিত
সুড়ঙ্গের দুই মুখে দাঁড়ান। ঢাকার ডাক কি চট্টগ্রামের card পর্যন্ত পৌঁছায়? পৌঁছালে তার পরে কে আছে?
:::

::: details সমাধান
```bash
on r2 wg show wg0 | grep -c "latest handshake"
spy ctg big "udp port 51820 and src 192.0.2.10" sleep 7 | grep -c "^IP" | awk '{print ($1 > 0 ? "the calls of r2 arrive" : "nothing arrives")}'
on ctg nft list chain ip gate in | grep 51820
```

```text [আউটপুট]
0
the calls of r2 arrive
                iifname "big" udp dport 51820 ip saddr != 203.0.113.10 drop
```

`r2` ডাকছে, ডাক পৌঁছাচ্ছে, কিন্তু একবারও হাত মেলেনি (`0`)। চট্টগ্রামের রাউটারে কেউ সদিচ্ছায় লিখেছিলেন, "সুড়ঙ্গের দরজায় শুধু ঢাকার ঠিকানা"। ঢাকার ঠিকানা তখন একটিই ছিল।

```bash
on ctg nft 'flush chain ip gate in; add rule ip gate in iifname "big" udp dport 51820 ip saddr != { 203.0.113.10, 192.0.2.10 } drop'
for i in $(seq 12); do on karim curl -s -m 1 http://10.47.2.60:5432/ && break; done
```

```text [আউটপুট]
today: 214 orders
```

WireGuard নিজে চাবি ছাড়া কাউকে উত্তর দেয় না, তাই ঠিকানার পাহারা এখানে বাড়তি এক স্তর। রাখা যায়, কিন্তু তাহলে সেটিও নকশার অংশ: দ্বিতীয় লাইন কেনার দিন যে তালিকায় "কোথায় কোথায় আমাদের ঠিকানা লেখা আছে" থাকার কথা, এটি সেই তালিকার একটি লাইন। Bank আর bKash-এর মতো যাঁরা আপনার ঠিকানা দেখে ঢুকতে দেন, তাঁরাও।

**এক বাক্যে:** চট্টগ্রামের firewall শুধু প্রথম লাইনের ঠিকানা চেনে, দ্বিতীয়টি থেকে আসা ঠিক চাবির ডাকও ফেলে দেয়।
:::

### Case ৫৩: সুস্থ লাইন, তবু ছুটিতে

```bash
lab case53
```

```text [আউটপুট]
Case 53. Since this morning the whole company runs on the second, slow line. The first provider has measured his line three times: 50 Mbps, no fault. r1 is healthy, all lights are on.
```

::: details ইঙ্গিত
`r1` নিজে থেকে সরে দাঁড়ায় একটিমাত্র কারণে। সে কাকে, কী দিয়ে ডাকে?
:::

::: details সমাধান
```bash
chief
grep 'script "' /etc/company/r1/vrrp.conf
on r1 ping -c 1 -W 1 198.51.100.1 | grep -o "[0-9]* received"
on r1 curl -s -m 2 http://198.51.100.80/
```

```text [আউটপুট]
r2
  script "/usr/bin/ping -c 1 -W 1 198.51.100.1"
0 received
<h1>Rina Cafe</h1>
```

`r1`-এর লাইন দিয়ে website খোলে, `ping` যায় না। প্রথম কোম্পানি আজ সকালে তাদের যন্ত্রে `ping` বন্ধ করেছে, আর আমাদের চৌকিদার শুধু `ping` চেনে। কোম্পানি সত্যি বলছে, `r1`-ও সত্যি বলছে। ভুল হলো **প্রশ্নটি**: আমরা জানতে চাই "মানুষ website পায়?", জিজ্ঞেস করি "ওই যন্ত্র ping-এর উত্তর দেয়?"

```bash
cd /etc/company; sed -i 's#/usr/bin/ping -c 1 -W 1 198.51.100.1#/usr/bin/nc.openbsd -z -w 1 198.51.100.80 443#' make.py
python3 make.py company.plan; ./apply.sh r2; ./apply.sh r1; waitchief r1; chief; cd /root
```

```text [আউটপুট]
4 rooms, 6 permissions, written for r1 and r2
r1
```

এখন চৌকিদার একটি সত্যিকারের দরজায় টোকা দেয়। আসল দোকানে একটি নয়, **দুই-তিনটি আলাদা** জায়গা, আর সব কয়টি চুপ করলে তবেই লাইন মৃত। আর প্রধান বদলালে যেন একটি বার্তা আসে: এই রোগে সবচেয়ে বড় ক্ষতি ছিল সকাল থেকে কেউ না জানা।

**এক বাক্যে:** চৌকিদার `ping`-কে লাইনের প্রাণ ভেবেছিল, আর কোম্পানি শুধু `ping` বন্ধ করেছে।
:::

### Case ৫৪: একই মডেল, অন্য যন্ত্র

```bash
lab case54
```

```text [আউটপুট]
Case 54. The recorder in the attic was replaced by the same model. It has an address and it records. From the office, http://attic.rina.internal:8080/ does not open any more.
```

::: details ইঙ্গিত
নামটি কোন ঠিকানা বলে, আর যন্ত্রটি কোন ঠিকানায়? কে ঠিক করেছিল যে তার ঠিকানা `.77`?
:::

::: details সমাধান
```bash
on counter getent hosts attic.rina.internal
grep attic /etc/company/company.plan
ip -n attic link show dev eth0 | grep -o "ether [0-9a-f:]*"
ip -n attic -4 -o addr show dev eth0 | grep -c "10.47.3.77"
```

```text [আউটপুট]
10.47.3.77      attic.rina.internal
host attic   things   77  02:00:00:00:01:77
ether 02:00:00:00:02:77
0
```

নাম বলে `.77`, যন্ত্রটি অন্য কোথাও। "সব সময় একই ঠিকানা" প্রতিশ্রুতিটি ছিল একটি **MAC-এর** কাছে, মডেলের কাছে নয়। নতুন recorder-এর MAC আলাদা, তাই DHCP তাকে সাধারণ অতিথির মতো তালিকার পরের ঠিকানাটি দিয়েছে।

সারা নকশায়, এক লাইন:

```bash
cd /etc/company; sed -i '/^host attic/s/02:00:00:00:01:77/02:00:00:00:02:77/' company.plan
python3 make.py company.plan; cd /root
grep -h 02:00:00:00:01:77 /run/company/r1.leases | cut -d' ' -f2,3
```

```text [আউটপুট]
4 rooms, 6 permissions, written for r1 and r2
02:00:00:00:01:77 10.47.3.77
```

দ্বিতীয় লাইনটি একটি ফাঁদ। নকশা ঠিক হলো, কিন্তু `r1`-এর বিলির খাতায় `.77` এখনো **পুরোনো** recorder-এর নামে, বারো ঘণ্টার মেয়াদে। সেটি যে আবর্জনায়, রাউটার জানে না, আর এক ঠিকানা দুজনকে দেওয়ার ঝুঁকি সে নেয় না। এই অবস্থায় বসালে `r1` নতুনটিকে `.77` দিতে অস্বীকার করবে, `r2` হয়তো দেবে, আর ফল নির্ভর করবে কে আগে উত্তর দিল তার উপর। হয় কাল পর্যন্ত অপেক্ষা, নয়তো খাতা থেকে পুরোনো লাইনটি কেটে তারপর বসানো:

```bash
for r in r1 r2; do kill $(cat /run/company/$r.names); sleep 0.3; sed -i '/02:00:00:00:01:77/d' /run/company/$r.leases; done
/etc/company/apply.sh r2; /etc/company/apply.sh r1; waitchief r1
dhcp attic | grep -o "lease of [0-9.]*"
on counter curl -s -m 2 http://attic.rina.internal:8080/
```

```text [আউটপুট]
lease of 10.47.3.77
recorder: 90 days of film, no password
```

আর শেষ লাইনটি আবার পড়ুন: "no password"। নতুন যন্ত্র, পুরোনো অভ্যাস। ঘরের দেয়াল তাকে অতিথি থেকে বাঁচাচ্ছে, কিন্তু [দেয়াল একটি স্তর](./zero-trust), শেষ স্তর নয়।

**এক বাক্যে:** বাঁধা ঠিকানা MAC ধরে, আর পুরোনো MAC লেখা ছিল দুই জায়গায়: নকশায়, আর রাউটারের বিলির খাতায়।
:::

## ছয়টি রাতের মিল

ছয়টি কারণ আবার পড়ুন: একটি তার থেকে মোছা নম্বর, একটি না-পড়া চিঠি, একটি হাতে বসানো ঠিকানা, একটি পুরোনো তালিকা, একটি ভুল প্রশ্ন, একটি বদলানো যন্ত্র। **একটিও protocol-এর রহস্য নয়।** সবগুলোই এমন একটি জায়গা, যেখানে network-এর একটি সত্য দুই জায়গায় লেখা ছিল, আর একটি বদলেছে।

ভালো network engineer-এর বেশির ভাগ কাজ এটিই: প্রতিটি সত্য **এক জায়গায়** লেখা, বাকিগুলো তা থেকে বানানো, আর যেখানে সেটি পারা যায় না, সেখানে একটি চৌকিদার।

## মিশিয়ে প্রশ্ন, পুরো বই থেকে

**১. একজন বললেন, "আমি tcpdump-এ দেখেছি চিঠি পৌঁছেছে, তাই network-এর দোষ নেই।" তিনটি পাল্টা সম্ভাবনা বলুন।**

::: details উত্তর
(১) চিঠি পৌঁছেছে কিন্তু kernel ফেলে দিয়েছে: যোগফল ভুল, firewall, ভুল ঘর। (২) পৌঁছেছে, উত্তরও গেছে, কিন্তু উত্তরটি **ফেরার পথে** হারিয়েছে: gateway নেই, অন্য রাউটার দিয়ে গেছে। (৩) ছোট চিঠি পৌঁছেছে, বড়টি নয়। "Network" মানে যাওয়া **আর** আসা, সব মাপে।
:::

**২. একটি ঘরের সবাই ঠিক, বাকি ঘরগুলো থেকে কেউ তাকে পায় না। তিনটি তলায় একটি করে কারণ।**

::: details উত্তর
Layer 2: সেই ঘরের নম্বর রাউটারের তারে নেই, তাই ঘরটি নিজের ভেতরে চলে, বেরোতে পারে না। Layer 3: রাউটারে সেই পাড়ার পথ নেই, বা যন্ত্রগুলোর gateway ভুল। তার উপরে: firewall-এর ছকে ঘরটির দিকে কোনো "হ্যাঁ" নেই। আলাদা করতে: ওই ঘর থেকে gateway-কে `ping`।
:::

**৩. ছোট একটি দোকানের জন্য কোনটি আগে কিনবেন: দ্বিগুণ গতির লাইন, দ্বিতীয় কোম্পানির ধীর লাইন, না ভালো firewall-এর বাক্স?**

::: details উত্তর
প্রশ্নটির সৎ উত্তর একটি প্রশ্ন: কোন ব্যথাটি টাকা খাচ্ছে? তবে বেশির ভাগ দোকানে লাইন ভরা থাকে না, [সারি খারাপ থাকে](./qos), সেটি বিনা পয়সায় সারে। বিভ্রাটে বিক্রি বন্ধ হয়, তাই দ্বিতীয় ধীর লাইনের দাম আগে ওঠে। আর ঘর ভাগ আর একটি ছোট firewall সাধারণ Linux বা OpenWrt-তেই হয়।
:::

**৪. `10.47.1.10` থেকে `198.51.100.80`-তে একটি HTTPS চাওয়া। কোম্পানির `r1` পেরোনোর পরে চিঠির কোন কোন ঘর বদলে যায়?**

::: details উত্তর
দুই MAC (নতুন মোড়ক), প্রেরকের IP আর হয়তো port (NAT), TTL এক কম, আর তাই IP ও TCP দুটিরই যোগফল। VLAN-এর নম্বর খুলে যায়। বদলায় না: গন্তব্যের IP ও port, আর তালার ভেতরের একটি byte-ও নয়।
:::

**৫. রাত তিনটা, "সব বন্ধ"। আপনি বাসায়, হাতে phone, সেখানে শুধু VPN। VPN-ও লাগে না। কী দিয়ে শুরু?**

::: details উত্তর
VPN না লাগা নিজেই একটি তথ্য: হয় লাইন, নয় রাউটার, নয় বিদ্যুৎ। বাইরে থেকে দুই লাইনের ঠিকানা আলাদা করে টোকা দিন। দুটিই চুপ: বিদ্যুৎ বা দুই রাউটার, কাউকে phone করে বাতি দেখতে বলুন, [দেয়ালের কাগজ](./company-handover) ধরে। একটি চুপ: প্রধান বদলায়নি কেন, সেটি প্রশ্ন। আর কাল সকালে: বাইরে থেকে দেখার একটি পাহারা, যেটি আপনার আগেই জানবে।
:::

**৬. এই বইয়ের সবচেয়ে দরকারি তিনটি command, আপনার মতে? কেন?**

::: details উত্তর
ঠিক উত্তর একটি নয়, কারণটিই উত্তর। একটি মত: `ip route get <ঠিকানা>` (যন্ত্রটি **কী করবে** তা বলে, আমি কী ভাবি তা নয়), `tcpdump` (শেষ কোথায় দেখা গেছে), আর `curl -v -w` (কোন ধাপে কত সময়)। আপনার তিনটি আলাদা হলে কারণসহ খাতায় লিখুন, আর ছয় মাস পরে আবার দেখুন।
:::

## নয়টি Part, এক এক বাক্যে

| Part | যা নিয়ে গেলেন |
| --- | --- |
| [১. প্রথম network](./basics) | প্রতিটি কথা ছোট খামে ভাগ হয়, আর প্রতিটি তলা শুধু নিজের খামটি পড়ে |
| [২. ঠিকানার হিসাব](./subnetting) | ঠিকানার একটি অংশ পাড়া, বাকিটা বাড়ি, আর দাগটি আপনি টানেন |
| [৩. ভরসার আলাপ](./ports) | নিচের পথ হারায়, ভরসা বানায় দুই প্রান্ত |
| [৪. নাম ও web](./dns-basics) | নাম, তালা, চাওয়া, আর মাঝে যারা মনে রাখে |
| [৫. অফিসের ভেতর](./switching) | তার এক, ঘর অনেক |
| [৬. দূরের পথ](./routing-basics) | কেউ পুরো পথ জানে না, সবাই পরের মোড়টি জানে |
| [৭. নিরাপত্তা](./acls) | যা লেখা নেই তা বন্ধ, আর পাহারা কয়েক স্তরে |
| [৮. Linux, cloud ও বড় system](./namespaces) | নতুন নাম, পুরোনো জিনিস |
| [৯. Project ও Interview](./own-router) | একটি সত্য, এক জায়গায় লেখা, আর ভেঙে দেখা |

## রিভিশনের খাতা

| কবে | কী করবেন |
| --- | --- |
| আজ | ছয়টি রাত, নোটসহ |
| ৩ দিন পরে | case ৪৯, ৫২ ও ৫৩ আবার, নোট না দেখে, প্রতিটি পাঁচ মিনিটে |
| ৭ দিন পরে | ফাঁকা কাগজে নিজের বাসা বা অফিসের চারটি [কাগজ](./company-plan) |
| ৩০ দিন পরে | `lab blank` থেকে, বই না দেখে, একটি পুরো রাউটার, `health.sh` সবুজ হওয়া পর্যন্ত |
| তারপর রোজ | একটি `lab mystery`, শব্দ করে |

| অধ্যায় | এক প্রশ্নে মনে করুন |
| --- | --- |
| [৬৬. নিজের রাউটার](./own-router) | পাঁচ নম্বর কাজটি কী? |
| [৬৭. দোকানের রাউটার](./shop-router) | ভাঙলে কোন দিকে ভাঙবে, কে ঠিক করে? |
| [৬৮. নিজের DNS server](./own-dns) | Photocopy-র কোণে কার নম্বর? |
| [৬৯. আগে কাগজে](./company-plan) | চিলেকোঠায় কী ছিল? |
| [৭০. এক রাতে বাসা বদল](./company-build) | কোন তার সবার শেষে? |
| [৭১. দুই রাউটার, দুই লাইন](./company-doors) | সুড়ঙ্গ কার সাথে হাঁটে? |
| [৭২. হস্তান্তর](./company-handover) | চিরকুট কেন দুবার মরে? |
| [৭৩. এক প্রশ্ন, পাঁচ গভীরতা](./interview-questions) | চল্লিশ সেকেন্ডের পরে কী করবেন? |
| [৭৪. Interview-এর টেবিলে](./interview-table) | প্রথম মিনিটের চার প্রশ্ন? |

## এরপর কোন দিকে

- **Server আর cloud টানে:** [Docker](/docker/), তারপর নিজের একটি ছোট server ভাড়া নিয়ে `health.sh`-এর মতো পাহারা বসান।
- **বড় system টানে:** [System Design](/system-design/)। Load balancer, cache, একাধিক region, সব এই বইয়ের জিনিস, বড় মাপে।
- **Code টানে:** [Python](/python/) বা [Node.js](/nodejs/) দিয়ে `dns.py`-কে একসাথে অনেকের জন্য লিখুন।
- **নিরাপত্তা টানে:** নিজের ল্যাবে [Part 7](./acls) আবার, এবার পাহারাদারের চোখে log পড়ে।
- **যন্ত্রপাতির কোম্পানির পরীক্ষা (যেমন CCNA) দিতে চান:** ধারণা প্রায় সব চেনা লাগবে। বাকি থাকবে তাদের command-এর ভাষা, আর কিছু নিজস্ব নাম।

---

প্রথম পাতায় একটি তার ছিল, দুটি কম্পিউটারের মাঝে, আর একটি order যেটি রান্নাঘরে পৌঁছাত না। তারপর দোকানটি বড় হলো, আপনিও।

সেই একই চারটি প্রশ্ন কিন্তু শেষ পাতাতেও রইল: চিঠি কোথায় যাচ্ছে, পরের মোড় কোনটি, শেষ কোথায় দেখা গেছে, আর ফেরার পথ আছে কি না। নতুন প্রযুক্তি আসবে, নতুন নামে। আপনি নাম দেখে ভয় পাবেন না, একটি `spy` বসাবেন।

বইটি শেষ। [সূচিপত্রে](./) ফিরুন, অথবা `lab mystery` লিখে শুরু করুন।
