# ৫৬. Zero trust: ভেতরে থাকাই পরিচয় নয়

> **এই অধ্যায় শেষে পারবেন:** "ভেতরের network মানেই নিরাপদ" ধারণাটি কোথায় ভাঙে তা দেখাতে, দুই পাশের পরিচয় যাচাই (mTLS) নিজে বসাতে, আর একটি ছোট প্রতিষ্ঠান কোন ক্রমে এই পথে এগোবে তা বলতে।
>
> **আগে জানা দরকার:** [Certificate](./certificates), [DMZ](./dmz), [VPN](./vpn-remote)

## ঘটনাটি: সব পাহারা ঠিক, তবু বেতনের পাতা

এই Part-এর সব কাজ রাফি করেছেন। Firewall, উঠান, VPN, switch-এর পাহারা। তারপর একদিন ভোলা কাকা রান্নাঘরের কম্পিউটারে order দেখতে গিয়ে ঠিকানার শেষে `orders`-এর জায়গায় ভুল করে `salaries` চাপলেন। খুলে গেল। সবার বেতন।

তিনি নিজে এসে রিনাকে বললেন, লজ্জায় লাল। কোনো চুরি হয়নি। কিন্তু রিনা ভাবলেন, ভোলা কাকা ভুল করে পারলে, রান্নাঘরের কম্পিউটারে একটি virus **ইচ্ছে করে** পারত।

রাফি বললেন, "কিন্তু ওটা তো ভেতরের পাতা! বাইরে থেকে কেউ পারবে না।"

তুহিন বললেন, "ঠিক এই বাক্যটাই সমস্যা।"

## সহজ উপমা: দুর্গ আর হোটেল

**দুর্গ:** চারদিকে পরিখা, একটি ফটক, ফটকে কড়া পাহারা। ভেতরে ঢুকলে সব দরজা খোলা, কারণ "ভেতরে তো আমরাই"। কেউ একবার ফটক পেরোলে, বা পাঁচিলের ভেতর থেকেই কেউ খারাপ হলে, শেষ।

**হোটেল:** সদর দরজা প্রায় খোলা। যে কেউ লবিতে আসেন। কিন্তু **প্রতিটি ঘরের** দরজায় তালা, আর আপনার card শুধু আপনার ঘর খোলে, শুধু আপনার থাকার কয়দিন। কর্মচারীর card ঘর পরিষ্কারের সময়টুকুতে। কে কখন কোন দরজা খুলেছেন, খাতায় থাকে।

দুর্গের প্রশ্ন, "তুমি কোথায় দাঁড়িয়ে?" হোটেলের প্রশ্ন, "তুমি কে, আর এই দরজাটি কি তোমার?" দ্বিতীয় ভাবনাটির নাম **zero trust**। শূন্য বিশ্বাস মানে কাউকে সন্দেহ করা নয়, মানে হলো **জায়গা দেখে** বিশ্বাস না করা। তিনটি কথা:

১. প্রতিটি চাওয়ায় পরিচয় যাচাই, একবার নয়, প্রতিবার।

২. যতটুকু কাজে লাগে, ঠিক ততটুকু অধিকার।

৩. ধরে নেওয়া যে ভেতরে কেউ একজন আছেই, আর সেই মতো দেয়াল তোলা।

## ল্যাবে: দুর্গের পাতা

কর্মীদের পাতা দুটি: `/orders` আর `/salaries`। প্রথমে রাফির নিয়ম, দুর্গের মতো: দোকানের ঠিকানা (`203.0.113.10`) থেকে এলে ভেতরের মানুষ:

```text [castle.conf]
pid /run/nginx/front.pid;
events {}
http {
  server {
    listen 443 ssl;
    ssl_certificate /etc/certs/site.crt;
    ssl_certificate_key /etc/certs/site.key;
    root /srv/staff; default_type text/plain;
    allow 203.0.113.10; deny all;
  }
}
```

```bash
lab badges
front castle.conf
echo "Rina at home:   $(visit home - /salaries)"
echo "the kitchen:    $(visit kitchen - /salaries)"
```

```text [আউটপুট]
the shop, with the staff pages (/orders and /salaries) in /srv/staff on web. Nothing guards them yet, and nothing runs.
Rina at home:   403 Forbidden  403
the kitchen:    salaries: Mitu 22000, Bhola 25000 200
```

(`visit <কোথা থেকে> <কোন card> <পাতা>` আমাদের সাহায্যকারী; `-` মানে কোনো card নেই, শেষে HTTP-র সংখ্যা।) দুটি উত্তরই ভুল। রিনা, যাঁর এই পাতা **দেখা উচিত**, বাসা থেকে `403`। রান্নাঘর, যার উচিত নয়, দেখছে। কারণ প্রশ্নটিই ভুল ছিল: কোথায়, কে নয়।

## হোটেলের card: দুই পাশের পরিচয়

[TLS-এ](./certificates) এত দিন পরিচয় দেখিয়েছে শুধু server। নিয়মটি আসলে দুই দিকেই চলে: server বলতে পারে, "এবার **আপনার** certificate দেখান।" এর নাম **mutual TLS**, mTLS।

দোকানের নিজের একটি ছোট স্বাক্ষরকারী আছে (`staff.crt`)। `badge` command-টি তার সই দিয়ে card বানায়, গায়ে নাম আর দল:

```bash
badge mitu office
badge bhola kitchen
openssl x509 -in /etc/certs/bhola.crt -noout -subject -issuer
```

```text [আউটপুট]
subject=O=kitchen, CN=bhola
issuer=CN=Rina Cafe Staff
```

Server-এর নতুন নিয়ম:

```text [hotel.conf]
pid /run/nginx/front.pid;
events {}
http {
  map $ssl_client_s_dn $team {
    default     nobody;
    ~O=office   office;
    ~O=kitchen  kitchen;
  }
  log_format doors '$status $uri $ssl_client_s_dn';
  server {
    listen 443 ssl;
    ssl_certificate /etc/certs/site.crt;
    ssl_certificate_key /etc/certs/site.key;
    ssl_client_certificate /etc/certs/staff.crt;
    ssl_verify_client on;
    access_log /var/log/nginx/doors.log doors;
    root /srv/staff; default_type text/plain;
    location = /salaries {
      if ($team != office) { return 403; }
    }
  }
}
```

`ssl_client_certificate` বলছে কার সই মানব, `ssl_verify_client on` বলছে card ছাড়া কেউ নয়। `map` card-এর গায়ের লেখা থেকে দল বের করে। আর ঠিকানা দেখার লাইনটি **নেই**।

```bash
front hotel.conf
echo "the kitchen, no badge:       $(visit kitchen - /salaries)"
echo "the kitchen, Bhola's badge:  $(visit kitchen bhola /orders)"
echo "the kitchen, Bhola's badge:  $(visit kitchen bhola /salaries)"
echo "the counter, Mitu's badge:   $(visit counter mitu /salaries)"
echo "Mitu's badge, from home:     $(visit home mitu /salaries)"
```

```text [আউটপুট]
the kitchen, no badge:       No required SSL certificate was sent  400
the kitchen, Bhola's badge:  today: 214 orders 200
the kitchen, Bhola's badge:  403 Forbidden  403
the counter, Mitu's badge:   salaries: Mitu 22000, Bhola 25000 200
Mitu's badge, from home:     salaries: Mitu 22000, Bhola 25000 200
```

ধীরে পড়ুন, পুরো অধ্যায়টি এই পাঁচ লাইনে:

- Card ছাড়া দোকানের ভেতর থেকেও কিছু নেই।
- ভোলা কাকা তাঁর order পান, বেতনের পাতা পান না, ভুল চাপলেও।
- মিতু পান, দোকান থেকে।
- মিতু পান বাসা থেকেও, একই card-এ, **VPN ছাড়া**। জায়গা আর প্রশ্নই নয়।

আর খাতায় এখন ঠিকানা নয়, নাম:

```bash
tail -n 3 /var/log/nginx/doors.log
```

```text [আউটপুট]
403 /salaries CN=bhola,O=kitchen
200 /salaries CN=mitu,O=office
200 /salaries CN=mitu,O=office
```

[NAT-এর](./nat) পেছনে চল্লিশজনের এক ঠিকানা আর কোনো ধাঁধা নয়। কে কোন দরজায় গিয়েছিলেন, সরাসরি লেখা।

## Card হারালে, card পুরোনো হলে

Certificate-এর একটি দুর্বলতা [আগেই দেখেছি](./certificates): সই একবার হয়ে গেলে ফেরত নেওয়া কঠিন। তাই হোটেলের মতো, **অল্প দিনের** card:

```bash
badge oldhand office -1
echo "a badge that ended yesterday: $(visit counter oldhand /orders)"
```

```text [আউটপুট]
a badge that ended yesterday: The SSL certificate error  400
```

বড় জায়গায় card বাঁচে কয়েক ঘণ্টা, আর যন্ত্র নিজেই নতুনটি আনে। চুরি গেলে বিকেলের মধ্যে অকেজো। তাতে "বাতিলের তালিকা" সবার কাছে পৌঁছানোর চিন্তাও প্রায় থাকে না।

ঠিক এখনই আটকাতে চাইলে নাম ধরে আটকান। `map`-এ একটি লাইন উপরে:

```bash
sed 's#    default     nobody;#    ~CN=mitu    nobody;\n&#; s#location = /salaries {#if ($team = nobody) { return 403; }\n    &#' hotel.conf > lost.conf
front lost.conf
echo "Mitu's lost badge: $(visit home mitu /orders)"
echo "Bhola:             $(visit kitchen bhola /orders)"
```

```text [আউটপুট]
Mitu's lost badge: 403 Forbidden  403
Bhola:             today: 214 orders 200
```

## এটি কি সবাই এভাবে করে?

মানুষের জন্য browser-এ certificate বসানো ঝামেলার, তাই সাধারণত সামনে একজন **দারোয়ান-proxy** থাকেন: তিনি login করান (password আর দ্বিতীয় প্রমাণ), যন্ত্রটি অফিসের আর update করা কি না দেখেন, তারপর ভেতরের পাতাটি দেখান। ভেতরের পাতা নিজে internet-এ নেই। এই জিনিসের নাম পাবেন ZTNA বা identity-aware proxy।

যন্ত্রের সাথে যন্ত্রের কথায় কিন্তু mTLS-ই রাজা। Order-এর program বেতনের program-কে ডাকলে দুজনেই card দেখায়। Kubernetes-এর service mesh এই card বিলি আর বদল নিজে নিজে করে, program-গুলো টেরও পায় না। Kubernetes নিজে কীভাবে চলে, তা [অধ্যায় ৬০](./kubernetes-network)-এ।

## তাহলে firewall ফেলে দেব?

না। এটি সবচেয়ে চেনা ভুল বোঝা। ভাবুন হোটেলটি: ঘরে ঘরে তালা আছে বলে কেউ সদর দরজা খুলে ফেলে না।

| স্তর | কী থামায় | কী থামায় না |
|---|---|---|
| Firewall, ঘর ভাগ | যার আসারই কথা নয় তার চিঠি, scan, ভিড় | নিয়মমতো আসা খারাপ লোক |
| VPN, `https` | মাঝপথে পড়া, বদলানো | দুই মাথার কেউ খারাপ হলে |
| পরিচয় আর অধিকার | ভুল মানুষ, ভুল পাতা | চুরি যাওয়া card, মেয়াদ থাকতে |
| খাতা আর গুনতি | কিছুই না, কিন্তু **জানায়** | |

প্রতিটি স্তর আগেরটির ফাঁকের উপর বসে।

## রহস্যের সমাধান: ছোট দোকানের ক্রম

রিনা জিজ্ঞেস করলেন, "এত কিছু আমার লাগবে?" তুহিন ক্রমটি লিখে দিলেন, যেটির দাম কম আর লাভ বেশি, সেটি আগে:

১. **তালিকা:** কী কী যন্ত্র আর পাতা আছে, কার কোনটি দরকার। বেশির ভাগ চমক এখানেই।

২. **দ্বিতীয় প্রমাণ** (phone-এর সংখ্যা বা হাতের চাবি) email আর admin-এর পাতায়। একক হিসেবে সবচেয়ে বেশি চুরি এতে থামে।

৩. প্রতিটি ভেতরের পাতায় **নিজের login**, "ভেতরে আছে তাই খোলা" আর নয়। ভোলা কাকার ঘটনা এতেই শেষ।

৪. ঘর ভাগ: অতিথি, ক্যামেরা, টাকার যন্ত্র, server।

৫. কারও চাকরি শেষ হলে একটি জায়গা থেকে সব দরজা বন্ধ হওয়ার ব্যবস্থা।

৬. তারপর, দরকার হলে, card, proxy আর mesh।

## বলুন তো, কী হবে?

১. ভোলা কাকার card ও গোপন চাবির file মিতু নিজের কম্পিউটারে copy করলেন। Server কাকে দেখবে?

::: details উত্তর
ভোলা কাকাকে। Card প্রমাণ করে চাবিটি কার **নামে**, কার হাতে তা নয়। তাই চাবি এমন জায়গায় রাখা হয় যেখান থেকে copy বের করা যায় না (কম্পিউটারের TPM chip, phone-এর নিরাপদ অংশ, হাতের চাবি), আর সাথে মানুষটির আরেকটি প্রমাণ চাওয়া হয়।
:::

২. রাফি `ssl_verify_client on`-এর বদলে `optional` লিখলেন, আর `/orders`-এ কোনো শর্ত দিলেন না।

::: details উত্তর
`optional` মানে card থাকলে দেখব, না থাকলেও ঢুকতে দেব, বাকিটা তোমার নিয়ম। শর্ত না থাকায় `/orders` সবার জন্য খোলা, আর এবার internet থেকেও, কারণ ঠিকানার নিয়মটিও নেই। প্রতিটি পাতায় শর্ত না লিখে উপরে একটি "না", তারপর একটি একটি "হ্যাঁ"।
:::

## সাধারণ ভুল

১. **Zero trust কিনতে যাওয়া।** এটি একটি বাক্সের নাম নয়, একটি প্রশ্ন বদলানোর নাম। বাক্স সাহায্য করে, শুরুটা তালিকা দিয়ে।

২. **পরিচয় যাচাই করেই থেমে যাওয়া।** "ইনি সত্যিই ভোলা কাকা" আর "ভোলা কাকা বেতন দেখতে পারেন" দুটি আলাদা প্রশ্ন। প্রথমটি authentication, দ্বিতীয়টি authorization।

৩. **জরুরি দরজা না রাখা।** পরিচয়ের server মরলে কেউ কোথাও ঢুকতে পারবেন না, সারানোর লোকটিও না। একটি সিল করা খামে আলাদা একটি চাবি রাখুন, আর সেটি ব্যবহার হলেই যেন সবাই খবর পান।

## পাঁচ লাইনে সারাংশ

- "কোথায় দাঁড়িয়ে" পরিচয় নয়; ভেতরের কম্পিউটারও দখল হয়, মানুষও ভুল চাপেন।
- প্রতিটি চাওয়ায় দুটি প্রশ্ন: তুমি কে, আর এটি কি তোমার?
- mTLS-এ দুই পাশই card দেখায়; তাতে খাতায় ঠিকানার বদলে নাম ওঠে।
- Card অল্প দিনের হলে হারানোর ক্ষতিও অল্প।
- Firewall, VPN আর ঘর ভাগ থাকে; পরিচয় তাদের উপরে আরেক স্তর।

## নিজেকে যাচাই করুন

১. VPN আর zero trust কি একে অপরের বদলি?

::: details উত্তর
কাজ আলাদা। VPN একটি রাস্তা দেয়, আর ঢোকার পরে সাধারণত অনেক দরজার সামনে নিয়ে দাঁড় করায়। Zero trust প্রতিটি দরজায় প্রশ্ন করে, রাস্তা যেটিই হোক। VPN রেখেও পাতায় পাতায় পরিচয় চাওয়া যায়, আর সেটি শুরু করার সহজ পথ।
:::

২. `403` আর `400`, এই অধ্যায়ে কোনটি কখন এল?

::: details উত্তর
`400`: card নেই, বা মেয়াদ শেষ, মানে পরিচয়ই প্রমাণ হয়নি। `403`: পরিচয় ঠিক, কিন্তু এই দরজা তোমার নয়। খাতায় হঠাৎ অনেক `403` মানে কেউ নিজের card নিয়ে অন্যের দরজায় ঘুরছেন, সেটি দেখার মতো।
:::

## হাতে-কলমে

`policy.py` লিখুন: মানুষ, যন্ত্র আর পাতা নিয়ে হ্যাঁ বা না, **সাথে কারণ**। নিয়ম: দল মিলতে হবে, card-এর মেয়াদ থাকতে হবে, আর বেতনের পাতার জন্য যন্ত্রটি অফিসের হতে হবে। কোথা থেকে এলেন, সেটি যেন কোথাও না থাকে।

::: details সমাধান
```python [policy.py]
teams = {"/orders": {"office", "kitchen"}, "/salaries": {"office"}}
careful = {"/salaries"}                       # pages that also want a machine we look after

def decide(who, page):
    if who["days_left"] <= 0:
        return "no, the badge has ended"
    if who["team"] not in teams.get(page, set()):
        return f"no, {page} is not for the {who['team']}"
    if page in careful and not who["our_machine"]:
        return "no, not from an unknown machine"
    return "yes"

people = [
    ({"name": "Mitu, at the counter",   "team": "office",  "days_left": 12, "our_machine": True},  "/salaries"),
    ({"name": "Mitu, on her own phone", "team": "office",  "days_left": 12, "our_machine": False}, "/salaries"),
    ({"name": "Mitu, on her own phone", "team": "office",  "days_left": 12, "our_machine": False}, "/orders"),
    ({"name": "Bhola, in the kitchen",  "team": "kitchen", "days_left": 3,  "our_machine": True},  "/salaries"),
    ({"name": "somebody who left",      "team": "office",  "days_left": 0,  "our_machine": True},  "/orders"),
]
for who, page in people:
    print(f"{who['name']:<23} {page:<10} {decide(who, page)}")
```

```bash
python3 policy.py
```

```text [আউটপুট]
Mitu, at the counter    /salaries  yes
Mitu, on her own phone  /salaries  no, not from an unknown machine
Mitu, on her own phone  /orders    yes
Bhola, in the kitchen   /salaries  no, /salaries is not for the kitchen
somebody who left       /orders    no, the badge has ended
```

`teams.get(page, set())` অংশটি খেয়াল করুন: তালিকায় নেই এমন পাতার জন্য কেউই অনুমতি পান না। নতুন পাতা বানিয়ে নিয়ম লিখতে ভুলে গেলে সেটি **বন্ধ** থাকে। [অধ্যায় ৪৮-এর](./acls) সেই কথাটিই, শেষে "না"।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দুর্গ আর হোটেল: প্রত্যেকে কোন প্রশ্নটি করে?
- mTLS সাধারণ TLS-এ কী যোগ করে?
- অল্প দিনের card কেন বাতিলের তালিকার চেয়ে ভালো?
- ছোট দোকান কোন তিনটি কাজ আগে করবে?

---

**পরের অধ্যায়:** [Part 7 রিভিশন: ছয়টি ভাঙা পাহারা](./part7-review)
