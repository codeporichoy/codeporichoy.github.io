# Part 3 রিভিশন: ছয়টি বিকল আলাপ

> **এই পাতা শেষে পারবেন:** "network ধীর" নালিশটিকে ভাগ করে বলতে দোষ দরজার, program-এর, তারের, সারির নাকি port-এর, আর প্রতিটির প্রমাণ দেখাতে।
>
> **আগে জানা দরকার:** অধ্যায় [১৫](./ports) থেকে [২২](./quic)

## এক পাতায় পুরো Part

মিতু একটি অর্ডার পাঠালেন। পর্দায় ওঠা পর্যন্ত যা যা ঘটল, তাতে পুরো Part ৩ আছে:

1. অর্ডারের একটি ঠিকানা লাগল, আর একটি **দরজা**, ৯০০০। কাউন্টারের দিকেও একটি ক্ষণস্থায়ী দরজা খুলল ([অধ্যায় ১৫](./ports))।
2. হারালে চলবে না বলে চিরকুট ছোড়া হলো না ([অধ্যায় ১৬](./udp)), ফোন করা হলো: SYN, SYN-ACK, ACK। রান্নাঘরের operating system ফোন ধরল, program ব্যস্ত থাকলে আলাপটি **বেঞ্চে** বসল ([অধ্যায় ১৭](./tcp-handshake))।
3. প্রতিটি byte-এ নম্বর। মাঝেরটি হারালে এক RTT-তে, একমাত্রটি হারালে **ঘড়ি বেজে** আবার গেল ([অধ্যায় ১৮](./tcp-loss))।
4. একবারে কতটা পাঠানো যায়, ঠিক করল দুটি **জানালার** ছোটটি ([অধ্যায় ১৯](./tcp-speed))।
5. রান্নাঘরের code নতুন লাইন দেখে বুঝল অর্ডার কোথায় শেষ, আর বলল `got` ([অধ্যায় ২১](./sockets))।
6. শেষে বিদায়। যে আগে বলল, তার একটি port ৬০ সেকেন্ড আটকে রইল ([অধ্যায় ২০](./tcp-close))।
7. আর রিনার phone-এ একই কাজ হলো অন্য ভাষায়, যেখানে গেট পেরোলেও আলাপ ছেঁড়ে না ([অধ্যায় ২২](./quic))।

## Project: ছয়টি ফোন

[আগের মতোই](./part1-review) নিয়ম: অনুমান লিখুন, প্রমাণ জোগাড় করুন, এক বাক্যে কারণ বলুন, তারপর সারান। `lab.sh` খুলে দেখবেন না।

### Case ১৩: নতুন করে বসানো program

```bash
lab case13
```

```text [আউটপুট]
Case 13. Counter: no order reaches the kitchen (port 9000) since its program was installed again.
```

::: details ইঙ্গিত
কাউন্টার থেকে ৯০০০-এ টোকা দিন। উত্তরটি `refused`, না নীরবতা? শব্দটিই বলে দেবে কোথায় তাকাতে হবে।
:::

::: details সমাধান
```bash
on counter nc -zv 192.168.1.11 9000
on kitchen ss -ltnp | tr -s ' '
```

```text [নমুনা আউটপুট]
nc: connect to 192.168.1.11 port 9000 (tcp) failed: Connection refused
State Recv-Q Send-Q Local Address:Port Peer Address:PortProcess
LISTEN 0 1 127.0.0.1:9000 0.0.0.0:* users:(("nc",pid=140,fd=3))
```

`refused`, মানে রান্নাঘর জেগে আছে, পথ খোলা, firewall-ও গিলছে না। ওই দরজায় রাস্তার দিক থেকে কেউ নেই। আর `ss` বলছে program চলছে ঠিকই, কিন্তু বসেছে `127.0.0.1:9000`-এ, ভেতরের বারান্দায়। নতুন করে বসানোর সময় setting ফিরে গেছে শুরুর অভ্যাসে।

```bash
pkill -f 'nc -lk'; sleep 0.2
(on kitchen nc -lk 9000 > /tmp/kitchen-orders &)
sleep 0.3; echo "1 tea" | on counter nc -N 192.168.1.11 9000; sleep 0.2
cat /tmp/kitchen-orders
```

```text [আউটপুট]
1 tea
```

**এক বাক্যে:** program শুধু নিজের কম্পিউটারের জন্য কান পেতে আছে।
:::

### Case ১৪: খোলে, কিন্তু আসে না

```bash
lab case14
```

```text [আউটপুট]
Terminated
Case 14. Everybody: ping answers, the website opens for ever and never arrives.
```

::: details ইঙ্গিত
`curl`-এর `time_connect` আর `time_total` আলাদা করে দেখুন। দরজা খুলছে কে, আর উত্তর দেওয়ার কথা কার?
:::

::: details সমাধান
```bash
on counter curl -sS -m 2 -o /dev/null -w "connect %{time_connect}\n" http://rinacafe.example/
on web ss -ltn 'sport = :80' | tr -s ' '
on web ps -o stat,args -C nginx | grep worker
```

```text [নমুনা আউটপুট]
curl: (28) Operation timed out after 2002 milliseconds with 0 bytes received
connect 0.071177
State Recv-Q Send-Q Local Address:Port Peer Address:Port
LISTEN 1 511 0.0.0.0:80 0.0.0.0:*
T    nginx: worker process
```

Connect হয়েছে নিমেষে, তারপর নীরবতা। তাই DNS, route, firewall, তার সব নির্দোষ। Handshake করেছে operating system। `ss`-এ `Recv-Q` শূন্যের বেশি: কেউ বেঞ্চে বসে আছেন, ডাক পাচ্ছেন না। আর `ps`-এ `nginx: worker process`-এর অবস্থা `T`, মানে থামানো। (সত্যিকারের server-এ এখানে `T` কমই দেখবেন। বেশি দেখবেন program কোনো ধীর database বা তালার অপেক্ষায়। তারের দিক থেকে দুটি হুবহু এক।)

```bash
pkill -CONT -f 'nginx: worker'; sleep 0.2
on counter curl -s http://rinacafe.example/menu.json
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}
```

**এক বাক্যে:** program জমে গেছে, আর operating system তার হয়ে দরজা খুলে যাচ্ছে।
:::

### Case ১৫: পাশের laptop-এ চলে

```bash
lab case15
```

```text [আউটপুট]
Case 15. Counter: our site does not open, with a strange message. The laptop beside it is fine.
```

::: details ইঙ্গিত
কাউন্টার থেকে packet কি আদৌ বেরোয়? না বেরোলে দোষ কাউন্টারের ভেতরে। তার খোলা আলাপগুলো গুনুন।
:::

::: details সমাধান
```bash
on counter python3 -c 'import socket; socket.create_connection(("198.51.100.80", 80))' 2>&1 | tail -1
on counter cat /proc/sys/net/ipv4/ip_local_port_range
on counter ss -tanp | tail -n +2 | awk '{print $1, $6}' | sed 's/,fd=[0-9]*//' | sort | uniq -c
```

```text [নমুনা আউটপুট]
OSError: [Errno 99] Cannot assign requested address
50000        50009
     10 ESTAB users:(("python3",pid=454))
```

`Cannot assign requested address`: হাতে কোনো খালি port নেই। থলিতে মাত্র ১০টি (কেউ একদিন ছোট করে রেখেছেন), আর দশটিই `ESTAB` অবস্থায় **একই program**-এর হাতে। TIME_WAIT হলে এক মিনিটে ছাড়ত, এ ছাড়বে না। কে সে?

```bash
PID=$(on counter ss -tnp | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2)
ps -o args= -p "$PID"
kill "$PID"; sleep 0.3
on counter curl -s http://rinacafe.example/menu.json
```

```text [আউটপুট]
python3 /tmp/loyalty-points.py
```

পয়েন্ট গোনার program দশটি লাইন খুলে বসে ছিল। তাকে থামানো আজকের কাজ। স্থায়ী কাজ দুটি: program-টিকে একটি লাইন ভাগ করে ব্যবহার করতে শেখানো, আর থলিটি স্বাভাবিক মাপে ফেরানো।

**এক বাক্যে:** একটি program সব ক্ষণস্থায়ী port আঁকড়ে আছে।
:::

### Case ১৬: ঝাঁকি দিয়ে চলা laptop

```bash
lab case16
```

```text [আউটপুট]
Case 16. Laptop: everything opens, but in jerks. Others are fine.
```

::: details ইঙ্গিত
দূরের website নয়, আগে নিজের gateway পর্যন্ত মাপুন। একই মাপ পাশের যন্ত্র থেকেও নিন।
:::

::: details সমাধান
```bash
for name in laptop counter; do echo "$name: $(on $name ping -q -c 60 -i 0.03 192.168.1.1 | grep -o '[0-9.]*% packet loss')"; done
on sw tc -s qdisc show dev laptop | grep -o 'dropped [0-9]*'
```

```text [নমুনা আউটপুট]
laptop: 28.3333% packet loss
counter: 0% packet loss
dropped 17
```

ঘরের ভেতরেই, এক লাফে, চারটির একটির মতো হারাচ্ছে। তাই ISP নির্দোষ। কাউন্টার একই switch-এ, তার শূন্য, তাই switch আর রাউটারও নির্দোষ। বাকি রইল laptop-এর তার, card, বা switch-এর ওই একটি port। আসল জীবনে `ip -s link`-এ `errors` আর `dropped` দেখতেন, তারপর **তারটি বদলে** আবার মাপতেন। আমাদের "তার বদলানো":

```bash
on sw tc qdisc del dev laptop root
on laptop ping -q -c 60 -i 0.03 192.168.1.1 | grep -o '[0-9.]*% packet loss'
```

```text [আউটপুট]
0% packet loss
```

"সব খোলে, তবে ঝাঁকি দিয়ে" কেন? TCP হারানোগুলো আবার পাঠিয়ে লুকিয়ে ফেলছিল, আর ছোট ছোট অনুরোধে ঘড়ির অপেক্ষাগুলোই ছিল ঝাঁকি।

**এক বাক্যে:** laptop-এর তারে (বা তার port-এ) packet হারাচ্ছে।
:::

### Case ১৭: রাত নয়টার call

```bash
lab case17
```

```text [আউটপুট]
Case 17. Laptop: video calls break up every night at nine. Nothing is lost, nothing is down.
```

::: details ইঙ্গিত
`ping`-এ শুধু loss নয়, **সময়টি** পড়ুন। তারপর ভাবুন রাত নয়টায় দোকানে আর কী চলে।
:::

::: details সমাধান
```bash
on laptop ping -c 5 -i 0.3 198.51.100.80 | tail -2
on laptop ping -c 5 -i 0.3 192.168.1.1 | tail -1
on router conntrack -L 2> /dev/null | grep ESTAB | grep -o 'src=192[^ ]* dst=[^ ]* sport=[0-9]* dport=[0-9]*' | head -1
```

```text [নমুনা আউটপুট]
5 packets transmitted, 5 received, 0% packet loss, time 1201ms
rtt min/avg/max/mdev = 137.141/167.288/197.534/21.489 ms
rtt min/avg/max/mdev = 0.029/0.035/0.042/0.004 ms
src=192.168.1.11 dst=198.51.100.80 sport=41334 dport=5201
```

কিছু হারায় না, কিন্তু পথ ২০ মিলিসেকেন্ডের, লাগছে তার বহু গুণ। অথচ gateway পর্যন্ত নিমেষে। তাই দেরিটা রাউটারের **বাইরের দিকের সারিতে**। আর রাউটারের খাতা বলছে কে সেই সারি ভরছে: রান্নাঘরের কম্পিউটার (`192.168.1.11`), রাতের backup।

Backup থামিয়ে দিলেই call ঠিক, কিন্তু backup-ও তো দরকার। সারিটি ঠিক করি:

```bash
on router tc qdisc replace dev wan root cake bandwidth 9500kbit
sleep 2
on laptop ping -c 5 -i 0.3 198.51.100.80 | tail -1
```

```text [নমুনা আউটপুট]
rtt min/avg/max/mdev = 20.604/20.883/21.228/0.227 ms
```

**এক বাক্যে:** backup রাউটারের লম্বা সারি ভরে রাখে, আর call সেই সারির পেছনে দাঁড়ায় (bufferbloat)।
:::

### Case ১৮: browser পারে, app পারে না

```bash
lab case18
```

```text [আউটপুট]
Case 18. Laptop: one app never reaches our site (try: curl --http3-only https://rinacafe.example/). The browser is fine.
```

::: details ইঙ্গিত
দুটি program একই site-এ, একই laptop থেকে। তাহলে তারা কি একই **ভাষায়** যাচ্ছে? কোন দরজায়, TCP না UDP?
:::

::: details সমাধান
```bash
for version in --http2 --http3-only; do
  on laptop curl -sS -m 2 $version -o /dev/null -w "HTTP/%{http_version}\n" https://rinacafe.example/
done
timed router lan "udp port 443" on laptop curl -s -m 1 --http3-only https://rinacafe.example/ | cut -c1-60 | head -3
echo "leaves the router: $(spy router wan 'udp port 443' on laptop curl -s -m 1 --http3-only https://rinacafe.example/ | grep -c UDP)"
```

```text [নমুনা আউটপুট]
HTTP/2
curl: (28) Connection timed out after 2002 milliseconds
HTTP/0
--- router:lan ---
00.000  laptop.34146 > web.443: UDP, length 1200
00.000  laptop.34146 > web.443: UDP, length 1200
leaves the router: 0
```

HTTP/2 (TCP ৪৪৩) চলে, HTTP/3 (UDP ৪৪৩) চলে না। Packet রাউটারের ভেতরের card-এ ঢোকে, বাইরের card দিয়ে একটিও বেরোয় না। তাই চোর রাউটার নিজে:

```bash
on router nft list ruleset | grep -B3 'dport 443'
on router nft delete table inet guard
on laptop curl -sS -m 2 --http3-only https://rinacafe.example/menu.json
```

```text [আউটপুট]
table inet guard {
        chain through {
                type filter hook forward priority filter; policy accept;
                udp dport 443 drop
{"tea": 20, "coffee": 60, "cake": 45}
```

কেউ একদিন "HTTPS তো TCP, UDP লাগবে কেন" ভেবে নিয়মটি লিখেছিলেন। Browser নীরবে HTTP/2-তে ফিরে যায় বলে এতদিন কেউ টের পাননি। App-এর লেখককেও বলুন: পাশে TCP-র পথ রাখা উচিত ছিল।

**এক বাক্যে:** রাউটারের firewall UDP ৪৪৩ ফেলে দিচ্ছে।
:::

## কত পেলেন?

| ঠিক | মানে |
| --- | --- |
| ৬ | "Network ধীর" শুনলে আপনি এখন প্রশ্ন করেন, আন্দাজ নয়। [Part ৪](./dns-basics)-এর জন্য তৈরি |
| ৪-৫ | যেটি আটকেছে সেই অধ্যায়টি আবার পড়ুন, case-টি পরশু আবার করুন |
| ০-৩ | [অধ্যায় ১৫](./ports) থেকে আবার, এবার প্রতিটি `timed`-এর আউটপুট নিজে জোরে পড়ে |

## মিশ্র প্রশ্ন

উত্তর না দেখে, জোরে বলে।

**১. `curl` বলছে `connect 0.02, first byte 4.8, total 4.9`। তিনজন তিন কথা বলছেন: "লাইন বদলান", "DNS দেখুন", "database দেখুন"। কে ঠিক?**

::: details উত্তর
তৃতীয়জন। লাইন আর দরজা ০.০২ সেকেন্ডেই কাজ সেরেছে, আর নামানোয় লেগেছে ০.১। মাঝের ৪.৮ সেকেন্ড server ভেবেছে।
:::

**২. ঢাকা থেকে Singapore-এ (RTT ৬০ মিলিসেকেন্ড) একটি program সর্বোচ্চ ৮.৭ Mbps পায়, লাইন যা-ই হোক। Window কত অনুমান করবেন?**

::: details উত্তর
৮৭ লাখ bit × ০.০৬ ÷ ৮ = প্রায় ৬৫ হাজার byte, মানে ৬৪ KB। এত চেনা একটি সংখ্যা বেরোলে ধরে নিন কেউ হাতে বেঁধে দিয়েছেন।
:::

**৩. একটি server-এ `ss -tan`-এ ১২,০০০ TIME_WAIT আর ৯০০ CLOSE_WAIT। কোনটি নিয়ে আজ রাতে জাগবেন?**

::: details উত্তর
৯০০ CLOSE_WAIT নিয়ে। সেগুলো নিজে থেকে যাবে না, আর হাজারের কাছে গেলে `Too many open files`। ১২,০০০ TIME_WAIT এক মিনিটে নিজেরাই মিলিয়ে যায়, আর server-এর দিকে port ফুরায় না।
:::

**৪. তাপমাত্রার যন্ত্র প্রতি মিনিটে একবার মান পাঠায়, আর ঠাণ্ডা ঘরের দরজা খুললে একটিমাত্র সতর্কবার্তা। দুটিই UDP-তে। কী বদলাবেন?**

::: details উত্তর
মান পাঠানো UDP-তেই থাকতে পারে, পরেরটি এক মিনিটে আসছে। সতর্কবার্তা একবারই যায়, হারালে মাছ-মাংস নষ্ট। সেটির জন্য TCP, বা UDP-তে নম্বর আর ack। আর "দশ মিনিট কোনো মান আসেনি" হলেও সতর্ক করতে হবে।
:::

**৫. Programmer বললেন, "দুবার টাকা কাটা ঠেকাতে retry বন্ধ করে দিয়েছি।" কী বলবেন?**

::: details উত্তর
তাহলে এখন মাঝে মাঝে টাকা একবারও কাটবে না, অথবা কেটেছে কি না কেউ জানবেন না। Retry রাখুন, তবে প্রতিটি payment-এ একটি নম্বর দিন যা সব চেষ্টায় একই থাকে, আর service যেন একই নম্বর দ্বিতীয়বার না কাটে।
:::

**৬. মিতুর রসিদে দেরি হয় প্রায় ০.২ সেকেন্ড, নয়তো ০.৬, নয়তো ১.৪। Handshake নাকি অন্য কিছু?**

::: details উত্তর
অন্য কিছু। Handshake-এর দেরি ১ সেকেন্ড থেকে শুরু। ০.২ থেকে দ্বিগুণ করে বাড়া (০.২, তারপর ০.৪, তারপর ০.৮ যোগ) মানে চালু আলাপে ছোট packet হারাচ্ছে, আর RTO-র ঘড়ি বাজছে। `TcpRetransSegs` আর তার দেখুন।
:::

## রিভিশনের খাতা

[Part 1](./part1-review) আর [Part 2-এর](./part2-review) ছকের পাশে এটি রাখুন।

| লক্ষণ | প্রথম সন্দেহ | প্রথম কমান্ড |
| --- | --- | --- |
| `refused`, সঙ্গে সঙ্গে | Program নেই, বা `127.0.0.1`-এ | server-এ `ss -ltnp` |
| `timed out` | Firewall, মৃত যন্ত্র | দুই পাশে `tcpdump` |
| দেরি ঠিক ১, ২, ৩ সেকেন্ড | SYN হারাচ্ছে, বেঞ্চ ভরা | `ss -ltn`-এ `Recv-Q` |
| Connect দ্রুত, উত্তর নেই | Program জমে | `curl -w`, program-এর log |
| দেরি ০.২, ০.৬, ১.৪ | চালু আলাপে loss | `nstat TcpRetransSegs` |
| লাইন বড়, গতি একই | Window ছোট, পথ দূর | window ÷ RTT |
| Upload চললে call ভাঙে | Bufferbloat | ভার দিয়ে আর না দিয়ে `ping` |
| `Cannot assign requested address` | ক্ষণস্থায়ী port শেষ | `ss -tanp` গোনা |
| CLOSE_WAIT শুধু বাড়ে | `close()` ভোলা | ওই program-এর code |
| বার্তা জোড়া লাগে বা ভাঙে | `recv`-কে বার্তা ভাবা | নতুন লাইন বা দৈর্ঘ্যের নিয়ম |
| একজন চুপ, সবাই থামে | একজনে একজন server, timeout নেই | `ss`-এ না-তোলা `Recv-Q` |
| শুধু HTTP/3 চলে না | UDP ৪৪৩ বন্ধ | `curl --http3-only` |

পরের Part-এ আলাপের ভেতরের কথাগুলো খুলব: নাম খোঁজা থেকে শুরু করে HTTP, তালা, আর সেই মাঝের মানুষগুলো, যাঁরা আপনার আর website-এর মাঝখানে দাঁড়িয়ে থাকেন।

---

**পরের অধ্যায়:** [DNS: নাম থেকে ঠিকানা](./dns-basics)
