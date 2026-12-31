# ৩২. CDN: ক্রেতার পাশের গুদাম

> **এই অধ্যায় শেষে পারবেন:** দূরের website-কে কাছে এনে সময় মেপে দেখাতে, একজনের ব্যক্তিগত পাতা আরেকজনের কাছে চলে যাওয়ার মতো দুর্ঘটনা কেন হয় তা প্রমাণসহ বলতে, আর website বন্ধ থাকলেও ক্রেতাকে মেনু দেখাতে।
>
> **আগে জানা দরকার:** [HTTP cache](./http-cache), [Reverse proxy](./reverse-proxy)

## ঘটনাটি: করিমের পর্দায় মিতুর অর্ডার

রিনার website-এর server আমেরিকায়। বাংলাদেশ থেকে প্রতিটি যাওয়া-আসায় সিকি সেকেন্ডের মতো লেগে যায়। তাই রাফি একটি CDN চালু করলেন। এক ঘণ্টার কাজ, আর site হঠাৎ উড়তে লাগল। খুশি হয়ে তিনি একটি ঘরে টিক দিলেন: **"Cache everything"**।

বিকেলে করিমের ফোন, গলায় অস্বস্তি। "আমি 'আমার অর্ডার' খুললাম। দেখাচ্ছে মিতুর নাম, মিতুর ঠিকানা, মিতুর phone নম্বর।"

রাফি নিজের account খুললেন। মিতুর অর্ডার। Logout করে আবার login। মিতুর অর্ডার। Programmer দুই ঘণ্টা ধরে login-এর code পড়লেন। সেখানে কোনো ভুল নেই।

এটি কোনো বানানো ভয় নয়। ২০১৫ সালের বড়দিনে game-এর দোকান Steam-এ [ঠিক এই ঘটনাই ঘটেছিল](https://store.steampowered.com/oldnews/19852): cache-এর একটি ভুল নিয়মে login করা মানুষের পাতাও তাকে উঠে গিয়েছিল, আর প্রায় ৩৪,০০০ জনের পাতা অন্যদের চোখে পড়ার ঝুঁকিতে ছিল।

## সহজ উপমা: পাড়ার গুদাম

কারখানা চট্টগ্রামে, ক্রেতা দিনাজপুরে। প্রতিটি বিস্কুটের প্যাকেট চট্টগ্রাম থেকে আনলে দুই দিন। তাই কোম্পানি প্রতিটি জেলায় একটি **গুদাম** রাখে। প্রথমজন চাইলে গুদাম কারখানা থেকে আনায়, আর কয়েকটি বাড়তি রেখে দেয়। পরের একশোজন পান পাড়া থেকেই।

বিস্কুটে এটি দারুণ চলে, কারণ সবার প্যাকেট একই। এবার ভাবুন, একজন গুদামে এসে বললেন, "আমার নামের **চিঠিটি** দিন।" গুদামের লোক চিঠি আনিয়ে তাঁকে দিলেন, আর অভ্যাসমতো একটি কপি তাকে রেখে দিলেন, গায়ে লেখা "চিঠি"। পরের জন এসে বললেন, "আমার নামের চিঠিটি দিন"...

**CDN** (content delivery network) মানে পৃথিবীজুড়ে ছড়ানো এমন শত শত গুদাম। প্রতিটির নাম **edge**। আর কারখানা, মানে আপনার নিজের server, তার নাম **origin**। ভেতরে সে আর কিছু নয়: একটি [reverse proxy](./reverse-proxy), যার [স্মৃতি](./http-cache) আছে, আর যে আপনার ক্রেতার কাছাকাছি থাকে।

## ল্যাবে: ২০০ মিলিসেকেন্ড দূরের কারখানা

```bash
lab cdn
```

```text [আউটপুট]
the website (origin.rinacafe.example, 198.51.100.80) is 200 ms away. A CDN's server, edge (192.0.2.200), is next door.
The name rinacafe.example now leads to edge.
```

Origin-এ একটি ছোট program। মেনু সবার জন্য এক, আর `/my-orders` দেখে cookie, কে এসেছেন:

```python [origin.py]
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

CAREFUL = "careful" in sys.argv
ORDERS = {"mitu": "Mitu, 017xx-xxx101: 2 tea", "karim": "Karim, 017xx-xxx102: 1 cake"}


class Origin(BaseHTTPRequestHandler):
    def do_GET(self):
        who = self.headers.get("Cookie", "").removeprefix("user=")
        if self.path == "/my-orders":
            text, rule = ORDERS.get(who, "please log in"), "private, no-store"
        else:
            text, rule = "tea 25, coffee 60", "public, max-age=0, s-maxage=3"
        body = (text + "\n").encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        if CAREFUL:
            self.send_header("Cache-Control", rule)
        self.end_headers()
        self.wfile.write(body)
        print(self.path, flush=True)  # the diary of the origin

    def log_message(self, *args):
        pass


ThreadingHTTPServer.request_queue_size = 100  # a longer bench at the door, for the crowd later on
ThreadingHTTPServer(("", 80), Origin).serve_forever()
```

আর edge-এর নিয়মাবলি, "Cache everything" টিকসহ:

```text [edge.conf]
pid /run/nginx/edge.pid;
events {}
http {
  access_log off;
  proxy_cache_path /tmp/edge keys_zone=shelf:1m;
  server {
    listen 80;
    location / {
      proxy_pass http://198.51.100.80;
      proxy_set_header Host $host;
      proxy_cache shelf;
      proxy_cache_key $host$request_uri;
      proxy_cache_valid 200 10m;
      add_header X-Cache $upstream_cache_status;
    }
  }
}
```

`proxy_cache` মানে উত্তরগুলো `shelf` নামের তাকে রাখো। `proxy_cache_key` মানে তাকের গায়ে কী **লেখা** থাকবে: এখানে website-এর নাম আর পথ। `proxy_cache_valid 200 10m` হলো সেই টিক: যা-ই আসুক, `200` হলে দশ মিনিট রাখো। আর `X-Cache` দিয়ে সে জানাবে তাক থেকে দিল (`HIT`), না কারখানা থেকে আনল (`MISS`)।

```bash
edge() { on edge nginx -e /tmp/edge.err -c "$PWD/edge.conf" -s stop 2> /dev/null; sleep 0.3; rm -rf /tmp/edge; on edge nginx -e /tmp/edge.err -c "$PWD/edge.conf"; sleep 0.3; }
origin() { pkill -f origin.py; sleep 0.2; (on web python3 origin.py "$@" >> /tmp/diary 2> /dev/null &); sleep 0.4; }
origin; edge
look() { on home curl -s -o /dev/null -w "%{time_total} s  %header{x-cache}\n" "$1"; }
echo "straight to the origin: $(look http://origin.rinacafe.example/menu)"
for n in 1 2 3; do echo "through the edge:       $(look http://rinacafe.example/menu)"; done
```

```text [নমুনা আউটপুট]
straight to the origin: 0.591736 s
through the edge:       0.398018 s  MISS
through the edge:       0.011017 s  HIT
through the edge:       0.011014 s  HIT
```

সরাসরি গেলে প্রায় আধ সেকেন্ড: নাম খোঁজা, হাত মেলানো, তারপর চাওয়া। Edge দিয়ে প্রথমবার `MISS`, কারখানা পর্যন্ত যেতে হয়েছে, তাই লাভ সামান্য। তারপর `HIT`, আর সময় নেমে এল প্রায় পঞ্চাশ ভাগের এক ভাগে। Server একই, code একই, শুধু **দূরত্ব** কমেছে। আলোর গতি বাড়ানো যায় না, জিনিস কাছে আনা যায়।

## রহস্যের সমাধান: তাকের গায়ে ভুল লেখা

বিকেলের ঘটনা। প্রথমে মিতু, তারপর করিম, দুজনেই নিজের cookie নিয়ে:

```bash
orders() { on $1 curl -s -D /tmp/head -H "Cookie: user=$2" http://rinacafe.example/my-orders; grep X-Cache /tmp/head; }
echo "-- Mitu asks";  orders counter mitu
echo "-- Karim asks"; orders home karim
echo "-- the origin was asked for it: $(grep -c my-orders /tmp/diary) time(s)"
```

```text [আউটপুট]
-- Mitu asks
Mitu, 017xx-xxx101: 2 tea
X-Cache: MISS
-- Karim asks
Mitu, 017xx-xxx101: 2 tea
X-Cache: HIT
-- the origin was asked for it: 1 time(s)
```

করিম পেলেন মিতুর নাম আর phone নম্বর, আর পাশেই লেখা `X-Cache: HIT`। Origin-এর খাতায় চাওয়া **একটি**। মানে করিমের চাওয়া আপনার program পর্যন্ত পৌঁছায়ইনি। Programmer দুই ঘণ্টা যে code পড়েছেন, সেটি চলেইনি।

তাকের গায়ে লেখা ছিল `rinacafe.example/my-orders`। কার, তা লেখা ছিল না। আর যে ঘরে টিক দেওয়া হয়েছিল, সেটি edge-কে বলেছিল "সবই বিস্কুট"।

দোষ অবশ্য দুজনের। Origin-ও চুপ ছিল, কোনো `Cache-Control` দেয়নি। সারাইয়ের নিয়ম দুটি:

1. **Origin প্রতিটি উত্তরে বলবে** জিনিসটি কার জন্য: ব্যক্তিগত হলে `private, no-store`।
2. **Edge নিজে থেকে কিছু রাখবে না**, শুধু যেখানে origin স্পষ্ট অনুমতি দিয়েছে (`s-maxage`, `public`)।

```bash
sed -i '/proxy_cache_valid/d' edge.conf
origin careful; edge
echo "-- Mitu asks";  orders counter mitu
echo "-- Karim asks"; orders home karim
echo "-- the menu"; for n in 1 2; do look http://rinacafe.example/menu | cut -d' ' -f4; done
```

```text [আউটপুট]
-- Mitu asks
Mitu, 017xx-xxx101: 2 tea
X-Cache: MISS
-- Karim asks
Karim, 017xx-xxx102: 1 cake
X-Cache: MISS
-- the menu
MISS
HIT
```

প্রত্যেকে নিজেরটি পেলেন, দুবারই `MISS`, আর মেনু আগের মতোই তাক থেকে। **ব্যক্তিগত জিনিস ধীর হোক, ভুল হাতে না যাক।**

আর যা ঘটে গেছে তার জন্য? সঙ্গে সঙ্গে CDN-এর panel থেকে **purge everything**, তারপর হিসাব: ওই কয়েক ঘণ্টায় কারা `/my-orders` খুলেছিলেন, কার তথ্য কে দেখেছেন, আর তাঁদের জানানো। এটি এখন একটি নিরাপত্তার ঘটনা, কেবল bug নয়।

## তাকের গায়ে বেশি লিখলেও বিপদ

উল্টো দিকের সমস্যাটি নিরীহ, কিন্তু সবখানে:

```bash
look http://rinacafe.example/menu > /dev/null
for link in "/menu" "/menu?from=facebook" "/menu?from=email" "/menu?from=facebook"; do echo "$(look "http://rinacafe.example$link" | cut -d' ' -f4)  $link"; done
```

```text [আউটপুট]
HIT  /menu
MISS  /menu?from=facebook
MISS  /menu?from=email
HIT  /menu?from=facebook
```

মেনু একটিই, কিন্তু প্রতিটি আলাদা link-এর জন্য edge আলাদা কপি আনাচ্ছে। Facebook প্রতিটি click-এ একটি আলাদা `fbclid=...` জুড়ে দেয়, তাই campaign-এর দিন **প্রতিটি** ক্রেতা `MISS`, আর সব চাপ origin-এ, ঠিক যেদিন cache সবচেয়ে দরকার। CDN-এর setting-এ বলে দিন কোন ঘরগুলো উপেক্ষা করবে।

ভালো cache মাপার সংখ্যাটির নাম **hit ratio**: একশোটির মধ্যে কয়টি তাক থেকে গেল। ৯০% থেকে ৯৫% হলে শুনতে সামান্য লাভ, কিন্তু origin-এর চোখে চাপ **অর্ধেক**: ১০টির জায়গায় ৫টি।

## সবাই একসাথে দরজায়

মেয়াদ ফুরানোর মুহূর্তটি বিপজ্জনক। ধরুন সেকেন্ডে পঞ্চাশজন মেনু দেখছেন, আর এইমাত্র তাকের কপিটির মেয়াদ শেষ হলো। Origin ২০০ মিলিসেকেন্ড দূরে। নতুন কপি আসার আগে যাঁরা চাইবেন তাঁরা **সবাই** দেখবেন তাক খালি:

```bash
rush() {
  sleep 4.2; : > /tmp/diary
  on home curl -s -o /dev/null --parallel --parallel-immediate --parallel-max 50 "http://rinacafe.example/menu#[1-50]"
  sleep 0.5; echo "50 customers, the origin was asked $(grep -c menu /tmp/diary) times"
}
rush
sed -i 's/proxy_cache shelf;/&\n      proxy_cache_lock on;\n      proxy_cache_use_stale error timeout updating;/' edge.conf; edge
look http://rinacafe.example/menu > /dev/null
rush
```

```text [নমুনা আউটপুট]
50 customers, the origin was asked 50 times
50 customers, the origin was asked 1 times
```

প্রথমবার পঞ্চাশজনের প্রায় সবাই একসাথে কারখানায় ছুটেছেন। দ্বিতীয়বার গেছেন মাত্র একজন। এর নাম **cache stampede** (পদদলন)। Origin দুর্বল হলে এতেই সে শুয়ে পড়ে, আর শুয়ে পড়লে তাক আর ভরে না, তাই সবাই আবার ছোটেন। `proxy_cache_lock on` বলে, "একজন আনতে গেছেন, বাকিরা একটু দাঁড়ান"। আর `updating` বলে, "দাঁড়ানোরও দরকার নেই, এক মুহূর্ত পুরোনোটিই নিন"।

ওই একই লাইনের `error timeout` অংশটি আরেকটি উপহার দেয়:

```bash
pkill -f origin.py; sleep 4.2
on home curl -s -w "%{http_code} %header{x-cache}\n" http://rinacafe.example/menu
on home curl -s -o /dev/null -w "%{http_code}  my-orders\n" http://rinacafe.example/my-orders
```

```text [আউটপুট]
tea 25, coffee 60
200 STALE
502  my-orders
```

Origin মরা, মেয়াদও শেষ, তবু ক্রেতা মেনু পেলেন। `STALE` মানে "বাসি, কিন্তু কিছু না থাকার চেয়ে ভালো"। ব্যক্তিগত পাতা অবশ্য `502`, আর সেটিই উচিত। রাত ৩টার বিভ্রাটে এই একটি লাইন অনেক ঘুম বাঁচায়।

## কাছের গুদামটি খুঁজে দেয় কে?

ক্রেতা লেখেন একই নাম, অথচ Dhaka-র জন পৌঁছান Dhaka-র edge-এ, London-এর জন London-এ। দুটি উপায় চালু আছে:

- **DNS দিয়ে:** CDN-এর name server দেখে প্রশ্নটি কোন এলাকার resolver থেকে এল, আর কাছের edge-এর ঠিকানা বলে। তাই আপনাকে নিজের নামে একটি `CNAME` বসাতে হয়, নয়তো name server-ই তাদের হাতে দিতে হয়।
- **Anycast দিয়ে:** পৃথিবীর সব edge **একই** IP ঠিকানা দাবি করে, আর internet-এর রাস্তাই আপনাকে সবচেয়ে কাছেরটিতে নিয়ে যায়। কীভাবে, আর "কাছের" কথাটি কেন পুরো সত্যি নয়, তা [অধ্যায় ৪৭-এ](./internet-map) নিজে চালিয়ে দেখবেন।

সাধারণ CDN এর সাথে আরও দেয়: আক্রমণের ঢেউ সামলানো (হাজার গুদামে ভাগ হয়ে যায়), TLS আর HTTP/3 ক্রেতার কাছেই শেষ করা, আর origin পর্যন্ত আগে থেকে খোলা গরম লাইন। শেষেরটির জন্য `MISS` পাতাও প্রায়ই সরাসরি যাওয়ার চেয়ে দ্রুত হয়।

## বলুন তো?

(ক) CDN বসানোর পরেও চোর সরাসরি origin-এ আক্রমণ করছে। সে ঠিকানা পেল কোথায়, আর কী করবেন?
(খ) দাম বদলালেন, purge দিলেন, তবু একজন ক্রেতা পুরোনো দাম দেখেন। কোন তাকটি বাকি?
(গ) `Set-Cookie` সহ একটি পাতা edge মনে রাখলে কী হতে পারে?

::: details উত্তর দেখুন
**(ক)** পুরোনো DNS-এর নথি থেকে (অনেক site তা জমিয়ে রাখে), বা `mail.`-এর মতো অন্য নাম থেকে, যেটি একই server-এ। সমাধান: firewall-এ origin-এর দরজা শুধু CDN-এর ঠিকানাগুলোর জন্য খোলা রাখুন। পারলে origin-এর IP-ও বদলে নিন।

**(খ)** তাঁর নিজের browser-এর। Purge শুধু গুদাম খালি করে, ক্রেতার ফ্রিজ নয়। তাই আমাদের `origin.py` মেনুতে লিখেছে `max-age=0, s-maxage=3`: browser প্রতিবার জিজ্ঞেস করবে, আর গুদাম (যেটি আপনি purge করতে পারেন) মনে রাখবে।

**(গ)** সবাই একই login cookie পাবেন, মানে সবাই **একই মানুষ** হয়ে যাবেন। অর্ডার দেখা তো ছোট ব্যাপার, এবার বদলানোও যাবে। বেশির ভাগ CDN আর nginx `Set-Cookie` দেখলে নিজে থেকে রাখে না, কিন্তু "cache everything" সেই পাহারাও সরাতে পারে।
:::

## সাধারণ ভুল

**১. "Cache everything" দিয়ে শুরু করা।** উল্টো দিক থেকে শুরু করুন: কিছুই নয়, তারপর ছাপ দেওয়া ছবি আর CSS, তারপর ভেবেচিন্তে সবার জন্য এক এমন পাতা। ব্যক্তিগত পথগুলো কখনও না।

**২. একজন হয়ে পরীক্ষা করা।** এই bug একা একা ধরা **অসম্ভব**, নিজের পাতা নিজে পেলে সব ঠিকই লাগে। দুটি আলাদা account, দুটি আলাদা browser, একই পাতা পরপর। প্রতিটি deploy-এর পরীক্ষায় এটি রাখুন।

**৩. CDN-কে ধীর server-এর ওষুধ ভাবা।** `MISS` আর ব্যক্তিগত পাতা origin-এর গতিতেই চলে। CDN দূরত্ব সারায়, ধীর query সারায় না।

## পাঁচ লাইনে সারাংশ

1. CDN হলো ক্রেতার কাছে বসানো, স্মৃতিওয়ালা reverse proxy; `HIT` হলে দূরের server পর্যন্ত যেতেই হয় না।
2. Cache key-তে যা লেখা নেই, edge তা জানে না; "কার" লেখা না থাকলে একজনেরটি আরেকজন পাবেন।
3. Origin প্রতিটি উত্তরে স্পষ্ট বলবে: ব্যক্তিগত হলে `private, no-store`, সবার হলে `s-maxage`।
4. মেয়াদ ফুরানোর মুহূর্তে সবাই একসাথে origin-এ ছোটেন; একজনকে পাঠান, বাকিদের বাসিটি দিন।
5. `X-Cache` আর origin-এর log পাশাপাশি রাখলে বোঝা যায় উত্তরটি কে দিয়েছে।

## নিজেকে যাচাই করুন

**১. Hit ratio রাতারাতি ৯৪% থেকে ৩১%। কেউ CDN-এ হাত দেননি। কোথায় তাকাবেন?**

::: details উত্তর
কাল কী deploy হয়েছে। সবচেয়ে চেনা তিনটি কারণ: প্রতিটি উত্তরে এখন একটি `Set-Cookie` যাচ্ছে (কোনো নতুন library), link-এ এলোমেলো একটি অংশ যোগ হয়েছে (`?t=<এখনকার সময়>`), বা `Vary: User-Agent`-এর মতো কিছু, যাতে প্রতিটি browser-এর জন্য আলাদা কপি লাগে। একই পাতা দুবার `curl -I` করে header মেলান।
:::

**২. Origin একদিন ভুল করে `500`-এর জায়গায় একটি খালি পাতা `200` দিয়ে পাঠাল, দুই মিনিট। CDN-এ কী হলো?**

::: details উত্তর
CDN সেটিকে বৈধ পাতা ভেবে তাকে তুলেছে, আর মেয়াদ পর্যন্ত সবাইকে খালি পাতা দিয়েছে, origin ঠিক হওয়ার **পরেও**। দুই মিনিটের ভুল হয়ে গেছে দশ মিনিটের বা এক দিনের। এ কারণেই [HTTP অধ্যায়ে](./http-basics) বলেছিলাম: ভুল হলে সংখ্যাতেই ভুল বলুন।
:::

## হাতে-কলমে

নিজের ছোট্ট CDN লিখুন। শুধু তা-ই তাকে রাখবে, যার জন্য origin `s-maxage` দিয়েছে। `private` হলে কখনও নয়। কিছু লেখা না থাকলেও নয়। আর origin মরে গেলে, তাকে বাসি কিছু থাকলে সেটি দেবে।

::: details সমাধান
```python [shelf.py]
import re
import time
from http.client import HTTPConnection, HTTPException
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

shelf = {}  # path -> (good until, text)


class Edge(BaseHTTPRequestHandler):
    def fetch(self):
        line = HTTPConnection("198.51.100.80", timeout=2)
        line.request("GET", self.path, headers={"Cookie": self.headers.get("Cookie", "")})
        reply = line.getresponse()
        text, rule = reply.read(), reply.headers.get("Cache-Control", "")
        allowed = re.search(r"s-maxage=(\d+)", rule)
        if reply.status == 200 and allowed and "private" not in rule and "no-store" not in rule:
            shelf[self.path] = (time.time() + int(allowed[1]), text)
        return reply.status, text

    def do_GET(self):
        until, text = shelf.get(self.path, (0, None))
        status, how = 200, "HIT"
        if time.time() > until:
            try:
                (status, text), how = self.fetch(), "MISS"
            except (OSError, HTTPException):
                status, text, how = (200, text, "STALE") if text else (502, b"the shop is far away and silent\n", "NONE")
        self.send_response(status)
        self.send_header("Content-Length", str(len(text)))
        self.send_header("X-Cache", how)
        self.end_headers()
        self.wfile.write(text)

    def log_message(self, *args):
        pass


ThreadingHTTPServer(("", 8000), Edge).serve_forever()
```

```bash
(on edge python3 shelf.py 2> /dev/null &); origin careful
ask() { on home curl -s -w "   %{http_code} %header{x-cache}\n" -H "Cookie: user=$1" "http://rinacafe.example:8000$2" | paste -s -d' '; }
ask mitu /menu; ask karim /menu
ask mitu /my-orders; ask karim /my-orders
pkill -f origin.py; sleep 4.2
ask karim /menu; ask karim /my-orders
```

```text [আউটপুট]
tea 25, coffee 60    200 MISS
tea 25, coffee 60    200 HIT
Mitu, 017xx-xxx101: 2 tea    200 MISS
Karim, 017xx-xxx102: 1 cake    200 MISS
tea 25, coffee 60    200 STALE
the shop is far away and silent    502 NONE
```

মেনু ভাগ হলো, চিঠি ভাগ হলো না, আর origin মরার পরেও মেনু চলল। বড় CDN-রা এর সাথে যোগ করে হাজার শহর, তাক ভরে গেলে কোনটি ফেলতে হবে তার হিসাব, আর একটি purge কয়েক সেকেন্ডে পুরো পৃথিবীতে পৌঁছানোর ব্যবস্থা।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- করিম মিতুর অর্ডার দেখলেন, অথচ login-এর code নির্দোষ। প্রমাণ কোন দুটি জিনিস?
- Hit ratio ৯০ থেকে ৯৫ হলে origin-এর চাপ কত কমে?
- Stampede কী, আর কোন দুটি setting তা সামলায়?
- কেন দুটি account দিয়ে পরীক্ষা না করলে এই bug ধরা পড়ে না?

---

**পরের পাতা:** [Part 4 রিভিশন: ছয়টি বিকল দরজা](./part4-review)
