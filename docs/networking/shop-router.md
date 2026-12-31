# ৬৭. দোকানের রাউটার: load-shedding-এর পরের সকাল

> **এই অধ্যায় শেষে পারবেন:** দুই card-এর একটি সাধারণ Linux যন্ত্রকে নিজের হাতে দোকানের পুরো রাউটার বানাতে (ঠিকানা, DHCP, DNS, NAT, firewall), সেটিকে বিদ্যুৎ গেলেও নিজে নিজে ফিরে আসা শেখাতে, আর "সব চলছে, শুধু পাহারাটি নেই" অবস্থা ধরতে।
>
> **আগে জানা দরকার:** [নিজের রাউটার](./own-router), [DHCP](./dhcp-basics), [NAT](./nat), [Firewall](./firewall)

## ঘটনাটি: তিন মাস পরের সকাল

রাফি পুরোনো একটি কম্পিউটারে দ্বিতীয় একটি card লাগিয়ে দোকানের রাউটার বানিয়েছিলেন। এক বিকেলে, একটির পর একটি command লিখে। চমৎকার চলছিল, তিন মাস কেউ ছোঁয়নি।

তারপর এক রাতে দীর্ঘ load-shedding, UPS-ও শেষ। সকালে বিদ্যুৎ এল, রাউটারের বাতি জ্বলল, কিন্তু দোকানের কেউ ঠিকানাই পায় না। তিন মাস আগের সেই বিকেলে কী কী লিখেছিলেন, রাফির মনে নেই।

দুপুর পর্যন্ত লেগে তিনি আবার সব দাঁড় করালেন, এবার একটি file-এ লিখে, যেন যন্ত্র চালু হলে নিজেই চলে। বিদ্যুৎ বন্ধ করে পরীক্ষাও করলেন: মিনিটখানেকে সব ফিরল। Website খোলে, bKash চলে। সবাই খুশি।

এক সপ্তাহ পরে তুহিন এসে, অভ্যাসমতো, **বাইরে থেকে** একটি টোকা দিলেন। ক্যাশের ক্যামেরার ছবি খুলে গেল।

"তোমার firewall কোথায়?"

"File-এ লেখা আছে তো! এই দেখুন।"

লেখা সত্যিই আছে।

## সহজ উপমা: মুখস্থ রান্না আর রেসিপির খাতা

ভোলা কাকা মুখস্থ রাঁধেন, অসাধারণ। তিনি ছুটিতে গেলে সেদিন আর সেই রান্না হয় না। তাঁর রেসিপি **মাথায়**, খাতায় নয়।

Linux-এর network-ও দুই জায়গায় থাকে:

- **মাথায়** (চলতি অবস্থা): `ip addr add`, `nft`, `sysctl` যা লেখে। সঙ্গে সঙ্গে কাজ করে, বিদ্যুৎ গেলে শেষ।
- **খাতায়** (file): চালু হওয়ার সময় পড়ে মাথায় তোলা হয়।

দুটি আলাদা জিনিস, আর দুটির অমিলই এই অধ্যায়ের দুটি রহস্য। প্রথমটিতে খাতাই ছিল না। দ্বিতীয়টিতে খাতা আছে, কিন্তু একটি পাতা **মাথায় ওঠেনি**, আর কেউ জানায়নি।

## ল্যাবে: বাক্স থেকে বের করা রাউটার

```bash
lab blank
ip -n router -4 -o addr | awk '{print $2, $4}'
```

```text [আউটপুট]
counter, kitchen, camera --- sw --- [lan] router [wan] --- isp 203.0.113.1 --- web, dns
Nobody has an address. The provider's paper says: yours is 203.0.113.10/24, the way out is 203.0.113.1, names at 198.51.100.53
lo 127.0.0.1/8
```

`lo` হলো যন্ত্রের নিজের সাথে কথা বলার card, সেটি সবার থাকে। তার বাইরে কারও ঠিকানা নেই, রাউটারেরও না। হাতে শুধু কোম্পানির কাগজ: ঠিকানা, বেরোনোর পথ, DNS।

রাউটারকে মোট ছয়টি জিনিস দিতে হবে। আগে প্রথম চারটি, হাতে হাতে, যেমন রাফি প্রথম বিকেলে করেছিলেন:

```bash
ip -n router addr add 192.168.1.1/24 dev lan;    ip -n router link set lan up
ip -n router addr add 203.0.113.10/24 dev wan;   ip -n router link set wan up
ip -n router route add default via 203.0.113.1
on router sysctl -qw net.ipv4.ip_forward=1
on router ping -c 1 -W 1 198.51.100.80 | grep -o "[0-9]* received"
```

```text [আউটপুট]
1 received
```

১. **দুটি ঠিকানা।** ভেতরেরটি আমরা বেছেছি, বাইরেরটি কোম্পানি দিয়েছে।

২. **বেরোনোর পথ।** ভেতরের পথ লিখতে হয়নি, `/24` লেখাতেই kernel জেনেছে ওই ঘর `lan`-এর ওপারে।

৩. **`ip_forward`।** এটি ছাড়া Linux নিজের চিঠি ছাড়া বাকি সব ফেলে দেয়। গত অধ্যায়ের আশি লাইন, এক সুইচে।

রাউটার নিজে internet পায়। এবার বাকিদের জন্য ঠিকানা আর নামের খাতা। দোকানের জন্য একটি program-ই দুটি কাজ করে, `dnsmasq`:

```text [names.conf]
# who listens, and whom to ask about the outside world
interface=lan
no-resolv
no-hosts
server=198.51.100.53

# addresses for guests of the room, 12 hours at a time
dhcp-range=192.168.1.100,192.168.1.199,12h
dhcp-sequential-ip

# the camera always gets the same one, and a name
dhcp-host=02:00:00:00:01:90,192.168.1.90
host-record=camera.shop.internal,192.168.1.90
local=/shop.internal/
```

```bash
mkdir -p /etc/router; cp names.conf /etc/router/
on router dnsmasq --conf-file=/etc/router/names.conf --dhcp-leasefile=/etc/router/leases --pid-file=/run/router.pid
for m in counter kitchen camera; do dhcp $m | grep -o "lease of [0-9.]*"; done
on counter cat /etc/resolv.conf
on counter curl -s -m 2 http://camera.shop.internal:8080/
on counter curl -s -m 2 http://rinacafe.example/ || echo "no internet yet"
```

```text [আউটপুট]
lease of 192.168.1.100
lease of 192.168.1.101
lease of 192.168.1.90
nameserver 192.168.1.1
camera 1: the cash desk
no internet yet
```

তিনজনই ঠিকানা পেল, ক্যামেরা পেল তার বাঁধা `.90`, আর নাম দিয়েও খোলা গেল। Gateway আর DNS-এর ঠিকানা আমরা কোথাও লিখিনি: `dnsmasq` লেখা না থাকলে নিজের ঠিকানাই দুটির জন্য দেয়।

শেষ লাইনটি আশা করা। `counter`-এর চিঠি বেরোয়, কিন্তু প্রেরকের ঘরে লেখা `192.168.1.100`, আর internet-এ ওই নামে কোনো বাড়ি নেই। চাই **NAT**:

```text [nat.nft]
table ip nat {
  chain out {
    type nat hook postrouting priority srcnat;
    oifname "wan" masquerade
  }
}
```

```bash
cp nat.nft /etc/router/; on router nft -f /etc/router/nat.nft
on counter curl -s -m 2 http://rinacafe.example/
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
```

দোকান চলছে। ঠিক এখানে এসে রাফির মতো বহু মানুষ উঠে চা খেতে যান। তারপর রাতে বিদ্যুৎ যায়:

```bash
restart router
ip -n router -4 -o addr | awk '{print $2, $4}'
on counter curl -s -m 2 http://rinacafe.example/ || echo "nothing"
```

```text [আউটপুট]
lo 127.0.0.1/8
nothing
```

`restart` আমাদের ল্যাবের load-shedding: রাউটারের মাথায় যা ছিল সব মোছা হয়, তারপর `/etc/router/start` নামে কোনো file থাকলে সেটি চালানো হয়। এখনো নেই। তাই সকালটি রাফির সকাল।

## খাতায় তোলা

এবার পাহারার পাতাটি, দোকানের জন্য সবচেয়ে ছোট সৎ তালিকা:

```text [guard.nft]
table ip guard {
  chain through {
    type filter hook forward priority filter; policy drop;
    ct state established,related accept
    iifname "lan" oifname "wan" accpet
  }
  chain inside {
    type filter hook input priority filter; policy drop;
    ct state established,related accept
    iifname "lo" accept
    ip protocol icmp accept
    iifname "lan" udp dport { 53, 67 } accept
    iifname "lan" tcp dport 53 accept
  }
}
```

`through` হলো যা রাউটারের **ভেতর দিয়ে** যায়: ভেতর থেকে বাইরে যাওয়া চলবে, তার উত্তর ফিরবে, বাকি সব নিষেধ। `inside` হলো যা **রাউটারের নিজের** কাছে আসে: ভেতরের মানুষ ঠিকানা (৬৭) আর নাম (৫৩) চাইতে পারবে, বাইরের কেউ কিছুই না।

আর যে file সব জোড়া দেয়, রাফি যেমন লিখেছিলেন:

```bash [start.sh]
#!/bin/bash
ip addr add 192.168.1.1/24 dev lan;  ip link set lan up
ip addr add 203.0.113.10/24 dev wan; ip link set wan up
ip route add default via 203.0.113.1
sysctl -qw net.ipv4.ip_forward=1
nft -f /etc/router/nat.nft
nft -f /etc/router/guard.nft
dnsmasq --conf-file=/etc/router/names.conf --dhcp-leasefile=/etc/router/leases --pid-file=/run/router.pid
```

```bash
cp guard.nft /etc/router/; cp start.sh /etc/router/start; chmod +x /etc/router/start
restart router 2>/tmp/start.log; sleep 0.5
on counter curl -s -m 2 http://rinacafe.example/
on counter curl -s -m 2 http://camera.shop.internal:8080/
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
camera 1: the cash desk
```

বিদ্যুৎ গেল, এল, আর সব নিজে নিজে ফিরল। রাফির খুশি হওয়া স্বাভাবিক।

## রহস্যের সমাধান: যে পাতাটি মাথায় ওঠেনি

তুহিনের টোকা। তিনি দাঁড়িয়ে আছেন কোম্পানির দিকে, একই তারে। সেখান থেকে যে কেউ নিজের খাতায় লিখতে পারে, "`192.168.1.0/24` চাই? `203.0.113.10`-এর হাতে দাও":

```bash
knock() {
  ip -n isp route add 192.168.1.0/24 via 203.0.113.10
  on isp curl -s -m 2 http://192.168.1.90:8080/ || echo "outside: closed"
  ip -n isp route del 192.168.1.0/24
}
knock
on router nft list tables
cat /tmp/start.log | head -n 1
```

```text [আউটপুট]
camera 1: the cash desk
table ip nat
/etc/router/guard.nft:5:39-39: Error: syntax error, unexpected newline
```

ক্যামেরার ছবি খুলে গেল। "NAT আছে, তাই ভেতরটা নিরাপদ" কথাটি [আগেও ভেঙেছি](./nat), এই তার আরেক প্রমাণ: NAT প্রেরকের নাম বদলায়, কাউকে আটকায় না।

দ্বিতীয় লাইনে কারণ। রাউটারের মাথায় আছে `nat`, নেই `guard`। আর তৃতীয় লাইনে ব্যাখ্যা, যেটি চালুর সময় পর্দায় এক ঝলক দেখা দিয়েই চলে গিয়েছিল: `guard.nft`-এর পঞ্চম লাইনে ভুল। `accept`-এর জায়গায় `accpet`।

`nft -f` একটি file-কে **পুরো নেয়, নয়তো কিছুই নেয় না**। এটি ভালো গুণ, আধখানা নিয়মের চেয়ে ভালো। কিন্তু "কিছুই না" মানে এখানে পাহারাহীন রাউটার। আর script-টি ভুল দেখেও থামেনি, পরের লাইনে চলে গেছে।

তাহলে দুটি প্রশ্ন আলাদা করে করতে হবে: বানানটি ঠিক করব কীভাবে (সহজ), আর **পরের বার ভুল হলে দোকান কোন দিকে ভাঙবে** (আসল)।

এখন ভাঙলে: internet চলে, পাহারা নেই, কেউ জানে না। আমরা চাই উল্টোটা: পাহারা না উঠলে internet-ও না চলুক, যেন এক মিনিটে সবাই চেঁচায়। এর নাম **বন্ধ দিকে ভাঙা** (fail closed)। দুটি বদলই যথেষ্ট:

```bash [start.sh]
#!/bin/bash
set -e                                      # the first mistake stops everything
nft -f /etc/router/guard.nft                # the guard first
nft -f /etc/router/nat.nft
ip addr add 192.168.1.1/24 dev lan;  ip link set lan up
ip addr add 203.0.113.10/24 dev wan; ip link set wan up
ip route add default via 203.0.113.1
dnsmasq --conf-file=/etc/router/names.conf --dhcp-leasefile=/etc/router/leases --pid-file=/run/router.pid
sysctl -qw net.ipv4.ip_forward=1            # the door opens last
```

`set -e` মানে কোনো লাইন ব্যর্থ হলে সেখানেই থামো। আর ক্রম: **পাহারা সবার আগে, দরজা সবার শেষে**। এতে আরেকটি ছোট ফাঁকও বোজে: আগের ক্রমে `ip_forward` চালু আর পাহারা ওঠার মাঝে কয়েক মুহূর্ত ঘর খোলা থাকত, প্রতিবার চালু হওয়ার সময়।

বানান না সারিয়েই পরীক্ষা করি:

```bash
cp start.sh /etc/router/start
restart router 2>/tmp/start.log; sleep 0.3
on counter curl -s -m 2 http://rinacafe.example/ || echo "counter: no internet"
knock
```

```text [আউটপুট]
counter: no internet
outside: closed
```

এই সকালে মিতু পাঁচ মিনিটে phone করতেন, আর রাফি `start.log` পড়ে এক মিনিটে সারাতেন। এক সপ্তাহের খোলা ক্যামেরার চেয়ে পাঁচ মিনিটের বন্ধ দোকান সস্তা। এবার বানান:

```bash
sed -i 's/accpet/accept/' /etc/router/guard.nft
on router nft -c -f /etc/router/guard.nft && echo "the spelling is fine"
restart router; sleep 0.5
on counter curl -s -m 2 http://rinacafe.example/ || echo "counter: no internet"
knock
```

```text [আউটপুট]
the spelling is fine
<h1>Rina Cafe</h1>
outside: closed
```

`nft -c` শুধু পড়ে দেখে, বসায় না। প্রতিটি বদলের আগে এই এক লাইন।

## আসল যন্ত্রে এই file-গুলো কোথায় থাকে

আমাদের `start` একটি ছোট script, যেন সব এক জায়গায় দেখা যায়। আসল Linux-এ প্রতিটি পাতার নিজের তাক আছে, আর চালু হওয়ার সময় `systemd` তাদের ক্রমে তোলে:

| পাতা | আমাদের ল্যাবে | Debian বা Ubuntu-তে |
| --- | --- | --- |
| ঠিকানা, পথ | `ip addr`, `ip route` | `/etc/netplan/*.yaml`, বা systemd-networkd |
| চিঠি এগিয়ে দেওয়া | `sysctl` | `/etc/sysctl.d/90-router.conf`-এ `net.ipv4.ip_forward=1` |
| পাহারা, NAT | `nft -f` | `/etc/nftables.conf`, আর `systemctl enable nftables` |
| ঠিকানা বিলি, নাম | `dnsmasq` | `/etc/dnsmasq.d/shop.conf`, আর `systemctl enable dnsmasq` |

`enable` শব্দটি খেয়াল করুন। `start` মানে এখন চালাও, `enable` মানে **প্রতিবার চালু হলে** চালাও। `start` করে `enable` ভোলা হলো রাফির প্রথম সকালের আধুনিক সংস্করণ।

আর দোকানে নিজে বানাতেই হবে, এমনও নয়। **OpenWrt** নামে একটি Linux আছে যা ছোট রাউটারে বসে, আর ভেতরে ঠিক এই জিনিসগুলোই (`nftables`, `dnsmasq`), সাথে একটি web পাতা। বানাতে জানা থাকলে সেই পাতার প্রতিটি ঘর আপনার চেনা।

## বলুন তো, কী হবে?

১. ঘরের মানুষ রাউটারকে `ping` করতে পারে, নাম পায়, ঠিকানা পায়। কিন্তু রাউটারে `ssh` করা যায় না, আগে যেত। কোন পাতার দোষ?

::: details উত্তর
`guard.nft`-এর `inside`। সেখানে ৫৩ আর ৬৭ আছে, ২২ নেই, আর policy `drop`। রাউটারকে দূর থেকে চালাতে হলে `ip saddr 192.168.1.10 tcp dport 22 accept`-এর মতো লাইন লাগবে, এক যন্ত্র থেকে, পুরো ঘর থেকে নয়। আর নিয়ম বসানোর আগে [নিজেকে বাইরে আটকে ফেলার](./firewall) ওষুধটি মনে করুন।
:::

২. `leases` file-টি `/etc/router`-এ না রেখে `/tmp`-তে রাখলে load-shedding-এর পরে কী হতে পারে?

::: details উত্তর
`/tmp` মুছে গেলে রাউটার ভুলে যাবে কাকে কোন ঠিকানা দিয়েছিল, অথচ যন্ত্রগুলো পুরোনো ঠিকানা ধরেই আছে। নতুন কেউ এলে তাকে সেই একই ঠিকানা দেওয়া হতে পারে। `dnsmasq` সাধারণত দেওয়ার আগে একবার `ping` করে দেখে, তাই প্রতিবার ঘটে না। ঘটে মাঝে মাঝে, আর সেটিই খারাপ।
:::

## সাধারণ ভুল

১. **চলছে দেখে খাতায় না তোলা।** প্রতিটি হাতের command-এর সাথে প্রশ্ন: "এটি restart-এর পরে থাকবে তো?" উত্তর জানার একটিই উপায়, restart করে দেখা, **দিনের বেলায়, নিজের ইচ্ছায়**।

২. **ভেতর থেকে পরীক্ষা করে "নিরাপদ" বলা।** ভেতর থেকে internet চলাই প্রমাণ হয়। পাহারা প্রমাণ হয় বাইরে থেকে, টোকা দিয়ে।

৩. **চালুর সময়ের error কেউ না পড়া।** Log-এ লেখা ছিল, এক সপ্তাহ। আসল যন্ত্রে `systemctl --failed` আর `journalctl -b -p err`, প্রতিটি restart-এর পরে।

## পাঁচ লাইনে সারাংশ

- রাউটার মানে ছয়টি জিনিস: ঠিকানা, পথ, `ip_forward`, DHCP ও DNS, NAT, firewall।
- Command লেখে মাথায়, file থাকে খাতায়; বিদ্যুৎ গেলে শুধু খাতা বাঁচে।
- `nft -f` পুরো নেয় বা কিছুই নেয় না; আগে `nft -c`।
- পাহারা আগে, দরজা শেষে, আর ভাঙলে বন্ধ দিকে।
- ভেতর থেকে চলা আর বাইরে থেকে বন্ধ থাকা, দুটি আলাদা পরীক্ষা।

## নিজেকে যাচাই করুন

১. Restart-এর পরে যন্ত্রগুলো ঠিকানা পায়, রাউটারকে `ping` করে, কিন্তু internet নেই। রাউটার নিজে `198.51.100.80`-কে পায়। দুটি সন্দেহ বলুন, আর আলাদা করার উপায়।

::: details উত্তর
`ip_forward` বন্ধ, নয়তো NAT নেই (বা পাহারা আটকাচ্ছে)। `wan` card-এ `tcpdump` দিন। চিঠি বেরোতেই না দেখলে forward বা পাহারা। বেরোচ্ছে, কিন্তু প্রেরক `192.168.1.x`: NAT নেই।
:::

২. কেউ বলল, "`set -e` দিলে তো DNS-এর সামান্য ভুলেও পুরো internet বন্ধ থাকবে। বাড়াবাড়ি নয়?"

::: details উত্তর
ন্যায্য আপত্তি, আর উত্তর নির্ভর করে জায়গার উপর। পাহারার বেলায় বন্ধ দিকে ভাঙা ঠিক। DNS-এর বেলায় চাইলে আলাদা করে লেখা যায়, `dnsmasq ... || echo "names are broken"`। মূল কথা হলো সিদ্ধান্তটি **আপনি** নেবেন, লাইনের ক্রম যেন আপনার হয়ে চুপচাপ না নেয়।
:::

## হাতে-কলমে

`health.sh` লিখুন: ছয়টি জিনিসের প্রতিটি পরীক্ষা করে `ok` বা `BROKEN` বলবে, পাহারারটি **বাইরে থেকে**। তারপর পাহারা তুলে দিয়ে দেখুন সে ধরতে পারে কি না।

::: details সমাধান
```bash [health.sh]
. /etc/lab/lab.sh
check() { local what=$1; shift; "$@" >/dev/null 2>&1 && echo "ok      $what" || echo "BROKEN  $what"; }
closed() {
  local answer=1
  ip -n isp route add 192.168.1.0/24 via 203.0.113.10
  on isp curl -s -m 1 http://192.168.1.90:8080/ && answer=0
  ip -n isp route del 192.168.1.0/24
  [ $answer = 1 ]
}
check "the room has its gateway" on counter ping -c 1 -W 1 192.168.1.1
check "addresses are handed out" on kitchen udhcpc -i eth0 -n -q -t 2 -T 1 -s /bin/true
check "names inside"             on counter getent hosts camera.shop.internal
check "names outside"            on counter getent hosts rinacafe.example
check "the way out (and NAT)"    on counter curl -s -m 2 http://198.51.100.80/
check "closed from outside"      closed
```

```bash
bash health.sh
on router nft delete table ip guard
bash health.sh | grep BROKEN
restart router; sleep 0.5
bash health.sh | grep -c ok
```

```text [আউটপুট]
ok      the room has its gateway
ok      addresses are handed out
ok      names inside
ok      names outside
ok      the way out (and NAT)
ok      closed from outside
BROKEN  closed from outside
6
```

এমন একটি file প্রতিটি রাউটারের পাশে থাকা উচিত, আর প্রতিটি restart আর প্রতিটি বদলের পরে চলা উচিত। ছয়টি `ok` মানে "আমার মনে হয় ঠিক আছে" নয়, "ঠিক আছে"।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রাউটারের ছয়টি জিনিস, ক্রমে।
- `start` আর `enable`-এর তফাত কোন সকালে ধরা পড়ে?
- একটি বানান ভুলে পুরো পাহারা গেল কেন?
- বন্ধ দিকে ভাঙা মানে কী, উদাহরণ দিয়ে।

---

**পরের অধ্যায়:** [নিজের DNS server](./own-dns)
