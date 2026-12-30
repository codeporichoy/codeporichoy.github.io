# ২০. বিদায় বলা: TIME_WAIT আর ফুরানো port

> **এই অধ্যায় শেষে পারবেন:** একটি TCP আলাপ কীভাবে শেষ হয় তা packet ধরে বলতে, `TIME_WAIT` আর `CLOSE_WAIT` দেখে কোনটি স্বাভাবিক আর কোনটি code-এর ভুল তা চিনতে, আর "Cannot assign requested address"-এ থেমে যাওয়া program বাঁচাতে।
>
> **আগে জানা দরকার:** [Port](./ports), [TCP handshake](./tcp-handshake)

## ঘটনাটি: ঈদের রাতে টাকা নেওয়া বন্ধ

ঈদের আগের রাত। Online-এ অর্ডারের বন্যা। রিনার অর্ডার server প্রতিটি অর্ডারের জন্য একটি payment service-কে জিজ্ঞেস করে, "টাকা এসেছে?"

রাত নয়টা পর্যন্ত চমৎকার। তারপর log-এ একটি অচেনা বাক্য:

```text
OSError: [Errno 99] Cannot assign requested address
```

এক মিনিটের মতো সব অর্ডার ব্যর্থ। তারপর নিজে থেকে ঠিক, কয়েকশো অর্ডার যায়, আবার বন্ধ। ঢেউয়ের মতো।

Payment service-এর লোকেরা বললেন, "আপনাদের কাছ থেকে তো কোনো অনুরোধই আসছে না, আমরা বসে আছি।" CPU, memory, disk সব খালি। রাফি server restart করলেন, দুই মিনিট ভালো, তারপর আবার।

বার্তাটি বলছে "address" দেওয়া যাচ্ছে না। অথচ কোনো ঠিকানা বদলায়নি। ফুরিয়েছে অন্য কিছু, আর তা ফুরিয়েছে কারণ রাফির program প্রতিবার **ভদ্রভাবে বিদায় নিয়েছে**।

## সহজ উপমা: "রাখি?" "আচ্ছা, রাখি"

ফোন শেষ করার ভদ্র নিয়মে দুজনকেই বলতে হয়। একজন বলেন, "আমার কথা শেষ।" ওপার বলেন, "আচ্ছা।" হয়তো তাঁর আরও দুটি কথা আছে, বলে নেন। তারপর তিনিও বলেন, "আমারও শেষ।" প্রথমজন বলেন, "আচ্ছা।"

কিন্তু শেষ "আচ্ছা"-টি যদি ওপারে না পৌঁছায়? তিনি আবার বলবেন, "আমারও শেষ, শুনতে পেলেন?" তাই যিনি শেষ "আচ্ছা" বলেছেন, তাঁর সঙ্গে সঙ্গে ফোন নামিয়ে রাখা ঠিক নয়। একটু কানে ধরে রাখা দরকার, যদি ওপার আবার বলেন।

ওই "একটু কানে ধরে রাখা"-র নাম **TIME_WAIT**।

## বিদায়ের packet-গুলো

```bash
lab shop > /dev/null
on counter ping -c 1 rinacafe.example > /dev/null
timed counter eth0 "tcp port 80" on counter curl -s -o /dev/null http://198.51.100.80/ | tail -3
on counter ss -tan | tail -n +2 | tr -s ' '
```

```text [নমুনা আউটপুট]
00.040  counter.53700 > web.80: Flags [F.], seq 78, ack 256, win 63, length 0
00.060  web.80 > counter.53700: Flags [F.], seq 256, ack 79, win 64, length 0
00.060  counter.53700 > web.80: Flags [.], ack 257, win 63, length 0
TIME-WAIT 0 0 192.168.1.10:53700 198.51.100.80:80
```

- `[F.]` কাউন্টার থেকে: **FIN**, "আমার আর কিছু বলার নেই।"
- `[F.]` website থেকে: একই packet-এ দুটি কথা, "আচ্ছা" (ack) আর "আমারও শেষ" (FIN)।
- `[.]` কাউন্টার: শেষ "আচ্ছা"।

আর নিচে `ss`-এর লাইনটি: আলাপ শেষ, `curl` program-ও আর নেই, তবু তালিকায় `TIME-WAIT`। কাউন্টারের operating system ফোনটি কানে ধরে আছে।

```mermaid
sequenceDiagram
    participant C as কাউন্টার (আগে বিদায় নিল)
    participant W as Website
    C->>W: FIN, "আমার শেষ"
    Note over W: CLOSE_WAIT: program-এর close() করার অপেক্ষা
    W->>C: ACK + FIN, "আচ্ছা, আমারও শেষ"
    C->>W: ACK, "আচ্ছা"
    Note over C: TIME_WAIT, ৬০ সেকেন্ড
    Note over W: সঙ্গে সঙ্গে মুক্ত
```

দুটি জিনিস মনে রাখুন, পুরো অধ্যায় এর ওপর দাঁড়িয়ে:

1. **যে আগে বিদায় নেয়, TIME_WAIT তার ঘাড়ে।** ওপার সঙ্গে সঙ্গে মুক্ত।
2. **Linux-এ এর মেয়াদ ৬০ সেকেন্ড**, আর এটি বদলানোর কোনো setting নেই।

৬০ সেকেন্ডের আরেকটি কারণ আছে। পুরোনো আলাপের কোনো packet পথে ঘুরপাক খেয়ে দেরিতে এলে, আর এর মধ্যে ঠিক ওই চারটি পরিচয় (দুই ঠিকানা, দুই port) দিয়ে নতুন আলাপ শুরু হয়ে গেলে, পুরোনো data নতুন আলাপে ঢুকে যেতে পারত। TIME_WAIT ততক্ষণ নম্বরটি আটকে রাখে।

তাই TIME_WAIT কোনো রোগ নয়, সুস্থ বিদায়ের চিহ্ন। সমস্যা হয় যখন **খুব তাড়াতাড়ি অনেকগুলো** জমে।

## রহস্যটি ল্যাবে

[Port অধ্যায়ে](./ports) দেখেছেন, প্রতিটি নতুন আলাপে নিজের দিকে একটি ক্ষণস্থায়ী port লাগে, প্রায় ২৮ হাজারের একটি থলি থেকে। সেই থলি খালি করতে ল্যাবে সময় লাগবে, তাই থলিটাই ছোট করি, মাত্র ২০টি:

```bash
on kitchen sh -c 'echo "50000 50019" > /proc/sys/net/ipv4/ip_local_port_range'
```

আর রাফির program। প্রতিটি অর্ডারে নতুন connection, কাজ শেষে `close()`, সব নিয়মমতো:

```python [pay.py]
import socket

paid = 0
for order in range(1, 31):
    try:
        line = socket.create_connection(("198.51.100.80", 80), timeout=3)
        line.sendall(b"GET /menu.json HTTP/1.1\r\nHost: rinacafe.example\r\n\r\n")
        line.recv(2000)
        line.close()
        paid += 1
    except OSError as problem:
        print("order", order, "failed:", problem)
        break
print(paid, "orders paid")
```

```bash
on kitchen python3 pay.py; sleep 0.3
on kitchen ss -tan | awk 'NR > 1 {print $1}' | sort | uniq -c
on kitchen ss -tano | sed -n 2,4p | tr -s ' '
```

```text [নমুনা আউটপুট]
order 21 failed: [Errno 99] Cannot assign requested address
20 orders paid
     20 TIME-WAIT
TIME-WAIT 0 0 192.168.1.11:50000 198.51.100.80:80 timer:(timewait,59sec,0)
TIME-WAIT 0 0 192.168.1.11:50001 198.51.100.80:80 timer:(timewait,59sec,0)
TIME-WAIT 0 0 192.168.1.11:50002 198.51.100.80:80 timer:(timewait,59sec,0)
```

২০টি গেল, ২১ নম্বরে ঈদের রাতের সেই বাক্য। `ss` দেখাচ্ছে কুড়িটি আলাপ `TIME-WAIT`-এ, প্রতিটির পাশে ঘড়ি, আর প্রতিটির port `50000`, `50001`, ... থলির সব নম্বর ৬০ সেকেন্ডের জন্য আটক।

এখন "address" শব্দটির মানে পরিষ্কার। Operating system-এর কাছে "address" মানে ঠিকানা **আর port**-এর জোড়া। "নতুন আলাপের জন্য দেওয়ার মতো কোনো জোড়া হাতে নেই", এটুকুই সে বলেছে। আর payment service সত্যিই কিছু দেখেনি: packet বেরোয়ইনি।

বাস্তবের অঙ্ক: ২৮,২৩২টি port, প্রতিটি আটকে থাকে ৬০ সেকেন্ড। তাই **একটি গন্তব্যে** টেকসইভাবে সেকেন্ডে সর্বোচ্চ ২৮,২৩২ ÷ ৬০ = প্রায় ৪৭০টি নতুন আলাপ। এর বেশি হলে থলি একসময় ফুরাবেই, আর ঢেউয়ের মতো থামবে-চলবে। (সীমাটি প্রতি গন্তব্যে আলাদা, কারণ পরিচয় চারটি জিনিসে। অন্য website-এ তখনও যাওয়া যায়।)

### আসল সমাধান: ফোন কেটে আবার করবেন না

একই মানুষকে তিনশো প্রশ্ন করার জন্য তিনশোবার ফোন করেন কেউ? একবার করুন, প্রশ্নগুলো একে একে করুন:

```python [pay_once.py]
import http.client

line = http.client.HTTPConnection("198.51.100.80", 80, timeout=3)
paid = 0
for order in range(300):
    line.request("GET", "/menu.json")
    line.getresponse().read()  # read it all, then the line is free for the next one
    paid += 1
line.close()
print(paid, "orders paid")
```

থলি এখনও আটকে, তাই laptop থেকে চালাই, সেখানেও মাত্র ২০টি port:

```bash
on laptop sh -c 'echo "50000 50019" > /proc/sys/net/ipv4/ip_local_port_range'
on laptop python3 pay_once.py; sleep 0.3
echo "ports used: $(on laptop ss -tan | grep -c ':80 ')"
```

```text [আউটপুট]
300 orders paid
ports used: 1
```

তিনশো অর্ডার, একটি port। উপরি পাওনা: ২৯৯টি [handshake](./tcp-handshake) বেঁচেছে, তাই প্রতিটি অর্ডারও দ্রুত। এর নাম **keep-alive** বা connection reuse। বাস্তবে একসাথে অনেক কাজ চলে বলে কয়েকটি খোলা লাইনের একটি ঝুড়ি রাখা হয়, **connection pool**। প্রায় সব ভালো HTTP আর database library-তে তা আছে, শুধু ব্যবহার করতে হয়:

- Python-এ `requests.get(...)` বারবার নয়, একটি `requests.Session()` বানিয়ে `session.get(...)`।
- Node.js-এ `fetch` নিজেই লাইন বাঁচায়, তবে উত্তরের body পুরোটা পড়ে নিলে তবেই।
- Database-এ প্রতি query-তে নতুন connection নয়, একটি pool।

ঈদের রাতে code বদলানোর সময় না থাকলে একটি জরুরি ওষুধ আছে, `net.ipv4.tcp_tw_reuse=1`: যে port এক সেকেন্ডের বেশি TIME_WAIT-এ আছে, নতুন আলাপে সেটি আবার ব্যবহার করো। নতুন আলাপের গায়ে সময় লেখা থাকে বলে পুরোনো data মিশে যাওয়ার ভয় নেই:

```bash
on kitchen sysctl -w net.ipv4.tcp_tw_reuse=1
sleep 1.2
on kitchen python3 pay.py
```

```text [আউটপুট]
net.ipv4.tcp_tw_reuse = 1
order 21 failed: [Errno 99] Cannot assign requested address
20 orders paid
```

(তিরিশের মধ্যে ২০টি গেল, কারণ আমাদের থলিতে মোটে ২০টি আর সব এক সেকেন্ডের ভেতরে ফুরাল। আগে এক মিনিট শূন্য থাকত, এখন প্রতি সেকেন্ডে ২০।) এটি রাত পার করার ব্যবস্থা, চিকিৎসা নয়।

## যেটি সত্যিই রোগ: CLOSE_WAIT

এবার উল্টো দিক। ওপার বিদায় বলেছে, আপনার operating system "আচ্ছা" বলেছে, আর এখন অপেক্ষা করছে কখন আপনার **program** বলবে "আমারও শেষ", মানে `close()` ডাকবে। এই অবস্থাটির নাম **CLOSE_WAIT**। এর কোনো মেয়াদ নেই। Program ভুলে গেলে সে চিরকাল অপেক্ষা করে।

একটি ভুলোমনা server:

```python [forgetful.py]
import socket

door = socket.create_server(("", 7000))
kept = []
while True:
    guest, who = door.accept()
    guest.sendall(b"thanks\n")
    kept.append(guest)  # and never guest.close()
```

```bash
on web python3 forgetful.py &
sleep 0.5
for n in 1 2 3 4; do on laptop nc -N -w 1 198.51.100.80 7000 < /dev/null; done
sleep 5
on web ss -tanp 'sport = :7000' | tr -s ' '
```

```text [নমুনা আউটপুট]
thanks
thanks
thanks
thanks
State Recv-Q Send-Q Local Address:Port Peer Address:Port Process
LISTEN 0 128 0.0.0.0:7000 0.0.0.0:* users:(("python3",pid=204,fd=3))
CLOSE-WAIT 1 0 198.51.100.80:7000 203.0.113.10:50018 users:(("python3",pid=204,fd=5))
CLOSE-WAIT 1 0 198.51.100.80:7000 203.0.113.10:50008 users:(("python3",pid=204,fd=4))
CLOSE-WAIT 1 0 198.51.100.80:7000 203.0.113.10:50014 users:(("python3",pid=204,fd=6))
CLOSE-WAIT 1 0 198.51.100.80:7000 203.0.113.10:50000 users:(("python3",pid=204,fd=7))
```

অতিথিরা চলে গেছেন পাঁচ সেকেন্ড আগে, আর server চারটি লাইন আঁকড়ে আছে। (`Recv-Q`-এর ১ হলো না-তোলা বিদায়টি, মানে FIN।) শেষ ঘরে program-এর নাম, আর `fd=` নম্বর: প্রতিটি খোলা লাইন একটি **file descriptor** খায়। একটি program-এর জন্য এর সীমা অনেক সময় ১,০২৪। তাই এই server কয়েক ঘণ্টা বা কয়েক দিন ভালো চলবে, তারপর একদিন `Too many open files` বলে নতুন কাউকে নেবে না। Restart দিলে আবার কিছুদিন ভালো। পরিচিত লাগছে?

| | `TIME_WAIT` | `CLOSE_WAIT` |
| --- | --- | --- |
| মানে | আমি আগে বিদায় নিয়েছি, একটু কানে ধরে আছি | ওপার বিদায় নিয়েছে, আমার program এখনও `close()` করেনি |
| কে ছাড়াবে | Operating system, ৬০ সেকেন্ডে | শুধু program |
| অনেক জমলে | প্রতিবার নতুন connection খুলছেন, reuse করুন | Code-এ bug, `close()` খুঁজুন |

Python-এ `with` লিখলে ভুলে যাওয়ার উপায় থাকে না, error হলেও বন্ধ হয়। অন্য ভাষায় `finally`, `defer`, `using`, একই কাজ।

## Restart করলে "Address already in use"

আরেকটি চেনা যন্ত্রণা। Server বন্ধ করে সঙ্গে সঙ্গে চালু করলেন, বলল port ব্যস্ত, অথচ `ss -l`-এ কেউ নেই:

```python [once.py]
import socket

door = socket.socket()
door.bind(("", 7100))
door.listen()
guest, who = door.accept()
guest.close()  # the server says goodbye first
print("served one guest, going home")
```

```bash
on web python3 once.py &
sleep 0.4; on laptop nc -w 2 198.51.100.80 7100 < /dev/null; sleep 0.3
on web python3 once.py 2>&1 | tail -1
on web ss -tan 'sport = :7100' | tail -n +2 | tr -s ' '
```

```text [নমুনা আউটপুট]
served one guest, going home
OSError: [Errno 98] Address already in use
TIME-WAIT 0 0 198.51.100.80:7100 203.0.113.10:50004
```

আসামি সেই TIME_WAIT। এবার server আগে বিদায় নিয়েছে, তাই স্মৃতিটি তার ঘাড়ে, আর Linux সাবধানী হয়ে ওই port-এ কাউকে বসতে দিচ্ছে না। কান পাতার বেলায় এই সাবধানতার দরকার প্রায় নেই, তাই server-রা দরজায় বসার আগে বলে দেয় `SO_REUSEADDR`: "পুরোনো বিদায়ের স্মৃতি থাকলেও বসতে দাও।" প্রায় সব web server আর framework তা নিজে করে, Python-এর `socket.create_server()`-ও। নিজে `socket()` দিয়ে লিখলে এই এক লাইন যোগ করুন, `bind`-এর আগে:

```python
door.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
```

(নামটি শুনে ভয় লাগে, দুটি program কি একই দরজায় বসে যাবে? Linux-এ না। যতক্ষণ একজন সত্যিই কান পেতে আছেন, দ্বিতীয়জন তখনও `already in use` পাবেন।)

## অভদ্র বিদায়: RST

সবাই FIN দিয়ে যায় না। **RST** মানে ফোন আছাড় মারা: "আলাপ বাতিল, যা পথে ছিল তা-ও।" কখন দেখবেন:

- দরজায় কেউ নেই (`Connection refused`)।
- যার সাথে আলাপ, সে ভুলে গেছে: server restart হয়েছে, বা মাঝের [NAT-এর খাতা](./nat) মুছেছে।
- Program না পড়েই বন্ধ করেছে, টেবিলে তখনও না-পড়া data।

Program-এ এর নাম `Connection reset by peer`। আর আপনি যদি এমন লাইনে লিখতে যান যা ওপার আগেই ছেড়েছে, পাবেন `Broken pipe`। দুটিই বলে "আলাপ শেষ", কোনোটিই বলে না আপনার শেষ কথাটি পৌঁছেছিল কি না।

## বলুন তো?

(ক) একটি ব্যস্ত website-এর server-এ ৩০ হাজার TIME_WAIT। Port ফুরিয়ে যাওয়ার ভয় আছে?
(খ) `ss -tan`-এ CLOSE_WAIT ঘণ্টায় ৫০ করে বাড়ছে। Network team-কে ডাকবেন, নাকি programmer-কে?
(গ) দুটি আলাদা payment service-এ (আলাদা ঠিকানা) সেকেন্ডে ৪০০ করে নতুন আলাপ। ফুরাবে?

::: details উত্তর দেখুন
**(ক)** Server হিসেবে প্রায় না। তার দিকের port একটাই (৪৪৩), আলাদা হয় গ্রাহকদের দিক। প্রতিটি TIME_WAIT-এ সামান্য memory লাগে, এটুকুই। ভয় তার, যে **ডাকে**।

**(খ)** Programmer-কে। CLOSE_WAIT মানে ওপারের বিদায় পৌঁছেছে, network কাজ সেরেছে। কোথাও একটি `close()` বাদ, প্রায়ই error-এর পথে।

**(গ)** না। পরিচয়ে গন্তব্যও আছে, তাই একই port দুই গন্তব্যে একসাথে চলে। প্রতি গন্তব্যে সীমা প্রায় ৪৭০, আর এখানে ৪০০। তবে সীমার কাছে, আর মাঝে NAT থাকলে তার থলিও আলাদা করে হিসাব করতে হবে।
:::

## সাধারণ ভুল

**১. TIME_WAIT দেখেই ভয় পেয়ে "মুছে ফেলার" setting খোঁজা।** পুরোনো লেখায় `tcp_tw_recycle`-এর কথা পাবেন। সেটি NAT-এর পেছনের গ্রাহকদের আলাপ নষ্ট করত বলে Linux থেকে বাদ দেওয়া হয়েছে। জমার **কারণ** সারান।

**২. প্রতি অনুরোধে নতুন client বানানো।** `requests.get` একটি loop-এ, বা প্রতি query-তে নতুন database connection। একা পরীক্ষায় ঠিক, ঈদের রাতে নয়।

**৩. উত্তরের body না পড়ে ছেড়ে দেওয়া।** লাইনে না-পড়া data থাকলে সেটি আবার ব্যবহার করা যায় না, library বাধ্য হয়ে নতুন লাইন খোলে। Status দেখেই চলে যাবেন না, পড়ে নিন বা বন্ধ করুন।

## পাঁচ লাইনে সারাংশ

1. বিদায় দুই দিক থেকেই লাগে: FIN, ACK, FIN, ACK (মাঝের দুটি প্রায়ই এক packet-এ)।
2. যে আগে বিদায় নেয় তার কাছে TIME_WAIT থাকে ৬০ সেকেন্ড, আর একটি port আটকে রাখে।
3. এক গন্তব্যে সেকেন্ডে প্রায় ৪৭০-এর বেশি নতুন আলাপ খুললে port ফুরায়: `Cannot assign requested address`।
4. ওষুধ connection reuse বা pool, জরুরি অবস্থায় `tcp_tw_reuse=1`।
5. CLOSE_WAIT জমা মানে code `close()` ভুলেছে; TIME_WAIT স্বাভাবিক, CLOSE_WAIT রোগ।

## নিজেকে যাচাই করুন

**১. রাফি port-এর থলি বাড়িয়ে ১০২৪ থেকে ৬৫৫৩৫ করলেন। কতটা লাভ হলো?**

::: details উত্তর
৬৪,৫১২ ÷ ৬০ = সেকেন্ডে প্রায় ১,০৭৫টি, আগের দ্বিগুণের একটু বেশি। আগামী ঈদে আবার একই রাত আসবে। তা ছাড়া এখন ৫০০০ বা ৮০৮০-র মতো নম্বরও ক্ষণস্থায়ী কাজে চলে যেতে পারে, আর তখন আপনার নিজের server চালু হতে গিয়ে `already in use` পাবে। Reuse করলে দশটি port-এই চলত।
:::

**২. একটি program প্রতি শুক্রবার `Too many open files` দিয়ে মরে। Restart-এ ঠিক হয়। কোন কমান্ডে সোমবারেই ধরবেন?**

::: details উত্তর
`ss -tanp | grep CLOSE-WAIT | grep <program>`, দিনে দুবার গুনে লিখে রাখুন। সংখ্যা শুধু বাড়ে, কমে না, এমন হলে ফুটো পাওয়া গেছে। `ls /proc/<pid>/fd | wc -l` সব ধরনের খোলা জিনিসের মোট হিসাব দেয়, file-এর ফুটোও ধরা পড়ে।
:::

## হাতে-কলমে

নিজের একটি ছোট connection pool লিখুন। সর্বোচ্চ ৩টি লাইন খুলবে; কেউ চাইলে খালি একটি দেবে, না থাকলে অপেক্ষা করাবে; কাজ শেষে ফেরত নেবে। ৮ জন কর্মী (thread) মিলে ১২০টি অর্ডার করুক, আর শেষে বলুক মোট কতটি লাইন খোলা হয়েছিল।

::: details সমাধান
```python [pool.py]
import http.client
import queue
import threading


class Pool:
    def __init__(self, host, size):
        self.host, self.opened = host, 0
        self.basket = queue.Queue()
        for _ in range(size):
            self.basket.put(None)  # an empty place, no line yet

    def ask(self, path):
        line = self.basket.get()  # waits here when all lines are busy
        try:
            if line is None:
                line = http.client.HTTPConnection(self.host, 80, timeout=3)
                self.opened += 1
            line.request("GET", path)
            return line.getresponse().read()
        except OSError:
            line.close()
            line = None  # broken: give back an empty place, not a dead line
            raise
        finally:
            self.basket.put(line)


pool = Pool("198.51.100.80", size=3)
answers = []


def worker():
    for _ in range(15):
        answers.append(pool.ask("/menu.json"))


workers = [threading.Thread(target=worker) for _ in range(8)]
for person in workers:
    person.start()
for person in workers:
    person.join()
print(len(answers), "orders paid over", pool.opened, "lines")
```

```bash
on counter python3 pool.py
```

```text [আউটপুট]
120 orders paid over 3 lines
```

`except`-এর ভেতরের দুটি লাইন সবচেয়ে জরুরি। ভাঙা লাইন ঝুড়িতে ফেরত দিলে পরের জন সেটি পেয়ে error খাবেন, আর তার পরের জনও। আসল library-গুলোর pool-এ আরও থাকে: অনেকক্ষণ পড়ে থাকা লাইন ফেলে দেওয়া (কারণ [NAT ভুলে যায়](./nat)), আর অপেক্ষার একটি সীমা।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- TIME_WAIT কার কাছে থাকে, কতক্ষণ, কেন?
- "Cannot assign requested address"-এ আসলে কী ফুরিয়েছে?
- CLOSE_WAIT জমলে কোথায় খুঁজবেন?
- Restart-এর পরে `already in use` আসে কেন, এক লাইনের ওষুধ কী?

---

**পরের অধ্যায়:** [Socket code: TCP-তে বার্তার সীমা নেই](./sockets)
