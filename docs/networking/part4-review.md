# Part 4 রিভিশন: ছয়টি বিকল দরজা

> **এই পাতা শেষে পারবেন:** "website খোলে না" নালিশটিকে ভাগ করে বলতে দোষ নামের খাতার, কারও স্মৃতির, পরিচয়পত্রের, receptionist-এর, নাকি ভেতরের program-এর, আর প্রতিটির প্রমাণ দেখাতে।
>
> **আগে জানা দরকার:** অধ্যায় [২৩](./dns-basics) থেকে [৩২](./cdn)

## এক পাতায় পুরো Part

করিম phone-এ লিখলেন `rinacafe.example`। মেনু ফোটা পর্যন্ত যা যা ঘটল, তাতে পুরো Part ৪ আছে:

1. Resolver হাঁটল: root বলল tld, tld বলল name server, name server বলল ঠিকানা ([অধ্যায় ২৩](./dns-basics))। আর উত্তরটি TTL পর্যন্ত মনে রাখল ([অধ্যায় ২৪](./dns-ttl))।
2. ঠিকানাটি আসলে করিমের কাছের একটি edge-এর ([অধ্যায় ৩২](./cdn))।
3. দুজনে মিশ্রণ বদলে একটি গোপন চাবি বানাল ([অধ্যায় ২৭](./tls)), আর edge তার পরিচয়পত্র দেখাল, পুরো সিঁড়িসহ ([অধ্যায় ২৮](./certificates))।
4. একই আলাপে ঠিক হলো ভাষা: HTTP/2। এক লাইনে মেনু আর একশোটি ছবি ([অধ্যায় ২৬](./http2))।
5. চাওয়াটি একটি ফর্ম: `GET /menu`, `Host: rinacafe.example` ([অধ্যায় ২৫](./http-basics))।
6. ছবিগুলো phone-এই ছিল, জিজ্ঞেসও করতে হলো না। মেনুর জন্য ছোট একটি প্রশ্ন, উত্তর `304` ([অধ্যায় ৩১](./http-cache))।
7. "আমার অর্ডার" তাকে রাখা মানা, তাই edge গেল origin-এ। সেখানে receptionist চিরকুটে করিমের আসল ঠিকানা লিখলেন ([অধ্যায় ২৯](./reverse-proxy)), আর তিন রান্নাঘরের সুস্থ একজনকে দিলেন ([অধ্যায় ৩০](./load-balancer))।

মাঝে এতজন! তাই Part ৪-এর তদন্তে প্রথম প্রশ্ন সব সময়: **এই উত্তরটি আসলে কে দিল?**

## Project: ছয়টি ফোন

[আগের মতোই](./part1-review) নিয়ম: অনুমান লিখুন, প্রমাণ জোগাড় করুন, এক বাক্যে কারণ বলুন, তারপর সারান। `lab.sh` খুলে দেখবেন না। (বাড়ির ক্রেতা হলেন `home`, দোকানের laptop `laptop`।)

### Case ১৯: তিনটি অক্ষর

```bash
lab case19
```

```text [আউটপুট]
Case 19. Customers: www.rinacafe.example does not open. Without www it does.
```

::: details ইঙ্গিত
দুটি নামকেই `dig` দিয়ে পুরো উত্তরসহ দেখুন। `www` নিজে কি ঠিকানা, না কারও ডাকনাম?
:::

::: details সমাধান
```bash
for name in rinacafe.example www.rinacafe.example; do on laptop dig +noall +comments +answer $name | grep -E "status|IN" | tr -s '\t ' ' ' | cut -d, -f1,2; done
```

```text [আউটপুট]
;; ->>HEADER<<- opcode: QUERY, status: NOERROR
rinacafe.example. 86400 IN A 198.51.100.80
;; ->>HEADER<<- opcode: QUERY, status: NXDOMAIN
www.rinacafe.example. 86400 IN CNAME rinacafe.oldhost.example.
```

`www` একটি ডাকনাম (`CNAME`), আর সেটি আঙুল তুলে আছে `rinacafe.oldhost.example`-এর দিকে, পুরোনো hosting কোম্পানির দেওয়া একটি নাম। সেই নামটি আর **নেই**, তাই `NXDOMAIN`। লক্ষ করুন: `www` record-টি আছে, তবু উত্তর "নেই", কারণ সিঁড়ির শেষ ধাপটি নেই। একে বলে **dangling CNAME**। শুধু বিরক্তিকর নয়, বিপজ্জনকও: পুরোনো কোম্পানিতে অন্য কেউ ওই নামটি নিয়ে নিলে `www.rinacafe.example`-এ **তাঁর** website খুলবে।

```bash
sed -i 's/^www .*/www    CNAME  rinacafe.example./' /etc/names/oldhost.zone; publish oldhost; forget
on laptop curl -s http://www.rinacafe.example/
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
```

**এক বাক্যে:** `www` এমন একজনের ডাকনাম, যিনি আর নেই।
:::

### Case ২০: নতুন কাগজ, লাল পাতা

```bash
lab case20
```

```text [আউটপুট]
Case 20. Everybody: a red page since this morning. The certificate file was renewed last night.
```

::: details ইঙ্গিত
File-এর তারিখ আর **অতিথি যা পান** তার তারিখ, দুটি আলাদা করে দেখুন।
:::

::: details সমাধান
```bash
on laptop curl -sS https://rinacafe.example/ 2>&1 | head -1
date_of() { openssl x509 -noout -enddate | cut -d= -f2 | xargs -I{} date -d {} +%s | awk -v now="$(date +%s)" '{printf "%.0f days left\n", ($1 - now) / 86400}'; }
echo "the file:    $(date_of < /etc/certs/site.crt)"
echo "the visitor: $(on laptop openssl s_client -connect rinacafe.example:443 -servername rinacafe.example < /dev/null 2> /dev/null | date_of)"
```

```text [আউটপুট]
curl: (60) SSL certificate problem: certificate has expired
the file:    89 days left
the visitor: -1 days left
```

File নতুন, কিন্তু দরজায় দেখানো হচ্ছে মেয়াদ ফুরানো কাগজ। nginx পুরোনোটি স্মৃতিতে নিয়ে বসে আছে, reload হয়নি।

```bash
on web nginx -c /etc/lab/nginx.conf -s reload 2> /dev/null; sleep 0.4
on laptop curl -sS https://rinacafe.example/
```

```text [আউটপুট]
<h1>Rina Cafe</h1>
```

**এক বাক্যে:** certificate নতুন হয়েছে, কিন্তু server-কে কেউ বলেনি।
:::

### Case ২১: ৫০২

```bash
lab case21
```

```text [আউটপুট]
Case 21. Everybody: 502 Bad Gateway since last night's update. Restarting nginx did not help.
```

::: details ইঙ্গিত
`502` কার মুখের কথা? সে কাকে, কোন দরজায় খুঁজছে, আর সেই লোকটি আসলে কোথায় বসে?
:::

::: details সমাধান
```bash
on home curl -s -o /dev/null -w "%{http_code}\n" http://rinacafe.example/
grep -o "connect() failed.*upstream: [^,]*" /var/log/nginx/shop-errors.log | sed 's/ while.*upstream/ ... upstream/' | tail -1
on web ss -ltn | awk '/LISTEN/ {print $4}' | sort
```

```text [আউটপুট]
502
connect() failed (111: Connection refused) ... upstream: "http://127.0.0.1:3000/"
0.0.0.0:3001
0.0.0.0:443
0.0.0.0:80
```

nginx-এর নিজের খাতাই সব বলছে: সে `127.0.0.1:3000`-এ গিয়ে `Connection refused` পেয়েছে। আর `ss` বলছে ৩০০০-এ কেউ নেই, আছে **৩০০১**-এ। Update-এর সাথে program-এর port বদলেছে, receptionist-কে জানানো হয়নি। তাঁকে restart দিলে তিনি একই পুরোনো ঠিকানায়ই খুঁজবেন।

```bash
sed -i 's/127.0.0.1:3000/127.0.0.1:3001/' /etc/lab/front.conf; front
on home curl -s http://rinacafe.example/
```

```text [আউটপুট]
tea 25
```

**এক বাক্যে:** program এক দরজায়, proxy খুঁজছে আরেক দরজায়।
:::

### Case ২২: দোলনা দাম

```bash
lab case22
```

```text [আউটপুট]
Case 22. Customers: the price of tea is 25, then 20, then 25 again, on the same page.
```

::: details ইঙ্গিত
ত্রিশবার খুলে গুনুন। ভাগটি কত? তারপর দরজা এড়িয়ে প্রত্যেককে আলাদা করে জিজ্ঞেস করুন।
:::

::: details সমাধান
```bash
for n in $(seq 30); do on home curl -s http://rinacafe.example/; done | sort | uniq -c
for n in 1 2 3; do echo "app$n: $(on home curl -s http://198.51.100.8$n:3000/)"; done
```

```text [আউটপুট]
     10 tea 20
     20 tea 25
app1: tea 25
app2: tea 20
app3: tea 25
```

তিনে এক। ছন্দটি দেখেই ধরা যায় দলে তিনজন আছেন, একজন আলাদা। সরাসরি জিজ্ঞেস করতেই নাম বেরোল: `app2`। তাতে নতুন version পৌঁছায়নি। Cache হলে দাম এভাবে দুলত না, একবার নতুন হলে নতুনই থাকত।

সারাই: `app2`-কে দল থেকে সরিয়ে নতুন version দিয়ে ফেরানো:

```bash
sed -i 's/198.51.100.82:3000;/198.51.100.82:3000 down;/' /etc/lab/front.conf; front
for n in $(seq 30); do on home curl -s http://rinacafe.example/; done | sort | uniq -c
```

```text [আউটপুট]
     30 tea 25
```

(এখানে আমরা শুধু সরিয়েছি। নতুন version দিয়ে দলে ফেরানো আপনার কাজ।)

**এক বাক্যে:** তিনটি server-এর একটিতে পুরোনো version চলছে।
:::

### Case ২৩: একগুঁয়ে কুড়ি টাকা

```bash
lab case23
```

```text [আউটপুট]
Case 23. Customers: tea still costs 20 on http://rinacafe.example/menu. In the file on the server it costs 25.
```

::: details ইঙ্গিত
উত্তরের header-গুলো দেখুন। আর একই জিনিস সরাসরি `origin.rinacafe.example` থেকে চান।
:::

::: details সমাধান
```bash
on home curl -s -w "%header{x-cache}\n" http://rinacafe.example/menu
on home curl -s -H "Host: rinacafe.example" http://origin.rinacafe.example/menu
on home curl -sI http://rinacafe.example/menu | grep -ci cache-control
```

```text [আউটপুট]
tea 20
HIT
tea 25
0
```

`HIT`: উত্তরটি এসেছে edge-এর তাক থেকে, আপনার server থেকে নয়। Server নিজে বলছে ২৫। আর শেষের `0` বলছে, origin কোনো `Cache-Control` দেয়নি, তাই edge নিজের নিয়মে (এক দিন) রেখে দিয়েছে। সারাই দুই ভাগে: আজকের জন্য purge, আর কালকের জন্য origin-এর একটি স্পষ্ট নিয়ম:

```bash
sed -i "s#root /srv/shop;#& add_header Cache-Control 'max-age=0, s-maxage=60';#" /etc/lab/front.conf; front
find /tmp/edge -type f -delete   # purge
on home curl -s -D - http://rinacafe.example/menu | grep -E "tea|Cache"
```

```text [আউটপুট]
Cache-Control: max-age=0, s-maxage=60
X-Cache: MISS
tea 25
```

**এক বাক্যে:** CDN-এর edge এক দিনের পুরোনো কপি দিচ্ছে।
:::

### Case ২৪: ঘুরতেই থাকে

```bash
lab case24
```

```text [আউটপুট]
Case 24. Everybody: "too many redirects" since the program was told to insist on https.
```

::: details ইঙ্গিত
`curl -sv -L --max-redirs 3` দিয়ে পথটি দেখুন। Program কেন ভাবছে অতিথি তালা ছাড়া এসেছেন? সে কার সাথে, কোন ভাষায় কথা বলছে?
:::

::: details সমাধান
```bash
on home curl -svL --max-redirs 3 https://rinacafe.example/ 2>&1 | grep -E "^< (HTTP|location)|Maximum" -i
```

```text [আউটপুট]
< HTTP/1.1 301 Moved Permanently
< Location: https://rinacafe.example/
< HTTP/1.1 301 Moved Permanently
< Location: https://rinacafe.example/
< HTTP/1.1 301 Moved Permanently
< Location: https://rinacafe.example/
< HTTP/1.1 301 Moved Permanently
< Location: https://rinacafe.example/
* Maximum (3) redirects followed
```

`https://rinacafe.example/` চাইলে উত্তর আসে "`https://rinacafe.example/`-এ যান"। নিজের দিকেই আঙুল। কারণ তালা খোলেন receptionist (nginx), আর ভেতরে program-এর সাথে কথা বলেন সাধারণ `http`-তে। Program-এর চোখে **সবাই** তালা ছাড়া, তাই সবাইকে `https`-এ পাঠায়, আর চক্র চলতে থাকে। চিরকুটে আরেকটি কথা লেখা দরকার: অতিথি কোন দরজায় এসেছিলেন:

```bash
sed -i 's#proxy_pass http://127.0.0.1:3000;#& proxy_set_header X-Forwarded-Proto $scheme;#' /etc/lab/front.conf; front
on home curl -s https://rinacafe.example/
on home curl -s -o /dev/null -w "%{http_code} -> %{redirect_url}\n" http://rinacafe.example/
```

```text [আউটপুট]
tea 25
301 -> https://rinacafe.example/
```

`https`-এ পাতা, `http`-তে একবার redirect। ঠিক যেমন চাওয়া হয়েছিল। CDN-এও এই একই চক্র খুব চেনা: CDN আর origin-এর মাঝখানটি `http`-তে রাখলে origin সবাইকে `https`-এ পাঠাতে থাকে।

**এক বাক্যে:** proxy তালা খুলে নেয়, কিন্তু program-কে জানায় না যে অতিথি তালাসহ এসেছিলেন।
:::

## কত পেলেন?

| ঠিক | মানে |
| --- | --- |
| ৬ | "Website খোলে না" এখন আপনার কাছে ছয়টি আলাদা রোগ। [Part ৫](./switching)-এর জন্য তৈরি |
| ৪-৫ | যেটি আটকেছে সেই অধ্যায়টি আবার পড়ুন, case-টি পরশু আবার করুন |
| ০-৩ | [অধ্যায় ২৩](./dns-basics) থেকে আবার, এবার প্রতিটি আউটপুট নিজে জোরে পড়ে |

## মিশ্র প্রশ্ন

উত্তর না দেখে, জোরে বলে।

**১. Server বদলালেন। আপনার এখানে নতুন site, বন্ধুর ওখানে পুরোনো। DNS-এর স্মৃতি, না browser-এর স্মৃতি? কীভাবে আলাদা করবেন?**

::: details উত্তর
বন্ধুর কম্পিউটারে `nslookup rinacafe.example`। পুরোনো ঠিকানা এলে DNS-এর স্মৃতি, মেয়াদ TTL পর্যন্ত। নতুন ঠিকানা এলে নাম ঠিক, তাই browser বা CDN-এর স্মৃতি; তখন `curl -I` দিয়ে `Cache-Control` আর `X-Cache` দেখুন।
:::

**২. `curl https://rinacafe.example` বলছে `Could not resolve host`। কেউ বললেন, "certificate renew করুন।" কী বলবেন?**

::: details উত্তর
সেখানে পৌঁছাইনি এখনও। ক্রম হলো নাম, লাইন, তালা, চাওয়া। নামেই আটকে গেলে certificate-এর কথা ওঠেই না। `dig +trace` দিয়ে শুরু করুন।
:::

**৩. একটি API-তে `504`, ঠিক ৬০ সেকেন্ড পরে। Program-এর log বলছে কাজটি ৯০ সেকেন্ডে **সফল** হয়েছে। গ্রাহক কী দেখলেন, আর পরে কী বিপদ?**

::: details উত্তর
গ্রাহক দেখলেন ব্যর্থ, আসলে কাজ হয়েছে। তিনি আবার চাপবেন, আর টাকা কাটা বা অর্ডার দুবার হবে। তাই: প্রতিটি কাজে একটি নম্বর, যা দুবার চললেও একবারই ফল দেয়, আর লম্বা কাজ পেছনে পাঠিয়ে সঙ্গে সঙ্গে "শুরু হয়েছে" বলা।
:::

**৪. `X-Forwarded-For: 203.0.113.10, 192.0.2.50, 198.51.100.7`। শেষের দুজন আপনার নিজের CDN আর load balancer-এর লেখা। কে সত্যিকারের অতিথি?**

::: details উত্তর
প্রতিটি proxy **নিজে যাঁকে দেখেছে** তাঁর ঠিকানা শেষে জোড়ে। শেষেরটি (`198.51.100.7`) লিখেছেন load balancer, সেটি CDN-এর edge। তার আগেরটি (`192.0.2.50`) লিখেছেন CDN, সেটিই অতিথি। একদম বাঁয়েরটি অতিথির নিজের আনা, সেটি যা খুশি হতে পারে।
:::

**৫. একই পাতায় HTTP/2 চালু, CDN চালু, ছবি ছোট, তবু `first byte` ১.৮ সেকেন্ড, `X-Cache: MISS`। কী বাকি?**

::: details উত্তর
পথের সব সারানো হয়েছে, বাকি রান্নাঘর। Origin-এর program বা database ধীর। হয় সেটি সারান, নয় (সবার জন্য এক হলে) পাতাটিকে cache-যোগ্য করুন।
:::

**৬. নতুন নাম `shop.rinacafe.example` বানানোর এক মিনিট আগে আপনি একবার খুলে দেখেছিলেন। এখন record আছে, তবু আপনার কম্পিউটারে `NXDOMAIN`, বন্ধুর ওখানে চলে। কেন?**

::: details উত্তর
আপনার resolver "নেই" কথাটি মনে রেখেছে (negative caching), SOA-র হিসাব অনুযায়ী। অপেক্ষা করুন, বা অন্য resolver দিয়ে দেখুন: `dig @1.1.1.1 shop.rinacafe.example`।
:::

## রিভিশনের খাতা

আগের তিন Part-এর ছকের পাশে এটি রাখুন।

| লক্ষণ | প্রথম সন্দেহ | প্রথম কমান্ড |
| --- | --- | --- |
| Record বদলেছি, কিছুই হয় না | ভুল খাতায় লেখা | `dig +trace`, `dig NS` |
| কারও নতুন, কারও পুরোনো server | TTL | দুবার `dig`, সংখ্যা কমে কি না |
| `NXDOMAIN` বনাম `SERVFAIL` | নাম নেই, বনাম খাতা পর্যন্ত যাওয়া যায়নি | `dig +trace` |
| `200`, অথচ কাজ হয়নি | Redirect-এ `POST` হয়েছে `GET` | `curl -vL`, access log |
| অনেক ছোট ছবি ধাপে ধাপে | HTTP/1.1-এর ছয় লাইন | Developer tools-এর Protocol |
| Browser-এ খোলে, app-এ না | মাঝের certificate নেই | `openssl s_client -showcerts` |
| Renew হয়েছে, তবু expired | Reload হয়নি | বাইরে থেকে `-enddate` |
| সবার ঠিকানা `127.0.0.1` | Proxy-র পেছনে | `X-Forwarded-For`, শেষ দিক থেকে |
| `502` / `504` / `413` | ভেতরের জন নেই / ধীর / জিনিস বড় | proxy-র error log |
| N-এ একবার ভুল | দলের একজন অসুস্থ | log-এ `$upstream_addr` |
| দাম বদলেছে, পর্দা বদলায়নি | Browser বা CDN-এর স্মৃতি | `curl -I`, `X-Cache` |
| অন্যের তথ্য দেখা যায় | ব্যক্তিগত পাতা cache হয়েছে | দুটি account-এ একই পাতা |
| Too many redirects | `X-Forwarded-Proto` নেই | `curl -vL --max-redirs 3` |

পরের Part-এ অফিসের ভেতরে ফিরব: switch, একই তারে আলাদা আলাদা ঘর (VLAN), ঘুরপাক খাওয়া packet, আর দশটি Wi-Fi-র দোকান।

---

**পরের অধ্যায়:** [Switch: পাঁচ মিনিট পরে সবাই ধীর কেন](./switching)
