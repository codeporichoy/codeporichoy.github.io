# ২৩. DNS: নাম থেকে ঠিকানা, কে কাকে জিজ্ঞেস করে

> **এই অধ্যায় শেষে পারবেন:** একটি নামের উত্তর কোন চার হাত ঘুরে আসে তা নিজে হেঁটে দেখাতে, `dig`-এর প্রতিটি লাইন পড়তে, আর "record বদলেছি, কিছুই হয় না" রোগের কারণ দুই মিনিটে ধরতে।
>
> **আগে জানা দরকার:** [একটি click-এর যাত্রা](./one-click), [UDP](./udp)

## ঘটনাটি: সবুজ টিক, পুরোনো website

রিনা website-এর hosting বদলালেন। নতুন কোম্পানি সস্তা, আর তাদের server দ্রুত। রাফি নতুন কোম্পানির control panel-এ ঢুকে `rinacafe.example`-এর ঠিকানার ঘরে নতুন server-এর ঠিকানা লিখলেন, **Save** চাপলেন, পাশে সবুজ টিক এল।

দুই দিন পরেও ক্রেতারা পুরোনো website দেখছেন।

রাফি আবার লিখলেন, আবার Save। আবার সবুজ টিক। নতুন কোম্পানির support লিখল, "আমাদের দিকে সব ঠিক আছে, DNS ছড়াতে ৪৮ ঘণ্টা লাগে, অপেক্ষা করুন।" পুরোনো কোম্পানি বলল, "আপনি তো আর আমাদের গ্রাহক নন।" ৪৮ ঘণ্টা গেল, ৭২ ঘণ্টাও গেল।

তুহিন ফোনে একটিমাত্র প্রশ্ন করলেন: "যে খাতায় লিখেছ, সেই খাতাটি কি কেউ **পড়ে**?"

রাফি প্রশ্নটি বুঝলেন না। এই অধ্যায় শেষে আপনি বুঝবেন, আর সেটিই পুরো রহস্য।

## সহজ উপমা: অচেনা গ্রামে একজনকে খোঁজা

আপনি একজনকে খুঁজছেন: করিম, উত্তরপাড়া, শিবপুর। গোটা দেশের সব মানুষের ঠিকানা লেখা কোনো একটি খাতা নেই। থাকলে সেটি প্রতি মিনিটে বদলাত, আর কেউ সামলাতে পারত না। তাই আপনি হাঁটেন:

1. বাসস্ট্যান্ডে: "শিবপুর কোন দিকে?" উত্তর: "আমি করিমকে চিনি না, তবে শিবপুরের কথা জানেন ওই দোকানের চাচা।"
2. দোকানের চাচা: "উত্তরপাড়ার সব খবর রাখেন মেম্বার সাহেব। ওই যে তাঁর বাড়ি।"
3. মেম্বার সাহেব: "করিম? ডান দিকের তিন নম্বর বাড়ি।"

খেয়াল করুন, প্রথম দুজন উত্তর দেননি, কিন্তু কাজের কথা বলেছেন: **এরপর কাকে জিজ্ঞেস করতে হবে**। কেউ সব জানেন না, প্রত্যেকে জানেন পরের জন কে। পুরো পৃথিবীর নাম এভাবেই চলে, আর এর নাম **DNS** (Domain Name System)।

নাম পড়তে হয় উল্টো দিক থেকে। `rinacafe.example`-এর শেষে আসলে একটি অদৃশ্য ডট আছে: `rinacafe.example.`। সেই ডটটি সবার ওপরের খাতা, নাম **root**। তারপর `example` (আসল জীবনে `com`, `org`, `bd`), একে বলে **TLD**, top-level domain। তারপর `rinacafe`, যেটি রিনার কেনা।

```mermaid
flowchart TB
    A["laptop: rinacafe.example কোথায়?"] --> B["resolver (ISP-র, বা 1.1.1.1, 8.8.8.8)"]
    B -->|১| C["root: example-এর খাতা রাখেন tld"]
    B -->|২| D["tld: rinacafe-এর খাতা রাখেন ns1"]
    B -->|৩| E["ns1: ঠিকানা এই যে"]
    E --> B
    B --> A
```

ছবিতে দুই ধরনের চরিত্র, গুলিয়ে ফেলবেন না:

- **Resolver** হাঁটে। সে নিজে কোনো নামের মালিক নয়, আপনার হয়ে দৌড়াদৌড়ি করে আর যা শোনে কিছুক্ষণ মনে রাখে। আপনার `/etc/resolv.conf`-এ যার ঠিকানা লেখা, সে-ই এটি।
- **Authoritative server** খাতা রাখে। Root, tld, ns1 তিনজনই এই দলের। এরা কারও হয়ে হাঁটে না, শুধু নিজের খাতাটুকু থেকে বলে।

## ল্যাবে: আসল চার হাত

এতদিন আমাদের ল্যাবে একজনই সব নাম মুখস্থ রাখত। এবার আসল জগতের মতো করি:

```bash
lab names
```

```text [আউটপুট]
the shop as before, and in the data centre:
  dns      198.51.100.53   the provider's resolver. It knows nothing by heart, except where the root is
  root     198.51.100.4    knows who keeps .example
  tld      198.51.100.5    knows who keeps rinacafe.example
  oldhost  198.51.100.6    name server of the old hosting company
  newhost  198.51.100.7    name server of the new hosting company
  web      198.51.100.80   the old web server
  newweb   198.51.100.90   the new web server
```

একটি প্রশ্ন করি, এবার `+short` ছাড়া, পুরো উত্তর:

```bash
on laptop dig rinacafe.example
```

```text [নমুনা আউটপুট]
; <<>> DiG 9.20.30-1~deb13u1-Debian <<>> rinacafe.example
;; global options: +cmd
;; Got answer:
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 36017
;; flags: qr rd ra; QUERY: 1, ANSWER: 1, AUTHORITY: 0, ADDITIONAL: 1

;; OPT PSEUDOSECTION:
; EDNS: version: 0, flags:; udp: 1232
;; QUESTION SECTION:
;rinacafe.example.                IN        A

;; ANSWER SECTION:
rinacafe.example.        86400        IN        A        198.51.100.80

;; Query time: 253 msec
;; SERVER: 198.51.100.53#53(198.51.100.53) (UDP)
;; WHEN: Wed Dec 30 11:27:38 UTC 2026
;; MSG SIZE  rcvd: 61
```

অনেক লেখা, কিন্তু কাজের জায়গা পাঁচটি:

- `status: NOERROR`: প্রশ্নের উত্তর হয়েছে। এখানে `NXDOMAIN` থাকলে মানে "এমন নাম নেই", আর `SERVFAIL` মানে "আমি খুঁজতে গিয়ে ব্যর্থ হয়েছি"। দুটির তফাত অনেক: প্রথমটি একটি **উত্তর**, দ্বিতীয়টি উত্তরের অভাব।
- `flags: qr rd ra`: `qr` মানে এটি উত্তর (query নয়, response)। `rd` মানে আমরা বলেছি "দরকার হলে আমার হয়ে হাঁটুন" (recursion desired)। `ra` মানে সে বলছে "হ্যাঁ, আমি হাঁটতে রাজি" (recursion available)।
- `QUESTION SECTION`: আমরা কী জিজ্ঞেস করেছি। `A` মানে IPv4 ঠিকানা চাই। `IN` মানে internet, এটি সব সময় এমনই থাকে।
- `ANSWER SECTION`: উত্তর। মাঝের সংখ্যাটি (`86400`) হলো কত সেকেন্ড এটি মনে রাখা যাবে। [পরের অধ্যায়](./dns-ttl) পুরোটাই এই একটি সংখ্যা নিয়ে।
- `Query time` আর `SERVER`: কত সময় লাগল, আর **কে** উত্তর দিল। তদন্তে শেষেরটি সবচেয়ে বেশি ভোলা হয়।

সময়টি দেখুন, সিকি সেকেন্ডের কাছাকাছি। অথচ resolver মাত্র ২০ মিলিসেকেন্ড দূরে। বাকি সময় সে কোথায় ছিল?

## Resolver-এর পেছনে হাঁটি

তাকে সব ভুলিয়ে দিয়ে (`forget`) তার তারে কান পাতি:

```bash
forget
timed dns eth0 "udp port 53" on laptop dig +short rinacafe.example | cut -c1-110
```

```text [নমুনা আউটপুট]
198.51.100.80
--- dns:eth0 ---
00.000  router.41195 > 198.51.100.53.53: 39908+ [1au] A? rinacafe.example. (57)
00.000  198.51.100.53.25359 > root.53: 64298% [1au] NS? . (28)
00.030  root.53 > 198.51.100.53.25359: 64298*- 1/0/2 NS a.root-servers.net. (75)
00.030  198.51.100.53.16234 > root.53: 37963% [1au] A? rinacafe.example. (45)
00.060  root.53 > 198.51.100.53.16234: 37963- 0/1/2 (81)
00.060  198.51.100.53.5821 > tld.53: 59625% [1au] A? rinacafe.example. (45)
00.090  tld.53 > 198.51.100.53.5821: 59625- 0/1/2 (87)
00.090  198.51.100.53.24012 > oldhost.53: 4192% [1au] A? rinacafe.example. (45)
00.120  oldhost.53 > 198.51.100.53.24012: 4192*- 1/1/1 A 198.51.100.80 (87)
00.121  198.51.100.53.53 > router.41195: 39908 1/0/1 A 198.51.100.80 (61)
```

(এখানে `router` মানে আমাদের দোকান, `laptop`-এর প্রশ্ন NAT হয়ে ওই ঠিকানায় এসেছে। `198.51.100.53` হলো resolver নিজে।) প্রথম লাইনে দোকান থেকে প্রশ্ন ঢুকল। শেষ লাইনে উত্তর গেল। দ্বিতীয় লাইনটি একটু ভূমিকা: সদ্য স্মৃতি হারানো resolver root-কে `NS? .` জিজ্ঞেস করে মিলিয়ে নিচ্ছে root-এর খাতা এখনও তাঁর কাছেই কি না। তারপর সে একে একে root, tld আর oldhost-এর দরজায় গেছে, আর তিনজনকেই **হুবহু একই প্রশ্ন** করেছে: `A? rinacafe.example.`। প্রথম দুজনের জবাবে `0/1/2`, মানে উত্তর শূন্য, তবে "অমুকের কাছে যান" আছে একটি। শেষজনের `1/1/1`, এবার উত্তর এক। প্রতিটি যাওয়া-আসায় ৩০ মিলিসেকেন্ড, আর সেগুলোর যোগফলেই প্রথম প্রশ্নটি এত ধীর।

(আসল resolver-রা আজকাল root-কে পুরো নামটি বলে না, শুধু "example-এর খাতা কার কাছে?" জিজ্ঞেস করে, যেন অকারণে কেউ জানতে না পারে আপনি কোথায় যাচ্ছেন। এর নাম QNAME minimisation। সহজে দেখার জন্য ল্যাবে আমরা সেটি বন্ধ রেখেছি।)

এবার resolver-এর কাজটি নিজে হাতে করি। `@` দিয়ে বলা যায় কাকে জিজ্ঞেস করব, আর `+norecurse` মানে "আমার হয়ে হাঁটতে হবে না, আপনি যা জানেন তা-ই বলুন":

```bash
on laptop dig @198.51.100.4 +norecurse +noall +comments +answer +authority +additional rinacafe.example | grep -vE "^$|OPT|EDNS|Got"
```

```text [নমুনা আউটপুট]
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 36781
;; flags: qr; QUERY: 1, ANSWER: 0, AUTHORITY: 1, ADDITIONAL: 2
;; AUTHORITY SECTION:
example.                86400        IN        NS        a.nic.example.
;; ADDITIONAL SECTION:
a.nic.example.                86400        IN        A        198.51.100.5
```

বাসস্ট্যান্ডের লোকটি। `ANSWER: 0`, মানে উত্তর নেই। কিন্তু `AUTHORITY SECTION`-এ বলছেন, "`example.`-এর খাতা রাখেন `a.nic.example`"। NS মানে name server, খাতা যাঁর হাতে। আর `ADDITIONAL SECTION`-এ তাঁর ঠিকানাটিও দিয়ে দিয়েছেন।

শেষেরটি ছোট কিন্তু জরুরি। ভাবুন, খাতা-রাখিয়ের নাম `a.nic.example`। তাঁর ঠিকানা জানতে গেলে `example`-এর খাতা লাগবে, যে খাতা তাঁর কাছেই! চাবি ঘরের ভেতরে রেখে তালা দেওয়ার মতো। তাই ওপরের জন ঠিকানাটি সাথে লিখে দেন। একে বলে **glue**, আঠা।

পরের দুজন:

```bash
echo "== tld"
on laptop dig @198.51.100.5 +norecurse +noall +answer +authority +additional rinacafe.example
echo "== oldhost"
on laptop dig @198.51.100.6 +norecurse +noall +comments +answer rinacafe.example | grep -E "flags: qr|IN"
```

```text [আউটপুট]
== tld
rinacafe.example.        3600        IN        NS        ns1.oldhost.example.
ns1.oldhost.example.        3600        IN        A        198.51.100.6
== oldhost
;; flags: qr aa; QUERY: 1, ANSWER: 1, AUTHORITY: 1, ADDITIONAL: 1
rinacafe.example.        86400        IN        A        198.51.100.80
```

Tld-ও একই কায়দায় পাঠিয়ে দিলেন `ns1.oldhost.example`-এর কাছে। আর oldhost প্রথমবারের মতো সত্যিকারের উত্তর দিলেন। তাঁর `flags`-এ একটি নতুন অক্ষর-জোড়া আছে: `aa`, **authoritative answer**। মানে "শোনা কথা নয়, খাতাটি আমার হাতে"। Resolver-এর উত্তরে এটি ছিল না, কারণ সে যা বলে সব শোনা কথা।

তিনজনকে এক কমান্ডেই হাঁটানো যায়:

```bash
on laptop dig +trace +nodnssec rinacafe.example | grep -vE "^$|^;.*(DiG|options)"
```

```text [নমুনা আউটপুট]
.                        86399        IN        NS        a.root-servers.net.
;; Received 75 bytes from 198.51.100.53#53(198.51.100.53) in 20 ms
example.                86400        IN        NS        a.nic.example.
;; Received 81 bytes from 198.51.100.4#53(a.root-servers.net) in 50 ms
rinacafe.example.        3600        IN        NS        ns1.oldhost.example.
;; Received 87 bytes from 198.51.100.5#53(a.nic.example) in 51 ms
rinacafe.example.        86400        IN        A        198.51.100.80
rinacafe.example.        86400        IN        NS        ns1.oldhost.example.
;; Received 87 bytes from 198.51.100.6#53(ns1.oldhost.example) in 50 ms
```

`+trace` এই অধ্যায়ের সবচেয়ে দামি অস্ত্র। এখানে `dig` resolver-এর স্মৃতি পাশ কাটিয়ে নিজে root থেকে হাঁটে, আর প্রতিটি `Received ... from` লাইনে বলে কে তাকে কোথায় পাঠাল। তাই এটি দেখায় **এই মুহূর্তে আসল খাতায় কী আছে**, কেউ কী মনে রেখেছে তা নয়।

## রহস্যের সমাধান: যে খাতা কেউ পড়ে না

রাফির কাজটি হুবহু করি। তিনি নতুন কোম্পানির খাতায় (`newhost`) ঠিকানা বদলেছেন:

```bash
sed -i 's/^@      A      .*/@      A      198.51.100.90/' /etc/names/newhost.zone
publish newhost
echo "the new company says: $(on laptop dig @198.51.100.7 +short rinacafe.example)"
echo "the old company says: $(on laptop dig @198.51.100.6 +short rinacafe.example)"
echo "a customer hears:     $(on laptop dig +short rinacafe.example)"
```

```text [আউটপুট]
the new company says: 198.51.100.90
the old company says: 198.51.100.80
a customer hears:     198.51.100.80
```

সবুজ টিক মিথ্যা ছিল না। নতুন কোম্পানির খাতায় ঠিকানা সত্যিই `198.51.100.90`। কিন্তু ক্রেতা শুনছেন পুরোনোটি। কেন, তা `+trace`-এর তৃতীয় ধাপেই লেখা ছিল। আলাদা করে দেখি:

```bash
on laptop dig @198.51.100.5 +norecurse +noall +authority rinacafe.example
```

```text [আউটপুট]
rinacafe.example.        3600        IN        NS        ns1.oldhost.example.
```

`example`-এর খাতা এখনও বলছে, "রিনার খবর রাখেন `ns1.oldhost`"। তাই পৃথিবীর কোনো resolver নতুন কোম্পানির দরজায় যায়ই না। রাফি এমন একটি খাতায় যত্ন করে লিখছিলেন, যার পাতা কেউ ওল্টায় না। ৪৮ ঘণ্টা নয়, ৪৮ বছরেও কিছু হতো না।

সারাতে হবে এক ধাপ ওপরে, tld-র খাতায়। রিনা নিজে সেখানে লিখতে পারেন না। যেখান থেকে নামটি কিনেছেন (**registrar**), তাদের panel-এ "Nameservers" নামের ঘর থাকে। সেখানে লিখলে তারা tld-র খাতা বদলে দেয়:

```bash
sed -i 's/^rinacafe .*/rinacafe      NS   ns1.newhost/' /etc/names/tld.zone
publish tld
forget
on laptop dig +trace +nodnssec rinacafe.example | grep -E "Received|IN.A"
on laptop curl -s https://rinacafe.example/
```

```text [নমুনা আউটপুট]
;; Received 75 bytes from 198.51.100.53#53(198.51.100.53) in 81 ms
;; Received 81 bytes from 198.51.100.4#53(a.root-servers.net) in 50 ms
;; Received 87 bytes from 198.51.100.5#53(a.nic.example) in 50 ms
rinacafe.example.        86400        IN        A        198.51.100.90
;; Received 87 bytes from 198.51.100.7#53(ns1.newhost.example) in 50 ms
<h1>Rina Cafe, new server</h1>
```

তৃতীয় ধাপ এবার গেল `ns1.newhost`-এ, আর website নতুন server থেকে এল। (`forget` দিলাম কারণ resolver পুরোনো কথা মনে রেখেছিল। আসল জগতে সবার resolver-কে এভাবে ভোলানো যায় না। সেই অপেক্ষার গল্প [পরের অধ্যায়ে](./dns-ttl)।)

## চার কোম্পানি, চার কাজ

রাফির ভুলটি এত সাধারণ, কারণ চারটি আলাদা কাজ অনেক সময় একই কোম্পানির একই panel-এ থাকে, আর সবগুলোকেই লোকে বলেন "domain":

| কাজ | কী করে | কোথায় বদলাবেন |
| --- | --- | --- |
| **Registry** | TLD-র মূল খাতা রাখে (`.com`, `.bd`) | আপনি সরাসরি পারেন না |
| **Registrar** | আপনার হয়ে registry-তে নাম কেনে, আর লেখে নামটির **name server** কারা | এখানে "Nameservers" |
| **DNS hosting** | আপনার নামের খাতা রাখে: `A`, `MX`, `TXT` | এখানে records, যদি name server এরাই হয় |
| **Web hosting** | Website-এর server চালায় | এখানে file, database |

তদন্তের প্রথম প্রশ্ন তাই সব সময় একটাই: **এই নামের name server এখন কারা?** উত্তরটি panel থেকে নেবেন না, বাইরে থেকে নিন:

```bash
on laptop dig +short NS rinacafe.example
```

```text [আউটপুট]
ns1.newhost.example.
```

যে কোম্পানির নাম এখানে আসে, record বদলাতে হবে **তাদের** খাতায়।

## বলুন তো?

(ক) Root server বন্ধ হয়ে গেলে কি internet সঙ্গে সঙ্গে থেমে যাবে?
(খ) `dig @198.51.100.4 rinacafe.example` ঠিকানা দিল না। Root কি নষ্ট?
(গ) `dig` ঠিক ঠিকানা বলছে, অথচ একই কম্পিউটারে browser অন্য website খোলে। কে মিথ্যা বলছে?

::: details উত্তর দেখুন
**(ক)** না। Resolver-রা `com`, `org`, `bd`-র খাতা কার কাছে তা এক-দুই দিন মনে রাখে, তাই বেশির ভাগ প্রশ্নে root-এর দরকারই পড়ে না। তা ছাড়া root একটি যন্ত্র নয়: ১৩টি নাম, আর প্রতিটির পেছনে পৃথিবীজুড়ে ছড়ানো বহু server, মোট হাজারের বেশি।

**(খ)** না, root ঠিকই করেছে। সে শুধু জানে `example` কার কাছে। উত্তরের `AUTHORITY` অংশে সেটিই লেখা।

**(গ)** হয়তো কেউ না, তারা আলাদা জায়গায় জিজ্ঞেস করে। `dig` সরাসরি DNS server-কে ধরে। Browser আগে দেখে নিজের স্মৃতি, তারপর operating system-এর `/etc/hosts` নামের একটি ছোট খাতা, আর অনেক browser এখন নিজেরাই অন্য একটি resolver-এ যায় (DNS over HTTPS)। `/etc/hosts`-এ পরীক্ষার জন্য লেখা একটি ভোলা লাইন খুব চেনা অপরাধী। সেটি ধরতে `dig` নয়, `getent hosts rinacafe.example` চালান।
:::

## সাধারণ ভুল

**১. "DNS ছড়াতে ৪৮ ঘণ্টা লাগে" শুনে বসে থাকা।** DNS কোথাও ছড়ায় না। কেউ কাউকে খবর পাঠায় না। শুধু পুরোনো উত্তর মনে রাখার মেয়াদ ফুরায়, আর সেই মেয়াদ আপনি দেখতে পান। দুই মিনিটে `dig +trace` চালিয়ে জেনে নিন আসল খাতায় ঠিক লেখা আছে কি না। ভুল থাকলে অপেক্ষায় কোনো লাভ নেই।

**২. `NXDOMAIN` আর `SERVFAIL` এক ভাবা।** প্রথমটি: খাতা দেখা হয়েছে, নাম নেই। বানান দেখুন। দ্বিতীয়টি: খাতা পর্যন্ত পৌঁছানো যায়নি বা খাতায় গোলমাল। Name server জেগে আছে কি না দেখুন।

**৩. Name server একটিই রাখা।** আমাদের ল্যাবে প্রতি নামের একজনই খাতা-রাখিয়ে। আসল জীবনে অন্তত দুজন রাখতে হয়, আলাদা জায়গায়। একজনই থাকলে তার সাথে আপনার website, email, app সব একসাথে উধাও, যদিও সেগুলোর server দিব্যি চলছে।

## পাঁচ লাইনে সারাংশ

1. কেউ সব নাম জানে না। Root জানে TLD কার কাছে, TLD জানে আপনার খাতা কার কাছে, আর সেই name server জানে উত্তর।
2. Resolver আপনার হয়ে হাঁটে আর মনে রাখে; authoritative server খাতা রাখে, আর তার উত্তরে `aa` থাকে।
3. `dig` দেখায় resolver কী শুনেছে, `dig +trace` দেখায় আসল খাতায় এখন কী আছে।
4. Record বদলাতে হয় সেই কোম্পানির খাতায়, যার নাম TLD-তে NS হিসেবে লেখা।
5. DNS "ছড়ায়" না, পুরোনো উত্তরের মেয়াদ ফুরায়।

## নিজেকে যাচাই করুন

**১. বন্ধু একটি নতুন নাম কিনে hosting নিয়েছেন। `dig +short NS bondhu.example` কিছুই দেয় না, আর `dig +trace` TLD পর্যন্ত গিয়ে থামে, সাথে `SOA` লাইন। কী হয়েছে?**

::: details উত্তর
TLD এই নামটি চেনেই না। হয় নামটি আসলে কেনা সম্পূর্ণ হয়নি (টাকা বা যাচাই বাকি), নয় মেয়াদ ফুরিয়ে গেছে, নয় বানান ভুল। Hosting panel-এ যা-ই করুন, কিছু হবে না। যেতে হবে registrar-এর কাছে।
:::

**২. সকাল থেকে আপনার website, email, app তিনটিই "উধাও"। তিনটি আলাদা server-এ। `dig rinacafe.example` বলছে `SERVFAIL`, কিন্তু server-এর ঠিকানায় সরাসরি `ping` চলে। প্রথম সন্দেহ কী?**

::: details উত্তর
তিনটির একমাত্র মিল: একই নামের খাতা। `SERVFAIL` মানে resolver খাতা পর্যন্ত যেতে পারছে না, তাই সন্দেহ name server-এ। `dig +trace` দেখাবে কোন ধাপে আটকায়, আর `dig @<name server>` দিয়ে সরাসরি টোকা দিন। Server restart দিয়ে লাভ নেই, server নির্দোষ।
:::

## হাতে-কলমে

`dig +trace` নিজে লিখুন। শুধু root-এর ঠিকানা জানবেন (`198.51.100.4`), বাকি পথ জিজ্ঞেস করে করে। কোনো library নয়, UDP-তে নিজের হাতে বানানো প্রশ্ন।

দুটি ইঙ্গিত। প্রশ্নের চেহারা: ১২ byte-এর মাথা (ছয়টি সংখ্যা: একটি নম্বর, flags, আর কোন ভাগে কয়টি লাইন), তারপর নাম, তারপর ধরন (`1` = A) আর শ্রেণি (`1` = IN)। আর নাম লেখা হয় ডট ছাড়া, প্রতি অংশের আগে তার দৈর্ঘ্য: `8 rinacafe 7 example 0`। উত্তরে একই নাম বারবার না লিখে "ওই জায়গায় দেখুন" লেখা থাকতে পারে: প্রথম byte ১৯২ বা বেশি হলে সেটি এমন একটি আঙুল।

::: details সমাধান
```python [walk.py]
import socket
import struct
import sys


def read_name(data, place):
    """Read a name at this place. Return it, and the place just after it."""
    parts, after = [], None
    while size := data[place]:
        if size >= 192:  # a pointer: the rest of the name is written elsewhere
            after = after or place + 2
            place = struct.unpack("!H", data[place:place + 2])[0] & 0x3FFF
            continue
        parts.append(data[place + 1:place + 1 + size].decode())
        place += 1 + size
    return ".".join(parts), after or place + 1


def ask(server, name):
    """Ask one server for the A record. Return all A and NS lines of its reply."""
    question = b"".join(bytes([len(part)]) + part.encode() for part in name.split(".")) + b"\0"
    packet = struct.pack("!6H", 7, 0, 1, 0, 0, 0) + question + struct.pack("!2H", 1, 1)
    box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    box.settimeout(2)
    box.sendto(packet, (server, 53))
    data = box.recv(2000)
    lines, place, found = sum(struct.unpack("!3H", data[6:12])), 12 + len(question) + 4, []
    for _ in range(lines):
        owner, place = read_name(data, place)
        kind, _, _, size = struct.unpack("!HHIH", data[place:place + 10])
        place += 10
        if kind == 1:
            found.append((owner, "A", socket.inet_ntoa(data[place:place + 4])))
        elif kind == 2:
            found.append((owner, "NS", read_name(data, place)[0]))
        place += size
    return found


name, server = sys.argv[1], "198.51.100.4"  # the root is all we know by heart
while True:
    found = ask(server, name)
    answers = [value for owner, kind, value in found if owner == name and kind == "A"]
    if answers:
        print(f"{server:13} says: it is {answers[0]}")
        break
    zone, _, keeper = next(line for line in found if line[1] == "NS")
    glue = next(value for owner, kind, value in found if owner == keeper and kind == "A")
    print(f"{server:13} says: for {zone} ask {keeper}, {glue}")
    server = glue
```

```bash
on laptop python3 walk.py rinacafe.example
```

```text [আউটপুট]
198.51.100.4  says: for example ask a.nic.example, 198.51.100.5
198.51.100.5  says: for rinacafe.example ask ns1.newhost.example, 198.51.100.7
198.51.100.7  says: it is 198.51.100.90
```

ষাট লাইনের কম code, আর আপনি পুরো internet-এর নামের জগতে হাঁটতে পারেন। আসল internet-এ চালাতে চাইলে root-এর ঠিকানা বদলে `198.41.0.4` দিন (`a.root-servers.net`)। তবে এই ছোট program-টি ধরে নেয় প্রতিটি ধাপে glue সাথে আসবে। না এলে (অনেক `.com` নামে আসে না) খাতা-রাখিয়ের ঠিকানা খুঁজতে আবার root থেকে হাঁটতে হয়। সেটুকু যোগ করা আপনার জন্য বাকি রইল।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Resolver আর authoritative server-এর কাজের তফাত কী? কার উত্তরে `aa` থাকে?
- Glue না থাকলে কোন ধাঁধায় পড়তে হতো?
- রাফি কোন খাতায় লিখেছিলেন, আর কোন খাতা বদলানো দরকার ছিল?
- "DNS ছড়াচ্ছে" কথাটিতে ভুল কোথায়?

---

**পরের অধ্যায়:** [DNS-এর স্মৃতি: TTL আর বাসা বদল](./dns-ttl)
