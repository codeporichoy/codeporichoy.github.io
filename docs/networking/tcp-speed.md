# ১৯. TCP-র গতি: জানালা আর ভিড়

> **এই অধ্যায় শেষে পারবেন:** "বড় লাইন কিনলাম, গতি বাড়ল না" রহস্যটি এক লাইনের অঙ্কে ধরতে, গতি কে আটকাচ্ছে (আপনি, ওপার, নাকি পথ) তা আলাদা করতে, আর upload চললেই call ভেঙে যাওয়ার কারণ মেপে দেখিয়ে সারাতে।
>
> **আগে জানা দরকার:** [TCP handshake](./tcp-handshake), [হারানো packet](./tcp-loss)

## ঘটনাটি: লাইন চার গুণ, গতি সেই একই

রিনার দোকানের সব হিসাব প্রতি রাতে দূরের একটি server-এ জমা হয়। দোকান বড় হয়েছে, file-ও বড় হয়েছে, আর এখন সেটি পাঠাতে ভোর হয়ে যায়।

রিনা ISP-কে ফোন করে লাইন ৫০ থেকে ২০০ Mbps করলেন। বিল বাড়ল। Speed test-এ সত্যিই ২০০ দেখায়। কিন্তু রাতের backup আগেও চলত ৫ Mbps-এ, এখনও চলে ৫ Mbps-এ। এক চুলও বাড়েনি।

ISP বলল, "আমাদের দিক ঠিক।" Server-এর লোক বললেন, "আমাদের লাইন ১০ Gbps।" রাফি দুপুরে নিজে চালিয়ে দেখলেন, তখনও ৫।

এদিকে নতুন একটি অভিযোগ যোগ হলো: backup চলার সময় মামার ভিডিও call ভেঙে ভেঙে আসে, যদিও লাইনের অনেকটাই খালি থাকার কথা।

দুটি রহস্যই এক প্রশ্নের দুই পিঠ: **একবারে কতটা data পথে ছেড়ে দেওয়া যায়?**

## সহজ উপমা: ফেরত না এলে নতুন ট্রাক নয়

ঢাকা থেকে চট্টগ্রামে মাল যাবে। রাস্তাটি আট লেনের, বিশাল। কিন্তু মালিকের নিয়ম: **একসাথে পাঁচটির বেশি ট্রাক রাস্তায় থাকবে না।** একটি ট্রাক পৌঁছে, রসিদ নিয়ে ফিরলে তবে পরেরটি বেরোবে।

যাওয়া-আসায় দশ ঘণ্টা। তাহলে দিনে কত মাল যায়? পাঁচ ট্রাক প্রতি দশ ঘণ্টায়। এবার রাস্তা ষোলো লেনের করে দিন। কত যায়? সেই পাঁচ ট্রাক প্রতি দশ ঘণ্টায়। **রাস্তার চওড়া আটকাচ্ছিল না, আটকাচ্ছিল নিয়মটি।**

TCP-তে "রাস্তায় একসাথে কত মাল", মানে পাঠানো হয়েছে কিন্তু ack আসেনি এমন byte-এর সীমার নাম **window**। আর অঙ্কটি এক লাইনের:

> সর্বোচ্চ গতি = window ÷ RTT

## প্রথম রহস্য ল্যাবে

দূরের server বানাতে পথের RTT ১০০ মিলিসেকেন্ড করি, আর `iperf3` দিয়ে গতি মাপি। এটি দুই মাথায় দুটি program বসিয়ে যত জোরে পারে data ঠেলে:

```bash
lab shop > /dev/null
on isp tc qdisc change dev dc root netem delay 50ms limit 100000
on isp tc qdisc change dev shop root netem delay 50ms limit 100000
on web iperf3 -s -D > /dev/null; sleep 0.3
on counter ping -c 1 198.51.100.80 > /dev/null   # let everybody learn the MAC addresses first
on counter ping -c 3 198.51.100.80 | tail -1
speed() { on counter iperf3 -c 198.51.100.80 -f m "$@" | grep receiver | tail -1 | awk '{for (i = 1; i <= NF; i++) if ($i ~ /bits/) print $(i-1), $i}'; }
echo "window 64 KB:  $(speed -t 4 -w 64K)"
echo "window 256 KB: $(speed -t 4 -w 256K)"
echo "automatic:     $(speed -t 4)"
```

```text [নমুনা আউটপুট]
rtt min/avg/max/mdev = 100.105/100.118/100.128/0.009 ms
window 64 KB:  5.62 Mbits/sec
window 256 KB: 22.0 Mbits/sec
automatic:     251 Mbits/sec
```

(`speed` আমাদের বানানো ছোট একটি কাজ, `iperf3`-এর লম্বা আউটপুট থেকে শুধু শেষ সংখ্যাটি তোলে।)

একই তার, একই দূরত্ব। শুধু window বদলাল, আর গতি বদলাল বহু গুণ। প্রথম লাইনটি খাতায় মিলিয়ে নিন:

> ৬৪ KB = ৬৫,৫৩৬ byte = ৫,২৪,২৮৮ bit। RTT ০.১ সেকেন্ড। ভাগ করলে সেকেন্ডে ৫২ লাখ bit, মানে **৫.২ Mbps**।

রিনার ৫ Mbps! Backup-এর program-টি পুরোনো, আর কেউ একদিন তার ভেতরে buffer ৬৪ KB-তে বেঁধে দিয়েছিলেন। হয়তো তখন server ছিল পাশের ঘরে, RTT এক মিলিসেকেন্ড, আর তাতে এই window দিয়েই ৫০০ Mbps হতো। Server দূরে গেছে, নিয়মটি রয়ে গেছে।

শেষ লাইনে আমরা window-র মাপ নিজে ঠিক না করে Linux-এর হাতে ছেড়েছি, আর সে দরকারমতো বড় করে নিয়েছে। তাই প্রথম ওষুধ: **window হাতে বেঁধে দেওয়া থাকলে খুলে দিন।**

উল্টো অঙ্কটিও জানা দরকার। ২০০ Mbps লাইন ১০০ মিলিসেকেন্ড দূরত্বে পুরো ভরতে কত window লাগে? ২০ কোটি × ০.১ ÷ ৮ = ২৫ লাখ byte, ২.৫ MB। এই সংখ্যাটির নাম **BDP** (bandwidth-delay product), মানে "রাস্তাটি কানায় কানায় ভরতে কতটা মাল পথে থাকা চাই।"

Speed test তাহলে ২০০ দেখাচ্ছিল কেন? কারণ সেটি কাছের server খোঁজে (RTT কম), আর একসাথে অনেকগুলো connection খোলে। চারটি connection মানে চারটি আলাদা window:

```bash
echo "one connection:   $(speed -t 4 -w 64K)"
echo "four connections: $(speed -t 4 -w 64K -P 4)"
```

```text [নমুনা আউটপুট]
one connection:   5.62 Mbits/sec
four connections: 22.5 Mbits/sec
```

ঠিক চার গুণ। Download manager-রা এই কৌশলেই "দ্রুত"।

## দুটি জানালা

আসলে window দুটি, আর দুটির মধ্যে যেটি **ছোট** সেটিই মানতে হয়:

| | Receive window (`win`) | Congestion window (`cwnd`) |
| --- | --- | --- |
| কে ঠিক করে | ওপারের কম্পিউটার | পাঠানোর দিক নিজে |
| কী বোঝায় | "আমার টেবিলে এতটা জায়গা" | "রাস্তা মনে হয় এতটা সইবে" |
| কোথায় দেখবেন | প্রতিটি packet-এ `win` | কোথাও লেখা যায় না, `ss -ti`-তে |
| কাজের নাম | Flow control | Congestion control |

### প্রথম জানালা: ওপারের টেবিল ভরে গেলে

ওপারের program ব্যস্ত, data তুলছে না। কী হয়? একটি server লিখি, যে connection নিয়ে দুই সেকেন্ড ঘুমায়, তারপর পড়ে:

```python [sleepy.py]
import socket
import time

door = socket.create_server(("", 9000))
door.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 20000)  # a small table
guest, who = door.accept()
time.sleep(2)
total = 0
while data := guest.recv(65536):
    total += len(data)
print("read", total, "bytes")
```

```bash
on web python3 sleepy.py &
sleep 0.5
timed counter eth0 "tcp src port 9000" on counter bash -c 'head -c 100000 /dev/zero > /dev/tcp/198.51.100.80/9000; sleep 2.5' > /tmp/table
head -3 /tmp/table; echo ...; grep -m1 'win 0,' /tmp/table; echo ...; tail -2 /tmp/table
```

```text [নমুনা আউটপুট]
read 100000 bytes
--- counter:eth0 ---
00.000  web.9000 > counter.50568: Flags [S.], seq 2847180626, ack 1005041141, win 18824, options [mss 1460,sackOK,nop,wscale 0], length 0
00.101  web.9000 > counter.50568: Flags [.], ack 1449, win 20272, length 0
...
00.566  web.9000 > counter.50568: Flags [.], ack 35705, win 0, length 0
...
02.502  web.9000 > counter.50568: Flags [.], ack 100002, win 21720, length 0
02.503  web.9000 > counter.50568: Flags [F.], seq 1, ack 100002, win 21720, length 0
```

Website-এর উত্তরগুলোতে `win` সংখ্যাটির দিকে তাকান। শুরুতে প্রায় ২০ হাজার, তারপর জায়গা ভরতে ভরতে একসময় **`win 0`**: "থামুন, টেবিলে এক ইঞ্চিও জায়গা নেই।" কাউন্টার থামে, আর মাঝে মাঝে ছোট একটি প্রশ্ন পাঠিয়ে খোঁজ নেয়। দুই সেকেন্ড পরে program জাগে, টেবিল খালি করে, `win` আবার বাড়ে, বাকিটা আসে। এক byte-ও হারায়নি।

[UDP অধ্যায়ের](./udp) ব্যস্ত পর্দার সাথে তুলনা করুন, যেখানে ৮৩টি অর্ডার বাক্সের বাইরে পড়ে গিয়েছিল। TCP সেখানে পাঠানোর দিককে থামায়। তাই তারে `win 0` দেখলে network-কে দোষ দেবেন না। সেটি ওপারের **program**-এর স্বীকারোক্তি: "আমি তাল মেলাতে পারছি না।"

### দ্বিতীয় জানালা: রাস্তার আন্দাজ

ওপারের টেবিল বিশাল হলেও পাঠানোর দিক শুরুতেই সব ঢেলে দেয় না। সে তো জানে না রাস্তা কত চওড়া, আর কতজন সেখানে আছে। তাই অল্প দিয়ে শুরু করে, আর ভালো খবর এলে বাড়ায়। প্রতি ০.২ সেকেন্ডের গতি দেখি:

```bash
on counter iperf3 -c 198.51.100.80 -t 2 -i 0.2 -f m | sed -n '3,9p'
```

```text [নমুনা আউটপুট]
[ ID] Interval           Transfer     Bitrate         Retr  Cwnd
[  5]   0.00-0.20   sec   128 KBytes  5.24 Mbits/sec    0   28.3 KBytes
[  5]   0.20-0.40   sec   256 KBytes  10.5 Mbits/sec    0    113 KBytes
[  5]   0.40-0.60   sec  1.25 MBytes  52.4 Mbits/sec    0    452 KBytes
[  5]   0.60-0.80   sec  4.00 MBytes   168 Mbits/sec    0   1.77 MBytes
[  5]   0.80-1.00   sec  5.25 MBytes   220 Mbits/sec    0   7.07 MBytes
[  5]   1.00-1.20   sec  7.88 MBytes   330 Mbits/sec    0   8.45 MBytes
```

শেষ ঘরটি `Cwnd`। শুরু মাত্র ১০টি packet, প্রায় ১৪ KB। প্রতিটি RTT-তে সেটি **দ্বিগুণ**: ১০, ২০, ৪০, ৮০। এখানে এক সারিতে দুটি RTT, তাই প্রথম দিকে প্রতি সারিতে চার গুণ করে বাড়তে দেখছেন। এর নাম **slow start**, যদিও দ্বিগুণ করা মোটেও ধীর নয়। ধীর শুধু শুরুটা।

এর একটি বাস্তব ফল আছে, যা website-এর কারিগরদের ভাবায়। একটি ছোট পাতা হয়তো শেষ হয়ে যায় গতি বাড়ার আগেই। তাই দূরের server থেকে ১০০ KB নামাতে ২০ Mbps আর ২০০ Mbps লাইনে প্রায় একই সময় লাগে: কয়েকটি RTT। সেখানে লাইন নয়, **দূরত্ব** কমানো দরকার। (CDN সেই কাজই করে, Part ৪-এ।)

তারপর একসময় packet হারায়। TCP ভাবে, "রাস্তা ভরে গেছে", আর cwnd কমিয়ে দেয়, প্রায় এক-তৃতীয়াংশ। তারপর আবার আস্তে আস্তে বাড়ায়, আবার হারায়, আবার কমায়। যে নিয়মে এই বাড়া-কমা, তার একটি নাম আছে:

```bash
on counter sysctl net.ipv4.tcp_congestion_control
```

```text [আউটপুট]
net.ipv4.tcp_congestion_control = cubic
```

**cubic** Linux-এর সাধারণ নিয়ম। আরেকটি বিখ্যাত নাম **BBR**, Google-এর বানানো, যা হারানো গোনার বদলে গতি আর দেরি মেপে সিদ্ধান্ত নেয়।

### সামান্য loss, বিশাল দাম

এখানে সেই পুরোনো কথাটির উত্তর, "এক শতাংশ loss-এ কিছু হয় না।" Cubic-এর কাছে প্রতিটি হারানো মানে "ভিড়, কমাও", যদিও আসল কারণ হয়তো থেঁতলানো তার। একই দূরত্বে, শুধু loss বদলাই:

```bash
for loss in 0 0.1 1; do
  on isp tc qdisc change dev dc root netem delay 50ms limit 100000 loss $loss%
  echo "loss $loss%: $(speed -t 5)"
done
on isp tc qdisc change dev dc root netem delay 50ms limit 100000
```

```text [নমুনা আউটপুট]
loss 0%: 263 Mbits/sec
loss 0.1%: 17.5 Mbits/sec
loss 1%: 4.11 Mbits/sec
```

হাজারে একটি হারালেই গতি ধসে যায়। একশোতে একটি হলে কয়েকশো Mbps-এর লাইন হয়ে যায় কয়েক Mbps। আর দূরত্ব যত বেশি, দাম তত বেশি, কারণ প্রতিবার কমার পর আবার উঠতে প্রতিটি ধাপে এক RTT লাগে।

## দ্বিতীয় রহস্য: backup চললে call ভাঙে

এবার মামার call। দোকানের লাইনের upload ধরি ১০ Mbps, আর রাউটারের ভেতরে একটি বড় সারি, যেমন সস্তা রাউটারে থাকে। প্রথমে কেউ কিছু পাঠাচ্ছে না, তারপর রান্নাঘর থেকে backup শুরু:

```bash
on isp tc qdisc change dev dc root netem delay 10ms; on isp tc qdisc change dev shop root netem delay 10ms
on router tc qdisc add dev wan root tbf rate 10mbit burst 16kb limit 600kb
ask() { on laptop ping -c 6 -i 0.3 198.51.100.80 | tail -1; }
echo "quiet line:   $(ask)"
on kitchen iperf3 -c 198.51.100.80 -t 14 > /dev/null &
sleep 3
echo "with backup:  $(ask)"
```

```text [নমুনা আউটপুট]
quiet line:   rtt min/avg/max/mdev = 20.111/20.206/20.476/0.126 ms
with backup:  rtt min/avg/max/mdev = 187.664/226.008/263.815/26.037 ms
```

`min/avg/max/mdev`-এর মাঝের সংখ্যাটি পড়ুন। একটিও packet হারায়নি, কোনো যন্ত্র বিকল নয়, অথচ laptop-এর ছোট্ট প্রশ্নের উত্তর আসতে সময় লাগছে আগের বহু গুণ। Call-এর জন্য ১৫০ মিলিসেকেন্ডের বেশি দেরি মানেই দুজন একসাথে কথা বলে ফেলা।

কী ঘটছে? TCP রাস্তা ভরার আগে থামে না, আর "ভরেছে" বোঝে কেবল কিছু **হারালে**। রাউটারের সারিটি লম্বা, তাই কিছু হারায় না, শুধু জমে। Backup-এর শত শত packet সারিতে দাঁড়িয়ে, আর মামার ছোট্ট কথাটি এসে দাঁড়ায় সবার পেছনে। যেন ব্যাংকে একজন পাঁচশো চেক নিয়ে দাঁড়িয়েছেন, আর আপনি এসেছেন শুধু একটি সই করতে।

এই রোগের নাম **bufferbloat**: ফুলে যাওয়া সারি। "সারি বড় হলে ভালো, কিছু হারাবে না" ভাবনা থেকেই এর জন্ম।

ওষুধ দুটি একসাথে। এক, ISP-র চেয়ে সামান্য কম গতি নিজের রাউটারে বেঁধে দেওয়া, যেন সারিটি **আপনার** হাতে থাকে। দুই, এক সারির বদলে প্রতিটি আলাপের আলাদা সারি, আর পালা করে সবার থেকে একটি করে নেওয়া। Linux-এ `cake` একাই দুটি করে:

```bash
on router tc qdisc replace dev wan root cake bandwidth 9500kbit
sleep 2
echo "with backup, fair queues: $(ask)"
wait 2> /dev/null
```

```text [নমুনা আউটপুট]
with backup, fair queues: rtt min/avg/max/mdev = 20.317/20.741/21.297/0.381 ms
```

Backup তখনও চলছে, প্রায় আগের গতিতেই, অথচ call-এর দেরি নীরব লাইনের সমান। আধুনিক রাউটারে এই setting-এর নাম খুঁজুন **SQM**, "Smart Queue", `fq_codel` বা `cake`। বড় লাইন কেনার আগে এটি চালু করুন, অনেক সময় টাকাটা বেঁচে যায়।

## বলুন তো?

(ক) RTT ২০ মিলিসেকেন্ড, window ৬৪ KB। সর্বোচ্চ গতি কত? আর RTT ২০০ হলে?
(খ) `ss -ti`-তে দেখলেন `cwnd` বিশাল, কিন্তু তারে ওপার থেকে `win 0`। কে আটকাচ্ছে?
(গ) দোকানের লাইন ২০০ Mbps করলে bufferbloat সেরে যাবে?

::: details উত্তর দেখুন
**(ক)** ৫,২৪,২৮৮ bit ÷ ০.০২ = প্রায় ২৬ Mbps। RTT ২০০ হলে ২.৬ Mbps। একই program, শুধু দূরত্ব।

**(খ)** ওপারের program। রাস্তা ভালো, কিন্তু টেবিল ভরা। সেখানে CPU, disk বা code দেখুন।

**(গ)** লাইন যতক্ষণ ভরে না ততক্ষণ সারিও জমে না, তাই কিছুদিন ভালো লাগবে। কিন্তু TCP যত রাস্তা পায় ততই ভরে, বড় backup-এ আবার একই অবস্থা। সারি ঠিক করাই আসল সমাধান।
:::

## সাধারণ ভুল

**১. গতি কম মানেই লাইন ছোট।** আগে অঙ্কটি করুন: window ÷ RTT। তারপর টাকা দিন।

**২. কাছের server-এ মেপে দূরের কাজের আন্দাজ।** Speed test-এর ২০০ Mbps সত্যি, কিন্তু সেটি অন্য রাস্তার সত্যি। আসল গন্তব্যে `iperf3` দিয়ে মাপুন।

**৩. Internet থেকে পাওয়া "TCP tuning"-এর দশ লাইন অন্ধভাবে বসানো।** আজকের Linux নিজেই window বাড়ায়। অনেক পুরোনো পরামর্শ উল্টো সেটি বন্ধ করে দেয়, ঠিক যেমন রিনার backup-এর বাঁধা ৬৪ KB।

## পাঁচ লাইনে সারাংশ

1. এক connection-এর গতি window ÷ RTT-র বেশি হতে পারে না, লাইন যত চওড়াই হোক।
2. জানালা দুটি: ওপারের টেবিল (`win`) আর নিজের আন্দাজ (`cwnd`); ছোটটি জেতে।
3. `win 0` মানে ওপারের program ধীর, network নয়।
4. TCP অল্প দিয়ে শুরু করে দ্বিগুণ করে, আর হারালে কমায়; তাই দূরের পথে সামান্য loss-ও গতি ধসায়।
5. Upload-এ call ভাঙলে সারি ফুলেছে (bufferbloat): `ping` দিয়ে মাপুন, `cake` বা SQM দিয়ে সারান।

## নিজেকে যাচাই করুন

**১. ঢাকা থেকে আমেরিকার server-এ (RTT ২৫০ মিলিসেকেন্ড) ১ Gbps লাইন পুরো ব্যবহার করতে চান, একটি connection-এ। Window কত লাগবে?**

::: details উত্তর
১০০ কোটি × ০.২৫ ÷ ৮ = ৩ কোটি ১২ লাখ byte, প্রায় ৩১ MB। দুই পাশের কম্পিউটারেই এত বড় buffer-এর অনুমতি থাকতে হবে, আর পথে loss হতে হবে প্রায় শূন্য। বাস্তবে সবাই কয়েকটি connection-এ ভাগ করে, বা file-টি আগে কাছের কোথাও রাখে।
:::

**২. একই server, একই file। Laptop-এ ৮০ Mbps, কাউন্টারে ৬। দুটির `ping`-ও এক। প্রথম তিনটি জিনিস কী দেখবেন?**

::: details উত্তর
(১) কাউন্টারের দিকে loss: `TcpRetransSegs`, আর তার বা Wi-Fi। (২) কাউন্টারের window ছোট কি না: `sysctl net.ipv4.tcp_rmem`, বা program-এর বাঁধা buffer। (৩) কাউন্টারের program বা disk ধীর কি না: তারে `win 0` আছে? পথ আর server নির্দোষ, কারণ laptop সেই পথেই দ্রুত।
:::

## হাতে-কলমে

একটি ছোট হিসাবযন্ত্র লিখুন। লাইনের গতি, RTT আর window দিলে বলবে সর্বোচ্চ কত পাওয়া যাবে, কে আটকাচ্ছে, আর লাইন ভরতে কত window লাগত। তারপর রিনার তিনটি অবস্থা দিয়ে চালান।

::: details সমাধান
```python [ferry.py]
def verdict(name, line_mbps, rtt_ms, window_kb):
    by_window = window_kb * 1024 * 8 / (rtt_ms / 1000) / 1e6
    needed_kb = line_mbps * 1e6 * (rtt_ms / 1000) / 8 / 1024
    speed = min(line_mbps, by_window)
    guilty = "the window" if by_window < line_mbps else "the line"
    print(f"{name:22} {speed:6.1f} Mbps, held back by {guilty} (full line needs {needed_kb:.0f} KB)")


verdict("server next door", 200, 1, 64)
verdict("far away, old line", 50, 100, 64)
verdict("far away, new line", 200, 100, 64)
verdict("far away, fixed", 200, 100, 4096)
```

```bash
python3 ferry.py
```

```text [আউটপুট]
server next door        200.0 Mbps, held back by the line (full line needs 24 KB)
far away, old line        5.2 Mbps, held back by the window (full line needs 610 KB)
far away, new line        5.2 Mbps, held back by the window (full line needs 2441 KB)
far away, fixed         200.0 Mbps, held back by the line (full line needs 2441 KB)
```

দ্বিতীয় আর তৃতীয় লাইন হলো রিনার নতুন বিলের গল্প: লাইন চার গুণ, গতি এক। চতুর্থ লাইনে এক টাকাও খরচ না করে শুধু একটি setting মুছে প্রায় ৩৮ গুণ।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- এক connection-এর সর্বোচ্চ গতির সূত্রটি কী?
- `win` আর `cwnd` কে ঠিক করে, কেন দুটি লাগে?
- ১% loss-এ গতি এত কমে কেন?
- Bufferbloat কীভাবে মাপবেন, কীভাবে সারাবেন?

---

**পরের অধ্যায়:** [বিদায় বলা: TIME_WAIT আর ফুরানো port](./tcp-close)
