# ৫২. খোলা দরজায় টোকা: scan, password আর খাতা

> **এই অধ্যায় শেষে পারবেন:** নিজের server বাইরে থেকে কেমন দেখায় তা পরীক্ষা করতে, খাতা পড়ে সাধারণ টোকা আর সত্যিকারের বিপদ আলাদা করতে, আর একের পর এক password চেষ্টা থামানোর নিয়ম লিখতে, নিজের লোককে না আটকে।
>
> **আগে জানা দরকার:** [Port](./ports), [Firewall](./firewall), [তদন্তের যন্ত্রপাতি](./commands)

## ঘটনাটি: তিন দিনে এগারো হাজার বার

রিনার নতুন server internet-এ বসেছে তিন দিন হলো। কাউকে ঠিকানা বলা হয়নি, website-ও চালু হয়নি। রাফি কৌতূহলে login-এর খাতা খুললেন।

এগারো হাজার ব্যর্থ চেষ্টা। পৃথিবীর নানা দেশের ঠিকানা থেকে। `root`, `admin`, `test`, `oracle`। গড়ে প্রতি চব্বিশ সেকেন্ডে একটি, দিনরাত।

রাফি আতঙ্কে রিনাকে phone করলেন, "আমাদের কেউ টার্গেট করেছে!" তুহিন শুনে হাসলেন, "তোমাকে কেউ চেনেই না। বৃষ্টি যেমন সবার ছাদে পড়ে, এটিও তেমন। প্রশ্ন বৃষ্টি পড়ছে কি না নয়। প্রশ্ন, **ছাদে ফুটো আছে কি না**।"

তারপর তিনি খাতার শেষ দিকে আঙুল রাখলেন। "আর এই লাইনটি কার?"

`accepted password for rina`, রাত তিনটা চৌদ্দ মিনিটে।

## সহজ উপমা: হাতল ঘুরিয়ে দেখা

রাতে একজন লোক পাড়ার প্রতিটি দোকানের সামনে দিয়ে হাঁটে আর হাতল একবার করে ঘোরায়। কোনো দোকানের ওপর তার রাগ নেই। যেটি খোলে, সেটিই তার।

তিন রকম পাহারা ভাবা যায়:

- **কম দরজা রাখা।** যে দরজা নেই, তার হাতলও নেই।
- **তালা ভালো করা।** একশোবার ঘোরালেও খুলবে না।
- **বারবার যে ঘোরায় তাকে গলিতে ঢুকতে না দেওয়া।** কাজের, কিন্তু প্রথম দুটির বদলি নয়।

বেশির ভাগ মানুষ তৃতীয়টি দিয়ে শুরু করেন, কারণ সেটি চোখে দেখা যায়। আমরা ক্রমেই যাব।

## ধাপ এক: বাইরের চোখে নিজেকে দেখা

```bash
lab porch
on web ss -tlnH | awk '{print $4}' | sort
on stranger nmap -Pn -n -p 22,80,443,2222,5432,8080 198.51.100.80 | grep -E "PORT|open"
```

```text [আউটপুট]
web (198.51.100.80) is Rina's server. Port 2222 asks for a password and writes /var/log/login.log.
Rina is at home (192.0.2.50). A stranger is at 192.0.2.200.
0.0.0.0:2222
PORT     STATE  SERVICE
2222/tcp open   EtherNetIP-1
```

দুটি আলাদা প্রশ্ন, দুটিই লাগে। `ss` বলছে **ভেতর থেকে** কী কী কান পেতে আছে, `nmap` বলছে **বাইরে থেকে** কী কী ধরা যায়। `0.0.0.0:2222` মানে সব দিক থেকে। কোনো program শুধু নিজের যন্ত্রের জন্য হলে সেখানে থাকত `127.0.0.1`, আর বাইরে থেকে ধরাই যেত না ([port-এর অধ্যায়](./ports))।

(`nmap` শুধু নিজের যন্ত্রে, বা লিখিত অনুমতি নিয়ে।) ভালো অভ্যাস: মাসে একবার বাইরের একটি জায়গা থেকে এই তালিকা নিয়ে আগের মাসেরটির সাথে মেলানো। নতুন একটি লাইন মানে কেউ কিছু খুলেছেন, আর হয়তো ভুলে গেছেন।

## ধাপ দুই: খাতা পড়া

একজন অচেনা কয়েকটি চেনা password চেষ্টা করুক, আর রিনা বাসা থেকে একবার ভুল, একবার ঠিক লিখুন:

```bash
for word in 123456 admin rina2024 password seven-cups; do login stranger $word > /dev/null; done
login home seven-cup-of-tea; login home seven-cups-of-tea
cut -d' ' -f2- /var/log/login.log | sort | uniq -c | sort -rn
```

```text [আউটপুট]
no
welcome, Rina
      5 failed password for rina from 192.0.2.200
      1 failed password for rina from 192.0.2.50
      1 accepted password for rina from 192.0.2.50
```

(`login <কোথা থেকে> <password>` আমাদের ছোট সাহায্যকারী, port ২২২২-এ একবার ঢোকার চেষ্টা করে।) এগারো হাজার লাইন কেউ পড়তে পারে না। এই তিন শব্দের যন্ত্রটি, `sort | uniq -c | sort -rn`, সেটিকে তিন লাইন বানায়। এবার পড়ুন মানুষের মতো করে:

- এক ঠিকানা থেকে অনেক ব্যর্থ, কোনো সফল নেই: বৃষ্টি।
- এক ঠিকানা থেকে একটি ব্যর্থ, তারপর সফল: মানুষ, টাইপের ভুল।
- **অনেক ব্যর্থ, তারপর একই ঠিকানা থেকে সফল:** ছাদ ফুটো। এখনই উঠুন।

শেষ ধরনটি খোঁজার জন্য আলাদা করে চোখ রাখতে হয়, কারণ সে এগারো হাজারের নিচে চাপা পড়ে একটিমাত্র লাইন:

```python [suspects.py]
import collections
import sys

failed = collections.Counter()
for line in open(sys.argv[1]):
    clock, result, *_, address = line.split()
    if result == "failed":
        failed[address] += 1
    elif failed[address] >= 3:
        print(f"LOOK: {address} got in at {clock[:2]} o'clock, after {failed[address]} wrong passwords")
    else:
        print(f"fine: {address}, {failed[address]} wrong before the right one")
```

```bash
cat > night.log <<'X'
03:13:50 failed password for rina from 192.0.2.200
03:13:58 failed password for rina from 192.0.2.200
03:14:02 failed password for rina from 192.0.2.200
03:14:06 accepted password for rina from 192.0.2.200
09:01:12 failed password for rina from 192.0.2.50
09:01:20 accepted password for rina from 192.0.2.50
X
python3 suspects.py night.log
```

```text [আউটপুট]
LOOK: 192.0.2.200 got in at 03 o'clock, after 3 wrong passwords
fine: 192.0.2.50, 1 wrong before the right one
```

## ধাপ তিন: তালা

রিনার আগের password ছিল `rina2024`। এমন শব্দ কতক্ষণ টেকে, হিসাব করা যায়। চোর সব সম্ভাবনা চেষ্টা করে না, সে চেনা শব্দের তালিকা দিয়ে শুরু করে:

```python [how_long.py]
def words(seconds):
    for unit, size in (("years", 31_536_000), ("days", 86_400), ("hours", 3_600), ("minutes", 60)):
        if seconds >= size:
            return f"{seconds / size:,.0f} {unit}"
    return f"{seconds:.0f} seconds"

guesses = {
    "a word from the list of 10,000 usual ones": 10_000,
    "a name and a year (5,000 names, 60 years)": 5_000 * 60,
    "8 random small letters":                    26 ** 8,
    "4 random words from a list of 7,776":       7_776 ** 4,
    "a key of 256 bits":                         2 ** 256,
}
print(f"{'':<43}{'10 a second':>20}")
for name, count in guesses.items():
    time = words(count / 10)
    print(f"{name:<43}{time if count < 2 ** 100 else 'never':>20}")
```

```bash
python3 how_long.py
```

```text [আউটপুট]
                                                    10 a second
a word from the list of 10,000 usual ones            17 minutes
a name and a year (5,000 names, 60 years)               8 hours
8 random small letters                                662 years
4 random words from a list of 7,776            11,593,602 years
a key of 256 bits                                         never
```

`rina2024` টেকে কয়েক ঘণ্টা, আর বাস্তবে আরও কম, কারণ তারা রিনার নাম জানলে আগে সেটিই চেষ্টা করে। শেষ সারিটি অন্য জাতের: **চাবি**, password নয়। SSH-এ তাই password পুরো বন্ধ করে শুধু চাবি রাখা হয়:

```text [চালাবেন না]
# /etc/ssh/sshd_config
PasswordAuthentication no
PermitRootLogin no
```

এই দুটি লাইনের পরে এগারো হাজার চেষ্টা থাকবে, কিন্তু তাদের আর কোনো মানে থাকবে না। যেখানে চাবি চলে না (email, admin-এর পাতা), সেখানে লম্বা password আর **দ্বিতীয় প্রমাণ** (phone-এর সংখ্যা বা হাতের চাবি)।

## ধাপ চার: বারবার যে আসে

এবার তৃতীয় পাহারা। এক মিনিটে তিনবারের বেশি **নতুন** আলাপ খুললে সেই ঠিকানা কিছুক্ষণের জন্য বাদ:

```bash
cat > patience.nft <<'X'
table inet patience
delete table inet patience
table inet patience {
  set tired_of { type ipv4_addr; flags dynamic,timeout; timeout 10m; }
  set visits   { type ipv4_addr; flags dynamic,timeout; timeout 1m; }
  chain in {
    type filter hook input priority filter; policy accept;
    ip saddr @tired_of drop
    tcp dport 2222 ct state new update @visits { ip saddr limit rate over 3/minute burst 3 packets } add @tired_of { ip saddr } drop
  }
}
X
on web nft -f patience.nft
for i in 1 2 3 4 5 6; do echo "stranger, try $i: $(login stranger guess$i)"; done
echo "Rina: $(login home seven-cups-of-tea)"
on web nft list set inet patience tired_of | grep -o "192[0-9.]*"
```

```text [আউটপুট]
stranger, try 1: no
stranger, try 2: no
stranger, try 3: no
stranger, try 4: no answer
stranger, try 5: no answer
stranger, try 6: no answer
Rina: welcome, Rina
192.0.2.200
```

তিনটি "no" (ভুল password), তারপর আর উত্তরই নেই। `visits` গুনছে কে মিনিটে কতবার আসে, আর সীমা পেরোলেই ঠিকানা যায় `tired_of`-এ, দশ মিনিটের জন্য, তারপর নিজে থেকে মোছে। রিনা অন্য ঠিকানা থেকে দিব্যি ঢুকছেন।

চেনা program **fail2ban** একই কাজ করে খাতা পড়ে: নতুন আলাপ নয়, গোনে **ব্যর্থ** চেষ্টা। সেটি ন্যায্য, কারণ রিনা দিনে দশবার ঠিকঠাক ঢুকলে দোষ নেই।

::: warning কাকে আটকাচ্ছেন?
একটি ঠিকানা মানে একজন মানুষ নয়। [NAT-এর](./nat) পেছনে পুরো একটি অফিস, আর mobile কোম্পানির CGNAT-এর পেছনে হাজার মানুষ এক ঠিকানায়। আপনার নিজের অফিসের একজন তিনবার ভুল করলে **সবাই** আটকাবেন, আপনিসহ। তাই নিজের চেনা ঠিকানাগুলো আলাদা তালিকায় আগে `accept` করুন, আর নিষেধের মেয়াদ রাখুন মিনিটে, চিরকাল নয়।
:::

উল্টো দিকটিও মনে রাখুন: বড় আক্রমণে হাজার যন্ত্র প্রত্যেকে দুবার করে চেষ্টা করে। কেউ সীমা পেরোয় না। তাই এটি ভিড় কমায়, তালার কাজ করে না।

## ধাপ এক-এ ফেরা: দরজাটিই সরানো

সবচেয়ে ভালো প্রশ্নটি শেষের জন্য রেখেছি। Login-এর দরজা সারা পৃথিবীর জন্য খোলা **কেন**? দরকার তো শুধু রিনা আর রাফির।

```bash
on web nft -f - <<'X'
table inet patience
delete table inet patience
table inet door {
  chain in {
    type filter hook input priority filter; policy accept;
    tcp dport 2222 ip saddr != 192.0.2.50 drop
  }
}
X
login stranger seven-cups-of-tea; login home seven-cups-of-tea
on stranger nmap -Pn -n -p 2222 198.51.100.80 | grep 2222
```

```text [আউটপুট]
no answer
welcome, Rina
2222/tcp filtered EtherNetIP-1
```

এখন অচেনা লোকটির হাতে **ঠিক password** থাকলেও লাভ নেই, আর বাইরে থেকে দরজাটি আছে বলেই মনে হয় না (`filtered`)। খাতা চুপচাপ, আর চুপচাপ খাতায় একটি অদ্ভুত লাইন চোখে পড়ে। রিনার বাসার ঠিকানা কিন্তু মাঝে মাঝে বদলায়। তার ভদ্র সমাধান, ঠিকানা নয় চাবি দেখে দরজা খোলা, [অধ্যায় ৫৪-এর](./vpn) VPN।

## রহস্যের সমাধান: তিনটা চৌদ্দ মিনিট

রাত তিনটায় রিনা ঘুমাচ্ছিলেন। খাতায় ওই ঠিকানার আগে তিনটি ব্যর্থ চেষ্টা, চতুর্থটি সফল, password `rina2024`। তুহিন আর রাফি যা করলেন, ক্রমে:

১. **যন্ত্রটি আলাদা করা, বন্ধ করা নয়।** Network থেকে খুলে নেওয়া। বন্ধ করলে memory-র প্রমাণ যায়।

২. **চাবি বদল, অন্য যন্ত্র থেকে।** ওই server-এ যা যা লেখা ছিল, database-এর password, API-র চাবি, সব ধরে নেওয়া হলো চুরি গেছে।

৩. **নতুন করে বসানো।** "Virus মুছে" চালিয়ে যাওয়া নয়। কেউ একবার ভেতরে এলে কোথায় কী রেখে গেছে, কখনো নিশ্চিত হওয়া যায় না।

৪. **খাতা অন্যখানে পাঠানো।** চোর ভেতরে এসে প্রথমেই খাতা মোছে। তাই লেখা হওয়ামাত্র নকল যাক আলাদা যন্ত্রে, যেখানে এই server শুধু লিখতে পারে, মুছতে পারে না।

## বলুন তো, কী হবে?

১. রাফি login-এর port ২২২২ থেকে ৪৭৩৮১ করলেন। খাতা প্রায় চুপ হয়ে গেল। নিরাপদ হলেন?

::: details উত্তর
শব্দ কমল, নিরাপত্তা প্রায় একই। যে শুধু চেনা দরজায় টোকা দেয় সে আর আসবে না, যে আপনাকে খুঁজছে সে কয়েক মিনিটে সব port দেখে ফেলবে। চুপচাপ খাতার নিজের দাম আছে, কিন্তু একে তালা ভাববেন না।
:::

২. `patience.nft` বসানো, আর রিনার অফিসে চল্লিশজন, এক ঠিকানা। সকাল নটায় সবাই একসাথে ঢুকতে গেলেন।

::: details উত্তর
প্রথম তিনজনের পরে সবাই বাদ, দশ মিনিট। কোনো আক্রমণ নেই, শুধু সকাল নটা। সীমা বসানোর আগে নিজের সবচেয়ে ব্যস্ত মিনিটটি মাপুন, আর সীমা রাখুন তার বেশ উপরে।
:::

## সাধারণ ভুল

১. **ব্যর্থ চেষ্টার সংখ্যা দেখে ভয় পাওয়া, সফলের তালিকা না দেখা।** বিপদ থাকে সফলের তালিকায়।

২. **"কেউ তো ঠিকানা জানে না" ভেবে নতুন server ফাঁকা রেখে দেওয়া।** IPv4-এর সব ঠিকানা ঘুরে আসতে একটি ভালো যন্ত্রের এক ঘণ্টাও লাগে না।

৩. **Database, cache, admin-এর পাতা "দুই দিনের জন্য" `0.0.0.0`-তে।** সবচেয়ে বেশি তথ্য হারায় ভাঙা তালায় নয়, এই খোলা দরজায়।

## পাঁচ লাইনে সারাংশ

- Internet-এর প্রতিটি ঠিকানায় সারাক্ষণ টোকা পড়ে; সেটি বৃষ্টি, শত্রুতা নয়।
- আগে দরজা কমান, তারপর তালা, তারপর বারবার আসাদের থামান।
- `ss` ভেতর থেকে, `nmap` বাইরে থেকে; দুটির তফাতই firewall।
- খাতায় খুঁজুন "অনেক ব্যর্থ, তারপর সফল"।
- ঠিকানা মানে একজন মানুষ নয়: আটকানোর মেয়াদ ছোট, নিজের লোক আলাদা তালিকায়।

## নিজেকে যাচাই করুন

১. `nmap`-এ একটি port `closed`, আরেকটি `filtered`। বাইরের লোক কোনটি থেকে কী জানল?

::: details উত্তর
`closed`: যন্ত্রটি বেঁচে, উত্তর দিয়েছে "এখানে কেউ নেই" (RST)। `filtered`: কোনো উত্তরই আসেনি, মাঝে একজন পাহারাদার আছেন। দুটি পাশাপাশি থাকলে সে জানল আপনার firewall ঠিক কোন port-গুলো পাহারা দেয়, মানে কোনগুলো আপনার কাছে দামি।
:::

২. Password আর চাবি, দুটিই তো গোপন লেখা। চাবি এত শক্ত কেন?

::: details উত্তর
তিন কারণে। এটি যন্ত্রের বানানো, তাই আন্দাজের তালিকায় নেই, আর এত লম্বা যে সব চেষ্টা করা অসম্ভব। এটি কখনো server-এ **পাঠানো হয় না**, শুধু প্রমাণ দেওয়া হয় যে আছে, তাই মাঝপথে বা নকল server-এ ধরা পড়ে না। আর এক জায়গার চাবি মানুষ দশ জায়গায় মুখস্থ বসান না।
:::

## হাতে-কলমে

`suspects.py` শুধু **একই ঠিকানার** ব্যর্থতা গোনে। চোর যদি তিনটি আলাদা ঠিকানা থেকে একই নামে চেষ্টা করে? খাতাটি নাম ধরে পড়ুন: কোনো নামে শেষ দশ মিনিটে তিন বা তার বেশি ঠিকানা থেকে ব্যর্থতা থাকলে, পরের সফলটি সন্দেহের।

::: details সমাধান
```python [by_name.py]
log = """03:01 failed   rina 192.0.2.201
03:04 failed   rina 192.0.2.202
03:07 failed   rina 192.0.2.203
03:09 accepted rina 192.0.2.204
09:00 failed   rafi 192.0.2.50
09:01 accepted rafi 192.0.2.50"""

def minutes(clock):
    return int(clock[:2]) * 60 + int(clock[3:])

seen = []
for line in log.splitlines():
    clock, result, name, address = line.split()
    if result == "failed":
        seen.append((minutes(clock), name, address))
        continue
    recent = {a for t, n, a in seen if n == name and minutes(clock) - t <= 10}
    print(f"{clock} {name} from {address}: {'LOOK, ' if len(recent) >= 3 else 'fine, '}{len(recent)} address(es) failed just before")
```

```bash
python3 by_name.py
```

```text [আউটপুট]
03:09 rina from 192.0.2.204: LOOK, 3 address(es) failed just before
09:01 rafi from 192.0.2.50: fine, 1 address(es) failed just before
```

ঠিকানা ধরে দেখলে চারটিই নির্দোষ, কেউ দুবারও আসেনি। নাম ধরে দেখলে ছবিটি স্পষ্ট। একই খাতা, আরেকটি প্রশ্ন। তদন্তের অর্ধেক কাজ হলো কোন কলাম ধরে সাজাবেন, সেটি ঠিক করা।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চারটি ধাপ কোন ক্রমে, আর কেন ওই ক্রমে?
- খাতার কোন ছাঁচটি দেখলে তখনই উঠবেন?
- এক ঠিকানা আটকে দিলে কারা কারা আটকাতে পারেন?
- দখল হওয়া server "পরিষ্কার" করে চালানো কেন ভুল?

---

**পরের অধ্যায়:** [DDoS: হাজার ভুয়া ক্রেতা](./ddos)
