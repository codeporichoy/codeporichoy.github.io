# Part 1 রিভিশন: ছয়টি বিকল দোকান

> **এই পাতা শেষে পারবেন:** এমন একটি network সারাতে, যেখানে কী ভাঙা তা কেউ আপনাকে বলে দেয়নি।
>
> **আগে জানা দরকার:** অধ্যায় [১](./basics) থেকে [৮](./commands)

## এক পাতায় পুরো Part

একটি click-এর সাথে হেঁটে গেলে Part ১-এর সব কিছু এক সুতোয় গাঁথা যায়:

1. আপনি নাম লিখলেন। Browser **DNS**-কে জিজ্ঞেস করে ঠিকানা পেল ([অধ্যায় ২](./one-click))।
2. কথাটি টুকরা হয়ে **খামে** ঢুকল: port-এর খাম, তার ওপর IP-র খাম ([অধ্যায় ৪](./tcp-ip-model))।
3. কম্পিউটার নিজেকে জিজ্ঞেস করল, "গন্তব্য কি আমার পাড়ার?" **Mask** দিয়ে হিসাব করে দেখল, না। তাই দিতে হবে gateway-কে ([অধ্যায় ৭](./ipv4))।
4. Gateway-র **MAC** জানতে ARP-এ ডাকল, তারপর বাইরের খামে সেটি লিখল ([অধ্যায় ৬](./mac-addressing))।
5. Card সেটিকে বিদ্যুৎ, আলো বা তরঙ্গ বানিয়ে **তারে** ছাড়ল ([অধ্যায় ৫](./cables))।
6. রাউটার বাইরের খাম খুলে নতুন খামে ভরল, পরের জনকে দিল। এভাবে শেষ পর্যন্ত।
7. মাঝে কোথাও আটকালে আপনি **তলা ধরে** খোঁজেন ([অধ্যায় ৩](./osi-model)), আর **যন্ত্র দিয়ে** প্রমাণ দেখান ([অধ্যায় ৮](./commands))।

## Project: ছয়টি ফোন

ল্যাবে ছয়টি বিকল দোকান বানানো আছে: `lab case1` থেকে `lab case6`। প্রতিটি একটি নালিশ দেয়, কী ভাঙা তা বলে না। আপনার কাজ:

1. নালিশটি পড়ুন, আর হাত দেওয়ার আগে **একটি অনুমান লিখুন**: কোন তলা?
2. কমান্ড চালিয়ে প্রমাণ জোগাড় করুন।
3. কারণটি **এক বাক্যে** লিখুন।
4. সারান, আর নালিশের কাজটি নিজে করে দেখুন সত্যিই সেরেছে কি না।

নিয়ম দুটি: `lab.sh` file খুলে দেখবেন না, আর একটি case-এ অন্তত দশ মিনিট চেষ্টা না করে সমাধান খুলবেন না। আটকে গেলে আগে ইঙ্গিতটি দেখুন। যন্ত্রগুলোর নাম আর ঠিক ঠিকানা [অধ্যায় ২](./one-click)-এর ছবিতে আছে।

### Case ১: শুধু laptop

```bash
lab case1
```

```text [আউটপুট]
Case 1. Laptop: the printer works, the internet does not.
```

তুহিনের laptop থেকে printer চলে, internet চলে না।

::: details ইঙ্গিত
ঘরের ভেতরে সব চলে, বাইরে না। বাইরে যাওয়ার সময় প্রথম হাতটি কার?
:::

::: details সমাধান
```bash
on laptop ip route
on laptop ping -c 1 -W 1 192.168.1.1 | grep -o '[0-9]*% packet loss'
on laptop ping -c 1 -W 3 198.51.100.80 | grep -E 'From|loss'
on laptop ip neigh show 192.168.1.254
```

```text [নমুনা আউটপুট]
default via 192.168.1.254 dev eth0
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.12
0% packet loss
1 packets transmitted, 0 received, 100% packet loss, time 0ms
192.168.1.254 dev eth0 INCOMPLETE
```

আসল রাউটার (`.1`) সাড়া দেয়, কিন্তু laptop সব বাইরের packet দিতে চাইছে `.254`-কে, যে নামে এ ঘরে কেউ নেই (`INCOMPLETE` বা `FAILED`, মানে ডেকে সাড়া মেলেনি)। কেউ অন্য অফিসের অভ্যাসে `.254` লিখে দিয়েছেন।

```bash
on laptop ip route replace default via 192.168.1.1
on laptop curl -s http://rinacafe.example/menu.json
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
```

**এক বাক্যে:** laptop-এর default gateway ভুল (তলা ৩)।
:::

### Case ২: নিজেদের website নেই

```bash
lab case2
```

```text [আউটপুট]
Case 2. Everybody: our own site is down, other things work.
```

সব দোকান থেকেই অন্য সব চলে, শুধু `rinacafe.example` খোলে না।

::: details ইঙ্গিত
সবার হচ্ছে, তাই দোকানের যন্ত্রে সময় নষ্ট করবেন না। Server-এর দরজায় টোকা দিন। উত্তরটি কি সঙ্গে সঙ্গে এলো, নাকি চুপচাপ?
:::

::: details সমাধান
```bash
on counter dig +short rinacafe.example
on counter ping -c 1 198.51.100.80 | grep -o '[0-9]*% packet loss'
on counter nc -zv -w 2 198.51.100.80 80
on web ss -tln
```

```text [আউটপুট]
198.51.100.80
0% packet loss
nc: connect to 198.51.100.80 port 80 (tcp) failed: Connection refused
State Recv-Q Send-Q Local Address:Port Peer Address:Port
```

নাম ঠিক, যন্ত্র জেগে আছে, কিন্তু দরজায় `refused`। আর server-এর ভেতরে তাকালে কান পেতে থাকা দরজার তালিকাটি **খালি**: web server program-টিই চলছে না।

```bash
on web nginx -c /etc/lab/nginx.conf
on counter curl -s http://rinacafe.example/menu.json
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
```

**এক বাক্যে:** nginx বন্ধ ছিল (তলা ৪-এ লক্ষণ, কারণ তলা ৭-এর program)। আসল কাজ এখানে শেষ নয়। কেন বন্ধ হলো, আর বন্ধ হলে কে জানাবে, সেটিও বের করতে হবে।
:::

### Case ৩: কাউন্টারের অর্ধেক পৃথিবী

```bash
lab case3
```

```text [আউটপুট]
Case 3. Counter: orders reach the kitchen, nothing else works.
```

কাউন্টার থেকে রান্নাঘরে অর্ডার যায়। আর কিছুই চলে না।

::: details ইঙ্গিত
দেখতে case ১-এর মতো, কিন্তু এবার gateway-র ঠিকানাটি নেই-ই। কেন বসানো গেল না? ঠিকানার পেছনের ছোট সংখ্যাটি দেখুন, আর হিসাব করুন তার পাড়া কত থেকে কত।
:::

::: details সমাধান
```bash
on counter ip -br addr show eth0
on counter ip route
on counter ip route add default via 192.168.1.1
```

```text [আউটপুট]
eth0@if3         UP             192.168.1.10/29
192.168.1.8/29 dev eth0 proto kernel scope link src 192.168.1.10
Error: Nexthop has invalid gateway.
```

`/29`! বাড়ির জন্য মাত্র ৩টি bit, মানে আটটি ঠিকানা: `192.168.1.8` থেকে `.15`। রান্নাঘর (`.11`) কপালজোরে তার ভেতরে, তাই চলে। রাউটার (`.1`) বাইরে, তাই gateway হিসেবে বসাতেই দেয় না: `Nexthop has invalid gateway`।

```bash
on counter ip addr flush dev eth0
on counter ip addr add 192.168.1.10/24 dev eth0
on counter ip route add default via 192.168.1.1
on counter curl -s http://rinacafe.example/menu.json
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
```

**এক বাক্যে:** কাউন্টারের subnet mask ভুল, তাই তার পাড়াটি আট বাড়ির, আর gateway পাড়ার বাইরে (তলা ৩)।
:::

### Case ৪: সবার internet গেছে

```bash
lab case4
```

```text [আউটপুট]
Case 4. Everybody: no internet. Orders still reach the kitchen.
```

::: details ইঙ্গিত
অর্ডার চলে, মানে ঘরের ভেতরটা ভালো। কাছ থেকে দূরে হাঁটুন: রাউটার, তারপর? একসময় রাউটারে **গিয়ে** দেখতে হবে।
:::

::: details সমাধান
```bash
on counter ping -c 1 192.168.1.1 | grep -o '[0-9]*% packet loss'
on counter ping -c 1 -W 1 198.51.100.80 | grep -o '[0-9]*% packet loss'
on router ip -br link | grep -v lo
```

```text [নমুনা আউটপুট]
0% packet loss
100% packet loss
lan@if6          UP             02:00:00:00:01:01 <BROADCAST,MULTICAST,UP,LOWER_UP>
wan@if2          DOWN           02:00:00:00:02:10 <NO-CARRIER,BROADCAST,MULTICAST,UP>
```

রাউটারের দুটি card। `lan` ঠিক আছে, কিন্তু `wan`-এ `NO-CARRIER`: ওপারে কেউ নেই। বাইরের তার খোলা, বা ISP-র যন্ত্র বন্ধ। আপনার দিকের তার আর plug দেখুন, তারপর ফোন। আর ফোনে বলুন: "আমার রাউটারের WAN-এ link নেই।" ল্যাবে ISP-র দিকটিও আমাদের হাতে:

```bash
on isp ip link set shop up
sleep 1
on counter curl -s http://rinacafe.example/menu.json
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
```

**এক বাক্যে:** রাউটার আর ISP-র মাঝের link নেই (তলা ১)।
:::

### Case ৫: রান্নাঘরের কোনো site খোলে না

```bash
lab case5
```

```text [আউটপুট]
Case 5. Kitchen: no site opens. The laptop is fine.
```

::: details ইঙ্গিত
সংখ্যার ঠিকানায় কি যাওয়া যায়? গেলে, সংখ্যাটি জানায় কে?
:::

::: details সমাধান
```bash
on kitchen ping -c 1 198.51.100.80 | grep -o '[0-9]*% packet loss'
on kitchen cat /etc/resolv.conf
on kitchen dig +time=1 +tries=1 rinacafe.example | grep -E 'refused|timed out|status'
```

```text [আউটপুট]
0% packet loss
nameserver 192.168.1.1
;; communications error to 192.168.1.1#53: connection refused
```

সংখ্যায় যায়, নামে যায় না। DNS server হিসেবে লেখা আছে `192.168.1.1`, মানে রাউটার নিজে। অনেক বাসার রাউটার সত্যিই DNS-এর উত্তর দেয়, তাই অভ্যাসে মানুষ এটি লেখেন। কিন্তু এই রাউটারে সেই কাজটি চালু নেই, তাই `connection refused`।

```bash
echo "nameserver 198.51.100.53" > /etc/netns/kitchen/resolv.conf
on kitchen curl -s http://rinacafe.example/menu.json
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
```

**এক বাক্যে:** রান্নাঘরের DNS server এমন একজন, যে DNS-এর কাজ করে না (তলা ৭)।
:::

### Case ৬: কখনো খোলে, কখনো ঝোলে

```bash
lab case6
```

```text [আউটপুট]
Case 6. Counter: pages open, hang, open again, since the laptop came back from repair.
```

মিতুর নালিশ: "পাতা খোলে, আবার ঝুলে যায়, আবার খোলে।" আর একটি বাড়তি কথা: laptop-টি মেরামত থেকে ফেরার পর থেকে।

::: details ইঙ্গিত
"কখনো চলে কখনো চলে না" আর "নতুন একটি যন্ত্র ঢুকেছে", দুটি একসাথে। [অধ্যায় ৬](./mac-addressing)-এর ভূত।
:::

::: details সমাধান
```bash
on router arping -c 2 -I lan 192.168.1.10 | grep -o '\[.*\]' | sort | uniq
on laptop ip -br addr show eth0
on laptop arping -q -c 1 -A -I eth0 192.168.1.10
on counter curl -sS -m 2 http://rinacafe.example/menu.json
on router ip neigh show 192.168.1.10
```

```text [নমুনা আউটপুট]
[02:00:00:00:01:10]
[02:00:00:00:01:12]
eth0@if5         UP             192.168.1.10/24
curl: (28) Resolving timed out after 2000 milliseconds
192.168.1.10 dev lan lladdr 02:00:00:00:01:12 REACHABLE
```

`.10` নামে দুজন। Laptop একবার কথা বলতেই (আমরা `arping -A` দিয়ে সেটি ঘটালাম) মিতুর পাতা ঝুলে গেল। রাউটারের মাথায় এখন যে MAC, সেটি laptop-এর (`...01:12`)। মিতুর চাওয়া বাইরে ঠিকই যায়, কিন্তু **উত্তর ফেরে laptop-এর কাছে**। Laptop অবাক হয়ে ফেলে দেয়। রাউটার আবার মিতুর মুখ চিনলে চলে, laptop কথা বললে আবার যায়।

```bash
on laptop ip addr flush dev eth0
on laptop ip addr add 192.168.1.12/24 dev eth0
on laptop ip route add default via 192.168.1.1
on router ip neigh flush all
on counter curl -s http://rinacafe.example/menu.json
on router arping -c 2 -I lan 192.168.1.10 | grep -o '\[.*\]' | sort | uniq
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
[02:00:00:00:01:10]
```

**এক বাক্যে:** laptop আর কাউন্টার দুজনেরই ঠিকানা `192.168.1.10` (তলা ২-এ লক্ষণ, কারণ তলা ৩-এর ঠিকানা)।
:::

## কত পেলেন?

| ঠিক | মানে |
| --- | --- |
| ৬ | [Part ২](./subnetting)-এ যান। আপনি এখন যেকোনো ছোট অফিসের প্রথম ডাক্তার |
| ৪-৫ | যেটি আটকেছে, শুধু সেই অধ্যায়টি আবার পড়ুন |
| ০-৩ | [অধ্যায় ৩](./osi-model)-এর পাঁচটি দোকান হাতে করে আবার আসুন। প্রথমবারে এটি একদম স্বাভাবিক |

## মিশ্র প্রশ্ন

উত্তর না দেখে, জোরে বলে।

**১. নতুন লাইনে speed test ৯৪ Mbps, কেনা হয়েছে ৫০০। প্রথম ফোন ISP-কে?**

::: details উত্তর
না। ৯৪ মানে কোথাও একটি ১০০ Mbps-এর link: ছেঁড়া জোড়ার তার, পুরোনো switch, বা রাউটারের ১০০ Mbps port। আগে `ethtool` দিয়ে নিজের দিকটি দেখুন।
:::

**২. অফিসের সবার website ধীর। `curl -w`-এ `name found` ৫.০১, বাকি সব স্বাভাবিক। কী ঘটছে?**

::: details উত্তর
তালিকার প্রথম DNS server মৃত। কম্পিউটার পাঁচ সেকেন্ড অপেক্ষা করে দ্বিতীয়টিকে জিজ্ঞেস করছে, আর সে সঙ্গে সঙ্গে উত্তর দিচ্ছে। পাঁচ সেকেন্ড Linux-এর সাধারণ অপেক্ষার সময়, তাই সংখ্যাটিই ইঙ্গিত।
:::

**৩. Packet যখন দ্বিতীয় রাউটার থেকে তৃতীয়টিতে যাচ্ছে, তখন তার গায়ে কোন ঠিকানাগুলো শুরু থেকে একই, আর কোনগুলো নতুন?**

::: details উত্তর
গন্তব্যের IP একই (পাঠানোর IP-ও, NAT ছাড়া)। MAC দুটিই নতুন: দ্বিতীয় রাউটার থেকে তৃতীয় রাউটার। TTL দুই কমেছে।
:::

**৪. VPN চালু করলে ছোট পাতা খোলে, বড় file আটকে যায়। VPN ছাড়া সব ঠিক।**

::: details উত্তর
MTU। VPN বাড়তি খাম চাপায়, ভেতরে জায়গা কমে, আর "packet বড়" জানানোর ICMP কোথাও আটকে আছে। `ping -M do -s` দিয়ে প্রমাণ, তারপর VPN-এর MTU কমানো বা MSS clamping।
:::

**৫. একটি যন্ত্র `ping`-এর উত্তর দেয় না। সে কি আছে? একই ঘরে থাকলে এক কমান্ডে কীভাবে জানবেন?**

::: details উত্তর
`ping` দেওয়ার পর `ip neigh show <ঠিকানা>`। MAC দেখালে সে আছে, শুধু চুপ। `FAILED` হলে নেই। কারণ firewall `ping` আটকাতে পারে, কিন্তু ARP-এর উত্তর না দিলে সে কারও সাথেই কথা বলতে পারত না।
:::

**৬. কাউন্টার থেকে `localhost:8000` খোলে, রান্নাঘর থেকে `192.168.1.10:8000` খোলে না, সঙ্গে সঙ্গে `refused`।**

::: details উত্তর
Program শুনছে শুধু `127.0.0.1`-এ। `ss -tln`-এ নিশ্চিত হোন, আর `0.0.0.0`-তে শোনান। `refused` সঙ্গে সঙ্গে এসেছে বলে firewall-এর সন্দেহ কম।
:::

## রিভিশনের খাতা

Part ১-এর কাজের জ্ঞানটুকু এই এক পাতায়। ছাপিয়ে টেবিলে রাখতে পারেন।

| লক্ষণ | প্রথম সন্দেহ | প্রথম কমান্ড |
| --- | --- | --- |
| Card `DOWN` বা `NO-CARRIER` | তার, plug | `ip -br link` |
| ঘরের ভেতরে চলে, বাইরে না | Gateway | `ip route` |
| প্রায় সব চলে, একটি পাড়া না | Mask | `ip route get <ঠিকানা>` |
| সংখ্যায় চলে, নামে না | DNS | `dig`, `/etc/resolv.conf` |
| কখনো চলে, কখনো না | একই IP দুজনের, বা packet loss | `arping`, `mtr` |
| সঙ্গে সঙ্গে `refused` | Program বন্ধ, বা শুধু `127.0.0.1`-এ | `ss -tlnp` (ওপারে) |
| চুপচাপ `timed out` | Firewall | দুই পাশে `tcpdump` |
| ছোট যায়, বড় ঝোলে | MTU | `ping -M do -s 1472` |
| ঠিক ৯৪ Mbps | ১০০ Mbps link | `ethtool` |
| প্রতি click-এ একই বিরতি | Latency, বা server ভাবছে | `curl -w` |

পরের Part-এ ঠিকানার গভীরে যাব: একটি পাড়াকে হিসাব করে ভাগ করা, সবাইকে নিজে নিজে ঠিকানা দেওয়া (DHCP), আর এক public ঠিকানায় পুরো দোকান চালানো (NAT)।
