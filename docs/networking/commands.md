# ৮. তদন্তের যন্ত্রপাতি: ping থেকে tcpdump

> **এই অধ্যায় শেষে পারবেন:** আটটি কমান্ড দিয়ে যেকোনো network সমস্যার **প্রমাণ** জোগাড় করতে, আর এমনভাবে ISP বা server-এর মানুষকে জানাতে যে তাঁরা আর "আমাদের দিকে সব ঠিক" বলতে না পারেন।
>
> **আগে জানা দরকার:** [OSI model](./osi-model), [IPv4](./ipv4)

## ঘটনাটি: রাত নয়টার ভূত

করিমের দোকান থেকে নালিশ: প্রতি রাতে নয়টা থেকে এগারোটা, রিনার সাথে video call কেটে কেটে যায়। দিনে একদম ঠিক। করিম এর মধ্যে ISP-কে সাতবার ফোন করেছেন। কথাবার্তা প্রতিবার এক:

"ভাই, নেট খারাপ।"
"আমাদের দিকে সব ঠিক আছে। রাউটার বন্ধ করে চালু করেন।"

অষ্টমবার ফোন করলেন তুহিন। কথা শেষ হলো দুই মিনিটে, আর পরদিন ISP তাদের একটি যন্ত্র বদলে দিল। তুহিন কী বলেছিলেন? "নেট খারাপ" নয়। তিনি বলেছিলেন:

> "রাত ৯টা ১০ থেকে ৯টা ৪০ পর্যন্ত মেপেছি, আপনাদের দ্বিতীয় যন্ত্রটির পর থেকে শেষ পর্যন্ত ১৫% packet হারায়। একই মাপ দুপুরে ০%। আমার রাউটার পর্যন্ত সব সময় ০%। দুটি মাপই পাঠিয়ে দিয়েছি।"

প্রথম কথাটি একটি **অনুভূতি**, দ্বিতীয়টি **প্রমাণ**। অনুভূতির সাথে তর্ক করা যায়, প্রমাণের সাথে যায় না। এই অধ্যায়ে আমরা প্রমাণ জোগাড়ের যন্ত্রগুলো একে একে হাতে নেব। কয়েকটি আগেই দেখেছেন, এবার জানবেন ভেতরে কী হয়, আর কোনটির কথা কতটুকু বিশ্বাস করা যায়।

```bash
lab shop > /dev/null
```

## ১. `ip`: আগে নিজেকে দেখুন

তদন্তের শুরু সব সময় নিজের যন্ত্রে। তিনটি কমান্ড, তিনটি প্রশ্ন:

```bash
on counter ip -br link       # is the card alive?
on counter ip -br addr       # what is my address?
on counter ip route          # which way out?
```

```text [আউটপুট]
lo               UNKNOWN        00:00:00:00:00:00 <LOOPBACK,UP,LOWER_UP>
eth0@if3         UP             02:00:00:00:01:10 <BROADCAST,MULTICAST,UP,LOWER_UP>
lo               UNKNOWN        127.0.0.1/8
eth0@if3         UP             192.168.1.10/24
default via 192.168.1.1 dev eth0
192.168.1.0/24 dev eth0 proto kernel scope link src 192.168.1.10
```

(`-br` মানে brief, ছোট করে।) প্রথম দুই লাইনে card-গুলোর অবস্থা। `lo` হলো ভেতরের card, "আমি নিজে", সব যন্ত্রেই থাকে। আমাদের দরকার `eth0`, সেটি `UP`। তারপর ঠিকানা, `192.168.1.10/24`। শেষ দুই লাইন হলো পথের তালিকা:

- `default via 192.168.1.1`: অচেনা সব গন্তব্যের জন্য রাউটারের হাতে দাও।
- `192.168.1.0/24 dev eth0`: এই পাড়ার সবাইকে সরাসরি।

`default` লাইনটি না থাকলে internet নেই। ঠিকানা `169.254` দিয়ে শুরু হলে DHCP সাড়া দেয়নি। এক মিনিটে দুটি বড় সন্দেহ বাদ।

## ২. `ping`: আছেন? কত দূরে? কতবার হারান?

`ping`-এর উত্তর আমরা পড়তে শিখেছি। এখানে তিনটি অভ্যাস যোগ করুন:

**ক্রমে ডাকুন, কাছ থেকে দূরে।** রাউটার, তারপর বাইরের একটি ঠিকানা, তারপর গন্তব্য। কোথায় প্রথম খারাপ হলো, সেটিই তথ্য।

**বেশি করে ডাকুন।** চারবার ডেকে ৫% packet loss ধরা যায় না। অন্তত ৫০ বা ১০০ বার।

**গড় নয়, ওঠানামা দেখুন।**

```bash
on counter ping -c 1 198.51.100.80 > /dev/null   # let everybody meet first
on counter ping -i 0.2 -c 25 198.51.100.80 | tail -2
on isp tc qdisc replace dev shop root netem delay 40ms 35ms
on counter ping -i 0.2 -c 25 198.51.100.80 | tail -2
on isp tc qdisc replace dev shop root netem delay 10ms
```

```text [নমুনা আউটপুট]
25 packets transmitted, 25 received, 0% packet loss, time 4810ms
rtt min/avg/max/mdev = 20.107/20.152/20.197/0.019 ms
25 packets transmitted, 25 received, 0% packet loss, time 4812ms
rtt min/avg/max/mdev = 15.362/47.283/84.347/19.154 ms
```

শেষ লাইনে চারটি সংখ্যা: সবচেয়ে কম, গড়, সবচেয়ে বেশি, আর `mdev`, মানে সাধারণত কতটা এদিক-ওদিক হয়। প্রথম মাপে `mdev` এক ms-এরও কম: নিখুঁত স্থির লাইন। দ্বিতীয়টিতে কোনো packet হারায়নি, গড়ও ভয়ংকর কিছু নয়, কিন্তু `mdev` অনেক। এই ওঠানামার নাম **jitter**। কথা বলার সময় এক শব্দ আসে ২০ ms পরে, পরেরটি ৮০ ms পরে, আর কথা ভাঙা ভাঙা শোনায়। Web পাতার কিছু আসে-যায় না, কিন্তু call-এর জন্য jitter বিষ।

## ৩. `traceroute` আর `mtr`: পথে কে কে আছে

গন্তব্য ২০ ms দূরে, কিন্তু মাঝে কারা? জানার কৌশলটি বুদ্ধিতে ভরা। মনে আছে, প্রতিটি packet-এর গায়ে একটি গোনা থাকে, **TTL**? প্রতিটি রাউটার সেখান থেকে এক কমায়, আর শূন্য হলে packet ফেলে দিয়ে পাঠানোর মানুষকে জানায়, "আপনার packet আমার কাছে এসে মারা গেছে"। এটি বানানো হয়েছিল যেন পথ হারানো packet চিরকাল ঘুরতে না থাকে।

এখন কেউ যদি **ইচ্ছা করে** TTL ১ দিয়ে পাঠায়? প্রথম রাউটারেই মারা যাবে, আর প্রথম রাউটার নিজের নাম জানিয়ে দেবে! ২ দিলে দ্বিতীয়টি। নিজে হাতে করি:

```bash
for ttl in 1 2 3; do
  echo "ttl $ttl: $(on counter ping -c 1 -t $ttl 198.51.100.80 | grep -iE '^(from|64)')"
done
```

```text [নমুনা আউটপুট]
ttl 1: From 192.168.1.1 icmp_seq=1 Time to live exceeded
ttl 2: From 203.0.113.1 icmp_seq=1 Time to live exceeded
ttl 3: 64 bytes from 198.51.100.80: icmp_seq=1 ttl=62 time=20.1 ms
```

প্রথমে দোকানের রাউটার, তারপর ISP, তারপর নিজে গন্তব্য। আপনি এইমাত্র হাতে `traceroute` চালালেন। তৈরি যন্ত্রটি একই কাজ নিজে নিজে করে:

```bash
on counter traceroute -n 198.51.100.80
```

```text [নমুনা আউটপুট]
traceroute to 198.51.100.80 (198.51.100.80), 30 hops max, 60 byte packets
 1  192.168.1.1  0.041 ms  0.012 ms  0.020 ms
 2  203.0.113.1  10.036 ms  10.017 ms  10.015 ms
 3  198.51.100.80  20.045 ms  20.048 ms  20.048 ms
```

প্রতি ধাপে তিনবার করে মাপে, তাই তিনটি সময়। কোথায় দেরি ঢুকল তা দেখতে পাশাপাশি দুই ধাপের তফাত দেখুন: রাউটার পর্যন্ত প্রায় শূন্য, ISP-তে গিয়ে ১০, শেষে ২০। বাস্তবে পথে তারকাচিহ্ন (`* * *`) দেখবেন অনেক। তার মানে "এই যন্ত্রটি আমার প্রশ্নের উত্তর দেয় না", পথ ভাঙা নয়, **যদি** পরের ধাপগুলো ঠিক আসে।

`traceroute` একবারের ছবি। `mtr` হলো ভিডিও: বারবার মেপে প্রতি ধাপে কত হারায় তা গোনে। রাত নয়টার ভূতের জন্য এটিই ঠিক যন্ত্র। আগে সুস্থ লাইনে চালাই:

```bash
on counter mtr -n -r -c 50 -i 0.2 198.51.100.80 | tail -3
```

```text [নমুনা আউটপুট]
  1.|-- 192.168.1.1               78.0%    50    0.1   0.1   0.1   0.1   0.0
  2.|-- 203.0.113.1               78.0%    50   10.1  10.1  10.1  10.2   0.0
  3.|-- 198.51.100.80              0.0%    50   20.2  20.2  20.1  20.6   0.1
```

থামুন! প্রথম দুটি ধাপে অর্ধেকের বেশি packet loss! দোকানের রাউটার কি নষ্ট?

না। আর এটিই `mtr` নিয়ে সবচেয়ে বেশি করা ভুল। **শেষ লাইনটি** দেখুন: `0.0%`। শেষ পর্যন্ত যদি প্রতিটি packet পৌঁছায়, তাহলে সব packet-ই প্রথম দুই রাউটার পার হয়েছে। রাউটার সেগুলো ঠিকই বয়ে নিয়েছে, শুধু "আমার কাছে মারা গেছে" চিঠিটি প্রতিবার লেখেনি। চিঠি লেখা তার কাছে গৌণ কাজ, আর বেশি চাইলে সে ইচ্ছা করে কম লেখে (**rate limiting**)।

তাই নিয়ম: **মাঝখানের loss গোনায় ধরবেন না, যদি না সেটি শেষ পর্যন্ত চলতে থাকে।** এবার সত্যিকারের অসুস্থ লাইন:

```bash
on isp tc qdisc replace dev shop root netem delay 10ms loss 15%
on counter mtr -n -r -c 50 -i 0.2 198.51.100.80 | tail -3
on counter ping -i 0.2 -c 50 192.168.1.1 | grep -oE '[0-9.]+% packet loss'
on isp tc qdisc replace dev shop root netem delay 10ms
```

```text [নমুনা আউটপুট]
  1.|-- 192.168.1.1               70.0%    50    0.1   0.1   0.1   0.1   0.0
  2.|-- 203.0.113.1               78.0%    50   10.1  10.1  10.1  10.2   0.0
  3.|-- 198.51.100.80             12.0%    50   20.2  20.2  20.1  20.2   0.0
0% packet loss
```

এবার শেষ লাইনেও loss। আর নিজের রাউটারে আলাদা করে ৫০ বার ডেকে শূন্য, মানে দোকানের ভেতরের অংশ নির্দোষ। দুটি মিলিয়ে সিদ্ধান্ত: ক্ষতিটি রাউটারের **ওপারে**। তুহিনের ফোনের কথাগুলো ঠিক এখান থেকেই এসেছিল।

::: tip সময়টিও প্রমাণের অংশ
একটি মাপ শুধু বলে "এখন খারাপ"। ISP-কে চাপ দেয় তুলনা: ভালো সময়ের আর খারাপ সময়ের মাপ পাশাপাশি। প্রতি দশ মিনিটে একবার মেপে সময়সহ file-এ রাখার এক লাইনের ব্যবস্থা: `*/10 * * * * (date; mtr -n -r -c 60 8.8.8.8) >> /var/log/line.txt` (cron-এ)।
:::

## ৪. `dig`: নামের খবর

"নাম চলে কি না", আর "কে কী উত্তর দিচ্ছে":

```bash
on counter dig rinacafe.example | grep -vE '^;?$|EDNS|OPT|global|Got|<<>>'
```

```text [নমুনা আউটপুট]
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 16971
;; flags: qr aa rd ra; QUERY: 1, ANSWER: 1, AUTHORITY: 0, ADDITIONAL: 1
;; QUESTION SECTION:
;rinacafe.example.                IN        A
;; ANSWER SECTION:
rinacafe.example.        300        IN        A        198.51.100.80
;; Query time: 31 msec
;; SERVER: 198.51.100.53#53(198.51.100.53) (UDP)
;; WHEN: Tue Dec 29 06:22:46 UTC 2026
;; MSG SIZE  rcvd: 61
```

তিনটি জায়গা দেখবেন। `status: NOERROR` মানে নামটি আছে। (`NXDOMAIN` মানে এমন নাম পৃথিবীতে নেই, আর `SERVFAIL` মানে DNS server নিজেই উত্তর বের করতে পারেনি।) `ANSWER SECTION`-এ আসল উত্তর, আর মাঝের `300` মানে এই উত্তর ৩০০ সেকেন্ড মনে রাখা যাবে। শেষে `SERVER`: কে উত্তরটি দিল। কেউ "আমার কাছে পুরোনো website আসছে" বললে এই লাইনটিই আগে মেলাবেন, কারণ দুজন হয়তো দুই আলাদা server-কে জিজ্ঞেস করছেন।

নির্দিষ্ট কাউকে জিজ্ঞেস করতে `dig @8.8.8.8 নাম`। আপনার DNS আর তার উত্তর আলাদা হলে রহস্য অর্ধেক শেষ।

## ৫. `nc`: দরজায় টোকা

`ping` বলে যন্ত্র আছে কি না, `nc -zv` বলে **দরজা** খোলা কি না। `-z` মানে শুধু টোকা, কথা নয়।

```bash
on counter nc -zv -w 2 198.51.100.80 443
on counter nc -zv -w 2 198.51.100.80 5432
```

```text [আউটপুট]
Connection to 198.51.100.80 443 port [tcp/https] succeeded!
nc: connect to 198.51.100.80 port 5432 (tcp) failed: Connection refused
```

দ্বিতীয়টিতে `refused`: যন্ত্র আছে, কিন্তু ৫৪৩২ (PostgreSQL) দরজায় কেউ শুনছে না। আর চুপচাপ `timed out` হলে মাঝে firewall। আপনার app database-এ ঢুকতে পারছে না? **App-এর যন্ত্র থেকে** এই টোকাটি দিন, নিজের laptop থেকে নয়। দুই যন্ত্রের জন্য firewall-এর নিয়ম আলাদা হতে পারে।

## ৬. `ss`: আমার নিজের দরজাগুলো

এবার ওপারে, server-এর ভেতরে দাঁড়িয়ে: কোন কোন দরজা খোলা, আর কে খুলেছে?

```bash
on web ss -tlnp
```

```text [নমুনা আউটপুট]
State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
LISTEN 0      511          0.0.0.0:443       0.0.0.0:*    users:(("nginx",pid=134,fd=6))
LISTEN 0      511          0.0.0.0:80        0.0.0.0:*    users:(("nginx",pid=134,fd=5))
```

অক্ষরগুলো এভাবে মনে রাখুন: `t` = TCP, `l` = listening (কান পেতে আছে), `n` = নম্বর দেখাও, নাম নয়, `p` = কোন program। দেখার জায়গা দুটি: `Local Address`-এ `0.0.0.0` (সবার জন্য) নাকি `127.0.0.1` (শুধু ভেতরে), আর শেষে program-এর নাম।

"Port already in use" বা "address already in use" দেখলে এই কমান্ডটিই বলে দেয় কে দরজাটি দখল করে আছে। আর নিজের server-এ মাসে একবার এটি চালিয়ে তালিকাটি পড়ুন। এমন কিছু খোলা থাকলে যা আপনি চেনেন না, সেটি জানা দরকার।

`l` বাদ দিলে চলমান আলাপ দেখায়:

```bash
on counter bash -c 'exec 3<>/dev/tcp/198.51.100.80/80; ss -tn'
```

```text [নমুনা আউটপুট]
State Recv-Q Send-Q Local Address:Port   Peer Address:Port
ESTAB 0      0       192.168.1.10:35900 198.51.100.80:80
```

`ESTAB` মানে লাইন খোলা, দুই পাশের ঠিকানা আর port-সহ। এই চারটি সংখ্যা মিলেই একটি আলাপের পরিচয়।

## ৭. `curl`: পুরো কথাবার্তা

`curl -v` আর `curl -w` আমরা [অধ্যায় ২](./one-click)-এ চালিয়েছি। তদন্তের জন্য আরও দুটি কৌশল জরুরি:

```bash
on counter curl -sI http://rinacafe.example/order | head -2
on counter curl -s --resolve rinacafe.example:80:198.51.100.80 http://rinacafe.example/menu.json
```

```text [নমুনা আউটপুট]
HTTP/1.1 404 Not Found
Server: nginx/1.26.3
{"tea": 20, "coffee": 60, "cake": 45}
```

`-I` শুধু উত্তরের মাথাটুকু আনে, পাতার নম্বর এক পলকে দেখা যায়। আর `--resolve` বলে, "এই নামের জন্য DNS-কে জিজ্ঞেস কোরো না, এই ঠিকানায় যাও"। নতুন server তৈরি, কিন্তু DNS এখনো পুরোনোটি দেখাচ্ছে? এভাবে আগেই নতুনটি আসল নামে পরীক্ষা করে নিন, কোনো ক্রেতা টের পাওয়ার আগে।

## ৮. `tcpdump`: শেষ সত্য

সব যন্ত্র একটি করে মতামত দেয়। `tcpdump` মতামত দেয় না, তারে যা গেছে হুবহু তাই দেখায়। "আমরা packet পাঠিয়েছি" আর "আমরা পাইনি"-র ঝগড়া এখানে শেষ হয়।

`spy`-এর ভেতরে এতদিন এটিই চলত। এবার নিজে চালাই। সাধারণত দুটি জানালা লাগে: একটিতে `tcpdump` কান পেতে থাকে, আরেকটিতে আপনি কাজটি করেন। দ্বিতীয় জানালা খুলতে নিজের কম্পিউটারের আরেকটি terminal-এ লিখুন `docker exec -it netlab bash`, তারপর:

```bash [জানালা ২]
on router tcpdump -n -l -i lan "host 192.168.1.10 and icmp"
```

```bash
on counter ping -c 2 198.51.100.80 | grep -o '[0-9]*% packet loss'
on laptop ping -c 2 198.51.100.80 | grep -o '[0-9]*% packet loss'
```

(`-n` মানে নামের বদলে নম্বর, `-i lan` মানে রাউটারের কোন card-এ, আর `-l` মানে জমিয়ে না রেখে প্রতিটি লাইন সঙ্গে সঙ্গে দেখাও।)

```text [আউটপুট]
0% packet loss
0% packet loss
```

```text [জানালা ২-এর নমুনা আউটপুট]
tcpdump: verbose output suppressed, use -v[v]... for full protocol decode
listening on lan, link-type EN10MB (Ethernet), snapshot length 262144 bytes
06:22:48.826440 IP 192.168.1.10 > 198.51.100.80: ICMP echo request, id 199, seq 1, length 64
06:22:48.846540 IP 198.51.100.80 > 192.168.1.10: ICMP echo reply, id 199, seq 1, length 64
06:22:49.827057 IP 192.168.1.10 > 198.51.100.80: ICMP echo request, id 199, seq 2, length 64
06:22:49.847154 IP 198.51.100.80 > 192.168.1.10: ICMP echo reply, id 199, seq 2, length 64
```

দুজনেই ডেকেছে, কিন্তু জানালা ২-এ শুধু কাউন্টারের (`.10`) packet। কারণ উদ্ধৃতির ভেতরের কথাটি একটি **filter**: "যেখানে `192.168.1.10` আছে, **আর** ধরন ICMP"। Filter ছাড়া ব্যস্ত server-এ প্রতি সেকেন্ডে হাজার লাইন আসবে, কিছুই বুঝবেন না। কয়েকটি দরকারি filter:

| filter | মানে |
| --- | --- |
| `host 192.168.1.10` | এই যন্ত্র থেকে বা এই যন্ত্রে |
| `port 443` | এই দরজা দিয়ে |
| `tcp and dst port 80` | শুধু ৮০-তে যা **যাচ্ছে** |
| `not port 22` | নিজের SSH বাদে (দূর থেকে ঢুকলে জরুরি) |
| `arp` | কে কাকে ঘরে খুঁজছে |

থামাতে `Ctrl+C`। পরে আরাম করে দেখতে বা কাউকে পাঠাতে `-w case.pcap` দিয়ে file-এ রাখুন, আর **Wireshark** নামের ছবিওয়ালা program-এ খুলুন।

### একটি ঝগড়া মেটানো

Programmer বলছেন, "আমার app web server-এর ৮০৮০ দরজায় ডাকে, উত্তর আসে না। Network-এর দোষ।" Network-এর মানুষ বলছেন, "আমাদের কিছুই আটকানো নেই।" দুই পাশে কান পেতে দেখি:

```bash
on web nft -f - <<'RULES'
table ip guard {
  chain in {
    type filter hook input priority 0
    tcp dport 8080 drop
  }
}
RULES
spy counter eth0 "-q tcp port 8080" on counter nc -zv -w 2 198.51.100.80 8080
spy web eth0 "-q tcp port 8080" on counter nc -zv -w 2 198.51.100.80 8080
on web nft delete table ip guard
```

```text [নমুনা আউটপুট]
nc: connect to 198.51.100.80 port 8080 (tcp) timed out: Operation now in progress
--- counter:eth0 ---
IP 192.168.1.10.57166 > 198.51.100.80.8080: tcp 0
IP 192.168.1.10.57166 > 198.51.100.80.8080: tcp 0
nc: connect to 198.51.100.80 port 8080 (tcp) timed out: Operation now in progress
--- web:eth0 ---
IP 203.0.113.10.57182 > 198.51.100.80.8080: tcp 0
IP 203.0.113.10.57182 > 198.51.100.80.8080: tcp 0
```

প্রথম অংশে: কাউন্টার ডাক পাঠিয়েছে, উত্তর না পেয়ে এক সেকেন্ড পরে **আবার** পাঠিয়েছে (TCP হাল ছাড়ে না)। দ্বিতীয় অংশে: সেই ডাক web server-এর card পর্যন্ত **পৌঁছেছে**, কিন্তু server কোনো উত্তর দেয়নি, "না"-ও বলেনি। তাহলে মাঝের network নির্দোষ। App-ও নির্দোষ। দোষ server-এর নিজের firewall-এর। দুজনেই নিজের জায়গায় ঠিক ছিলেন, আর প্রমাণ দেখাতে লাগল দুই মিনিট।

(খেয়াল করুন, firewall আটকানোর **আগেই** `tcpdump` packet দেখে ফেলে। তাই "tcpdump-এ এসেছে" মানে "program পেয়েছে" নয়।)

## ৯. `nmap`: কে কে আছে, কোন দরজা খোলা

নিজের দোকানে মোট কয়টি যন্ত্র? অচেনা কেউ Wi-Fi-তে বসে নেই তো?

```bash
on laptop nmap -sn -n 192.168.1.0/24 | grep -E 'report|done'
on laptop nmap -n -F 198.51.100.80 | grep -E 'open|closed'
```

```text [নমুনা আউটপুট]
Nmap scan report for 192.168.1.1
Nmap scan report for 192.168.1.10
Nmap scan report for 192.168.1.11
Nmap scan report for 192.168.1.12
Nmap done: 256 IP addresses (4 hosts up) scanned in 1.97 seconds
Not shown: 98 closed tcp ports (reset)
80/tcp  open  http
443/tcp open  https
```

::: danger শুধু নিজের জিনিসে
`nmap` অন্যের network-এ চালানো মানে অচেনা পাড়ায় সব বাড়ির দরজা টেনে টেনে দেখা। অনেক জায়গায় এটি আইনত অপরাধ, আর অফিসেও লিখিত অনুমতি ছাড়া চালানো চাকরির ঝুঁকি। শুধু নিজের network আর এই ল্যাবে।
:::

## Windows আর Mac-এ

ধারণা একই, নাম একটু আলাদা:

| কাজ | Linux | Windows | Mac |
| --- | --- | --- | --- |
| আমার ঠিকানা | `ip addr` | `ipconfig /all` | `ifconfig` |
| পথের তালিকা | `ip route` | `route print` | `netstat -rn` |
| চেনা মুখের তালিকা | `ip neigh` | `arp -a` | `arp -a` |
| পথের ধাপ | `traceroute` | `tracert` | `traceroute` |
| নামের খবর | `dig` | `nslookup` | `dig` |
| দরজায় টোকা | `nc -zv` | `Test-NetConnection নাম -Port 443` (PowerShell) | `nc -zv` |
| খোলা দরজা | `ss -tlnp` | `netstat -ano` | `lsof -iTCP -sTCP:LISTEN` |

## তদন্তের নিয়ম: পাঁচ ধাপ

যন্ত্র চেনা এক জিনিস, তদন্ত করা আরেক। তুহিন সব সময় এই পাঁচ ধাপে চলেন:

1. **প্রশ্ন করুন, হাত দেওয়ার আগে।** কার হচ্ছে, কার হচ্ছে না? কখন থেকে? কী বদলেছে? হুবহু কী লেখা আসে?
2. **নিজে ঘটিয়ে দেখুন।** যা নিজে দেখেননি, তা সারিয়েছেন কি না বুঝবেন কীভাবে?
3. **অর্ধেক করে কাটুন।** মাঝামাঝি একটি জায়গায় মাপুন। ঠিক থাকলে ওপারে যান, খারাপ হলে এপারে।
4. **একবারে একটি বদল।** কাজ না হলে আগের অবস্থায় **ফিরিয়ে** নিন, তারপর পরেরটি।
5. **লিখে রাখুন।** কী ছিল, কীভাবে ধরলেন, কী বদলালেন। তিন মাস পরে একই ভূত ফিরলে পাঁচ মিনিটে ধরবেন।

আর অন্যকে জানানোর সময় এই ছকটি ব্যবহার করুন। যিনি পড়বেন, তাঁর আর কিছু জিজ্ঞেস করতে হবে না:

```text
What     : video calls break up, web pages are fine
Who      : every device in the Chattogram shop, wired too
When     : daily 21:00 to 23:00, since 12 December. Daytime is clean
Measured : 21:10, mtr -c 200 to 8.8.8.8: 15% loss from hop 2 to the end
           14:00, same test: 0% loss.   My own router (hop 1), ping: 0% both times
Ruled out: Wi-Fi (tested by cable), my router (swapped on 14 December)
Please   : check the link behind hop 2 during the evening
```

## বলুন তো, কে দোষী?

করিমের দোকানের তিন রাতের তিনটি `mtr`। প্রতিটিতে কার দোষ?

```text
        night A          night B          night C
hop 1    0.0%  0.4ms     12.0%  38ms       0.0%   0.4ms
hop 2   80.0%  9.8ms     13.0%  47ms       0.0%   9.9ms
hop 3    0.0% 20.1ms     12.0%  58ms       0.0% 180.2ms
hop 4    0.0% 21.0ms     12.5%  59ms       0.0% 181.0ms
```

::: details উত্তর দেখুন
**A: কারও নয়।** শেষ পর্যন্ত ০%। দ্বিতীয় ধাপের রাউটার শুধু উত্তর লিখতে কৃপণ। এই ছবি নিয়ে ISP-কে ফোন করলে তাঁরা হাসবেন।

**B: নিজের দোকান।** প্রথম ধাপ থেকেই ১২% হারায়, আর রাউটার পর্যন্ত যেতেই ৩৮ ms (হওয়ার কথা ১-এর নিচে)। এরপর সব ধাপ সেই ক্ষতি বয়ে বেড়াচ্ছে। Wi-Fi বা তার দেখুন। নিজের ভুল ঢাকতে ISP-কে ফোন করবেন না।

**C: কেউ "নষ্ট" নয়, কিন্তু তৃতীয় ধাপে ১৭০ ms যোগ হয়েছে**, আর শেষ পর্যন্ত আছে। হয় এটি এক মহাদেশ থেকে আরেক মহাদেশে যাওয়ার ধাপ, নয়তো ISP রাতে ঘুরপথে পাঠাচ্ছে। দিনের মাপের সাথে মেলান। দিনে ২০ ms হলে ঘুরপথ, আর সেটি বলার মতো প্রমাণ।
:::

## সাধারণ ভুল

**১. `mtr`-এর মাঝের loss দেখে সিদ্ধান্ত নেওয়া।** শেষ লাইন আগে পড়ুন। সেটি পরিষ্কার হলে মাঝেরগুলো শুধু কৃপণ রাউটার।

**২. শুধু যাওয়ার পথ মাপা।** `traceroute` দেখায় আপনার দিক থেকে যাওয়ার পথ। ফেরার পথ আলাদা হতে পারে, আর ক্ষতি সেখানেও হতে পারে। দুই পাশেই ঢুকতে পারলে দুই পাশ থেকেই মাপুন।

**৩. প্রমাণ না রেখে সারিয়ে ফেলা।** রাউটার বন্ধ-চালু করলেন, ঠিক হয়ে গেল, আর কারণের সব চিহ্ন মুছে গেল। আগে এক মিনিটে `ip addr`, `ip route`, `ip neigh`, `ss -tn` একটি file-এ রাখুন, তারপর হাত দিন।

## পাঁচ লাইনে সারাংশ

1. নিজের যন্ত্র আগে: `ip link`, `ip addr`, `ip route`।
2. `ping` অনেকবার, কাছ থেকে দূরে, আর ওঠানামা (`mdev`) দেখে। `mtr`-এ শেষ লাইনটিই আসল।
3. `dig` নাম দেখে, `nc -zv` দরজা দেখে, `ss -tlnp` বলে দরজার পেছনে কে, `curl -v` পুরো কথা দেখায়।
4. মতামত মেলে না? দুই পাশে `tcpdump`। তারে যা আছে, সেটিই সত্য।
5. "নেট খারাপ" নয়, বলুন: কী, কার, কখন, কত মেপেছেন, কী কী বাদ দিয়েছেন।

## নিজেকে যাচাই করুন

**১. `traceroute`-এ পাঁচ নম্বর ধাপ থেকে শেষ পর্যন্ত সব `* * *`, কিন্তু website খুলছে। পথ কি ভাঙা?**

::: details উত্তর
না, website খোলাই প্রমাণ যে পথ আছে। পাঁচ নম্বরের পর কোনো firewall `traceroute`-এর packet বা তার উত্তর আটকাচ্ছে। `traceroute -T -p 443` দিয়ে আসল দরজার packet-এর ছদ্মবেশে চেষ্টা করতে পারেন (Linux-এ `sudo` লাগে)।
:::

**২. App log-এ `Connection refused` আর `Connection timed out` পাশাপাশি দেখলেন, একই database-এ। প্রতিটির জন্য প্রথম কমান্ডটি কী, আর কোন যন্ত্রে?**

::: details উত্তর
`refused`: database-এর যন্ত্রে `ss -tlnp`। Program চলছে কি না, আর কোন ঠিকানায় শুনছে। `timed out`: app-এর যন্ত্র থেকে `nc -zv`, আর একই সময়ে database-এর যন্ত্রে `tcpdump port 5432`। Packet পৌঁছালে সেখানকার firewall, না পৌঁছালে মাঝপথ। দুটি মিলে আসলে database চাপে restart হতে থাকলে প্রায়ই এমন হয়।
:::

## হাতে-কলমে

একটি script লিখুন, `evidence.sh`, যা এক কমান্ডে প্রমাণের file বানায়: সময়, নিজের ঠিকানা, পথ, চেনা মুখ, রাউটারে loss, গন্তব্যে loss, আর শেষে একটি রায়: "দোষ ভেতরে", "দোষ বাইরে", নাকি "এখন সব ঠিক"। তারপর দুই রকম অসুখে চালান: একবার ISP-তে loss, একবার নিজের তারে।

::: details সমাধান
```bash [evidence.sh]
target=$1 file=evidence.txt
router=$(ip route | awk '/^default/ {print $3}')
loss() { ping -i 0.2 -c 25 "$1" | grep -oE '[0-9.]+% packet' | cut -d% -f1; }

{
  date
  ip -br addr
  ip route
  ip neigh
} > "$file"
inside=$(loss "$router")
outside=$(loss "$target")
if [ "${inside%.*}" -ge 2 ]; then
  verdict="the trouble is INSIDE: cable, Wi-Fi or router"
elif [ "${outside%.*}" -ge 2 ]; then
  verdict="the trouble is OUTSIDE, call the ISP with this file"
else
  verdict="clean right now, run me again when it hurts"
fi
echo "router $router loses $inside%, $target loses $outside%: $verdict" | tee -a "$file"
```

```bash
on isp tc qdisc replace dev shop root netem delay 10ms loss 20%
on counter bash evidence.sh 198.51.100.80
on isp tc qdisc replace dev shop root netem delay 10ms
on counter tc qdisc add dev eth0 root netem loss 20%
on counter bash evidence.sh 198.51.100.80
on counter tc qdisc del dev eth0 root
```

```text [নমুনা আউটপুট]
router 192.168.1.1 loses 0%, 198.51.100.80 loses 28%: the trouble is OUTSIDE, call the ISP with this file
router 192.168.1.1 loses 20%, 198.51.100.80 loses 20%: the trouble is INSIDE: cable, Wi-Fi or router
```

একই নালিশ, "নেট কেটে যায়", কিন্তু দুটি বিপরীত রায়। দ্বিতীয় ক্ষেত্রে গন্তব্যেও loss আছে, তবু দোষ ভেতরে, কারণ script আগে কাছেরটি দেখে। এটিই সেই পুরোনো নিয়ম: প্রথম যেখানে খারাপ, ভুল সেখানে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- করিমের সাত ফোন আর তুহিনের এক ফোনের তফাত কী ছিল?
- `traceroute` TTL দিয়ে মাঝের রাউটারদের নাম বের করে কীভাবে?
- `mtr`-এ দ্বিতীয় ধাপে ৮০% আর শেষ ধাপে ০%। কী বুঝবেন, কেন?
- Programmer আর network-এর মানুষের ঝগড়া দুই পাশের `tcpdump` কীভাবে মেটাল?
