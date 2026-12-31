# ৪৮. ACL: তালিকা পড়া হয় উপর থেকে

> **এই অধ্যায় শেষে পারবেন:** নিয়মের তালিকা কেন কাজ করছে না তা গুনতি দেখে প্রমাণ করতে, "শেষে সব বন্ধ" কথাটির ফাঁদ এড়াতে, আর স্মৃতিহীন পাহারাদারকে কীভাবে ঠকানো যায় তা নিজে করে দেখতে।
>
> **আগে জানা দরকার:** [Subnetting](./subnetting), [Port](./ports), [TCP handshake](./tcp-handshake)

## ঘটনাটি: চারশো পাতার রান্নার রেসিপি

মাসের শেষ দিন। মিতু বেতনের কাগজ ছাপাতে গিয়ে দেখেন printer অনবরত পাতা বের করছে, বিরিয়ানির রেসিপি, একশো সাতাশ নম্বর পাতা চলছে। রান্নাঘরের কম্পিউটার থেকে কেউ ভুল করে পুরো একটি বই ছাপাতে দিয়েছেন।

রাফি ঠিক করলেন, রান্নাঘর থেকে অফিসের printer বন্ধ। রাউটারে নিয়মের তালিকা ছিল, তিনি শেষে একটি লাইন যোগ করলেন: "রান্নাঘর থেকে printer: না।" Save করলেন, চা খেতে গেলেন।

পরদিন আবার রেসিপি, এবার মাছের। রাফি তালিকা খুললেন। লাইনটি আছে, বানান ঠিক, ঠিকানা ঠিক। অথচ রাউটার যেন সেটি **পড়েইনি**।

সত্যিই পড়েনি।

## সহজ উপমা: বিয়েবাড়ির দারোয়ান

দারোয়ানের হাতে একটি তালিকা, আর তাঁর একটিই নিয়ম: অতিথি এলে উপর থেকে পড়তে শুরু করো, **প্রথম যে লাইনটি মেলে** সেটি মানো, বাকিটা আর পড়ো না।

তালিকায় লেখা:

১. পাত্রীপক্ষের সবাই: ঢুকবেন।

২. পাত্রীপক্ষের অমুক চাচা: ঢুকবেন না।

চাচা এলেন। দারোয়ান প্রথম লাইনেই থেমে গেলেন, "পাত্রীপক্ষ? আসুন।" দ্বিতীয় লাইন কোনো দিন পড়াই হবে না।

এই তালিকার নাম **ACL**, Access Control List। আর একটি কথা, যা তালিকায় লেখা থাকে না কিন্তু প্রায় সব রাউটারে সত্যি: তালিকা শেষ হয়ে গেলে, কোনো লাইন না মিললে, উত্তর **না**। একে বলে **implicit deny**।

## ল্যাবে: না-পড়া লাইনটি ধরা

[চার ঘরের দোকান](./subnetting) নিই: অফিস, রান্নাঘর, অতিথি, ক্যামেরা, প্রতিটি আলাদা ঘর, মাঝে রাউটার। রাফির তালিকাটি হুবহু:

```bash
lab rooms > /dev/null
cat > list.nft <<'X'
table ip acl
delete table ip acl
table ip acl {
  chain kitchen {
    type filter hook forward priority filter; policy accept;
    iifname "kitchen" counter accept
    iifname "kitchen" ip daddr 192.168.1.20 counter drop
  }
}
X
on router nft -f list.nft
echo "recipe, page 1" | on kitchen nc -N -w 1 192.168.1.20 9100; sleep 0.3; cat /tmp/printed
on router nft list table ip acl | grep counter
```

```text [নমুনা আউটপুট]
recipe, page 1
                iifname "kitchen" counter packets 5 bytes 283 accept
                iifname "kitchen" ip daddr 192.168.1.20 counter packets 0 bytes 0 drop
```

রেসিপি ছাপা হয়ে গেছে। আর শেষ দুই লাইনে প্রমাণ। `counter` শব্দটি প্রতিটি নিয়মে একটি গুনতি বসায়, কতগুলো packet এই লাইনে এসে মিলেছে। প্রথম লাইনে কয়েকটি, দ্বিতীয় লাইনে **শূন্য**। একটি নিষেধের গায়ে শূন্য, অথচ যাকে নিষেধ সে দিব্যি আসছে, এর মানে একটিই: উপরের কেউ তাকে আগেই পার করে দিয়েছে। এমন লাইনকে বলে **shadowed rule**, ছায়ায় ঢাকা নিয়ম।

উল্টে দিলেই হয়, নির্দিষ্টটি আগে:

```bash
cat > list.nft <<'X'
table ip acl
delete table ip acl
table ip acl {
  chain kitchen {
    type filter hook forward priority filter; policy accept;
    iifname "kitchen" ip daddr 192.168.1.20 counter drop
    iifname "kitchen" counter accept
  }
}
X
on router nft -f list.nft; : > /tmp/printed
echo "recipe, page 2" | on kitchen nc -N -w 1 192.168.1.20 9100; sleep 0.3; echo "printed: $(cat /tmp/printed)"
try kitchen http://rinacafe.example/
```

```text [আউটপুট]
printed:
kitchen -> http://rinacafe.example/ yes
```

(`try` আমাদের ছোট সাহায্যকারী: ঠিকানাটি খোলে কি না, এক শব্দে বলে।) Printer চুপ, website চলছে।

::: warning এটি routing-এর উল্টো
[Routing-এর খাতায়](./routing-basics) লাইনের ক্রম কিছুই নয়, সবচেয়ে **নির্দিষ্ট** পথ জেতে, যেখানেই লেখা থাকুক। নিয়মের তালিকায় ক্রমই সব, নির্দিষ্টতার কোনো দাম নেই। দুটি গুলিয়ে ফেলা এই অধ্যায়ের সবচেয়ে দামি ভুল।
:::

## শেষের অদৃশ্য লাইন

রাফি সাহস পেয়ে গেলেন। এবার তিনি অতিথিদের জন্য তালিকা লিখলেন, শুধু একটি নিষেধ: "অতিথি থেকে ক্যামেরা: না।" আমাদের `nft`-তে শেষের উত্তরটি লিখে দিতে হয় (`policy`), কিন্তু Cisco-ধাঁচের রাউটারে সেটি লেখা থাকে না, আর উত্তর সব সময় না। সেই অবস্থাটি বানাই:

```bash
cat > guests.nft <<'X'
table ip guests
delete table ip guests
table ip guests {
  chain f {
    type filter hook forward priority filter; policy accept;
    iifname "guest" jump guest_list
  }
  chain guest_list {
    ip daddr 192.168.1.200 counter drop
    counter drop comment "nobody wrote this line"
  }
}
X
on router nft -f guests.nft
try guest http://192.168.1.200:8080/
try guest http://rinacafe.example/
on router nft list chain ip guests guest_list | grep counter
```

```text [নমুনা আউটপুট]
guest -> http://192.168.1.200:8080/ no
guest -> http://rinacafe.example/ no
                ip daddr 192.168.1.200 counter packets 2 bytes 120 drop
                counter packets 2 bytes 124 drop comment "nobody wrote this line"
```

ক্যামেরা বন্ধ, সাথে internet-ও। রাফি একটি জিনিস বন্ধ করতে গিয়ে **সব** বন্ধ করেছেন, কারণ শুধু "না" লেখা একটি তালিকা আসলে "কাউকেই না" তালিকা। Cisco-তে লোকে তাই শেষে লেখেন `permit ip any any`, যখন উদ্দেশ্য কয়েকজনকে আটকানো, আর লেখেন না, যখন উদ্দেশ্য কয়েকজনকেই শুধু ঢোকানো।

দুটি দর্শন, দুটিরই জায়গা আছে:

| | শেষে "হ্যাঁ" (default allow) | শেষে "না" (default deny) |
|---|---|---|
| ভাবনা | চেনা খারাপদের আটকাও | চেনা ভালোদের ঢুকতে দাও |
| নতুন যন্ত্র এলে | নিজে থেকে চলে | নিয়ম না লেখা পর্যন্ত চলে না |
| ভুলে গেলে | ফুটো থাকে, কেউ জানে না | কিছু চলে না, পাঁচ মিনিটে phone আসে |

শেষ সারিটি আসল যুক্তি। দুটি ভুলের মধ্যে যেটি **শব্দ করে**, সেটি বেছে নিন। তাই নিরাপত্তার তালিকার শেষে "না"।

## Cisco-র ভাষায়

বেশির ভাগ অফিসে তালিকাটি এই চেহারায় পাবেন, তাই পড়তে শিখে রাখুন:

```text [চালাবেন না]
ip access-list extended KITCHEN-IN
 10 deny   tcp 192.168.1.64 0.0.0.63 host 192.168.1.20 eq 9100
 20 permit ip  192.168.1.64 0.0.0.63 any
!
interface GigabitEthernet0/2
 ip access-group KITCHEN-IN in
```

ডান থেকে বোঝা সহজ: `eq 9100` মানে গন্তব্যের port, `host …` মানে একটিমাত্র ঠিকানা। `10` আর `20` লাইনের নম্বর, মাঝে ফাঁক রাখা যাতে পরে `15` ঢোকানো যায়। শেষ লাইনে `in` মানে "এই দরজা দিয়ে রাউটারে **ঢোকার** সময়" পড়ো। এই একটি শব্দ ভুল হলে (`out`) তালিকা ঠিক থেকেও কিছুই করে না।

অদ্ভুত জিনিস `0.0.0.63`। এটি **wildcard mask**, subnet mask-এর উল্টো: যেখানে ০, সেখানে মিলতেই হবে, যেখানে ১, সেখানে যা খুশি। হিসাবটি ছোট:

```python [wildcard.py]
from ipaddress import ip_network, ip_address

for net in ("192.168.1.64/26", "192.168.1.0/24", "10.47.0.0/16", "192.168.1.20/32"):
    n = ip_network(net)
    print(f"{net:<17} mask {str(n.netmask):<16} wildcard {n.hostmask}")

def match(address, base, wildcard):
    a, b, w = (int(ip_address(x)) for x in (address, base, wildcard))
    return (a | w) == (b | w)              # the bits under the wildcard do not count

print()
for address in ("192.168.1.70", "192.168.1.20", "192.168.1.130"):
    print(address, "in 192.168.1.64 0.0.0.63?", match(address, "192.168.1.64", "0.0.0.63"))
print("8.8.8.70 in 192.168.1.70 255.255.255.192?", match("8.8.8.70", "192.168.1.70", "255.255.255.192"))
```

```bash
python3 wildcard.py
```

```text [আউটপুট]
192.168.1.64/26   mask 255.255.255.192  wildcard 0.0.0.63
192.168.1.0/24    mask 255.255.255.0    wildcard 0.0.0.255
10.47.0.0/16      mask 255.255.0.0      wildcard 0.0.255.255
192.168.1.20/32   mask 255.255.255.255  wildcard 0.0.0.0

192.168.1.70 in 192.168.1.64 0.0.0.63? True
192.168.1.20 in 192.168.1.64 0.0.0.63? False
192.168.1.130 in 192.168.1.64 0.0.0.63? False
8.8.8.70 in 192.168.1.70 255.255.255.192? True
```

শেষ লাইনটি একটি সত্যিকারের দুর্ঘটনা। কেউ অভ্যাসে wildcard-এর জায়গায় সাধারণ mask লিখেছেন। এখন মিলতে হবে শুধু শেষের কয়েকটি bit, প্রথম তিন ভাগ "যা খুশি"। `8.8.8.70`, পৃথিবীর আরেক প্রান্তের একটি ঠিকানা, আপনার নিয়মে মিলে গেল। তালিকা কোনো error দেয় না।

**Standard** ACL শুধু প্রেরকের ঠিকানা দেখে, **extended** দেখে প্রেরক, প্রাপক, protocol আর port। এজন্য চেনা উপদেশটি: standard বসান গন্তব্যের **কাছে** (না হলে সে প্রেরকের সব যাত্রাই বন্ধ করে দেবে), extended বসান প্রেরকের **কাছে** (যে চিঠি মরবেই, তাকে পুরো পথ হাঁটানোর মানে নেই)।

## দ্বিতীয় রহস্য: স্মৃতিহীন দারোয়ান

অফিস থেকে ক্যামেরার পাতা (৮০৮০) দেখা যাবে, ক্যামেরা নিজে থেকে অফিসে কিছু করতে পারবে না। ACL-এ লিখলে দুটি লাইন লাগে, কারণ ACL-এর **স্মৃতি নেই**, সে উত্তরকেও নতুন চিঠি ভাবে:

```bash
cat > camera.nft <<'X'
table ip camera_list
delete table ip camera_list
table ip camera_list {
  chain f {
    type filter hook forward priority filter; policy accept;
    iifname "camera" tcp sport 8080 ip daddr 192.168.1.0/26 counter accept comment "answers of the camera page"
    iifname "camera" counter drop
  }
}
X
on router nft -f camera.nft
try counter http://192.168.1.200:8080/
```

```text [আউটপুট]
counter -> http://192.168.1.200:8080/ yes
```

চলছে। প্রথম নিয়মটি বলছে, "ক্যামেরা থেকে আসা চিঠির **প্রেরক port** ৮০৮০ হলে সেটি নিশ্চয়ই পাতার উত্তর।" নিশ্চয়ই? প্রেরক port তো প্রেরক নিজে লেখেন।

ধরুন ক্যামেরাটি কারও দখলে। কাউন্টারে একটি program চলছে, port ৯০০০, দিনের হিসাব দেয়, শুধু অফিসের জন্য:

```python [pretend.py]
import socket

s = socket.socket()
s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(("", 8080))                          # "I am the camera page, and this is only an answer"
s.settimeout(2)
try:
    s.connect(("192.168.1.10", 9000))
    s.send(b"GET / HTTP/1.0\r\n\r\n")
    print(s.makefile().read().splitlines()[-1])
except TimeoutError:
    print("camera: refused")
```

```bash
mkdir -p /tmp/cash; echo "cash box: 41250" > /tmp/cash/index.html
(on counter python3 -m http.server 9000 -d /tmp/cash > /dev/null 2>&1 &); sleep 0.5
on camera curl -s -m 2 http://192.168.1.10:9000/ || echo "camera: refused"
pkill -f /srv/camera; sleep 0.3
on camera python3 pretend.py
```

```text [আউটপুট]
camera: refused
cash box: 41250
```

প্রথম চেষ্টা আটকাল। দ্বিতীয়বার ক্যামেরা একই অনুরোধ পাঠাল `pretend.py` দিয়ে, শুধু নিজের প্রেরক port ৮০৮০ বানিয়ে (`bind`, নিজের পাতাটি আগে বন্ধ করে), আর দারোয়ান ভাবলেন, "ও, উত্তর নিয়ে এসেছে, যাও।" Cash box-এর হিসাব বাইরে।

ভুলটি দারোয়ানের নয়, তাঁর স্মৃতি না থাকার। তিনি জানেন না কেউ আদৌ প্রশ্ন করেছিল কি না। একটি জোড়াতালি আছে: handshake-এর **প্রথম** চিঠিতে শুধু `SYN` থাকে, উত্তরে সব সময় `ACK`। তাই ক্যামেরা থেকে শুধু `SYN` এলে সেটি নতুন আলাপ, আটকাও (Cisco-তে এই শব্দটি `established`):

```bash
on router nft insert rule ip camera_list f iifname "camera" 'tcp flags & (syn | ack) == syn' counter drop
on camera python3 pretend.py
```

```text [আউটপুট]
camera: refused
```

ভালো, তবু আধা সমাধান। দখল হওয়া ক্যামেরা `ACK` লেখা চিঠি বানিয়ে পাঠাতে পারে, যা দিয়ে আলাপ খোলে না, কিন্তু কোন যন্ত্র জেগে আছে তা জানা যায়। আর UDP-তে তো `SYN` বলে কিছু নেই। আসল সমাধান এমন পাহারাদার, যিনি **মনে রাখেন** কে প্রশ্ন করেছিল। সেটি [পরের অধ্যায়](./firewall)।

তাহলে ACL রাখে কে? Switch আর বড় রাউটার। স্মৃতি লাগে না বলে তালিকাটি chip-এর ভেতরে বসানো যায়, আর সেকেন্ডে কোটি কোটি packet একই গতিতে পেরোয়। মোটা দাগের কাজে, যেমন "এই ঘর থেকে ওই ঘরে কিছুই নয়", ACL-ই সেরা। Cloud-এও দুটিই পাবেন: AWS-এর network ACL স্মৃতিহীন, security group স্মৃতিওয়ালা।

## রহস্যের সমাধান

রাফির নিষেধটি ছিল তালিকার শেষে, আর তার উপরেই লেখা "রান্নাঘর থেকে সব: হ্যাঁ"। প্রথম মিলেই পড়া শেষ। এখন তাঁর তিনটি অভ্যাস:

১. নতুন নিয়ম লেখার আগে তালিকাটি জোরে পড়া, উপর থেকে, নতুন packet-টির চোখে, আর যেখানে প্রথম মেলে সেখানে থামা।

২. নিয়ম লেখার পরে যাকে আটকাতে চান তার যন্ত্র থেকে চেষ্টা করা, আর যাকে আটকাতে চান না তার যন্ত্র থেকেও।

৩. এক সপ্তাহ পরে গুনতি দেখা। শূন্য গায়ে নিয়ে যে লাইন পড়ে আছে, সেটি হয় ছায়ায় ঢাকা, নয়তো অকেজো।

## বলুন তো, কী হবে?

১. তালিকা: (ক) সব জায়গা থেকে `192.168.1.10`: না। (খ) `192.168.1.20` থেকে সব জায়গায়: হ্যাঁ। (গ) শেষে অদৃশ্য না। `.20` থেকে `.10`-এ চিঠি গেলে?

::: details উত্তর
আটকাবে, (ক)-তেই। `.20`-এর জন্য "সব জায়গায় হ্যাঁ" লেখা আছে, কিন্তু সেটি পড়া হয় দ্বিতীয়। ব্যতিক্রম দিতে চাইলে ব্যতিক্রমটি উপরে।
:::

২. দূরের একটি রাউটারে ACL বদলাচ্ছেন network দিয়েই। পুরোনো তালিকা মুছে নতুনটি লাইন ধরে ধরে লিখছেন। প্রথম লাইন লেখার পরেই পর্দা জমে গেল।

::: details উত্তর
প্রথম লাইনটি লেখামাত্র তালিকাটি "একটি হ্যাঁ, বাকি সব না" হয়ে গেছে, আর আপনার নিজের আলাপ ওই "বাকি সব"-এর মধ্যে। নিরাপদ পথ: নতুন নামে পুরো তালিকা লিখুন, তারপর এক command-এ বদল করুন। আমাদের `nft -f` file-ও পুরোটা একসাথে বসায়, মাঝপথের অবস্থা বলে কিছু থাকে না।
:::

## সাধারণ ভুল

১. **নতুন নিয়ম সব সময় শেষে যোগ করা।** যন্ত্র সেটিই সহজ করে রেখেছে, আর সেটিই বেশির ভাগ সময় ভুল জায়গা।

২. **একই ঘরের দুজনের মাঝে রাউটারের ACL আশা করা।** তাদের চিঠি রাউটার পর্যন্ত আসেই না ([switch](./switching) পৌঁছে দেয়)। একই ঘরে আটকাতে হলে switch-এর port-এ তালিকা, বা যন্ত্রের নিজের firewall।

৩. **শুধু IPv4-এর তালিকা।** [IPv6](./ipv6) চালু থাকলে তার আলাদা তালিকা। প্রথমটি বন্ধ, দ্বিতীয়টি হাট করে খোলা, এমন অফিস অনেক।

## পাঁচ লাইনে সারাংশ

- তালিকা পড়া হয় উপর থেকে, প্রথম মিলেই শেষ। নির্দিষ্টটি উপরে।
- কিছু না মিললে উত্তর না, লেখা থাকুক বা না থাকুক।
- গুনতি শূন্য মানে নিয়মটি কেউ ছুঁয়েও দেখেনি।
- ACL-এর স্মৃতি নেই: উত্তরের জন্যও নিয়ম লাগে, আর প্রেরক port দিয়ে তাকে ঠকানো যায়।
- মোটা দাগের দ্রুত পাহারায় ACL, আলাপ বোঝায় firewall।

## নিজেকে যাচাই করুন

১. একটি তালিকায় তিনশো লাইন, কেউ মুছতে সাহস পান না। কোথা থেকে শুরু করবেন?

::: details উত্তর
গুনতি শূন্য করে এক মাস চলতে দিন (মাস শেষের আর বছর শেষের কাজগুলো মাথায় রেখে)। তারপর শূন্য লাইনগুলো আলাদা করুন: উপরে একই ঠিকানার বড় নিয়ম থাকলে ছায়ায় ঢাকা, মোছা নিরাপদ। বাকিগুলো কে কেন লিখেছিলেন খুঁজুন। এই জন্যই প্রতিটি লাইনে মন্তব্য: কার জন্য, কবে, কার কথায়।
:::

২. Port ৫৩-র UDP উত্তর ঢুকতে দিতে স্মৃতিহীন তালিকায় কী লিখতে হয়, আর বিপদ কী?

::: details উত্তর
"প্রেরক port ৫৩ হলে হ্যাঁ।" বিপদ: যে কেউ নিজের প্রেরক port ৫৩ বানিয়ে আপনার যেকোনো UDP port-এ চিঠি ঢোকাতে পারে। UDP-তে `SYN` নেই, তাই `established`-এর জোড়াতালিও নেই।
:::

## হাতে-কলমে

`order.py` লিখুন: একটি তালিকা আর কয়েকটি packet নিয়ে প্রতিটির রায় ছাপুক, সাথে কোন লাইনে মিলল, আর শেষে যেসব লাইন কোনো দিন মেলেনি তাদের নাম।

::: details সমাধান
```python [order.py]
from ipaddress import ip_address, ip_network

rules = [
    ("yes", "192.168.1.64/26", "0.0.0.0/0",       None),
    ("no",  "192.168.1.64/26", "192.168.1.20/32", 9100),
    ("yes", "192.168.1.0/26",  "0.0.0.0/0",       None),
]
letters = [("192.168.1.70", "192.168.1.20", 9100), ("192.168.1.10", "192.168.1.20", 9100), ("192.168.1.130", "198.51.100.80", 80)]
hits = [0] * len(rules)

for source, target, port in letters:
    for number, (answer, froms, to, wanted) in enumerate(rules):
        if ip_address(source) in ip_network(froms) and ip_address(target) in ip_network(to) and wanted in (None, port):
            hits[number] += 1
            print(f"{source:<14} to {target}:{port:<5} {answer:<4} line {number + 1}")
            break
    else:
        print(f"{source:<14} to {target}:{port:<5} no   the line that nobody wrote")
print("never used: line", ", ".join(str(n + 1) for n, count in enumerate(hits) if count == 0))
```

```bash
python3 order.py
```

```text [আউটপুট]
192.168.1.70   to 192.168.1.20:9100  yes  line 1
192.168.1.10   to 192.168.1.20:9100  yes  line 3
192.168.1.130  to 198.51.100.80:80    no   the line that nobody wrote
never used: line 2
```

`for` … `else` জোড়াটি এখানে চমৎকার মানায়: `else` চলে শুধু যখন কোনো `break` হয়নি, মানে কোনো লাইন মেলেনি। ঠিক implicit deny।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রাফির নিষেধটি কেন কাজ করেনি, দারোয়ানের গল্প দিয়ে বলুন।
- Routing-এর খাতা আর ACL-এর তালিকার জেতার নিয়মে তফাত?
- ক্যামেরা প্রেরক port বদলে কীভাবে ঢুকল?
- Default deny-র ভুল "শব্দ করে" মানে কী?

---

**পরের অধ্যায়:** [Firewall: যে পাহারাদার মনে রাখেন](./firewall)
