# ১৫. Port: এক ঠিকানায় অনেক দরজা

> **এই অধ্যায় শেষে পারবেন:** "আমার কম্পিউটারে চলে, অন্য কারও থেকে খোলে না" ধরনের অভিযোগ দুই মিনিটে ভাগ করতে, `refused` আর `timed out`-এর আলাদা মানে পড়তে, আর কোন program কোন দরজা দখল করে আছে তা বের করতে।
>
> **আগে জানা দরকার:** [IPv4](./ipv4), [TCP/IP: খামের ভেতর খাম](./tcp-ip-model), [তদন্তের যন্ত্রপাতি](./commands)

## ঘটনাটি: এক সকালে তিন রকম "খোলে না"

রাফি দোকানের জন্য ছোট একটি program লিখেছেন। কাউন্টারের কম্পিউটারে চলে, আর মজুদের হিসাব দেখায়: কত লিটার দুধ আছে, কত কেজি চিনি। নিজের browser-এ `http://127.0.0.1:5000` খুলে দেখলেন, দারুণ। রিনাকে বললেন, "আপনার laptop থেকেও দেখতে পাবেন।"

তারপর সকালটা গেল এভাবে:

1. **রিনার laptop:** `Connection refused`। এক মুহূর্তও দেরি নয়, সঙ্গে সঙ্গে।
2. রাফি ভাবলেন program আটকে গেছে, আরেকবার চালালেন। এবার কাউন্টারেই লেখা এল `Address already in use`, program চালুই হলো না।
3. একটি setting বদলে রিনার laptop-এ খুলল। রাফি খুশি মনে চা খেতে গেলেন। ফিরে এসে শুনলেন আবার খোলে না, কিন্তু এবার অন্যভাবে: কোনো error নেই, শুধু ঘুরতেই থাকে, শেষে `timed out`।

রিনার চোখে তিনটিই এক কথা: "খোলে না"। আসলে তিনটি আলাদা দরজার গল্প। আর error-এর শব্দগুলো ঠিকমতো পড়লে প্রতিটির কারণ আন্দাজ না করেই বলা যায়।

## সহজ উপমা: এক ভবন, ৬৫,৫৩৫টি দরজা

IP ঠিকানা আপনাকে একটি **ভবনে** পৌঁছে দেয়। কিন্তু ভবনে অনেক অফিস। কোন অফিসে যাবেন তা বলে দরজার নম্বর। Network-এ সেই নম্বরের নাম **port**।

একটি কম্পিউটারে একসাথে অনেক program চলে: website, database, SSH, রাফির মজুদের পাতা। সবার ঠিকানা একই, কারণ card একটাই। চিঠি এলে operating system খামের ওপরের port নম্বর দেখে ঠিক করে কোন program-কে দেবে।

- নম্বর ১ থেকে ৬৫,৫৩৫। কারণ খামে এর জন্য ১৬টি bit-এর জায়গা রাখা, আর ১৬ bit-এ এর বেশি লেখা যায় না।
- কোনো program একটি দরজায় বসে অপেক্ষা করলে বলি সে সেই port-এ **listen** করছে, মানে কান পেতে আছে।
- দরজায় কেউ না থাকলে দরজা **closed**। বন্ধ মানে তালা নয়, মানে ভেতরে কেউ নেই।

TCP আর UDP দুটি আলাদা ভবনের মতো। TCP-র ৫৩ নম্বর আর UDP-র ৫৩ নম্বর আলাদা দরজা, দুটিতে আলাদা program বসতে পারে।

## প্রথম রহস্য: নিজে দেখি, অন্যে দেখে না

ল্যাবে দোকানটি বানিয়ে রাফির program চালাই। Python-এর ভেতরে তৈরি থাকা ছোট web server দিয়েই কাজ হবে:

```bash
lab shop > /dev/null
mkdir -p stock; echo '{"milk": 12, "sugar": 5}' > stock/stock.json
on counter python3 -m http.server 5000 --bind 127.0.0.1 --directory stock > /dev/null 2>&1 &
sleep 0.7
echo "-- counter:"; on counter curl -sS http://127.0.0.1:5000/stock.json
echo "-- laptop:"; on laptop curl -sS http://192.168.1.10:5000/stock.json
```

```text [আউটপুট]
-- counter:
{"milk": 12, "sugar": 5}
-- laptop:
curl: (7) Failed to connect to 192.168.1.10 port 5000 after 0 ms: Could not connect to server
```

কাউন্টারে বসে চমৎকার, laptop থেকে `Could not connect to server`। Program চলছে, তবু। কে কোথায় কান পেতে আছে, কাউন্টারকে জিজ্ঞেস করি:

```bash
on counter ss -ltnp
```

```text [নমুনা আউটপুট]
State  Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
LISTEN 0      5          127.0.0.1:5000      0.0.0.0:*    users:(("python3",pid=141,fd=3))
```

অক্ষরগুলোর মানে: `-l` শুধু যারা listen করছে, `-t` শুধু TCP, `-n` নামের বদলে সংখ্যা, `-p` কোন program। আর আউটপুটের সবচেয়ে দামি ঘর `Local Address:Port`। সেখানে `127.0.0.1:5000`।

`127.0.0.1` মানে "আমি নিজে"। এটি একটি ভেতরের দরজা, যা রাস্তার দিকে খোলে না, শুধু ভবনের ভেতরের বারান্দায় খোলে। কাউন্টারের নিজের browser বারান্দায়, তাই পায়। রিনার laptop রাস্তায়, আর রাস্তার দিকে ৫০০০ নম্বরে কেউ নেই।

তারে কী যায় দেখলে `refused` শব্দটির মানে পরিষ্কার হয়। এই Part-এ `spy`-এর একটি ভাইকে অনেক ব্যবহার করব, নাম `timed`। ভেতরে একই `tcpdump`। শুধু সামনে একটি ঘড়ি (প্রথম packet থেকে কত সেকেন্ড), ঠিকানার জায়গায় আমাদের যন্ত্রের নাম, আর যেসব খুঁটিনাটি নিয়ে কথা বলব না সেগুলো বাদ:

```bash
timed counter eth0 "tcp port 5000" on laptop curl -sS http://192.168.1.10:5000/stock.json
```

```text [নমুনা আউটপুট]
curl: (7) Failed to connect to 192.168.1.10 port 5000 after 0 ms: Could not connect to server
--- counter:eth0 ---
00.000  laptop.55954 > counter.5000: Flags [S], seq 798691005, win 64240, options [mss 1460,sackOK,nop,wscale 10], length 0
00.000  counter.5000 > laptop.55954: Flags [R.], seq 0, ack 798691006, win 0, length 0
```

দুটি মাত্র packet:

- `Flags [S]`: laptop বলছে, "৫০০০ নম্বরে কথা বলতে চাই।" S মানে SYN। এর পুরো গল্প [দুই অধ্যায় পরে](./tcp-handshake)।
- `Flags [R.]`: কাউন্টার উত্তর দিল **RST**, "এই নম্বরে কেউ নেই।"

খেয়াল করুন, উত্তরটি এসেছে কাউন্টারের **operating system** থেকে, রাফির program থেকে নয়। তাই এত দ্রুত, আর তাই `refused` আসলে একটি ভালো খবরও দেয়: ভবনটি আছে, পথ খোলা, বিদ্যুৎ আছে। শুধু ওই দরজায় কেউ নেই।

## দ্বিতীয় রহস্য: `Address already in use`

রাফি আরেকবার চালালেন, পুরোনোটি বন্ধ না করেই:

```bash
on counter python3 -m http.server 5000 --bind 127.0.0.1 --directory stock 2>&1 | tail -1
```

```text [আউটপুট]
OSError: [Errno 98] Address already in use
```

একটি দরজায় একজনই কান পাততে পারেন। দুজন বসলে চিঠি কে নেবে? তাই operating system দ্বিতীয়জনকে ফিরিয়ে দেয়। এখানে "address" মানে ঠিকানা আর port-এর জোড়া, `127.0.0.1:5000`।

বাস্তবে এর পেছনে প্রায় সব সময় একটি ভুলে যাওয়া program: আগের terminal-টি এখনও খোলা, বা editor বন্ধ করলেও program পেছনে রয়ে গেছে। আন্দাজে সব বন্ধ করবেন না, আসামিকে নামে ধরুন। ওপরের `ss -ltnp`-এর শেষ ঘরেই তার নাম আর নম্বর আছে: `users:(("python3",pid=...))`। সেই নম্বরে `kill`:

```bash
PID=$(on counter ss -ltnp 'sport = :5000' | grep -o 'pid=[0-9]*' | cut -d= -f2)
kill "$PID"; sleep 0.3
on counter ss -ltn
```

```text [আউটপুট]
State Recv-Q Send-Q Local Address:Port Peer Address:Port
```

তালিকা খালি, দরজা ছাড়া পেয়েছে।

(ভিন্ন আরেকটি কারণও আছে: program বন্ধ হয়েছে, `ss -l`-এ কেউ নেই, তবু এক মিনিট ধরে `already in use`। সেটি [অধ্যায় ২০](./tcp-close)-এর `TIME_WAIT`।)

### ঠিক করা: কোন দরজায় বসবেন

`--bind` অংশটি বাদ দিলে এই program সব দিকের দরজায় বসে:

```bash
on counter python3 -m http.server 5000 --directory stock > /dev/null 2>&1 &
sleep 0.7
on counter ss -ltn
echo "-- laptop:"; on laptop curl -sS http://192.168.1.10:5000/stock.json
```

```text [আউটপুট]
State  Recv-Q Send-Q Local Address:Port Peer Address:Port
LISTEN 0      5            0.0.0.0:5000      0.0.0.0:*
-- laptop:
{"milk": 12, "sugar": 5}
```

`0.0.0.0:5000`। এটি কোনো ঠিকানা নয়, মানে "আমার যত ঠিকানা আছে সবগুলো"। তিনটি বিকল্প মনে রাখুন:

| যেখানে বসল | কে পৌঁছাতে পারে | কখন |
| --- | --- | --- |
| `127.0.0.1:5000` | শুধু এই কম্পিউটার | নিজের পরীক্ষা, আর যে database শুধু পাশের program ব্যবহার করে |
| `192.168.1.10:5000` | শুধু যারা ওই card দিয়ে আসে | একাধিক card-এর server, এক দিকে খুলতে চান |
| `0.0.0.0:5000` | সবাই, যেকোনো card দিয়ে | সবার জন্য খোলা কিছু |

অনেক program ইচ্ছে করেই শুরুতে `127.0.0.1`-এ বসে, যেন ভুল করে পৃথিবীকে কিছু দেখিয়ে না ফেলেন। তাই `0.0.0.0` লেখার আগে একবার ভাবুন, এই পাতাটি দোকানের বিনা পয়সার Wi-Fi-র অতিথিও দেখলে অসুবিধা আছে কি না। আর Docker-এ ঠিক এই ভুলটি রোজ হয়: container-এর **ভেতরে** program `127.0.0.1`-এ বসলে `-p 5000:5000` দিয়েও বাইরে থেকে খোলে না, কারণ container-এর বারান্দা container-এর ভেতরে।

## তৃতীয় রহস্য: এবার error নেই, শুধু অপেক্ষা

রাফি চা খেতে যাওয়ার সময় কাউন্টারে নিরাপত্তার একটি update বসেছিল, আর সেটি firewall চালু করে দিয়েছে। ল্যাবে তার কাজটি আমরা করি, "৫০০০-এ যা আসে, চুপচাপ ফেলে দাও":

```bash
on counter nft add table inet guard
on counter nft 'add chain inet guard in { type filter hook input priority filter; }'
on counter nft add rule inet guard in tcp dport 5000 drop
timed counter eth0 "tcp port 5000" on laptop curl -sS -m 3 http://192.168.1.10:5000/stock.json
```

```text [নমুনা আউটপুট]
curl: (28) Connection timed out after 3002 milliseconds
--- counter:eth0 ---
00.000  laptop.55976 > counter.5000: Flags [S], seq 2030319513, win 64240, options [mss 1460,sackOK,nop,wscale 10], length 0
01.057  laptop.55976 > counter.5000: Flags [S], seq 2030319513, win 64240, options [mss 1460,sackOK,nop,wscale 10], length 0
02.081  laptop.55976 > counter.5000: Flags [S], seq 2030319513, win 64240, options [mss 1460,sackOK,nop,wscale 10], length 0
```

একই `[S]` তিনবার, এক সেকেন্ড পরপর, আর **কোনো উত্তর নেই**। Packet কাউন্টারের card পর্যন্ত পৌঁছেছে (আমরা তো সেখানেই কান পেতে আছি), কিন্তু firewall সেটি ফেলে দিয়েছে, আর কাউকে কিছু জানায়নি। Laptop ভাবছে হয়তো পথে হারিয়েছে, তাই আবার বলছে। (`-m 3` মানে তিন সেকেন্ড পরে হাল ছাড়ো। না দিলে দুই মিনিটেরও বেশি ঘুরত।)

এখন পাশাপাশি রাখুন। এই ছকটি এই অধ্যায়ের সবচেয়ে দামি জিনিস:

| কী দেখলেন | তারে কী ঘটল | মানে | কোথায় খুঁজবেন |
| --- | --- | --- | --- |
| `Connection refused`, সঙ্গে সঙ্গে | RST ফিরল | কম্পিউটার আছে, ওই দরজায় কেউ নেই | Program চলছে? ঠিক port-এ? `127.0.0.1`-এ বসে নেই তো? |
| `timed out`, লম্বা অপেক্ষা | কিছুই ফিরল না | পথে কেউ গিলে ফেলছে, অথবা কম্পিউটারটিই নেই | Firewall, ভুল ঠিকানা, বন্ধ যন্ত্র |
| `No route to host` | ICMP ফিরল, বা ARP-এর উত্তর নেই | পথই নেই | Route, তার, একই ঘরে হলে যন্ত্রটি চালু কি না |
| Connection হলো, উত্তর এল না | Handshake হলো, তারপর নীরবতা | দরজা খুলেছে, ভেতরের program কথা বলছে না | Program-এর log, [অধ্যায় ১৭](./tcp-handshake) |

অনেকগুলো দরজা একসাথে দেখতে চাইলে `nmap`:

```bash
on laptop nmap -Pn -p 22,80,5000 192.168.1.10 | grep tcp
```

```text [আউটপুট]
22/tcp   closed   ssh
80/tcp   closed   http
5000/tcp filtered upnp
```

`closed` মানে RST এসেছে, `filtered` মানে কিছুই আসেনি। একই দুটি গল্প, `nmap`-এর ভাষায়। শেষ ঘরের `upnp` দেখে ভয় পাবেন না: `nmap` একটি তালিকা থেকে "৫০০০ সাধারণত কার নম্বর" তা পড়ে দিচ্ছে, ভেতরে আসলে কে আছে তা জানে না। (`nmap` শুধু নিজের যন্ত্রে, বা যাঁর যন্ত্র তাঁর অনুমতি নিয়ে চালান।)

নিয়মটি মুছলেই আবার খোলে:

```bash
on counter nft delete table inet guard
on laptop curl -sS http://192.168.1.10:5000/stock.json
```

```text [আউটপুট]
{"milk": 12, "sugar": 5}
```

বাস্তবে firewall বন্ধ করবেন না, শুধু দরকারি দরজাটি দরকারি মানুষের জন্য খুলবেন।

## আপনারও একটি দরজা লাগে

এতক্ষণ server-এর দরজার কথা হলো। কিন্তু উত্তর ফিরবে কোথায়? Laptop-এরও একটি port লাগে। দুটি আলাদা জানালা থেকে একই পাতায় ঢুকে দেখি কাউন্টার দুজনকে কীভাবে আলাদা করে:

```bash
on laptop nc 192.168.1.10 5000 < <(sleep 2) & 
on laptop nc 192.168.1.10 5000 < <(sleep 2) &
sleep 0.5
on counter ss -tn | tr -s ' '
```

```text [নমুনা আউটপুট]
State Recv-Q Send-Q Local Address:Port Peer Address:Port
ESTAB 0 0 192.168.1.10:5000 192.168.1.12:47810
ESTAB 0 0 192.168.1.10:5000 192.168.1.12:47808
```

দুটি লাইনেই কাউন্টারের দিক একই, `192.168.1.10:5000`। দুটিতেই laptop-এর ঠিকানা এক। আলাদা শুধু শেষের সংখ্যাটি। Laptop-এর operating system প্রতিটি নতুন কথোপকথনের জন্য একটি খালি নম্বর বেছে নেয়, কাজ শেষে ফেরত নেয়। এর নাম **ephemeral port**, মানে ক্ষণস্থায়ী দরজা।

তাই একটি কথোপকথনের পুরো পরিচয় চারটি জিনিসে, আর চারটির একটিও আলাদা হলে সেটি আলাদা কথোপকথন:

> আমার ঠিকানা, আমার port, তার ঠিকানা, তার port

এই চারের জোরেই একটি website একটিমাত্র `443` নম্বর দরজায় একসাথে লাখ মানুষকে সামলায়। "একটি port-এ একজন" নিয়মটি শুধু কান পাতার জন্য, কথা বলার জন্য নয়।

কোন কোন নম্বর থেকে বাছা হয়?

```bash
on laptop cat /proc/sys/net/ipv4/ip_local_port_range
```

```text [আউটপুট]
32768        60999
```

৩২,৭৬৮ থেকে ৬০,৯৯৯, প্রায় ২৮ হাজার। অনেক মনে হয়, কিন্তু [অধ্যায় ২০](./tcp-close)-এ দেখব ঈদের রাতে এগুলোও কীভাবে ফুরায়।

## কোন নম্বর কার

- **১ থেকে ১০২৩:** চেনা পরিষেবার জন্য রাখা। Linux-এ সাধারণ user এখানে বসতে পারে না।
- **১০২৪ থেকে ৪৯১৫১:** নানা program-এর নামে নিবন্ধিত, তবে কেউ আটকায় না।
- **৪৯১৫২ থেকে ৬৫৫৩৫:** ক্ষণস্থায়ী কাজের জন্য রাখা। (Linux একটু নিচ থেকেই শুরু করে, যেমন এইমাত্র দেখলেন।)

প্রথম নিয়মটি ল্যাবে যাচাই করি। `runuser -u nobody` মানে "ক্ষমতাহীন একজন হয়ে চালাও":

```bash
on counter runuser -u nobody -- python3 -m http.server 80 2>&1 | tail -1
```

```text [আউটপুট]
PermissionError: [Errno 13] Permission denied
```

`Permission denied`, `already in use` নয়। দুটি আলাদা রোগ। কারণটি পুরোনো দিনের ভরসা: ৮০ নম্বরে যে বসে আছে, তাকে যন্ত্রের মালিকই বসিয়েছেন। আজও তাই program-কে ৫০০০ বা ৮০৮০-তে চালিয়ে সামনে nginx-কে ৮০ আর ৪৪৩-এ বসানো হয়।

মুখস্থ রাখার মতো কয়েকটি:

| Port | কার | Port | কার |
| --- | --- | --- | --- |
| ২২ | SSH | ৪৪৩ | HTTPS (TCP), HTTP/3 (UDP) |
| ২৫, ৫৮৭ | Email পাঠানো | ৩৩০৬ | MySQL |
| ৫৩ | DNS (UDP আর TCP দুটিই) | ৫৪৩২ | PostgreSQL |
| ৬৭, ৬৮ | [DHCP](./dhcp-basics) (UDP) | ৬৩৭৯ | Redis |
| ৮০ | HTTP | ৯১০০ | Printer |

নম্বর কিন্তু শুধু **অভ্যাস**, পাহারা নয়। আপনি চাইলে website ২২-এ বসাতে পারেন। আর SSH-কে ২২ থেকে ২২২২-এ সরালে log-এর হইচই কমে, কিন্তু যে খুঁজছে সে সব দরজাতেই টোকা দেয়।

## বলুন তো?

(ক) `curl http://192.168.1.10:5000` বলল `refused`। কাউন্টারের তার কি খোলা থাকতে পারে?
(খ) একই কম্পিউটারে একটি program `127.0.0.1:5000`-এ আর আরেকটি `192.168.1.10:5000`-এ বসতে পারে কি?
(গ) দুটি browser tab-এ একই website খুলেছেন। উত্তরগুলো মিশে যায় না কেন?

::: details উত্তর দেখুন
**(ক)** না। `refused` মানে ওপার থেকে RST এসেছে। তার খোলা থাকলে কেউ উত্তরই দিত না। এই একটি শব্দ তার, switch, ঠিকানা আর route একসাথে নির্দোষ প্রমাণ করে দেয়।

**(খ)** পারে। দুটি আলাদা ঠিকানা আর port-এর জোড়া। তবে কেউ `0.0.0.0:5000`-এ বসতে চাইলে তখন আর পারবে না, কারণ সেটি দুটিকেই চায়।

**(গ)** দুটি connection-এ আপনার দিকের port আলাদা। (আধুনিক browser অনেক সময় দুই tab-এর জন্য একই connection ব্যবহার করে। তখন ভেতরের আলাদা নম্বর দিয়ে চেনে, যার কথা [QUIC অধ্যায়ে](./quic) আসবে।)
:::

## সাধারণ ভুল

**১. সব "খোলে না"-কে এক ভাবা।** `refused` হলে firewall নিয়ে আধঘণ্টা কাটাবেন না, `timed out` হলে program-এর code পড়তে বসবেন না। আগে শব্দটি পড়ুন।

**২. `0.0.0.0` দিয়ে কাজ সারা, তারপর ভুলে যাওয়া।** পরীক্ষার database `0.0.0.0`-এ খোলা, password `admin`। বাইরে port খোলা থাকলে অচেনা কেউ সেটি খুঁজে পেতে বেশি সময় নেয় না, [camera-র গল্পে](./port-forwarding) দেখেছেন।

**৩. `ping` চললে port-ও খোলা ভাবা।** `ping` ভবন আছে কি না বলে, কোন দরজায় কে আছে তা নয়। দরজা দেখতে `nc -zv 192.168.1.10 5000`, বা `curl`।

## পাঁচ লাইনে সারাংশ

1. IP ভবনে পৌঁছায়, port ঠিক দরজায়। TCP আর UDP-র দরজা আলাদা।
2. `127.0.0.1`-এ বসা program শুধু নিজের কম্পিউটার থেকে খোলে, `0.0.0.0`-এ বসলে সবাই পায়।
3. `refused` = কেউ বলল "এখানে কেউ নেই"। `timed out` = কেউ কিছুই বলল না।
4. `ss -ltnp` বলে দেয় কে কোন দরজায়, `already in use`-এর আসামিকেও।
5. একটি কথোপকথন চেনা যায় চারটি জিনিসে: দুই পাশের ঠিকানা আর দুই পাশের port।

## নিজেকে যাচাই করুন

**১. Database `ss -ltn`-এ দেখাচ্ছে `127.0.0.1:5432`। পাশের কম্পিউটারের program ঢুকতে পারছে না। সহকর্মী বললেন, "firewall-এ ৫৪৩২ খুলে দাও।" কাজ হবে?**

::: details উত্তর
না। Program তো রাস্তার দিকের দরজায় বসেইনি, firewall খুললেও ভেতরে কেউ নেই। আগে database-এর setting-এ (`listen_addresses`) ভেতরের ঠিকানাটি দিন, তারপর firewall-এ শুধু ওই পাশের কম্পিউটারটির জন্য দরজা খুলুন। ধরার উপায়: `refused` আসছিল, `timed out` নয়।
:::

**২. `nc -zv server 443` বলছে `succeeded!`, অথচ website খোলে না। Port কি তাহলে খোলা নয়?**

::: details উত্তর
খোলা। দরজা পর্যন্ত সব ঠিক, এখন সমস্যা ওপরের তলায়: certificate, program-এর ভেতরের ভুল, বা program জমে আছে। `curl -v` দিয়ে দেখুন কোন ধাপে থামছে।
:::

## হাতে-কলমে

`nmap`-এর একটি ছোট সংস্করণ নিজে লিখুন Python-এ। প্রতিটি port-এ connect করার চেষ্টা করবে, আর বলবে `open`, `closed` নাকি `filtered`। পরখের জন্য কাউন্টারে ৫০০০ খোলা রাখুন, আর ৬০০০-এ firewall বসান।

::: details সমাধান
```python [doors.py]
import socket
import sys

host, ports = sys.argv[1], sys.argv[2:]
for port in ports:
    try:
        socket.create_connection((host, int(port)), timeout=1).close()
        answer = "open      somebody answered"
    except ConnectionRefusedError:
        answer = "closed    the machine says nobody is here"
    except TimeoutError:
        answer = "filtered  silence"
    print(port, answer)
```

```bash
on counter nft add table inet guard
on counter nft 'add chain inet guard in { type filter hook input priority filter; }'
on counter nft add rule inet guard in tcp dport 6000 drop
on laptop python3 doors.py 192.168.1.10 22 5000 6000
```

```text [আউটপুট]
22 closed    the machine says nobody is here
5000 open      somebody answered
6000 filtered  silence
```

তিনটি `except`-এর মধ্যেই পুরো অধ্যায়। আসল `nmap` অনেকগুলো দরজায় একসাথে টোকা দেয়, আর handshake শেষ না করেই ফিরে আসে, তাই অনেক দ্রুত।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `refused` আর `timed out`-এ তারের ওপর কী আলাদা ঘটে?
- `127.0.0.1`, `192.168.1.10` আর `0.0.0.0`-এ বসার তফাত কী?
- `Address already in use` দেখলে কোন কমান্ড, আর কোন ঘরটি পড়বেন?
- এক port-এ লাখ মানুষকে server কীভাবে আলাদা রাখে?

---

**পরের অধ্যায়:** [UDP: ছুড়ে দেওয়া চিঠি](./udp)
