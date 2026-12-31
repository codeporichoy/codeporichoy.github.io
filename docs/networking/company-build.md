# ৭০. কোম্পানির network: এক রাতে বাসা বদল

> **এই অধ্যায় শেষে পারবেন:** একটি নকশার file থেকে রাউটারের সব settings program দিয়ে লিখিয়ে নিতে, একটি চালু অফিসকে এক ঘর থেকে চার ঘরে সরাতে এমন ক্রমে যাতে নিজে বাইরে আটকে না যান, আর শেষে "হয়েছে মনে হয়" নয়, নকশার সাথে মিলিয়ে প্রমাণ দিতে।
>
> **আগে জানা দরকার:** [আগে কাগজে](./company-plan), [VLAN](./vlans), [ঘর থেকে ঘরে](./inter-vlan), [দোকানের রাউটার](./shop-router), [দুটি রাউটার, একটি ঠিকানা](./vrrp)

## ঘটনাটি: রাত এগারোটা, দোতলায়

দোকান বন্ধ। রাফি দোতলায় ম্যানেজারের টেবিলে laptop নিয়ে বসেছেন। আজ রাতে চার ঘর হবে, কাল সকাল নয়টায় দোকান খুলবে।

প্রথম কাজ, ভাবলেন তিনি, দোতলার switch, কারণ সেটি পাশেই। দোতলা থেকে নিচতলার তারটিকে নতুন নকশামতো সাজাতে একটি command দিলেন।

Enter চাপার সাথে সাথে তাঁর পর্দা জমে গেল। Switch-এ আর ঢোকা যায় না, রাউটারেও না, internet-ও না। যে তারে বসে কাজ করছিলেন, সেই তারের নিয়মই বদলে ফেলেছেন।

মই নিয়ে switch-এর কাছে যেতে হলো, console-এর তার লাগবে, সেটি নিচতলার আলমারিতে, আলমারির চাবি রিনার কাছে। রাত সাড়ে বারোটা।

তুহিন phone-এ বললেন, "ডালে বসে ডাল কাটতে নেই। আগে কোন দিকটা কাটতে হয়, সেটা ঠিক করে নিতে হয় **দিনের বেলায়**।"

## সহজ উপমা: ভাড়াটেসহ বাড়ি মেরামত

খালি বাড়ি গড়া সোজা। যে বাড়িতে মানুষ থাকে, সেটি মেরামতের কৌশল আলাদা:

- আগে **নতুন ঘর** তৈরি, তারপর মানুষ সরানো, তারপর পুরোনো দেয়াল ভাঙা।
- সবচেয়ে **দূরের** কাজ আগে, নিজের পায়ের নিচেরটি সবার শেষে।
- প্রতিটি ধাপের পরে একবার ঘুরে দেখা: পানি আছে, বিদ্যুৎ আছে।
- আর একটি সময় ঠিক করা, "রাত দুটোর মধ্যে না হলে সব আগের মতো করে দেব"।

## আজ রাতের আগের ছবি

মাপ ছাড়া বদলানো মানে অন্ধকারে হাতড়ানো। তাই একটি ছোট সাহায্যকারী বানিয়েছি, `matrix`: প্রতিটি ঘরের একজন বাকি সব ঘরের দরজায় টোকা দেয়, আর কে খুলল তা লেখা হয়।

```bash
lab bare >/dev/null
matrix
```

```text [আউটপুট]
from     office   servers  things   guests   ctg      internet
office   .        yes      yes      yes      -        yes
servers  yes      .        yes      yes      -        yes
things   yes      yes      .        yes      -        yes
guests   yes      yes      yes      .        -        yes
ctg      -        -        -        -        .        yes
```

বাঁ থেকে ডানে পড়ুন। অতিথির phone (`guests`) order-এর database খুলতে পারে, ক্যামেরা ম্যানেজারের folder খুলতে পারে। চট্টগ্রাম শুধু internet পায়, ঢাকার কিছু না। এই ছকটিকে আজ রাতে [আগের অধ্যায়ের](./company-plan) নকশার ছক হতে হবে।

মেলানোর কাজটিও যন্ত্রের:

```python [verify.py]
import pathlib
import sys

DOORS = {"office": "8000", "servers": "5432", "things": "8080", "guests": "8000", "ctg": "8000", "internet": "80"}
allowed = {}
for line in pathlib.Path(sys.argv[1]).read_text().splitlines():
    if line.startswith("allow "):
        source, target, port = line.split()[1:4]
        allowed.setdefault((source, target), set()).add(port)

head, *rows = [line.split() for line in sys.stdin]
wrong = 0
for source, *answers in rows:
    for target, answer in zip(head[1:], answers):
        if (source, target) == ("ctg", "internet"):
            continue  # Chattogram has a line of its own
        planned = "yes" if allowed.get((source, target), set()) & {"any", DOORS[target]} else "-"
        if answer not in (planned, "."):
            wrong += 1
            print(f"{source} -> {target}: the plan says {planned}, the network says {answer}")
print(f"{wrong} differences between the plan and the network")
```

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
matrix | python3 verify.py company.plan | tail -n 4
```

```text [আউটপুট]
guests -> servers: the plan says -, the network says yes
guests -> things: the plan says -, the network says yes
ctg -> servers: the plan says yes, the network says -
12 differences between the plan and the network
```

এতগুলো অমিল। কাজ শেষ হবে যেদিন সংখ্যাটি শূন্য। **কাজ শুরুর আগেই "শেষ" কাকে বলে ঠিক করা হলো।**

## নকশা থেকে settings

দুটি রাউটার, চারটি ঘর, ছয়টি অনুমতি। হাতে লিখলে প্রায় দেড়শো লাইন, দুবার, প্রায় একই কিন্তু পুরো এক নয়। এমন লেখাতেই মানুষ ভুল করে। তাই লিখবে program, আমরা লিখব শুধু নকশা।

```python [make.py]
import ipaddress
import pathlib
import sys

plan = pathlib.Path(sys.argv[1])
rooms, hosts, allowed = {}, [], []
for line in plan.read_text().splitlines():
    word, *rest = line.split() or ["#"]
    if word == "room":
        rooms[rest[0]] = (rest[1], ipaddress.ip_network(rest[2]))
    elif word == "host":
        hosts.append(rest)
    elif word == "allow":
        allowed.append(rest)

local = {name: (vlan, net) for name, (vlan, net) in rooms.items() if vlan != "-"}
card = {name: f"lan.{vlan}" for name, (vlan, net) in local.items()} | {"ctg": "wg0"}
note = f"# written by make.py from {plan.name}. Do not edit: change the plan and run it again\n"

def rules(line):
    text = [note + "flush ruleset", "table ip company {", "  chain through {",
            "    type filter hook forward priority filter; policy drop;",
            "    ct state established,related accept"]
    for source, target, port in allowed:
        door = "" if port == "any" else f" tcp dport {port}"
        way_out = line if target == "internet" else card[target]
        text.append(f'    iifname "{card[source]}" oifname "{way_out}"{door} accept')
    text += ["    counter", "  }", "  chain inside {",
             "    type filter hook input priority filter; policy drop;",
             '    ct state established,related accept', '    iifname "lo" accept',
             "    ip protocol { icmp, vrrp } accept",
             '    iifname "lan.*" udp dport { 53, 67 } accept', '    iifname "lan.*" tcp dport 53 accept', "  }",
             "  chain out {", "    type nat hook postrouting priority srcnat;",
             f'    oifname "{line}" masquerade', "  }", "}"]
    return text

def names(first):
    text = [note + "no-resolv", "no-hosts", "server=198.51.100.53", "local=/rina.internal/", "dhcp-sequential-ip", "no-ping", "except-interface=wg0"]
    for name, (vlan, net) in local.items():
        text += [f"dhcp-range=set:{name},{net[first]},{net[first + 49]},{net.netmask},12h",
                 f"dhcp-option=tag:{name},option:router,{net[1]}", f"dhcp-option=tag:{name},option:dns-server,{net[1]}"]
    for name, room, number, mac in hosts:
        address = local[room][1][int(number)]
        text += [f"dhcp-host={mac},{address}", f"host-record={name}.rina.internal,{address}"]
    return text

def vrrp(line, priority):
    text = [note + "global_defs {", "  script_user root", "  enable_script_security", "}",
            "vrrp_script line {", '  script "/usr/bin/ping -c 1 -W 1 198.51.100.1"', "  interval 1", "  fall 2", "  rise 2", "  weight -50", "}",
            "vrrp_instance company {", "  interface lan.10", "  virtual_router_id 47", f"  priority {priority}", "  advert_int 1", "  virtual_ipaddress {"]
    text += [f"    {net[1]}/{net.prefixlen} dev {card[name]}" for name, (vlan, net) in local.items()]
    return text + ["  }", "  track_script {", "    line", "  }",
                   '  notify_master "/etc/company/vpn.sh up"', '  notify_backup "/etc/company/vpn.sh down"', '  notify_fault "/etc/company/vpn.sh down"', "}"]

for router, line, own, priority, first in (("r1", "isp1", 2, 150, 100), ("r2", "isp2", 3, 120, 150)):
    folder = plan.parent / router
    folder.mkdir(exist_ok=True)
    cards = [f"{vlan} {net[own]}/{net.prefixlen}" for vlan, net in local.values()]
    for file, text in (("cards", cards), ("rules.nft", rules(line)), ("names.conf", names(first)), ("vrrp.conf", vrrp(line, priority))):
        (folder / file).write_text("\n".join(text) + "\n")
print(f"{len(local)} rooms, {len(allowed)} permissions, written for r1 and r2")
```

লম্বা, কিন্তু ভেতরে মাত্র তিনটি কাজ, আর তিনটিই চেনা:

- `rules`: `allow`-এর প্রতিটি লাইন একটি firewall-এর লাইন হয়। শুরুতে `policy drop`, তাই যা লেখা নেই তা বন্ধ। `servers`-এর মতো নাম বদলে যায় card-এর নামে (`lan.20`), আর ভুল নাম পেলে program ওখানেই থেমে যায়, আধখানা file লেখে না।
- `names`: প্রতি ঘরের জন্য [DHCP](./dhcp-basics)-র একটি ভাগ। gateway আর DNS দুটিই `.1`। `r1` বিলি করে `.100` থেকে, `r2` `.150` থেকে, যেন দুজন একই ঠিকানা দুজনকে না দেয়।
- `vrrp`: প্রতি ঘরের `.1` ঠিকানাটি কারও একার নয়, [যে প্রধান তার](./vrrp)। প্রধান হওয়ার শর্ত, নিজের লাইন দিয়ে বাইরের একটি যন্ত্রকে পাওয়া। (`notify`-এর তিন লাইন চট্টগ্রামের জন্য, পরের অধ্যায়ে।)

```bash
cp company.plan make.py verify.py /etc/company/
python3 /etc/company/make.py /etc/company/company.plan
ls /etc/company/r1
grep accept /etc/company/r1/rules.nft | head -n 5
cat /etc/company/r1/cards
```

```text [আউটপুট]
4 rooms, 6 permissions, written for r1 and r2
cards
names.conf
rules.nft
vrrp.conf
    ct state established,related accept
    iifname "lan.10" oifname "lan.20" tcp dport 5432 accept
    iifname "lan.10" oifname "lan.40" tcp dport 8080 accept
    iifname "wg0" oifname "lan.20" tcp dport 5432 accept
    iifname "lan.10" oifname "isp1" accept
10 10.47.1.2/24
20 10.47.2.2/24
30 10.47.4.2/23
40 10.47.3.2/24
```

চারটি file, আর এখনো network-এ কিছুই বদলায়নি। এই ফাঁকটি দামি: বসানোর আগে file-গুলো পড়া যায়, তুহিনকে পাঠানো যায়, পরীক্ষা করা যায়।

বসানোর কাজটি আলাদা, আর [গত রাউটারের](./shop-router) শিক্ষা মেনে: আগে শুধু পড়ে দেখা, তারপর পাহারা, তারপর দরজা:

```bash [apply.sh]
#!/bin/bash
# apply.sh <router>: put the files of /etc/company/<router> to work on that router
set -e
dir=/etc/company/$1; run=/run/company/$1
on() { ip netns exec "$@"; }
stop() { [ -f $1 ] || return 0; local p=$(cat $1); kill $p 2>/dev/null || return 0; for i in $(seq 50); do kill -0 $p 2>/dev/null || return 0; sleep 0.1; done; }

on $1 nft -c -f $dir/rules.nft                      # only checks. A mistake stops us here, and nothing has changed
on $1 nft -f $dir/rules.nft                         # the guard first, the doors later
ip -n $1 addr flush dev lan
while read vlan address; do
  ip -n $1 link add link lan name lan.$vlan type vlan id $vlan 2>/dev/null || true
  ip -n $1 addr replace $address dev lan.$vlan; ip -n $1 link set lan.$vlan up
done <$dir/cards
stop $run.names; stop $run.vrrp                     # the old ones say goodbye before the new ones start
on $1 dnsmasq --conf-file=$dir/names.conf --dhcp-leasefile=$run.leases --pid-file=$run.names --log-facility=/var/log/$1.names.log
on $1 keepalived -f $dir/vrrp.conf -p $run.vrrp -r $run.vrrp2 -l -g /var/log/$1.vrrp.log
```

`ip link add link lan name lan.10 type vlan id 10` লাইনটি একটি তারকে চারটি card বানায়, [router on a stick](./inter-vlan)। `replace` আর `|| true` রাখা হয়েছে যেন একই script বারবার চালানো যায়, প্রথমবার আর দশমবার ফল একই। এই গুণটির নাম **idempotent**, আর রাত একটায় এটি বন্ধু: কোথায় থেমেছিলেন মনে না থাকলে আবার চালান।

## রহস্যের সমাধান: কোন তার আগে

এবার switch। চারটি জিনিস বদলাতে হবে: নিচতলার দরজাগুলো, দোতলার দরজাগুলো, আর মাঝের তারের দুই মাথা। রাফি দোতলায়, `manager`-এর জায়গায়। তাঁর ভুলটি আগে দেখি:

```bash
on manager ping -c 1 -W 1 192.168.1.1 | grep -o "[0-9]* received"
trunk upper ground 10 20 30 40
on manager ping -c 1 -W 1 192.168.1.1 | grep -o "[0-9]* received"
```

```text [আউটপুট]
1 received
0 received
```

`trunk` বলল: এই তারে শুধু ১০, ২০, ৩০, ৪০ যাবে। রাফির চিঠি তখনো ঘর ১-এর। তার থেকে সে বাদ পড়ল, আর রাফি তার সাথে।

ঠিক ক্রম বের করার একটিই প্রশ্ন: **"এই command-এর পরে, পরের command দেওয়ার পথটি থাকবে তো?"**

1. নতুন রাউটারের settings আগে তৈরি, যেন মানুষ গিয়ে দাঁড়ানোর ঘর থাকে।
2. মাঝের তারে নতুন ঘরগুলো **যোগ** করা, পুরোনোটি না সরিয়ে। দুই মাথাতেই।
3. দূরের যন্ত্রগুলোর দরজা একে একে নতুন ঘরে।
4. নিজের দরজা সবার শেষে।
5. সব ঠিক দেখার পরে, পুরোনো ঘর ১ তার থেকে সরানো।

ভুলটি ফিরিয়ে নিয়ে (আসল জীবনে মই আর console-এর তার দিয়ে) ঠিক ক্রমে করি। রাউটার `r1` সবার আগে:

```bash
on upper bridge vlan add dev ground vid 1 pvid untagged
/bin/bash apply.sh r1; waitchief r1

# step 2: the new rooms join the old one on the cables
for v in 10 20 30 40; do
  on upper bridge vlan add dev ground vid $v; on ground bridge vlan add dev upper vid $v; on ground bridge vlan add dev r1 vid $v; on upper bridge vlan add dev r2 vid $v
done

# step 3: the far doors
access ground counter 10; access ground db 20; access ground camera 40
access upper guest 30; access upper attic 40
for m in counter db camera guest attic; do dhcp $m | grep -o "lease of [0-9.]*" | sed "s/lease of/$m/"; done
on manager ping -c 1 -W 1 10.47.1.1 | grep -o "[0-9]* received"
```

```text [আউটপুট]
counter 10.47.1.100
db 10.47.2.60
camera 10.47.3.90
guest 10.47.4.100
attic 10.47.3.77
0 received
```

পাঁচজন নতুন ঘরে, নতুন ঠিকানায়। `db`, `camera` আর `attic` পেল নকশায় বাঁধা ঠিকানা। `manager` এখনো পুরোনো ঘরে, তাই নতুন gateway-কে পায় না, স্বাভাবিক। কিন্তু **সে switch-গুলোতে এখনো ঢুকতে পারে**, সেটিই আসল কথা।

এবার নিজের দরজা, আর শেষে পুরোনো ঘর তার থেকে সরানো:

```bash
access upper manager 10; dhcp manager | grep -o "lease of [0-9.]*"
for x in "ground upper" "upper ground" "ground r1" "upper r2"; do trunk $x 10 20 30 40; done
on manager curl -s -m 2 http://db.rina.internal:5432/
on guest curl -s -m 2 http://rinacafe.example/
```

```text [আউটপুট]
lease of 10.47.1.101
today: 214 orders
<h1>Rina Cafe</h1>
```

রাফির ভুল আর ঠিক কাজের মাঝে **একটিও আলাদা command নেই**, শুধু ক্রম আলাদা।

::: details আসল অফিসে মানুষের ঠিকানা কীভাবে বদলায়?
যন্ত্রেরা পুরোনো ঠিকানা আঁকড়ে থাকে, যতক্ষণ না তার মেয়াদ (lease) ফুরায় বা তার খোলা-লাগানো হয়। তাই বদলের **আগের দিন** DHCP-র মেয়াদ বারো ঘণ্টা থেকে কমিয়ে দশ মিনিট করা হয়, [DNS বদলের](./dns-ttl) মতোই। তারপর রাতে সবাই দশ মিনিটেই নতুন ঠিকানা চায়। আর হাতে বসানো ঠিকানার যন্ত্র (printer, recorder) আলাদা তালিকায়: ওগুলোর কাছে হেঁটে যেতে হবে।
:::

## প্রমাণ

```bash
matrix
matrix | python3 verify.py company.plan
```

```text [আউটপুট]
from     office   servers  things   guests   ctg      internet
office   .        yes      yes      -        -        yes
servers  -        .        -        -        -        yes
things   -        -        .        -        -        -
guests   -        -        -        .        -        yes
ctg      -        -        -        -        .        yes
ctg -> servers: the plan says yes, the network says -
1 differences between the plan and the network
```

একটি বাকি, আর সেটি আমরা জানি: চট্টগ্রামের সুড়ঙ্গ এখনো বসেনি, আজ রাতের কাজও ছিল না। বাকি সব ঘর নকশার সাথে হুবহু। অতিথির phone এখন internet ছাড়া কিছু পায় না, ক্যামেরা কারও দরজায় টোকা দিতে পারে না।

`verify.py` শুধু "যা খোলা থাকার কথা" দেখে না, "যা **বন্ধ** থাকার কথা" সেটিও দেখে। মানুষ দ্বিতীয়টি ভুলে যায়, কারণ বন্ধ না থাকলে কেউ নালিশ করে না।

## বলুন তো, কী হবে?

১. পাঁচ নম্বর ধাপটি (পুরোনো ঘর ১ তার থেকে সরানো) রাফি ভুলে গেলেন। সকালে কেউ টের পাবে?

::: details উত্তর
কেউ না, সব চলবে। কিন্তু কেউ নতুন একটি যন্ত্র লাগালে, যে দরজা সাজানো হয়নি সেখানে, সে পড়বে ঘর ১-এ, আর ঘর ১ এখনো দুই তলা জুড়ে খোলা। রাউটারের `lan`-এ ঠিকানা না থাকায় internet পাবে না, তবে ঘর ১-এর বাকিদের পাবে। অসমাপ্ত বদল এমনই: চুপচাপ, আর বছরখানেক পরে কারও রহস্য।
:::

২. DHCP-র ঠিকানা পেতে গেলে তো `guest`-কে রাউটারের সাথে কথা বলতে হয়। `allow guests ...` তালিকায় রাউটার নেই। তাহলে পায় কীভাবে?

::: details উত্তর
`allow`-এর লাইনগুলো `through` chain-এর, মানে যা রাউটারের **ভেতর দিয়ে** যায়। রাউটারের নিজের দরজার নিয়ম `inside` chain-এ, আর সেখানে `make.py` সব ঘরের জন্য ৬৭ (DHCP) আর ৫৩ (DNS) খোলা রাখে। দুটি আলাদা chain ভুলে গেলে মানুষ ঠিকানাই পায় না, অথচ "নিয়ম তো ঠিক আছে"।
:::

## সাধারণ ভুল

১. **একসাথে সব বদলানো।** ভাঙলে কারণ বের করা যায় না। প্রতি ধাপে একটি জিনিস, তারপর একটি পরীক্ষা।

২. **ফেরার পথ না রাখা।** শুরুর আগে পুরোনো settings-এর copy, আর একটি সময়সীমা। রাত দুটোয় মাথা যা বলে, দিনে তা বলে না।

৩. **বানানো file হাতে সারানো।** `rules.nft`-এর মাথায় লেখা আছে "Do not edit"। হাতে সারালে পরের বার `make.py` চালালেই সেটি মুছে যাবে। কী হয় তখন, তা [দুই অধ্যায় পরের](./company-handover) গল্প।

## পাঁচ লাইনে সারাংশ

- বদলের আগে মাপ, আর "শেষ" মানে কী, আগেই ঠিক।
- নকশা একটি file, settings তা থেকে program-এর লেখা।
- নতুন আগে যোগ, মানুষ তারপর সরানো, পুরোনো সবার শেষে বাদ।
- নিজের পথের তার সবার শেষে; প্রতিবার প্রশ্ন, "পরের command পৌঁছাবে তো?"
- প্রমাণ দুই দিকের: যা খোলা থাকার কথা, আর যা বন্ধ থাকার কথা।

## নিজেকে যাচাই করুন

১. একই ঘরের সবাই ঠিকানা পেল, শুধু একটি printer পুরোনো `192.168.1.x`-এ। এখন কী কী চলবে না?

::: details উত্তর
কেউ তাকে পাবে না, সেও কাউকে না, একই switch-এর একই ঘরে থেকেও। ঠিকানার পাড়া আলাদা, তাই ARP-এর প্রশ্নই ওঠে না। হাতে ঠিকানা বদলান, বা আরও ভালো, তাকে DHCP-তে দিয়ে নকশায় একটি `host` লাইন লিখুন।
:::

২. দোতলার সবাই ঠিকানা পাচ্ছে না, নিচতলার সবাই পাচ্ছে। এক জায়গায় দেখলেই চলবে, কোথায়?

::: details উত্তর
দুই তলার মাঝের তারের দুই মাথা: `bridge vlan show dev upper` আর `dev ground`। একটি মাথায় ঘরগুলোর নম্বর না থাকলে ঠিক এই ছবিই হয়। এক তলার সবাই মানে তারটি, এক ঘরের সবাই মানে সেই ঘরের নম্বর বা card।
:::

## হাতে-কলমে

`order.py` লিখুন: বদলের ধাপগুলোর একটি তালিকা আর "আমি কোথায় বসে আছি" নিলে যেটি বলবে কোন ধাপে আমি আটকে যাব। ধরে নিন প্রতিটি ধাপ একটি তার বা দরজা থেকে ঘর ১ সরায়, আর আমার পথের যেকোনোটি থেকে সরলে আমি বাইরে।

::: details সমাধান
```python [order.py]
# the way of a person in room 1 to every switch: the doors and cables it needs
PATHS = {
    "manager": {"ground": ["upper:manager", "upper:ground", "ground:upper"], "upper": ["upper:manager"], "r1": ["upper:manager", "upper:ground", "ground:upper", "ground:r1"]},
}

def walk(person, steps):
    gone = set()
    for number, step in enumerate(steps, 1):
        switch = step.split(":")[0]
        blocked = [door for door in PATHS[person][switch] if door in gone]
        if blocked:
            return f"step {number} ({step}) never arrives: {blocked[0]} is already gone"
        gone.add(step)
    return "every step arrives"

print(walk("manager", ["upper:ground", "ground:upper", "ground:counter", "upper:manager"]))
print(walk("manager", ["ground:counter", "ground:r1", "ground:upper", "upper:ground", "upper:manager"]))
```

```bash
python3 order.py
```

```text [আউটপুট]
step 2 (ground:upper) never arrives: upper:ground is already gone
every step arrives
```

দ্বিতীয় তালিকাটি খেয়াল করুন: মাঝের তারের **দূরের** মাথা (`ground:upper`) আগে, কাছের মাথা পরে। দূরের মাথা কাটার পরে আমি নিচতলায় আর ঢুকতে পারি না, কিন্তু নিচতলায় আমার আর কোনো কাজও বাকি নেই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- বাসা বদলের পাঁচ ধাপ, ক্রমে।
- `make.py` আর `apply.sh` আলাদা কেন?
- Idempotent মানে কী, রাত একটায় কেন কাজে লাগে?
- "বন্ধ থাকার কথা" পরীক্ষা না করলে কে জানাবে?

---

**পরের অধ্যায়:** [দুই রাউটার, দুই লাইন, আর চট্টগ্রাম](./company-doors)
