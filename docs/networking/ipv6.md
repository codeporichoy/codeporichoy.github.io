# ১৪. IPv6: ঠিকানার অভাব যেখানে নেই

> **এই অধ্যায় শেষে পারবেন:** `2001:db8:1::ff:fe00:110` ধরনের ঠিকানা পড়তে ও ছোট করে লিখতে, একটি যন্ত্র কীভাবে কাউকে না চেয়ে নিজের ঠিকানা বানায় তা দেখাতে, আর "একই site browser-এ সঙ্গে সঙ্গে খোলে, আমাদের program-এ পাঁচ সেকেন্ড থমকায়" রহস্যটি ধরতে।
>
> **আগে জানা দরকার:** [IPv4](./ipv4), [ARP](./mac-addressing), [DHCP](./dhcp-basics), [NAT](./nat)

## ঘটনাটি: ঠিক পাঁচ সেকেন্ড

ISP একটি সুখবর পাঠাল: "আপনার লাইনে এখন IPv6 চালু।" কেউ খেয়াল করলেন না, কারণ কিছুই বদলাল না। Website খোলে, ভিডিও চলে।

শুধু একটি জিনিস ছাড়া। দোকানের হিসাবের program, যেটি প্রতি বিক্রির পর website-এ একটি খবর পাঠায়, হঠাৎ ভীষণ ধীর। আগে যা চোখের পলকে হতো, এখন প্রতিবার **ঠিক পাঁচ সেকেন্ড** থমকে তারপর ঠিকমতো শেষ হয়। দুপুরের ভিড়ে প্রতি গ্রাহকে পাঁচ সেকেন্ড মানে লম্বা লাইন।

রাফি সেই একই ঠিকানা browser-এ খুললেন: সঙ্গে সঙ্গে খোলে। `curl` দিয়ে দেখলেন: সঙ্গে সঙ্গে। Server-এর log দেখলেন: অনুরোধ এলে দশ মিলিসেকেন্ডে উত্তর দিচ্ছে। তাহলে পাঁচ সেকেন্ড কে খাচ্ছে?

তুহিন এসে program-এর code-এ একটি সংখ্যা দেখালেন: `timeout=5`। তারপর বললেন, "কেউ একজন পাঁচ সেকেন্ড চেষ্টা করে হাল ছাড়ছে, তারপর আরেকজন এক মুহূর্তে পারছে। প্রথমজন কে, সেটা বের করুন।"

প্রথমজন ছিল IPv6।

## কেন নতুন ঠিকানা লাগল

IPv4-এ ঠিকানা ৪৩০ কোটির মতো। অনেক দিন হলো নতুন ঠিকানা বিলি করার ভাণ্ডার প্রায় শূন্য। [NAT](./nat) এই অভাব ঢেকে রেখেছে, কিন্তু দাম আছে: বাইরে থেকে ভেতরে আসা কঠিন, কেরানির খাতা মুছে আলাপ মরে, আর ISP-ও NAT করলে চট্টগ্রামের camera-র মতো কিছুই করার থাকে না।

IPv6-এ ঠিকানা ৩২ নয়, **১২৮ bit**। সংখ্যাটি লিখলে ৩৯টি অঙ্ক হয়। মনে রাখার মতো তুলনা: একটি সাধারণ বাসাকে যে **একটি** ঘর দেওয়া হয়, তাতেই ঠিকানা পুরো IPv4 internet-এর চেয়ে প্রায় ৪৩০ কোটি গুণ বেশি।

তাই IPv6-এ হিসাবের মন বদলাতে হয়। "এই ঘরে কয়টা ঠিকানা লাগবে?" প্রশ্নটিই আর নেই। প্রতিটি ঘর একই মাপের, আর জায়গা অফুরন্ত।

## ঠিকানা পড়া ও লেখা

```text
2001:0db8:0001:0000:0000:00ff:fe00:0110
```

আটটি ভাগ, প্রতিটিতে ১৬ bit, লেখা হয় ষোলোভিত্তিক (hex) অঙ্কে: ০ থেকে ৯, তারপর a থেকে f। এত লম্বা জিনিস কেউ লেখে না, তাই ছোট করার দুটি নিয়ম:

1. **প্রতিটি ভাগের সামনের শূন্য ফেলে দিন।** `0db8` হয় `db8`, `0001` হয় `1`, `0000` হয় `0`।
2. **পাশাপাশি থাকা সব-শূন্য ভাগগুলোকে একবার `::` লিখুন।** শুধু **একবার**, কারণ দুবার লিখলে কোনটিতে কয়টি শূন্য তা বোঝা যেত না।

```bash
python3 - <<'CODE'
import ipaddress
for text in ["2001:0db8:0001:0000:0000:00ff:fe00:0110", "fe80:0000:0000:0000:0000:0000:0000:0001", "0000:0000:0000:0000:0000:0000:0000:0001"]:
    address = ipaddress.ip_address(text)
    print(address.compressed.ljust(26), address.exploded)
CODE
```

```text [আউটপুট]
2001:db8:1::ff:fe00:110    2001:0db8:0001:0000:0000:00ff:fe00:0110
fe80::1                    fe80:0000:0000:0000:0000:0000:0000:0001
::1                        0000:0000:0000:0000:0000:0000:0000:0001
```

শেষেরটি `::1`, মানে একদম সব শূন্য আর শেষে এক। এটিই IPv6-এর `127.0.0.1`, "আমি নিজে"।

লেখার আরও দুটি অভ্যাস লাগবে। Port-এর জন্যও `:` ব্যবহার হয়, তাই ঠিকানাকে চৌকো বন্ধনীতে রাখতে হয়: `http://[2001:db8:80::80]:8080/`। আর IPv6-এ mask লেখা হয় না, শুধু prefix।

### প্রায় সব ঘর `/64`

একটি IPv6 ঠিকানা মাঝখান দিয়ে সমান দুই ভাগ:

```text
2001:db8:1:0   :   0:ff:fe00:110
   ঘর (৬৪ bit)          যন্ত্র (৬৪ bit)
```

প্রতিটি সাধারণ ঘর `/64`, সে দুজনের হোক বা দুই হাজার জনের। ISP সাধারণত বাসাকে দেয় `/56`, মানে ২৫৬টি এমন ঘর, আর অফিসকে `/48`, মানে ৬৫,৫৩৬টি। [VLSM-এর](./advanced-subnetting) কাপড় কাটার কষ্ট এখানে নেই। "যন্ত্র বেশি হয়ে গেছে, ঘর বড় করতে হবে" কথাটি আর কখনো শুনবেন না।

### কোন ঠিকানা কেমন

| শুরু | নাম | মানে |
| --- | --- | --- |
| `2` বা `3` দিয়ে | Global | Internet-এর আসল ঠিকানা। (`2001:db8:` শুধু বইয়ের উদাহরণের জন্য) |
| `fe80:` | Link-local | শুধু এই ঘরের ভেতরে, রাউটার পার হয় না। **প্রতিটি card-এ সব সময় থাকে** |
| `fd` | Unique local | ঘরোয়া, `192.168.`-এর মতো |
| `ff` | Multicast | একটি দলের সবাই, যেমন `ff02::1` মানে ঘরের সবাই |

একটি জিনিস নেই: **broadcast**। "সবাই" বলার বদলে দল ধরে ডাকা হয়।

## একটি যন্ত্র নিজের ঠিকানা নিজে বানায়

দোকানে এবার IPv4 আর IPv6 পাশাপাশি চলছে। একে বলে **dual stack**, বাস্তবে প্রায় সব জায়গায় এমনই:

```bash
lab six
on counter ip -br addr show eth0
on counter ip -6 route
```

```text [নমুনা আউটপুট]
the shop, now with IPv6 too: 2001:db8:1::/64 inside, web 2001:db8:80::80
eth0@if3         UP             192.168.1.10/24 2001:db8:1::ff:fe00:110/64 fe80::ff:fe00:110/64
2001:db8:1::/64 dev eth0 proto kernel metric 256 pref medium
fe80::/64 dev eth0 proto kernel metric 256 pref medium
default via fe80::ff:fe00:101 dev eth0 proto ra metric 1024 expires 1794sec hoplimit 64 pref medium
```

কাউন্টারের এক card-এ **তিনটি** ঠিকানা, আর এতে অবাক হওয়ার কিছু নেই, IPv6-এ এটাই স্বাভাবিক:

- `192.168.1.10/24`: পুরোনো বন্ধু।
- `2001:db8:1::ff:fe00:110/64`: internet-এর আসল ঠিকানা।
- `fe80::ff:fe00:110/64`: শুধু এই ঘরের জন্য।

IPv6 ঠিকানা দুটি কেউ হাতে লেখেননি, কোনো DHCP server-ও দেয়নি। তাহলে এল কোথা থেকে? তিনটি ধাপে:

**১. রাউটার ঘোষণা করে।** সে কিছুক্ষণ পরপর ঘরের সবাইকে জানায়: "এই ঘরের নাম `2001:db8:1::/64`, আর বাইরে যেতে আমাকে দিন।" এর নাম **Router Advertisement** (RA)। নতুন কেউ ঢুকলে সে অপেক্ষা না করে জিজ্ঞেসও করতে পারে।

**২. যন্ত্র বাকি অর্ধেক নিজে বানায়।** ঘরের ৬৪ bit পেয়ে গেছে, নিজের ৬৪ bit সে নিজেই ঠিক করে। আমাদের ল্যাবে সেটি MAC থেকে এসেছে: MAC `02:00:00:00:01:10`, আর ঠিকানার শেষে `ff:fe00:110`। মাঝখানে `ff:fe` বসানো হয়েছে, আর প্রথম দিকের একটি bit উল্টানো।

**৩. সে জিজ্ঞেস করে কেউ আগে থেকে নিয়েছে কি না।** চুপ থাকলে ঠিকানা তার।

এর নাম **SLAAC** (Stateless Address Autoconfiguration)। কোনো খাতা নেই, মেয়াদের হিসাবরক্ষকও নেই। ৬৪ bit-এর এত বড় মাঠে দুজনের একই সংখ্যা বেছে নেওয়ার ভয় নেই বললেই চলে।

(MAC থেকে ঠিকানা বানালে একটি অসুবিধা: আপনি যেখানেই যান, শেষের অর্ধেক একই থাকে, আর website-রা আপনাকে চিনে ফেলে। তাই phone আর laptop আজকাল এলোমেলো সংখ্যা নেয়, আর দিনে দিনে বদলায়। আপনার phone-এ `ff:fe` না দেখলে সেটাই কারণ।)

আর `ip -6 route`-এর শেষ লাইনে gateway দেখুন: `default via fe80::...`। Gateway-র ঠিকানা **link-local**! প্রথমবার দেখলে ভুল মনে হয়। কিন্তু gateway তো একই ঘরের, তাই ঘরের ভেতরের ঠিকানাই যথেষ্ট।

### ARP-ও নেই

MAC খোঁজার কাজটি তাহলে কে করে? **Neighbor Discovery** (NDP), ICMPv6-এর ভেতরেই। দেখুন:

```bash
on counter ip -6 neigh flush all
spy kitchen eth0 "icmp6 and ip6[40] >= 135" on counter ping -6 -c 1 2001:db8:1::1 | grep "who has"
spy router lan "icmp6 and ip6[40] >= 135" on laptop ping -6 -c 1 2001:db8:1::1 | grep -E "who has|tgt is" | head -2
```

```text [নমুনা আউটপুট]
IP6 2001:db8:1::ff:fe00:110 > ff02::1:ff00:1: ICMP6, neighbor solicitation, who has 2001:db8:1::1, length 32
IP6 2001:db8:1::ff:fe00:112 > ff02::1:ff00:1: ICMP6, neighbor solicitation, who has 2001:db8:1::1, length 32
IP6 2001:db8:1::1 > 2001:db8:1::ff:fe00:112: ICMP6, neighbor advertisement, tgt is 2001:db8:1::1, length 32
```

প্রশ্নটি একই রকম, "who has 2001:db8:1::1", আর উত্তর "tgt is"। কিন্তু প্রশ্ন গেছে `ff02::1:ff00:1`-এ, একটি **ছোট দলের** কাছে: যাদের ঠিকানার শেষ ছয়টি অঙ্ক একই। ARP ঘরের সবাইকে থামিয়ে জিজ্ঞেস করত। এখানে প্রশ্নটি রান্নাঘরের তারে এসেছে ঠিকই (আমরা কান পেতে ছিলাম বলে দেখলাম), কিন্তু এমনিতে রান্নাঘরের card খামের ওপর অন্য দলের নাম দেখেই সেটি ফেলে দেয়, কম্পিউটারকে থামায় না।

এর একটি কাজের ফল: **IPv6-এ ICMP আটকালে কিছুই চলে না।** IPv4-এ অনেকে firewall-এ সব ICMP বন্ধ করে দেন, আর মোটামুটি চলে যায়। IPv6-এ তা করলে কেউ কারও MAC-ই পাবে না।

## রহস্যটি ল্যাবে

আগে ভালো অবস্থায় দেখি। `rinacafe.example` নামের এখন দুটি ঠিকানা: `A` (IPv4) আর `AAAA` (IPv6, উচ্চারণ "quad A"):

```bash
on counter dig +short rinacafe.example A
on counter dig +short rinacafe.example AAAA
on counter curl -s -o /dev/null -w "used %{remote_ip}\n" http://rinacafe.example/
```

```text [আউটপুট]
198.51.100.80
2001:db8:80::80
used 2001:db8:80::80
```

দুটিই আছে, আর `curl` বেছে নিয়েছে IPv6। এটি নিয়ম: দুটিই থাকলে সাধারণত **IPv6 আগে**।

এবার ISP-র দিকে একটি ভুল ঘটাই, যা বাস্তবে প্রায়ই হয়: ISP দোকানকে IPv6 দিয়েছে, কিন্তু নিজের রাউটারে ফেরার পথটি লিখতে ভুলে গেছে। তারপর হিসাবের program-টির মতো কয়েক লাইন Python:

```bash
ip -n isp -6 route del 2001:db8:1::/64
```

```python [sale.py]
import socket
import time

start = time.time()
line = socket.create_connection(("rinacafe.example", 80), timeout=5)
print(f"connected to {line.getpeername()[0]} after {time.time() - start:.1f} seconds")
```

```bash
on counter python3 sale.py
on counter curl -s -o /dev/null -w "curl used %{remote_ip} after %{time_total} seconds\n" http://rinacafe.example/
```

```text [নমুনা আউটপুট]
connected to 198.51.100.80 after 5.1 seconds
curl used 198.51.100.80 after 0.261718 seconds
```

হুবহু রাফির দেখা অবস্থা। একই মুহূর্তে, একই কম্পিউটারে, একই website: program-এর লাগছে পাঁচ সেকেন্ড, `curl`-এর এক সেকেন্ডের তিন ভাগের এক ভাগেরও কম। আর দুজনেই শেষে পৌঁছেছে **IPv4** দিয়ে (`198.51.100.80`)। কেন এই তফাত?

- **Python-এর `create_connection`** ঠিকানাগুলো একটির পর একটি চেষ্টা করে। প্রথমে IPv6। সেখানে কেউ "না" বলে না, শুধু নীরবতা। পুরো পাঁচ সেকেন্ড অপেক্ষা করে হাল ছাড়ে, তারপর IPv4, সেটি সঙ্গে সঙ্গে সফল।
- **`curl` আর browser** চালাক। IPv6 শুরু করে মাত্র ২০০ মিলিসেকেন্ডের মতো অপেক্ষা করে, সাড়া না পেলে IPv4-ও **পাশাপাশি** শুরু করে দেয়। যে আগে পৌঁছায়, তাকে নেয়। কৌশলটির নাম সত্যিই **Happy Eyeballs**, কারণ তাতে চোখ খুশি থাকে।

তাই ভাঙা IPv6 এত চতুর: মানুষ browser দিয়ে পরীক্ষা করেন, আর browser ভুলটি লুকিয়ে রাখে। ভোগে শুধু সাধারণ program, script, আর পুরোনো যন্ত্র।

### দুই কমান্ডে প্রমাণ

`curl`-কে জোর করে একটি মাত্র পথ নিতে বলুন:

```bash
on counter curl -4 -sS -m 3 -o /dev/null -w "IPv4: %{http_code}\n" http://rinacafe.example/
on counter curl -6 -sS -m 3 -o /dev/null -w "IPv6: %{http_code}\n" http://rinacafe.example/
on counter traceroute -6 -n -w 1 -q 1 -m 4 rinacafe.example
```

```text [নমুনা আউটপুট]
IPv4: 200
curl: (28) Connection timed out after 3002 milliseconds
IPv6: 000
traceroute to rinacafe.example (2001:db8:80::80), 4 hops max, 80 byte packets
 1  2001:db8:1::1  0.046 ms
 2  *
 3  *
 4  *
```

IPv4 `200`, IPv6 নীরব। `traceroute` বলছে কোথায়: নিজের রাউটার (`2001:db8:1::1`) সাড়া দিয়েছে, তার পরে আর কেউ নয়। তার মানে সমস্যা দোকানের বাইরে। এই তিন লাইন ISP-কে পাঠালে তাঁরা আর বলতে পারবেন না "আমাদের দিক ঠিক আছে, browser-এ তো খুলছে।"

ISP পথটি লিখে দিলে:

```bash
ip -n isp -6 route add 2001:db8:1::/64 via 2001:db8:f::10
on counter python3 sale.py
```

```text [নমুনা আউটপুট]
connected to 2001:db8:80::80 after 0.0 seconds
```

IPv6 দিয়ে, সঙ্গে সঙ্গে।

ISP সারাতে কয়েক দিন নিলে তত দিন কী করবেন? রাউটারে IPv6 বন্ধ রাখতে পারেন। সেটি লজ্জার কিছু নয়: **ভাঙা IPv6-এর চেয়ে IPv6 না থাকা ভালো।** কিন্তু খাতায় তারিখ দিয়ে লিখে রাখুন, পরে আবার চালু করার জন্য।

## সবচেয়ে বড় চমক: ভেতর আর বাইরের দেয়াল নেই

[NAT অধ্যায়ে](./nat) বলেছিলাম, NAT-কে যাঁরা দেয়াল ভাবেন, IPv6-এ তাঁরা খালি মাঠে। দেখুন। রান্নাঘরে একটি পরীক্ষার server চালাই, আর **বাইরে** থেকে, website-এর যন্ত্র থেকে, তাকে ডাকি:

```bash
on kitchen python3 -m http.server 8000 --bind :: > /dev/null 2>&1 &
sleep 0.7
inside=$(ip -n kitchen -6 -br addr show scope global | tr -s ' ' | cut -d' ' -f3 | cut -d/ -f1)
echo "kitchen is $inside"
on web curl -sS -m 3 -o /dev/null -w "from the internet, IPv6: %{http_code}\n" "http://[$inside]:8000/"
on web curl -sS -m 3 -o /dev/null -w "from the internet, IPv4: %{http_code}\n" http://203.0.113.10:8000/
```

```text [নমুনা আউটপুট]
kitchen is 2001:db8:1::ff:fe00:111
from the internet, IPv6: 200
curl: (7) Failed to connect to 203.0.113.10 port 8000 after 20 ms: Could not connect to server
from the internet, IPv4: 000
```

IPv4-এ কেউ ঢুকতে পারেনি। IPv6-এ সোজা রান্নাঘর, `200`। কোনো port forward লাগেনি, কেরানিও নেই। চট্টগ্রামের camera-র জন্য এটি সুখবর, আর printer-এর জন্য দুঃসংবাদ।

এটি IPv6-এর দোষ নয়। Internet শুরুতে এমনই হওয়ার কথা ছিল: যে কেউ যে কাউকে ডাকতে পারে। শুধু পাহারার কাজটি যে **firewall**-এর, NAT-এর নয়, সেটি এখন স্পষ্ট। দুটি নিয়মেই পুরোনো নিরাপত্তা ফিরে আসে: "ভেতর থেকে শুরু আলাপের উত্তর ঢুকতে দাও, বাইরে থেকে শুরু কিছু ঢুকতে দিও না":

```bash
on router nft -f - <<'RULES'
table ip6 guard {
  chain through {
    type filter hook forward priority filter
    iifname "wan" ct state established,related accept
    iifname "wan" meta l4proto ipv6-icmp accept
    iifname "wan" drop
  }
}
RULES
on web curl -sS -m 3 -o /dev/null -w "from the internet: %{http_code}\n" "http://[$inside]:8000/"
on kitchen curl -s -o /dev/null -w "kitchen going out: %{http_code}\n" http://rinacafe.example/
```

```text [নমুনা আউটপুট]
curl: (28) Connection timed out after 3002 milliseconds
from the internet: 000
kitchen going out: 200
```

বাইরে থেকে আর ঢোকা যাচ্ছে না, ভেতর থেকে বেরোনো ঠিক আছে। মাঝের লাইনটি ICMPv6-এর জন্য, একটু আগে দেখেছেন কেন। বেশির ভাগ বাসার রাউটার IPv6-এর জন্য এমন একটি নিয়ম আগে থেকেই রাখে। কিন্তু "বেশির ভাগ" আর "আমারটি" এক কথা নয়। IPv6 চালু হলে বাইরে থেকে একবার পরীক্ষা করুন।

## Programmer-এর ফাঁদ: `localhost` কোনজন?

[IPv4 অধ্যায়ের](./ipv4) `127.0.0.1`-এর ফাঁদটির IPv6 সংস্করণ আছে, আর Node.js বা Docker নিয়ে যাঁরা কাজ করেন তাঁরা প্রায়ই পড়েন:

```bash
on counter python3 -m http.server 3000 --bind 127.0.0.1 > /dev/null 2>&1 &
sleep 0.7
on counter curl -sS -o /dev/null -w "127.0.0.1 -> %{http_code}\n" http://127.0.0.1:3000/
on counter curl -sS -o /dev/null -w "::1       -> %{http_code}\n" "http://[::1]:3000/"
```

```text [নমুনা আউটপুট]
127.0.0.1 -> 200
curl: (7) Failed to connect to ::1 port 3000 after 0 ms: Could not connect to server
::1       -> 000
```

`localhost` নামটির মানে দুটিই হতে পারে: `127.0.0.1` অথবা `::1`। আপনার server একটিতে শুনছে, আর যে program ডাকছে সে অন্যটিতে গেলে উত্তর `Could not connect`, অথচ "server তো চলছে"। Node.js-এর ১৭ সংস্করণ থেকে `localhost` লিখলে অনেক কম্পিউটারে `::1` আগে আসে। তখন error-এ লেখা থাকে `ECONNREFUSED ::1:3000`। ওই `::1`-টুকুই পুরো রহস্যের উত্তর। হয় দুই জায়গায় `127.0.0.1` লিখুন, নয় server-কে `::`-এ শোনান।

## তাহলে IPv4 কি মরে গেছে?

না, আর তাড়াতাড়ি মরবেও না। দুটি অনেক বছর পাশাপাশি চলবে। Google জানায়, তাদের ব্যবহারকারীদের প্রায় অর্ধেক এখন IPv6 দিয়ে আসেন, তবে দেশ আর ISP ভেদে তফাত অনেক। আপনার করণীয় ছোট:

- **নিজের website:** `A` আর `AAAA` দুটিই দিন, আর **দুটিই** পাহারায় রাখুন। শুধু IPv4 পরীক্ষা করলে ভাঙা IPv6 মাসের পর মাস চোখে পড়বে না।
- **Code:** ঠিকানা রাখার ঘর ১৫ অক্ষরের বানাবেন না (IPv6 লাগে ৩৯, কখনো ৪৫)। আর `:` ধরে ভেঙে ঠিকানা ও port আলাদা করবেন না।
- **"এক IP থেকে বেশি অনুরোধ" আটকাতে:** IPv6-এ একজনের হাতে পুরো `/64`। একটি ঠিকানা আটকালে তিনি পরেরটি নেবেন। আটকান `/64` ধরে।

## বলুন তো?

(ক) `2001:db8::1::5` ঠিকানাটিতে কী ভুল?
(খ) `fe80::1`-এ `ping` দিলে Linux বলে `Invalid argument`-এর মতো কিছু, অথচ ঠিকানাটি ঠিক। কী দরকার?
(গ) একটি phone-এর IPv6 ঠিকানা শুধু `fe80::` দিয়ে শুরু, আর কোনোটি নেই। এর মানে কী?

::: details উত্তর দেখুন
**(ক)** `::` দুবার। কোনটিতে কয়টি শূন্য বোঝার উপায় নেই, তাই নিষেধ।

**(খ)** কোন card? প্রতিটি card-এর ঘরেই একটি `fe80::1` থাকতে পারে। বলে দিতে হয়: `ping fe80::1%eth0`।

**(গ)** Link-local ঠিকানা সবাই নিজে বানায়, তাই এটি থাকা মানে শুধু card চালু। Global ঠিকানা নেই মানে রাউটারের ঘোষণা (RA) আসেনি: রাউটারে IPv6 নেই বা কেউ মাঝপথে RA আটকেছে। IPv4-এর `169.254` দেখার মতো, তবে এখানে এটি একা কোনো ভুল নয়, IPv4 থাকলে phone দিব্যি চলবে।
:::

## সাধারণ ভুল

**১. শুধু IPv4-এর firewall লেখা।** Server-এ `iptables` দিয়ে সব বন্ধ, অথচ `ip6tables` খালি, আর database IPv6-এ সবার জন্য খোলা। দুটি আলাদা খাতা, দুটিতেই লিখুন (বা `nft`-এর `inet` table, যা দুটিকেই ধরে)।

**২. IPv6 ঘরকে `/64`-এর চেয়ে ছোট করা।** "এত ঠিকানা নষ্ট হবে!" ভেবে `/120` দিলেন, আর SLAAC কাজ করা বন্ধ করল। এখানে কৃপণতা দরকার নেই।

**৩. Browser দিয়ে IPv6 পরীক্ষা করা।** Browser ভাঙা IPv6 লুকিয়ে রাখে। `curl -6` দিয়ে করুন।

## পাঁচ লাইনে সারাংশ

1. IPv6 ঠিকানা ১২৮ bit, আট ভাগে hex-এ লেখা; সামনের শূন্য বাদ, আর একবার `::`।
2. প্রায় সব ঘর `/64`; যন্ত্র রাউটারের ঘোষণা শুনে বাকি অর্ধেক নিজে বানায় (SLAAC)।
3. ARP আর broadcast নেই, আছে ICMPv6 দিয়ে Neighbor Discovery। তাই ICMPv6 পুরো আটকাবেন না।
4. ভাঙা IPv6-এ browser চলে, সাধারণ program থমকায়। `curl -4` আর `curl -6` মিলিয়ে ধরুন।
5. সাধারণত NAT নেই, তাই প্রতিটি যন্ত্র বাইরে থেকে ডাকা যায়। পাহারা দেয় firewall।

## নিজেকে যাচাই করুন

**১. এই অধ্যায়ের ঘটনায় server-এর log-এ কোনো দেরি দেখা যায়নি কেন?**

::: details উত্তর
IPv6-এর চেষ্টাগুলো কখনো আলাপ হয়ে ওঠেনি, তাই website-এর log-এ কিছু লেখা হয়নি। Program যখন IPv4 দিয়ে পৌঁছাল, তখন থেকে log-এর ঘড়ি শুরু, আর সেটুকু দ্রুতই ছিল। দেরি হয়েছে **পৌঁছানোর আগে**। এমন দেরি শুধু যিনি ডাকছেন তাঁর দিক থেকেই মাপা যায়।
:::

**২. অফিসের একজন বললেন, "আমরা IPv6 ব্যবহার করি না, তাই এর নিরাপত্তা নিয়ে ভাবার দরকার নেই।" কী বলবেন?**

::: details উত্তর
Windows, Mac, Linux আর phone-এ IPv6 আগে থেকেই চালু, আর প্রতিটি card-এ `fe80::` আছে। ঘরের ভেতরে কেউ মিথ্যা Router Advertisement পাঠালে সবাই সঙ্গে সঙ্গে তাকে gateway মেনে নেবে, ঠিক [মামার রাউটারের](./dhcp-basics) মতো। "ব্যবহার করি না" মানে "কেউ দেখছে না"। হয় ঠিকমতো চালান, নয় switch-এ RA Guard দিয়ে আটকান।
:::

## হাতে-কলমে

নিজের একটি ছোট Happy Eyeballs লিখুন: একটি নামের সব ঠিকানা বের করুন, প্রথমটিতে চেষ্টা শুরু করুন, আর ০.২ সেকেন্ডে সাড়া না এলে পরেরটিও শুরু করুন। যে আগে জোড়া লাগে সে জেতে। তারপর ভাঙা IPv6-এ `sale.py`-র সাথে তুলনা করুন।

ইঙ্গিত: `concurrent.futures`-এর `wait(..., timeout=0.2, return_when=FIRST_COMPLETED)`।

::: details সমাধান
```python [happy.py]
import os
import socket
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait


def knock(address):
    line = socket.socket(address[0], socket.SOCK_STREAM)
    line.settimeout(5)
    line.connect(address[4])
    return line


def connect(name, port):
    addresses = socket.getaddrinfo(name, port, type=socket.SOCK_STREAM)
    pool, trying = ThreadPoolExecutor(), set()
    while addresses or trying:
        if addresses:
            address = addresses.pop(0)
            print("  trying", address[4][0])
            trying.add(pool.submit(knock, address))
        done, trying = wait(trying, timeout=0.2 if addresses else 5, return_when=FIRST_COMPLETED)
        for attempt in done:
            if not attempt.exception():
                return attempt.result()
    raise OSError("nobody answered")


start = time.time()
line = connect("rinacafe.example", 80)
print(f"connected to {line.getpeername()[0]}, slow: {time.time() - start > 1}", flush=True)
os._exit(0)  # do not wait for the attempt that lost
```

```bash
on counter python3 happy.py
ip -n isp -6 route del 2001:db8:1::/64
on counter python3 happy.py
```

```text [আউটপুট]
  trying 2001:db8:80::80
connected to 2001:db8:80::80, slow: False
  trying 2001:db8:80::80
  trying 198.51.100.80
connected to 198.51.100.80, slow: False
```

প্রথমবার IPv6 ঠিক, তাই এক চেষ্টাতেই শেষ, IPv4-কে ডাকতেই হয়নি। দ্বিতীয়বার IPv6 নীরব, ০.২ সেকেন্ড পরে IPv4 শুরু হয়েছে আর জিতেছে, পাঁচ সেকেন্ডের বদলে চোখের পলকে।

বাস্তবে নিজে লিখবেন না। Python-এর `asyncio.open_connection(..., happy_eyeballs_delay=0.25)`, Go-র `net.Dial` আর Node.js-এর ২০ সংস্করণ থেকে `net.connect` এটি নিজেই পারে। কিন্তু এখন জানেন ভেতরে কী হয়, আর কোন program-এর এটি নেই তা সন্দেহ করতে পারবেন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `2001:0db8:0000:0000:0a00:0000:0000:0001` সবচেয়ে ছোট করে লিখুন।
- DHCP ছাড়াই কাউন্টার ঠিকানা পেল কীভাবে, তিন ধাপে?
- একই site browser-এ দ্রুত, program-এ পাঁচ সেকেন্ড। দুজনের আচরণে তফাত কোথায়?
- NAT না থাকায় কোন সুবিধা এল, আর কোন কাজটি এখন firewall-কে করতেই হবে?
