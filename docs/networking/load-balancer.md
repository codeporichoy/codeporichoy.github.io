# ৩০. Load balancer: এক দরজা, অনেক রান্নাঘর

> **এই অধ্যায় শেষে পারবেন:** কয়েকটি server-এ কাজ ভাগ করে দিতে, "প্রতি তিনবারে একবার error" দেখে সঙ্গে সঙ্গে কারণ আন্দাজ করতে, নষ্ট server-কে নিজে নিজে বাদ দেওয়ার ব্যবস্থা করতে, আর একজন অতিথিকেও না হারিয়ে নতুন version চালু করতে।
>
> **আগে জানা দরকার:** [Reverse proxy](./reverse-proxy), [HTTP](./http-basics)

## ঘটনাটি: Refresh দিলেই ঠিক হয়

ঈদের আগে রিনা একটির জায়গায় তিনটি server নিলেন। বৃহস্পতিবার থেকে ক্রেতারা বলছেন, "মাঝে মাঝে error আসে, refresh দিলে ঠিক হয়ে যায়।"

রাফি দশবার খুলে দেখলেন, তিনবার error। Programmer-কে ডাকলেন। তিনি পরপর দুবার খুললেন, দুবারই ঠিক। "Cache মুছুন", বলে চলে গেলেন।

শুক্রবার তুহিন ভিড়ের জন্য load balancer-এর একটি setting বদলালেন: "যার হাতে কাজ সবচেয়ে কম, তাকে দাও"। শুনতে দারুণ বুদ্ধির কথা। পাঁচ মিনিটের মধ্যে দশজনে আটজন error দেখতে লাগলেন।

দুটি ঘটনার পেছনে একই server। প্রথমটি বোঝা সহজ। দ্বিতীয়টি বুঝলে আপনি load balancer সত্যিই বুঝলেন।

## সহজ উপমা: বিয়েবাড়ির পরিবেশন

বিয়েবাড়িতে তিনটি রান্নাঘর, আর দরজায় একজন মানুষ, যিনি অতিথিদের বলেন কোন রান্নাঘরের লাইনে দাঁড়াতে। তাঁর হাতে কয়েকটি নিয়ম:

- **পালা করে** (round robin): এক, দুই, তিন, আবার এক।
- **যেখানে লাইন ছোট** (least connections): ধীর রান্নাঘরের লাইন লম্বা হয়, তাই সেখানে কম যায়।
- **চেহারা দেখে** (hash): একই মানুষ সব সময় একই রান্নাঘরে।

আর তাঁর সবচেয়ে জরুরি কাজটি নিয়মে লেখা থাকে না: কোনো রান্নাঘরে আগুন লাগলে সেখানে **আর কাউকে না পাঠানো**। সেটি তিনি জানবেন কীভাবে?

## ল্যাবে: তিন রান্নাঘর

```python [kitchen.py]
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

name, broken = sys.argv[1], "broken" in sys.argv
cart = []


class Kitchen(BaseHTTPRequestHandler):
    def answer(self, status, text):
        body = (text + "\n").encode()
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if broken:  # its database password is wrong: it fails, and it fails at once
            self.answer(500, f"error from {name}")
        elif self.path.startswith("/add/"):
            cart.append(self.path[5:])
            self.answer(200, f"your cart: {cart}")
        else:
            time.sleep(0.1)  # real work
            self.answer(200, f"menu from {name}")

    def log_message(self, *args):
        pass


ThreadingHTTPServer(("", 3000), Kitchen).serve_forever()
```

```text [farm.conf]
pid /run/nginx/front.pid;
events {}
http {
  log_format who '$status $upstream_addr';
  access_log /var/log/nginx/shop.log who;
  upstream kitchens {
    server 198.51.100.81:3000;
    server 198.51.100.82:3000;
    server 198.51.100.83:3000;
  }
  server {
    listen 80;
    server_name rinacafe.example;
    location / {
      proxy_pass http://kitchens;
    }
  }
}
```

গত অধ্যায়ের `proxy_pass`-ই, শুধু এক ঠিকানার জায়গায় একটি **দল** (`upstream`)।

```bash
lab farm
cook() { pkill -f "kitchen.py $1" 2> /dev/null; sleep 0.2; (on $1 python3 kitchen.py "$@" 2> /dev/null &); sleep 0.4; }
cook app1; cook app2; cook app3
front farm.conf
for n in 1 2 3 4 5 6; do on home curl -s http://rinacafe.example/; done
```

```text [আউটপুট]
web (198.51.100.80) is the door. Behind it: app1 .81, app2 .82, app3 .83. Nothing runs on them yet.
menu from app1
menu from app2
menu from app3
menu from app1
menu from app2
menu from app3
```

কিছু না বললে nginx পালা করে দেয়। এবার তৃতীয়টিকে অসুস্থ করি, ঠিক রিনার মতো: নতুন server-এ database-এর password বসাতে কেউ ভুলে গেছেন।

```bash
cook app3 broken
for n in 1 2 3 4 5 6; do on home curl -s http://rinacafe.example/; done
```

```text [আউটপুট]
menu from app1
menu from app2
error from app3
menu from app1
menu from app2
error from app3
```

ঠিক প্রতি তৃতীয়জন। এই **ছন্দটি** চিনে রাখুন। "মাঝে মাঝে error" নালিশে প্রথম প্রশ্ন: *কত ভাগ?* তিনটি server-এ এক-তৃতীয়াংশ, চারটিতে এক-চতুর্থাংশ হলে আর কিছু খুঁজতে হয় না, একজন অসুস্থ। Programmer দুবার খুলে দুবারই ভালো দুজনকে পেয়েছিলেন।

প্রমাণ log-এ, যদি আগে থেকে লেখার ব্যবস্থা থাকে। আমাদের `log_format`-এ `$upstream_addr` সেটিই করছে, কে উত্তর দিয়েছে তা টুকে রাখছে:

```bash
sort /var/log/nginx/shop.log | uniq -c
```

```text [আউটপুট]
      4 200 198.51.100.81:3000
      4 200 198.51.100.82:3000
      2 200 198.51.100.83:3000
      2 500 198.51.100.83:3000
```

`500`-গুলো সব `.83` থেকে। এই একটি ঘর log-এ না থাকলে এমন তদন্তে দিন যায়।

## তুহিনের বুদ্ধি কেন উল্টো হলো

এবার `least_conn`: যার হাতে চালু কাজ সবচেয়ে কম, তাকে দাও। আগে পালা করে, পরে এই নিয়মে, দুবারই ভিড় একই: ১২০টি চাওয়া, একসাথে ৬টি করে:

```bash
crowd() {
  : > /var/log/nginx/shop.log
  on home curl -s -o /dev/null --parallel --parallel-max 6 "http://rinacafe.example/?[1-120]"
  sort /var/log/nginx/shop.log | uniq -c
}
echo "-- in turns"; crowd
sed -i 's/upstream kitchens {/&\n    least_conn;/' farm.conf; front farm.conf
echo "-- to the shortest queue"; crowd
```

```text [নমুনা আউটপুট]
-- in turns
     40 200 198.51.100.81:3000
     40 200 198.51.100.82:3000
     40 500 198.51.100.83:3000
-- to the shortest queue
      9 200 198.51.100.81:3000
      8 200 198.51.100.82:3000
    103 500 198.51.100.83:3000
```

একই অসুস্থ server, কিন্তু এবার সে প্রায় সব চাওয়া টেনে নিয়েছে। কারণটি ভেবে দেখুন। সুস্থ রান্নাঘর একটি কাজে ০.১ সেকেন্ড নেয়। অসুস্থটি কিছুই করে না, সঙ্গে সঙ্গে বলে "error"। তাই তার হাত **সব সময় খালি**। দরজার মানুষটি দেখেন, "বাহ, তিন নম্বরে তো লাইনই নেই!", আর সবাইকে সেদিকে পাঠান। যে যত দ্রুত ব্যর্থ হয়, সে তত বেশি কাজ পায়।

এর নাম অনেকে দেন **black hole**। শিক্ষা: কাজ ভাগের নিয়ম আর **স্বাস্থ্য দেখা** দুটি আলাদা জিনিস। প্রথমটি যত চালাকই হোক, দ্বিতীয়টি ছাড়া বিপদ।

## কে অসুস্থ, জানব কীভাবে

**প্রথম উপায়, ঠেকে শেখা** (passive check): আসল অতিথিকে পাঠাও, ব্যর্থ হলে মনে রাখো, আর তাঁকে চুপচাপ অন্য কারও কাছে নিয়ে যাও। nginx শুরু থেকেই এটি করে, কিন্তু শুধু যখন server একেবারে সাড়া দেয় না। `500` তার চোখে একটি বৈধ উত্তর। তাকে বলে দিতে হয়:

```bash
sed -i -e 's/:3000;/:3000 max_fails=2 fail_timeout=10s;/' \
  -e 's/proxy_pass http:..kitchens;/&\n      proxy_next_upstream error timeout http_500 http_502 http_503;\n      proxy_connect_timeout 1s;/' farm.conf
front farm.conf
crowd
```

```text [নমুনা আউটপুট]
     59 200 198.51.100.81:3000
     59 200 198.51.100.82:3000
      1 200 198.51.100.83:3000, 198.51.100.81:3000
      1 200 198.51.100.83:3000, 198.51.100.82:3000
```

অতিথিরা একজনও error দেখেননি, সব `200`। কয়েকটি লাইনে `.83, .82` ধরনের জোড়া থাকলে তার মানে: প্রথমে অসুস্থজনের কাছে গিয়েছিল, ব্যর্থ হয়ে অন্যজনের কাছে। দুবার ব্যর্থ হতেই (`max_fails=2`) `.83` দশ সেকেন্ডের (`fail_timeout`) জন্য বাদ। তারপর আবার একটি সুযোগ পাবে।

একটি ভালো স্বভাব খেয়াল করুন: nginx `POST` এভাবে দ্বিতীয়জনের কাছে পাঠায় না। কারণ প্রথমজন হয়তো অর্ডারটি নিয়ে **তারপর** ব্যর্থ হয়েছে, আবার পাঠালে দুটি অর্ডার। [HTTP অধ্যায়ের](./http-basics) idempotent কথাটি এখানেই কাজে লাগে।

**দ্বিতীয় উপায়, নাড়ি দেখা** (active check): প্রতি কয়েক সেকেন্ডে load balancer নিজেই প্রতিটি server-এ একটি বিশেষ পাতা চায়, সাধারণত `/health`। অতিথিকে ঠেকতে হয় না। HAProxy আর cloud-এর load balancer এটি করে; বিনা মূল্যের nginx-এ নেই।

`/health`-এ কী দেখবেন, সেটি একটি সূক্ষ্ম সিদ্ধান্ত। শুধু "আমি বেঁচে আছি" বললে আমাদের `app3` পাস করে যেত। আবার প্রতিবার database দেখলে আরেক বিপদ: database এক মুহূর্ত হোঁচট খেলে **সবাই একসাথে** "আমি অসুস্থ" বলবে, আর load balancer সবাইকে বাদ দেবে। ছোট হোঁচট হয়ে যাবে পুরো বন্ধ। মাঝামাঝি পথ: শুরুতে (চালু হওয়ার সময়) সব মেলান, পরে শুধু নিজের ভেতরের অবস্থা।

### যে একেবারেই চুপ

অসুস্থ server অন্তত কথা বলে। বিদ্যুৎ চলে যাওয়া server কিছুই বলে না। `app1`-কে নীরব করি:

```bash
cook app3
on app1 nft add table inet dead
on app1 nft 'add chain inet dead in { type filter hook input priority 0; policy drop; }'
sleep 10
for n in 1 2 3 4 5 6; do on home curl -s -w "%{time_total}  " -o /dev/null http://rinacafe.example/; done; echo
```

```text [নমুনা আউটপুট]
1.152896  0.133993  0.131938  1.133125  0.132371  0.132680
```

দু-একজন অতিথি এক সেকেন্ড বেশি বসেছেন, তারপর সবাই দ্রুত। ওই এক সেকেন্ডটি আমাদের লেখা `proxy_connect_timeout 1s`। না লিখলে সেটি **৬০ সেকেন্ড**। একই data center-এ কেউ এক সেকেন্ডে দরজা না খুললে সে নেই, তাই এই সংখ্যাটি ছোট রাখুন।

## হারানো ঝুড়ি

সব server সুস্থ। একজন ক্রেতা ঝুড়িতে তিনটি জিনিস রাখলেন:

```bash
on app1 nft delete table inet dead; sleep 10
sed -i '/least_conn;/d' farm.conf; front farm.conf
for item in tea coffee cake; do on home curl -s http://rinacafe.example/add/$item; done
```

```text [আউটপুট]
your cart: ['tea']
your cart: ['coffee']
your cart: ['cake']
```

তিনটি জিনিস, তিনটি আলাদা ঝুড়ি। কারণ `kitchen.py` ঝুড়ি রাখে **নিজের স্মৃতিতে**, আর প্রতিবার দরজা খুলেছেন আলাদা মানুষ। একটি server থাকতে এই ভুল কখনও ধরা পড়ে না, দ্বিতীয়টি যোগ করার দিনই ধরা পড়ে।

দুটি পথ:

1. **একই অতিথিকে একই জনের কাছে** পাঠানো (sticky session)। `upstream`-এ `ip_hash;` লিখলেই হয়। দ্রুত ওষুধ, কিন্তু ওই server মরলে ঝুড়িও মরল। আর এক ঠিকানার পেছনে হাজার মানুষ ([CGNAT](./nat)) থাকলে তাঁরা সবাই একজনের ঘাড়ে।
2. **ঝুড়িটি server-এর বাইরে** রাখা: database, Redis, বা অতিথির নিজের cookie-তে (সই করা)। তখন যে-ই দরজা খুলুক, ফল এক। একে বলে **stateless** server, আর দীর্ঘমেয়াদে এটিই ঠিক পথ।

```bash
sed -i 's/upstream kitchens {/&\n    ip_hash;/' farm.conf; front farm.conf
for item in tea coffee cake; do on home curl -s http://rinacafe.example/add/$item; done
```

```text [আউটপুট]
your cart: ['tea', 'tea']
your cart: ['tea', 'tea', 'coffee']
your cart: ['tea', 'tea', 'coffee', 'cake']
```

(প্রথম দিকের জিনিসটি আগের পরীক্ষা থেকে ওই server-এর স্মৃতিতে রয়ে গেছে। আর হ্যাঁ, আমাদের খেলনায় সব ক্রেতার একটিই ঝুড়ি!)

## কোন তলায় দাঁড়িয়ে ভাগ করে

| | Layer 4 | Layer 7 |
| --- | --- | --- |
| কী দেখে | শুধু ঠিকানা আর port | পুরো HTTP: নাম, পথ, cookie |
| কী ভাগ করে | **লাইন** (connection) | **চাওয়া** (request) |
| তালা | খোলে না, যেমন এল তেমন পাঠায় | নিজে খোলে |
| ভালো | খুব দ্রুত, যেকোনো protocol: database, mail, game | `/api` এক দলে, `/photos` আরেক দলে; ব্যর্থ হলে অন্যজনকে |
| উদাহরণ | AWS NLB, Linux IPVS, nginx `stream` | AWS ALB, nginx `http`, Traefik, Envoy |

ভুল তলা বাছলে একটি বিখ্যাত রহস্য জন্মায়। দশটি server, তবু সব চাপ একজনের ওপর। কারণ client-টি [HTTP/2](./http2) বা gRPC-তে **একটি** লাইন খুলে তার ভেতরেই লাখো চাওয়া পাঠাচ্ছে, আর Layer 4 শুধু লাইন ভাগ করে। একটি লাইনের ভাগ হয় না।

## বলুন তো?

(ক) তিনটি server, প্রতিটি ৮০% ব্যস্ত। একটি মরল। কী হবে?
(খ) Load balancer নিজে মরলে?
(গ) ২০টি server-এর একটি অসুস্থ, আর একটি পাতা বানাতে ভেতরে ৩০টি চাওয়া লাগে (প্রতিটি আলাদা server-এ যেতে পারে)। কত ভাগ পাতা ভাঙবে?

::: details উত্তর দেখুন
**(ক)** বাকি দুজনের প্রত্যেকের ভাগে ১২০%। তারাও ধীর হবে, health check-এ ফেল করবে, আর তৃতীয়জন পাবে ২৪০%। একের পর এক পতন। তাই নিয়ম: **একজন কমলেও যেন বাকিরা পারে**। তিনজন থাকলে প্রত্যেকে ৬৬%-এর নিচে।

**(খ)** সবাই গেল। তাই দুজন load balancer রাখা হয়, একটি ভাগ করা ঠিকানা নিয়ে। একজন মরলে অন্যজন ঠিকানাটি তুলে নেয় (VRRP, এই বইয়ের Part ৬-এ আসবে)। Cloud-এর load balancer-এ ভেতরে এটি আগে থেকেই করা।

**(গ)** একটি চাওয়া ভালো হওয়ার সম্ভাবনা ০.৯৫। ত্রিশটিই ভালো হওয়ার: ০.৯৫^৩০ = প্রায় ০.২১। মানে **৭৯%** পাতা ভাঙা! "মাত্র একটি server" কথাটি বড় system-এ খুব দামি।
:::

## সাধারণ ভুল

**১. Error-এর হার না গুনে "মাঝে মাঝে" লেখা।** "মাঝে মাঝে" দিয়ে তদন্ত হয় না। একশোবার চালিয়ে গুনুন। সংখ্যাটি প্রায়ই নিজেই বলে দেয় কয়জনের মধ্যে কয়জন অসুস্থ।

**২. ভাগের আগে স্মৃতি না সরানো।** ঝুড়ি, login, upload করা ছবি, দিনে একবারের কাজ (cron): যা কিছু একটি server নিজের ভেতরে রাখে, দ্বিতীয় server যোগ করার আগে তা বাইরে নিন। নইলে login "মাঝে মাঝে" চলে যাবে, আর রাতের হিসাবের email যাবে তিনটি।

**৩. Retry-এর ওপর retry।** App ৩ বার চেষ্টা করে, তার ভেতরের library ৩ বার, load balancer ৩ বার। একটি ব্যর্থ চাওয়া হয়ে যায় ২৭টি, ঠিক যখন server এমনিতেই হাঁপাচ্ছে। চেষ্টা করবে **একটি** স্তর, অল্পবার, ফাঁক দিয়ে।

## পাঁচ লাইনে সারাংশ

1. Load balancer এক দরজা থেকে অনেক server-এ কাজ ভাগ করে: পালা করে, ছোট লাইনে, বা চেহারা দেখে।
2. Error-এর ছন্দ (৩-এ ১, ৪-এ ১) বলে দেয় দলের একজন অসুস্থ; log-এ `$upstream_addr` রাখলে নামটিও জানা যায়।
3. দ্রুত ব্যর্থ হওয়া server সবচেয়ে ফাঁকা দেখায়, তাই স্বাস্থ্য না দেখলে সে সব কাজ টেনে নেয়।
4. Server-এর নিজের স্মৃতিতে কিছু রাখবেন না; তাহলে যে-ই দরজা খুলুক, ফল এক।
5. Layer 4 লাইন ভাগ করে, Layer 7 চাওয়া ভাগ করে; HTTP/2 আর gRPC-তে তফাতটি বিরাট।

## নিজেকে যাচাই করুন

**১. নতুন server দলে যোগ করতেই প্রথম দুই মিনিট শুধু সেটিই হাঁপায়, তারপর ঠিক। নিয়ম `least_conn`। কেন?**

::: details উত্তর
নতুনজনের হাত খালি, তাই সবাইকে তার কাছেই পাঠানো হচ্ছে। অথচ সে এখনও "ঠাণ্ডা": cache খালি, database-এর লাইনগুলো খোলা হয়নি। তাই ঠিক যখন সে দুর্বল, তখনই চাপ সবচেয়ে বেশি। অনেক load balancer-এ **slow start** থাকে: ভাগ ধীরে ধীরে বাড়ে।
:::

**২. অসুস্থ server-টি বাদ পড়ল, আর সবাই খুশি। পরদিন সেটি আর কেউ দেখেনি। বিপদ কোথায়?**

::: details উত্তর
এখন দলে একজন কম, কিন্তু কোথাও কোনো error নেই, তাই কেউ জানেন না। আরেকজন গেলে হঠাৎ সব ভেঙে পড়বে। Load balancer রোগ **ঢেকে** রাখে। তাই "কয়জন সুস্থ আছে" সংখ্যাটির ওপর আলাদা সতর্কবার্তা রাখুন।
:::

## হাতে-কলমে

তিনটি server-এ নতুন version বসান, একজন অতিথিকেও error না দেখিয়ে। পেছনে টানা অতিথি আসতে থাকবে। প্রতিটি server-এর জন্য: দল থেকে সরান (`down`), হাতের কাজ শেষ হতে দিন, নতুনটি চালু করুন, দলে ফেরান। শেষে গুনুন।

::: details সমাধান
```bash
sed -i -e '/ip_hash;/d' -e '/proxy_next_upstream/d' farm.conf; front farm.conf
: > /var/log/nginx/shop.log
(on home curl -s -o /dev/null --parallel --parallel-max 4 "http://rinacafe.example/?[1-300]" &)
for n in 1 2 3; do
  sed -i "s/\.8$n:3000 .*;/.8$n:3000 down;/" farm.conf; front farm.conf   # no new guests for this one
  sleep 0.5                                                               # let it finish what it has in hand
  cook app$n v2                                                           # the new version
  sed -i "s/\.8$n:3000 down;/.8$n:3000 max_fails=2 fail_timeout=10s;/" farm.conf; front farm.conf
done
while pgrep -f 'curl.*1-300' > /dev/null; do sleep 0.3; done
echo "answers: $(awk '{print $1}' /var/log/nginx/shop.log | sort | uniq -c | xargs)"
echo "running: $(pgrep -af 'python3 kitchen.py' | awk '{print $4, $5}' | xargs)"
```

```text [আউটপুট]
answers: 300 200
running: app1 v2 app2 v2 app3 v2
```

তিনশো অতিথি, তিনটি server-ই বদলে গেল, আর একটিও error নেই। ইচ্ছা করেই আমরা `proxy_next_upstream` তুলে দিয়েছিলাম, যেন কেউ ভুল ঢেকে দিতে না পারে। এই কৌশলের নাম **rolling deploy**, আর মাঝের অপেক্ষাটির নাম **connection draining**। Kubernetes, cloud-এর deploy, সবাই ভেতরে এই চার লাইনই করে। (আসলে নতুনটিকে দলে ফেরানোর আগে `/health` দেখে নেওয়া উচিত। না দেখলে তিনটিতেই ভাঙা version বসে যাবে, খুব যত্ন করে।)
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- "Refresh দিলে ঠিক হয়" শুনে কী গুনবেন?
- অসুস্থ server কেন `least_conn`-এ সবচেয়ে বেশি কাজ পেল?
- Health check-এ প্রতিবার database দেখার বিপদ কী?
- দ্বিতীয় server যোগ করার আগে program থেকে কী কী সরাতে হয়?

---

**পরের অধ্যায়:** [HTTP cache: কে কতক্ষণ মনে রাখবে](./http-cache)
