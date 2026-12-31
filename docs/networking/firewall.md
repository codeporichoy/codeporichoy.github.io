# ৪৯. Firewall: যে পাহারাদার মনে রাখেন

> **এই অধ্যায় শেষে পারবেন:** stateful firewall-এর নিয়ম শূন্য থেকে লিখতে, "নিয়ম লিখলাম, তবু সে ভেতরে" রহস্যের কারণ ধরতে, একটি packet কোন লাইনে মরল তা চোখে দেখতে, আর নিজেকে নিজের রাউটারের বাইরে আটকে না ফেলতে।
>
> **আগে জানা দরকার:** [ACL](./acls), [NAT-এর খাতা](./nat), [Inter-VLAN-এর নিয়ম](./inter-vlan)

## ঘটনাটি: চাকরি গেছে, আলাপ যায়নি

একজন হিসাবরক্ষক মনোমালিন্য করে চাকরি ছাড়লেন, বিকেল পাঁচটায়। তাঁর laptop তখনো দোকানের তারে লাগানো, পাশের ঘরে। রিনার নির্দেশে রাফি সঙ্গে সঙ্গে রাউটারে নিয়ম লিখলেন: ওই laptop থেকে কোথাও কিছু যাবে না। পরীক্ষাও করলেন, laptop থেকে নতুন একটি website খুলল না। কাজ শেষ।

রাত আটটায় বাইরের server-এর খাতা দেখে রাফির মুখ শুকিয়ে গেল। ওই laptop থেকে হিসাবের file **এখনো** নামছে। তিন ঘণ্টা ধরে। নিয়ম জায়গামতো আছে, নতুন কিছু খোলে না, অথচ পুরোনো আলাপটি নিষেধের ভেতর দিয়ে হেঁটে যাচ্ছে।

## সহজ উপমা: হাতে সিল মারা অতিথি

আগের অধ্যায়ের দারোয়ানের স্মৃতি ছিল না। এবার নতুন একজন, খাতা হাতে। কেউ প্রথমবার এলে তিনি পুরো তালিকা পড়েন। হ্যাঁ হলে খাতায় লেখেন, "ইনি এই কাজে এসেছেন," আর হাতে একটি সিল মেরে দেন। এরপর একই মানুষ ভেতরে-বাইরে যতবার যান, দারোয়ান সিল দেখেই ছেড়ে দেন, তালিকা আর খোলেন না।

লাভ দুটি। কাজ দ্রুত হয়। আর ভেতরের কেউ বাইরে প্রশ্ন পাঠালে উত্তরটি খাতা মিলিয়ে ঢুকতে পারে, আলাদা নিয়ম লাগে না।

ফাঁদ একটি। সন্ধ্যায় তালিকায় লেখা হলো, "ইনি আর ঢুকবেন না।" কিন্তু তাঁর হাতে তো দুপুরের সিল!

- এই খাতাওয়ালা দারোয়ান হলেন **stateful firewall**।
- খাতাটি **connection tracking**, Linux-এ নাম **conntrack**। [NAT](./nat) আর firewall একই খাতা ব্যবহার করে।

## ল্যাবে: ছয় লাইনে একটি সৎ firewall

```bash
lab shop > /dev/null
cat > shop.nft <<'X'
table inet shop
delete table inet shop
table inet shop {
  chain between {
    type filter hook forward priority filter; policy drop;
    ct state established,related counter accept comment "the stamp on the hand"
    ct state invalid counter drop
    iifname "lan" oifname "wan" ct state new counter accept
  }
}
X
on router nft -f shop.nft
try counter http://rinacafe.example/
on router nft list chain inet shop between | grep counter
```

```text [নমুনা আউটপুট]
counter -> http://rinacafe.example/ yes
                ct state established,related counter packets 9 bytes 847 accept comment "the stamp on the hand"
                ct state invalid counter packets 0 bytes 0 drop
                iifname "lan" oifname "wan" ct state new counter packets 3 bytes 184 accept
```

তিনটি নিয়ম, আর শেষে সব বন্ধ (`policy drop`)। একটি website খুলতে "নতুন" (`new`) লাইনে মিলেছে মাত্র তিনটি packet: নাম জিজ্ঞাসার দুটি (একটি IPv4-এর ঠিকানার জন্য, একটি IPv6-এর) আর TCP-র প্রথমটি। বাকি সব গেছে সিল দেখিয়ে। চারটি অবস্থা মনে রাখুন:

| অবস্থা | মানে |
|---|---|
| `new` | এই আলাপের প্রথম চিঠি, খাতায় ছিল না |
| `established` | দুই দিক থেকেই কথা হয়েছে, খাতায় আছে |
| `related` | নতুন, কিন্তু চেনা আলাপের আত্মীয়। যেমন "পথ নেই" বা "খাম বড়" জানানো ICMP |
| `invalid` | খাতার কোনো আলাপেই মেলে না। আলাপ খোলেনি, অথচ মাঝখান থেকে কথা বলছে |

`related` ভুলে গেলে [MTU-র চিঠি](./tcp-ip-model) আটকে যায়, আর বড় পাতা ঝুলতে থাকে। আগের অধ্যায়ের ক্যামেরার চালাকি এখানে চলে না: প্রেরক port যা-ই লিখুক, খাতায় প্রশ্ন না থাকলে সে `new`, আর `new`-এর জন্য হ্যাঁ শুধু ভেতর থেকে বাইরে।

## রহস্যের সমাধান: দুপুরের সিল

এবার বিকেল পাঁচটার laptop। সে বাইরের server থেকে ধীরে একটি বড় file নামাচ্ছে:

```bash
on laptop sysctl -qw net.ipv4.tcp_rmem="4096 32768 32768"
head -c 3000000 /dev/zero | tr '\0' x > /srv/shop/accounts.txt
(on laptop curl -s -o /tmp/stolen --limit-rate 200k -m 20 http://198.51.100.80/accounts.txt &)
sleep 1
on router nft insert rule inet shop between iifname "lan" ip saddr 192.168.1.12 ct state new counter drop
try laptop http://198.51.100.80/
a=$(stat -c %s /tmp/stolen); sleep 2; b=$(stat -c %s /tmp/stolen); [ $b -gt $a ] && echo "the old download is still growing"
on router conntrack -L -s 192.168.1.12 2> /dev/null | grep -c ESTABLISHED
```

```text [আউটপুট]
laptop -> http://198.51.100.80/ no
the old download is still growing
1
```

(প্রথম লাইনটি laptop-এর জমা রাখার ঝুড়ি ছোট করে, যাতে আগে পৌঁছে যাওয়া অংশ দেখে আমরা না ঠকি।)

ঠিক রাফির রাত। নতুন কিছু খোলে না, পুরোনোটি বাড়ছে, আর খাতায় তার একটি আলাপ `ESTABLISHED`। নিয়মটি লেখা হয়েছে `ct state new`-এর জন্য, আর এই আলাপ অনেক আগেই নতুন থাকা ছেড়েছে। (নিয়মে `ct state new` না লিখলেও অনেক firewall-এ ফল একই হতো, কারণ সবার উপরে থাকে `established accept`, আর প্রথম মিলেই পড়া শেষ।)

তাই নিয়ম লেখার সাথে খাতার পাতাটিও ছিঁড়তে হয়:

```bash
on router conntrack -D -s 192.168.1.12 2> /dev/null | wc -l
sleep 1; a=$(stat -c %s /tmp/stolen); sleep 2; b=$(stat -c %s /tmp/stolen); [ $b -gt $a ] && echo "still growing" || echo "it has stopped"
```

```text [নমুনা আউটপুট]
1
it has stopped
```

সিল মুছে গেল, পরের চিঠিটি আবার "নতুন" হিসেবে তালিকার সামনে পড়ল, আর আটকাল। মনে রাখার মতো করে: **নিয়ম ভবিষ্যৎ বদলায়, খাতা বদলায় বর্তমান।** কাউকে এখনই থামাতে দুটিই লাগে। (Cloud-এর security group-এও একই গল্প: নিয়ম তুলে নিলে চলতি আলাপ কিছুক্ষণ চলতে পারে।)

## কোন লাইনে মরল, চোখে দেখা

নিয়ম চল্লিশটি হয়ে গেলে "কোনটি আটকাল" প্রশ্নটি অনুমানের নয়। `nft`-তে একটি packet-এর গায়ে রং লাগিয়ে তার পুরো পথ দেখা যায়:

```bash
on router nft 'table inet paint { chain p { type filter hook prerouting priority -350; ip saddr 192.168.1.12 tcp dport 80 meta nftrace set 1; }; }'
(timeout 3 ip netns exec router nft monitor trace > /tmp/trace 2> /dev/null &); sleep 0.5
on laptop curl -s -m 1 http://198.51.100.80/; sleep 2
grep "inet shop" /tmp/trace | cut -d' ' -f4- | head -n 3
on router nft delete table inet paint
```

```text [নমুনা আউটপুট]
inet shop between packet: iif "lan" oif "wan" ether saddr 02:00:00:00:01:12 ether daddr 02:00:00:00:01:01 ip saddr 192.168.1.12 ip daddr 198.51.100.80 ip dscp cs0 ip ecn not-ect ip ttl 63 ip id 28101 ip protocol tcp ip length 60 tcp sport 59498 tcp dport 80 tcp flags == syn tcp window 16060
inet shop between rule iifname "lan" ip saddr 192.168.1.12 ct state new counter packets 3 bytes 172 drop (verdict drop)
```

রং লাগা packet-টি `shop` টেবিলের `between` তালিকায় ঢুকল, আর যে নিয়মে মিলল সেটি পুরো লেখা আছে, শেষে রায় `verdict drop`। তর্ক শেষ। এক প্যাকেটের জন্য এক প্রমাণ।

## চুপ থাকা, না মুখের উপর না

`drop` মানে চিঠি ফেলে দাও, কিছু বলো না। `reject` মানে ফেরত পাঠাও, "এখানে হবে না" লিখে। ভেতরের মানুষের কাছে তফাতটি কেমন লাগে মাপি:

```bash
on router nft flush chain inet shop between
on router nft add rule inet shop between ct state established,related accept
on router nft add rule inet shop between ip saddr 192.168.1.10 reject
on router nft add rule inet shop between ip saddr 192.168.1.11 drop
for m in counter kitchen; do s=$(date +%s%N); on $m curl -s -m 4 http://198.51.100.80/; echo "$m waited about $(( ($(date +%s%N) - s + 500000000) / 1000000000 )) seconds"; done
```

```text [আউটপুট]
counter waited about 0 seconds
kitchen waited about 4 seconds
```

`reject` পেয়ে কাউন্টার সঙ্গে সঙ্গে জানল। `drop`-এ রান্নাঘর অপেক্ষা করে গেল, আমরা ৪ সেকেন্ডে না থামালে দুই মিনিটও করত। তাই চলতি অভ্যাস: **ভেতরের দিকে reject**, যাতে সহকর্মী পাঁচ মিনিট পর্দার দিকে তাকিয়ে না থাকেন আর রোগ ধরা সহজ হয়। **বাইরের দিকে drop**, যাতে অচেনা টোকাদারকে উত্তর দেওয়ার খাটনি না থাকে। এটি নিরাপত্তার বড় তফাত নয়, আরামের তফাত।

## নিজেকে বাইরে আটকে ফেলা

সবচেয়ে চেনা দুর্ঘটনাটি প্রায় সবার জীবনে একবার ঘটে। দূরের রাউটারে নিয়ম বদলাচ্ছেন, network দিয়েই ঢুকে। একটি ভুল লাইন, আর আপনার নিজের আলাপটিই আটকে গেল। এখন সেখানে যেতে হবে, হয়তো তিন ঘণ্টার বাস।

প্রতিকার একটি ছোট program, যে নতুন নিয়ম বসায়, তারপর জিজ্ঞেস করে, "এখনো আছেন?" উত্তর না এলে নিজেই আগের নিয়ম ফেরায়:

```bash [careful.sh]
#!/bin/bash
# careful.sh <new rules>: try them, and take them back if nobody says yes
{ echo "flush ruleset"; nft list ruleset; } > /tmp/before.nft
nft -c -f "$1" || exit 1                  # -c only checks the spelling
nft -f "$1"
read -r -t "${WAIT:-20}" -p "Still here? Type yes: " answer < "${ANSWERS:-/dev/stdin}"
[ "$answer" = yes ] && echo "kept" || { nft -f /tmp/before.nft; echo "no answer, the old rules are back"; }
```

রাউটারে ঢোকার দরজা ধরুন port ২২। নতুন নিয়মে রাফি সেটি খুলতে ভুলে গেছেন:

```bash
(on router nc -lk 22 > /dev/null 2>&1 &); sleep 0.3
cat > forgot.nft <<'X'
table inet door {
  chain in { type filter hook input priority filter; policy drop; ct state established,related accept; }
}
X
door() { on counter nc -z -w 1 192.168.1.1 22 2> /dev/null && echo "the door of the router: open" || echo "the door of the router: shut"; }
door
(WAIT=4 on router bash careful.sh forgot.nft < <(sleep 9) > /tmp/careful &); sleep 1.5
door
sleep 4; cat /tmp/careful; door
```

```text [আউটপুট]
the door of the router: open
the door of the router: shut
no answer, the old rules are back
the door of the router: open
```

খোলা, বন্ধ, আবার খোলা। রাফি উত্তর দিতে পারেননি, কারণ তাঁর আলাপই আটকে গিয়েছিল, আর সেই নীরবতাই উত্তর। বড় রাউটারে এটি আগে থেকেই থাকে (Juniper-এ `commit confirmed`, Cisco-তে `reload in 10` চেনা কৌশল)।

## খাতারও সীমা আছে

খাতার প্রতিটি আলাপ একটু memory নেয়, আর পাতার সংখ্যা বাঁধা (`nf_conntrack_max`)। ভরে গেলে firewall নতুন **সবাইকে** ফেলে দেয়, ভালো-মন্দ দেখে না। লক্ষণটি অদ্ভুত: চলতি call চলছে, নতুন কিছু খোলে না, `ping`-ও না, অথচ CPU ঠান্ডা। Kernel-এর খাতায় লেখা থাকে `nf_conntrack: table full, dropping packet`।

কত ভরা, দেখা এক command:

```bash
on router conntrack -C
```

```text [নমুনা আউটপুট]
4
```

ব্যস্ত server-এ এই সংখ্যাটি আর সীমাটি একসাথে পাহারায় রাখুন ([অধ্যায় ৫৩-এ](./ddos) দেখব কেউ ইচ্ছে করে খাতা ভরাতে চাইলে কী হয়)।

## বলুন তো, কী হবে?

১. রাউটার restart হলো, পাঁচ সেকেন্ডে ফিরল, সব নিয়ম জায়গামতো। চলতি আলাপগুলোর কী হবে?

::: details উত্তর
খাতা খালি। মাঝখান থেকে আসা চিঠিগুলো কোনো আলাপে মেলে না। Firewall কড়া হলে `invalid` বলে ফেলবে, আলাপ ঝুলে মরবে। Linux ডিফল্টে একটু উদার, মাঝপথের TCP চিঠি দেখে খাতা আবার লিখে নিতে পারে, কিন্তু NAT-এর জোড়া তো আর জানা নেই, তাই বেশির ভাগ আলাপ তবু কাটে। দুটি রাউটারের মধ্যে খাতা নকল রাখার কথা [VRRP-তে](./vrrp) পড়েছেন।
:::

২. নিয়মে শুধু `tcp dport 443` খোলা, বাইরে যাওয়ার জন্য। একজন কর্মচারী বাসায় ৪৪৩ port-এ নিজের একটি server বসালেন।

::: details উত্তর
তিনি সেখানে পৌঁছাবেন, আর তার ভেতর দিয়ে যা খুশি আনা-নেওয়া করতে পারবেন। Port নম্বর ঠিকানার মতো, পরিচয়পত্র নয়। কোন port সেটি বলে না ভেতরে কী আছে। "Next generation" firewall ভেতরে উঁকি দেওয়ার চেষ্টা করে, কিন্তু [TLS](./tls)-এর তালা তাকেও আটকায়। এই সীমা থেকেই [zero trust-এর](./zero-trust) চিন্তা।
:::

## সাধারণ ভুল

১. **`established` লাইনটি নিচে রাখা।** চিঠির ৯৯ শতাংশ সেটিতে মেলে, তাই উপরে রাখলে কাজ কমে, আর ভুল নিষেধে উত্তর আটকানোর ভয়ও কমে।

২. **শুধু `forward` লেখা।** রাউটার নিজে একটি যন্ত্র, তার নিজের দরজা `input`-এ। [Inter-VLAN-এর](./inter-vlan) অতিথির কথা মনে করুন।

৩. **সব ICMP বন্ধ করা "নিরাপত্তার জন্য"।** `ping` থামে, সাথে থামে "খাম বড়" খবরটিও। আটকাতে চাইলে শুধু echo-র হার সীমিত করুন।

## পাঁচ লাইনে সারাংশ

- Stateful firewall প্রথম চিঠিতে তালিকা পড়ে, বাকিগুলোয় খাতার সিল দেখে।
- সৎ firewall চার লাইনের: চেনা আলাপ হ্যাঁ, অচেনা মাঝপথের না, ভেতর থেকে বাইরে নতুন হ্যাঁ, বাকি না।
- নিয়ম বদলালে চলতি আলাপ থামে না, `conntrack -D` লাগে।
- কোন লাইনে মরল, অনুমান নয়: `nftrace`।
- দূর থেকে নিয়ম বদলালে সব সময় ফেরার দড়ি বেঁধে।

## নিজেকে যাচাই করুন

১. UDP-র তো handshake নেই, তাহলে firewall "আলাপ" চেনে কীভাবে?

::: details উত্তর
আন্দাজে। দুই ঠিকানা আর দুই port মিলিয়ে একটি পাতা খোলে, উল্টো দিক থেকে একই জোড়া এলে ধরে নেয় সেটি উত্তর, আর কিছুক্ষণ (Linux-এ সাধারণত ৩০ থেকে ১২০ সেকেন্ড) চুপ থাকলে পাতা ছিঁড়ে ফেলে। এই জন্যই VPN আর call-এর app মাঝে মাঝে ছোট চিঠি পাঠিয়ে পাতাটি জাগিয়ে রাখে।
:::

২. NAT থাকলেই তো বাইরের কেউ ঢুকতে পারে না। তাহলে firewall কেন?

::: details উত্তর
NAT-এর খাতা বাইরে থেকে আসা অচেনা চিঠিকে জায়গা দেয় না, সেটি পাশের ফল, উদ্দেশ্য নয়। রাউটারের নিজের দরজা সে ঢাকে না, ভেতর থেকে বাইরে যা যাচ্ছে তা দেখে না, পাশের network থেকে সরাসরি আসা চিঠি আটকানোর কথা দেয় না, আর IPv6-এ সাধারণত থাকেই না।
:::

## হাতে-কলমে

`careful.sh`-এ রাফি এবার ঠিক নিয়ম দিলেন, আর সময়মতো `yes` লিখলেন। `ANSWERS` নামের file দিয়ে উত্তরটি পাঠিয়ে দেখান যে নিয়ম থেকে যায়, আর দরজা খোলা থাকে।

::: details সমাধান
```bash
cat > right.nft <<'X'
table inet door
delete table inet door
table inet door {
  chain in { type filter hook input priority filter; policy drop; ct state established,related accept; iifname "lan" tcp dport 22 accept; }
}
X
echo yes > /tmp/yes
ANSWERS=/tmp/yes on router bash careful.sh right.nft
door; on router nft list table inet door | grep -c "dport 22"
```

```text [আউটপুট]
kept
the door of the router: open
1
```

বাস্তবে উত্তরটি দিতে হয় **নতুন একটি** জানালা খুলে, নতুন আলাপে। পুরোনো আলাপের হাতে সিল আছে, সে টিকে থাকলেও প্রমাণ হয় না যে কাল সকালে আপনি আবার ঢুকতে পারবেন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- হিসাবরক্ষকের download কেন চলছিল, আর থামাতে কোন দুটি কাজ?
- `new`, `established`, `related`, `invalid`: প্রতিটির একটি করে উদাহরণ।
- `drop` আর `reject` কোথায় কোনটি?
- খাতা ভরে গেলে লক্ষণ কেমন?

---

**পরের অধ্যায়:** [DMZ: দোকানের সামনের উঠান](./dmz)
