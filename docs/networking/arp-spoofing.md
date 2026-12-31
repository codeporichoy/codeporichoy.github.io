# ৫১. ARP spoofing: মাঝখানের মানুষ

> **এই অধ্যায় শেষে পারবেন:** একই ঘরের কেউ কীভাবে নিঃশব্দে সবার মাঝখানে বসে তা বোঝাতে, দুটি command-এ তাকে ধরতে, আর switch-এর তিনটি পাহারা (DHCP snooping, ARP inspection, port security) কোনটি কী ঠেকায় বলতে।
>
> **আগে জানা দরকার:** [MAC address ও ARP](./mac-addressing), [DHCP](./dhcp-basics), [VLAN](./vlans), [TLS](./tls)

## ঘটনাটি: password কেউ চায়নি, তবু গেছে

মিতু প্রতিদিন কাউন্টার থেকে একটি পুরোনো হিসাবের site-এ ঢোকেন, ঠিকানার শুরুতে `http`, `s` নেই। এক সপ্তাহ ধরে অদ্ভুত কিছু হচ্ছে: রাতে, দোকান বন্ধের পরে, তাঁর নামে কেউ ঢুকছে। মিতু password কাউকে বলেননি, কাগজে লেখেননি। কম্পিউটারে virus নেই। বদলালেন, পরদিন নতুনটিও গেছে।

একটিমাত্র সূত্র: সপ্তাহখানেক হলো দোকানে একটি "হারানো" laptop তারে লাগানো থাকে, টেবিলের নিচে। কেউ বলতে পারেন না কার।

Website চলছিল, গতি ঠিক ছিল, কোনো error নেই। ঠিক এজন্যই ব্যাপারটি ভয়ের।

## সহজ উপমা: ভুয়া ডাকপিয়ন

একটি অফিসে চিঠি বাইরে পাঠাতে হলে সবাই দেন করিডোরের ডাকপিয়নের হাতে। কেউ তাঁর পরিচয়পত্র দেখেন না, শুধু জানেন, "নীল জামা, করিডোরের মাথায়।"

একদিন আরেকজন নীল জামা পরে প্রতি মিনিটে সবাইকে বলতে লাগল, "ডাকপিয়ন এখন এই চেয়ারে বসেন।" সবাই চিঠি তার হাতে দেন। সে খোলে, পড়ে, আবার বন্ধ করে, **আসল ডাকপিয়নের** হাতে দিয়ে আসে। উত্তর এলে একই কাজ উল্টো দিকে। কেউ কিছু হারান না। তাই কেউ সন্দেহও করেন না।

এর নাম **man in the middle**, মাঝখানের মানুষ। আর একই ঘরে সেটি করার সবচেয়ে পুরোনো উপায় **ARP spoofing**, কারণ [ARP কাউকে প্রমাণ দিতে বলে না](./mac-addressing)।

## ল্যাবে: আগে আর পরে

::: danger শুধু এই ল্যাবে
অন্যের network-এ এটি অপরাধ, আর নিজের অফিসেও লিখিত অনুমতি ছাড়া নয়। আমরা দেখছি একটিই কারণে: যা কখনো দেখেননি, তা ধরতেও পারবেন না। `liar on` শুধু ল্যাবের তিনটি বাঁধা ঠিকানা নিয়ে কাজ করে।
:::

টেবিলের নিচের laptop-টি (`192.168.1.12`) চুপ থাকা অবস্থায় কাউন্টারের স্মৃতি, তারপর সে মিথ্যা বলা শুরু করার পরে:

```bash
lab shop > /dev/null
on counter ping -c 1 192.168.1.1 > /dev/null
echo "before: $(on counter ip neigh show 192.168.1.1 | cut -d' ' -f1-5)"
liar on
echo "after:  $(on counter ip neigh show 192.168.1.1 | cut -d' ' -f1-5)"
echo "router: $(on router ip neigh show 192.168.1.10 | cut -d' ' -f1-5)"
on counter curl -s -m 3 http://rinacafe.example/
```

```text [আউটপুট]
before: 192.168.1.1 dev eth0 lladdr 02:00:00:00:01:01
after:  192.168.1.1 dev eth0 lladdr 02:00:00:00:01:12
router: 192.168.1.10 dev lan lladdr 02:00:00:00:01:12
<h1>Rina Cafe</h1>
```

`...01:01` ছিল আসল রাউটারের MAC। এখন কাউন্টার ভাবছে রাউটার থাকে `...01:12`-এ, আর রাউটার ভাবছে কাউন্টারও থাকে `...01:12`-এ। দুজনেই laptop-কে চিঠি দিচ্ছে। Website খুলছে আগের মতোই।

সেই ঘোষণাটি তারে কেমন দেখায়:

```bash
spy counter eth0 "-e arp and arp[6:2] == 2 and src host 192.168.1.1" sleep 2.2 | grep Reply | cut -d, -f1,3 | sort | uniq
```

```text [আউটপুট]
02:00:00:00:01:12 > 02:00:00:00:01:10, length 42: Reply 192.168.1.1 is-at 02:00:00:00:01:12
```

কেউ প্রশ্ন করেনি, তবু প্রতি সেকেন্ডে উত্তর আসছে, "১.১ আছে `...01:12`-এ।" এই নাছোড়বান্দা উত্তরই এই আক্রমণের পায়ের ছাপ: আসল রাউটারও মাঝেমধ্যে কথা বলে, তাই মিথ্যাটি বারবার বলতে হয়।

এবার laptop-এর চোখে, মিতু যখন ঢোকেন:

```bash
spy laptop eth0 "-A dst host 198.51.100.80 and tcp port 80" on counter curl -s -m 3 -o /dev/null -u mitu:seven-cups http://rinacafe.example/ | grep -m 1 Authorization | tee /tmp/seen
grep -o '[^ ]*$' /tmp/seen | tr -d '\r' | base64 -d; echo
```

```text [আউটপুট]
Authorization: Basic bWl0dTpzZXZlbi1jdXBz
mitu:seven-cups
```

মিতু যা টাইপ করলেন, laptop তা পড়ে ফেলল। `base64` তালা নয়, শুধু লেখার আরেকটি ধরন, উল্টো করতে চাবি লাগে না। Password বদলালে পরদিন নতুনটিও, এই একই পথে।

### তালা দিলে?

একই laptop, একই মাঝখান, এবার `https`:

```bash
spy laptop eth0 "-A dst host 198.51.100.80 and tcp port 443" on counter curl -s -m 3 -o /dev/null -u mitu:seven-cups https://rinacafe.example/ > /tmp/seen
grep -c "Authorization" /tmp/seen; grep -o "rinacafe.example" /tmp/seen | sort -u
```

```text [আউটপুট]
0
rinacafe.example
```

`Authorization` শূন্যবার। শুধু নামটি দেখা যাচ্ছে, কারণ [handshake-এর শুরুতে](./tls) সেটি খোলা থাকে। মাঝের মানুষ জানে মিতু **কোথায়** যান, জানে না **কী** বলেন। আর সে নিজে website সাজতে গেলে certificate মিলবে না। এটি প্রথম আর সবচেয়ে বড় প্রতিকার, আর এতে switch-এ হাতই দিতে হয় না।

## ধরার দুটি উপায়

**এক, কাউন্টার থেকে।** একই MAC দুই ঠিকানার মালিক হলে সন্দেহ:

```bash
on counter ping -c 1 -W 1 192.168.1.12 > /dev/null
on counter ip neigh | awk '{print $5}' | sort | uniq -d
on counter traceroute -n -q 1 -w 1 -m 3 198.51.100.80 | awk 'NR > 1 {print $1, $2}'
```

```text [আউটপুট]
02:00:00:00:01:12
1 192.168.1.12
2 192.168.1.1
3 203.0.113.1
```

প্রথম লাইনে একটি MAC, যা কাউন্টারের খাতায় দুবার: রাউটারের নামেও, laptop-এর নামেও। দ্বিতীয় প্রমাণ `traceroute`: রাউটারের **আগে** একটি বাড়তি ধাপ, `192.168.1.12`। মাঝখানের মানুষ যদি নিজেকে লুকায় (ধাপটি না দেখায়), প্রথম প্রমাণটি তবু থাকে।

**দুই, switch থেকে।** Switch জানে সেই MAC কোন তারে, আর তার ধরে হাঁটলেই টেবিলের নিচে:

```bash
on sw bridge fdb show br br0 dynamic | grep 01:12 | cut -d' ' -f1-3
```

```text [আউটপুট]
02:00:00:00:01:12 dev laptop
```

## রহস্যের সমাধান: switch-কে পাহারা শেখানো

মূল দুর্বলতা: switch সবার ARP-এর কথা **বিশ্বাস করে বয়ে দেয়**। অথচ switch-ই একমাত্র জন যে জানে কথাটি কোন port থেকে এল। Managed switch-এ তিনটি পাহারা থাকে, আর তারা একে অপরের কাঁধে দাঁড়ায়:

১. **DHCP snooping।** Switch-কে বলে দিন, DHCP server শুধু অমুক port-এ। অন্য port থেকে "এই নাও ঠিকানা" এলে সে ফেলে দেয় ([ভুয়া DHCP-র](./dhcp-basics) গল্প শেষ)। সাথে সে নিজের খাতা লেখে: কোন port, কোন MAC, কোন ঠিকানা পেল।

২. **Dynamic ARP Inspection (DAI)।** ওই খাতা মিলিয়ে ARP-এর প্রতিটি কথা যাচাই। Laptop-এর port থেকে "আমি ১.১" এলে খাতা বলে, "তুমি তো ১.১২।" চিঠি বাদ।

৩. **Port security।** এক port-এ কয়টি MAC থাকতে পারে, তার সীমা। যন্ত্র বদল আর হাজার ভুয়া MAC দিয়ে [switch-এর খাতা ভরানো](./switching) ঠেকায়।

আমাদের switch Linux-এর, তাই খাতাটি হাতে লিখে দ্বিতীয় পাহারাটি বসাই:

```bash
cat > inspect.nft <<'X'
table bridge inspect {
  set book {
    type ifname . ipv4_addr . ether_addr
    elements = { "router" . 192.168.1.1 . 02:00:00:00:01:01, "counter" . 192.168.1.10 . 02:00:00:00:01:10,
                 "kitchen" . 192.168.1.11 . 02:00:00:00:01:11, "laptop" . 192.168.1.12 . 02:00:00:00:01:12 }
  }
  chain f {
    type filter hook forward priority filter; policy accept;
    ether type arp iifname . arp saddr ip . arp saddr ether != @book counter drop comment "lies"
  }
}
X
on sw nft -f inspect.nft
for m in counter router; do ip -n $m neigh flush all; done
sleep 2.5; on counter ping -c 1 -W 1 192.168.1.1 | grep -o "[0-9]* received"
on counter ip neigh show 192.168.1.1 | cut -d' ' -f1-5
[ $(on sw nft list table bridge inspect | grep lies | grep -o "packets [0-9]*" | cut -d' ' -f2) -gt 0 ] && echo "the switch is dropping lies"
```

```text [আউটপুট]
1 received
192.168.1.1 dev eth0 lladdr 02:00:00:00:01:01
the switch is dropping lies
```

`book` হলো খাতা: port, ঠিকানা আর MAC একসাথে। ARP-এর কথায় এই তিনটির জোড়া খাতায় না থাকলে চিঠি বাদ। Laptop এখনো প্রতি সেকেন্ডে মিথ্যা বলছে, কিন্তু switch থেকে সেটি আর বেরোয় না। কাউন্টার আবার আসল রাউটারকে চেনে।

```bash
liar off
```

আসল switch-এ তিন লাইনের কাজ, আর খাতাটি সে DHCP দেখে নিজেই লেখে:

```text [চালাবেন না]
ip dhcp snooping
ip dhcp snooping vlan 10
ip arp inspection vlan 10
!
interface GigabitEthernet0/1
 description to the router and the DHCP server
 ip dhcp snooping trust
 ip arp inspection trust
```

::: warning চালু করার দিনের ফাঁদ
যে যন্ত্রের ঠিকানা **হাতে লেখা** (printer, পুরোনো server), তার কথা DHCP-র খাতায় নেই। DAI চালু করলেই তারা উধাও। আগে তাদের জোড়া হাতে খাতায় তুলুন, অথবা সবাইকে DHCP-র বাঁধা ঠিকানায় আনুন, তারপর চালু করুন।
:::

## সবচেয়ে সস্তা পাহারা

ARP ঘরের বাইরে যায় না। তাই অচেনা মানুষের আর টাকার যন্ত্র এক ঘরে না রাখলে এই পুরো অধ্যায়টিই অপ্রাসঙ্গিক। দোকানে ক্রমটি এমন হওয়া উচিত:

১. অতিথিদের আলাদা [VLAN](./vlans)। Wi-Fi-তে "client isolation" চালু, যাতে এক অতিথির phone আরেকজনের সাথে সরাসরি কথা বলতে না পারে।

২. ব্যবহার না হওয়া socket বন্ধ। টেবিলের নিচের laptop-টির জন্য এটুকুই যথেষ্ট ছিল।

৩. সবকিছু `https`। এটি থাকলে মাঝে কেউ বসলেও ক্ষতি সীমিত।

৪. তারপর, managed switch থাকলে, snooping আর inspection।

## বলুন তো, কী হবে?

১. মাঝখানের laptop-টির মালিক চার্জার খুলে চলে গেল, `liar off` না করেই।

::: details উত্তর
কাউন্টার আরও কিছুক্ষণ রাউটারের চিঠি মৃত MAC-এ পাঠাবে, internet থাকবে না, তারপর স্মৃতি পুরোনো হলে আবার জিজ্ঞেস করে আসলটি পাবে। তাই "প্রতিদিন রাত নটায় আধা মিনিট internet থাকে না" নালিশটিও একটি সূত্র হতে পারে।
:::

২. একজন হোটেলের Wi-Fi-তে, browser বলল certificate ঠিক নেই, তিনি "তবু যান" চাপলেন।

::: details উত্তর
তালাটি যে মানুষটির জন্য ছিল, তাকেই চাবি দিলেন। ওই সতর্কবার্তার কারণ অনেক সময় নিরীহ (মেয়াদ শেষ), কিন্তু অচেনা network-এ হঠাৎ সব site-এ এলে একটিই মানে ধরুন: মাঝে কেউ আছে।
:::

## সাধারণ ভুল

১. **"আমাদের switch আছে, hub নয়, তাই কেউ শুনতে পায় না" ভাবা।** Switch চিঠি পৌঁছায় খাতা দেখে, আর খাতাটি মিথ্যা দিয়ে লেখানো যায়।

২. **রাউটারের firewall দিয়ে এটি ঠেকাতে চাওয়া।** একই ঘরের ARP রাউটারের নিয়মের আওতাতেই পড়ে না।

৩. **প্রতিটি নড়াচড়াকে আক্রমণ ভাবা।** [VRRP-র](./vrrp) দায়িত্ব বদল, রাউটার বদল, virtual machine সরানো, সবই MAC বদলায়। প্রশ্ন হলো, বদলটি কি বারবার, আর নতুন MAC-টি কার port-এ?

## পাঁচ লাইনে সারাংশ

- ARP-এ যে জোরে বলে সে-ই মালিক, তাই একই ঘরের কেউ দুই পাশে মিথ্যা বলে মাঝে বসতে পারে।
- লক্ষণ নেই: সব চলে। প্রমাণ: এক MAC দুই ঠিকানায়, `traceroute`-এ বাড়তি ধাপ।
- `https` থাকলে মাঝের মানুষ জানে কোথায়, জানে না কী।
- Switch জানে কথাটি কোন port-এর: DHCP snooping খাতা লেখে, DAI মেলায়।
- অচেনা মানুষ আর টাকার যন্ত্র এক ঘরে নয়।

## নিজেকে যাচাই করুন

১. কাউন্টারে রাউটারের MAC হাতে পাকাপাকি লিখে দিলে (`ip neigh replace … nud permanent`) আক্রমণ থামে?

::: details উত্তর
অর্ধেক। কাউন্টার থেকে যাওয়া চিঠি ঠিক পথে যাবে, কিন্তু রাউটার এখনো ভাবতে পারে কাউন্টার laptop-এ, তাই **উত্তরগুলো** মাঝখান দিয়ে আসবে। দুই পাশেই লিখতে হয়, আর চল্লিশটি যন্ত্রে সেটি কেউ সামলাতে পারে না। রাউটার বদলানোর দিন আরও বিপদ।
:::

২. IPv6-এ ARP নেই। তাহলে মাঝখানের মানুষও নেই?

::: details উত্তর
আছে। ARP-এর কাজ করে Neighbour Discovery, আর সেও কারও পরিচয়পত্র দেখে না। তার উপর একজন নিজেকে **রাউটার** বলে ঘোষণা করতে পারে (router advertisement), আর সব যন্ত্র তাকে gateway বানিয়ে নেয়। Switch-এ তার পাহারার নাম RA guard।
:::

## হাতে-কলমে

`watch.py` লিখুন: `ip neigh`-এর মতো কয়েকটি মুহূর্তের খাতা পাশাপাশি রেখে বলুক, কোন ঠিকানার MAC বদলেছে, আর নতুন MAC-টি আগে থেকেই অন্য কারও কি না। প্রথমটি একটি সাধারণ রাউটার বদল, দ্বিতীয়টি আক্রমণ, দুটির রায় আলাদা হওয়া চাই।

::: details সমাধান
```python [watch.py]
normal = {"192.168.1.1": "01:01", "192.168.1.10": "01:10", "192.168.1.12": "01:12"}
moments = {
    "new router":    {"192.168.1.1": "01:77", "192.168.1.10": "01:10", "192.168.1.12": "01:12"},
    "under a table": {"192.168.1.1": "01:12", "192.168.1.10": "01:10", "192.168.1.12": "01:12"},
}
for name, now in moments.items():
    for address, card in now.items():
        if card != normal[address]:
            others = [a for a, c in normal.items() if c == card and a != address]
            verdict = f"ALARM, that card belongs to {others[0]}" if others else "a new card, ask who changed it"
            print(f"{name:<14} {address} moved {normal[address]} > {card}: {verdict}")
```

```bash
python3 watch.py
```

```text [আউটপুট]
new router     192.168.1.1 moved 01:01 > 01:77: a new card, ask who changed it
under a table  192.168.1.1 moved 01:01 > 01:12: ALARM, that card belongs to 192.168.1.12
```

`arpwatch` নামের একটি পুরোনো program ঠিক এটিই করে, আর বদল দেখলে email পাঠায়। ছোট অফিসে, যেখানে managed switch নেই, এটি পাহারার সবচেয়ে সস্তা পথ।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- মাঝখানের মানুষ কেন **দুজনকে** মিথ্যা বলে?
- কোনো নালিশ না থাকা সত্ত্বেও কীভাবে ধরবেন?
- DHCP snooping ছাড়া DAI কেন চলে না?
- `https` কী বাঁচায়, আর কী বাঁচায় না?

---

**পরের অধ্যায়:** [খোলা দরজায় টোকা: scan, password আর খাতা](./exposed-doors)
