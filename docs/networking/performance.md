# ৬৩. দ্রুত server, ধীর পাতা: গতির আসল হিসাব

> **এই অধ্যায় শেষে পারবেন:** একটি ধীর পাতার সময়কে যাওয়া-আসার সংখ্যায় ভাগ করতে, server না বাড়িয়ে পাতা বিশ গুণ দ্রুত করতে, আর "প্রতিবার ঠিক ৪০ মিলিসেকেন্ড" দেখলেই কারণটি চিনতে।
>
> **আগে জানা দরকার:** [একটি click-এর যাত্রা](./one-click), [TCP handshake](./tcp-handshake), [TCP-র গতি](./tcp-speed)

## ঘটনাটি: ভালো database, খারাপ পাতা

রিনার website-এ "আমার order" পাতাটি আগে চোখের পলকে খুলত। গত সপ্তাহে database সরানো হলো দূরের একটি বড়, দামি, দ্রুত server-এ। এখন পাতাটি খুলতে দেড় সেকেন্ড।

Database-এর দল খাতা দেখাল: প্রতিটি প্রশ্নের উত্তর তারা দেয় এক মিলিসেকেন্ডের কমে। Network-এর দল দেখাল: লাইন ১ Gbps, দুই ভাগও ভরে না। Program-এর দল বলল, code তো এক অক্ষর বদলায়নি।

তিনজনই সত্যি বলছেন। তাহলে দেড় সেকেন্ড থাকছে কোথায়?

তুহিন একটি প্রশ্ন করলেন, "একটি পাতার জন্য তোমরা database-এর কাছে **কয়বার** যাও?"

## সহজ উপমা: বাজারের ফর্দ

বাজার বাসা থেকে বিশ মিনিটের হাঁটা। কুড়িটি জিনিস লাগবে।

- একবার গিয়ে আলু আনলেন। ফিরে এসে আবার গেলেন, পেঁয়াজ। এভাবে কুড়িবার। দোকানদার প্রতিবার এক সেকেন্ডে জিনিস দেন, তবু দিন শেষ।
- ফর্দ লিখে একবার গেলেন, কুড়িটি নিয়ে ফিরলেন। চল্লিশ মিনিট।

দোকানদারকে দ্বিগুণ দ্রুত করলে প্রথম উপায়ে লাভ শূন্যের কাছাকাছি। রাস্তা চওড়া করলেও না, কারণ আপনি তো একা হাঁটছেন। কমাতে হবে **হাঁটার সংখ্যা**, নয়তো **দূরত্ব**।

Network-এ একবার যাওয়া-আসার সময়ই [RTT](./tcp-speed)। বেশির ভাগ ধীর পাতার রোগ gigabit-এ নয়, এই গুণে:

> মোট অপেক্ষা ≈ যাওয়া-আসার সংখ্যা × RTT

## ল্যাবে: একই কুড়িটি order, চারভাবে

`app` আর `db`-র মাঝে যাওয়া-আসায় ৪০ মিলিসেকেন্ড। পাতায় কুড়িটি order:

```python [page.py]
import socket
import time
from concurrent.futures import ThreadPoolExecutor

DB = ("10.0.0.60", 5432)
orders = range(1, 21)

def ask_alone(i):                                # open a door, ask, close it
    with socket.create_connection(DB) as s:
        s.sendall(f"get {i}\n".encode())
        return s.makefile().readline()

def new_door_every_time():
    return [ask_alone(i) for i in orders]

def one_door():
    with socket.create_connection(DB) as s:
        answers, out = s.makefile(), []
        for i in orders:
            s.sendall(f"get {i}\n".encode())
            out.append(answers.readline())       # wait here, then ask the next one
        return out

def all_at_once():
    with ThreadPoolExecutor(20) as pool:
        return list(pool.map(ask_alone, orders))

def one_question():
    with socket.create_connection(DB) as s:
        s.sendall(("get " + ",".join(map(str, orders)) + "\n").encode())
        return s.makefile().readline().split()

for way in (new_door_every_time, one_door, all_at_once, one_question):
    begin = time.perf_counter()
    count = len(way())
    print(f"{way.__name__:<20} {count} orders in {(time.perf_counter() - begin) * 1000:5.0f} ms")
```

```bash
lab apart
on app python3 page.py
```

```text [নমুনা আউটপুট]
app 10.0.0.10 --- 40 ms there and back --- db 10.0.0.60 (port 5432: ask "get 7" or "get 7,8,9")
new_door_every_time  20 orders in  1617 ms
one_door             20 orders in   844 ms
all_at_once          20 orders in    86 ms
one_question         20 orders in    81 ms
```

একই database, একই তার, একই কুড়িটি উত্তর। হিসাবটি মিলিয়ে নিন:

- **প্রতিবার নতুন দরজা:** [handshake](./tcp-handshake) একবার, প্রশ্ন একবার, মানে প্রতি order-এ দুই যাওয়া-আসা। ২০ × ২ × ৪০ = ১৬০০।
- **এক দরজা:** handshake একবার, তারপর কুড়িটি প্রশ্ন। ২১ × ৪০ = ৮৪০।
- **সব একসাথে:** কুড়িজন পাশাপাশি হাঁটলেন। সময় একজনের সমান: ৮০।
- **এক ফর্দ:** এক দরজা, এক প্রশ্ন। ৮০।

রাফির code ছিল প্রথমটির মতো। একটি loop, ভেতরে database। এই রোগের নাম **N+1**: তালিকা আনতে একটি প্রশ্ন, তারপর তালিকার প্রতিটির জন্য আরেকটি ([Database-এর বইয়ে](/database/) বিস্তারিত)।

কিন্তু code তো বদলায়নি, আগে ধীর ছিল না কেন? আগে database ছিল পাশের যন্ত্রে:

```bash
on db tc qdisc del dev eth0 root
on app python3 page.py
```

```text [নমুনা আউটপুট]
new_door_every_time  20 orders in     5 ms
one_door             20 orders in     1 ms
all_at_once          20 orders in     4 ms
one_question         20 orders in     0 ms
```

RTT প্রায় শূন্য হলে চল্লিশবার হাঁটাও কয়েক মিলিসেকেন্ড। রোগটি **ছিলই**, দূরত্ব শুধু সেটি দেখিয়ে দিয়েছে। Laptop-এ সব এক যন্ত্রে চলে, তাই developer-রা এটি টের পান সবার শেষে। একটি অভ্যাস: নিজের যন্ত্রে মাঝে মাঝে ইচ্ছে করে ২০ মিলিসেকেন্ড দেরি যোগ করে (`tc … netem delay`) পাতাগুলো খুলে দেখুন।

## কোন ওষুধ কখন

| ওষুধ | কী বাঁচে | সাবধান |
|---|---|---|
| এক প্রশ্নে অনেক (batch, `IN (…)`, join) | প্রায় সব যাওয়া-আসা | প্রশ্নটি বেশি বড় হলে ভাগ করুন |
| দরজা খোলা রাখা (connection pool, keep-alive) | handshake, আর TLS হলে আরও একটি | চুপ থাকা দরজা [মাঝপথে কেউ কেটে দিতে](./nat) পারে |
| একসাথে পাঠানো | অপেক্ষাগুলো একে অপরের উপর | ওপারে একসাথে কুড়িটি দরজা; সীমা বাঁধুন |
| কাছে আনা (cache, [CDN](./cdn), একই অঞ্চলে database) | RTT নিজেই | পুরোনো উত্তরের ঝুঁকি |

পাশাপাশি পাঠানোর লোভটি সবচেয়ে বেশি, কারণ code কম বদলায়। কিন্তু একশো গ্রাহক একসাথে এলে কুড়ি গুণ একশো, দুই হাজার দরজা। Database-এর দরজার সংখ্যা সীমিত, তখন সেটিই নতুন রোগ। তাই ক্রম: আগে ফর্দ, তারপর খোলা দরজা, তারপর পাশাপাশি।

## দ্বিতীয় রহস্য: ঠিক একচল্লিশ

ফর্দ বসল, database-ও পাশের ঘরে ফিরল। তবু পুরোনো একটি যন্ত্রাংশ, যেটি রসিদ পাঠায়, প্রতিবার ৪০ মিলিসেকেন্ডের একটু বেশি নেয়। পাশের যন্ত্রে ping যেখানে শূন্যের কাছে! আর সংখ্যাটি অদ্ভুত রকম স্থির। আসল দেরি কখনো এত স্থির হয় না। **স্থির সংখ্যা মানে কোথাও একটি ঘড়ি।**

Code-টি একটি প্রশ্ন তিন টুকরোয় পাঠায়, `get`, তারপর নম্বর, তারপর লাইনের শেষ:

```python [pieces.py]
import socket
import sys
import time

s = socket.create_connection(("10.0.0.60", 5432))
answers = s.makefile()
if "nodelay" in sys.argv:
    s.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
for _ in range(30):
    begin = time.perf_counter()
    if "whole" in sys.argv:
        s.sendall(b"get 7\n")
    else:
        s.send(b"get "); s.send(b"7"); s.send(b"\n")
    answers.readline()
print(f"{(time.perf_counter() - begin) * 1000:.0f} ms")
```

```bash
echo "in three pieces:          $(on app python3 pieces.py)"
echo "in three pieces, nodelay: $(on app python3 pieces.py nodelay)"
echo "in one piece:             $(on app python3 pieces.py whole)"
```

```text [নমুনা আউটপুট]
in three pieces:          41 ms
in three pieces, nodelay: 0 ms
in one piece:             0 ms
```

দুই ভদ্রলোকের ভদ্রতায় এই দেরি:

- **পাঠানোর দিক (Nagle-এর নিয়ম):** "ছোট একটি চিঠি পথে আছে, তার রসিদ (ack) না আসা পর্যন্ত আরেকটি ছোট চিঠি পাঠাব না, জমিয়ে একসাথে দেব।"
- **পাওয়ার দিক (delayed ack):** "একটি ছোট চিঠির জন্য আলাদা রসিদ পাঠানো অপচয়। একটু অপেক্ষা করি, উত্তরের সাথেই দিয়ে দেব।"

প্রথমজন রসিদের অপেক্ষায়, দ্বিতীয়জন বাকি প্রশ্নের অপেক্ষায়। দুজনেই দাঁড়িয়ে, যতক্ষণ না দ্বিতীয়জনের ঘড়ি বাজে: Linux-এ ৪০ মিলিসেকেন্ড। কারও ভুল নেই, মিলে অচল।

ভালো ওষুধ পুরো কথাটি **একবারে** পাঠানো (`sendall` একবার, বা buffer)। চালু ওষুধ `TCP_NODELAY`, মানে "জমিয়ো না"। আজকাল বেশির ভাগ HTTP আর database library এটি নিজেই দেয়। নিজে socket লিখলে, বা পুরোনো কিছু চালালে, এই ৪০-এর কথা মনে রাখবেন। (Windows-এ ঘড়িটি সাধারণত ২০০।)

## যখন সত্যিই লাইন আর CPU-র পালা

সংখ্যা আর দূরত্ব ঠিক হওয়ার পরেও বড় কাজ থাকে: প্রতি রাতে কয়েকশো GB backup, বা video server। তখন তিনটি জিনিস দেখার ক্রম:

**১. Window আর loss।** দূরের পথে একটি আলাপ কেন লাইন ভরতে পারে না, তার পুরো গল্প [অধ্যায় ১৯-এ](./tcp-speed)।

**২. চিঠির সংখ্যা।** Kernel-এর খরচ প্রায় সবটাই **প্রতি চিঠিতে**, প্রতি byte-এ নয়। ১৫০০-র চিঠিতে ১০ Gbps মানে সেকেন্ডে আট লাখের বেশি চিঠি, প্রতিটির জন্য খাতা দেখা, গোনা, এগোনো। তাই network card আর kernel মিলে একটি ফাঁকি দেয়: program-এর ৬৪ KB একসাথে এক বিশাল "চিঠি" হিসেবে নিচে নামে, আর একদম শেষে card সেটি কেটে ১৫০০-র টুকরো বানায়। নাম **TSO** বা **GSO**, পাওয়ার দিকে উল্টোটি **GRO**। ল্যাবে এতদিন এটি বন্ধ রেখেছিলাম যাতে আসল মাপের চিঠি দেখা যায়। খুলে দিই:

```bash
load() {
  a=$(on app cat /sys/class/net/eth0/statistics/tx_packets)
  speed=$(on app iperf3 -c 10.0.0.60 -t 3 -f g | awk '/sender/ {print $7, $8}')
  b=$(on app cat /sys/class/net/eth0/statistics/tx_packets)
  echo "$1: $speed, $(( (b - a) / 3000 )) thousand letters a second"
}
load "one by one"
for m in app db; do on $m ethtool -K eth0 tx on tso on gso on gro on; on lan ethtool -K $m tx on tso on gso on gro on; done > /dev/null 2>&1
load "in big lumps"
```

```text [নমুনা আউটপুট]
one by one: 5.95 Gbits/sec, 516 thousand letters a second
in big lumps: 35.7 Gbits/sec, 101 thousand letters a second
```

একই CPU, কম চিঠি, কয়েক গুণ কাজ। (কাল্পনিক তারে শেষ পর্যন্ত কাটাই হয় না, তাই তফাতটি এখানে বাড়িয়ে দেখায়। দিকটি আসল।) দুটি শিক্ষা: `tcpdump`-এ ১৫০০-র চেয়ে বড় চিঠি দেখলে চমকাবেন না, কাটা হয় আপনার দেখার পরে। আর কেউ "সমস্যা হলেই offload বন্ধ করুন" বললে জিজ্ঞেস করুন, কোন প্রমাণে।

**৩. কোন CPU?** Server-এর ষোলোটি CPU, গড়ে ৮% ব্যস্ত, তবু চিঠি হারায়। কারণ সব চিঠি সামলাচ্ছে **একটি** CPU, সে ১০০%-এ। ভালো card-এ কয়েকটি সারি থাকে, প্রতিটি আলাদা CPU-তে (**RSS**), আর একটি আলাপ সব সময় একই সারিতে, যাতে ক্রম না ভাঙে। দেখার জায়গা:

```bash [নিজের কম্পিউটারে]
mpstat -P ALL 1 3            # is one CPU busy with %soft?
ethtool -l eth0              # how many queues has the card?
ethtool -S eth0 | grep -i drop
```

তাই "একটি বিশাল আলাপ ধীর, একশো ছোট আলাপ মিলে দ্রুত" দেখলে সেটি একটি CPU-র সীমা হতে পারে।

## রহস্যের সমাধান

রিনার পাতায় কুড়িটি order, প্রতিটির জন্য নতুন দরজা আর একটি প্রশ্ন: চল্লিশবার হাঁটা। Database যত দ্রুতই হোক, হাঁটা কমেনি। রাফি একটি ফর্দ বানালেন, আর দরজা খোলা রাখলেন। দেড় সেকেন্ড থেকে ৪০ মিলিসেকেন্ডের কাছে। দামি server-টি তিনি পরের মাসে ছোট করে দিলেন।

মাপার নিয়মটিও লিখে রাখলেন: ধীর কিছু পেলে প্রথমে তারে গুনি কয়টি প্রশ্ন গেল। `tcpdump` বা program-এর খাতায় একই রকম প্রশ্নের লম্বা সারি, মাঝে সমান ফাঁক, আর ফাঁকটি RTT-র সমান: এটি N+1-এর আঙুলের ছাপ।

## বলুন তো, কী হবে?

১. একটি পাতায় পরপর তিনটি API ডাকা হয়, RTT ১০০ মিলিসেকেন্ড, HTTPS, দরজা খোলা রাখা হয় না। শুধু অপেক্ষাই কত?

::: details উত্তর
প্রতি ডাকে TCP ১, [TLS 1.3](./tls) ১, প্রশ্ন ১: তিন যাওয়া-আসা, ৩০০। তিন ডাকে ৯০০ মিলিসেকেন্ড। একই host-এ দরজা খোলা রাখলে ৩০০ + ১০০ + ১০০ = ৫০০। তিনটি একসাথে পাঠানো গেলে ৩০০।
:::

২. Server দ্বিগুণ দ্রুত করলেন: প্রতি প্রশ্নে ২ মিলিসেকেন্ড থেকে ১। চল্লিশটি পরপর প্রশ্ন, RTT ৪০। লাভ?

::: details উত্তর
আগে ৪০ × ৪২ = ১৬৮০, এখন ৪০ × ৪১ = ১৬৪০। দুই শতাংশের একটু বেশি। দাম দ্বিগুণ। কোথায় সময় যায় না মেপে কিছু কেনার গল্প এটিই।
:::

## সাধারণ ভুল

১. **Bandwidth কিনে latency সারাতে চাওয়া।** ছোট ছোট প্রশ্নোত্তরে ১০০ Mbps আর ১০ Gbps-এ তফাত প্রায় নেই।

২. **একবার মেপে রায় দেওয়া।** প্রথমবার ধীর (দরজা, DNS, cache সব ঠান্ডা), পরে দ্রুত। দুটিই মাপুন, আলাদা করে লিখুন।

৩. **Internet থেকে kernel-এর সেটিং-এর তালিকা copy করা।** "এই কুড়িটি sysctl দিলে দ্রুত হবে।" এখনকার Linux বেশির ভাগটি নিজেই ঠিক রাখে। একটি করে বদলান, আগে-পরে মেপে, আর কেন বদলালেন লিখে।

## পাঁচ লাইনে সারাংশ

- ধীর পাতার প্রথম হিসাব: যাওয়া-আসার সংখ্যা × RTT।
- আগে এক ফর্দে সব, তারপর দরজা খোলা রাখা, তারপর পাশাপাশি, আর সম্ভব হলে কাছে আনা।
- নিজের যন্ত্রে RTT শূন্য, তাই N+1 সেখানে লুকিয়ে থাকে।
- স্থির ৪০ মিলিসেকেন্ড মানে Nagle আর delayed ack; পুরো কথা একবারে পাঠান।
- Kernel-এর খরচ চিঠির সংখ্যায়; একটি ব্যস্ত CPU গড়ের আড়ালে লুকায়।

## নিজেকে যাচাই করুন

১. `ping` ৪০ মিলিসেকেন্ড, একটি পাতা ৮৫, আরেকটি ৮৪০। পাতা দুটির তফাত নিয়ে কী বলা যায়?

::: details উত্তর
প্রথমটিতে দুই যাওয়া-আসা (দরজা আর প্রশ্ন), দ্বিতীয়টিতে একুশের মতো। Server-এর কাজের পরিমাণ হয়তো একই। প্রথম পদক্ষেপ দ্বিতীয় পাতার প্রশ্নগুলো গোনা।
:::

২. কেন "সব একসাথে" আর "এক ফর্দ" একই সময় নিল, তবু দ্বিতীয়টি ভালো?

::: details উত্তর
প্রথমটিতে কুড়িটি দরজা, কুড়িটি handshake, database-এ কুড়িটি আলাদা কাজ। একজনের জন্য সময় এক, হাজারজনের জন্য ওপারের ভার কুড়ি গুণ। আর একটি দরজায় চিঠি হারালে পুরো পাতা সেটির জন্য অপেক্ষা করে: দরজা যত বেশি, ঝুঁকিও তত।
:::

## হাতে-কলমে

`trips.py` লিখুন: RTT, প্রশ্নের সংখ্যা আর server-এর সময় নিলে চারটি উপায়ের আনুমানিক সময় বলুক। তারপর তিনটি দূরত্বের জন্য ছাপান: একই দালান (০.৫), একই দেশ (১০), সমুদ্র পেরিয়ে (২০০)।

::: details সমাধান
```python [trips.py]
def times(rtt, n, work):
    return {
        "new door every time": n * (2 * rtt + work),
        "one door":            rtt + n * (rtt + work),
        "all at once":         2 * rtt + work,
        "one question":        2 * rtt + n * work,
    }

places = {"same building": 0.5, "same country": 10, "across the sea": 200}
print(f"{'20 questions, 1 ms of work each':<34}" + "".join(f"{p:>16}" for p in places))
for way in times(1, 1, 1):
    print(f"{way:<34}" + "".join(f"{times(rtt, 20, 1)[way]:>13.0f} ms" for rtt in places.values()))
```

```bash
python3 trips.py
```

```text [আউটপুট]
20 questions, 1 ms of work each      same building    same country  across the sea
new door every time                          40 ms          420 ms         8020 ms
one door                                     30 ms          230 ms         4220 ms
all at once                                   2 ms           21 ms          401 ms
one question                                 21 ms           40 ms          420 ms
```

প্রথম কলামে চারটি উপায়ই "ভালোই তো"। তৃতীয় কলামে প্রথমটি আট সেকেন্ড। একই code, শুধু server-এর ঠিকানা বদলেছে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চারটি উপায়ে কুড়িটি প্রশ্ন, প্রতিটিতে কয়বার হাঁটা?
- N+1-এর আঙুলের ছাপ তারে কেমন দেখায়?
- ৪০ মিলিসেকেন্ডের ঘড়িটি কার, আর অন্যজন কিসের অপেক্ষায়?
- GSO কী কমায়?

---

**পরের অধ্যায়:** [Monitoring: গ্রাহকের আগে জানা](./monitoring)
