# ৫৮. Docker-এর network: firewall বন্ধ, দরজা খোলা

> **এই অধ্যায় শেষে পারবেন:** `-p 5432:5432` লিখলে server-এর ভেতরে ঠিক কী কী বদলায় তা দেখাতে, firewall-এর নিষেধ কেন তাতে কাজ করে না তা প্রমাণ করতে, আর তিনভাবে সেই দরজা বন্ধ করতে।
>
> **আগে জানা দরকার:** [Namespace](./namespaces), [Port forwarding](./port-forwarding), [Firewall](./firewall)

## ঘটনাটি: তালা দেওয়া ঘরের তালিকা

শনিবার সকালে রিনার কাছে একটি অচেনা email। "আপনার গ্রাহকদের নাম আর phone নম্বর internet-এ খোলা পড়ে আছে। প্রমাণ সাথে দিলাম।" সাথে প্রথম দশটি নাম। আসল নাম।

রাফির হাত ঠান্ডা। তিনি জানেন server-এ firewall আছে, নিজে বসিয়েছেন। তালিকা খুললেন: ২২ আর ৮০ খোলা, আর আলাদা করে লেখা, ৫৪৩২ (database): **না**। লেখাটি জ্বলজ্বল করছে।

তিনি নিজের phone-এর internet থেকে চেষ্টা করলেন। Database উত্তর দিল।

"Firewall ভেঙে গেছে?" তুহিন মাথা নাড়লেন। "Firewall ঠিকঠাক পাহারা দিচ্ছে। চিঠি ওই দরজা দিয়ে **যাচ্ছেই না**।"

## সহজ উপমা: পাশের গলির লিফট

দালানের সদর দরজায় একজন দারোয়ান, হাতে তালিকা। কেউ দালানের **অফিসে** যেতে চাইলে তাঁকে পেরোতে হয়।

কিন্তু দালানের গায়ে একটি লিফট বসানো হয়েছে, রাস্তা থেকে সোজা তিন তলার একটি flat-এ। যিনি flat-এ যাবেন, তিনি অফিসে ঢোকেন না, তাই দারোয়ানের সামনেও পড়েন না। দারোয়ান তাঁর কাজ নিখুঁতভাবে করছেন। শুধু ওই দর্শনার্থী তাঁর দায়িত্বের মধ্যেই নেই।

লিফটটি কে বসিয়েছে? Docker, যখন কেউ লিখেছেন `-p 5432:5432`।

## ল্যাবে: হুবহু সেই server

ল্যাবে আসল Docker নেই, কিন্তু Docker যা যা বানায় (ঘর, তার, bridge, NAT-এর নিয়ম) সেগুলো হাতে বানানো, [আগের অধ্যায়ের](./namespaces) মতোই। Bridge-এর নাম `docker0`, আর তার উপর রাফির firewall:

```bash
lab docker
on server nft list chain inet firewall in
```

```text [আউটপুট]
server 203.0.113.10    docker0 172.17.0.1
  site 172.17.0.2      port 80,   published as 80
  db   172.17.0.3      port 5432, published as 5432
home   192.0.2.50      somebody on the internet
table inet firewall {
        chain in {
                type filter hook input priority filter; policy drop;
                iifname "lo" accept
                ct state established,related accept
                tcp dport { 22, 80 } counter packets 0 bytes 0 accept
                tcp dport 5432 counter packets 0 bytes 0 drop
        }
}
```

তালিকাটি নির্দোষ। শেষে সব বন্ধ (`policy drop`), চলতি আলাপ চলবে, ২২ আর ৮০ খোলা, ৫৪৩২ আলাদা করে মানা। এবার internet থেকে, `home`-এ বসে:

```bash
on home curl -s -m 2 http://203.0.113.10/
on home curl -s -m 2 http://203.0.113.10:5432/
on server nft list chain inet firewall in | grep dport
```

```text [আউটপুট]
Order online
customers: 4120 names and phone numbers
                tcp dport { 22, 80 } counter packets 0 bytes 0 accept
                tcp dport 5432 counter packets 0 bytes 0 drop
```

৪,১২০ জনের নাম বাইরে। আর শেষ দুই লাইনে [গুনতি](./acls) দেখুন: নিষেধের গায়ে **শূন্য**। আরও অদ্ভুত, ৮০-র অনুমতির গায়েও শূন্য, অথচ website দিব্যি খুলল। তার মানে firewall-এর এই তালিকা পুরোটাই দর্শক। কোনো চিঠি তাকে ছোঁয়ইনি।

## রহস্যের সমাধান: তিনটি মোড়

Linux-এর ভেতরে একটি চিঠি নির্দিষ্ট কয়েকটি মোড় পেরোয়। আগে নাম শুনেছেন, এবার ক্রমটি কাজে লাগবে:

```mermaid
flowchart LR
  A[চিঠি এল] --> B["prerouting<br/>এখানে DNAT"]
  B --> C{"গন্তব্য<br/>কি আমি?"}
  C -->|হ্যাঁ| D["input<br/>রাফির তালিকা"]
  D --> E[server-এর নিজের program]
  C -->|না| F["forward"]
  F --> G["postrouting<br/>এখানে NAT"]
  G --> H[container]
```

`-p 5432:5432` লেখামাত্র Docker প্রথম মোড়ে একটি নিয়ম বসায়: "৫৪৩২-এ এলে গন্তব্য বদলে `172.17.0.3` করো।" এটি [port forwarding](./port-forwarding), হুবহু বাসার রাউটারের মতো:

```bash
on server nft list chain ip docker published | grep dnat
```

```text [নমুনা আউটপুট]
                ip daddr 203.0.113.10 tcp dport 80 counter packets 1 bytes 60 dnat to 172.17.0.2:80
                ip daddr 203.0.113.10 tcp dport 5432 counter packets 1 bytes 60 dnat to 172.17.0.3:5432
```

গুনতি এখানে। ক্রমটি খেয়াল করুন: গন্তব্য বদলায় **আগে**, "গন্তব্য কি আমি?" প্রশ্নটি আসে **পরে**। ততক্ষণে চিঠির গায়ে লেখা `172.17.0.3`, উত্তর "না", আর চিঠি চলে যায় ডান দিকের রাস্তায়, `forward`-এ। রাফির তালিকা বসে আছে `input`-এ। `ufw`-ও স্বাভাবিকভাবে তার নিয়ম লেখে ওই `input` ধরেই, তাই `ufw deny 5432` লিখে নিশ্চিন্ত হওয়া মানুষের সংখ্যা অনেক। Docker-এর নিজের দলিলেও এই সতর্কতা লেখা আছে।

নিজের চোখে, একটি চিঠিতে রং লাগিয়ে ([firewall অধ্যায়ের](./firewall) কৌশল):

```bash
on server nft 'table inet paint { chain p { type filter hook prerouting priority -350; ip saddr 192.0.2.50 tcp dport 5432 meta nftrace set 1; }; }'
on server nft 'table inet watch { chain f { type filter hook forward priority filter; }; }'
(timeout 3 ip netns exec server nft monitor trace > /tmp/trace 2> /dev/null &); sleep 0.5
on home curl -s -m 1 -o /dev/null http://203.0.113.10:5432/; sleep 1.5
grep -oE "(published|chain|inet|ip) .* (packet|verdict|rule)" /tmp/trace | awk '{print $1, $2, $3}' | uniq | head -n 4
echo "passed the list of Rafi: $(grep -c 'firewall in' /tmp/trace)"
on server nft delete table inet paint; on server nft delete table inet watch
```

```text [নমুনা আউটপুট]
inet paint p
ip docker published
inet watch f
ip docker leaving
passed the list of Rafi: 0
```

উপর থেকে নিচে চিঠির পথ: আমাদের রং লাগানো, তারপর Docker-এর `published` (গন্তব্য বদল), তারপর `forward`-এর মোড়, তারপর বেরোনোর মোড়। `firewall in` নামটি একবারও নেই।

## তিনটি তালা, ভালোটি আগে

**১. দরজাটি বানাবেনই না।** Database-এর সাথে কথা বলে শুধু order-এর program, আর সেটি একই server-এর আরেকটি ঘর। তারা একে অপরকে পায় Docker-এর নিজের network-এ, `-p` ছাড়াই। `-p` শুধু **বাইরের** মানুষের জন্য। রিনার database-এর লাইনটি কেউ লিখেছিলেন নিজের laptop থেকে একবার দেখার জন্য, আর তুলতে ভুলে গেছেন।

```bash
on server nft flush chain ip docker published
on server nft add rule ip docker published ip daddr 203.0.113.10 tcp dport 80 counter dnat to 172.17.0.2:80
try home http://203.0.113.10/
try home http://203.0.113.10:5432/
on site curl -s -m 2 http://172.17.0.3:5432/
```

```text [আউটপুট]
home -> http://203.0.113.10/ yes
home -> http://203.0.113.10:5432/ no
customers: 4120 names and phone numbers
```

বাইরে বন্ধ, পাশের ঘর থেকে চলে। ঠিক যা চাই।

**২. শুধু নিজের যন্ত্রের জন্য।** Server-এ বসে মাঝে মাঝে দেখতে হলে `-p 127.0.0.1:5432:5432`। সামনের ঠিকানাটিই সব: না লিখলে মানে `0.0.0.0`, সব দিক থেকে। দূর থেকে দেখতে হলে [SSH-এর সুড়ঙ্গ বা VPN](./vpn-remote) দিয়ে server-এ এসে তারপর।

**৩. ঠিক মোড়ে পাহারা।** দরজা খোলা রাখতেই হবে, কিন্তু সবার জন্য নয়, যেমন শুধু অফিসের ঠিকানার জন্য? তাহলে নিষেধ লিখতে হবে `forward`-এ। এখানে একটি ফাঁদ: ততক্ষণে গন্তব্য বদলে গেছে, তাই "আসলে কোন port-এ এসেছিল" জিজ্ঞেস করতে হয় খাতাকে (`ct original`):

```bash
on server nft add rule ip docker published ip daddr 203.0.113.10 tcp dport 5432 counter dnat to 172.17.0.3:5432
on server nft -f - <<'X'
table inet guests {
  chain f {
    type filter hook forward priority filter - 1; policy accept;
    iifname "eth0" ct original proto-dst 5432 ip saddr != 198.51.100.80 counter drop
  }
}
X
try home http://203.0.113.10:5432/; try web http://203.0.113.10:5432/; try home http://203.0.113.10/
```

```text [আউটপুট]
home -> http://203.0.113.10:5432/ no
web -> http://203.0.113.10:5432/ yes
home -> http://203.0.113.10/ yes
```

`web` (ধরুন অফিস, `198.51.100.80`) পায়, অচেনা কেউ পায় না, আর website সবার। আসল Docker-এ এই নিয়মের জায়গা `DOCKER-USER` নামের একটি তালিকা, যেটি Docker নিজে ছোঁয় না:

```bash [চালাবেন না]
iptables -I DOCKER-USER -i eth0 -p tcp -m conntrack --ctorigdstport 5432 ! -s 198.51.100.80 -j DROP
```

(Docker ২৯ থেকে `nft` দিয়ে চলার একটি পরীক্ষামূলক পথও আছে, সেখানে `DOCKER-USER` নেই, উপরের মতো নিজের table লিখতে হয়। আপনার server কোনটিতে চলে, আগে দেখে নিন।) Cloud-এর server হলে সবচেয়ে সহজ বাড়তি তালা আরও সামনে: cloud-এর নিজের [security group](./vpc), যা চিঠি server-এ পৌঁছানোর আগেই দেখে।

## উল্টো রোগ: দরজা আছে, ভেতরে কেউ শোনে না

রাফি নতুন একটি পাতা বানালেন, নিজের laptop-এ চমৎকার চলে। Container-এ দিলেন, `-p 3000:3000`, খোলে না: `Connection refused`।

```bash
box server docker0 menu 172.17.0.4/16
_says menu 3000 "today: khichuri" 127.0.0.1; sleep 0.5
on server nft add rule ip docker published ip daddr 203.0.113.10 tcp dport 3000 dnat to 172.17.0.4:3000
on home nc -zv -w 2 203.0.113.10 3000 2>&1 | grep -o "Connection refused"
on menu curl -s http://127.0.0.1:3000/
on menu ss -tlnH | awk '{print $4}'
```

```text [নমুনা আউটপুট]
Connection refused
today: khichuri
127.0.0.1:3000
```

ঘরের **ভেতর থেকে** চলে, বাইরে থেকে না। কারণ `ss`-এর শেষ লাইন: program কান পেতেছে `127.0.0.1`-এ, মানে শুধু নিজের ঘরের জন্য। Laptop-এ ঘর একটিই ছিল, তাই টের পাননি। Port forwarding চিঠি এনে দেয় ঘরের `eth0`-তে, `lo`-তে নয়।

ওষুধ program-এর সেটিং-এ: `0.0.0.0`-তে কান পাতো। (`0.0.0.0` শুনলে ভয় লাগে, কিন্তু এখানে ঘরটিই তো আলাদা। বাইরের দরজা ঠিক করে `-p`।)

::: tip refused আর চুপ, দুটি আলাদা রোগ
`refused` মানে চিঠি ঘর পর্যন্ত পৌঁছেছে, ভেতরে কেউ শুনছে না: program-এর ঠিকানা বা port ভুল। চুপ থাকা মানে মাঝপথে কেউ ফেলে দিয়েছে: firewall বা পথ।
:::

## নাম ধরে ডাকা

Container-এর ঠিকানা প্রতিবার বদলাতে পারে, তাই program-এ `172.17.0.3` লিখে রাখা মানে আগামী restart-এ ভাঙা। Docker-এর নিজের বানানো network-এ (`docker network create`, বা compose) প্রতিটি ঘরের `resolv.conf`-এ লেখা থাকে `nameserver 127.0.0.11`। এটি ঘরের ভেতরেই Docker-এর বসানো একটি ছোট [DNS](./dns-basics) দরজা: `db` নামে জিজ্ঞেস করলে এই মুহূর্তের ঠিকানাটি বলে, আর অচেনা নাম হলে বাইরের DNS-কে জিজ্ঞেস করে।

সবচেয়ে পুরোনো, স্বাভাবিক `docker0` network-এ কিন্তু এই সুবিধা **নেই**। "Compose-এ নাম ধরে চলে, `docker run`-এ চলে না" ধাঁধার উত্তর এটিই। হাতে-কলমে উদাহরণ [Docker-এর বইয়ে](/docker/networking)।

আলাদা network মানে আলাদা bridge, আর Docker তাদের মাঝে চিঠি এগোতে দেয় না। তাই ভালো অভ্যাস: সামনের network-এ website, পেছনের network-এ website আর database। Internet-এর দিকে মুখ করা অন্য কোনো container-এর সাথে database-এর তারই নেই।

## বলুন তো, কী হবে?

১. রাফি `ufw deny 80` লিখলেন। Container-এর website (`-p 80:80`) বন্ধ হবে?

::: details উত্তর
না, একই কারণে: নিয়মটি `input`-এর, চিঠি যায় `forward`-এ। কিন্তু website যদি `--network host`-এ চলে, তাহলে বন্ধ হবে, কারণ তখন আলাদা ঘর নেই, program server-এরই।
:::

২. Database-এর `-p` তুলে নিলেন, compose file বদলালেন, কিন্তু container নতুন করে চালু করলেন না। বাইরে থেকে?

::: details উত্তর
এখনো খোলা। File বদলালে নিয়ম বদলায় না, `docker compose up -d` চালালে container নতুন করে বানানো হয় আর তখন নিয়মটি যায়। তারপর **বাইরে থেকে** আবার চেষ্টা করে দেখুন। যাচাই না করা তালা তালা নয়।
:::

## সাধারণ ভুল

১. **ভেতর থেকে পরীক্ষা করা।** Server-এ বসে দেখা যায় না বাইরের মানুষ কী পান। অন্য জায়গা থেকে `nmap` বা `curl`, [অধ্যায় ৫২-এর](./exposed-doors) মতো, শুধু নিজের server-এ।

২. **Database-এ password আছে ভেবে দরজা খোলা রাখা।** Password-ও চেষ্টা করে ভাঙা যায়, আর database-এর নিজের ফুটোও বেরোয়। দরজা না থাকা সব password-এর চেয়ে শক্ত।

৩. **Docker-এর নিয়ম হাতে বদলানো।** ল্যাবে আমরা বদলেছি বোঝার জন্য। আসল server-এ Docker পরের restart-এ নিজেরগুলো আবার লেখে। আপনার নিয়ম আপনার জায়গায় রাখুন।

## পাঁচ লাইনে সারাংশ

- `-p` মানে server-এর প্রথম মোড়ে একটি DNAT নিয়ম।
- গন্তব্য বদলে যাওয়ায় চিঠি যায় `forward`-এ, `input`-এর firewall তাকে দেখেই না।
- সবচেয়ে ভালো তালা `-p` না লেখা; তারপর `127.0.0.1:`; তারপর `forward`-এ (`DOCKER-USER`) নিয়ম।
- Container-এর program-কে `0.0.0.0`-তে শুনতে হয়, নইলে `refused`।
- ঠিকানা নয়, নাম লিখুন, আর তার জন্য নিজের বানানো network লাগে।

## নিজেকে যাচাই করুন

১. গুনতির কোন জিনিসটি রাফিকে প্রথম মিনিটেই সত্যিটা বলে দিত?

::: details উত্তর
৮০-র **অনুমতির** গায়ে শূন্য। Website চলছে, অথচ যে নিয়ম তাকে ঢুকতে দেয় বলে মনে হচ্ছিল, সেটি কেউ ছোঁয়নি। তার মানে চিঠি অন্য পথে আসছে, আর তাহলে নিষেধগুলোও অকেজো।
:::

২. একটি container-কে internet থেকে একেবারে বিচ্ছিন্ন রাখতে চান, কিন্তু পাশের ঘরের সাথে কথা বলবে। কী কী বাদ দেবেন?

::: details উত্তর
[আগের অধ্যায়ের](./namespaces) তিন ধাপ থেকে gateway আর NAT। Bridge আর তার থাকবে, তাই পাশের ঘর চলে। Docker-এ এর নাম `--internal` network।
:::

## হাতে-কলমে

`doors.py` লিখুন: server-এর `published` তালিকা পড়ে প্রতিটি খোলা দরজার নাম দিক, আর যেগুলো চেনা তালিকায় (৮০, ৪৪৩) নেই সেগুলোর পাশে সতর্কতা।

::: details সমাধান
```python [doors.py]
import json
import subprocess

fine = {80, 443}
rules = json.loads(subprocess.run(["ip", "netns", "exec", "server", "nft", "-j", "list", "chain", "ip", "docker", "published"],
                                  capture_output=True, text=True).stdout)["nftables"]
for item in rules:
    parts = item.get("rule", {}).get("expr", [])
    port = target = None
    for part in parts:
        if "match" in part and part["match"]["left"].get("payload", {}).get("field") == "dport":
            port = part["match"]["right"]
        if "dnat" in part:
            target = f"{part['dnat']['addr']}:{part['dnat']['port']}"
    if port:
        print(f"{port:<6}-> {target:<18}{'ok' if port in fine else 'WHO NEEDS THIS FROM OUTSIDE?'}")
```

```bash
python3 doors.py
```

```text [আউটপুট]
80    -> 172.17.0.2:80     ok
5432  -> 172.17.0.3:5432   WHO NEEDS THIS FROM OUTSIDE?
3000  -> 172.17.0.4:3000   WHO NEEDS THIS FROM OUTSIDE?
```

আসল server-এ একই কাজ করে `docker ps`, তার `PORTS` ঘরটি দেখুন। সেখানে `0.0.0.0:` লেখা প্রতিটি লাইনের জন্য একবার প্রশ্নটি করুন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একটি চিঠির মোড়গুলো ক্রমে বলুন। DNAT কোনটিতে?
- `ufw deny` কেন container-এর দরজায় কাজ করে না?
- তিনটি তালা, ভালো থেকে কম ভালো?
- ভেতরে চলে, বাইরে `refused`: প্রথমে কী দেখবেন?

---

**পরের অধ্যায়:** [VXLAN: দুই দালান, এক ঘর](./vxlan)
