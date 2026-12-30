# ১২. NAT: এক ঠিকানায় পুরো দোকান

> **এই অধ্যায় শেষে পারবেন:** ঘরের দশটি যন্ত্র কীভাবে একটিমাত্র public ঠিকানা ভাগ করে নেয় তা রাউটারের খাতা খুলে দেখাতে, আর "একটু চুপ থাকলেই connection মরে যায়, অথচ কেউ error দেখায় না" ধরনের সবচেয়ে চতুর ভুলটি ধরতে।
>
> **আগে জানা দরকার:** [IPv4](./ipv4), [TCP/IP: খামের ভেতর খাম](./tcp-ip-model)

## ঘটনাটি: দুপুরের পর প্রথম অর্ডারটি হারায়

রিনার দোকানে online অর্ডার আসে একটি website-এ, আর সেখান থেকে রান্নাঘরের পর্দায়। পর্দাটি সকালে একবার website-এর সাথে একটি TCP connection খোলে, আর সারা দিন সেটি খোলা থাকে। অর্ডার এলেই website সেই খোলা লাইন দিয়ে ঠেলে দেয়।

সকালে দারুণ চলে। দুপুর একটা থেকে তিনটা দোকান ঝিমিয়ে থাকে, অর্ডার আসে না। তারপর সাড়ে তিনটায় প্রথম অর্ডারটি আসে, আর **রান্নাঘরের পর্দায় ওঠে না**। গ্রাহক আধঘণ্টা বসে থেকে রেগে যান।

ভোলা কাকা পর্দা দেখান: কোণে সবুজ বাতি, লেখা "Connected"। রাফি website-এর log দেখেন: "order sent"। দুই পক্ষই বলছে সব ঠিক, অথচ অর্ডার উধাও। পর্দা restart দিলে আবার চলে, পরের দিন দুপুর পর্যন্ত।

রাফি website-এর code-এ তিন দিন bug খুঁজলেন। Code ঠিকই ছিল। অর্ডারটি হারাচ্ছিল মাঝপথে, এমন এক খাতায় যার কথা website বা পর্দা কেউ জানে না। খাতাটি দোকানের রাউটারের ভেতরে।

## সমস্যাটি: ঠিকানা কম, যন্ত্র বেশি

[IPv4 অধ্যায়ে](./ipv4) দেখেছেন, `192.168.` দিয়ে শুরু ঠিকানা ঘরোয়া। আপনার ঘরেও `192.168.1.10` আছে, আমার ঘরেও। Internet-এর কোনো রাউটার এমন ঠিকানায় চিঠি পৌঁছাতে পারে না, কারণ কোন ঘরের `.10`, তা সে জানে না।

ISP রিনাকে দিয়েছে একটিমাত্র public ঠিকানা, `203.0.113.10`। সেটি রাউটারের বাইরের card-এ বসে। অথচ ভেতরে দশটি যন্ত্র, সবাই internet চায়।

**সহজ উপমা:** একটি অফিসের দশজন কর্মী, কিন্তু রাস্তার দিকে একটাই ঠিকানা আর একজন কেরানি। কোনো কর্মী বাইরে চিঠি দিলে কেরানি খামের ওপর থেকে কর্মীর নাম কেটে অফিসের ঠিকানা বসান, আর একটি **ছোট নম্বর** লিখে দেন, যেমন "সূত্র ৪০০১"। নিজের খাতায় লেখেন: "৪০০১ = হিসাব বিভাগের সালমা"। উত্তর আসে অফিসের ঠিকানায়, "সূত্র ৪০০১" লেখা। কেরানি খাতা দেখে সালমার টেবিলে দিয়ে আসেন।

বাইরের কেউ জানেন না ভেতরে কয়জন কাজ করেন। তাঁদের কাছে পুরো অফিসটি একজন মানুষ।

এই কেরানিই **NAT** (Network Address Translation), আর তাঁর "সূত্র নম্বর" হলো port।

## খাম বদলাতে দেখি

একই packet রাউটারে ঢোকার আগে আর বেরোনোর পরে দেখি। প্রথমে ভেতরের card, তারপর বাইরের:

```bash
lab shop > /dev/null
spy router lan "tcp and dst port 80 and tcp[tcpflags] == tcp-syn" on counter curl -s -o /dev/null http://rinacafe.example/ | cut -d: -f1
spy router wan "tcp and dst port 80 and tcp[tcpflags] == tcp-syn" on counter curl -s -o /dev/null http://rinacafe.example/ | cut -d: -f1
```

```text [নমুনা আউটপুট]
--- router
IP 192.168.1.10.45260 > 198.51.100.80.80
--- router
IP 203.0.113.10.45264 > 198.51.100.80.80
```

(দুটি আলাদা চাওয়া, তাই port নম্বর আলাদা। শুধু ঠিকানার দিকে তাকান।) ভেতরে পাঠানোর ঠিকানা `192.168.1.10`। বাইরে সেটি হয়ে গেছে `203.0.113.10`। গন্তব্য একই। Website-কে জিজ্ঞেস করলে সে কী বলবে কে এসেছিল?

```bash
on kitchen curl -s -o /dev/null http://rinacafe.example/
on web tail -2 /var/log/nginx/shop.log | cut -d' ' -f1,6,7
```

```text [আউটপুট]
203.0.113.10 "GET /
203.0.113.10 "GET /
```

দুটি চাওয়া এসেছে দুটি আলাদা যন্ত্র থেকে, কাউন্টার আর রান্নাঘর। Website দেখছে **একজন**: `203.0.113.10`। এর দুটি বাস্তব ফল:

- কোনো website একটি IP-কে "বেশি চাওয়ার" অপরাধে আটকালে পুরো দোকান, কখনো পুরো পাড়া আটকে যায়।
- Log-এ একটি IP দেখে "ইনিই করেছেন" বলা যায় না। বলা যায় শুধু "এই ঘরের কেউ"।

## কেরানির খাতা

এবার সবচেয়ে মজার অংশ। Linux রাউটারে খাতাটি খুলে পড়া যায়, কমান্ডের নাম `conntrack`। ইচ্ছা করে একটি কঠিন অবস্থা বানাই: কাউন্টার আর রান্নাঘর **একই** port নম্বর থেকে একই website-এ যাবে।

```bash
on router conntrack -F 2> /dev/null
on counter curl -s -o /dev/null --local-port 40000 http://198.51.100.80/
on kitchen curl -s -o /dev/null --local-port 40000 http://198.51.100.80/
on router conntrack -L 2> /dev/null | tr -s ' ' | cut -d' ' -f4- | sort
```

```text [নমুনা আউটপুট]
FIN_WAIT src=192.168.1.11 dst=198.51.100.80 sport=40000 dport=80 src=198.51.100.80 dst=203.0.113.10 sport=80 dport=43491 [ASSURED] mark=0 use=1
TIME_WAIT src=192.168.1.10 dst=198.51.100.80 sport=40000 dport=80 src=198.51.100.80 dst=203.0.113.10 sport=80 dport=40000 [ASSURED] mark=0 use=1
```

প্রতিটি লাইন একটি কথোপকথন, আর প্রতি লাইনে দুটি অর্ধেক। এক লাইন ধরে পড়ুন:

- **প্রথম অর্ধেক, ভেতর থেকে যেমন দেখা যায়:** `src=192.168.1.10 dst=198.51.100.80 sport=40000 dport=80`। কাউন্টার, port ৪০০০০ থেকে, website-এর ৮০-তে।
- **দ্বিতীয় অর্ধেক, উত্তর কেমন আসবে:** `src=198.51.100.80 dst=203.0.113.10 sport=80 dport=...`। Website থেকে, দোকানের public ঠিকানায়, একটি নির্দিষ্ট port-এ।

দুই লাইনের শেষ `dport` দুটি তুলনা করুন। একটিতে ৪০০০০-ই আছে। অন্যটিতে একেবারে আলাদা একটি সংখ্যা। কেন? দুজনেই ৪০০০০ চেয়েছিলেন। প্রথমজন পেয়ে গেছেন। দ্বিতীয়জনকেও ৪০০০০ দিলে উত্তর এলে কেরানি বুঝতেন না কার, তাই তাঁকে অন্য একটি "সূত্র নম্বর" দেওয়া হয়েছে। রান্নাঘর জানেও না যে তার port মাঝপথে বদলেছে।

এজন্য এই ধরনের NAT-এর আরেক নাম **PAT** (Port Address Translation) বা **masquerade**। আসল কাজটি port-ই করে। একটি public ঠিকানায় port আছে ৬৫ হাজারের কিছু বেশি, তাই একই গন্তব্যে একসাথে মোটামুটি তত কথোপকথন চলতে পারে।

(লাইনে `TIME_WAIT`, `ASSURED` আর সেকেন্ডের সংখ্যাও আছে। সেকেন্ডটি একটু পরেই নায়ক হবে।)

### রাউটারে নিয়মটি কতটুকু

এত কাণ্ডের পেছনে নিয়ম মাত্র এক লাইন:

```bash
on router nft list ruleset
```

```text [আউটপুট]
table ip nat {
        chain out {
                type nat hook postrouting priority srcnat; policy accept;
                oifname "wan" masquerade
        }
}
```

`oifname "wan" masquerade`: "`wan` card দিয়ে যা বেরোবে, তার পাঠানোর ঠিকানা বদলে আমার নিজেরটি বসাও।" উত্তর ফেরার সময় উল্টো বদলের কোনো নিয়ম লিখতে হয়নি, কারণ খাতা দেখেই সেটি হয়। আপনার বাসার রাউটার, আপনার phone-এর hotspot, আর Docker, সবার ভেতরে এই একই লাইন আছে। (Docker চালানো একটি Linux কম্পিউটারে `sudo iptables -t nat -L` লিখলে `MASQUERADE` শব্দটি নিজেই দেখতে পাবেন।)

## রহস্যটি ল্যাবে

খাতায় জায়গা সীমিত, তাই কেরানি পুরোনো লাইন মুছে ফেলেন। কোনো কথোপকথন অনেকক্ষণ চুপ থাকলে ধরে নেন শেষ। Linux এমনিতে একটি খোলা TCP connection-এর জন্য ৫ দিন অপেক্ষা করে। কিন্তু সস্তা রাউটার, ISP আর cloud-এর NAT অনেক কম করে, কোথাও আধঘণ্টা, কোথাও মাত্র কয়েক মিনিট। আমরা পাঁচ দিন বসে থাকতে পারব না, তাই ল্যাবের রাউটারকে বলি ৪ সেকেন্ড:

```bash
on router sysctl -w net.netfilter.nf_conntrack_tcp_timeout_established=4
```

```text [আউটপুট]
net.netfilter.nf_conntrack_tcp_timeout_established = 4
```

এবার website-এর পাশে একটি ছোট program, যা অর্ডার ঠেলে দেয়। `for line in sys.stdin` মানে আমরা যা লিখব, তা-ই সে রান্নাঘরে পাঠাবে, আর নিজের log-এ লিখবে:

```python [push.py]
import socket
import sys

server = socket.create_server(("", 9000))
screen, who = server.accept()
print("a screen connected from", who[0], flush=True)
for order in sys.stdin:
    try:
        screen.sendall(order.encode())
        print("order sent:", order.strip(), flush=True)
    except OSError as problem:
        print("order lost:", order.strip(), "|", problem.strerror, flush=True)
```

```bash
mkfifo /tmp/orders
on web python3 push.py < /tmp/orders > /tmp/website.log 2>&1 &
exec 5> /tmp/orders
sleep 0.7
on kitchen nc 198.51.100.80 9000 > /tmp/screen &
sleep 0.5
echo "1 tea" >&5; sleep 0.3
echo "2 coffee" >&5; sleep 0.3
echo "-- the screen"; cat /tmp/screen
echo "-- the book of the router"
on router conntrack -L -p tcp --dport 9000 2> /dev/null | tr -s ' ' | cut -d' ' -f3-8
```

```text [নমুনা আউটপুট]
-- the screen
1 tea
2 coffee
-- the book of the router
3 ESTABLISHED src=192.168.1.11 dst=198.51.100.80 sport=53976 dport=9000
```

সকালবেলা, সব ঠিক। দুটি অর্ডার পর্দায় উঠেছে, আর রাউটারের খাতায় একটি লাইন, সামনে ছোট্ট একটি সংখ্যা: কত সেকেন্ড পরে মুছবে। প্রতিটি packet গেলে সংখ্যাটি আবার ৪ থেকে শুরু হয়।

এবার দুপুরের ঝিমুনি, ৬ সেকেন্ড কেউ কিছু বলছে না। তারপর তৃতীয় অর্ডার:

```bash
sleep 6
echo "lines in the book: $(on router conntrack -L -p tcp --dport 9000 2> /dev/null | wc -l)"
echo "3 cake" >&5; sleep 0.5
echo "-- the screen"; cat /tmp/screen
echo "-- the website says"; cat /tmp/website.log
echo "-- the kitchen says"; on kitchen ss -tn 'dport = :9000' | tail -1 | tr -s ' '
```

```text [নমুনা আউটপুট]
lines in the book: 0
-- the screen
1 tea
2 coffee
-- the website says
a screen connected from 203.0.113.10
order sent: 1 tea
order sent: 2 coffee
order sent: 3 cake
-- the kitchen says
ESTAB 0 0 192.168.1.11:33232 198.51.100.80:9000
```

হুবহু রিনার দুপুর। খাতায় লাইন শূন্য। পর্দায় `3 cake` নেই। Website বলছে `order sent: 3 cake`। আর রান্নাঘরের কম্পিউটার বলছে `ESTAB`, মানে "সংযোগ আছে"। তিন পক্ষের কেউ মিথ্যা বলছে না, অথচ অর্ডার নেই।

তারে কী ঘটেছিল? আরেকটি অর্ডার পাঠিয়ে website-এর log দেখুন:

```bash
echo "4 tea" >&5; sleep 0.5
tail -1 /tmp/website.log
echo "-- the kitchen still says"; on kitchen ss -tn 'dport = :9000' | tail -1 | tr -s ' '
```

```text [নমুনা আউটপুট]
order lost: 4 tea | Connection reset by peer
-- the kitchen still says
ESTAB 0 0 192.168.1.11:33232 198.51.100.80:9000
```

চতুর্থ অর্ডারে এসে website বুঝল: `Connection reset by peer`। ধাপে ধাপে পুরোটা:

```mermaid
sequenceDiagram
    participant W as Website
    participant R as রাউটার (খাতা)
    participant K as রান্নাঘর
    Note over R: অনেকক্ষণ চুপ, লাইনটি মুছে গেল
    W->>R: অর্ডার ৩, 203.0.113.10-এর জন্য
    Note over R: খাতায় কেউ নেই, এটি কার?
    R-->>W: RST, "এমন কোনো আলাপ আমার নেই"
    Note over W: sendall আগেই ফিরে গেছে, log-এ "sent"
    W->>W: অর্ডার ৪: লিখতে গিয়ে error
    Note over K: কিছুই শোনেনি, এখনও "Connected"
```

1. অর্ডার ৩ রাউটারে পৌঁছাল। গন্তব্য রাউটারের নিজের ঠিকানা। খাতায় মিল নেই, তাই রাউটার ভাবল চিঠিটি তারই জন্য। অথচ সে তো এমন আলাপ করেনি। তাই বলল **RST**, "ভুল নম্বর"।
2. Website-এর `sendall` তার আগেই ফিরে এসেছে। `sendall` সফল মানে "আমার operating system চিঠিটি নিয়েছে", "ওপারে পৌঁছেছে" নয়। এই একটি ভুল বোঝায় অসংখ্য log মিথ্যা বলে।
3. রান্নাঘরকে কেউ কিছু জানায়নি। TCP connection কোনো তার নয়, দুই মাথার দুটি স্মৃতি মাত্র। এক মাথা ভুলে গেলে অন্য মাথা নিজে থেকে টের পায় না।

### সমাধান: মাঝে মাঝে কাশি দিন

কেরানি শুধু চুপ থাকা আলাপ মোছেন। তাই চুপ থাকা চলবে না। কিছু বলার না থাকলেও নির্দিষ্ট সময় পরপর একটি ছোট packet পাঠাতে হবে: "আছি"। একে বলে **keepalive** বা **heartbeat**।

রান্নাঘরের দিকটি এবার Python-এ, দুই সেকেন্ড পরপর keepalive দিয়ে:

```python [screen.py]
import socket

line = socket.create_connection(("198.51.100.80", 9000))
line.setsockopt(socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1)
line.setsockopt(socket.IPPROTO_TCP, socket.TCP_KEEPIDLE, 2)   # quiet for 2 seconds? knock
line.setsockopt(socket.IPPROTO_TCP, socket.TCP_KEEPINTVL, 2)  # no answer? again after 2
line.setsockopt(socket.IPPROTO_TCP, socket.TCP_KEEPCNT, 3)    # 3 times without answer: it is dead
while data := line.recv(1000):
    print(data.decode(), end="", flush=True)
```

```bash
exec 5>&-; pkill -f push.py; sleep 0.5
on web python3 push.py < /tmp/orders > /tmp/website.log 2>&1 &
exec 5> /tmp/orders
sleep 0.7
on kitchen python3 screen.py > /tmp/screen &
sleep 0.5
echo "1 tea" >&5
sleep 9
echo "2 cake after a long silence" >&5; sleep 0.5
echo "-- the screen"; cat /tmp/screen
```

```text [আউটপুট]
-- the screen
1 tea
2 cake after a long silence
```

৯ সেকেন্ডের নীরবতা, খাতার মেয়াদের দ্বিগুণেরও বেশি, অথচ অর্ডার এসেছে। কারণ মাঝে মাঝে রান্নাঘর "টোকা" দিয়েছে, আর প্রতিটি টোকায় কেরানি লাইনটি নতুন করেছেন।

বাস্তবের সংখ্যা: ৩০ থেকে ৬০ সেকেন্ড পরপর heartbeat প্রায় সব NAT পার করে দেয়। Linux-এর নিজের অভ্যাস কিন্তু **২ ঘণ্টা** চুপ থাকার পর প্রথম টোকা, আর তা-ও program চাইলে তবে। তাই ভরসা না করে নিজে ঠিক করুন।

আর একটি শিক্ষা আরও বড়: গুরুত্বপূর্ণ জিনিসে "পাঠিয়েছি" যথেষ্ট নয়। রান্নাঘর অর্ডার পেয়ে **নিজে** বলবে "৩ নম্বর পেয়েছি"। না বললে website আবার পাঠাবে, আর পর্দা আবার জোড়া লাগলে বাদ পড়াগুলো চেয়ে নেবে।

## এই ভুলটি আর কোথায় কোথায়

একই কেরানি, আলাদা পোশাকে। এগুলোর প্রতিটি আসলে "চুপ থাকা আলাপ মুছে গেছে":

| কোথায় | কী দেখবেন | ওষুধ |
| --- | --- | --- |
| SSH | কিছুক্ষণ না ছুঁলে জানালা জমে যায়, কিছু লেখা যায় না | `ServerAliveInterval 60` |
| Database-এর connection pool | রাতের পর প্রথম query-তে error | Pool-এ মেয়াদ ঠিক করা, ব্যবহারের আগে যাচাই |
| WebSocket | "Connected", কিন্তু কিছু আসে না | ৩০ সেকেন্ড পরপর ping/pong |
| Phone-এর notification | দেরিতে, একসাথে অনেকগুলো আসে | Google বা Apple-এর একটি যৌথ লাইন ব্যবহার |

Firewall আর load balancer-ও এমন খাতা রাখে, NAT না করলেও। তাই "মাঝখানে কেউ স্মৃতি রাখছে কি?" প্রশ্নটি করা অভ্যাস করুন।

## NAT কি নিরাপত্তা দেয়?

অনেকে বলেন, "আমার NAT আছে, তাই firewall লাগবে না।" অর্ধেক সত্য।

বাইরে থেকে কেউ হঠাৎ `203.0.113.10`-এ একটি নতুন চিঠি পাঠালে খাতায় মিল থাকে না, তাই সেটি ভেতরের কারও কাছে যায় না। এটুকু সত্যি আড়াল। কিন্তু:

- যে আলাপ **ভেতর থেকে** শুরু, তার উত্তর নির্বিঘ্নে ঢোকে। কেউ ভেতরে বসে খারাপ link-এ click করলে NAT কিছু করবে না।
- NAT কিছু পরীক্ষা করে না, শুধু ঠিকানা বদলায়।
- IPv6-এ সাধারণত NAT-ই থাকে না। তখন যাঁরা NAT-কে দেয়াল ভাবতেন, তাঁরা খালি মাঠে।

দেয়াল চাইলে firewall-এ লিখুন। NAT ঠিকানার অভাব মেটানোর কৌশল।

## বলুন তো?

(ক) দোকানের দুটি phone একসাথে একই ভিডিও দেখছে, একই server থেকে। উত্তরগুলো কেন মিশে যায় না?
(খ) রাউটার হঠাৎ restart হলো, ২০ সেকেন্ডে ফিরে এল। ভিডিও call কেটে গেল কেন, কিন্তু website আবার খুলল কেন?
(গ) `ping`-এ তো port নেই। তাহলে দুজন একসাথে ping দিলে কেরানি চেনেন কীভাবে?

::: details উত্তর দেখুন
**(ক)** বাইরে দুটির port আলাদা। উত্তর আসে আলাদা port-এ, কেরানি খাতা দেখে ঠিক phone-এ দেন।

**(খ)** খাতাটি রাউটারের memory-তে, restart-এ মুছে গেছে। চলমান call-এর উত্তরগুলো আর কার তা কেউ জানে না। Website প্রতিবার নতুন আলাপ খুলতে পারে, তাই নতুন লাইন লেখা হয়ে যায়।

**(গ)** `ping`-এর চিঠিতে একটি `id` নম্বর থাকে (`tcpdump`-এর লাইনে `id` লেখা অংশটি)। Port-এর বদলে সেটিই সূত্র নম্বর।
:::

## সাধারণ ভুল

**১. "Connected" দেখে বিশ্বাস করা।** সবুজ বাতি শুধু বলে, "কেউ আমাকে খারাপ খবর দেয়নি।" শেষ কবে সত্যিই কিছু এসেছিল, পর্দায় সেটি দেখান।

**২. `send` সফল মানে পৌঁছেছে ভাবা।** পৌঁছেছে কি না, শুধু ওপারের program বলতে পারে।

**৩. একটি যন্ত্রের পেছনে সব বসিয়ে port ফুরিয়ে ফেলা।** এক public ঠিকানা থেকে একই গন্তব্যে হাজার হাজার ছোট connection খুললে port শেষ হয়, আর নতুনগুলো ঝোলে। Cloud-এর NAT gateway-তে এটি বাস্তব ঘটনা। ওষুধ হলো একই connection বারবার ব্যবহার করা, যা [অধ্যায় ২০](./tcp-close)-এ দেখব।

## পাঁচ লাইনে সারাংশ

1. NAT ভেতরের ঠিকানা বদলে রাউটারের public ঠিকানা বসায়, তাই বাইরে পুরো দোকান একজন।
2. কে কোনজন তা মনে রাখে port দিয়ে, `conntrack` নামের একটি খাতায়।
3. অনেকক্ষণ চুপ থাকলে লাইন মুছে যায়, আর দুই মাথার কেউ সঙ্গে সঙ্গে জানতে পারে না।
4. ওষুধ: ৩০ থেকে ৬০ সেকেন্ড পরপর heartbeat, আর দরকারি জিনিসে প্রাপ্তিস্বীকার।
5. NAT ঠিকানার কৌশল, নিরাপত্তার দেয়াল নয়।

## নিজেকে যাচাই করুন

**১. রাউটারের নিয়মে লেখা `ip saddr 192.168.1.0/24 oifname "wan" masquerade`। রিনা নতুন একটি ঘর খুললেন, `192.168.2.0/24`। নতুন ঘর থেকে রান্নাঘর পাওয়া যায়, internet পাওয়া যায় না। কেন?**

::: details উত্তর
নিয়মটি শুধু `192.168.1.` থেকে আসা packet বদলায়। নতুন ঘরের packet আসল ঠিকানা (`192.168.2.x`) নিয়েই বাইরে চলে যায়। হয়তো website পর্যন্ত পৌঁছায়ও, কিন্তু উত্তর ফেরার পথ নেই, কারণ internet-এ `192.168.2.x` বলে কেউ নেই। নিয়মে নতুন পাড়াটি যোগ করতে হবে, বা `ip saddr` অংশটি বাদ দিতে হবে।
:::

**২. রান্নাঘরের পর্দার লেখক বললেন, "আমি প্রতি ১০ মিনিটে heartbeat দিই, তবু হারায়।" কী দেখতে বলবেন?**

::: details উত্তর
পথের সবচেয়ে অধৈর্য খাতাটির মেয়াদ কত। দোকানের রাউটার, ISP-র NAT, website-এর load balancer, প্রত্যেকের আলাদা মেয়াদ, আর সবচেয়ে ছোটটিই জেতে। সেটি ৫ মিনিট হলে ১০ মিনিটের heartbeat বৃথা। ৩০ থেকে ৬০ সেকেন্ডে নামান।
:::

## হাতে-কলমে

কেরানি সেজে নিজেই একটি NAT খাতা লিখুন Python-এ। তিনটি কাজ: `out()` ভেতরের চিঠির ঠিকানা বদলাবে, `back()` উত্তরটি ঠিক জনের কাছে ফেরাবে, আর মেয়াদ পেরোলে লাইন মুছবে। সময় নিজের হাতে দিন (`now`), যেন অপেক্ষা করতে না হয়।

::: details সমাধান
```python [clerk.py]
class Clerk:
    def __init__(self, public, patience):
        self.public, self.patience = public, patience
        self.book = {}  # (outside port, far end) -> [who is inside, last heard]

    def out(self, inside, far, now):
        self.forget(now)
        for (port, end), line in self.book.items():
            if line[0] == inside and end == far:
                line[1] = now
                return self.public, port
        port = inside[1]
        while (port, far) in self.book:  # somebody has this number already
            port += 1
        self.book[port, far] = [inside, now]
        return self.public, port

    def back(self, far, port, now):
        self.forget(now)
        line = self.book.get((port, far))
        if not line:
            return "nobody here by that number"
        line[1] = now
        return line[0]

    def forget(self, now):
        self.book = {key: line for key, line in self.book.items() if now - line[1] <= self.patience}


web = ("198.51.100.80", 80)
clerk = Clerk("203.0.113.10", patience=300)
print("counter leaves as", clerk.out(("192.168.1.10", 40000), web, now=0))
print("kitchen leaves as", clerk.out(("192.168.1.11", 40000), web, now=1))
print("answer to 40000  ", clerk.back(web, 40000, now=2))
print("answer to 40001  ", clerk.back(web, 40001, now=3))
print("after 200 seconds", clerk.back(web, 40001, now=203))
print("after 400 more   ", clerk.back(web, 40001, now=603))
print("a stranger knocks", clerk.back(("192.0.2.66", 4444), 40000, now=603))
```

```bash
python3 clerk.py
```

```text [আউটপুট]
counter leaves as ('203.0.113.10', 40000)
kitchen leaves as ('203.0.113.10', 40001)
answer to 40000   ('192.168.1.10', 40000)
answer to 40001   ('192.168.1.11', 40000)
after 200 seconds ('192.168.1.11', 40000)
after 400 more    nobody here by that number
a stranger knocks nobody here by that number
```

চতুর্থ লাইন থেকে ষষ্ঠ লাইনে রিনার পুরো দুপুর আছে। ২০০ সেকেন্ড পরে উত্তর পৌঁছেছে, কারণ মেয়াদ ৩০০। আরও ৪০০ সেকেন্ড চুপ থাকার পর একই উত্তর "এই নম্বরে কেউ নেই"। আর শেষ লাইনে অচেনা কেউ দরজায় টোকা দিয়ে ফিরে গেছেন। তাঁকে ঢুকতে দিতে হলে খাতায় হাতে একটি লাইন লিখে রাখতে হয়। সেটিই [পরের অধ্যায়](./port-forwarding)।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `conntrack`-এর একটি লাইনের দুই অর্ধেক কী বলে?
- দুজন একই port চাইলে রাউটার কী করে?
- Website বলল "sent", পর্দা বলল "Connected", তবু অর্ডার নেই। তিন পক্ষের প্রত্যেকে কী জানত?
- NAT কেন firewall নয়, দুটি কারণ দিন।
