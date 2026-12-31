# ৬৯. কোম্পানির network: আগে কাগজে

> **এই অধ্যায় শেষে পারবেন:** একটি চলমান অফিসে আসলে কী কী লাগানো আছে তা খুঁজে বের করতে, মালিকের কথাকে চারটি কাগজে নামাতে (কী আছে, কে কোন ঘরে, কে কার সাথে কথা বলবে, কী ভাঙলে কী হবে), আর নকশার ভুল network বানানোর **আগে** একটি program দিয়ে ধরতে।
>
> **আগে জানা দরকার:** [Subnet বাড়ানো ও ভাগ](./advanced-subnetting), [VLAN](./vlans), [DMZ ও ঘর ভাগ](./dmz), [Switch](./switching)

## ঘটনাটি: সুন্দর ছবি, আর চিলেকোঠার তার

রিনার দোকান এখন কোম্পানি। দুই তলা, চট্টগ্রামে শাখা, একটি order-এর database, আর দোতলায় বসার জায়গায় শত শত ক্রেতার phone। অথচ network-টি প্রথম দিনেরই: সবাই একটি ঘরে, একটি রাউটার, একটি লাইন।

রিনা বললেন, "নতুন করে করো। এমনভাবে, যেন পাঁচ বছর না ছুঁতে হয়।"

রাফি এক সন্ধ্যায় একটি চমৎকার ছবি আঁকলেন। চার রঙের চারটি ঘর, দুটি রাউটার, তীরচিহ্ন। তুহিন ছবিটি অনেকক্ষণ দেখে বললেন, "সুন্দর। এটা কি **যা আছে** তার ছবি, না **যা তুমি ভাবো** তার?"

"একই তো।"

"দোতলার switch-এ কয়টা তার ঢুকেছে?"

রাফি ছবি দেখে বললেন, তিনটি: ম্যানেজার, অতিথিদের Wi-Fi, আর নিচতলার সংযোগ। দুজনে গিয়ে গুনলেন। একটি বেশি। সেই তার দেয়াল বেয়ে ছাদের দিকে উঠে গেছে, চিলেকোঠায়। ওপারে কী, কেউ জানে না।

## সহজ উপমা: বাড়ি ভাঙার আগের মাপজোখ

পুরোনো বাড়ি নতুন করে গড়ার আগে ভালো মিস্ত্রি আঁকতে বসেন না, ঘুরতে বেরোন। কোন দেয়ালের ভেতরে গ্যাসের পাইপ, কোন তার কোথায় গেছে, কোন দরজা দিয়ে আসলে সবাই যাতায়াত করে। তারপর মালিককে জিজ্ঞেস করেন **কীভাবে থাকেন**, "কয়টা দেয়াল চান" নয়। আঁকা আসে সবার শেষে।

আমাদের চারটি কাগজও সেই ক্রমে:

1. **কী আছে।** চোখে দেখে, যন্ত্রকে জিজ্ঞেস করে। স্মৃতি থেকে নয়।
2. **কে কোন ঘরে।** ঘর, ঠিকানা, বাড়ার জায়গা।
3. **কে কার সাথে কথা বলবে।** যা লেখা নেই, তা নিষেধ।
4. **কী ভাঙলে কী হবে।** আর তার কোনটি ঠেকাতে টাকা খরচ করব, কোনটি মেনে নেব।

## কাগজ ১: কী আছে

নিচে কোম্পানির আজকের network, দুটি switch-এ সবাই একসাথে:

```bash
lab bare
```

```text [আউটপুট]
ground   counter, db, camera, and router r1 --- isp1 (50 Mbps) ---\
  |      (one cable)                                               big --- web, dns, and ctg (Chattogram) --- karim
upper    manager, guest, and router r2 ------- isp2 (20 Mbps) ---/
```

ছবিটি কোম্পানি যা **জানে**, তার। চিলেকোঠা এতে নেই। যন্ত্রকে জিজ্ঞেস করি। দুটি উৎস, দুটিই [Switch-এর অধ্যায়](./switching) থেকে চেনা:

- রাউটার থেকে পুরো ঘরে একবার ডাক: কে কে সাড়া দেয়, কোন কোন দরজা খোলা। (নিজের network, মালিকের লিখিত অনুমতি নিয়ে।)
- তারপর switch-এর খাতা: কোন MAC কোন port-এ দেখা গেছে।

```bash
on r1 nmap -sn -n 192.168.1.0/24 | grep -c "MAC Address"
on upper bridge fdb show br br0 | grep -v permanent | awk '{print $3, $1}' | sort
on ground bridge fdb show br br0 | grep -v permanent | grep -c "dev upper"
```

```text [আউটপুট]
6
attic 02:00:00:00:01:77
ground 02:00:00:00:01:01
guest 02:00:00:00:01:50
manager 02:00:00:00:01:20
3
```

রাউটার ছাড়া ছয়জন সাড়া দিল, আমরা জানতাম পাঁচজনের কথা। আর দোতলার switch-এর খাতায় `attic` নামের port-এর পেছনে একটি যন্ত্র: `...:01:77`। (ল্যাবে port-এর নামেই সূত্র। আসল switch-এ দেখবেন `port 14`, আর তারটি হাতে ধরে অনুসরণ করতে হবে।)

শেষ সংখ্যাটি নিচতলার switch থেকে: তার `upper` নামের একটি port-এর পেছনে তিনটি MAC, কারণ ওই তারে পুরো দোতলা। এক port-এ একটির বেশি MAC মানে ওপারে আরেকটি switch বা access point। অচেনা port-এ একাধিক MAC দেখলে বুঝবেন টেবিলের নিচে কেউ একটি ছোট switch লাগিয়েছেন।

চেনা যন্ত্রের তালিকার সাথে মিলিয়ে অচেনাদের বের করার কাজটি বারবার লাগবে, তাই একটি program:

```text [known.txt]
02:00:00:00:01:01 r1       ground  router, 2 years old
02:00:00:00:01:10 counter  ground  the cash desk
02:00:00:00:01:20 manager  upper   Rina's desk
02:00:00:00:01:50 guest    upper   the Wi-Fi of the customers
02:00:00:00:01:60 db       ground  the order database
02:00:00:00:01:90 camera   ground  above the cash desk
```

```python [survey.py]
import re
import subprocess
import sys

def run(*command):
    return subprocess.run(command, capture_output=True, text=True).stdout

known = {line.split()[0]: line.split()[1] for line in open("known.txt")}
found = run("ip", "netns", "exec", "r1", "nmap", "-n", "-p", "22,80,443,5432,8000,8080,9100", sys.argv[1])
for part in found.split("Nmap scan report for ")[1:]:
    address = part.split()[0]
    mac = re.search(r"MAC Address: (\S+)", part)
    if mac is None:
        continue
    doors = re.findall(r"^(\d+)/tcp\s+open", part, re.M)
    name = known.get(mac[1].lower(), "??? UNKNOWN")
    print(f"{address:<14} {mac[1].lower()}  {name:<12} open: {', '.join(doors) or 'nothing'}")
```

```bash
python3 survey.py 192.168.1.0/24
on guest curl -s -m 2 http://192.168.1.77:8080/
```

```text [আউটপুট]
192.168.1.10   02:00:00:00:01:10  counter      open: 8000
192.168.1.20   02:00:00:00:01:20  manager      open: 8000
192.168.1.50   02:00:00:00:01:50  guest        open: 8000
192.168.1.60   02:00:00:00:01:60  db           open: 5432
192.168.1.77   02:00:00:00:01:77  ??? UNKNOWN  open: 8080
192.168.1.90   02:00:00:00:01:90  camera       open: 8080
recorder: 90 days of film, no password
```

চিলেকোঠায় একটি **recorder**: ক্যামেরার নব্বই দিনের ছবি, password ছাড়া। আর শেষ লাইনটি দেখুন, আমরা সেটি খুললাম **অতিথির phone থেকে**। চার বছর আগে যিনি ক্যামেরা বসিয়েছিলেন, তিনি লাগিয়ে গেছেন, কাউকে বলেননি।

এই যন্ত্রটি নকশায় না থাকলে দুটির একটি ঘটত। হয় নতুন network-এ সেটি কোথাও পৌঁছাত না, আর তিন মাস পরে চুরির দিনে জানা যেত কোনো ছবি নেই। নয়তো কেউ না জেনে অতিথিদের ঘরেই রেখে দিত। **প্রতিটি অচেনা যন্ত্রের একজন মালিক বের করুন, তারপর আঁকুন।**

## কাগজ ২: কে কোন ঘরে

ঘর ভাগ হয় **বিশ্বাস আর কাজ** দেখে, তলা বা বিভাগ দেখে নয়। দুটি যন্ত্রকে আলাদা ঘরে রাখার প্রশ্ন একটিই: "একটি দখল হলে অন্যটিকে কি বাঁচাতে চাই?"

- **office**: কাউন্টার, ম্যানেজার। কোম্পানির নিজের যন্ত্র, নিজের মানুষ।
- **servers**: order-এর database। সবচেয়ে দামি, সবচেয়ে কম মানুষের দরকার।
- **things**: ক্যামেরা, recorder। কেউ update করে না, password দুর্বল। এরা **দখল হবেই** ধরে নিয়ে ঘর দিন।
- **guests**: ক্রেতাদের phone। এরা internet চায়, আর কিছু নয়।
- **ctg**: চট্টগ্রাম শাখা, সুড়ঙ্গের ওপারে।

রাফির প্রথম খসড়া আর তিন বছর পরের আন্দাজ:

```text [draft.plan]
# room <name> <VLAN> <network> <what it is for>
room office   10  192.168.1.0/24  counters and desks
room servers  20  10.47.2.0/24    the order database
room guests   30  10.47.4.0/24    phones of the customers
room things   40  10.47.16.0/20   cameras and the recorder
room ctg      -   10.47.17.0/24   Chattogram, behind the tunnel

# host <name> <room> <last number> <MAC>: always the same address
host db      servers  60  02:00:00:00:01:60
host camera  things   90  02:00:00:00:01:90

# allow <from> <to> <port, or any>. What is not here is forbidden
allow office  servers   5432
allow office  thingz    8080
allow ctg     servers   5432
allow office  internet  any
allow guests  internet  any
```

```text [needs.txt]
office 60
servers 10
guests 400
things 40
```

দেখতে ঠিকঠাক, আর এতে **চারটি** ভুল আছে। পাতাটি নামানোর আগে দুই মিনিট খুঁজুন।

মানুষের চোখ এ ধরনের ভুল ধরতে খারাপ, program ভালো। তাই নকশাটি ছবিতে নয়, এমন একটি file-এ রাখছি যেটি যন্ত্রও পড়তে পারে:

```python [check.py]
import ipaddress
import pathlib
import sys

rooms, hosts, allowed, trouble = {}, [], [], []
for line in pathlib.Path(sys.argv[1]).read_text().splitlines():
    word, *rest = line.split() or ["#"]
    if word == "room":
        rooms[rest[0]] = ipaddress.ip_network(rest[2])
    elif word == "host":
        hosts.append(rest)
    elif word == "allow":
        allowed.append(rest)

names = list(rooms)
for i, a in enumerate(names):
    for b in names[i + 1:]:
        if rooms[a].overlaps(rooms[b]):
            trouble.append(f"{a} and {b} overlap: {rooms[a]} and {rooms[b]}")
    if rooms[a].subnet_of(ipaddress.ip_network("192.168.0.0/23")):
        trouble.append(f"{a} uses {rooms[a]}, like half of the homes in the world: a VPN from home will not work")

for line in open("needs.txt"):
    name, people = line.split()
    # .0 and the last one are not for people, .1 to .9 are for routers
    places = rooms[name].num_addresses - 11
    if places < int(people) * 1.2:
        trouble.append(f"{name}: {people} are expected, and there is room for {places}")

for source, target, port in allowed:
    for name in (source, target):
        if name not in rooms and name != "internet":
            trouble.append(f"allow {source} {target}: there is no room called {name}")

print(*trouble or ["no trouble found"], sep="\n")
print()
places = names + ["internet"]
print(f"{'from':<10}" + "".join(f"{p:<10}" for p in places).rstrip())
for a in names:
    row = []
    for b in places:
        ports = [port for s, t, port in allowed if (s, t) == (a, b)]
        row.append("." if a == b else ",".join(ports) or "-")
    print(f"{a:<10}" + "".join(f"{cell:<10}" for cell in row).rstrip())
```

```bash
python3 check.py draft.plan
```

```text [আউটপুট]
office uses 192.168.1.0/24, like half of the homes in the world: a VPN from home will not work
things and ctg overlap: 10.47.16.0/20 and 10.47.17.0/24
guests: 400 are expected, and there is room for 245
allow office thingz: there is no room called thingz

from      office    servers   guests    things    ctg       internet
office    .         5432      -         -         -         any
servers   -         .         -         -         -         -
guests    -         -         .         -         -         any
things    -         -         -         .         -         -
ctg       -         5432      -         -         .         -
```

একটি একটি করে, কারণ প্রতিটিই আসল জীবনে বড় দাম নেয়:

১. **office-এ `192.168.1.0/24`।** আজ চলবে। যেদিন রিনা [বাড়ি থেকে VPN](./vpn-remote) দিয়ে ঢুকবেন, তাঁর বাড়ির রাউটারও `192.168.1.0/24`, আর চিঠি বাড়ির ঘরেই ঘুরবে। কোম্পানির জন্য `10.`-এর ভেতরে একটি অচেনা কোণ বাছুন। আমরা নিয়েছি `10.47`।

২. **things আর ctg এক পাড়ায়।** `10.47.16.0/20` মানে `10.47.16.0` থেকে `10.47.31.255`, আর তার ভেতরেই চট্টগ্রাম। যেদিন সুড়ঙ্গ বসবে, সেদিন কিছু ক্যামেরা বা পুরো শাখা হারাবে। ৪০টি যন্ত্রের জন্য `/20` (চার হাজার) কেউ চায়ওনি।

৩. **guests-এ জায়গা কম।** `/24`-এ ২৪৫ জন, আসবে ৪০০। DHCP-র ঠিকানা ফুরোলে শেষের মানুষটি দেখেন "Wi-Fi connected, no internet"।

৪. **`thingz`।** একটি বানান। হাতে firewall লিখলে এটি একটি নিয়ম হারিয়ে যাওয়া হতো।

## কাগজ ৩: কে কার সাথে কথা বলবে

নিচের ছকটি পড়ার নিয়ম: বাঁ দিকের ঘর থেকে উপরের ঘরে **কথা শুরু করা** যাবে কি না। উত্তর ফেরার অনুমতি আলাদা লাগে না, [firewall মনে রাখে](./firewall)।

এই ছকটি রিনাকে দেখানোর জিনিস। তাঁকে "VLAN ৩০" বলবেন না, বলুন: "ক্রেতার phone থেকে কি order-এর database খোলা যাবে?" তিনি এক সেকেন্ডে "না" বলবেন। "ম্যানেজার নিজের কম্পিউটার থেকে ক্যামেরা দেখবেন?" "হ্যাঁ।" কুড়িটি প্রশ্ন, দশ মিনিট। পরে কেউ "এটা বন্ধ কেন" বললে দেখানোর মতো একটি সিদ্ধান্ত থাকে।

দুটি উত্তর প্রায়ই চমক দেয়:

- **ক্যামেরা কি internet পাবে?** ছকে `-`। বেশির ভাগ সস্তা ক্যামেরা নিজে থেকে বাইরে কোথাও কথা বলে। দরকার না জানা পর্যন্ত বন্ধ।
- **server কি internet পাবে?** update নামাতে লাগে, তাই এখানে `any`। আরও কড়া জায়গায় শুধু নির্দিষ্ট ঠিকানায়।

শোধরানো নকশা, এটিই পরের তিন অধ্যায়ের ভিত্তি:

```text [company.plan]
# room <name> <VLAN> <network> <what it is for>
room office   10  10.47.1.0/24   counters and desks
room servers  20  10.47.2.0/24   the order database
room guests   30  10.47.4.0/23   phones of the customers
room things   40  10.47.3.0/24   cameras and the recorder
room ctg      -   10.47.17.0/24  Chattogram, behind the tunnel

# host <name> <room> <last number> <MAC>: always the same address
host db      servers  60  02:00:00:00:01:60
host camera  things   90  02:00:00:00:01:90
host attic   things   77  02:00:00:00:01:77

# allow <from> <to> <port, or any>. What is not here is forbidden
allow office  servers   5432
allow office  things    8080
allow ctg     servers   5432
allow office  internet  any
allow servers internet  any
allow guests  internet  any
```

```bash
python3 check.py company.plan
```

```text [আউটপুট]
no trouble found

from      office    servers   guests    things    ctg       internet
office    .         5432      -         8080      -         any
servers   -         .         -         -         -         any
guests    -         -         .         -         -         any
things    -         -         -         .         -         -
ctg       -         5432      -         -         .         -
```

ঢাকার সব ঘর `10.47.0.0/20`-এর ভেতরে, চট্টগ্রাম `10.47.16.0/20`-এর ভেতরে। তাই চট্টগ্রামের রাউটারে ঢাকার জন্য **একটি** লাইনই যথেষ্ট, আর সিলেট খুললে তার জন্য `10.47.32.0/20` খালি পড়ে আছে। এটিই [summary route](./advanced-subnetting)-এর জন্য জায়গা রেখে আঁকা।

## কাগজ ৪: কী ভাঙলে কী হবে

এই কাগজটি সবচেয়ে কম লেখা হয়, আর সবচেয়ে বেশি দরকার পড়ে। প্রতিটি জিনিসের পাশে তিনটি ঘর: ভাঙলে কী থামে, ঘণ্টায় কত ক্ষতি, ঠেকাতে কত লাগে। টাকার অঙ্কগুলো রিনার আন্দাজ, আপনার দোকানে আলাদা:

| যা ভাঙে | যা থামে | সিদ্ধান্ত |
| --- | --- | --- |
| Internet লাইন (মাসে এক-দুবার) | bKash, website-এর order | দ্বিতীয় কোম্পানির লাইন |
| রাউটার (বছরে একবার, কিন্তু সারতে দিন) | সব | দ্বিতীয় রাউটার, নিজে দায়িত্ব নেয় |
| দুই তলার মাঝের তার | দোতলা থেকে database | মেনে নিলাম। একটি বাড়তি তার আলমারিতে |
| একটি switch | সেই তলা | মেনে নিলাম। একই মডেলের একটি বাড়তি, settings-সহ |
| Database যন্ত্র | order | network দিয়ে সারে না: backup, আলাদা কথা |
| বিদ্যুৎ | সব | UPS, আধ ঘণ্টা |

"মেনে নিলাম" লেখা দুর্বলতা নয়, **সৎ সিদ্ধান্ত**। সবকিছুর দুটি করে রাখলে খরচ দ্বিগুণ, আর জটিলতা তারও বেশি। বিপদ সেই ঝুঁকিতে যেটি কেউ লেখেনি।

## রহস্যের সমাধান

তুহিনের প্রশ্নের উত্তর এখন স্পষ্ট। রাফির প্রথম ছবি ছিল তাঁর **ধারণার** ছবি, আর ধারণা আর তারের মাঝে ফাঁকটি ছিল ঠিক একটি তার, নব্বই দিনের ছবিসহ। Network-কে জিজ্ঞেস করতে লেগেছে দুটি command।

আর নকশার চারটি ভুল ধরা পড়েছে কাগজে, যেখানে একটি ভুলের দাম একবার delete চাপা। চালু network-এ একই ভুলের দাম একটি রাত।

## বলুন তো, কী হবে?

১. ক্যামেরা আর recorder এক ঘরে (`things`)। recorder ক্যামেরার ছবি নিতে পারবে? firewall-এ তো কোনো অনুমতি লেখা নেই।

::: details উত্তর
পারবে। একই ঘরের চিঠি রাউটারে যায়ই না, switch থেকেই সোজা পৌঁছায়। তাই firewall-এর ছক শুধু **ঘর থেকে ঘরে**। একই সাথে এটি একটি সীমা: একটি ক্যামেরা দখল হলে বাকি ক্যামেরাগুলো তার নাগালে।
:::

২. printer কোন ঘরে যাবে? office-এর সবাই ছাপে, ক্রেতাও মাঝে মাঝে চান।

::: details উত্তর
`things`, কারণ সেটিও update না হওয়া যন্ত্র। office থেকে port ৯১০০ খোলা। ক্রেতার জন্য দরজা না খুলে ভালো উত্তর হলো: ক্রেতা file পাঠাবেন, কাউন্টার ছাপবে। সব চাওয়ার উত্তর firewall-এর নিয়ম নয়।
:::

## সাধারণ ভুল

১. **ঘরের সংখ্যা দিয়ে নিরাপত্তা মাপা।** বারোটি VLAN, আর মাঝে "সবাই সবাইকে": এটি এক ঘরের চেয়ে নিরাপদ নয়, শুধু জটিল। নিরাপত্তা দেয় ছকটি।

২. **ঠিক মাপে মাপা ঘর।** আজ ৬০ জন, তাই `/26`। ভেতরের ঠিকানা বিনা পয়সার, নতুন করে নম্বর দেওয়া নয়। দ্বিগুণ রাখুন।

৩. **নকশা শুধু একজনের মাথায় বা একটি ছবিতে রাখা।** ছবি মানুষের জন্য, `company.plan` যন্ত্রের জন্য। যেটি থেকে network **বানানো** হয়, সেটিই সত্যি থাকে।

## পাঁচ লাইনে সারাংশ

- আগে যা আছে তা খুঁজুন, তারপর আঁকুন; অচেনা যন্ত্রের মালিক বের করুন।
- ঘর হয় বিশ্বাস দেখে, ঠিকানায় দ্বিগুণ জায়গা, শাখার জন্য আলাদা পাড়া।
- কে কার সাথে কথা **শুরু** করতে পারে, সেই ছক মালিকের ভাষায়।
- কী ভাঙলে কী হবে, আর কোনটি মেনে নিলাম, দুটিই লেখা।
- নকশা এমন file-এ, যেটি program পরীক্ষা করতে পারে।

## নিজেকে যাচাই করুন

১. `10.47.4.0/23` কোন ঠিকানা থেকে কোনটি পর্যন্ত, আর `10.47.5.0/24` কি কাউকে দেওয়া যাবে?

::: details উত্তর
`10.47.4.0` থেকে `10.47.5.255`। তাই `10.47.5.0/24` এর ভেতরেই পড়ে, আর কাউকে দেওয়া যাবে না। খাতায় শুধু শুরুর ঠিকানা লিখে রাখলে এই ভুলটি হয়, তাই মাপ সহ লিখুন।
:::

২. জরিপে একটি যন্ত্র সাড়া দেয়নি, কিন্তু switch-এর খাতায় তার MAC আছে। কেন?

::: details উত্তর
`ping` আর পরীক্ষা করা দরজাগুলো সে বন্ধ রেখেছে, অথবা তার ঠিকানা অন্য কোনো পাড়ার, তাই ডাক তার কাছে পৌঁছায়ইনি। Switch ঠিকানা দেখে না, শুধু MAC দেখে, তাই সে কাউকে ফাঁকি দিতে দেয় না। দুটি উৎস মিলিয়ে দেখার কারণ এটিই।
:::

## হাতে-কলমে

সিলেট শাখা খুলবে: ৩০ জন মানুষ, ৮টি ক্যামেরা, তারাও order-এর database চায়, আর তাদের ক্যামেরা ঢাকার office থেকে দেখা যাবে। `company.plan`-এ কী কী যোগ হবে? যোগ করে `check.py` দিয়ে দেখান।

::: details সমাধান
```bash
cp company.plan syl.plan
cat >> syl.plan <<'PLAN'
room syl        -  10.47.33.0/24  Sylhet, desks
room sylthings  -  10.47.35.0/24  Sylhet, cameras
allow syl     servers    5432
allow office  sylthings  8080
PLAN
python3 check.py syl.plan | head -n 1
python3 check.py syl.plan | grep -E "^(syl|office)"
python3 -c 'import ipaddress as i; big = i.ip_network("10.47.32.0/20"); print([i.ip_network(n).subnet_of(big) for n in ("10.47.33.0/24", "10.47.35.0/24")])'
```

```text [আউটপুট]
no trouble found
office    .         5432      -         8080      -         -         8080      any
syl       -         5432      -         -         -         .         -         -
sylthings -         -         -         -         -         -         .         -
[True, True]
```

দুটি ঘরই সিলেটের পাড়া `10.47.32.0/20`-এর ভেতরে, তাই ঢাকার রাউটারে সিলেটের জন্যও একটিই লাইন লাগবে। আর সিলেটের নিজের internet নিজের লাইনেই যাবে, ঢাকা ঘুরে নয়, তাই এখানে `internet` লেখা নেই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চারটি কাগজের নাম আর ক্রম।
- দুটি যন্ত্র আলাদা ঘরে যাবে কি না, কোন এক প্রশ্নে ঠিক হয়?
- অফিসে `192.168.1.0/24` কেন নয়?
- "মেনে নিলাম" কেন লিখে রাখি?

---

**পরের অধ্যায়:** [কোম্পানির network: এক রাতে বাসা বদল](./company-build)
