# ১৬. UDP: ছুড়ে দেওয়া চিঠি

> **এই অধ্যায় শেষে পারবেন:** UDP কী দেয় আর কী দেয় না তা প্রমাণসহ বলতে, "কিছু অর্ডার হারায়, কোথাও কোনো error নেই" ধরনের ভুল ধরতে, আর নিজের হাতে প্রাপ্তিস্বীকার আর পুনরায় পাঠানোর ব্যবস্থা লিখতে।
>
> **আগে জানা দরকার:** [Port](./ports)

## ঘটনাটি: দুপুরের ভিড়ে অর্ডার উধাও

রান্নাঘরে একটি নতুন পর্দা বসেছে। মিতু কাউন্টারে অর্ডার লেখেন, আর সেটি পর্দায় ওঠে। যিনি বানিয়ে দিয়েছেন তিনি বলেছেন, "একদম হালকা জিনিস, বিদ্যুতের মতো দ্রুত।"

সত্যিই দ্রুত। সকালে সব নিখুঁত। কিন্তু দুপুরে যখন ভিড়, Wi-Fi-তে বিশজন অতিথি, তখন মাঝে মাঝে একটি অর্ডার পর্দায় ওঠে না। গ্রাহক এসে বলেন, "আমার কেক?" ভোলা কাকা পর্দা দেখান, কেকের নামগন্ধ নেই। মিতু নিজের পর্দা দেখান, লেখা "পাঠানো হয়েছে"।

রাফি দুই দিকের log খুললেন। কোথাও একটিও error নেই। একদিন আবার দেখা গেল উল্টো জিনিস: ৫ নম্বর অর্ডারটি ৩ নম্বরের আগে উঠেছে।

Program-এর code-এ রাফি একটি শব্দ পেলেন: `SOCK_DGRAM`। পর্দাটি **UDP**-তে কথা বলছে। আর UDP কখনও কথা দেয়নি যে চিঠি পৌঁছাবে।

## সহজ উপমা: জানালা দিয়ে ছোড়া চিরকুট

দুজন মানুষের কথা বলার দুটি উপায় ভাবুন।

**ফোন:** আগে "হ্যালো, শুনতে পাচ্ছেন?", তারপর কথা, না বুঝলে "আবার বলুন", শেষে "রাখি"। এটি TCP।

**জানালা দিয়ে চিরকুট ছোড়া:** একটি কাগজে লিখে ওপারের জানালায় ছুড়ে দিলেন। হ্যালো নেই, বিদায় নেই। ওপারে কেউ আছেন কি না জানেন না। বাতাসে উড়ে গেলে টের পাবেন না। পাঁচটি ছুড়লে তৃতীয়টি পঞ্চমটির পরে পড়তে পারে। কিন্তু একটি জিনিস ঠিক থাকে: যে চিরকুট পৌঁছাল, সেটি **আস্ত** পৌঁছাল, অর্ধেক নয়, দুটি জোড়া লেগেও নয়। এটি **UDP** (User Datagram Protocol)।

তাহলে কে চায় এমন জিনিস? একটু ধৈর্য ধরুন, উত্তরটি শুনে অবাক হবেন: ভিডিও call, online game, DNS, এমনকি YouTube।

## একটি চিরকুট তারে কেমন

রান্নাঘরে ৭০০০ নম্বর UDP দরজায় কেউ কান পাতুক (`nc -u`), আর কাউন্টার থেকে একটি অর্ডার ছুড়ি:

```bash
lab shop > /dev/null
on kitchen nc -ul 7000 > /tmp/screen &
sleep 0.3
timed kitchen eth0 "udp port 7000" on counter bash -c 'echo "1 tea" > /dev/udp/192.168.1.11/7000'
echo "-- the screen:"; cat /tmp/screen
```

```text [নমুনা আউটপুট]
--- kitchen:eth0 ---
00.000  counter.45905 > kitchen.7000:  [|rx] (6)
-- the screen:
1 tea
```

একটি অর্ডার, **একটি packet**। ব্যস। আগে কিছু যায়নি, পরেও কিছু আসেনি। ([গত অধ্যায়ের](./ports) TCP-তে শুধু "কথা বলতে চাই" বলতেই একটি packet গিয়েছিল।) লাইনের `[|rx]` অংশটি উপেক্ষা করুন: `tcpdump` ৭০০০ নম্বর দেখে ভেবেছে এটি `rx` নামের পুরোনো একটি ভাষা, পড়তে গিয়ে পারেনি। আবারও সেই শিক্ষা, port শুধু অভ্যাস। শেষের `(6)` মানে ভেতরে ৬ byte: `1 tea` আর একটি নতুন লাইন।

UDP-র খামে মোটে চারটি ঘর, ৮ byte:

| ঘর | কাজ |
| --- | --- |
| পাঠানোর port | উত্তর দিতে হলে কোথায় |
| পৌঁছানোর port | কোন program |
| দৈর্ঘ্য | ভেতরে কত byte |
| Checksum | পথে লেখা বিকৃত হয়েছে কি না |

কী কী **নেই** খেয়াল করুন: ক্রমিক নম্বর নেই, "পেয়েছি" নেই, গতি নিয়ন্ত্রণ নেই। Checksum না মিললে ওপারের কম্পিউটার চিরকুটটি ফেলে দেয়, আর কাউকে কিছু বলে না।

## কেউ না থাকলে কী হয়

পর্দার program বন্ধ থাকলে?

```bash
{ pkill nc; wait; } 2> /dev/null
timed counter eth0 "udp or icmp" on counter bash -c 'echo "2 coffee" > /dev/udp/192.168.1.11/7000; echo "sender: exit code $?"'
```

```text [নমুনা আউটপুট]
Terminated
sender: exit code 0
--- counter:eth0 ---
00.000  counter.48846 > kitchen.7000:  [|rx] (9)
00.000  192.168.1.11 > 192.168.1.10: ICMP 192.168.1.11 udp port 7000 unreachable, length 45
```

`exit code 0`, মানে পাঠানোর দিক থেকে সব সফল। এদিকে তারে রান্নাঘরের operating system একটি ICMP চিঠি ফেরত পাঠিয়েছে: `udp port 7000 unreachable`। কাউন্টারের program ততক্ষণে কাজ শেষ করে চলে গেছে, চিঠিটি পড়ার কেউ নেই।

তাই UDP-তে "পাঠানো হয়েছে" লেখাটির মানে শুধু "আমার হাত থেকে বেরিয়েছে"। মিতুর পর্দা মিথ্যা বলছিল না, তবে যা শোনাচ্ছিল তা-ও বলছিল না।

## রহস্যটি ল্যাবে

দুপুরের ভিড় বানাই। `tc ... netem` Linux-এর একটি আসল যন্ত্র, যা card-কে খারাপ তারের মতো আচরণ করায়। এখানে বলছি, প্রতি একশো packet-এ গড়ে বিশটি হারাও। আর পর্দা ও কাউন্টারের আসল program দুটি:

```python [screen.py]
import socket

box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
box.bind(("", 7000))
box.settimeout(1)
try:
    while True:
        note, who = box.recvfrom(2000)
        print(note.decode(), end="  ", flush=True)
except TimeoutError:
    print()
```

```python [counter.py]
import socket

box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
for number in range(1, 21):
    box.sendto(f"#{number}".encode(), ("192.168.1.11", 7000))
print("20 orders sent, 0 errors")
```

Code-এ দেখুন, `connect` নেই, `listen` নেই, `accept` নেই। একটি বাক্স, তাতে `sendto` আর `recvfrom`। এবার চালাই:

```bash
on counter tc qdisc add dev eth0 root netem loss 20%
on kitchen python3 screen.py > /tmp/screen &
sleep 0.4
on counter python3 counter.py
sleep 1.5; cat /tmp/screen
echo "on the screen: $(tr -s ' ' '\n' < /tmp/screen | grep -c '#')"
on counter tc -s qdisc show dev eth0 | grep dropped
```

```text [নমুনা আউটপুট]
20 orders sent, 0 errors
#1  #2  #4  #5  #6  #7  #9  #12  #13  #14  #15  #16  #17  #18  #19  #20
on the screen: 16
 Sent 713 bytes 16 pkt (dropped 4, overlimits 0 requeues 0)
```

`20 orders sent, 0 errors`, অথচ পর্দায় সংখ্যাটি কম। নম্বরগুলো পড়ুন, মাঝে মাঝে ফাঁক। যে অর্ডারগুলো নেই, তাদের জন্য কোথাও কোনো শোকবার্তা নেই। শুধু `tc`-র খাতায় `dropped` লেখা, কারণ এবার চোরটি আমরা নিজেরাই।

(আপনার ফল আলাদা হবে, কারণ হারানোটা এলোমেলো। কয়েকবার চালিয়ে দেখুন।)

### পরে ছোড়া চিরকুট আগে পড়ে

দ্বিতীয় অভিযোগটি ছিল ক্রম উল্টে যাওয়া। Netem দিয়ে কিছু packet-কে ১০ মিলিসেকেন্ড দেরি করাই, কিছু সোজা যাক, যেন দুটি আলাদা পথে গেছে:

```bash
on counter tc qdisc change dev eth0 root netem loss 0% delay 10ms reorder 100% gap 3
on kitchen python3 screen.py > /tmp/screen &
sleep 0.4
on counter python3 counter.py > /dev/null
sleep 1.5; cat /tmp/screen
on counter tc qdisc del dev eth0 root
```

```text [নমুনা আউটপুট]
#3  #6  #9  #12  #15  #18  #1  #2  #4  #5  #7  #8  #10  #11  #13  #14  #16  #17  #19  #20
```

সবগুলো এসেছে, কিন্তু ক্রম ভাঙা। Internet-এ দুটি packet ভিন্ন রাস্তায় যেতে পারে, আর UDP সাজিয়ে দেয় না। দরকার হলে নিজে নম্বর লাগিয়ে নিজে সাজান।

### তারে নয়, বাক্সেই হারায়

আরেকটি চোর আছে, যাকে সবাই ভুলে যান। পর্দার program ব্যস্ত, হয়তো একটি ছবি আঁকছে। ততক্ষণে চিরকুট জমতে থাকে operating system-এর একটি বাক্সে। বাক্স ভরে গেলে?

```python [busy_screen.py]
import socket
import time

box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
box.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 8192)  # a small letter box
box.bind(("", 7000))
box.settimeout(1)
time.sleep(1.5)  # busy drawing a picture
count = 0
try:
    while box.recv(2000):
        count += 1
except TimeoutError:
    print("orders read from the box:", count)
```

```bash
on kitchen python3 busy_screen.py &
sleep 0.5
on counter python3 -c '
import socket
box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
for number in range(100):
    box.sendto(b"x" * 200, ("192.168.1.11", 7000))
print("100 orders sent")'
sleep 2.5
on kitchen nstat -az UdpRcvbufErrors | tail -1
```

```text [নমুনা আউটপুট]
100 orders sent
orders read from the box: 17
UdpRcvbufErrors                 83                 0.0
```

একশোটি পৌঁছেছে, তার নিখুঁত, তবু program পেল মাত্র ১৭টি। বাকি ৮৩টি হারিয়েছে (আপনার kernel-এ সংখ্যা দুটি একটু আলাদা হতে পারে) রান্নাঘরের **ভেতরে**, আর তার হিসাব আছে `UdpRcvbufErrors`-এ (Rcvbuf মানে receive buffer, ওই বাক্সটি)। এই সংখ্যাটি বাড়লে তার বদলে লাভ নেই। বাক্স বড় করুন, অথবা program-কে দিয়ে আগে সব তুলে নেওয়ান, ছবি পরে আঁকুক।

## সমাধান: "পেয়েছি" নিজেকেই বলতে হবে

UDP রেখেই যদি অর্ডার নিরাপদ করতে চাই, তিনটি জিনিস যোগ করতে হবে:

1. **নম্বর:** প্রতিটি অর্ডারের একটি আলাদা নম্বর।
2. **প্রাপ্তিস্বীকার (acknowledgement, সংক্ষেপে ack):** রান্নাঘর প্রতিটির উত্তরে বলবে "৩ পেয়েছি"।
3. **আবার পাঠানো:** নির্দিষ্ট সময়ে ack না এলে কাউন্টার আবার ছুড়বে।

এর সাথে লুকিয়ে একটি চতুর্থ আসে। Ack-ও তো একটি চিরকুট, সেটিও হারাতে পারে! তখন কাউন্টার আবার পাঠাবে, আর রান্নাঘর একই অর্ডার **দুবার** পাবে। তাই রান্নাঘরকে মনে রাখতে হবে কোন নম্বর আগেই পেয়েছে:

```python [safe_screen.py]
import socket

box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
box.bind(("", 7000))
box.settimeout(3)
seen, copies = [], 0
try:
    while True:
        number, who = box.recvfrom(2000)
        box.sendto(number, who)  # "I have it", also when it is a copy
        if number in seen:
            copies += 1
        else:
            seen.append(number)
except TimeoutError:
    print(len(seen), "different orders,", copies, "copies thrown away")
```

```python [safe_counter.py]
import socket

box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
box.settimeout(0.1)
throws = 0
for number in range(1, 21):
    order = f"#{number}".encode()
    while True:
        box.sendto(order, ("192.168.1.11", 7000))
        throws += 1
        try:
            while box.recv(2000) != order:  # an old answer, not the one we wait for
                pass
            break
        except TimeoutError:
            print("no answer for", order.decode(), "- once more")
print("20 orders confirmed with", throws, "throws")
```

এবার আরও খারাপ তার, দুই দিকেই ২০% হারানো:

```bash
on counter tc qdisc add dev eth0 root netem loss 20%
on kitchen tc qdisc add dev eth0 root netem loss 20%
on kitchen python3 safe_screen.py &
sleep 0.4
on counter python3 safe_counter.py
wait %1 2> /dev/null; sleep 3.2
```

```text [নমুনা আউটপুট]
no answer for #1 - once more
no answer for #10 - once more
no answer for #15 - once more
no answer for #15 - once more
no answer for #15 - once more
no answer for #17 - once more
no answer for #18 - once more
no answer for #19 - once more
20 orders confirmed with 28 throws
20 different orders, 3 copies thrown away
```

তার আগের চেয়ে খারাপ, তবু ২০টি অর্ডারের ২০টিই পৌঁছেছে, আর একই অর্ডার দুবার রান্না হয়নি। দাম দিতে হয়েছে সময়ে: প্রতিটি "once more" এক দশমাংশ সেকেন্ডের অপেক্ষা।

একটু পেছনে তাকান। নম্বর, ack, পুনরায় পাঠানো, নকল বাদ দেওয়া: আপনি এইমাত্র **TCP-র হৃদয়টি** নিজের হাতে বানালেন। তাহলে পর্দার নির্মাতা TCP নিলেই তো পারতেন? হ্যাঁ, এই কাজের জন্য সেটিই ঠিক ছিল। অর্ডার হারালে চলবে না, আর কয়েক মিলিসেকেন্ড দেরিতে কারও ক্ষতি নেই।

## তাহলে UDP কার জন্য

যেখানে **দেরিতে আসা খবর না-আসা খবরের সমান**। মামা বিদেশ থেকে ভিডিও call করেছেন। আধ সেকেন্ড আগের একটি শব্দ হারিয়েছে। সেটি আবার আনিয়ে এখন বাজালে কথাটি আরও দুর্বোধ্য হবে। বরং ওটুকু বাদ দিয়ে এগোনোই ভালো, কানে হয়তো ধরাও পড়বে না।

| কাজ | কোনটি | কেন |
| --- | --- | --- |
| অর্ডার, টাকা, file, web পাতা | TCP (বা QUIC) | একটি byte-ও হারানো চলবে না |
| ভিডিও call, গেম | UDP | তাজা খবর দামি, পুরোনোটি ফেলনা |
| DNS | UDP, দরকারে TCP | একটি ছোট প্রশ্ন, একটি ছোট উত্তর; না এলে আবার জিজ্ঞেস |
| [DHCP](./dhcp-basics) | UDP | ঠিকানাই নেই যার, সে "ফোন" করবে কীভাবে? সবার উদ্দেশে চিৎকার লাগে |
| HTTP/3 | UDP-র ওপর QUIC | নিজের নিয়মে TCP-র চেয়ে ভালো কিছু গড়তে, [অধ্যায় ২২](./quic) |

আগে থেকে রেকর্ড করা ভিডিও (YouTube) কিন্তু call নয়। সেখানে কয়েক সেকেন্ড আগেই জমিয়ে রাখা যায়, তাই ভরসার পথে আসে। কোনটি কোন দলে, "দেরি হলে এর দাম থাকে?" প্রশ্নটি করলেই বোঝা যায়।

**মাপের একটি সাবধানতা:** একটি চিরকুট যেন পথের সবচেয়ে ছোট [MTU](./tcp-ip-model) পেরোয়। সাধারণ ঘরে সর্বোচ্চ ১৪৭২ byte (১৫০০ থেকে ২০ IP আর ৮ UDP বাদ)। এর বেশি হলে IP সেটি টুকরো করে, আর একটি টুকরো হারালে পুরোটাই নষ্ট। তাই যাঁরা internet-এ UDP ব্যবহার করেন তাঁরা সাধারণত ১২০০-র আশপাশে থাকেন।

## বলুন তো?

(ক) UDP-তে `sendto` সফল হলো, কোনো error নেই। ওপারের কম্পিউটার কি অন্তত চালু আছে?
(খ) `safe_counter.py`-তে ack এল, কিন্তু ১০০ মিলিসেকেন্ডের একটু পরে। কী ঘটবে?
(গ) কারখানার তাপমাত্রার যন্ত্র প্রতি সেকেন্ডে UDP-তে মান পাঠায়। মাঝে মাঝে একটি হারায়। ঠিক করা দরকার?

::: details উত্তর দেখুন
**(ক)** কিছুই বলা যায় না। চিরকুট আপনার card থেকে বেরিয়েছে, এটুকুই।

**(খ)** কাউন্টার আবার পাঠাবে, রান্নাঘর নকল চিনে ফেলে দেবে, আর আবার ack দেবে। দেরিতে আসা প্রথম ack পরের বার পড়া হবে। তাই `while box.recv(...) != order` লাইনটি আছে: পুরোনো উত্তরকে নতুনটির উত্তর ভেবে বসা যেন না হয়।

**(গ)** সম্ভবত না। এক সেকেন্ড পরে তাজা মান আসছেই। তবে "অনেকক্ষণ কিছু আসেনি" হলে সতর্ক করা দরকার, কারণ নীরবতা আর বিকল যন্ত্র UDP-তে একই রকম দেখায়।
:::

## সাধারণ ভুল

**১. "UDP দ্রুত, তাই UDP নেব।"** তার একই, আলোর গতিও একই। UDP শুধু অপেক্ষা করে না। অপেক্ষাটা যদি আপনার কাজের জন্য জরুরি হয়, তবে সেটি বাদ দিয়ে দ্রুত হওয়ার মানে নেই।

**২. অফিসের ভালো তারে পরীক্ষা করে নিশ্চিন্ত হওয়া।** টেবিলের তারে হয়তো দশ লাখে একটি হারায়। ভিড়ের Wi-Fi-তে অনেক বেশি। `tc netem loss 5%` দিয়ে আগেই পরীক্ষা করুন।

**৩. নকল আর উল্টো ক্রম ভুলে যাওয়া।** হারানোর কথা সবাই ভাবেন। কিন্তু "কেক ১টি বাড়াও" চিরকুট দুবার এলে দুটি কেক হয়। নম্বর ছাড়া UDP-তে কোনো হিসাবের কাজ নয়।

## পাঁচ লাইনে সারাংশ

1. UDP একটি চিরকুট ছুড়ে দেয়: আগে হ্যালো নেই, পরে খোঁজ নেই, খাম মাত্র ৮ byte।
2. চিরকুট হারাতে, উল্টো ক্রমে আসতে বা নকল হতে পারে, কিন্তু যা আসে তা আস্ত আসে।
3. হারানোর জায়গা দুটি: পথে, আর ব্যস্ত program-এর ভরা বাক্সে (`UdpRcvbufErrors`)।
4. ভরসা চাইলে নম্বর, ack, পুনরায় পাঠানো আর নকল বাদ, চারটিই লাগে।
5. দেরিতে এলে যে খবরের দাম নেই, UDP তার জন্য; অর্ডার আর টাকার জন্য নয়।

## নিজেকে যাচাই করুন

**১. পর্দার নির্মাতা বললেন, "প্রতিটি অর্ডার তিনবার করে পাঠাব, তাহলে আর হারাবে না।" ভালো বুদ্ধি?**

::: details উত্তর
আংশিক। ২০% হারালে তিনটিই হারানোর সম্ভাবনা ০.২ × ০.২ × ০.২ = ০.৮%, মানে দিনে ৫০০ অর্ডারে তবু ৪টি উধাও। বাস্তবে আরও খারাপ, কারণ ভিড়ের সময় পরপর packet একসাথে হারায়। আর তিনবার এলে রান্নাঘরকে নকল চিনতেই হবে। তিন গুণ বোঝায় ভিড়ও বাড়ে। Ack-ই আসল উত্তর। (Game-এ অবশ্য "আগেরটিও সাথে পাঠাও" কৌশলটি চলে, কারণ সেখানে অপেক্ষার সময় নেই।)
:::

**২. ভিড়ের সময় `UdpRcvbufErrors` বাড়ে, কিন্তু সবাই বলছেন Wi-Fi বদলাতে। কী বলবেন?**

::: details উত্তর
Wi-Fi নির্দোষ। এই সংখ্যা বাড়ে শুধু তখন, যখন চিরকুট কম্পিউটারে **পৌঁছে গেছে** কিন্তু program তুলতে দেরি করেছে। Program-এর পড়া আর আঁকা আলাদা করুন, বাক্স বড় করুন।
:::

## হাতে-কলমে

মাপার একটি যন্ত্র বানান। এক দিক ১ থেকে ২০০ পর্যন্ত নম্বর লেখা চিরকুট ছুড়বে, অন্য দিক হিসাব দেবে: কতটি এল, কতটি হারাল, কতটি উল্টো ক্রমে, কতটি নকল। তারপর `netem` দিয়ে খারাপ তার বানিয়ে পরখ করুন।

::: details সমাধান
```python [judge.py]
import socket

box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
box.bind(("", 7001))
box.settimeout(1.5)
seen, highest, late, copies = set(), 0, 0, 0
try:
    while True:
        number = int(box.recv(100))
        if number in seen:
            copies += 1
        elif number < highest:
            late += 1
        seen.add(number)
        highest = max(highest, number)
except TimeoutError:
    print(f"arrived {len(seen)}, lost {200 - len(seen)}, out of order {late}, copies {copies}")
```

```python [thrower.py]
import socket
import time

box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
for number in range(1, 201):
    box.sendto(str(number).encode(), ("192.168.1.11", 7001))
    time.sleep(0.002)
```

```bash
on kitchen tc qdisc del dev eth0 root
for weather in "loss 0%" "loss 5%" "duplicate 10%" "delay 10ms 8ms"; do
  on counter tc qdisc replace dev eth0 root netem $weather
  on kitchen python3 judge.py > /tmp/verdict &
  sleep 0.3; on counter python3 thrower.py; sleep 1.7
  echo "$weather: $(cat /tmp/verdict)"
done
```

```text [নমুনা আউটপুট]
loss 0%: arrived 200, lost 0, out of order 0, copies 0
loss 5%: arrived 193, lost 7, out of order 0, copies 0
duplicate 10%: arrived 200, lost 0, out of order 0, copies 19
delay 10ms 8ms: arrived 200, lost 0, out of order 105, copies 0
```

চারটি আবহাওয়া, চারটি আলাদা আঙুলের ছাপ। শেষেরটি সবচেয়ে মজার: `delay 10ms 8ms` মানে দেরি ১০-এর আশপাশে, কখনও ৮ কম, কখনও ৮ বেশি। কেউ হারায়নি, তবু অনেকে ক্রম ভেঙেছে। দেরির এই ওঠানামার নাম **jitter**, আর ভিডিও call-এর প্রধান শত্রু সেটিই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- UDP-র খামে কোন চারটি ঘর, আর কোন তিনটি জিনিস নেই?
- চিরকুট পৌঁছাল, তবু program পেল না। কীভাবে?
- Ack হারালে কী বিপদ, আর কীভাবে সামলাবেন?
- ভিডিও call কেন হারানো অংশ আবার চায় না?

---

**পরের অধ্যায়:** [TCP handshake: আলাপের আগে সম্মতি](./tcp-handshake)
