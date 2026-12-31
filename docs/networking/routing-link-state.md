# ৪৪. OSPF: সবার হাতে একই মানচিত্র

> **এই অধ্যায় শেষে পারবেন:** গুজবের বদলে মানচিত্র দিয়ে রাউটাররা কীভাবে পথ বাছে তা বোঝাতে, নিজের হাতে সেই হিসাব (Dijkstra) চালাতে, আর "ping যায়, তবু OSPF মেশে না" রহস্যের কারণ বের করতে।
>
> **আগে জানা দরকার:** [RIP](./routing-distance-vector), [MTU](./tcp-ip-model)

## ঘটনাটি: ভালো লাইনটি কেউ ব্যবহার করে না

তুহিনের কথায় রাফি RIP ছেড়ে OSPF বসালেন। এক মাস চমৎকার গেল। তারপর ঢাকা আর চট্টগ্রামের পুরোনো radio-র বদলে এল ঝকঝকে নতুন fibre, আরেকটি কোম্পানির।

রাফি তার লাগালেন, ওপার থেকে করিম ping দিলেন: ৫ মিলিসেকেন্ড, একটিও হারায় না। রাফি খুশি মনে বাড়ি গেলেন।

পরদিন মাসের হিসাব এল। নতুন লাইনে সারা দিনে গেছে মাত্র কয়েক কিলোবাইট। সব চিঠি এখনো সিলেট ঘুরেই যাচ্ছে। ভালো তার, ping চমৎকার, টাকা দেওয়া হচ্ছে, অথচ রাউটাররা ওই পথ ছুঁয়েও দেখছে না। কেন?

উত্তরটি শেষে, কারণ সেটি বুঝতে হলে আগে জানতে হবে OSPF-এর দুটি রাউটার কীভাবে **বন্ধু** হয়।

## সহজ উপমা: সবাই মিলে মানচিত্র আঁকা

আগের অধ্যায়ের গ্রামে সবাই শোনা কথা বলত। এবার অন্য গ্রাম। এখানে নিয়ম: প্রত্যেকে একটি ছোট কাগজে লেখেন **শুধু নিজের চোখে দেখা** কথা। "আমি ক। আমার বাড়ি থেকে খ-এর বাড়ি পর্যন্ত রাস্তা আছে, যেতে ১০ মিনিট। গ পর্যন্তও আছে, ২০ মিনিট।" নিচে সই।

কাগজটি **হুবহু নকল** হয়ে সবার বাড়ি পৌঁছায়। কেউ কিছু যোগ করেন না, কাটেন না। সবার হাতে সব কাগজ এলে প্রত্যেকে টেবিলে বিছিয়ে জোড়া দেন, আর একই মানচিত্র পান। তারপর যে যার বাড়ি থেকে নিজে ছোট পথ হিসাব করেন।

- কাগজটির নাম **LSA**, Link State Advertisement।
- সব কাগজের বাক্স: **LSDB**, link state database।
- হুবহু নকল করে ছড়ানো: **flooding**।
- পথের হিসাব: **SPF**, shortest path first, যে নিয়মটি Edsger Dijkstra বের করেছিলেন।

এই জাতের protocol-কে বলে **link state**। অফিসের ভেতরে সবচেয়ে চেনাটির নাম **OSPF**, Open Shortest Path First: খোলা (কারও একার সম্পত্তি নয়), আর ছোট পথ আগে।

## ল্যাবে: বন্ধুত্ব, কাগজ, মানচিত্র

```bash
lab branches > /dev/null
_ospf dhaka ctg syl; friends dhaka 2; friends ctg 2; sleep 8
ask dhaka "show ip ospf neighbor" | grep Full | awk '{printf "%-12s %-8s %s\n", $1, $3, $7}'
```

```text [আউটপুট]
10.47.1.1    Full/-   ctg:10.47.255.1
10.47.2.1    Full/-   syl:10.47.255.5
```

ঢাকার দুই প্রতিবেশী। `10.47.1.1` চট্টগ্রামের রাউটারের **নাম** (router ID), ঠিকানার মতো দেখতে, কিন্তু আসলে শুধু একটি নাম। `Full` মানে দুজনের বাক্সের কাগজ হুবহু এক। এই শব্দটি মনে রাখুন, রহস্যের চাবি এখানেই।

বন্ধুত্ব টিকিয়ে রাখে ছোট একটি "hello", প্রতি সেকেন্ডে (আসল OSPF-এ সাধারণত ১০ সেকেন্ডে, আর ৪০ সেকেন্ড চুপ থাকলে মৃত):

```bash
spy dhaka ctg "ip proto 89" sleep 3 | grep Hello | cut -d, -f1,2 | sort | uniq
```

```text [আউটপুট]
IP 10.47.255.1 > 224.0.0.5: OSPFv2, Hello
IP 10.47.255.2 > 224.0.0.5: OSPFv2, Hello
```

OSPF TCP বা UDP কিছুই ব্যবহার করে না, নিজেই একটি protocol, নম্বর ৮৯। Firewall-এ এই কারণেই লোকে ভুলে যান। `224.0.0.5` হলো "সব OSPF রাউটার" দলটি।

এবার বাক্সটি। তিন রাউটারের বাক্সে কি সত্যিই একই কাগজ?

```bash
for r in dhaka ctg syl; do ask $r "show ip ospf database" | awk 'NF == 6 && $1 ~ /^10/ {print $1, $5}' | md5sum | cut -c1-12; done | uniq -c | awk '{print $1, "routers have the same box"}'
ask syl "show ip ospf database router 10.47.0.1" | grep "Link connected\|Neighboring\|Net:\|TOS 0" | sed 's/^ *//'
```

```text [আউটপুট]
3 routers have the same box
Link connected to: another Router (point-to-point)
(Link ID) Neighboring Router ID: 10.47.1.1
TOS 0 Metric: 10
Link connected to: Stub Network
(Link ID) Net: 10.47.255.0
TOS 0 Metric: 10
Link connected to: Stub Network
(Link ID) Net: 10.47.0.0
TOS 0 Metric: 10
Link connected to: another Router (point-to-point)
(Link ID) Neighboring Router ID: 10.47.2.1
TOS 0 Metric: 10
Link connected to: Stub Network
(Link ID) Net: 10.47.255.4
TOS 0 Metric: 10
```

প্রথম লাইন: তিনটি বাক্সের ছাপ (কাগজের নাম আর checksum) হুবহু মিলেছে। বাকিটা **ঢাকার লেখা কাগজ**, কিন্তু আমরা পড়ছি **সিলেটের** বাক্স থেকে। ঢাকা লিখেছে: "`10.47.1.1` নামের রাউটারের সাথে আমার তার আছে, দাম ১০। `10.47.2.1`-এর সাথেও, দাম ১০। আর আমার ঘর `10.47.0.0`।" কোথাও লেখা নেই "চট্টগ্রামে যেতে কত দূর"। সেটি যে যার হিসাব করবে।

## হিসাবটি নিজের হাতে: Dijkstra

মানচিত্র আছে, দাম আছে। সবচেয়ে সস্তা পথ কোনটি? নিয়মটি সরল: নিজের কাছ থেকে শুরু করুন, আর প্রতিবার **এখন পর্যন্ত সবচেয়ে সস্তা** জায়গাটিতে পা দিন। যেখানে পা দিলেন, তার চেয়ে সস্তা পথ আর আসতে পারে না।

```python [map.py]
import heapq

papers = {                                       # what every router wrote about its own cables
    "dhaka": {"ctg": 333, "syl": 20},
    "ctg":   {"dhaka": 333, "syl": 20},
    "syl":   {"dhaka": 20, "ctg": 20},
}

def cheapest(papers, start):
    done, todo = {}, [(0, start, [start])]       # todo: (price so far, place, the way there)
    while todo:
        price, place, way = heapq.heappop(todo)  # always take the cheapest one next
        if place in done:
            continue
        done[place] = price, way
        for neighbour, cost in papers[place].items():
            if neighbour not in done:
                heapq.heappush(todo, (price + cost, neighbour, way + [neighbour]))
    return done

def show(title):
    print(title)
    for place, (price, way) in cheapest(papers, "dhaka").items():
        print(f"  {place:<6} {price:>4}   {' > '.join(way)}")

show("all cables are fine")
del papers["dhaka"]["syl"], papers["syl"]["dhaka"]
show("dhaka and syl wrote new papers: our cable is dead")
```

```bash
python3 map.py
```

```text [আউটপুট]
all cables are fine
  dhaka     0   dhaka
  syl      20   dhaka > syl
  ctg      40   dhaka > syl > ctg
dhaka and syl wrote new papers: our cable is dead
  dhaka     0   dhaka
  ctg     333   dhaka > ctg
  syl     353   dhaka > ctg > syl
```

চট্টগ্রামে সোজা গেলে ৩৩৩, সিলেট হয়ে ৪০। দুই ধাপ, তবু সস্তা। তার মরলে ঢাকা আর সিলেট নিজের কাগজ **নতুন করে** লেখে, সবাই আবার হিসাব করে। কেউ কাউকে জিজ্ঞেস করে না "তুমি কি এখনো পথ চেনো?", তাই আগের অধ্যায়ের গুজবের খেলাও নেই।

## দাম কে ঠিক করে?

RIP পাকা রাস্তা আর কাদা আলাদা করতে পারেনি। OSPF পারে? একই radio-র network-এ দেখি:

```bash
lab slowline > /dev/null
_ospf dhaka ctg syl; friends dhaka 2; friends ctg 2; sleep 8
way counter 10.47.1.10
```

```text [আউটপুট]
10.47.0.1 > 10.47.255.2 > 10.47.1.10
```

সোজা radio ধরেই গেল! সৎ উত্তর: OSPF-ও গতি **মাপে না**। সে দাম দেখে, আর দাম আসে card-এর গায়ে লেখা গতি থেকে, অথবা মানুষের কাছ থেকে। আমাদের card জানে না ওপারে একটি radio বসে আছে, তাই সব তারের দাম সমান, ১০।

তফাত হলো, এখানে বলে দেওয়ার **ভদ্র জায়গা** আছে। একটি চেনা নিয়ম: দাম = ১০০০ ÷ Mbps। Radio ৩ Mbps, মানে ৩৩৩। Fibre ৫০ Mbps, মানে ২০:

```bash
tell dhaka "interface ctg" "ip ospf cost 333" "interface syl" "ip ospf cost 20"
tell ctg "interface dhaka" "ip ospf cost 333" "interface syl" "ip ospf cost 20"
tell syl "interface dhaka" "ip ospf cost 20" "interface ctg" "ip ospf cost 20"
sleep 8
way counter 10.47.1.10
ask dhaka "show ip ospf route" | grep -A1 "10.47.1.0/24"
```

```text [আউটপুট]
10.47.0.1 > 10.47.255.6 > 10.47.255.9 > 10.47.1.10
N    10.47.1.0/24          [50] area: 0.0.0.0
                           via 10.47.255.6, syl
```

দাম ৫০: দুটি fibre ২০ আর ২০, সাথে চট্টগ্রামের ঘরের ১০। একবার লিখলেই হলো, নতুন শাখা খুললেও এই সংখ্যাগুলো বদলাতে হয় না। দাম লেখা হয় **যে দিকে বের হচ্ছে** সেই দরজায়, তাই দুই প্রান্তেই লিখতে হয়।

::: warning ১০০ Mbps-এর পুরোনো ফাঁদ
অনেক রাউটার নিজে দাম বসায় ১০০ ÷ Mbps নিয়মে, আর ১-এর নিচে নামতে পারে না। ফলে ১০০ Mbps, ১ Gbps, ১০ Gbps সবার দাম **১**। সব তার সমান! `auto-cost reference-bandwidth` দিয়ে উপরের সংখ্যাটি বড় করুন, আর **সব** রাউটারে একই রাখুন।
:::

## নীরব মৃত্যু, এবার কত সেকেন্ডে?

RIP-এর ল্যাবে যে নীরব মৃত্যুটি দিয়েছিলাম, সেটিই আবার। কাউন্টার থেকে প্রতি সেকেন্ডে দশটি ping চলছে:

```bash
(on counter ping -c 120 -i 0.1 -W 1 10.47.1.10 > /tmp/calls &)
sleep 2
ip netns exec syl nft 'table ip hush { chain i { type filter hook prerouting priority -300; iifname "dhaka" drop; }; chain o { type filter hook postrouting priority 300; oifname "dhaka" drop; }; }'
sleep 13; grep -o "[0-9]* received.*loss" /tmp/calls
way counter 10.47.1.10
```

```text [নমুনা আউটপুট]
97 received, 19.1667% packet loss
10.47.0.1 > 10.47.255.2 > 10.47.1.10
```

দুই থেকে তিন সেকেন্ড অন্ধকার, আর সেটি পুরোপুরি "৩ সেকেন্ড চুপ মানে মৃত" ঘড়িটির জন্য। আসল default ৪০ সেকেন্ড। আর তারটি যদি **দেখা যায় এমনভাবে** ছেঁড়ে (আলো নেভে), তাহলে কেউ অপেক্ষাই করে না, সঙ্গে সঙ্গে নতুন কাগজ।

বড় network-এ hello ছোট না করে **BFD** চালানো হয়: একটি আলাদা, খুব হালকা "আছ?" "আছি", সেকেন্ডে কয়েকবার, যার একটিই কাজ, মৃত্যু ধরা।

## রহস্যের সমাধান: ping যায়, বন্ধুত্ব হয় না

এবার রাফির নতুন fibre। ল্যাবে সেই অবস্থাটি বানাই, তারপর ভুলে যাই কী করেছি:

```bash
lab branches > /dev/null
ip -n ctg link set dev dhaka mtu 1400
_ospf dhaka ctg syl; friends dhaka 1; friends ctg 1; sleep 9
on dhaka ping -c 3 -i 0.2 10.47.255.2 | grep -o ".*loss"
way counter 10.47.1.10
```

```text [আউটপুট]
3 packets transmitted, 3 received, 0% packet loss
10.47.0.1 > 10.47.255.6 > 10.47.255.9 > 10.47.1.10
```

ঠিক রাফির লক্ষণ। Ping নিখুঁত, তবু চিঠি সিলেট ঘুরে। প্রথম প্রশ্ন সবসময় একটিই: **বন্ধুত্ব কোন ধাপে?**

```bash
ask dhaka "show ip ospf neighbor" | grep 10.47.1.1 | awk '{print "dhaka about ctg:", $3}'
ask ctg "show ip ospf neighbor" | grep 10.47.0.1 | awk '{print "ctg about dhaka:", $3}'
```

```text [নমুনা আউটপুট]
dhaka about ctg: Exchange/-
ctg about dhaka: ExStart/-
```

`Full` নয়! দুজন একে অপরের hello শুনেছে, হাত মিলিয়েছে, কিন্তু কাগজ বিনিময়ের **শুরুতেই** আটকে আছে। ধাপগুলো এমন:

| ধাপ | মানে | এখানে আটকালে সন্দেহ |
|---|---|---|
| (কেউ নেই) | hello আসেইনি | তার, firewall (protocol 89), ভুল area, আলাদা hello ঘড়ি, ভুল password |
| `Init` | আমি শুনি, সে আমাকে শোনে না | একমুখী বাধা |
| `2-Way` | দুজন দুজনকে শোনে | এক switch-এ অনেক রাউটার হলে স্বাভাবিক, নইলে নয় |
| `ExStart`, `Exchange` | কাগজের তালিকা বদল শুরু | **MTU মেলেনি** |
| `Full` | বাক্স হুবহু এক | সব ঠিক |

MTU মেলেনি? দুই প্রান্তে দেখি:

```bash
ip -n dhaka link show dev ctg | grep -o "mtu [0-9]*"; ip -n ctg link show dev dhaka | grep -o "mtu [0-9]*"
```

```text [আউটপুট]
mtu 1500
mtu 1400
```

পাওয়া গেল। নতুন কোম্পানির যন্ত্র চট্টগ্রামের প্রান্তে MTU ১৪০০ বসিয়ে গেছে। কাগজের তালিকা পাঠানোর সময় OSPF নিজের MTU লিখে দেয়। একজন লিখল ১৫০০, অন্যজন ১৪০০, আর ছোট MTU-র জন ভাবল, "এর পাঠানো বড় চিঠি আমি ধরতে পারব না", তাই তালিকাটিই নিল না। Hello আর ping ছোট, তাই তারা দিব্যি যায়।

এটি OSPF-এর বদমেজাজ নয়, উপকার। না হলে লাইনটি চালু হতো, আর বড় চিঠি হারাত, সেই ["ছোট পাতা খোলে, বড় পাতা ঝোলে"](./tcp-ip-model) রোগ, যা খুঁজতে একদিন যায়। প্রতিকার, দুই প্রান্ত এক করা:

```bash
ip -n ctg link set dev dhaka mtu 1500; tell ctg "interface dhaka" "shutdown"; sleep 1; tell ctg "interface dhaka" "no shutdown"
friends dhaka 2; friends ctg 2; sleep 8; way counter 10.47.1.10
```

```text [আউটপুট]
10.47.0.1 > 10.47.255.2 > 10.47.1.10
```

মাঝের কোম্পানির পথ যদি সত্যিই ১৪০০-র বেশি না পারে, তাহলে **দুই** প্রান্তেই ১৪০০ লিখুন। ইন্টারনেটে একটি "সমাধান" পাবেন, `ip ospf mtu-ignore`। সেটি ধোঁয়ার alarm-এর battery খুলে ফেলা: শব্দ থামে, আগুন থাকে।

রাফি খাতায় লিখলেন, "নতুন লাইন চালু মানে ping নয়। নতুন লাইন চালু মানে neighbour `Full`, আর `way` দিয়ে দেখা যে চিঠি সত্যিই ওই পথে যায়।"

## Area: মানচিত্র বড় হয়ে গেলে

পঞ্চাশটি রাউটারে একটি মানচিত্র ঠিক আছে। হাজারটিতে? যেকোনো কোণে একটি তার কাঁপলেই সবাই নতুন কাগজ পায়, সবাই আবার হিসাব করে। তাই OSPF বড় network-কে **area**-তে ভাগ করে, জেলার মতো। নিজের জেলার মানচিত্র সবাই পুরো জানে, অন্য জেলার বেলায় জানে শুধু "ওদিকে এই ঠিকানাগুলো, এত দূর"। মাঝখানে থাকে **area 0**, মূল জেলা, আর বাকি সব জেলা তার সাথে লাগানো।

রিনার তিন শাখায় area একটিই, ০। ছোট network-এ area বানানো শুধু ভুলের সুযোগ বাড়ানো। একটি তারের দুই প্রান্তে area-র নম্বর না মিললে বন্ধুত্বের প্রথম ধাপও হয় না।

## বলুন তো, কী হবে?

১. `passive-interface lan` লাইনটি সরিয়ে দিলে দোকানের কাউন্টারে কী পৌঁছাবে?

::: details উত্তর
প্রতি সেকেন্ডে একটি hello, যা কাউন্টার বোঝে না। নিরীহ মনে হয়, কিন্তু যে কেউ laptop-এ OSPF চালিয়ে উত্তর দিতে পারবে, বন্ধু হবে, আর মিথ্যা কাগজ ছড়াতে পারবে। যে দিকে মানুষ বসে, সে দিকে সবসময় passive। আর রাউটারদের মধ্যে authentication, মানে গোপন শব্দের সই।
:::

২. ঢাকায় radio-র দাম ৩৩৩, কিন্তু চট্টগ্রামে লিখতে ভুলে গেলেন, সেখানে ১০। করিমের upload কোন পথে?

::: details উত্তর
চট্টগ্রাম থেকে ঢাকা radio দিয়ে, কারণ চট্টগ্রামের চোখে সোজা পথ ১০। ঢাকা থেকে চট্টগ্রাম fibre দিয়ে। কেউ ভুল করছে না, দাম দুই দিকে আলাদা বলে পথও আলাদা।
:::

## সাধারণ ভুল

১. **Ping দেখে লাইন চালু ঘোষণা করা।** `Full` দেখুন, তারপর `way`।

২. **দাম এক প্রান্তে বসানো।** যাওয়া আর ফেরা আলাদা পথে যাবে, আর গতি মাপলে দুই দিকে দুই সংখ্যা।

৩. **OSPF গতি বা ভিড় মাপে ভাবা।** সে শুধু লেখা দাম দেখে। লাইন ৯৯% ভরা থাকলেও সে সেই লাইনেই পাঠাবে।

## পাঁচ লাইনে সারাংশ

- প্রত্যেক রাউটার শুধু নিজের তারের কথা লেখে, কাগজটি হুবহু সবার কাছে যায়।
- সবার মানচিত্র এক, হিসাব যে যার নিজের: সবচেয়ে সস্তা পথ, Dijkstra।
- দাম আসে card বা মানুষের কাছ থেকে, মেপে নয়; দুই প্রান্তেই লিখুন।
- বন্ধুত্ব `Full` না হলে তারটি মানচিত্রে নেই, ping যত ভালোই হোক।
- `ExStart` বা `Exchange`-এ আটকানো মানে প্রায় সবসময় MTU মেলেনি।

## নিজেকে যাচাই করুন

১. RIP-এর count to infinity OSPF-এ হয় না কেন?

::: details উত্তর
কেউ "আমি এত দূরে পৌঁছাই" বলে না, বলে শুধু "আমার এই তার আছে বা নেই"। তার মরলে তার মালিক নিজে জানায়, খবরটি হুবহু ছড়ায়, আর সবাই একই মানচিত্র থেকে নতুন হিসাব করে। শোনা কথা ঘুরে ফিরে আসার জায়গাই নেই।
:::

২. একটি লাইন মেরামতের জন্য খুলতে হবে। কাউকে কষ্ট না দিয়ে আগে কী করবেন?

::: details উত্তর
তার দুই প্রান্তের দাম অনেক বড় করে দিন (যেমন ৬০০০০)। রাউটাররা শান্তভাবে সবাইকে অন্য পথে নিয়ে যাবে, একটি চিঠিও না হারিয়ে। গুনে দেখুন লাইনটি খালি হয়েছে, তারপর তার খুলুন। শেষে দাম ফেরান।
:::

## হাতে-কলমে

`map.py`-র `papers` বদলে দেখুন, একটি রাউটার **মিথ্যা কাগজ** দিলে কী হয়: সিলেট লিখল, "চট্টগ্রামে আমার তার আছে, দাম ১", অথচ সেই তার মৃত। Fibre দুটির একটি কেবল সিলেট বলছে, চট্টগ্রাম বলছে না। আসল OSPF এই মিথ্যাটি কীভাবে ধরে?

::: details সমাধান
```python [two_sides.py]
papers = {
    "dhaka": {"ctg": 333, "syl": 20},
    "ctg":   {"dhaka": 333},               # ctg does not mention syl: that cable is dead
    "syl":   {"dhaka": 20, "ctg": 1},      # syl still says it is there
}
for a in papers:
    for b, cost in papers[a].items():
        both = a in papers[b]
        print(f"{a:>5} says {b:<5} {cost:>3}  {'use it' if both else 'ignore it: ' + b + ' does not agree'}")
```

```bash
python3 two_sides.py
```

```text [আউটপুট]
dhaka says ctg   333  use it
dhaka says syl    20  use it
  ctg says dhaka 333  use it
  syl says dhaka  20  use it
  syl says ctg     1  ignore it: ctg does not agree
```

OSPF একটি তারকে মানচিত্রে আঁকে শুধু যখন **দুই প্রান্তের** কাগজেই সেটি আছে। একজনের পুরোনো বা ভুল কাগজ তাই একা ক্ষতি করতে পারে না। (কিন্তু কেউ যদি মিথ্যা করে বলে "আমার **ঘরে** এই ঠিকানাগুলো আছে", তার কোনো দ্বিতীয় সাক্ষী নেই। এই দুর্বলতাটি internet-এর মাপে ফিরে আসবে [অধ্যায় ৪৬-এ](./bgp-hijack)।)
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- LSA-তে কী থাকে, আর কী থাকে **না**?
- Dijkstra-র নিয়মটি এক বাক্যে।
- নতুন লাইন চালু হয়েছে, তা কোন দুটি জিনিস দেখে বলবেন?
- `mtu-ignore` কেন খারাপ বুদ্ধি?

---

**পরের অধ্যায়:** [BGP: internet-এর পথ কে চেনে](./bgp-basics)
