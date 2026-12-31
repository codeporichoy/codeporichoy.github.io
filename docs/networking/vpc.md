# ৬১. VPC: ভাড়া বাড়ির নকশা

> **এই অধ্যায় শেষে পারবেন:** cloud-এর public আর private subnet-এর তফাত ঠিক কোন এক লাইনে তা দেখাতে, NAT gateway কেন লাগে তা প্রমাণ করতে, আর দুটি VPC জোড়া দিয়েও কেন কথা হয় না তা ধরতে।
>
> **আগে জানা দরকার:** [Subnetting](./subnetting), [Routing](./routing-basics), [NAT](./nat), [ACL](./acls) আর [Firewall](./firewall)

## ঘটনাটি: সব আছে, শুধু update নামে না

রিনার database এখন cloud-এ, "private subnet"-এ, internet থেকে ছোঁয়া যায় না। ঠিক যেমন হওয়া উচিত। কিন্তু রাতে security update নামাতে গিয়ে সে ঝুলে থাকে। ভেতর থেকে বাইরেও যাওয়া যায় না।

রাফি cloud-এর পর্দায় গেলেন। Internet gateway আছে, সেটি public subnet-এর routing table-এ লেখা। তিনি ভাবলেন, "ও, private-এ এই লাইনটি নেই, তাই।" Private-এর table-এও একই লাইন বসালেন: সব জায়গায়, internet gateway দিয়ে। Save। Update এখনো ঝুলে আছে।

তুহিন লাইনটি দেখে দ্রুত মুছে দিলেন। "কাজও করেনি, আর যেদিন করত, সেদিন database-টি আর private থাকত না।"

## সহজ উপমা: ভাড়া বাড়ির ঘরগুলো

Cloud কোম্পানির বিশাল দালানে আপনি এক তলা ভাড়া নিলেন। ভেতরে দেয়াল কোথায় হবে, কোন ঘর থেকে কোন দরজায় যাওয়া যায়, সব আপনার আঁকা নকশা। এই তলাটির নাম **VPC**, Virtual Private Cloud।

- **Public ঘর:** দেয়ালে রাস্তার দিকে দরজা, আর ঘরের মানুষটির রাস্তার ঠিকানা আছে। তিনি বেরোতে পারেন, লোকেও আসতে পারে।
- **Private ঘর:** রাস্তার দিকে দরজাই নেই।
- **NAT gateway:** public ঘরে বসা একজন পিয়ন। Private ঘরের কেউ বাইরে থেকে কিছু আনাতে চাইলে তাঁকে বলেন। তিনি নিজের নামে আনেন, ফিরে এসে দেন। বাইরের কেউ তাঁকে ধরে private ঘরের কাউকে খুঁজে পায় না।

একটি কথা শুরুতেই: ঘর "private" হয় নামের গুণে নয়, table-এর লাইনে। Cloud-এর পর্দায় `private-subnet-1` নাম লেখা কিন্তু table-এ রাস্তার দরজা, এমন ঘর অনেক পাবেন।

## ল্যাবে: নকশাটি হাতে

আমাদের `vpc` যন্ত্রটি cloud-এর সেই অদৃশ্য রাউটারের জায়গায়। `cloudroute` ল্যাবের ছোট সাহায্যকারী, cloud-এর পর্দার route table-এর কাজটি করে। উদাহরণের নামগুলো AWS-এর, অন্য cloud-এ নাম একটু আলাদা, নকশা একই:

```bash
lab cloud
cloudroute
```

```text [আউটপুট]
VPC 10.20.0.0/16   public  10.20.1.0/24: site .80 (public address 203.0.113.80), nat .5 (public address 203.0.113.5)
                   private 10.20.2.0/24: db .60 (port 5432)
VPC 10.30.0.0/16   reports 10.30.1.10
private  10.20.0.0/16   local
public   10.20.0.0/16   local
public   0.0.0.0/0      igw
reports  10.30.0.0/16   local
```

তিনটি ঘর, তিনটি table। `local` লাইনটি cloud নিজেই লেখে: এক VPC-র সব ঘর একে অপরকে পায়। Public আর private-এর পুরো তফাত **একটি লাইন**: `0.0.0.0/0 igw`। বাকি সব জায়গার পথ, internet gateway দিয়ে।

```bash
try home http://203.0.113.80/
on site curl -s -m 2 http://10.20.2.60:5432/
on site curl -s -m 2 -o /dev/null http://198.51.100.80/ && echo "site gets out"
on db curl -s -m 2 http://198.51.100.80/ || echo "db does not get out"
```

```text [আউটপুট]
home -> http://203.0.113.80/ yes
orders: 214
site gets out
db does not get out
```

বাইরের মানুষ website পায়, website database পায়, database বাইরে যেতে পারে না। শেষটি একই সাথে নিরাপত্তা আর রাফির সমস্যা।

আরেকটি জিনিস চোখে পড়ার মতো। `site` নিজে তার public ঠিকানাটি জানেই না:

```bash
on site ip -4 -br addr show eth0 | awk '{print $3}'
on site curl -s -o /dev/null http://198.51.100.80/; tail -n 1 /var/log/nginx/shop.log | cut -d' ' -f1
```

```text [আউটপুট]
10.20.1.80/24
203.0.113.80
```

তার গায়ে শুধু `10.20.1.80`। বাইরে সে `203.0.113.80`। বদলটি করে internet gateway, একজনের জন্য একটি, স্থির ([এক-এক NAT](./nat))। তাই server-এ বসে `ip addr`-এ public ঠিকানা খুঁজে লাভ নেই, আর program-কে public ঠিকানায় কান পাততে বললে সে মরবে, "এ ঠিকানা আমার নয়"।

## রহস্যের প্রথম অংশ: ভুল ওষুধ, ঠিক ওষুধ

রাফির লাইনটি বসাই:

```bash
cloudroute private 0.0.0.0/0 igw
spy vpc igw "tcp port 80" on db curl -s -m 2 http://198.51.100.80/ | grep "^IP" | head -n 1 | cut -d' ' -f2-7
spy igw wan "tcp port 80" on db curl -s -m 2 http://198.51.100.80/ | grep -c "^IP"
```

```text [নমুনা আউটপুট]
10.20.2.60.43402 > 198.51.100.80.80: Flags [S], seq
0
```

চিঠি internet gateway পর্যন্ত গেল, কিন্তু রাস্তায় বেরোল না (`0`)। Gateway-র খাতায় প্রতিটি public ঠিকানার পাশে একটি ভেতরের ঠিকানা। `10.20.2.60`-এর জোড়া নেই, তাই সে জানে না কোন নামে পাঠাবে, ফেলে দেয়। আর ভবিষ্যতে কেউ database-এ একটি public ঠিকানা জুড়ে দিলে? এই লাইনের কারণে সেদিন থেকে সে পৃথিবীর সামনে। দুটি ভুল মিলে একটি দুর্ঘটনা, আর প্রথমটি বসানো হয়ে গেছে।

ঠিক ওষুধ পিয়ন, `nat`:

```bash
cloudroute private 0.0.0.0/0 nat
on db curl -s -m 2 http://198.51.100.80/
tail -n 1 /var/log/nginx/shop.log | cut -d' ' -f1
try home http://203.0.113.5:5432/
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
203.0.113.5
home -> http://203.0.113.5:5432/ no
```

Database update পেল। Website-এর খাতায় লেখা `203.0.113.5`, পিয়নের ঠিকানা। আর বাইরে থেকে পিয়নের ঠিকানায় টোকা দিয়ে database পাওয়া গেল না: তাঁর খাতায় শুধু ভেতর থেকে শুরু হওয়া আলাপ।

তিনটি কথা, টাকার আর বিপদের:

- **NAT gateway বসে public ঘরে**, private-এ নয়। তাঁর নিজেরও তো রাস্তার দরজা লাগে। উল্টো বসানো সবচেয়ে চেনা ভুল।
- **তিনি বিনামূল্যে নন।** ঘণ্টা ধরে ভাড়া, আর প্রতি GB-তেও। Cloud-এর নিজের file-ভাণ্ডারে (যেমন S3) যাওয়ার জন্য আলাদা ভেতরের পথ আছে (VPC endpoint), সেটি না বসালে নিজের backup-এর জন্যও পিয়নকে টাকা দিচ্ছেন।
- **সাধারণত তিনি একটি দালানে (Availability Zone) বসেন।** সেই দালানের বিদ্যুৎ গেলে অন্য দালানের private ঘরও internet হারায়। গুরুত্বপূর্ণ জায়গায় প্রতি দালানে একজন।

## রহস্যের দ্বিতীয় অংশ: এক পাশের সেতু

হিসাবের দল আরেকটি VPC-তে, `10.30.0.0/16`। তাঁদের `reports` যন্ত্র database থেকে order-এর সংখ্যা নেবে। দুই VPC-র মাঝে সেতু (**peering**) পাতা হলো, পর্দায় সবুজ, "Active"। তাঁরা নিজেদের table-এ পথ লিখলেন:

```bash
cloudroute reports 10.20.0.0/16 peer
on reports curl -s -m 2 http://10.20.2.60:5432/ || echo "reports: nothing"
spy db eth0 "tcp port 5432" on reports curl -s -m 2 http://10.20.2.60:5432/ | grep "^IP" | cut -d' ' -f2-6 | head -n 2
```

```text [নমুনা আউটপুট]
reports: nothing
10.30.1.10.54406 > 10.20.2.60.5432: Flags [S],
10.20.2.60.5432 > 10.30.1.10.54406: Flags [S.],
```

`db`-র card-এ দাঁড়িয়ে দেখি, প্রশ্ন **পৌঁছেছে**, আর `db` উত্তরও দিয়েছে (`[S.]`)। কিন্তু উত্তর পৌঁছায় না। `db`-র ঘরের table-এ `10.30.0.0/16`-এর কোনো লাইন নেই, তাই উত্তর গেছে "বাকি সব"-এর পথে, পিয়নের কাছে। [Routing-এর](./routing-basics) পুরোনো শিক্ষা, যাওয়া আর আসা দুটি আলাদা পথ:

```bash
cloudroute private 10.30.0.0/16 peer
on reports curl -s -m 2 http://10.20.2.60:5432/
cloudroute
```

```text [আউটপুট]
orders: 214
private  10.20.0.0/16   local
private  0.0.0.0/0      nat
private  10.30.0.0/16   peer
public   10.20.0.0/16   local
public   0.0.0.0/0      igw
reports  10.30.0.0/16   local
reports  10.20.0.0/16   peer
```

সেতু পাতা আর পথ লেখা আলাদা কাজ, আর পথ লাগে **দুই পাশেই**। Peering-এর আরও দুটি নিয়ম: দুই VPC-র ঠিকানা এক হলে সেতুই পাতা যায় না (তাই [ঠিকানার খাতা](./advanced-subnetting) আগে), আর সেতু **পেরিয়ে সেতু** যায় না: A-B আর B-C থাকলেও A থেকে C নয়। অনেক VPC হলে মাঝে একটি কেন্দ্রীয় রাউটার লাগে, AWS-এ নাম Transit Gateway।

## দুই পাহারাদার

Cloud-এ দুটি তালিকা, আর দুটির স্বভাব আলাদা:

| | Security group | Network ACL |
|---|---|---|
| কোথায় | যন্ত্রের গায়ে | ঘরের দরজায় |
| স্মৃতি | আছে ([firewall](./firewall)) | নেই ([ACL](./acls)) |
| উত্তরের জন্য | কিছু লিখতে হয় না | আলাদা নিয়ম লাগে |
| নিয়মের ধরন | শুধু "হ্যাঁ", ক্রম নেই | "হ্যাঁ" ও "না", উপর থেকে নম্বর ধরে |

স্মৃতিহীনটির ফাঁদ ল্যাবে। কেউ private ঘরের দরজায় লিখলেন: "ঢুকবে শুধু ৫৪৩২।" শুনতে নিখুঁত:

```bash
on vpc nft -f - <<'X'
table ip door {
  chain f {
    type filter hook forward priority filter; policy accept;
    oifname "priv" tcp dport 5432 counter accept
    oifname "priv" counter drop
  }
}
X
on site curl -s -m 2 http://10.20.2.60:5432/
on db curl -s -m 2 http://198.51.100.80/ || echo "db: the update hangs again"
```

```text [আউটপুট]
orders: 214
db: the update hangs again
```

Website চলে, কিন্তু update আবার বন্ধ! Database বাইরে প্রশ্ন পাঠায়, উত্তর ফেরে তার নিজের এলোমেলো উঁচু port-এ ([ephemeral port](./ports)), আর দরজার তালিকায় সেটি নেই। তালিকা জানে না এটি উত্তর। তাই স্মৃতিহীন তালিকায় লিখতে হয়:

```bash
on vpc nft insert rule ip door f oifname "priv" tcp sport { 80, 443 } tcp dport 1024-65535 counter accept
on db curl -s -m 2 http://198.51.100.80/
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
```

বেশির ভাগ দল তাই NACL স্বাভাবিক অবস্থায় (সব খোলা) রেখে আসল পাহারা দেয় security group-এ। সেখানে আরেকটি সুন্দর সুবিধা: ঠিকানার বদলে **আরেকটি group-এর নাম** লেখা যায়। "Database-এ ঢুকবে শুধু `website` group-এর যন্ত্র।" যন্ত্র বাড়ুক, কমুক, ঠিকানা বদলাক, নিয়ম একই থাকে।

## বলুন তো, কী হবে?

১. Website-এর security group-এ বাইরে থেকে ৮০ খোলা, table ঠিক, কিন্তু যন্ত্রটির public ঠিকানা নেই। খুলবে?

::: details উত্তর
না। Public ঘরে থাকলেই হয় না, তিনটি একসাথে লাগে: table-এ `igw`, যন্ত্রের public ঠিকানা, আর পাহারাদারের অনুমতি। আর program-টির শোনাও। "Public subnet-এ দিলাম, তবু খোলে না" হলে এই চারটি এক এক করে দেখুন।
:::

২. একটি `/28` ঘর বানালেন, ১৬টি ঠিকানা। AWS-এ কয়টি যন্ত্র বসবে?

::: details উত্তর
১১টি। AWS প্রতি subnet-এ পাঁচটি ঠিকানা নিজের জন্য রাখে: প্রথম চারটি আর শেষটি। Load balancer, database-এর জোড়া, container, সবাই এখান থেকেই ঠিকানা খায়। Cloud-এ ঘর বড় করে নিন, ঠিকানার ভাড়া নেই, পরে ঘর বড় করাও যায় না।
:::

## সাধারণ ভুল

১. **সব কিছু public ঘরে।** "পরে সরাব।" পরে আর হয় না। শুরুতেই নিয়ম: রাস্তার ঠিকানা থাকবে শুধু load balancer আর NAT gateway-র।

২. **স্বাভাবিক VPC-র ঠিকানা রেখে দেওয়া।** সবার স্বাভাবিক VPC একই ঠিকানার (`172.31.0.0/16`)। দুই বছর পরে দুটিকে জুড়তে গেলে আর যায় না।

৩. **রোগ খোঁজার সময় সব খুলে দেওয়া।** `0.0.0.0/0` দিয়ে সব port, "একটু দেখি"। Cloud-এর ঠিকানাগুলো সারাক্ষণ [টোকা খায়](./exposed-doors), "একটু"-ই যথেষ্ট। বদলে flow log চালু করুন, সেখানে কোন আলাপ `ACCEPT` আর কোনটি `REJECT` হয়েছে লেখা থাকে।

## পাঁচ লাইনে সারাংশ

- Public আর private-এর তফাত route table-এর একটি লাইন: `0.0.0.0/0` কোথায় যায়।
- Internet gateway শুধু public ঠিকানাওয়ালা যন্ত্রকে পার করে, এক-এক NAT।
- Private ঘর বাইরে যায় NAT gateway দিয়ে, আর সেটি বসে public ঘরে।
- Peering-এ পথ লাগে দুই পাশেই, ঠিকানা মিলতে পারবে না, সেতু পেরিয়ে সেতু নেই।
- Security group মনে রাখে, NACL রাখে না; NACL-এ উত্তরের উঁচু port খুলতে হয়।

## নিজেকে যাচাই করুন

১. `reports` থেকে `db`-তে connection হয় না। কোন তিনটি জায়গায়, কোন ক্রমে দেখবেন?

::: details উত্তর
(১) `reports`-এর ঘরের table-এ `10.20.0.0/16`। (২) `db`-র ঘরের table-এ `10.30.0.0/16`। (৩) `db`-র security group-এ `10.30.0.0/16` থেকে ৫৪৩২। `db`-তে `tcpdump` করলে এক মিনিটে ভাগ হয়: প্রশ্ন দেখা গেলে ১ আর ৩ ঠিক, বাকি ২।
:::

২. কেন database-এর জন্য "public ঠিকানা আছে, কিন্তু firewall শক্ত" যথেষ্ট নয়?

::: details উত্তর
তাতে নিরাপত্তা দাঁড়িয়ে একটিমাত্র তালিকার উপর, আর তালিকা মানুষ বদলায়। Private ঘরে একজন মানুষের একটি ভুল যথেষ্ট নয়, দুটি আলাদা জায়গায় দুটি ভুল লাগে। এটিই স্তরে স্তরে পাহারার মানে।
:::

## হাতে-কলমে

`exposed.py` লিখুন: ঘরের table, যন্ত্রের public ঠিকানা আর security group দেখে বলুক কোন যন্ত্র internet থেকে ছোঁয়া যায়, আর কোনটি "এক ভুল দূরে"।

::: details সমাধান
```python [exposed.py]
tables = {"public": "igw", "private": "nat", "old-private": "igw"}       # where 0.0.0.0/0 goes
machines = [
    ("load balancer", "public",      True,  {443}),
    ("website",       "private",     False, {80}),
    ("orders db",     "private",     False, set()),
    ("reports db",    "old-private", False, {5432}),
    ("test server",   "public",      True,  {22, 5432}),
]
for name, room, address, open_to_all in machines:
    locks = [why for ok, why in ((tables[room] == "igw", "no road from the internet"),
                                 (address, "no public address"),
                                 (open_to_all, "the security group says no")) if not ok]
    if not locks:
        note = "REACHABLE on " + ", ".join(map(str, sorted(open_to_all)))
    elif len(locks) == 1:
        note = "one mistake away: only " + locks[0]
    else:
        note = f"safe, {len(locks)} locks"
    print(f"{name:<14} {note}")
```

```bash
python3 exposed.py
```

```text [আউটপুট]
load balancer  REACHABLE on 443
website        safe, 2 locks
orders db      safe, 3 locks
reports db     one mistake away: only no public address
test server    REACHABLE on 22, 5432
```

`reports db`-র ঘরের নাম `old-private`, table বলছে অন্য কথা। এই এক ভুল দূরের তালিকাটিই মাসে একবার দেখার মতো।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একটি ঘর private, প্রমাণ কোন লাইনে?
- NAT gateway কোন ঘরে, আর কেন?
- Peering সবুজ, তবু নীরব: কোথায় দেখবেন?
- NACL-এ উত্তরের জন্য কোন port, কেন?

---

**পরের অধ্যায়:** [QoS: সবাই একসাথে গেলে কে আগে](./qos)
