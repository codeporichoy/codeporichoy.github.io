# Part 8 রিভিশন: ছয়টি আধুনিক ধাঁধা

> **এই পাতা শেষে পারবেন:** container, cluster বা cloud-এর অচেনা নামের আড়ালে চেনা network-টি খুঁজে বের করতে, আর চিঠি **শেষ কোথায় দেখা গেছে** সেটি ধরে রোগের ঠিকানা বলতে।
>
> **আগে জানা দরকার:** অধ্যায় [৫৭](./namespaces) থেকে [৬৫](./ebpf)

## এক পাতায় পুরো Part

একজন গ্রাহক রিনার website-এ order দিলেন, এবার website থাকে cloud-এ, একটি cluster-এর ভেতরে। চিঠিটি যা যা পেরোল:

1. Internet gateway গন্তব্যের public ঠিকানা বদলে ভেতরেরটি বসাল, আর route table বলল কোন ঘরে ([অধ্যায় ৬১](./vpc))।
2. Server-এ ঢুকেই, সবার আগে, card-এর মুখে একটি eBPF পাহারাদার ([অধ্যায় ৬৫](./ebpf))।
3. প্রথম মোড়ে DNAT: port বা Service-এর ঠিকানা বদলে একটি container-এর ঠিকানা ([অধ্যায় ৫৮](./docker-network), [৬০](./kubernetes-network))।
4. Container অন্য server-এ হলে চিঠিটি আস্ত আরেকটি খামে, UDP ৪৭৮৯ ([অধ্যায় ৫৯](./vxlan))।
5. তারপর bridge বা সোজা পথ, veth-এর তার, আর ছোট একটি ঘর, যার নিজের `eth0` ([অধ্যায় ৫৭](./namespaces))।
6. Program database-এর কাছে একটি ফর্দ নিয়ে একবার গেল, কুড়িবার নয় ([অধ্যায় ৬৩](./performance))।
7. ফেরার পথে ভরা লাইনে টাকার চিঠি আগে গেল ([অধ্যায় ৬২](./qos)), আর কেউ একজন পুরো সময়টি লিখে রাখল p99-এর জন্য ([অধ্যায় ৬৪](./monitoring))।

নতুন নাম অনেক, নতুন **জিনিস** কম। এই অভিধানটি হাতের কাছে রাখুন:

| নতুন নাম | যা আপনি আগেই চেনেন |
|---|---|
| Container-এর network | আলাদা একটি কম্পিউটার, তার, switch |
| `-p 80:80`, Service, NodePort | Port forwarding (DNAT) |
| Overlay | খামের ভেতর খাম |
| Internet gateway, NAT gateway | এক-এক NAT, বাসার রাউটারের NAT |
| Security group, NetworkPolicy | স্মৃতিওয়ালা firewall |
| Network ACL | স্মৃতিহীন তালিকা |
| Route table | Routing-এর খাতা, বেশি নির্দিষ্টটি জেতে |

## Project: ছয়টি ফোন

[আগের মতোই](./part1-review) নিয়ম: অনুমান লিখুন, প্রমাণ জোগাড় করুন, এক বাক্যে কারণ বলুন, তারপর সারান। `lab.sh` খুলে দেখবেন না। এবারের একটিমাত্র কৌশল সব কয়টিতে কাজে লাগে: পথের মাঝামাঝি `spy` বসান, চিঠি আছে না নেই দেখুন, আর অর্ধেক পথ বাদ দিন।

### Case ৪৩: নতুন ভাড়াটে

```bash
lab case43
```

```text [আউটপুট]
Case 43. A new container (report, 172.19.0.2) was put on the server, in a network of its own. It gets nothing from the internet (198.51.100.80). The old ones, site and db, do.
```

::: details ইঙ্গিত
[অধ্যায় ৫৭-এর](./namespaces) তিন ধাপ: gateway, এগোনো, নাম বদল। Server-এর বাইরের card-এ দাঁড়িয়ে প্রেরকের ঠিকানা পড়ুন, একবার পুরোনোটির, একবার নতুনটির।
:::

::: details সমাধান
```bash
for box in site report; do spy server eth0 "icmp[0] == 8" on $box ping -c 1 -W 1 198.51.100.80 | grep "^IP" | cut -d' ' -f1-4; done
on server nft list chain ip docker leaving | grep masquerade
```

```text [আউটপুট]
IP 203.0.113.10 > 198.51.100.80:
IP 172.19.0.2 > 198.51.100.80:
                ip saddr 172.17.0.0/16 oifname != "docker0" masquerade
```

দুটিই বেরোয়, তাই gateway আর `ip_forward` ঠিক। কিন্তু `site` বেরোয় server-এর নামে, `report` বেরোয় নিজের ভেতরের নামে। নাম বদলানোর নিয়মটি লেখা শুধু পুরোনো পাড়া `172.17.0.0/16`-এর জন্য, নতুন network `172.19.0.0/16` সেখানে নেই। (Docker নিজে network বানালে এই লাইনটিও নিজেই লেখে। হাতে বা অন্য program দিয়ে বানালে লেখে না।)

```bash
on server nft add rule ip docker leaving ip saddr 172.19.0.0/16 oifname != "reports0" masquerade
on report curl -s -m 2 http://198.51.100.80/
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
```

**এক বাক্যে:** নতুন network-এর জন্য NAT-এর নিয়ম নেই, তাই চিঠি বেরোয় এমন নামে যেখানে উত্তর ফেরে না।
:::

### Case ৪৪: কড়া তালিকার পরে

```bash
lab case44
```

```text [আউটপুট]
Case 44. The router between the racks (core) got a strict list last night. The servers s1 and s2 reach each other (ping, ssh). The containers site (172.20.0.11) and db (172.20.0.12) do not.
```

::: details ইঙ্গিত
`site` থেকে `db`-তে যাওয়া একটি ping `core` রাউটারের চোখে কী? ping, না অন্য কিছু?
:::

::: details সমাধান
```bash
on s1 ping -c 1 -W 1 10.0.2.12 | grep -o "[0-9]* received"
on site ping -c 1 -W 1 172.20.0.12 | grep -o "[0-9]* received"
for card in rack1 rack2; do echo "$card: $(spy core $card "udp" on site ping -c 1 -W 1 172.20.0.12 | grep -c "vni 42" | sed 's/^[1-9].*/the letter is here/; s/^0$/nothing/')"; done
spy core rack1 "udp" on site ping -c 1 -W 1 172.20.0.12 | grep -m 1 -o "> 10.0.2.12.*vni 42"
```

```text [আউটপুট]
1 received
0 received
rack1: the letter is here
rack2: nothing
> 10.0.2.12.4789: VXLAN, flags [I] (0x08), vni 42
```

চিঠি `core`-এ ঢোকে (`rack1`), বেরোয় না (`rack2`)। আর তার চেহারা দেখুন: ping নয়, UDP, দরজা ৪৭৮৯। নতুন তালিকায় ICMP, ২২ আর ৪৪৩ আছে, UDP-র কথা কেউ ভাবেননি। Server-এর ping সেখানে সত্যিই ICMP, তাই যায়।

```bash
on core nft insert rule ip rules between ip saddr { 10.0.1.11, 10.0.2.12 } udp dport 4789 counter accept
on site curl -s -m 3 http://172.20.0.12:8080/small
on site curl -s -m 3 http://172.20.0.12:8080/menu | wc -c
```

```text [আউটপুট]
tables: 12
60000
```

খোলা হলো শুধু দুই server-এর মধ্যে, সবার জন্য নয়: VXLAN-এ কোনো তালা বা পরিচয় নেই, যে কেউ ৪৭৮৯-এ চিঠি ঢোকাতে পারলে সে ভেতরের ঘরে ঢুকে গেল। আর বড় পাতাটিও দেখে নিলাম, কারণ overlay-তে "ছোটটি চলে" যথেষ্ট প্রমাণ নয়।

**এক বাক্যে:** container-দের সব কথা যায় UDP ৪৭৮৯-এর খামে, আর নতুন তালিকায় সেটি নেই।
:::

### Case ৪৫: শুধু দোকানের সাথে কথা

```bash
lab case45
```

```text [আউটপুট]
Case 45. The pod client got a policy: it may only talk to the shop. Since then it does not open http://shop any more. The three shop pods are ready.
```

::: details ইঙ্গিত
নামে চেষ্টা করুন, তারপর ঠিকানায় (`10.96.0.20`)। `client`-এর একটি পাতা খুলতে সত্যিই কয়জনের সাথে কথা বলতে হয়?
:::

::: details সমাধান
```bash
on client curl -s -m 2 http://shop/ || echo "by name: nothing"
on client curl -s -m 2 http://10.96.0.20/ | cut -d' ' -f1,2
spy n1 client "src 10.244.1.50" on client curl -s -m 2 http://shop/ | grep "^IP" | cut -d' ' -f4 | sort -u
```

```text [আউটপুট]
by name: nothing
hello from
10.96.0.10.53:
```

ঠিকানায় চলে, নামে চলে না। তারে শুধু `10.96.0.10`-এর ৫৩-তে প্রশ্ন, উত্তর নেই। Policy বলছে "শুধু দোকানের সাথে", আর DNS দোকান নয়। প্রথম প্রশ্নটিই করা যাচ্ছে না।

```bash
on n1 nft insert rule ip netpolicy client_out iifname "client" ip daddr 10.244.1.53 meta l4proto '{ tcp, udp }' th dport 53 counter accept
on client curl -s -m 2 http://shop/ | cut -d' ' -f1,2
on client curl -s -m 1 http://10.244.1.53:8080/ || echo "everything else is still closed"
```

```text [আউটপুট]
hello from
everything else is still closed
```

নিয়মে লিখতে হলো pod-এর ঠিকানা (`10.244.1.53`), Service-এর (`10.96.0.10`) নয়, কারণ `forward`-এর মোড়ে আসতে আসতে DNAT হয়ে গেছে। আসল NetworkPolicy-তেও তাই pod-এর label লেখা হয়, Service-এর ঠিকানা নয়। আর TCP-ও দিলাম: বড় উত্তরে [DNS](./dns-basics) TCP-তে যায়।

**এক বাক্যে:** বেরোনোর কড়া নিয়মে DNS-এর অনুমতি নেই, তাই নামই খোঁজা যায় না।
:::

### Case ৪৬: দুই পাশেই পথ আছে

```bash
lab case46
```

```text [আউটপুট]
Case 46. The machine reports (10.30.1.10) must read the orders of db (10.20.2.60:5432). The bridge between the two VPCs is active, and both sides have written their road. Still nothing.
```

::: details ইঙ্গিত
`cloudroute` দিয়ে সব table পড়ুন। একই গন্তব্যের জন্য দুটি সারি মিললে কোনটি জেতে?
:::

::: details সমাধান
```bash
cloudroute | grep -v local
spy vpc peer "tcp port 5432" on reports curl -s -m 2 http://10.20.2.60:5432/ | grep -c "10.20.2.60.5432 >"
spy vpc pub "tcp port 5432" on reports curl -s -m 2 http://10.20.2.60:5432/ | grep "10.20.2.60.5432 >" | head -n 1 | cut -d' ' -f2,5,6
```

```text [আউটপুট]
private  0.0.0.0/0      nat
private  10.30.0.0/16   peer
private  10.30.1.0/24   nat
public   0.0.0.0/0      igw
reports  10.20.0.0/16   peer
0
10.20.2.60.5432 Flags [S.],
```

Private-এর table-এ সেতুর লাইন আছে ঠিকই, `10.30.0.0/16`। কিন্তু তার সাথে আরও নির্দিষ্ট একটি, `10.30.1.0/24`, পাঠাচ্ছে পিয়নের কাছে। [সবচেয়ে নির্দিষ্টটি জেতে](./routing-basics), cloud-এও। তাই উত্তর (`[S.]`) সেতুর দিকে শূন্য, public ঘরের দিকে দেখা যায়। হয়তো কেউ সেতুর আগে internet দিয়ে জোড়া লাগানোর চেষ্টা করেছিলেন, লাইনটি রয়ে গেছে।

```bash
cloudroute private 10.30.1.0/24 none
on reports curl -s -m 2 http://10.20.2.60:5432/
```

```text [আউটপুট]
orders: 214
```

**এক বাক্যে:** একটি পুরোনো `/24` লাইন সেতুর `/16`-কে হারিয়ে উত্তরগুলো NAT gateway-র দিকে পাঠাচ্ছিল।
:::

### Case ৪৭: ভাগ আছে, কাজ নেই

```bash
lab case47
```

```text [আউটপুট]
Case 47. The shop's line carries 10 Mbps. Rafi gave the card machine a class of its own on the router. When the guests come (crowded 25), paying (pay) is as slow as before.
```

::: details ইঙ্গিত
চিঠি ঠিক ভাগে যাচ্ছে কি? গেলে, রাউটারে আদৌ কোনো সারি জমছে কি? `tc class show`-এর সংখ্যাগুলো লাইনের গতির সাথে মেলান।
:::

::: details সমাধান
```bash
crowded 20; pay
on router nft list table ip sorting | grep -o "packets [0-9]*" | awk '{print ($2 > 0 ? "money is sorted" : "NOT sorted")}'
on router tc -s qdisc show dev wan | grep -A 2 "parent 1:30" | grep -o "backlog [0-9]*b" | awk '{print ($2 + 0 < 5000 ? "almost nobody waits in our router" : "a queue in our router")}'
on router tc class show dev wan | grep -o "1:1 root rate [0-9A-Za-z]*"
```

```text [নমুনা আউটপুট]
paid after 2.5 seconds
money is sorted
almost nobody waits in our router
1:1 root rate 76Mbit
```

বাছাই ঠিক, টাকার চিঠি টাকার ভাগেই। কিন্তু আমাদের রাউটারে কেউ দাঁড়িয়েই নেই। সারি জমছে লাইনের ওপারে, কোম্পানির যন্ত্রে, যেখানে ভাগ বলে কিছু নেই। কারণ শেষ লাইন: আমরা বেঁধেছি **৭৬ Mbit**, লাইন ১০-এর। রাফি লিখেছিলেন `9500kbps`, ভেবেছিলেন kilobit। `tc`-র কাছে `bps` মানে **byte**, আট গুণ।

```bash
on router tc class change dev wan parent 1: classid 1:1 htb rate 9500kbit
on router tc class change dev wan parent 1:1 classid 1:20 htb rate 3mbit ceil 9500kbit prio 1
on router tc class change dev wan parent 1:1 classid 1:30 htb rate 6500kbit ceil 9500kbit prio 2
sleep 2; pay; pay
```

```text [নমুনা আউটপুট]
paid after 0.6 seconds
paid after 0.5 seconds
```

**এক বাক্যে:** `kbps` মানে kilobyte, তাই সীমাটি লাইনের সাড়ে সাত গুণ উপরে, আর সারি আমাদের হাতে আসেইনি।
:::

### Case ৪৮: পৌঁছায়, তবু নেই

```bash
lab case48
```

```text [আউটপুট]
Case 48. Our own website (198.51.100.80) opens for nobody in the shop. The name server beside it (198.51.100.53) answers. The company says: the answers of the website do reach your router.
```

::: details ইঙ্গিত
কোম্পানির কথা যাচাই করুন: তারের দুই মাথায় `spy`, `isp`-এর `shop` card-এ আর `router`-এর `wan`-এ। দুটির উত্তর আলাদা হলে, মাঝখানে কে আছে?
:::

::: details সমাধান
```bash
for place in "isp shop" "router wan"; do echo "$place: $(spy $place "tcp and src 198.51.100.80" on counter curl -s -m 1 http://198.51.100.80/ | grep -c '^IP' | sed 's/^[1-9].*/answers seen/; s/^0$/nothing/')"; done
on router nft list ruleset | grep -c drop
ip -n router link show wan | grep -o "xdp" | head -n 1
counted banned | awk '{print $1, ($2 > 0 ? "dropped some" : "none yet")}' | sort
```

```text [আউটপুট]
isp shop: answers seen
router wan: nothing
0
xdp
192.0.2.200 none yet
198.51.100.80 dropped some
```

কোম্পানি সত্যি বলছে। তারের ওই মাথায় উত্তর আছে, এই মাথার `tcpdump`-এ নেই, আর firewall-এ একটিও `drop` নেই। মাঝখানে শুধু একজন দাঁড়াতে পারে: XDP। তার নিষেধের খাতায় দুটি ঠিকানা: `192.0.2.200`, একজন পুরোনো আক্রমণকারী, আর `198.51.100.80`, আমাদের নিজের website! হয়তো কেউ খাতা থেকে "সবচেয়ে বেশি চিঠি পাঠায়" দেখে ঠিকানা তুলেছিলেন। সবচেয়ে বেশি চিঠি যে পাঠায়, সে প্রায়ই সবচেয়ে কাজের জন।

পাহারাদারকে তুলব না, খাতা থেকে একটি নাম কাটব:

```bash
bpftool map delete name banned key 198 51 100 80
try counter http://rinacafe.example/
counted banned
```

```text [আউটপুট]
counter -> http://rinacafe.example/ yes
192.0.2.200     0
```

Program বদলাল না, restart হলো না, আক্রমণকারী এখনো আটকে। Map বাইরে থেকে বদলানো যায়, এটিই তার সৌন্দর্য, আর বিপদও।

**এক বাক্যে:** `wan`-এ বসানো eBPF পাহারাদারের নিষেধের খাতায় আমাদের নিজের website-এর ঠিকানা ঢুকে গেছে।
:::

## কত পেলেন?

| ঠিক | মানে |
| --- | --- |
| ৬ | নতুন নাম আপনাকে আর ভয় দেখাতে পারবে না। শেষ Part-এর জন্য তৈরি |
| ৪-৫ | যেটি আটকেছে সেই অধ্যায়টি আবার পড়ুন, case-টি পরশু আবার করুন |
| ০-৩ | [অধ্যায় ৫৭](./namespaces) থেকে আবার, এবার প্রতিটি command চালানোর আগে মুখে বলে নিন চিঠি কোথায় দেখবেন |

## মিশ্র প্রশ্ন

উত্তর না দেখে, জোরে বলে।

**১. একই server-এর দুটি container কথা বলে, ভিন্ন server-এর দুটি বলে না। তিনটি সন্দেহ, ক্রমে?**

::: details উত্তর
(১) Server দুটি একে অপরকে পায় কি না। (২) মাঝে UDP ৪৭৮৯ (বা যে খাম ব্যবহার হয়) খোলা কি না, দুই পাশের VNI এক কি না। (৩) শুধু বড় চিঠি আটকায় কি না: MTU। সোজা পথের cluster হলে খামের বদলে routing-এর খাতা।
:::

**২. `ufw`, security group আর NetworkPolicy, তিনটিই "৫৪৩২ বন্ধ" বলছে, তবু বাইরে থেকে database খোলা। এটি কি সম্ভব?**

::: details উত্তর
তিনটির একটিও **সত্যিই কাজ না করলে** সম্ভব। `ufw`-কে `-p` পাশ কাটায়। NetworkPolicy মানার মতো CNI না থাকলে সেটি শুধু লেখা। Security group সাধারণত সত্যিই আটকায়, তাই সেখানে দেখুন যন্ত্রটির গায়ে **আরেকটি** group আছে কি না: group-গুলোর "হ্যাঁ" যোগ হয়, একটিতে খোলা মানে খোলা।
:::

**৩. Load balancer, reverse proxy আর Kubernetes Service: একটি চাওয়া কে কোন তলায় ভাগ করে?**

::: details উত্তর
Service (kube-proxy) layer 4-এ, connection খোলার সময় একবার, আলাদা যন্ত্র ছাড়াই। Load balancer দুই রকম হয়, layer 4 বা 7। Reverse proxy বা Ingress layer 7-এ, প্রতিটি চাওয়া আলাদা করে, নাম আর path দেখে। তাই gRPC-র ভার সমান করতে Service একা যথেষ্ট নয়।
:::

**৪. Backup চলার সময় সবাই নালিশ করেন। রাফি লাইন দ্বিগুণ করতে চান। আপনি আগে কোন তিনটি মাপ চাইবেন?**

::: details উত্তর
(১) `dropped` আর সারির দৈর্ঘ্য, লাইনের দুই দিকেই। (২) ওই সময়ে ping, ভরা আর খালি অবস্থায়: বাড়লে bufferbloat, ওষুধ সারি, লাইন নয়। (৩) নালিশের কাজটিতে কয়টি যাওয়া-আসা। তিনটিই যদি বলে লাইন সত্যিই ছোট, তবে কিনুন।
:::

**৫. Database private ঘরে, NAT gateway আছে, security group ঠিক। তবু update মাঝে মাঝে কাটে, ঠিক কয়েক মিনিট চুপ থাকার পরে।**

::: details উত্তর
[NAT-এর খাতা](./nat) চুপ থাকা আলাপ ভুলে যায় (AWS-এর NAT gateway-তে ৩৫০ সেকেন্ড)। তারপরের চিঠি অচেনা। ওষুধ: TCP keepalive তার চেয়ে ঘন ঘন, যেমন ২-৩ মিনিটে, আর program যেন কাটা দরজা নতুন করে খুলতে জানে। "ঠিক এত মিনিট পরে" শুনলেই ঘড়ি খুঁজুন।
:::

**৬. `tcpdump`-এ চিঠি নেই। এর চারটি আলাদা মানে বলুন।**

::: details উত্তর
(১) সত্যিই আসেনি। (২) ভুল card বা ভুল ঘরে (namespace) দাঁড়িয়েছি। (৩) এসেছে, কিন্তু অন্য চেহারায়: খামের ভেতরে (VXLAN, VPN), বা NAT-এ বদলানো ঠিকানায়, তাই আমার filter-এ মেলেনি। (৪) XDP আগেই ফেলে দিয়েছে। "নেই" বলার আগে filter ছাড়া একবার দেখুন।
:::

## রিভিশনের খাতা

| কবে | কী করবেন |
| --- | --- |
| আজ | ছয়টি case, নোটসহ |
| ৩ দিন পরে | case ৪৪, ৪৫ ও ৪৭ আবার, নোট না দেখে, প্রতিটি পাঁচ মিনিটে |
| ৭ দিন পরে | না দেখে একটি container-এর network হাতে বানান: ঘর, তার, bridge, gateway, NAT |
| ৩০ দিন পরে | নিজের একটি আসল server-এ বাইরে থেকে দেখুন কোন কোন দরজা খোলা, আর প্রতিটির পাশে কারণ লিখুন |

| অধ্যায় | এক প্রশ্নে মনে করুন |
| --- | --- |
| [৫৭. Namespace](./namespaces) | "Server পায়, container পায় না": তিন ধাপ? |
| [৫৮. Docker-এর network](./docker-network) | `ufw` কেন পাশ কেটে যায়? |
| [৫৯. VXLAN](./vxlan) | ৫০ byte কোথায় যায়? |
| [৬০. Kubernetes-এর network](./kubernetes-network) | Service-এর ঠিকানা কোথায় থাকে? |
| [৬১. VPC](./vpc) | Public আর private-এর এক লাইনের তফাত? |
| [৬২. QoS](./qos) | সারি কার হাতে থাকা চাই? |
| [৬৩. গতির হিসাব](./performance) | ধীর পাতার প্রথম অঙ্ক কী? |
| [৬৪. Monitoring](./monitoring) | গড় কাকে লুকায়? |
| [৬৫. eBPF](./ebpf) | `tcpdump`-এর আগে কে দাঁড়ায়? |

---

একটি তার দিয়ে শুরু হয়েছিল, দুটি কম্পিউটারের মাঝে। এখন আপনি একটি cloud-এর ভেতর দিয়ে একটি চিঠির পুরো পথ বলতে পারেন। বাকি একটিই Part: এবার আর ভাঙা জিনিস সারানো নয়, নিজের হাতে বানানো। নিজের রাউটার, নিজের DNS server, পুরো একটি কোম্পানির network, আর শেষে interview-এর টেবিল। [Part ৯-এ](./own-router)।

**পরের অধ্যায়:** [৬৬. নিজের রাউটার: আশি লাইনে](./own-router)
