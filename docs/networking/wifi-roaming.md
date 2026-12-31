# ৩৯. Wi-Fi-তে হাঁটা: সিঁড়িতে কল কেটে যায়

> **এই অধ্যায় শেষে পারবেন:** এক access point থেকে আরেকটিতে যাওয়ার সময় কী কী ঘটে তা ধাপে ধাপে দেখাতে, "ওপরে উঠলেই call কাটে" ধরনের নালিশের কারণ প্রমাণ করতে, একটি যন্ত্র থেকে কয়েকটি VLAN-এর Wi-Fi চালাতে, আর এক password-এর Wi-Fi কোথায় দুর্বল তা বলতে।
>
> **আগে জানা দরকার:** [VLAN](./vlans), [Switch](./switching), [Wi-Fi-র বাতাস](./wifi-air)

## ঘটনাটি: তেরো নম্বর সিঁড়ি

রিনা phone কানে হাঁটতে হাঁটতে কথা বলেন। নিচতলা থেকে দোতলায় উঠতে গেলেই video call জমে যায়, তারপর কেটে যায়। প্রতিবার, প্রায় একই সিঁড়িতে। ওপরে উঠে আবার call দিলে সব ভালো। নেমে এলে আবার কাটে।

রাফি সিঁড়িতে signal মাপলেন, চমৎকার। ওপরে মাপলেন, আরও চমৎকার। দুই তলার যন্ত্রের নাম আর password এক, যেমন হওয়ার কথা।

"তাহলে phone-এর দোষ," বললেন রাফি। রিনা আরেকটি phone নিলেন। একই সিঁড়ি, একই কাটা।

তুহিন রিনাকে শুধু একটি কাজ করতে বললেন: নিচে দাঁড়িয়ে phone-এর IP address দেখুন, ওপরে উঠে আবার দেখুন। নিচে `192.168.10.100`। ওপরে `192.168.30.100`।

রিনা এক তলা থেকে আরেক তলায় যাননি। network-এর চোখে তিনি অফিস থেকে **অতিথিদের ঘরে** চলে গেছেন।

## সহজ উপমা: বাসা বদল না ঘর বদল

চিঠি লেখালেখি চলছে, এমন সময় আপনি বাড়ির ভেতরে শোবার ঘর থেকে বসার ঘরে গেলেন। পিয়নকে শুধু জানতে হবে আপনি এখন কোন ঘরে। ঠিকানা একই, আলাপ চলতেই থাকে।

কিন্তু আপনি যদি পাশের **পাড়ায়** চলে যান, নতুন ঠিকানায়, আর কাউকে কিছু না জানান? পুরোনো ঠিকানার চিঠি পুরোনো বাড়িতেই পড়ে থাকবে। আর আপনি নতুন ঠিকানা থেকে লিখলে ওপাশের মানুষ বলবেন, "এ আবার কে?"

প্রথমটি **roaming**, ঠিকমতো হলে কেউ টের পায় না। দ্বিতীয়টি রিনার সিঁড়ি।

## ল্যাবে: ঠিকমতো হাঁটা

আমাদের ল্যাবে বাতাস নেই, কিন্তু phone-এর দুটি "রেডিও" আছে, প্রতি access point-এর জন্য একটি, আর একবারে একটিই চালু থাকে। `walk ap2` মানে: `ap1` ছাড়ো, `ap2`-এ যোগ দাও, ঠিকানা চাও। এর বাইরে সব আসল: switch, VLAN, DHCP।

একটি "call" বানাই। ওপাশের মানুষ প্রতিটি শব্দ ফিরিয়ে বলেন, আর phone মনে রাখে সবচেয়ে লম্বা নীরবতা কত ছিল।

```python [call.py]
import socket
import sys
import time

if sys.argv[1] == "answer":  # the other side repeats every word
    door = socket.create_server(("", 7000))
    while True:
        line = door.accept()[0]
        try:
            while word := line.recv(100):
                line.sendall(word)
        except OSError:
            pass

line = socket.create_connection(("198.51.100.80", 7000))
line.settimeout(3)
print("I call from", line.getsockname()[0], flush=True)
start = last = time.time()
longest = 0
try:
    while time.time() - start < 6:
        line.sendall(b"hello")
        line.recv(100)
        longest, last = max(longest, time.time() - last), time.time()
        time.sleep(0.05)
    print(f"goodbye. The longest silence was {longest:.1f} seconds")
except OSError:
    print("the call is dead")
```

```bash
lab roam
walk ap1
(on web python3 call.py answer 2> /dev/null &); sleep 0.3
(on phone python3 call.py call > /tmp/call &); sleep 1.5
walk ap2
sleep 6; cat /tmp/call
```

```text [নমুনা আউটপুট]
ap1 is on the ground floor, ap2 upstairs. The phone is switched off (walk ap1, walk ap2).
phone on ap1: 192.168.10.100
phone on ap2: 192.168.10.100
I call from 192.168.10.100
goodbye. The longest silence was 0.3 seconds
```

মাঝপথে access point বদলেছে, তবু call বেঁচে আছে। নীরবতা এত ছোট যে মানুষ হয়তো একটি "হ্যাঁ?" বলে আবার কথা চালিয়ে যাবেন। ভেতরে তিনটি জিনিস ঠিক থেকেছে:

১. **ঠিকানা একই।** দুই যন্ত্রই ১০ নম্বর VLAN-এ, তাই DHCP খাতা দেখে একই ঠিকানা দিয়েছে। TCP-র connection চেনা যায় দুই পাশের ঠিকানা আর port দিয়ে ([Port](./ports)), চারটির একটিও বদলায়নি।

২. **Gateway একই**, `192.168.10.1`।

৩. **Switch-রা নতুন জায়গা শিখেছে।** দেখি:

```bash
walk ap1
on ground bridge fdb show br br0 dynamic | grep 'vlan 10' | grep 01:77 | cut -d' ' -f1-5
walk ap2
on ground bridge fdb show br br0 dynamic | grep 'vlan 10' | grep 01:77 | cut -d' ' -f1-5
```

```text [আউটপুট]
phone on ap1: 192.168.10.100
02:00:00:00:01:77 dev ap1 vlan 10
phone on ap2: 192.168.10.100
02:00:00:00:01:77 dev upper vlan 10
```

নিচের switch-এর খাতায় phone-এর MAC (`...01:77`) আগে ছিল `ap1`-এর তারে, এখন `upper`-এর দিকে। Phone নতুন জায়গা থেকে প্রথম কথাটি বলামাত্র switch শিখে নিয়েছে।

### যদি phone চুপ থাকে?

তৃতীয় ধাপটি একটু থমকে দেখুন। Switch শেখে phone **কিছু বললে**। Phone যদি নতুন যন্ত্রে গিয়ে চুপচাপ শুনতেই থাকে? হাতে করে দেখি: phone ওপরে যাবে, একই ঠিকানা নিয়ে, কিন্তু কাউকে কিছু বলবে না।

```bash
walk ap1
on counter ping -c 1 -W 1 192.168.10.100 | grep loss
ip -n phone link set dev ap1 down; ip -n phone addr flush dev ap1
ip -n phone link set dev ap2 up; ip -n phone addr add 192.168.10.100/24 dev ap2; sleep 1
echo "-- upstairs, silent"; on counter ping -c 1 -W 1 192.168.10.100 | grep loss
on phone arping -q -c 1 -A -I ap2 192.168.10.100
echo "-- after one word"; on counter ping -c 1 -W 1 192.168.10.100 | grep loss
```

```text [আউটপুট]
phone on ap1: 192.168.10.100
1 packets transmitted, 1 received, 0% packet loss, time 0ms
-- upstairs, silent
1 packets transmitted, 0 received, 100% packet loss, time 0ms
-- after one word
1 packets transmitted, 1 received, 0% packet loss, time 0ms
```

Phone ওপরে, ঠিকানা ঠিক, signal ঠিক, তবু তার কাছে কেউ পৌঁছাতে পারছে না, কারণ নিচের switch এখনও চিঠি পাঠাচ্ছে **নিচের** যন্ত্রে। একটি মাত্র শব্দে সব ঠিক। তাই ভালো access point phone যোগ দেওয়া মাত্র তার **হয়ে নিজেই** একটি ছোট frame পাঠায়, phone-এর MAC দিয়ে, শুধু switch-দের শেখাতে। সস্তা যন্ত্রে এটি না থাকলে "ওপরে গেলে কয়েক সেকেন্ড কোনো message আসে না, আমি কিছু পাঠালে হুড়মুড় করে আসে" নালিশ শুনবেন।

## রহস্যের সমাধান

দোতলার access point-টি যেদিন বসানো হয়েছিল, সেদিন হাতের কাছে যে socket খালি ছিল, সেটিতেই লাগানো হয়েছিল। সেটি অতিথিদের ঘরের port। Access point কোনো আপত্তি করেনি, তার কাছে তারে network আছে মানেই ভালো।

```bash
access upper ap2 30
walk ap1
(on phone python3 call.py call > /tmp/call &); sleep 1.5
walk ap2
sleep 7; cat /tmp/call
```

```text [আউটপুট]
phone on ap1: 192.168.10.100
phone on ap2: 192.168.30.100
I call from 192.168.10.100
the call is dead
```

`192.168.10.100` থেকে শুরু হওয়া call, মাঝপথে phone হয়ে গেল `192.168.30.100`। পুরোনো ঠিকানাটি আর phone-এর কাছে নেই, তাই সেই ঠিকানার connection-ও মৃত। ওপাশে কিছু জানানো হয়নি, তিনি শুধু নীরবতা শুনছেন। App নতুন করে call করলে নতুন ঠিকানা থেকে সব ভালো চলে, যেমন রিনা দেখেছিলেন।

([QUIC-এর](./quic) connection ID ঠিক এই ব্যথার ওষুধ: ঠিকানা বদলালেও আলাপ বাঁচে। কিন্তু সব app সেটি ব্যবহার করে না, আর অফিসের ভেতরের কাজ তো নয়ই: নতুন ঘর থেকে রিনা অফিসের server-ও পেতেন না।)

সমাধান এক লাইনের, আর কারণটি খুঁজে পাওয়ার কমান্ডও এক লাইনের: **দুই জায়গায় দাঁড়িয়ে নিজের ঠিকানা দেখা।**

```bash
access upper ap2 10
walk ap1; walk ap2
```

```text [আউটপুট]
phone on ap1: 192.168.10.100
phone on ap2: 192.168.10.100
```

খুব বড় campus-এ, যেখানে এক VLAN-এ সবাইকে রাখা যায় না, সেখানে access point-রা একটি **controller**-এর সাথে সুড়ঙ্গ (tunnel) বানিয়ে রাখে। মানুষ অন্য subnet-এর এলাকায় গেলেও চিঠি সুড়ঙ্গ দিয়ে পুরোনো ঘর হয়ে আসে, ঠিকানা বদলায় না। দোকানে তা লাগে না।

## কে ঠিক করে কখন বদলাবে: phone

অনেকে ভাবেন access point phone-কে "হাতবদল" করে, mobile network-এর মতো। Wi-Fi-তে সিদ্ধান্ত নেয় **phone নিজে**, আর সে একটু অলস। হাতের যন্ত্রটি একেবারে অসহ্য না হওয়া পর্যন্ত ছাড়ে না। নাম **sticky client**।

রিনা এক প্রান্ত থেকে আরেক প্রান্তে হাঁটছেন, দুই মাথায় দুটি যন্ত্র, ৪০ মিটার দূরে। দুটি phone, একটি তাড়াতাড়ি বদলায়, আরেকটি আঁকড়ে থাকে:

```python [walk.py]
from math import log10

SPEEDS = [(-55, 400), (-65, 200), (-72, 90), (-80, 25), (-88, 6)]


def signal(metres):
    return round(-35 - 33 * log10(max(metres, 1)))


def speed(dbm):
    return next((mbps for limit, mbps in SPEEDS if dbm >= limit), 0)


for name, leave_at in [("quick phone", -70), ("sticky phone", -90)]:
    using, total, line = 0, 0, []
    for place in range(0, 41, 4):
        here = [signal(place), signal(40 - place)]
        if here[using] < leave_at and here[1 - using] >= here[using] + 8:  # the other one must be clearly better
            using = 1 - using
        total += speed(here[using])
        line.append(f"{'AB'[using]}{here[using]}")
    print(f"{name:13}", " ".join(line), f"  average {total / 11:.0f} Mbps")
```

```bash
python3 walk.py
```

```text [আউটপুট]
quick phone   A-35 A-55 A-65 A-71 A-75 A-78 A-81 B-71 B-65 B-55 B-35   average 203 Mbps
sticky phone  A-35 A-55 A-65 A-71 A-75 A-78 A-81 A-83 A-85 A-86 A-88   average 106 Mbps
```

(A আর B দুটি যন্ত্র, পাশের সংখ্যা dBm। গতির ধাপগুলো মোটামুটি মান।) আঁকড়ে থাকা phone-টি B-এর একেবারে পাশে দাঁড়িয়েও দূরের A-র সাথে ফিসফিস করছে। তাতে তার একার ক্ষতি নয়: ধীর গতিতে বলা মানে **সবার** বাতাস আটকে রাখা।

Phone-কে হুকুম দেওয়া যায় না, কিন্তু ঠেলা যায়:

- **জোর কমান**, যাতে দূর থেকে পুরোনো যন্ত্রটি সত্যিই খারাপ শোনায়। দুই এলাকার মাঝে একটু মেশামেশি থাকুক (দুটিই মোটামুটি -৬৭), কিন্তু বেশি নয়।
- **সবচেয়ে ধীর গতি বন্ধ করুন**, তাহলে খুব দূর থেকে ধরে রাখাই যায় না।
- **802.11k আর 802.11v**: access point phone-কে প্রতিবেশীদের তালিকা দেয় আর বলে, "আপনি বরং ওই যন্ত্রে যান।"
- **802.11r**: বদলানোর সময় পরিচয়ের লম্বা পরীক্ষাটি ছোট করে, যাতে call-এ ফাঁক না পড়ে। খুব পুরোনো যন্ত্র কখনও কখনও এটিতে হোঁচট খায়, তাই আগে পরীক্ষা করে নিন।

## এক যন্ত্র, কয়েকটি নাম, কয়েকটি ঘর

অফিস আর অতিথির জন্য কি আলাদা access point লাগবে? না। একটি যন্ত্র কয়েকটি নাম (**SSID**) দিতে পারে, আর প্রতিটি নামকে একটি VLAN-এ বাঁধা যায়। তাহলে যন্ত্রটির তার হতে হবে **trunk**:

```mermaid
flowchart LR
  R["Rina Office (নাম)"] --> A[access point]
  G["Rina Guest (নাম)"] --> A
  A -- "vlan 10 আর vlan 30 টিকিট" --> S[switch]
  S --> T[রাউটার]
```

Access point এখানে একটি ছোট switch: নামগুলো তার access port, তারটি trunk। তাই [VLAN অধ্যায়ের](./vlans) সব ভুল এখানেও ঘটে। সবচেয়ে চেনা দুটি:

- অতিথি নামে যুক্ত হওয়া যায়, কিন্তু ঠিকানা আসে না: switch-এর port-এ VLAN 30 নেই। **যুক্ত হওয়া** ঘটে phone আর access point-এর মধ্যে, তারের দরকারই হয় না। তাই "connected, no internet"।
- যন্ত্রের নিজের setting-এর পাতা হারিয়ে গেছে: সেটি থাকে টিকিট ছাড়া (native) VLAN-এ, আর কেউ সেটি বদলে দিয়েছেন।

অতিথি নামে আরেকটি setting চালু রাখুন, **client isolation**: একই Wi-Fi-র দুই অতিথি একে অপরকে দেখতে পাবেন না। একজনের laptop-এ virus থাকলে সে অন্যদের খুঁজে পাবে না।

## একটি password, সবার চাবি

দোকানের Wi-Fi-তে একটি password, সবাই জানেন। নাম **PSK** (pre-shared key)। Password-টি কিন্তু বাতাসে কখনও যায় না। দুই পাশ সেটি থেকে একটি লম্বা চাবি বানায়, আর ছোট একটি আলাপে (**4-way handshake**) প্রমাণ করে যে চাবি মিলছে। চাবিটি বানানোর নিয়ম সবার জানা:

```bash
python3 - <<'CODE'
import hashlib
for name in ("IEEE", "RinaCafe"):
    print(name, hashlib.pbkdf2_hmac("sha1", b"password", name.encode(), 4096, 32).hex()[:32], "...")
CODE
```

```text [আউটপুট]
IEEE f42c6fc52df0ebef9ebb4b90b38a5f90 ...
RinaCafe c6715e6b0b97a1f800f8ba35b396bfe0 ...
```

(প্রথমটি নিয়মের বইয়ের নিজের উদাহরণ, নাম `IEEE`, password `password`।) `4096` মানে একই অঙ্ক ৪০৯৬ বার, ইচ্ছে করে ধীর। কারণ WPA2-তে একটি দুর্বলতা আছে: কেউ handshake-এর আলাপটি রেকর্ড করে নিয়ে গেলে বাসায় বসে একটির পর একটি password মিলিয়ে দেখতে পারেন, দোকানে আর আসতে হয় না। তাই password-এর **দৈর্ঘ্যই** সব:

```bash
python3 - <<'CODE'
GUESSES = 1_000_000  # per second: a strong computer with several graphics cards, roughly
for name, size in [("a phone number, 01 and 9 digits", 10**9), ("8 small letters", 26**8), ("4 random words out of 7776", 7776**4), ("6 random words", 7776**6)]:
    days = size / GUESSES / 86400
    print(f"{name:32} {days * 1440:,.0f} minutes" if days < 1 else f"{name:32} {days:,.1f} days" if days < 1000 else f"{name:32} {days / 365:,.0f} years")
CODE
```

```text [আউটপুট]
a phone number, 01 and 9 digits  17 minutes
8 small letters                  2.4 days
4 random words out of 7776       116 years
6 random words                   7,010,208,007 years
```

Phone নম্বরকে password বানানো মানে সতেরো মিনিটের তালা। **WPA3** এই বাসায় বসে মেলানোর পথটিই বন্ধ করে (নতুন আলাপ, **SAE**): প্রতিটি চেষ্টার জন্য আসল যন্ত্রের সাথে কথা বলতে হয়। নতুন সব যন্ত্রে WPA3 আছে, পুরোনোদের জন্য "WPA2/WPA3 mixed" রাখা যায়।

কিন্তু password যত ভালোই হোক, তিনটি সমস্যা রয়ে যায়: কে ঢুকলেন আলাদা করে বোঝা যায় না, একজন চাকরি ছাড়লে **সবার** password বদলাতে হয়, আর কেউ বন্ধুকে বলে দিলে জানার উপায় নেই।

অফিসের জন্য তাই **802.1X** (WPA-Enterprise): সবার নিজের নাম আর নিজের password বা [certificate](./certificates), মিলিয়ে দেখে RADIUS server। করিম চাকরি ছাড়লে শুধু তাঁর নামটি বন্ধ। আরও সুন্দর: server বলে দিতে পারে "ইনি হিসাব বিভাগের, VLAN 10; ইনি শিক্ষানবিশ, VLAN 20"। একটি নামের Wi-Fi, আর মানুষ দেখে ঘর।

একটি সাবধানতা: phone যেন RADIUS server-এর certificate যাচাই করে। না করলে কেউ দোকানের বাইরে একই নামের একটি নকল Wi-Fi বসিয়ে (**evil twin**) সবার নাম আর password সংগ্রহ করতে পারেন।

## বলুন তো, কী হয়েছে?

১. ওপরে উঠলে call কাটে না, কিন্তু ঠিক চার-পাঁচ সেকেন্ড জমে থাকে, তারপর চলে। ঠিকানা দুই তলায় একই।

::: details উত্তর
ঠিকানা একই, তাই VLAN নয়। বাকি থাকে বদলানোর **সময়**। Phone নতুন যন্ত্র খুঁজতে সব channel ঘুরছে (802.11k তালিকা দেয়), অথবা পুরো পরিচয় পরীক্ষা নতুন করে হচ্ছে, বিশেষ করে 802.1X-এ (802.11r তা ছোট করে)। অথবা switch-এর খাতা পুরোনো রয়ে গেছে, phone কিছু না বলা পর্যন্ত।
:::

২. নতুন access point, নাম অতিথি, password ঠিক। Phone "connected" দেখায়, ঠিকানা `169.254.12.7`।

::: details উত্তর
বাতাসের কাজ শেষ, তারের কাজ শুরুই হয়নি। DHCP-র ডাকের উত্তর আসেনি। প্রথমে দেখুন switch-এর ওই port-এ অতিথিদের VLAN আছে কি না, তারপর পথের বাকি trunk-গুলো।
:::

## সাধারণ ভুল

১. **দুই তলায় দুই আলাদা নাম দেওয়া** ("Rina-Down", "Rina-Up")। Phone তখন নিজে থেকে বদলায় না, দূরের পুরোনোটিকে আঁকড়ে থাকে। নাম, password আর নিরাপত্তার ধরন হুবহু এক রাখুন।

২. **দ্বিতীয় যন্ত্র হিসেবে আরেকটি router বসানো, তার নিজের DHCP আর NAT-সহ।** নাম এক হলেও প্রতি তলায় ঠিকানা আলাদা, call কাটবেই। যন্ত্রটিকে **access point mode**-এ দিন, আর তার লাগান LAN socket-এ।

৩. **অতিথির password আর অফিসের password এক রাখা।** তাহলে VLAN-এর দেয়াল কাগজে, বাস্তবে নয়।

## পাঁচ লাইনে সারাংশ

- ভালো roaming মানে ঠিকানা, gateway আর নাম এক, বদলায় শুধু switch-এর খাতা।
- ওপরে উঠলে ঠিকানা বদলালে যন্ত্রটি ভুল VLAN-এ। দুই জায়গায় ঠিকানা দেখাই পরীক্ষা।
- কখন বদলাবে, phone ঠিক করে। জোর কমিয়ে আর ধীর গতি বন্ধ করে তাকে ঠেলতে হয়।
- SSID হলো access port, access point-এর তার হলো trunk।
- এক password মানে সবার এক চাবি। লম্বা রাখুন, WPA3 নিন, অফিসে 802.1X।

## নিজেকে যাচাই করুন

১. রিনার phone একই VLAN-এ হেঁটে গেলেও DHCP-র সাথে আবার কথা বলে কেন, যখন ঠিকানা তো আছেই?

::: details উত্তর
Phone জানে না নতুন যন্ত্রটি একই ঘরের কি না, শুধু নাম দেখে তা বলা যায় না। তাই "আমার আগের ঠিকানাটি এখানেও চলবে?" বলে যাচাই করে। একই ঘর হলে সঙ্গে সঙ্গে "হ্যাঁ"।
:::

২. Client isolation চালু থাকলে অতিথিরা কি দোকানের খোলা printer-এ print দিতে পারবেন, যেটি একই অতিথি Wi-Fi-তে যুক্ত?

::: details উত্তর
না, printer-ও তখন আরেকজন "client"। Printer-কে তারে লাগান, বা আলাদা VLAN-এ রেখে [রাউটারের নিয়মে](./inter-vlan) শুধু print-এর port খুলুন।
:::

## হাতে-কলমে

একটি ছোট পাহারাদার লিখুন, `stairs.py`, যা phone-এ চলবে: প্রতি আধা সেকেন্ডে নিজের ঠিকানা দেখবে, আর বদলালে সময়সহ লিখবে, সাথে বলবে এটি একই ঘর (একই `/24`) না অন্য ঘর। তারপর ভুল VLAN-এ হাঁটিয়ে পরীক্ষা করুন।

::: details সমাধান
```python [stairs.py]
import ipaddress
import json
import subprocess
import time

before = None
for _ in range(14):  # seven seconds
    out = subprocess.run(["ip", "-j", "-4", "addr", "show", "scope", "global"], capture_output=True, text=True).stdout
    cards = [(card["ifname"], a["local"], a["prefixlen"]) for card in json.loads(out) for a in card.get("addr_info", [])]
    now = cards[0] if cards else None
    if now and now != before:
        room = ipaddress.ip_interface(f"{now[1]}/{now[2]}").network
        if before is None:
            print(f"start on {now[0]}: {now[1]}")
        elif room == old_room:
            print(f"now on {now[0]}: {now[1]}, the same room. Calls survive")
        else:
            print(f"now on {now[0]}: {now[1]}, ANOTHER ROOM ({old_room} -> {room}). Calls die")
        before, old_room = now, room
    time.sleep(0.5)
```

```bash
lab roam > /dev/null
walk ap1 > /dev/null
(on phone python3 -u stairs.py > /tmp/stairs &); sleep 1.5
walk ap2 > /dev/null; sleep 1
access upper ap2 30; walk ap1 > /dev/null; sleep 1; walk ap2 > /dev/null
sleep 2; cat /tmp/stairs
```

```text [আউটপুট]
start on ap1: 192.168.10.100
now on ap2: 192.168.10.100, the same room. Calls survive
now on ap1: 192.168.10.100, the same room. Calls survive
now on ap2: 192.168.30.100, ANOTHER ROOM (192.168.10.0/24 -> 192.168.30.0/24). Calls die
```

এই ছোট file হাতে রিনা একবার পুরো বাড়ি হেঁটে এলে কোন কোনায় ঘর বদলে যায়, তার পুরো মানচিত্র হাতে চলে আসে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একই সিঁড়িতে call কাটার কারণ প্রমাণ করতে রিনাকে কী দেখতে বলবেন?
- Switch কীভাবে জানে phone ওপরে গেছে?
- Sticky client সবার ক্ষতি করে কেন?
- PSK আর 802.1X-এর তফাত: একজন চাকরি ছাড়লে কী করতে হয়?

---

**পরের পাতা:** [Part 5 রিভিশন: ছয়টি বিকল অফিস](./part5-review)
