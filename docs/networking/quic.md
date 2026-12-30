# ২২. QUIC: একটি হারালে সবাই থামবে না

> **এই অধ্যায় শেষে পারবেন:** HTTP/3 কেন TCP ছেড়ে UDP-র ওপর দাঁড়াল তা মেপে দেখাতে, Wi-Fi ছেড়ে mobile data-তে গেলে কোন আলাপ বাঁচে আর কোনটি মরে তা প্রমাণ করতে, আর QUIC আটকানো network চিনতে।
>
> **আগে জানা দরকার:** [UDP](./udp), [TCP handshake](./tcp-handshake), [হারানো packet](./tcp-loss)

## ঘটনাটি: দোকান থেকে রিকশা পর্যন্ত

রিনা প্রতি সন্ধ্যায় দোকান থেকে বেরিয়ে রিকশায় ওঠেন, হাতে phone। দোকানের Wi-Fi থেকে phone নিজে নিজেই mobile data-তে চলে যায়। আর প্রতিদিন ঠিক গেটের কাছে দুটি জিনিস ঘটে:

1. Supplier-এর site থেকে যে file-টি নামছিল, সেটি **থেমে যায়**, আর একটু পরে "failed"। অথচ YouTube একবার চোখ টিপেও থামে না।
2. রিকশায় দুর্বল signal-এ নিজের দোকানের menu খুললে ছয়টি ছবির জায়গা একসাথে সাদা হয়ে থাকে। তারপর হঠাৎ সব একসাথে আসে। যেন একটির জন্য বাকি সবাই অপেক্ষা করছিল।

"Signal খারাপ" বলে উড়িয়ে দেওয়া যেত। কিন্তু একই signal-এ YouTube তো চলছে। আসলে YouTube আর supplier-এর site আলাদা ভাষায় কথা বলে। একজন TCP-তে, অন্যজন **QUIC**-এ।

## TCP-র দুটি স্বভাব, যা এখানে সমস্যা

TCP খারাপ কিছু নয়, চল্লিশ বছরের বেশি পৃথিবী চালাচ্ছে। কিন্তু তার দুটি স্বভাব phone-এর যুগের আগের:

**এক, পরিচয় মানে ঠিকানা।** [Port অধ্যায়ে](./ports) দেখেছেন, একটি আলাপ চেনা হয় চারটি জিনিসে: দুই ঠিকানা, দুই port। Phone Wi-Fi ছাড়লে তার ঠিকানা বদলায়, আর চারের একটি বদলালে সেটি আর সেই আলাপ নয়।

**দুই, একটিই লাইন, কড়া ক্রম।** [গত অধ্যায়ের](./sockets) পানির নল। মাঝের এক ফোঁটা হারালে তার পরের সব পানি নলেই আটকে থাকে, যতক্ষণ না সেটি আবার আসে। পরের পানিতে হয়তো অন্য ছবির data, তাতে TCP-র কিছু আসে যায় না।

**সহজ উপমা:** এক কাউন্টারের দোকানে ছয়জন ছয়টি আলাদা জিনিস চেয়েছেন। দোকানদার একটি নিয়ম মানেন: জিনিস দেব ঠিক লাইনের ক্রমে। প্রথমজনের জিনিসটি গুদাম থেকে আনতে দেরি হচ্ছে, তাই বাকি পাঁচজনের জিনিস হাতে তৈরি থাকলেও দেবেন না। এর নাম **head-of-line blocking**, লাইনের মাথায় আটকে যাওয়া।

তাহলে TCP বদলে ফেললেই হয়? হয় না। TCP থাকে operating system-এর ভেতরে, কোটি কোটি phone, রাউটার আর firewall-এ। এদের অনেকে অচেনা কিছু দেখলেই ফেলে দেয়। নতুন কিছু চালু করতে কুড়ি বছর লাগত। তাই Google-এর কারিগররা একটি চতুর পথ নিলেন: নতুন নিয়মগুলো **UDP-র চিরকুটের ভেতরে** লিখে পাঠাও। পথের সবাই UDP চেনে, আর ভেতরে কী লেখা তা নিয়ে মাথা ঘামায় না। সেটিই QUIC, ২০২১ সাল থেকে internet-এর একটি আনুষ্ঠানিক মান (RFC 9000)। আর QUIC-এর ওপরে চলা HTTP-র নাম **HTTP/3**।

[UDP অধ্যায়ে](./udp) আপনি নিজে নম্বর, ack আর পুনরায় পাঠানো বসিয়েছিলেন। QUIC সেই কাজটিই করে, অনেক যত্নে, আর সাথে তালা (encryption) বাধ্যতামূলক।

## প্রথম লাভ: কম যাওয়া-আসা

ল্যাবের একটি দোকানে website তিন ভাষাতেই কথা বলে, আর laptop-এর নিজের একটি mobile connection আছে:

```bash
lab quic
```

```text [আউটপুট]
counter  192.168.1.10 \
kitchen  192.168.1.11  \
                        sw --- router --- isp --- web 198.51.100.80 (rinacafe.example)
laptop   192.168.1.12  /    192.168.1.1        \- dns 198.51.100.53
laptop   192.0.2.50, its mobile data --- isp
```

পথ ১০০ মিলিসেকেন্ড করি, যেন যাওয়া-আসাগুলো গোনা যায়। (`--resolve` মানে নামের উত্তরটি হাতে দিয়ে দিলাম, যেন DNS-এর সময় হিসাবে না ঢোকে।)

```bash
on isp tc qdisc change dev dc root netem delay 50ms
on isp tc qdisc change dev shop root netem delay 50ms
on laptop ping -c 2 198.51.100.80 > /dev/null
get() { on laptop curl -sS --resolve rinacafe.example:443:198.51.100.80 "$@"; }
for version in --http1.1 --http2 --http3-only; do
  get $version -o /dev/null -w "HTTP/%{http_version}  ready to ask %{time_appconnect}  first byte %{time_starttransfer}\n" https://rinacafe.example/
done
```

```text [নমুনা আউটপুট]
HTTP/1.1  ready to ask 0.206919  first byte 0.307296
HTTP/2  ready to ask 0.206209  first byte 0.306584
HTTP/3  ready to ask 0.111173  first byte 0.212879
```

RTT ০.১ সেকেন্ড। TCP-র দুটিতে প্রশ্ন করার আগেই দুটি যাওয়া-আসা: একটি [handshake](./tcp-handshake), একটি তালা (TLS)। QUIC দুটিকে **একসাথে** সারে: প্রথম চিরকুটেই "হ্যালো" আর তালার আলাপ। তাই এক RTT কম। আমেরিকার server হলে প্রতিটি নতুন আলাপে সিকি সেকেন্ড বাঁচল।

তারে জিনিসটি কেমন দেখায়?

```bash
timed laptop eth0 "udp port 443" on laptop curl -s --http3-only -o /dev/null --resolve rinacafe.example:443:198.51.100.80 https://rinacafe.example/menu.json | head -9
```

```text [নমুনা আউটপুট]
--- laptop:eth0 ---
00.000  laptop.46434 > web.443: UDP, length 1200
00.000  laptop.46434 > web.443: UDP, length 1200
00.100  web.443 > laptop.46434: UDP, length 51
00.102  web.443 > laptop.46434: UDP, length 1200
00.102  web.443 > laptop.46434: UDP, length 1200
00.102  web.443 > laptop.46434: UDP, length 281
00.103  laptop.46434 > web.443: UDP, length 1200
00.103  laptop.46434 > web.443: UDP, length 59
```

`tcpdump` শুধু বলতে পারছে `UDP, length 1200`। কোনো `[S]` নেই, `seq` নেই, `ack` নেই। সব আছে, কিন্তু **তালার ভেতরে**। তাই মাঝপথের কোনো যন্ত্র আর ভেতরের নিয়মে নাক গলাতে পারে না। আপনার জন্যও এর একটি দাম আছে: TCP-র মতো চোখে দেখে তদন্ত করা যায় না। Browser-এর developer tools বা server-এর log লাগে।

## দ্বিতীয় লাভ: একটির জন্য সবাই নয়

রিকশার সাদা ছবি। ছয়টি ছবি রাখি, আর একটি connection-এ একসাথে চাই। প্রথমবার পথ পরিষ্কার, দ্বিতীয়বার চোর website থেকে আসা ঠিক **একটি** বড় packet নেবে:

```bash
for n in 1 2 3 4 5 6; do head -c 20000 /dev/urandom > /srv/shop/p$n.jpg; done
photos=$(for n in 1 2 3 4 5 6; do echo "-o /dev/null https://rinacafe.example/p$n.jpg"; done)
on router nft add table inet thief
on router nft 'add chain inet thief road { type filter hook forward priority filter; }'
album() {  # album <version> <which packet to steal>
  on router nft flush chain inet thief road
  on router nft "add rule inet thief road ip saddr 198.51.100.80 ip length > 1000 numgen inc mod 100000 $2 counter drop"
  get $1 --parallel -w "%{url} %{time_total}\n" $photos | sed 's/.*\///; s/\.jpg//' | sort | awk '{printf "%s %.2f   ", $1, $2} END {print ""}'
}
for version in --http2 --http3-only; do
  echo "$version, clean road:  $(album $version 99999)"
  echo "$version, one stolen:  $(album $version 8)"
done
on router nft delete table inet thief
```

```text [নমুনা আউটপুট]
--http2, clean road:  p1 0.41   p2 0.51   p3 0.51   p4 0.51   p5 0.61   p6 0.61
--http2, one stolen:  p1 0.51   p2 0.51   p3 0.61   p4 0.71   p5 0.81   p6 0.91
--http3-only, clean road:  p1 0.21   p2 0.21   p3 0.21   p4 0.21   p5 0.21   p6 0.21
--http3-only, one stolen:  p1 0.31   p2 0.21   p3 0.21   p4 0.21   p5 0.21   p6 0.21
```

প্রতিটি সংখ্যা একটি ছবি শেষ হওয়ার সময়, সেকেন্ডে। একই ভাষার দুটি সারি মিলিয়ে পড়ুন:

- **HTTP/2:** একটি packet চুরি গেল, আর পিছিয়ে গেল প্রায় সবাই। শেষ ছবিটি এল অনেক পরে।
- **HTTP/3:** পিছিয়েছে **একটিমাত্র** ছবি, এক RTT। বাকি পাঁচটি টেরই পায়নি।

(HTTP/3-র সব সংখ্যাই ছোট, সেটির কারণ কয়েকটি একসাথে: কম যাওয়া-আসা, আর এই server প্রথম ধাক্কায় বেশি পাঠাচ্ছে। তাই দুই ভাষার মোট সময় নয়, প্রতিটির নিজের দুই সারির তফাত দেখুন।)

HTTP/2 কিন্তু এক লাইনে ছয়টি কথাই চালায়, প্রতিটি টুকরোর গায়ে লেখা কোন ছবির। এই আলাদা স্রোতগুলোর নাম **stream**। সমস্যা হলো নিচের TCP তা জানে না। তার কাছে সব এক নলের পানি। হারানো টুকরোটি না আসা পর্যন্ত তার পরের কোনোটিই সে ওপরে দেবে না, যদিও সেগুলো অন্য ছবির।

QUIC stream চেনে। প্রতিটি stream-এর ক্রম আলাদা, তাই একজনের হারানো জিনিস শুধু তারই অপেক্ষা।

## তৃতীয় লাভ: ঠিকানা বদলালেও আলাপ থাকে

গেটের কাছের ঘটনা। আগে TCP। Website-এ একটি server রাখি, যা প্রতি ০.৩ সেকেন্ডে একটি করে পাতা পাঠায়। একই server UDP-তেও শোনে, তবে সেখানে আমাদের বানানো একটি নিয়ম: প্রতিটি চিরকুটের গায়ে **আলাপের নাম** লেখা থাকে, আর server ঠিকানা নয়, নাম দেখে মনে রাখে কতদূর হয়েছে:

```python [reader.py]
import socket
import threading
import time


def over_tcp():
    door = socket.create_server(("", 9000))
    while True:
        line, who = door.accept()
        try:
            for page in range(1, 11):
                line.sendall(f"{page} ".encode())
                time.sleep(0.3)
        except OSError:
            pass


def over_udp():
    box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    box.bind(("", 9000))
    progress = {}  # name of the talk -> last page. The address is not part of it.
    while True:
        name, who = box.recvfrom(100)
        progress[name] = progress.get(name, 0) + 1
        print(name.decode(), "page", progress[name], "goes to", who[0], flush=True)
        box.sendto(str(progress[name]).encode(), who)


threading.Thread(target=over_tcp, daemon=True).start()
over_udp()
```

```python [walk_tcp.py]
import socket

line = socket.create_connection(("198.51.100.80", 9000), timeout=3)
try:
    while data := line.recv(100):
        print(data.decode(), end="", flush=True)
    print("finished")
except TimeoutError:
    print("... 3 seconds of silence")
```

```python [walk_udp.py]
import socket
import time

box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
box.settimeout(0.5)
for _ in range(10):
    try:
        box.sendto(b"talk-7f3a", ("198.51.100.80", 9000))
        print(box.recv(100).decode(), end=" ", flush=True)
    except OSError:
        print("(lost)", end=" ", flush=True)
    time.sleep(0.3)
print("finished")
```

রিনা (laptop) দোকানের network-এ পড়া শুরু করলেন, আর এক সেকেন্ড পরে গেট পেরোলেন: দোকানের card বন্ধ, mobile চালু।

```bash
on isp tc qdisc change dev dc root netem delay 10ms; on isp tc qdisc change dev shop root netem delay 10ms
on web python3 reader.py > /tmp/reader &
sleep 0.5
leave() { ip -n laptop link set eth0 down; }
come_back() { ip -n laptop link set eth0 up; ip -n laptop route add default via 192.168.1.1; sleep 0.3; }
echo "-- over TCP"
on laptop python3 walk_tcp.py &
sleep 1; leave; wait %?walk_tcp
come_back
echo "-- with a name of its own, over UDP"
on laptop python3 walk_udp.py &
sleep 1; leave; wait %?walk_udp
echo "-- the website saw"; cat /tmp/reader
```

```text [নমুনা আউটপুট]
-- over TCP
1 2 3 4 ... 3 seconds of silence
-- with a name of its own, over UDP
1 2 3 4 5 6 7 8 9 10 finished
-- the website saw
talk-7f3a page 1 goes to 203.0.113.10
talk-7f3a page 2 goes to 203.0.113.10
talk-7f3a page 3 goes to 203.0.113.10
talk-7f3a page 4 goes to 203.0.113.10
talk-7f3a page 5 goes to 192.0.2.50
talk-7f3a page 6 goes to 192.0.2.50
talk-7f3a page 7 goes to 192.0.2.50
talk-7f3a page 8 goes to 192.0.2.50
talk-7f3a page 9 goes to 192.0.2.50
talk-7f3a page 10 goes to 192.0.2.50
```

TCP-তে কয়েকটি পাতার পর নীরবতা। Website এখনও পুরোনো ঠিকানায় পাঠিয়ে চলেছে, আর সেখানে কেউ নেই। মনে রাখুন, internet কিন্তু **চলছিল**, mobile data ভালোই ছিল। শুধু এই আলাপটি তার পরিচয় হারিয়েছে।

দ্বিতীয়টিতে গোনা থামেনি। Website-এর খাতায় দেখুন, মাঝপথে ঠিকানা `203.0.113.10` (দোকান) থেকে হয়ে গেছে `192.0.2.50` (mobile), অথচ `talk-7f3a`-র পাতা একটানা এগিয়েছে।

QUIC-এ এই নামটির নাম **connection ID**, আর এভাবে পথ বদলানোকে বলে **connection migration**। আমাদের খেলনাটির সাথে আসলটির বড় তফাত নিরাপত্তায়। আমাদের নাম খোলা চিরকুটে লেখা, যে কেউ দেখে নকল করতে পারে। QUIC-এ ভেতরটা তালা দেওয়া, নতুন ঠিকানা থেকে এলে server আগে যাচাই করে সত্যিই সেখানে কেউ আছেন কি না, আর পথ বদলানোর সময় নামও বদলে নেয়, যেন কেউ আপনাকে অনুসরণ করতে না পারে।

(ল্যাবে আসল QUIC দিয়ে এটি দেখালাম না, কারণ আমাদের `curl` মাঝপথে পথ বদলাতে পারে না। বড় app আর browser-এর নিজস্ব QUIC পারে, তবে সেখানেও দুই পাশে ব্যবস্থাটি চালু থাকতে হয়।)

## Browser জানে কীভাবে?

`https://rinacafe.example` লিখলে browser কীভাবে জানবে এখানে QUIC আছে? প্রথমবার জানে না। সে TCP-তেই আসে, আর উত্তরের সাথে একটি চিরকুট পায়:

```bash
come_back
get -I https://rinacafe.example/ | grep -iE "^HTTP|alt-svc"
```

```text [আউটপুট]
HTTP/2 200
alt-svc: h3=":443"; ma=86400
```

`alt-svc: h3=":443"` মানে "আমাকে UDP ৪৪৩-এও পাবেন, HTTP/3-তে। আগামী ৮৬,৪০০ সেকেন্ড (এক দিন) মনে রাখতে পারেন।" পরেরবার browser সেখানেই চেষ্টা করে।

আর পথে কেউ UDP আটকালে? অনেক অফিসের firewall ৪৪৩ নম্বরে শুধু TCP ছাড়ে। আটকে দেখি:

```bash
on router nft add table inet guard
on router nft 'add chain inet guard through { type filter hook forward priority filter; }'
on router nft add rule inet guard through udp dport 443 drop
echo "only HTTP/3:"; get --http3-only -m 3 https://rinacafe.example/
echo "HTTP/3 if possible:"; get --http3 -w "came over HTTP/%{http_version} in %{time_total} s\n" https://rinacafe.example/
on router nft delete table inet guard
```

```text [নমুনা আউটপুট]
only HTTP/3:
curl: (28) Connection timed out after 3002 milliseconds
HTTP/3 if possible:
<h1>Rina Cafe</h1>
came over HTTP/2 in 0.115635 s
```

যে শুধু HTTP/3 জানে, সে মরল। যে দুটিই জানে, সে একটু অপেক্ষা করে চুপচাপ HTTP/2-তে ফিরে এল, ব্যবহারকারী টেরও পেলেন না। Browser-ও তা-ই করে। তাই **HTTP/3 কখনও একমাত্র পথ রাখবেন না**, পাশে TCP রাখুন। আর নিজের website-এ চালু করতে হলে firewall আর cloud-এর নিয়মে UDP ৪৪৩ আলাদা করে খুলতে হবে, এটিই সবচেয়ে বেশি ভোলা হয়।

## তাহলে সব জায়গায় QUIC?

না। লাভ বেশি যেখানে পথ দূরের, দুর্বল বা বদলায়: phone, গ্রামের network, বিদেশের গ্রাহক। একই data center-এর ভেতরে দুই server-এর আলাপে loss নেই, RTT আধ মিলিসেকেন্ড, ঠিকানা স্থির। সেখানে TCP চমৎকার, আর CPU-ও কম খায়, কারণ তার অনেক কাজ card নিজে করে দেয়।

আর আপনার code? প্রায় কিছুই বদলাতে হয় না। সামনের nginx, CDN বা cloud-এর load balancer বাইরের সাথে HTTP/3 বলে, ভেতরে আপনার program-এর সাথে আগের মতোই HTTP/1.1।

## বলুন তো?

(ক) QUIC UDP-র ওপর, আর UDP packet হারায়। তাহলে HTTP/3-তে ছবির টুকরো হারিয়ে যায় না কেন?
(খ) একটি পাতায় মাত্র একটি বড় file। দুর্বল লাইনে HTTP/3-র "একটির জন্য সবাই নয়" লাভটি পাবেন?
(গ) দুই ঘণ্টার video call, NAT-এর পেছন থেকে, QUIC-এ। মাঝে সবাই চুপ করে শুধু শুনলে কী সাবধানতা লাগে?

::: details উত্তর দেখুন
**(ক)** নিচের UDP হারায়, কিন্তু QUIC নিজে নম্বর, ack আর পুনরায় পাঠানো করে। ভরসা এক তলা ওপরে উঠে এসেছে।

**(খ)** না। একটি stream-এর ভেতরে ক্রম মানতেই হয়, তাই হারানো টুকরোর পরের অংশ অপেক্ষা করবে। লাভ তখনই, যখন আলাদা আলাদা জিনিস একসাথে আসছে।

**(গ)** [NAT-এর খাতার](./nat) মেয়াদ। UDP-র জন্য সেটি TCP-র চেয়ে অনেক ছোট, কোথাও ৩০ সেকেন্ড। তাই মাঝে মাঝে একটি ছোট packet (PING) পাঠাতে হয়। খাতা মুছে গেলেও অবশ্য আলাপের নাম আছে, client আবার কথা বললেই নতুন port থেকে জোড়া লাগে।
:::

## সাধারণ ভুল

**১. "QUIC দ্রুত কারণ UDP দ্রুত।"** UDP কেবল বাহন। দ্রুত হয় কম যাওয়া-আসায়, আলাদা stream-এ, আর পথ বদলেও আলাপ বাঁচায়।

**২. Server-এ HTTP/3 চালু করে পরীক্ষা না করা।** UDP ৪৪৩ বন্ধ থাকলে সবাই নীরবে HTTP/2-তে ফেরে, আর আপনি ভাবেন চালু আছে। `curl --http3-only` দিয়ে, বা browser-এর Network তালিকার Protocol ঘরে `h3` দেখে নিশ্চিত হোন।

**৩. "আমাদের firewall-এ HTTPS খোলা, তাই সব খোলা।"** HTTPS এখন দুই দরজায়: TCP ৪৪৩ আর UDP ৪৪৩। পাহারার নিয়ম আর হিসাব, দুটিতেই দুটির কথা লিখুন।

## পাঁচ লাইনে সারাংশ

1. QUIC হলো UDP-র ভেতরে নতুন করে লেখা ভরসার নিয়ম, তালাসহ; তার ওপরের HTTP-ই HTTP/3।
2. Handshake আর তালা একসাথে, তাই নতুন আলাপে এক RTT কম।
3. প্রতিটি stream-এর আলাদা ক্রম: একটি packet হারালে শুধু তার stream থামে।
4. আলাপ চেনা হয় connection ID দিয়ে, ঠিকানা দিয়ে নয়; তাই Wi-Fi থেকে mobile-এ গেলেও বাঁচতে পারে।
5. UDP ৪৪৩ আটকানো network আছে, তাই পাশে TCP-র পথ সব সময় রাখুন।

## নিজেকে যাচাই করুন

**১. Developer tools-এ দেখলেন আপনার site-এর প্রথম request `h2`, পরেরগুলো `h3`। কিছু ভুল আছে?**

::: details উত্তর
না, এটাই স্বাভাবিক। প্রথমবার browser জানত না, TCP-তে এসে `alt-svc` পড়ে জেনেছে। (DNS-এ `HTTPS` নামের একটি নতুন ধরনের record দিয়ে আগেভাগেও জানানো যায়, তখন প্রথমটিই `h3` হতে পারে।)
:::

**২. একটি অফিস থেকে গ্রাহক বলছেন, "আপনাদের app প্রথমবার খুলতে সব সময় একটু দেরি, তারপর ঠিক।" App HTTP/3 আগে চেষ্টা করে। কী সন্দেহ করবেন, কীভাবে নিশ্চিত হবেন?**

::: details উত্তর
অফিসের firewall UDP ৪৪৩ ফেলে দিচ্ছে, আর app উত্তর না পেয়ে একটু অপেক্ষা করে TCP-তে ফিরছে। নিশ্চিত হতে ওই অফিস থেকে `curl --http3-only -m 5 <site>` আর `curl --http2 <site>`: প্রথমটি `timed out`, দ্বিতীয়টি সঙ্গে সঙ্গে। অথবা একই phone mobile data-তে চালিয়ে দেখা, তখন দেরি থাকবে না।
:::

## হাতে-কলমে

Head-of-line blocking-এর একটি ছোট নকল লিখুন। তিনটি ছবির টুকরো পালা করে আসছে, একটি টুকরো হারিয়ে ১০ ধাপ পরে আবার এল। দুইভাবে হিসাব করুন কোন ছবি কখন শেষ: (১) এক নল, কড়া ক্রম; (২) প্রতি ছবির আলাদা ক্রম।

::: details সমাধান
```python [lines.py]
photos = ["tea", "coffee", "cake"]
pieces = [(photo, part) for part in range(4) for photo in photos]  # tea0 coffee0 cake0 tea1 ...

arrival = {piece: moment for moment, piece in enumerate(pieces, start=1)}
arrival["coffee", 1] += 10  # this one was lost, and sent again


def finished(order_of):
    """When can the last part of each photo be used, if each piece waits for the ones before it?"""
    done = {}
    for photo, part in pieces:
        queue = [p for p in order_of(photo) if pieces.index(p) <= pieces.index((photo, part))]
        done[photo] = max(arrival[p] for p in queue)
    return done


one_pipe = finished(lambda photo: pieces)
own_streams = finished(lambda photo: [p for p in pieces if p[0] == photo])
print("one pipe (TCP):       ", one_pipe)
print("own streams (QUIC):   ", own_streams)
```

```bash
python3 lines.py
```

```text [আউটপুট]
one pipe (TCP):        {'tea': 15, 'coffee': 15, 'cake': 15}
own streams (QUIC):    {'tea': 10, 'coffee': 15, 'cake': 12}
```

একই টুকরো, একই চুরি, একই সময়ে পৌঁছানো। এক নলে তিনটি ছবিই ১৫ নম্বর মুহূর্তে শেষ, কারণ সবাই coffee-র হারানো টুকরোর পেছনে। আলাদা stream-এ শুধু coffee দেরি করল। Protocol বদলে তার দ্রুত হয়নি, বদলেছে **কে কার জন্য অপেক্ষা করে**।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- TCP-র কোন দুটি স্বভাব phone-এর যুগে সমস্যা?
- QUIC নিজের নতুন তলা না বানিয়ে UDP-র ভেতরে কেন?
- HTTP/2-তে stream আছে, তবু সবাই থামে কেন?
- UDP ৪৪৩ আটকানো আছে কি না কোন দুটি কমান্ডে ধরবেন?

---

**পরের পাতা:** [Part 3 রিভিশন: ছয়টি বিকল আলাপ](./part3-review)
