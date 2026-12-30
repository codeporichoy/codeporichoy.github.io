# ২৯. Reverse proxy: সামনের মানুষটি

> **এই অধ্যায় শেষে পারবেন:** এক ঠিকানায় একাধিক website চালাতে, পেছনের program-কে অতিথির আসল ঠিকানা **নিরাপদে** জানাতে, আর `502`, `504`, `413` দেখে দোষ কার তা বলতে।
>
> **আগে জানা দরকার:** [HTTP](./http-basics), [Port](./ports), [NAT](./nat)

## ঘটনাটি: একজন ভুল করলেন, সবাই আটকে গেলেন

দুই টাকার চায়ের ঘটনার পর programmer login পাতায় একটি পাহারা বসালেন: একই ঠিকানা থেকে তিনবার ভুল password দিলে সেই ঠিকানা আটকে যাবে। নিজের কম্পিউটারে পরীক্ষা করলেন। তিনবার ভুল, আটকাল। চমৎকার। Server-এ তুলে দিলেন।

দশ মিনিট পর ফোন: **কেউ** login করতে পারছে না। মিতু না, করিম না, রিনা নিজেও না। সবাই একই বার্তা পাচ্ছেন, "too many wrong passwords"। অথচ তাঁরা একবারও ভুল করেননি।

Programmer ভাবলেন বড় আক্রমণ চলছে, হাজার ঠিকানা থেকে। Log খুললেন। আক্রমণকারী একজনই, আর তার ঠিকানা: `127.0.0.1`। নিজের server নিজেকেই আক্রমণ করছে?

## সহজ উপমা: বড় অফিসের reception

বড় অফিসে ঢুকলে আপনি সরাসরি হিসাব বিভাগে যান না। সামনে একজন receptionist বসেন। আপনি বলেন কাকে চান, তিনি ভেতরে খবর নিয়ে যান, উত্তর এনে দেন। এতে অনেক সুবিধা: এক দরজায় দশটি বিভাগ, দরজার তালা একটিই, ভেতরের কে কোথায় বসেন বাইরের কেউ জানেন না, আর একজন ধীর অতিথি হিসাবরক্ষকের সময় আটকে রাখতে পারেন না।

Web-এ এই মানুষটির নাম **reverse proxy**। nginx, Caddy, HAProxy, Traefik, cloud-এর load balancer, সবাই এই কাজ করে।

কিন্তু একটি খটকা আছে। হিসাবরক্ষকের টেবিলে সব চিঠি আসে **receptionist-এর হাত থেকে**। তিনি যদি জিজ্ঞেস করেন "কে এসেছে?", উত্তর প্রতিবারই এক: "receptionist"। আসল অতিথি কে, তা জানতে হলে receptionist-কে চিরকুটে **লিখে দিতে** হবে।

(নামে "reverse" কেন? সাধারণ proxy বসে **অতিথিদের** পক্ষে, অফিসের সবাই তার মাধ্যমে বাইরে যান। Reverse proxy বসে **website-এর** পক্ষে।)

## ল্যাবে: এক ঠিকানা, দুই দোকান

`web`-এ দুটি program চালাব, দুটিই শুধু ভেতরের বারান্দায় (`127.0.0.1`) কান পাতে। রিনার program-এ সেই পাহারা:

```python [cafe.py]
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

READ_NOTE = "read-note" in sys.argv  # believe the note that the proxy writes?
wrong = {}


class Cafe(BaseHTTPRequestHandler):
    def visitor(self):
        note = self.headers.get("X-Forwarded-For")
        return note.split(",")[0].strip() if READ_NOTE and note else self.client_address[0]

    def answer(self, status, text):
        body = (text + "\n").encode()
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/report":
            time.sleep(4)  # a heavy report
        self.answer(200, "Rina Cafe")

    def do_POST(self):
        who = self.visitor()
        password = self.rfile.read(int(self.headers["Content-Length"])).decode()
        if wrong.get(who, 0) >= 3:
            self.answer(429, f"too many wrong passwords from {who}")
        elif password != "ilish":
            wrong[who] = wrong.get(who, 0) + 1
            self.answer(401, f"wrong password ({wrong[who]} from {who})")
        else:
            self.answer(200, f"welcome, visitor from {who}")

    def log_message(self, *args):
        pass


ThreadingHTTPServer(("127.0.0.1", 3000), Cafe).serve_forever()
```

সামনের মানুষটির নিয়মাবলি:

```text [front.conf]
pid /run/nginx/front.pid;
events {}
http {
  access_log /var/log/nginx/shop.log;
  server {
    listen 80;
    server_name rinacafe.example;
    location / {
      proxy_pass http://127.0.0.1:3000;
      proxy_read_timeout 2s;
    }
  }
  server {
    listen 80;
    server_name bookshop.example;
    location / { proxy_pass http://127.0.0.1:3001; }
  }
}
```

প্রতিটি `server { }` ভাগ একটি website। `proxy_pass` মানে "আমি নিজে উত্তর দিচ্ছি না, ওই দরজায় জিজ্ঞেস করে আনছি"।

```bash
lab front
(on web python3 cafe.py 2> /dev/null &)
mkdir -p books; echo "Books and tea" > books/index.html
on web python3 -m http.server 3001 --bind 127.0.0.1 --directory books > /dev/null 2>&1 &
sleep 0.6; front front.conf
on home curl -s http://rinacafe.example/
on home curl -s http://bookshop.example/
on home dig +short rinacafe.example bookshop.example
```

```text [আউটপুট]
the shop, and a customer at home (192.0.2.50). On web (198.51.100.80) nothing runs yet.
Two names point to it: rinacafe.example and bookshop.example
Rina Cafe
Books and tea
198.51.100.80
198.51.100.80
```

দুটি নাম, **একই** ঠিকানা, একই port, অথচ দুই আলাদা website। nginx কীভাবে বুঝল? `Host` header দেখে। নিজের হাতে মিথ্যা বলে দেখুন:

```bash
on home curl -s -H "Host: bookshop.example" http://rinacafe.example/
```

```text [আউটপুট]
Books and tea
```

রিনার ঠিকানায় গিয়ে বইয়ের দোকান চাইলাম, বইয়ের দোকানই পেলাম। (`https`-এ এই কাজটির একটি অংশ আগেই হয়, [SNI](./tls) দেখে, কারণ কোন certificate দেখাবে তা `Host` পড়ার আগেই জানতে হয়।) চেনা নামের কোনোটিই না হলে nginx প্রথম `server`-টি দিয়ে দেয়। তাই নতুন site যোগ করতে গিয়ে নামের বানান ভুল করলে আপনি **অন্যের** website দেখবেন, error নয়।

## রহস্যের সমাধান: সবাই receptionist

করিম বাড়ি থেকে (`home`) তিনবার ভুল করলেন। তারপর মিতু দোকান থেকে (`counter`) সঠিক password দিলেন:

```bash
for n in 1 2 3; do on home curl -s -d "hilsa" http://rinacafe.example/login; done
echo "-- Mitu, from the shop, with the right password"
on counter curl -s -d "ilish" http://rinacafe.example/login
```

```text [আউটপুট]
wrong password (1 from 127.0.0.1)
wrong password (2 from 127.0.0.1)
wrong password (3 from 127.0.0.1)
-- Mitu, from the shop, with the right password
too many wrong passwords from 127.0.0.1
```

এই তো সেই `127.0.0.1`। Program-এর চোখে দরজায় এসেছে nginx, আর nginx থাকে একই কম্পিউটারে। করিম আর মিতু, দুজনেই তার কাছে একই "মানুষ"। Programmer-এর নিজের কম্পিউটারে সামনে কোনো nginx ছিল না, তাই সেখানে পাহারাটি ঠিক কাজ করেছিল।

nginx কিন্তু জানে আসলে কে এসেছেন, তার TCP আলাপ তো সরাসরি তাঁদের সাথে:

```bash
awk '{print $1}' /var/log/nginx/shop.log | sort | uniq -c
```

```text [আউটপুট]
      6 192.0.2.50
      1 203.0.113.10
```

তথ্যটি আছে, শুধু ভেতরে পৌঁছায় না। তাই nginx-কে চিরকুটে লিখতে বলি। প্রচলিত ঘরটির নাম `X-Forwarded-For`। আর program-কে বলি চিরকুট পড়তে (`read-note`):

```bash
sed -i 's/proxy_read_timeout 2s;/&\n      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;/' front.conf; front front.conf
pkill -f cafe.py; sleep 0.2
(on web python3 cafe.py read-note 2> /dev/null &)
sleep 0.5
for n in 1 2 3 4; do on home curl -s -d "hilsa" http://rinacafe.example/login; done
on counter curl -s -d "ilish" http://rinacafe.example/login
```

```text [আউটপুট]
wrong password (1 from 192.0.2.50)
wrong password (2 from 192.0.2.50)
wrong password (3 from 192.0.2.50)
too many wrong passwords from 192.0.2.50
welcome, visitor from 203.0.113.10
```

এবার `home` আটকাল, আর মিতু নির্বিঘ্নে ঢুকলেন। (মিতুর ঠিকানা `203.0.113.10`, কারণ তিনি দোকানের [NAT](./nat)-এর পেছনে। মানে দোকানের ভেতরে কেউ তিনবার ভুল করলে গোটা দোকান আটকাবে। তাই ভালো পাহারা ঠিকানার সাথে **account**-ও গোনে।)

## গল্প শেষ? চোর তো চিরকুট নিজেই লেখে

ইন্টারনেটের বেশির ভাগ লেখা এখানেই থামে, আর এখানেই বড় ফাঁকটি। `X-Forwarded-For` একটি সাধারণ header, আর header যে কেউ লিখতে পারে। একজন চোর প্রতিবার নতুন ঠিকানা লিখে password আন্দাজ করছে:

```bash
for n in 1 2 3 4 5 6; do on home curl -s -H "X-Forwarded-For: 10.9.8.$n" -d "guess$n" http://rinacafe.example/login; done
```

```text [আউটপুট]
wrong password (1 from 10.9.8.1)
wrong password (1 from 10.9.8.2)
wrong password (1 from 10.9.8.3)
wrong password (1 from 10.9.8.4)
wrong password (1 from 10.9.8.5)
wrong password (1 from 10.9.8.6)
```

ছয়বার চেষ্টা, ছয়টি "আলাদা মানুষ", একবারও আটকাল না। পাহারা আছে, কিন্তু চোরকে জিজ্ঞেস করছে "আপনার নাম কী?", আর বিশ্বাস করছে।

কেন হলো? `$proxy_add_x_forwarded_for` পুরোনো চিরকুটের **শেষে** আসল ঠিকানাটি জুড়ে দেয়। Program পেয়েছে `10.9.8.1, 192.0.2.50`, আর পড়েছে প্রথমটি, যেটি চোরের লেখা। শেষেরটি nginx-এর নিজের দেখা, সেটিই সত্যি।

নিয়মটি মনে রাখুন: **চিরকুটের শুধু সেই অংশ বিশ্বাস করুন, যা আপনার নিজের কেউ লিখেছে।** সবচেয়ে সামনের proxy হলে অতিথির আনা চিরকুট ছিঁড়ে ফেলে নতুন করে লিখুন:

```bash
sed -i 's/\$proxy_add_x_forwarded_for/$remote_addr/' front.conf; front front.conf
for n in 1 2 3 4; do on home curl -s -H "X-Forwarded-For: 10.9.8.$n" -d "guess$n" http://rinacafe.example/login; done
```

```text [আউটপুট]
too many wrong passwords from 192.0.2.50
too many wrong passwords from 192.0.2.50
too many wrong passwords from 192.0.2.50
too many wrong passwords from 192.0.2.50
```

`$remote_addr` মানে nginx যাঁর সাথে সত্যিই কথা বলছে। TCP-র [handshake](./tcp-handshake) শেষ করতে হলে উত্তর নিজের ঠিকানায় পেতেই হয়, তাই এটি নকল করা যায় না। (`192.0.2.50` আগেই আটকে ছিল, তাই চোর প্রথমবারেই ধরা।)

সামনে যদি আরও একজন থাকে, যেমন CDN? তখন `$remote_addr`-এ আসবে CDN-এর ঠিকানা। nginx-কে বলতে হয়, "এই এই ঠিকানা আমার নিজের লোক, তারা চিরকুট আনলে বিশ্বাস কোরো" (`set_real_ip_from`, `real_ip_header`)। আর বাইরের কেউ যেন CDN এড়িয়ে সরাসরি আপনার server-এ আসতে না পারে, firewall-এ সেটিও বন্ধ করুন।

একই কারণে program-টি `127.0.0.1`-এ কান পেতেছে। `0.0.0.0`-তে থাকলে চোর nginx-কে পাশ কাটিয়ে সোজা ৩০০০ নম্বর দরজায় গিয়ে নিজের চিরকুট দিত।

## ৫০২, ৫০৪, ৪১৩: receptionist-এর তিনটি মুখ

Website-এ `502 Bad Gateway` দেখলে অনেকে nginx restart দেন। কিন্তু এই বার্তা দিচ্ছে **কে**? Receptionist নিজে, দিব্যি সুস্থ অবস্থায়। সে বলছে ভেতরের লোকটির কথা:

```bash
code() { on home curl -s -o /dev/null -w "$1: %{http_code} after %{time_total} s\n" "${@:2}"; }
code "a normal page" http://rinacafe.example/
code "the heavy report" http://rinacafe.example/report
head -c 2000000 /dev/zero > cake.jpg
code "a photo of 2 MB" -F photo=@cake.jpg http://rinacafe.example/upload
pkill -f cafe.py; sleep 0.2
code "the program is dead" http://rinacafe.example/
grep -oE "upstream timed out|too large body|Connection refused" /var/log/nginx/shop-errors.log | sort | uniq -c
```

```text [নমুনা আউটপুট]
a normal page: 200 after 0.031688 s
the heavy report: 504 after 2.032691 s
a photo of 2 MB: 413 after 0.031407 s
the program is dead: 502 after 0.031296 s
      1 Connection refused
      1 too large body
      1 upstream timed out
```

| সংখ্যা | Receptionist যা বলছে | কোথায় দেখবেন |
| --- | --- | --- |
| `502` | "ভেতরের লোকটি নেই, বা কথা শুরু করেই লাইন কেটেছে" | Program চলছে কি? ঠিক port-এ? তার নিজের log |
| `504` | "আছে, কিন্তু আমার ধৈর্যের সীমার মধ্যে উত্তর দেয়নি" | Program কেন ধীর। সীমা (`proxy_read_timeout`) বাড়ানো শেষ উপায় |
| `413` | "জিনিসটি এত বড়, ভেতরেই নেব না" | nginx-এর `client_max_body_size`, শুরুতে মাত্র ১ MB |
| `500` | (এটি তার নয়, ভেতরের program-এর নিজের কথা) | Program-এর log |

`413` একটি মজার ফাঁদ: "ছোট ছবি ওঠে, বড় ছবি ওঠে না", আর program-এর log-এ **কোনো চিহ্নই নেই**, কারণ চাওয়াটি ভেতরে যায়ইনি। যেকোনো অদ্ভুত সংখ্যায় প্রথম প্রশ্ন: এটি কার মুখের কথা?

আর `504`-এ একটি নীরব বিপদ আছে। অতিথি "সময় শেষ" দেখলেন, কিন্তু ভেতরে report বানানো **চলছেই**। তিনি বিরক্ত হয়ে আবার চাপলেন, এবার দুটি চলছে। পাঁচবার চাপলে পাঁচটি। ভারী কাজ তাই পেছনে (queue-তে) পাঠিয়ে সঙ্গে সঙ্গে "কাজ শুরু হয়েছে" বলাই ভালো।

## বলুন তো?

(ক) Program-এর log-এ সব অতিথির ঠিকানা `172.17.0.1`। কোথায় চলছে বলে মনে হয়?
(খ) nginx বন্ধ করে দিলে অতিথি কী দেখবেন, `502`?
(গ) Program অতিথিকে link পাঠায় `http://127.0.0.1:3000/reset?...`। কেন?

::: details উত্তর দেখুন
**(ক)** Docker-এর ভেতরে। `172.17.0.1` হলো Docker-এর নিজের gateway, container-এর চোখে সবাই সেখান থেকেই আসে। রোগ একই, সারাইও একই: সামনের জনকে চিরকুট লিখতে হবে।

**(খ)** না। `502` বলার লোকটিই নেই। তিনি পাবেন `Connection refused`, কোনো HTTP সংখ্যাই নয়।

**(গ)** Program নিজের ঠিকানা জেনেছে `Host` থেকে, আর nginx তাকে শুরুতে সেখানেই ডাকছে `127.0.0.1:3000` নামে। আসল নামটি পৌঁছে দিতে হয়: `proxy_set_header Host $host;`। আর সামনে `https`, ভেতরে `http` হলে `X-Forwarded-Proto $scheme`-ও, নইলে program ভাববে সবাই তালা ছাড়া এসেছেন।
:::

## সাধারণ ভুল

**১. `X-Forwarded-For`-এর প্রথমটি নেওয়া।** প্রায় সব নমুনা code-এ তা-ই লেখা। সামনে নিজের একজন proxy থাকলে সত্যি **শেষেরটি**। দুজন থাকলে শেষ থেকে দ্বিতীয়। আপনার সামনে ঠিক কয়জন নিজের লোক আছে, গুনে নিন।

**২. `localhost` লেখা।** `proxy_pass http://localhost:3000`-এ `localhost` মানে কখনও `127.0.0.1`, কখনও IPv6-এর `::1`। Program একটিতে কান পেতে থাকলে মাঝে মাঝে `502` আসে, যার মাথামুণ্ডু নেই। সংখ্যা লিখুন।

**৩. সীমা বাড়িয়ে `504` সারানো।** ৬০ সেকেন্ডকে ৬০০ করলে বার্তাটি যায়, রোগ থাকে। আর ততক্ষণ প্রতিটি অপেক্ষারত অতিথি একটি করে লাইন আর জায়গা আটকে রাখেন।

## পাঁচ লাইনে সারাংশ

1. Reverse proxy website-এর receptionist: এক ঠিকানা আর এক দরজায় অনেক website, আলাদা করে `Host` দেখে।
2. ভেতরের program-এর চোখে সব অতিথিই proxy, তাই আসল ঠিকানা চিরকুটে (`X-Forwarded-For`) পাঠাতে হয়।
3. অতিথির আনা চিরকুট বিশ্বাস করবেন না; সবচেয়ে সামনের proxy সেটি মুছে নিজে লিখবে।
4. ভেতরের program শুধু `127.0.0.1`-এ বা ভেতরের network-এ কান পাতবে।
5. `502` মানে ভেতরের জন নেই, `504` মানে দেরি করছে, `413` মানে জিনিস বড়; তিনটিই proxy-র নিজের মুখের কথা।

## নিজেকে যাচাই করুন

**১. Deploy-এর সময় প্রতিবার ১০ সেকেন্ড `502` আসে। কেন, আর কীভাবে এড়াবেন?**

::: details উত্তর
পুরোনো program থেমে গেছে, নতুনটি এখনও দরজায় বসেনি, আর সেই ফাঁকে receptionist কাউকে পাচ্ছে না। সমাধান: নতুনটি আগে **পাশে** (যেমন ৩০০১-এ) চালু করুন, সাড়া দিচ্ছে কি না দেখুন, তারপর nginx-এর ঠিকানা বদলে reload দিন, শেষে পুরোনোটি থামান। [পরের অধ্যায়ের](./load-balancer) load balancer এই কাজটিকেই সহজ করে।
:::

**২. রাতে login-এর পাহারা একটি নির্দোষ ঠিকানাকে আটকাল, আর সকালে ৩০০ জন ক্রেতা ফোন করলেন। একই ঠিকানায় ৩০০ জন কীভাবে?**

::: details উত্তর
একটি mobile কোম্পানির বা ISP-র [CGNAT](./nat): হাজার গ্রাহক একই public ঠিকানা ভাগ করেন। তাই শুধু ঠিকানা দেখে আটকানো মোটা দাগের অস্ত্র। Account ধরে গুনুন, ঠিকানা ধরলে সীমা অনেক উঁচুতে রাখুন, আর আটকানোর সময় ছোট রাখুন।
:::

## হাতে-কলমে

সবচেয়ে ছোট reverse proxy নিজে লিখুন। `Host` দেখে `rinacafe.example`-কে ৩০০০-এ, `bookshop.example`-কে ৩০০১-এ পাঠাবে, আসল অতিথির ঠিকানা চিরকুটে **নতুন করে** লিখবে, আর ভেতরে কেউ না থাকলে `502` বলবে। শুধু `GET` হলেই চলবে।

::: details সমাধান
```python [proxy.py]
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOMS = {"rinacafe.example": 3000, "bookshop.example": 3001}


class Reception(BaseHTTPRequestHandler):
    def reply(self, status, body):
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        name = self.headers.get("Host", "").split(":")[0]
        if name not in ROOMS:
            return self.reply(404, b"nobody of that name works here\n")
        headers = {"Host": name, "X-Forwarded-For": self.client_address[0]}  # whatever the visitor wrote is dropped
        try:
            inside = HTTPConnection("127.0.0.1", ROOMS[name], timeout=2)
            inside.request("GET", self.path, headers=headers)
            answer = inside.getresponse()
            self.reply(answer.status, answer.read())
        except TimeoutError:
            self.reply(504, b"504: they are in, but they do not answer\n")
        except OSError:
            self.reply(502, b"502: there is nobody at that desk\n")

    def log_message(self, *args):
        pass


ThreadingHTTPServer(("", 8000), Reception).serve_forever()
```

```bash
on web python3 proxy.py &
sleep 0.5
on home curl -s http://bookshop.example:8000/
on home curl -s http://rinacafe.example:8000/
(on web python3 cafe.py 2> /dev/null &)
sleep 0.5
on home curl -s http://rinacafe.example:8000/
on home curl -s http://rinacafe.example:8000/report
on home curl -s -H "Host: nobody.example" http://rinacafe.example:8000/
```

```text [আউটপুট]
Books and tea
502: there is nobody at that desk
Rina Cafe
504: they are in, but they do not answer
nobody of that name works here
```

`cafe.py` মরা থাকতে `502`, চালু হতেই পাতা, আর ভারী report-এ `504`। চল্লিশ লাইনে nginx-এর হৃৎপিণ্ড। আসল nginx এর সাথে যোগ করে হাজার হাজার একসাথে আসা অতিথি, তালা, ধীর client-এর জন্য জমিয়ে রাখা, আর এক লাখ ছোট নিয়ম।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একই ঠিকানা আর port-এ দুটি website কীভাবে আলাদা হয়?
- সবাই একসাথে আটকে গিয়েছিলেন কেন? Programmer-এর নিজের কম্পিউটারে তা ধরা পড়েনি কেন?
- `X-Forwarded-For: 10.9.8.1, 192.0.2.50` পেলে কোনটি বিশ্বাস করবেন, কেন?
- `502` দেখে nginx restart দেওয়া কেন ভুল জায়গায় হাত দেওয়া?

---

**পরের অধ্যায়:** [Load balancer: এক দরজা, অনেক রান্নাঘর](./load-balancer)
