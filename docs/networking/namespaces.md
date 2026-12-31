# ৫৭. Namespace: এক যন্ত্রের ভেতরে অনেক ঘর

> **এই অধ্যায় শেষে পারবেন:** Docker ছাড়াই, নিজের হাতে, একটি container-এর পুরো network বানাতে: ঘর, তার, switch, gateway আর NAT। আর "server থেকে internet যায়, container থেকে যায় না" রোগটি ধাপে ধাপে ধরতে।
>
> **আগে জানা দরকার:** [MAC ও ARP](./mac-addressing), [NAT](./nat), [Switch](./switching), [Routing](./routing-basics)

## ঘটনাটি: রাতের update-এর পরে

রিনার website আর order-এর program এখন ভাড়া নেওয়া একটি server-এ, দুটি container-এ। রাতে server-এর update হলো, একবার restart। সকালে website খোলে, order আসে, সব ঠিক। শুধু একটি জিনিস বন্ধ: order-এর program আর bKash-এর সাথে কথা বলতে পারছে না।

রাফি server-এ ঢুকে `curl` করলেন, bKash খোলে। "Internet তো আছে!" Container-এর ভেতরে ঢুকে একই `curl`, উত্তর নেই। একই যন্ত্র, একই তার, একই internet, একজন পায়, আরেকজন পায় না।

তুহিন বললেন, "তুমি ভাবছ container একটি বাক্স, যেটি server-এর ভেতরে বসে server-এর internet ব্যবহার করে। Network-এর চোখে ওটি **আলাদা একটি কম্পিউটার**। চলো, একটি হাতে বানাই। বানাতে পারলে ভাঙাটাও ধরতে পারবে।"

## সহজ উপমা: একই দালানের ভাড়াটে

একটি বড় দালান। আগে একটিই পরিবার থাকত: এক দরজা, এক ডাকবাক্স, এক ঠিকানা। তারপর মালিক ভেতরে দেয়াল তুলে কয়েকটি flat বানালেন। দালান, ছাদ, পানির লাইন সবার এক। কিন্তু প্রতিটি flat-এর নিজের দরজা, নিজের ডাকবাক্স, নিজের ঠিকানার খাতা। এক flat-এ বসে অন্য flat-এর ডাকবাক্স দেখাই যায় না।

Linux-এ দালানটি হলো **kernel**, আর flat-এর নাম **network namespace**। প্রতিটি namespace-এর নিজের network card, নিজের ঠিকানা, নিজের [routing-এর খাতা](./routing-basics), নিজের firewall, নিজের port-এর সারি। Container মানে মূলত এটুকুই: একটি সাধারণ program, যাকে আলাদা ঘরে বসানো হয়েছে। (File, process, user-এর জন্যও আলাদা দেয়াল আছে, সেগুলো [Docker-এর বইয়ে](/docker/architecture)।)

একটি স্বীকারোক্তিও এখানে করে রাখি। প্রথম অধ্যায় থেকে ল্যাবে যত "কম্পিউটার" দেখেছেন, কাউন্টার, রান্নাঘর, রাউটার, সবই একেকটি network namespace। `on counter …` আসলে `ip netns exec counter …`-এর ছোট নাম। আপনি ছাপ্পান্নটি অধ্যায় ধরে এই জিনিসের ভেতরেই আছেন।

## ল্যাবে: খালি একটি ঘর

`server` একটি যন্ত্র, internet-এ যুক্ত, ভেতরে কিছু নেই। তার ভেতরে একটি ঘর বানাই, নাম `tea`:

```bash
lab server
ip netns add tea
echo "kernel of server: $(on server uname -r | cut -d. -f1), of tea: $(on tea uname -r | cut -d. -f1)"
on tea ip -br addr
on tea ping -c 1 203.0.113.10
```

```text [নমুনা আউটপুট]
server 203.0.113.10 --- isp --- web 198.51.100.80, dns 198.51.100.53, home 192.0.2.50
kernel of server: 7, of tea: 7
lo               DOWN
ping: connect: Network is unreachable
```

Kernel একটিই, দুই ঘরেই একই সংখ্যা। কিন্তু `tea`-র ভেতরে দাঁড়ালে network বলতে আছে শুধু `lo`, নিজের সাথে কথা বলার card, আর সেটিও ঘুমিয়ে (`DOWN`)। `ping` চিঠি পাঠানোর চেষ্টাই করেনি: `Network is unreachable`, মানে routing-এর খাতা পুরো ফাঁকা। দেয়াল উঠেছে, দরজা এখনো কাটা হয়নি।

## দরজা: দুই মাথাওয়ালা তার

ঘর থেকে বেরোতে তার লাগে। Linux একটি কাল্পনিক তার বানাতে পারে, যার নাম **veth** (virtual ethernet)। সব সময় জোড়ায় আসে: এক মাথায় যা ঢোকে, অন্য মাথা দিয়ে হুবহু তা বেরোয়। এক মাথা রাখব server-এ, অন্যটি `tea`-র ভেতরে:

```bash
ip -n server link add tea type veth peer name eth0 netns tea
ip -n server link set tea up; ip -n tea link set eth0 up; ip -n tea link set lo up
on tea ip -br link | cut -c1-30
```

```text [নমুনা আউটপুট]
lo               UNKNOWN
eth0@if3         UP
```

`tea`-র ভেতরে এখন একটি `eth0`। Container-এর ভেতরে যে `eth0` দেখেন, সেটি ঠিক এই জিনিস। নামের পাশের `@if…` অংশটি বলছে, "আমার অন্য মাথা অন্য ঘরে, সেখানকার এত নম্বর card।"

## সিঁড়িঘর: একটি switch

একটি ঘর হলে তারের server-এর দিকের মাথায় ঠিকানা দিয়েই কাজ চলত। কিন্তু ঘর আসবে আরও। তাই server-এর ভেতরে একটি [switch](./switching) বসাই। Linux-এ তার নাম **bridge**। দ্বিতীয় ঘর `coffee`-ও বানাই, আর দুটির তারই switch-এ লাগাই:

```bash
ip -n server link add shop0 type bridge
ip -n server addr add 172.18.0.1/24 dev shop0; ip -n server link set shop0 up
ip netns add coffee
ip -n server link add coffee type veth peer name eth0 netns coffee
ip -n server link set coffee up; ip -n coffee link set eth0 up; ip -n coffee link set lo up
for room in tea coffee; do ip -n server link set $room master shop0; done
ip -n tea addr add 172.18.0.2/24 dev eth0; ip -n coffee addr add 172.18.0.3/24 dev eth0
sleep 1; on tea ping -c 1 -W 1 172.18.0.3 | grep -o "[0-9]* received"
```

```text [আউটপুট]
1 received
```

দুই ঘর কথা বলছে। একটি জিনিস লক্ষ করুন: bridge-এর **নিজেরও** একটি ঠিকানা দিয়েছি, `172.18.0.1`। সাধারণ switch-এর ঠিকানা লাগে না। কিন্তু এটি একই সাথে switch আর server-এর একটি card, তাই সে-ই হবে ঘরগুলোর gateway। Docker বসালে যে `docker0` নামের card দেখা যায়, সেটি ঠিক এই জিনিস।

এখনই একটি পুরস্কার নিই। একই যন্ত্রে দুটি program একই port চাইলে দ্বিতীয়টি "address already in use" বলে মরে ([port-এর অধ্যায়](./ports))। আলাদা ঘরে?

```bash
mkdir -p /tmp/tea /tmp/coffee; echo "tea: 20" > /tmp/tea/index.html; echo "coffee: 60" > /tmp/coffee/index.html
for room in tea coffee; do (on $room python3 -m http.server 8080 -d /tmp/$room > /dev/null 2>&1 &); done; sleep 0.7
on server curl -s http://172.18.0.2:8080/; on server curl -s http://172.18.0.3:8080/
on server ss -tlnH | wc -l
```

```text [আউটপুট]
tea: 20
coffee: 60
0
```

দুজনেই ৮০৮০-তে, ঝগড়া নেই, কারণ port-এর সারি প্রতি ঘরে আলাদা। আর শেষ লাইনের `0` আরও মজার: server-এর নিজের চোখে port ৮০৮০-তে **কেউই** কান পেতে নেই। Server-এ বসে `ss` চালিয়ে container-এর program খুঁজে না পাওয়ার কারণ এটিই।

## রহস্যের সমাধান, তিন ধাপে

এবার রাফির রোগ। `tea` থেকে দূরের website:

```bash
on server curl -s -m 2 http://198.51.100.80/
on tea curl -s -m 2 http://198.51.100.80/ || echo "tea: nothing"
on tea ping -c 1 198.51.100.80 2>&1 | tail -n 1
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
tea: nothing
ping: connect: Network is unreachable
```

Server পায়, `tea` পায় না। তিনটি জিনিস লাগবে, আর প্রতিটির অভাবের চেহারা আলাদা। এই ক্রমটি মুখস্থ করার মতো।

**ধাপ ১: ঘর কি জানে কোন দিকে বেরোতে হয়?** `Network is unreachable` মানে জানে না। Gateway দিই:

```bash
ip -n tea route add default via 172.18.0.1
on tea ping -c 1 -W 1 198.51.100.80 2>&1 | tail -n 2 | head -n 1
spy server shop0 "icmp" on tea ping -c 1 -W 1 198.51.100.80 | grep "^IP"
spy server eth0 "icmp" on tea ping -c 1 -W 1 198.51.100.80 | grep "^IP" || echo "nothing left the server"
```

```text [নমুনা আউটপুট]
1 packets transmitted, 0 received, 100% packet loss, time 0ms
IP 172.18.0.2 > 198.51.100.80: ICMP echo request, id 168, seq 1, length 64
nothing left the server
```

এবার চিঠি ঘর থেকে বেরোল, `shop0` পর্যন্ত এল, কিন্তু `eth0` দিয়ে **বেরোল না**। Server চিঠিটি হাতে নিয়ে ফেলে দিয়েছে। কারণ চিঠিটি তার নিজের জন্য নয়, আর সে রাউটার নয়।

**ধাপ ২: server কি অন্যের চিঠি এগিয়ে দেয়?** Linux-এ এটি একটি সুইচ, আর স্বাভাবিক অবস্থায় বন্ধ:

```bash
on server sysctl net.ipv4.ip_forward
on server sysctl -w net.ipv4.ip_forward=1
spy server eth0 "icmp" on tea ping -c 1 -W 1 198.51.100.80 | grep "^IP"
```

```text [নমুনা আউটপুট]
net.ipv4.ip_forward = 0
net.ipv4.ip_forward = 1
IP 172.18.0.2 > 198.51.100.80: ICMP echo request, id 198, seq 1, length 64
```

বেরোল, কিন্তু উত্তর নেই। প্রেরকের ঠিকানাটি পড়ুন: `172.18.0.2`। এটি ভেতরের ঠিকানা, পৃথিবীর হাজারো server-এ একই নম্বরের ঘর আছে। ওপারের website উত্তর লিখেছে, কিন্তু পাঠাবে কোথায়?

**ধাপ ৩: বেরোনোর সময় নাম বদলানো।** [NAT](./nat), হুবহু বাসার রাউটারের মতো:

```bash
on server nft -f - <<'X'
table ip rooms {
  chain out {
    type nat hook postrouting priority srcnat; policy accept;
    ip saddr 172.18.0.0/24 oifname != "shop0" masquerade
  }
}
X
on tea curl -s -m 2 http://198.51.100.80/
spy server eth0 "icmp" on tea ping -c 1 -W 1 198.51.100.80 | grep "^IP"
```

```text [নমুনা আউটপুট]
<h1>Rina Cafe</h1>
IP 203.0.113.10 > 198.51.100.80: ICMP echo request, id 214, seq 1, length 64
IP 198.51.100.80 > 203.0.113.10: ICMP echo reply, id 214, seq 1, length 64
```

এবার বাইরে গেছে `203.0.113.10` নামে, আর উত্তরও ফিরেছে। `oifname != "shop0"` অংশটি বলছে, ঘর থেকে ঘরে গেলে নাম বদলাবে না, শুধু বাইরে গেলে।

তাহলে রাফির server-এ কী হয়েছিল? ধাপ ২। Docker চালু হওয়ার সময় `ip_forward` নিজেই `1` করে দেয়। কিন্তু রাতের update-এ একটি "নিরাপত্তা শক্ত করার" file এসেছিল, `/etc/sysctl.d/`-তে, যেখানে লেখা `net.ipv4.ip_forward = 0`, আর সেটি চলেছে Docker চালু হওয়ার **পরে**। যে শেষে লেখে, তার কথাই থাকে।

তাহলে website খুলছিল কেন? কারণ সেটি চলছিল `--network host` দিয়ে, মানে তার আলাদা ঘরই ছিল না, সে server-এরই একজন। আলাদা ঘরে ছিল শুধু order-এর program। "একজন পায়, একজন পায় না" ধাঁধায় তাই প্রথম প্রশ্ন: দুজন কি একই ঘরে?

তিন ধাপের তালিকাটি এক জায়গায়:

| ঘর থেকে যা দেখেন | কী নেই |
|---|---|
| `Network is unreachable`, সঙ্গে সঙ্গে | ঘরের gateway |
| চুপ, আর server-এর বাইরের card-এ চিঠি দেখা যায় না | `ip_forward`, বা firewall-এর forward নিয়ম |
| চুপ, বাইরের card-এ চিঠি যায় ভেতরের ঠিকানা নিয়ে | NAT |
| ঠিকানায় যায়, নামে যায় না | ঘরের `resolv.conf` |

## আসল container-এর ঘরে ঢোকা

Docker তার ঘরগুলোর নাম `ip netns`-এর তালিকায় রাখে না, তাই `ip netns list` ফাঁকা দেখায়। কিন্তু প্রতিটি process-এর গায়ে লেখা থাকে সে কোন ঘরে। তাই process ধরে ঢোকা যায়:

```bash [নিজের কম্পিউটারে]
pid=$(docker inspect -f '{{.State.Pid}}' web)
sudo nsenter -t $pid -n ip addr
sudo nsenter -t $pid -n ss -tlnp
sudo nsenter -t $pid -n tcpdump -ni eth0
```

`-n` মানে শুধু network-এর ঘরে ঢোকো, বাকি সব server-এরই থাক। তাতে লাভটি বিরাট: container-এর ভেতরে `tcpdump`, `ss`, এমনকি `ls`-ও না থাকলেও চলে, কারণ যন্ত্রপাতি আসছে server থেকে। যে image-এ কিছুই নেই, তার network-ও এভাবে দেখা যায়।

ল্যাবে একই প্রমাণ, `tea`-র program কোন ঘরে:

```bash
pid=$(ip netns pids tea | head -n 1)
ip netns identify $pid
nsenter -t $pid -n ip -4 -br addr show eth0 | awk '{print $3}'
```

```text [আউটপুট]
tea
172.18.0.2/24
```

## বলুন তো, কী হবে?

১. `tea` আর `coffee` কথা বলছে। Server-এর `ip_forward` আবার `0` করলে তাদের নিজেদের কথা থামবে?

::: details উত্তর
না। তারা একই switch-এ, একই পাড়ায় (`172.18.0.0/24`)। চিঠি MAC দেখে সরাসরি যায়, রাউটার পর্যন্ত আসেই না। তাই "container-রা নিজেরা কথা বলে, বাইরে যায় না" লক্ষণটি সোজা `ip_forward` বা NAT-এর দিকে আঙুল তোলে।
:::

২. `ip netns del tea` করলে server-এর দিকের তারের মাথাটি কী হবে?

::: details উত্তর
সেটিও উধাও। veth-এর দুই মাথা একটিই জিনিস। (Program তখনও চললে ঘরটি তার শেষ process-এর সাথে মরে, নামটি শুধু আগে যায়।) তাই container থামালে `ip link`-এর তালিকা থেকে একটি `veth…` নিজে থেকেই কমে।
:::

## সাধারণ ভুল

১. **Container-এর ভেতরে `localhost` লিখে server বা অন্য container খোঁজা।** `localhost` মানে **এই ঘর**। পাশের ঘরের database-এর জন্য তার নাম বা ঠিকানা লাগে।

২. **`ip_forward` হাতে `1` করে চলে যাওয়া।** Restart হলেই আবার আগের অবস্থা। `/etc/sysctl.d/`-তে লিখে রাখুন, আর দেখুন অন্য কোনো file পরে এসে সেটি উল্টে দিচ্ছে কি না: `sysctl --system` কোন file-এর পর কোনটি পড়ে তা ছাপায়।

৩. **ঘরের ঠিকানার পাড়া না দেখে বাছা।** অফিসের VPN যদি `172.18.0.0/16` হয়, server-এর খাতায় দুটি পথ মিলে যাবে, আর অফিসের চিঠি ঢুকবে container-এর switch-এ। এমন পাড়া বাছুন যা আর কেউ ব্যবহার করে না।

## পাঁচ লাইনে সারাংশ

- Namespace মানে একই kernel-এ আলাদা network-এর ঘর: নিজের card, ঠিকানা, পথ, port, firewall।
- veth হলো দুই মাথার তার, এক মাথা ঘরে, এক মাথা bridge-এ।
- Bridge একই সাথে switch আর ঘরগুলোর gateway; `docker0` তা-ই।
- বাইরে যেতে তিনটি জিনিস: gateway, `ip_forward`, NAT; প্রতিটির অভাবের চেহারা আলাদা।
- `nsenter -t PID -n` দিয়ে যেকোনো container-এর ঘরে নিজের যন্ত্রপাতি নিয়ে ঢোকা যায়।

## নিজেকে যাচাই করুন

১. Virtual machine আর container-এর network-এ মূল তফাত কী?

::: details উত্তর
VM-এর নিজের kernel আছে, তাই নিজের পুরো network-এর যন্ত্রাংশও। Container-এ kernel server-এরই, শুধু খাতাগুলো আলাদা। তাই container-এর network হালকা আর দ্রুত, কিন্তু kernel-এর একটি সেটিং বা ত্রুটি সবাইকে ছুঁতে পারে।
:::

২. একটি container থেকে `ping 172.18.0.1` যায়, `ping 1.1.1.1` যায় না। কোথায় `tcpdump` বসাবেন, কোন ক্রমে?

::: details উত্তর
প্রথমে server-এর বাইরের card-এ। চিঠি না দেখলে server এগোচ্ছে না: `ip_forward` বা firewall। চিঠি দেখলে প্রেরকের ঠিকানা পড়ুন: ভেতরেরটি হলে NAT নেই। ঠিকানা ঠিক, তবু উত্তর নেই, তাহলে দোষ server-এর বাইরে।
:::

## হাতে-কলমে

`room.sh` লিখুন: একটি নাম আর একটি ঠিকানা দিলে নতুন একটি ঘর বানিয়ে `shop0`-তে জুড়ে দেবে, আর শেষে বাইরে যেতে পারে কি না জানাবে।

::: details সমাধান
```bash [room.sh]
#!/bin/bash
# room.sh <name> <address>: one more room on shop0, ready to use
name=$1 address=$2
ip netns add "$name" || exit 1
ip -n server link add "$name" type veth peer name eth0 netns "$name"
ip -n server link set "$name" master shop0 up
ip -n "$name" link set lo up; ip -n "$name" link set eth0 up
ip -n "$name" addr add "$address/24" dev eth0
ip -n "$name" route add default via 172.18.0.1
ip netns exec "$name" curl -s -m 3 -o /dev/null http://198.51.100.80/ && echo "$name ($address) is ready" || echo "$name cannot get out"
```

```bash
bash room.sh cake 172.18.0.4
bash room.sh cake 172.18.0.5
ip -n server -br link show master shop0 | awk '{print $1}' | cut -d@ -f1 | sort | xargs
```

```text [নমুনা আউটপুট]
cake (172.18.0.4) is ready
Cannot create namespace file "/run/netns/cake": File exists
cake coffee tea
```

দ্বিতীয়বার একই নামে চাইলে সে থেমে যায় (`|| exit 1`), আধা-বানানো ঘর ফেলে রাখে না। আপনি এইমাত্র `docker run`-এর network অংশটুকু ষোলো লাইনেরও কমে লিখলেন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একটি নতুন namespace-এ শুরুতে কী কী থাকে?
- veth কোথায় থাকে, bridge কোথায়?
- "server পায়, container পায় না": তিনটি ধাপ, তিনটি প্রমাণ?
- `nsenter`-এর `-n` কী বাঁচায়?

---

**পরের অধ্যায়:** [Docker-এর network: firewall বন্ধ, দরজা খোলা](./docker-network)
