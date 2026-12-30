# ১৮. হারানো packet: TCP কীভাবে টের পায়

> **এই অধ্যায় শেষে পারবেন:** `seq` আর `ack` পড়ে কোন packet হারিয়েছে তা আঙুল দিয়ে দেখাতে, কেন বড় file নির্বিঘ্নে যায় অথচ ছোট অর্ডার থমকায় তা বোঝাতে, আর তারের দোষ সংখ্যায় মাপতে।
>
> **আগে জানা দরকার:** [TCP handshake](./tcp-handshake), [UDP](./udp)

## ঘটনাটি: ছবি যায়, অর্ডার থমকায়

চট্টগ্রাম শাখায় করিম একটি উল্টো জিনিস লক্ষ করলেন। প্রতি রাতে তিনি সারা দিনের ছবি পাঠান, প্রতিটি কয়েক মেগাবাইট। সেগুলো মসৃণভাবে যায়, progress bar থামে না।

অথচ দিনের বেলা ছোট্ট একটি অর্ডার, একশো byte-ও নয়, মাঝে মাঝে আধ সেকেন্ড, এক সেকেন্ড থমকে থাকে। তারপর নিজেই চলে যায়।

করিম বললেন, "লাইন খারাপ হলে তো বড়টাই আটকাত! ছোটটা কেন?" ISP বলল, "লাইনে সামান্য loss আছে, এক-দুই শতাংশ, ওতে কিছু হয় না।"

কথাটি অর্ধেক সত্য। হারানো দুটি ক্ষেত্রেই হচ্ছে, একই হারে। তফাতটা হলো, বড় ছবিতে TCP হারানোটি **চোখের পলকে টের পায়**, আর ছোট অর্ডারে তাকে **ঘড়ির অপেক্ষায়** বসে থাকতে হয়। কেন, সেটিই এই অধ্যায়।

## সহজ উপমা: পাতার নম্বর দেওয়া চিঠি

আপনি একজনকে ডাকে একটি বই পাঠাচ্ছেন, পাতা ছিঁড়ে ছিঁড়ে, প্রতিটি আলাদা খামে। প্রতিটি পাতায় নম্বর লেখা। ওপারের মানুষটি একটি নিয়ম মানেন: যখনই কোনো খাম আসে, ফিরতি চিঠিতে লেখেন **"এর পরে আমার অমুক পাতাটি চাই।"**

পাতা ১, ২, ৩ এল। লিখলেন "৪ চাই"। এবার ৪ পথে হারাল, এল ৫। তিনি তখনও লিখলেন "৪ চাই"। ৬ এল, আবার "৪ চাই"। ৭ এল, "৪ চাই"।

একই কথা তিনবার শুনে আপনি বুঝলেন: ৪ হারিয়েছে, কিন্তু পরেরগুলো পৌঁছাচ্ছে, মানে রাস্তা খোলা। সঙ্গে সঙ্গে ৪ আবার পাঠালেন।

এবার ভাবুন বইটি মাত্র **এক পাতার**, আর সেটিই হারাল। ওপার থেকে কোনো চিঠি আসবে না, কারণ তিনি জানেনই না কিছু আসার কথা ছিল। আপনার একমাত্র উপায় ঘড়ি দেখা: "এতক্ষণে উত্তর আসার কথা ছিল, আসেনি, আবার পাঠাই।"

করিমের ছবি হলো মোটা বই। অর্ডার হলো এক পাতার চিঠি।

## সব ঠিক থাকলে কেমন দেখায়

Website-এ ১৪ হাজার byte-এর একটি ছবি রাখি, আর নামাই। Handshake বাদ দিয়ে তার পরের অংশটুকু:

```bash
lab shop > /dev/null
on counter ping -c 1 rinacafe.example > /dev/null   # let everybody learn the MAC addresses first
head -c 14000 /dev/urandom > /srv/shop/photo.jpg
timed counter eth0 "tcp port 80" on counter curl -s -o /dev/null http://198.51.100.80/photo.jpg | sed -n '6,14p'
```

```text [নমুনা আউটপুট]
00.040  web.80 > counter.53692: Flags [.], ack 87, win 64, length 0
00.040  web.80 > counter.53692: Flags [.], seq 1:1449, ack 87, win 64, length 1448: HTTP: HTTP/1.1 200 OK
00.040  counter.53692 > web.80: Flags [.], ack 1449, win 66, length 0
00.040  web.80 > counter.53692: Flags [P.], seq 1449:2897, ack 87, win 64, length 1448: HTTP
00.040  counter.53692 > web.80: Flags [.], ack 2897, win 69, length 0
00.040  web.80 > counter.53692: Flags [.], seq 2897:4345, ack 87, win 64, length 1448: HTTP
00.040  counter.53692 > web.80: Flags [.], ack 4345, win 72, length 0
00.040  web.80 > counter.53692: Flags [P.], seq 4345:5793, ack 87, win 64, length 1448: HTTP
00.040  counter.53692 > web.80: Flags [.], ack 5793, win 74, length 0
```

লাইনগুলো জোড়ায় জোড়ায় পড়ুন:

- `web > counter: seq 1:1449 ... length 1448`: "১ থেকে ১৪৪৮ নম্বর byte পাঠালাম।" (`1:1449`-এর শেষ সংখ্যাটি পরেরটির শুরু।) মনে রাখবেন, TCP packet গোনে না, **byte** গোনে।
- `counter > web: ack 1449`: "এর আগের সব পেয়েছি, এবার ১৪৪৯ চাই।"

১৪৪৮ কেন, MSS তো ১৪৬০ ছিল? সময় লেখার একটি option ১২ byte জায়গা নেয়, ১৪৬০ − ১২ = ১৪৪৮।

**Ack-এর ভাষাটি মন দিয়ে দেখুন।** সে বলে না "এই packet পেয়েছি", বলে "এই পর্যন্ত **সব** পেয়েছি"। একে বলে cumulative ack। এর সুবিধা: একটি ack হারালেও ক্ষতি নেই, পরের ack আগেরটির কথাও বলে দেয়।

## মাঝেরটি হারালে

এবার রাউটারকে দিয়ে চুরি করাই, তবে গুনে গুনে: website থেকে আসা বড় packet-গুলোর মধ্যে ঠিক **চতুর্থটি**, একবারই:

```bash
on router nft add table inet thief
on router nft 'add chain inet thief road { type filter hook forward priority filter; }'
on router nft 'add rule inet thief road tcp sport 80 ip length > 1000 numgen inc mod 1000 3 counter drop'
timed counter eth0 "tcp port 80" on counter curl -s -o /dev/null http://198.51.100.80/photo.jpg | sed -n '10,27p'
```

```text [নমুনা আউটপুট]
00.040  counter.53704 > web.80: Flags [.], ack 2897, win 69, length 0
00.040  web.80 > counter.53704: Flags [.], seq 2897:4345, ack 87, win 64, length 1448: HTTP
00.040  counter.53704 > web.80: Flags [.], ack 4345, win 72, length 0
00.040  web.80 > counter.53704: Flags [.], seq 5793:7241, ack 87, win 64, length 1448: HTTP
00.040  web.80 > counter.53704: Flags [P.], seq 7241:8689, ack 87, win 64, length 1448: HTTP
00.040  web.80 > counter.53704: Flags [.], seq 8689:10137, ack 87, win 64, length 1448: HTTP
00.040  web.80 > counter.53704: Flags [P.], seq 10137:11585, ack 87, win 64, length 1448: HTTP
00.040  web.80 > counter.53704: Flags [.], seq 11585:13033, ack 87, win 64, length 1448: HTTP
00.040  web.80 > counter.53704: Flags [P.], seq 13033:14243, ack 87, win 64, length 1210: HTTP
00.040  counter.53704 > web.80: Flags [.], ack 4345, win 72, options [sack 1 {5793:14243}], length 0
00.060  web.80 > counter.53704: Flags [.], seq 4345:5793, ack 87, win 64, length 1448: HTTP
00.060  counter.53704 > web.80: Flags [.], ack 14243, win 71, length 0
00.060  counter.53704 > web.80: Flags [F.], seq 87, ack 14243, win 72, length 0
00.080  web.80 > counter.53704: Flags [F.], seq 14243, ack 88, win 64, length 0
00.080  counter.53704 > web.80: Flags [.], ack 14244, win 72, length 0
```

ধীরে ধীরে:

1. `seq 2897:4345` এল, কাউন্টার বলল `ack 4345`।
2. এরপর আসার কথা `4345:5793`। তার বদলে এল `5793:7241`। কাউন্টার আবার বলল **`ack 4345`**, আর পাশে নতুন একটি কথা: `sack 1 {5793:7241}`। মানে, "আমার এখনও ৪৩৪৫ চাই, তবে ৫৭৯৩ থেকে ৭২৪০ আমার হাতে আছে, ওটা আবার পাঠাবেন না।"
3. পরের প্রতিটি packet-এ একই `ack 4345`, শুধু `sack`-এর ঘরটি লম্বা হচ্ছে।
4. তারপর একটু পরে, সবার শেষে: `seq 4345:5793`। হারানো টুকরোটি এসে গেছে।
5. আর সঙ্গে সঙ্গে `ack` এক লাফে অনেক দূর। ফাঁকটি ভরতেই আগের সবগুলো গোনায় ঢুকে গেল।

এবার বাঁ দিকের ঘড়ি দেখুন। হারানো টুকরোটি এসেছে বাকিদের প্রায় ২০ মিলিসেকেন্ড পরে, মানে মাত্র **এক RTT**। এর চেয়ে দ্রুত সম্ভবই নয়: খবরটি যেতে আর টুকরোটি আসতে এটুকু লাগবেই। একে বলে **fast retransmit**। আর "কোনগুলো পেয়েছি" বলার ওই কৌশলটি **SACK** (selective acknowledgement), যার সম্মতি [handshake-এ](./tcp-handshake) `sackOK` লেখা ছিল।

করিমের ছবি পাঠানোর সময় ঠিক এটাই হয়, বারবার। প্রতিটি হারানো এক RTT-তে সারে, আর ততক্ষণে বাকি টুকরোগুলো আসতেই থাকে। Progress bar টের পায় না।

## শেষেরটি, বা একমাত্রটি হারালে

এবার অর্ডারের মতো ছোট একটি অনুরোধ। চোর এবার কাউন্টার থেকে যাওয়া প্রথম অনুরোধটিই নেবে:

```bash
on router nft flush table inet thief
on router nft 'add rule inet thief road tcp dport 80 ip length > 100 numgen inc mod 1000 0 counter drop'
timed counter eth0 "tcp port 80" on counter curl -s -o /dev/null -w "total %{time_total}\n" http://198.51.100.80/menu.json | head -9
```

```text [নমুনা আউটপুট]
total 0.278461
--- counter:eth0 ---
00.000  counter.37102 > web.80: Flags [S], seq 2820537058, win 64240, options [mss 1460,sackOK,nop,wscale 10], length 0
00.020  web.80 > counter.37102: Flags [S.], seq 4275395768, ack 2820537059, win 65160, options [mss 1460,sackOK,nop,wscale 10], length 0
00.020  counter.37102 > web.80: Flags [.], ack 1, win 63, length 0
00.020  counter.37102 > web.80: Flags [P.], seq 1:87, ack 1, win 63, length 86: HTTP: GET /menu.json HTTP/1.1
00.258  counter.37102 > web.80: Flags [P.], seq 1:87, ack 1, win 63, length 86: HTTP: GET /menu.json HTTP/1.1
00.278  web.80 > counter.37102: Flags [.], ack 87, win 64, length 0
00.278  web.80 > counter.37102: Flags [P.], seq 1:282, ack 87, win 64, length 281: HTTP: HTTP/1.1 200 OK
```

`GET /menu.json` লাইনটি দুবার আছে, হুবহু একই `seq 1:87`। কিন্তু দুটির মাঝে **দুইশো মিলিসেকেন্ডেরও বেশি** ফাঁক, আর সেই ফাঁকে তার একদম নীরব। কোনো `ack` নেই যা দেখে বোঝা যায় কিছু হারিয়েছে। শেষে একটি ঘড়ি বেজেছে, আর TCP নিজে থেকে আবার পাঠিয়েছে।

এই ঘড়ির নাম **RTO** (retransmission timeout)। TCP প্রতিটি আলাপে RTT মাপে, তার ওঠানামাও মাপে, আর দুটি মিলিয়ে ঠিক করে কতক্ষণ দেখবে। Linux-এ এটি সাধারণত অন্তত ২০০ মিলিসেকেন্ড যোগ করে, যেন একটু দেরি হলেই অযথা আবার না পাঠায়।

তিনবার পরপর হারালে?

```bash
on router nft flush table inet thief
on router nft 'add rule inet thief road tcp dport 80 ip length > 100 numgen inc mod 1000 < 3 counter drop'
timed counter eth0 "tcp dst port 80 and greater 100" on counter curl -s -o /dev/null -w "total %{time_total}\n" http://198.51.100.80/menu.json
on router nft delete table inet thief
```

```text [নমুনা আউটপুট]
total 0.971502
--- counter:eth0 ---
00.000  counter.33606 > web.80: Flags [P.], seq 738842655:738842741, ack 284419112, win 63, length 86: HTTP: GET /menu.json HTTP/1.1
00.234  counter.33606 > web.80: Flags [P.], seq 0:86, ack 1, win 63, length 86: HTTP: GET /menu.json HTTP/1.1
00.467  counter.33606 > web.80: Flags [P.], seq 0:86, ack 1, win 63, length 86: HTTP: GET /menu.json HTTP/1.1
00.930  counter.33606 > web.80: Flags [P.], seq 0:86, ack 1, win 63, length 86: HTTP: GET /menu.json HTTP/1.1
```

চারবার একই অনুরোধ, আর প্রতিবার ফাঁকটি বড় হচ্ছে: মোটামুটি ০.২, ০.২, তারপর ০.৪ সেকেন্ড। এভাবে দ্বিগুণ করে যাওয়াকে বলে **exponential backoff**। কারণটি ভদ্রতা। রাস্তা হয়তো ভিড়ে আটকে আছে, আর সবাই যদি একই হারে চেঁচাতে থাকে তবে ভিড় কমবে না। ফল: ২০ মিলিসেকেন্ডের কাজ এক সেকেন্ড। করিমের থমকানো অর্ডার।

(প্রথম লাইনের `seq`-এ বিশাল সংখ্যা, কারণ এবার filter-এ handshake বাদ পড়েছে, তাই `tcpdump` শুরুর নম্বরটি জানত না।)

(প্রথম দ্বিগুণটি নেই কেন? ছোট শেষ টুকরোর জন্য নতুন Linux-এর একটি বাড়তি চেষ্টা আছে, নাম **TLP**, tail loss probe: আসল ঘড়ির একটু আগেভাগে একবার পাঠিয়ে দেখে, আর তার পর থেকে দ্বিগুণের হিসাব শুরু।)

পাশাপাশি রাখলে:

| | বড় ছবির মাঝেরটি | একা ছোট অর্ডার |
| --- | --- | --- |
| TCP টের পায় কীভাবে | পরের packet-গুলোর জন্য একই `ack` বারবার | ঘড়ি বেজে |
| কতক্ষণে সারে | এক RTT, এখানে ২০ মিলিসেকেন্ড | ২০০ মিলিসেকেন্ডের বেশি |
| আবার হারালে | আবার এক RTT-র মতো | দ্বিগুণ, আবার দ্বিগুণ |
| মানুষ কী দেখেন | কিছুই না | "মাঝে মাঝে থমকায়" |

এজন্যই যে কাজে ছোট ছোট কথা আদান-প্রদান হয় (অর্ডার, terminal-এ লেখা, database-এর query), সেখানে ১% loss-ও মানুষ টের পান। আর করিমের জন্য উত্তর হলো: "এক-দুই শতাংশে কিছু হয় না" কথাটি মানবেন না, তারের জোড়াটি ঠিক করান।

## তার খুলে গেলে connection কি মরে?

আরেকটি প্রশ্ন, যা প্রায় সবাই ভুল উত্তর দেন। একটি আলাপ চলছে, কেউ পায়ে লেগে তার খুলে ফেললেন, তিন সেকেন্ড পরে লাগালেন। আলাপটির কী হয়?

```bash
on web nc -lk 9000 > /tmp/website &
sleep 0.3
mkfifo /tmp/typing
on counter nc 198.51.100.80 9000 < /tmp/typing &
exec 5> /tmp/typing
sleep 0.3; echo "1 tea" >&5; sleep 0.3
ip -n sw link set counter down                   # somebody trips over the cable
echo "2 coffee" >&5; sleep 3; echo "3 cake" >&5
echo "-- arrived so far:"; cat /tmp/website
on counter ss -tno 'dport = :9000' | tail -1 | tr -s ' '
```

```text [নমুনা আউটপুট]
-- arrived so far:
1 tea
ESTAB 0 16 192.168.1.10:35792 198.51.100.80:9000 timer:(on,330ms,3)
```

`ESTAB`, মানে কাউন্টারের চোখে আলাপ এখনও চলছে। মরেনি, রাগও করেনি। `ESTAB`-এর পরের দ্বিতীয় সংখ্যাটি ১৬: `2 coffee` আর `3 cake` মিলে ১৬ byte, পাঠানো হয়েছে বা হবে, কিন্তু ack আসেনি। শেষে `timer:(on,...)`: ঘড়ি চলছে, পাশের শেষ সংখ্যাটি কয়বার চেষ্টা হয়েছে।

তার লাগাই:

```bash
ip -n sw link set counter up; sleep 4
cat /tmp/website
```

```text [আউটপুট]
1 tea
2 coffee
3 cake
```

তিনটিই এসেছে, ঠিক ক্রমে, একবার করে। Program কিছুই জানে না, তাকে কেউ error-ও দেয়নি। TCP connection কোনো তার নয়, **দুই মাথার দুটি স্মৃতি**। স্মৃতি থাকলে আলাপ থাকে।

কতক্ষণ অপেক্ষা করে? Linux হাল ছাড়ার আগে এমনিতে ১৫ বারের মতো চেষ্টা করে, প্রতিবার ফাঁক বাড়িয়ে (সর্বোচ্চ দুই মিনিট)। যোগ করলে দাঁড়ায় **১৫ মিনিটের আশপাশে**। এটি একই সাথে আশীর্বাদ আর অভিশাপ। ছোট বিভ্রাট পার হয়ে যায়। কিন্তু ওপারের server সত্যিই মরে গেলে আপনার program ১৫ মিনিট বসে থাকতে পারে, যদি না আপনি নিজে একটি timeout দেন। তাই [socket-এর অধ্যায়ে](./sockets) প্রথম নিয়মই হবে: **timeout ছাড়া network-এর কোনো কাজ নয়।**

## কতটা হারাচ্ছে, মাপুন

Linux নিজেই গোনে। একটি খারাপ তার বানিয়ে (৫%) অনেকটা data নামাই:

```bash
head -c 3000000 /dev/urandom > /srv/shop/big.jpg
on sw tc qdisc add dev counter root netem loss 5%
on counter curl -s -o /dev/null -w "3 MB in %{time_total} seconds\n" http://198.51.100.80/big.jpg
on web nstat -az TcpOutSegs TcpRetransSegs TcpExtTCPFastRetrans TcpExtTCPTimeouts | tail -4
on sw tc qdisc del dev counter root
on counter curl -s -o /dev/null -w "3 MB in %{time_total} seconds, clean cable\n" http://198.51.100.80/big.jpg
```

```text [নমুনা আউটপুট]
3 MB in 9.911466 seconds
TcpOutSegs                      2112               0.0
TcpRetransSegs                  124                0.0
TcpExtTCPFastRetrans            124                0.0
TcpExtTCPTimeouts               0                  0.0
3 MB in 0.186927 seconds, clean cable
```

- `TcpOutSegs`: website মোট কত টুকরো পাঠিয়েছে।
- `TcpRetransSegs`: তার মধ্যে কতটি আবার পাঠাতে হয়েছে। ভাগ করলেই হারের একটি আন্দাজ।
- `TCPFastRetrans`: এর কতটি `ack` দেখে সেরেছে। প্রায় সবই।
- `TCPTimeouts`: কতবার ঘড়ির অপেক্ষা করতে হয়েছে।

(এগুলো পুরো কম্পিউটারের মোট হিসাব, আমাদের আগের পরীক্ষাগুলোও ঢুকে আছে।) একটি নির্দিষ্ট আলাপের খবর চাইলে `ss -ti`, তার `retrans:` ঘরে।

আর সময় দুটি তুলনা করুন। হারানো টুকরোর জন্য data বেড়েছে মোটে পাঁচ-ছয় শতাংশ, অথচ সময় ০.২ থেকে লাফিয়ে কয়েক সেকেন্ড, কখনও দশ। আবার পাঠানোর খরচ সামান্য। আসল ক্ষতি অন্যখানে: হারানো দেখলে TCP ভাবে রাস্তায় ভিড়, আর **নিজের গতি কমিয়ে দেয়**। সেই গল্প [পরের অধ্যায়ে](./tcp-speed)।

## বলুন তো?

(ক) `ack 5000` লেখা একটি packet হারিয়ে গেল, পরেরটি `ack 8000` পৌঁছাল। কিছু আবার পাঠাতে হবে?
(খ) একই `seq 1:87` দুবার website-এ পৌঁছাল (আসলে প্রথমটি হারায়নি, দেরি করেছিল)। Website কি অর্ডারটি দুবার নেবে?
(গ) `ping`-এ ০% loss, কিন্তু `TcpRetransSegs` লাফিয়ে বাড়ছে। কীভাবে সম্ভব?

::: details উত্তর দেখুন
**(ক)** না। `ack 8000` মানে তার আগের সব পেয়েছি, ৫০০০-ও তার ভেতরে।

**(খ)** না। `seq` দেখে website বোঝে এই byte-গুলো তার আছে, নকলটি ফেলে দেয় আর আবার ack পাঠায়। [UDP অধ্যায়ে](./udp) `seen` তালিকা দিয়ে যা করেছিলেন, TCP তা নিজেই করে। (তবে **program** যদি নতুন connection খুলে আবার পাঠায়, TCP জানবে না সেটি একই অর্ডার। সেখানে অর্ডারের নিজের নম্বর লাগবে।)

**(গ)** `ping` ছোট আর সংখ্যায় কম, TCP বড় আর ঝাঁকে ঝাঁকে। কোনো রাউটারের সারি শুধু ঝাঁকের সময় উপচে পড়তে পারে। তাই মাপতে হলে আসল কাজের মতো ভার দিয়ে মাপুন (`iperf3`)।
:::

## সাধারণ ভুল

**১. "১% loss কিছু না।"** Speed test-এ হয়তো ধরাও পড়ে না। কিন্তু শত ছোট অনুরোধের পাতায় প্রায় নিশ্চিতভাবে একটি থমকাবে, আর মানুষ মনে রাখে থমকানোটাই।

**২. TCP retry করে, তাই আমার program-এর ভাবতে হবে না।** TCP আলাপ **চলাকালে** সামলায়। আলাপ ভেঙে গেলে, ১৫ মিনিট পেরোলে, বা server মাঝপথে restart হলে program-কেই আবার শুরু করতে হবে। তখন "আগেরটি কি পৌঁছেছিল?" প্রশ্নের উত্তর অর্ডারের নিজের নম্বরে।

**৩. Retransmit দেখলেই ISP-কে ফোন।** আগে কোন লাফে হারায় দেখুন (`mtr`, [অধ্যায় ৮](./commands))। অনেক সময় চোর নিজের ঘরেই: চেয়ারের নিচে থেঁতলানো তার, দূরের Wi-Fi।

## পাঁচ লাইনে সারাংশ

1. TCP প্রতিটি byte-এ নম্বর দেয়, আর `ack` মানে "এর আগের সব পেয়েছি, এবার এটি চাই"।
2. মাঝের টুকরো হারালে একই `ack` বারবার আসে, আর এক RTT-তেই সারে (fast retransmit, SACK)।
3. একমাত্র বা শেষ টুকরো হারালে ঘড়ির অপেক্ষা (RTO), অন্তত ২০০ মিলিসেকেন্ড, আর প্রতিবার দ্বিগুণ।
4. তাই একই loss বড় file-এ চোখে পড়ে না, ছোট অর্ডারে পড়ে।
5. তার খুলে লাগালেও আলাপ বাঁচে, তবে মৃত server-এর জন্য ১৫ মিনিট বসে থাকে; নিজে timeout দিন।

## নিজেকে যাচাই করুন

**১. `tcpdump`-এ দেখলেন ওপার থেকে `ack 10137, sack 1 {11585:13033}` আসছে। কোন byte-গুলো হারিয়েছে, আর কোনগুলো আবার পাঠাতে হবে না?**

::: details উত্তর
১০১৩৭ থেকে ১১৫৮৪ পর্যন্ত (১৪৪৮ byte, ঠিক একটি packet) পৌঁছায়নি। ১১৫৮৫ থেকে ১৩০৩২ তাঁর হাতে আছে, আবার পাঠাতে হবে না। ১৩০৩৩-এর পরের কথা তিনি এখনও কিছু বলেননি।
:::

**২. Program-এ একটি query-তে ৫ সেকেন্ডের timeout। Database server-এর বিদ্যুৎ গেল। Timeout না থাকলে program কতক্ষণ বসে থাকত, আর কেন সঙ্গে সঙ্গে error পেত না?**

::: details উত্তর
১৫ মিনিটের আশপাশে (query পাঠানো হয়ে গেলে, যদি ack না আসে)। আর যদি query পৌঁছে ack-ও এসে থাকে, তারপর বিদ্যুৎ যায়, তাহলে কাউন্টারের আর কিছু পাঠানোর নেই, ঘড়িও চলে না: **অনন্তকাল**। সঙ্গে সঙ্গে error আসে না কারণ মৃত কম্পিউটার RST পাঠায় না, নীরবতা আর ধীর উত্তর দেখতে একই রকম।
:::

## হাতে-কলমে

`tcpdump`-এর আউটপুট পড়ে নিজেই হারানো টুকরো খুঁজে বের করে, এমন একটি ছোট program লিখুন। কাউন্টারে যে data packet-গুলো এসেছে তাদের `seq` দেখে বলবে কোথায় ফাঁক ছিল, আর কত মিলিসেকেন্ড পরে তা ভরেছে।

::: details সমাধান
```python [gaps.py]
import re
import sys

expected, holes = None, {}
for line in sys.stdin:
    found = re.match(r"(\d\d\.\d+)  web\.80 > .* seq (\d+):(\d+)", line)
    if not found:
        continue
    now, start, end = float(found[1]), int(found[2]), int(found[3])
    if expected is not None and start > expected:
        holes[expected] = now
        print(f"hole: {start - expected} bytes missing from {expected}")
    if start in holes:
        print(f"filled {(now - holes[start]) * 1000:.0f} ms later")
    expected = max(expected or 0, end)
print("last byte seen:", expected - 1)
```

```bash
on router nft add table inet thief
on router nft 'add chain inet thief road { type filter hook forward priority filter; }'
on router nft 'add rule inet thief road tcp sport 80 ip length > 1000 numgen inc mod 1000 { 2, 6 } counter drop'
timed counter eth0 "tcp port 80" on counter curl -s -o /dev/null http://198.51.100.80/photo.jpg | python3 gaps.py
```

```text [নমুনা আউটপুট]
hole: 1448 bytes missing from 2897
hole: 1448 bytes missing from 8689
filled 20 ms later
filled 20 ms later
last byte seen: 14242
```

দুটি আলাদা ফাঁক, দুটিই এক RTT-র মতো সময়ে ভরেছে। Wireshark নামের ছবিওয়ালা যন্ত্রটি ঠিক এই হিসাবই করে লাল-কালো রঙে দেখায় (`TCP Retransmission`, `TCP Dup ACK`)। এখন জানেন রঙের পেছনে কী আছে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `ack 4345` বাক্যটির পুরো মানে কী?
- Fast retransmit আর RTO-র তফাত কী, কোনটি কখন?
- তিন সেকেন্ড তার খোলা থাকলেও আলাপ বাঁচে কেন?
- কোন কমান্ডে কম্পিউটারের মোট retransmit দেখা যায়?

---

**পরের অধ্যায়:** [TCP-র গতি: জানালা আর ভিড়](./tcp-speed)
