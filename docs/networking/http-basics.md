# ২৫. HTTP: চিঠির ভেতরের ভাষা

> **এই অধ্যায় শেষে পারবেন:** Browser ছাড়া, হাতে টাইপ করে একটি website-এর সাথে কথা বলতে, একটি request আর response-এর প্রতিটি অংশ চিনতে, আর "২০০ OK এল, অথচ কাজ হয়নি" ধরনের রহস্য ভেদ করতে।
>
> **আগে জানা দরকার:** [একটি click-এর যাত্রা](./one-click), [Socket code](./sockets)

## ঘটনাটি: অর্ডার যায়, মেনু ফেরে

রিনার ওয়েটারদের হাতে tablet। তাঁরা অর্ডার লেখেন, tablet সেটি website-এ পাঠায়, রান্নাঘরের পর্দায় ওঠে। এক বছর ধরে চলছে।

সোমবার রাতে programmer website-এ তালা (HTTPS) চালু করলেন। এখন কেউ পুরোনো `http://` ঠিকানায় এলে তাঁকে নিজে থেকেই `https://`-এ পাঠানো হয়। নিজের browser-এ দেখলেন, চমৎকার।

মঙ্গলবার সকালে tablet থেকে অর্ডার যাচ্ছে, পর্দায় সবুজ লেখা **"Sent!"**। কিন্তু রান্নাঘরে কিছুই ওঠে না। একটি অর্ডারও না। কোথাও কোনো error নেই: না tablet-এ, না server-এর log-এ, না নজরদারির গ্রাফে। বরং গ্রাফে সব সবুজ, আগের চেয়ে দ্রুত।

ওয়েটার বললেন, "Tablet নষ্ট।" Programmer বললেন, "Server তো ২০০ দিচ্ছে।" দুজনেই যা দেখছেন তা সত্যি। তাহলে অর্ডারগুলো গেল কোথায়?

## সহজ উপমা: ছাপানো ফর্ম

[TCP](./tcp-handshake) একটি ফোন লাইন। কিন্তু লাইন থাকলেই কথা হয় না, দুজনের একটি ভাষা লাগে। Web-এর সেই ভাষার নাম **HTTP**, আর সেটি আশ্চর্য রকম সরল: **ছাপানো ফর্মের মতো**।

সরকারি অফিসের কথা ভাবুন। আপনি একটি ফর্ম দেন, তাতে তিনটি ভাগ:

1. **ওপরে এক লাইন:** কী চান, কোন জিনিসটির ব্যাপারে। ("নকল চাই, জন্মসনদ নম্বর ৪২"।)
2. **তারপর ঘর পূরণ:** নাম, তারিখ, কোন ভাষায় চান। প্রতি লাইনে একটি ঘর।
3. **একটি ফাঁকা লাইন**, তারপর দরকার হলে **সংযুক্ত কাগজ**।

অফিসও একই ছাঁচে উত্তর দেয়: ওপরে এক লাইনে ফলাফল ("মঞ্জুর" বা "এই নামে কিছু নেই"), তারপর ঘর পূরণ, ফাঁকা লাইন, তারপর আসল কাগজ। একটি ফর্ম, একটি উত্তর। অফিসার আগের ফর্মের কথা মনে রাখেন না, প্রতিটি ফর্মে সব লিখে দিতে হয়।

## ল্যাবে: হাতে লেখা request

একটি website সাজাই। `web`-এ দুটি জিনিস চলবে: একটি ছোট program, যে অর্ডার নেয়, আর তার সামনে nginx, যে দরজা সামলায়। দুজনের এই ভাগাভাগি কেন, তা [reverse proxy-র অধ্যায়ে](./reverse-proxy) আসবে। আপাতত ধরে নিন দুজনে মিলে একটিই website।

```python [orders.py]
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

orders = []


class Shop(BaseHTTPRequestHandler):
    def answer(self, status, text):
        body = (text + "\n").encode()
        self.send_response(status)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.answer(200, f"orders so far: {orders}")

    def do_POST(self):
        size = int(self.headers["Content-Length"])
        orders.append(self.rfile.read(size).decode())
        self.answer(201, f"order {len(orders)} is in the kitchen")


ThreadingHTTPServer(("127.0.0.1", 3000), Shop).serve_forever()
```

```text [monday.conf]
pid /run/nginx/front.pid;
events {}
http {
  access_log /var/log/nginx/shop.log;
  server {
    listen 80;
    server_name rinacafe.example;
    root /srv/shop;
    location /orders { proxy_pass http://127.0.0.1:3000; }
  }
}
```

```bash
lab front
on web python3 orders.py 2> /dev/null &
sleep 0.5; front monday.conf
```

```text [আউটপুট]
the shop, and a customer at home (192.0.2.50). On web (198.51.100.80) nothing runs yet.
Two names point to it: rinacafe.example and bookshop.example
```

এবার `nc` দিয়ে শুধু একটি লাইন খুলে, নিজের হাতে লেখা ফর্ম পাঠাই। HTTP-র নিয়মে প্রতি লাইনের শেষে দুটি চিহ্ন, `\r\n` (পুরোনো typewriter-এর "হাতল টানো, এক লাইন নামো"):

```bash
printf 'GET /menu.json HTTP/1.1\r\nHost: rinacafe.example\r\nConnection: close\r\n\r\n' | on laptop nc 198.51.100.80 80
```

```text [নমুনা আউটপুট]
HTTP/1.1 200 OK
Server: nginx/1.26.3
Date: Wed, 30 Dec 2026 11:31:27 GMT
Content-Type: text/plain
Content-Length: 38
Last-Modified: Wed, 30 Dec 2026 11:31:26 GMT
Connection: close
ETag: "6b34eb8e-26"
Accept-Ranges: bytes

{"tea": 20, "coffee": 60, "cake": 45}
```

কোনো browser নেই, `curl` নেই, শুধু লেখা। আর website উত্তর দিল। আমাদের ফর্মটি লাইন ধরে:

- `GET /menu.json HTTP/1.1`: **কী চাই** (`GET`, "দিন"), **কোনটি** (`/menu.json`), আর কোন সংস্করণের ভাষায় কথা বলছি। এর নাম request line।
- `Host: rinacafe.example`: কোন website-এর। এটি বাধ্যতামূলক, কারণ এক ঠিকানায় শত website থাকতে পারে। [Port](./ports) বলে কোন দরজা, `Host` বলে দরজার ভেতরে কার নামে চিঠি।
- `Connection: close`: "উত্তর দিয়ে লাইন কেটে দেবেন, আর কিছু চাইব না।"
- তারপর ফাঁকা লাইন: "ফর্ম শেষ।"

উত্তরটিও একই ছাঁচে:

- `HTTP/1.1 200 OK`: ফলাফল, এক সংখ্যায়।
- `Content-Type`: সংযুক্ত কাগজটি কী ধরনের। Browser নামের শেষে `.json` দেখে নয়, **এই লাইন দেখে** ঠিক করে কী করবে।
- `Content-Length: 38`: কাগজটি ঠিক কত byte। [Socket-এর অধ্যায়ে](./sockets) শিখেছিলেন, TCP বার্তার শেষ কোথায় তা জানে না। HTTP তার উত্তর দেয় এভাবে: দৈর্ঘ্য আগেই বলে দাও।
- ফাঁকা লাইন, তারপর আসল জিনিস, যাকে বলে **body**।

`Host` ভুলে গেলে?

```bash
printf 'GET /menu.json HTTP/1.1\r\n\r\n' | on laptop nc 198.51.100.80 80 | head -1
```

```text [আউটপুট]
HTTP/1.1 400 Bad Request
```

`400 Bad Request`: ফর্ম ঠিকমতো পূরণ হয়নি, আবার লিখে আনুন।

### এক লাইনে একের পর এক

`Connection: close` না লিখলে HTTP/1.1-এ লাইন খোলাই থাকে, পরের ফর্মের অপেক্ষায়। এর নাম **keep-alive**। এক লাইনে দুটি চিঠি:

```bash
{ printf 'GET /menu.json HTTP/1.1\r\nHost: rinacafe.example\r\n\r\n'; sleep 0.3
  printf 'GET /nothing HTTP/1.1\r\nHost: rinacafe.example\r\nConnection: close\r\n\r\n'; } | on laptop nc 198.51.100.80 80 | grep -E "^HTTP|^Connection|tea"
```

```text [আউটপুট]
HTTP/1.1 200 OK
Connection: keep-alive
{"tea": 20, "coffee": 60, "cake": 45}
HTTP/1.1 404 Not Found
Connection: close
```

একবার হাত মিলিয়ে দুটি কাজ। দ্বিতীয়টি `404`, কারণ `/nothing` নামে কিছু নেই। এখানেও `Content-Length` ছাড়া চলত না: কাগজ কোথায় শেষ না জানলে পরের উত্তর কোথায় শুরু, তা-ও জানা যেত না।

## ক্রিয়া আর ফলাফল

ফর্মের প্রথম শব্দটির নাম **method**। কয়েকটিই জানা দরকার, আর প্রতিটির সাথে একটি **প্রতিশ্রুতি** জড়ানো:

| Method | মানে | দুবার পাঠালে? |
| --- | --- | --- |
| `GET` | দেখান। কিছু বদলাবেন না | নিরাপদ |
| `POST` | এটি নিন, নতুন কিছু করুন | দুটি অর্ডার হয়ে যেতে পারে |
| `PUT` | এটিকে ঠিক এমন করে রাখুন | একই ফল |
| `DELETE` | মুছে দিন | দ্বিতীয়বার মোছার কিছু থাকে না, তাই একই ফল |

যে কাজ দুবার করলেও ফল এক, তাকে বলে **idempotent**। এটি শুধু পরিভাষা নয়। লাইন মাঝপথে কাটলে browser, proxy আর library-রা `GET` নিজে থেকেই আবার পাঠায়, কিন্তু `POST` পাঠাতে ভয় পায়। আপনি যদি `GET /delete-order?id=5` ধরনের ঠিকানা বানান, একদিন একটি search engine সব link ঘুরে দেখতে এসে সব অর্ডার মুছে দেবে। সে নিয়ম মেনেছে, আপনি মানেননি।

ফলাফলের সংখ্যার প্রথম অঙ্কটিই আসল কথা বলে:

| দল | মানে | দোষ কার দিকে |
| --- | --- | --- |
| `2xx` | হয়েছে (`200` ঠিক আছে, `201` নতুন কিছু তৈরি হলো, `204` হয়েছে, দেখানোর কিছু নেই) | কারও না |
| `3xx` | অন্য কোথাও দেখুন (`301`, `302`, `307`, `308`), অথবা আপনার কাছে যা আছে তা-ই চলবে (`304`) | কারও না, তবে পথ লম্বা হচ্ছে |
| `4xx` | **আপনার** চাওয়ায় ভুল (`400` ফর্ম ভুল, `401` পরিচয় দিন, `403` আপনার অনুমতি নেই, `404` এমন কিছু নেই, `429` খুব ঘন ঘন চাইছেন) | যিনি চেয়েছেন |
| `5xx` | **আমার** ভেতরে সমস্যা (`500` program ভেঙেছে, `502`, `503`, `504`) | Server |

## রহস্যের সমাধান

মঙ্গলবার সকাল। প্রথমে সোমবার পর্যন্ত যেমন চলত, সেটি দেখি। Tablet-এর program:

```python [tablet.py]
import sys
from urllib.request import urlopen

with urlopen("http://rinacafe.example/orders", data=sys.argv[1].encode()) as reply:
    text = reply.read().decode().strip()
print("Sent!" if reply.status in (200, 201) else "Problem")
if "-v" in sys.argv:
    print(f"(the server said {reply.status}: {text})")
```

```bash
on laptop python3 tablet.py "2 tea" -v
```

```text [আউটপুট]
Sent!
(the server said 201: order 1 is in the kitchen)
```

ভালো। এবার সোমবার রাতের বদল: port ৮০-তে আসা সবাইকে `https`-এ পাঠাও।

```text [tuesday.conf]
pid /run/nginx/front.pid;
events {}
http {
  access_log /var/log/nginx/shop.log;
  server {
    listen 80;
    server_name rinacafe.example;
    return 301 https://rinacafe.example$request_uri;
  }
  server {
    listen 443 ssl;
    server_name rinacafe.example;
    ssl_certificate /etc/lab/web.crt; ssl_certificate_key /etc/lab/web.key;
    root /srv/shop;
    location /orders { proxy_pass http://127.0.0.1:3000; }
  }
}
```

```bash
front tuesday.conf
: > /var/log/nginx/shop.log
on laptop python3 tablet.py "3 coffee"
on laptop python3 tablet.py "1 cake" -v
```

```text [আউটপুট]
Sent!
Sent!
(the server said 200: orders so far: ['2 tea'])
```

`Sent!`, `Sent!`। আর `-v` দিতেই আসল কথা বেরোল: server বলেছে `200`, সাথে **অর্ডারের তালিকা**, যেখানে শুধু সেই পুরোনো চা। Coffee নেই, cake নেই। অর্ডার দিলে "অর্ডার নম্বর এত" আসার কথা, তালিকা আসবে কেন? তালিকা তো আসে **চাইলে**।

Server-এর খাতায় দেখি কে কী বলেছিল:

```bash
awk '{print $6, $7, $9}' /var/log/nginx/shop.log | tr -d '"'
```

```text [আউটপুট]
POST /orders 301
GET /orders 200
POST /orders 301
GET /orders 200
```

রহস্য শেষ। প্রতিটি অর্ডারে **দুটি** লাইন। প্রথমে `POST /orders`, উত্তর `301`, "আমি আর এখানে থাকি না, `https`-এ যান"। তারপর একই client এল সঠিক দরজায়, কিন্তু এবার তার মুখে `GET`! আর হাতের কাগজ, মানে অর্ডারটি, পথে ফেলে এসেছে।

কে দোষী? একটি পুরোনো অভ্যাস। Web-এর প্রথম দিকের browser-রা `301` পেয়ে `POST`-কে `GET` বানিয়ে ফেলত। এত লোক সেটির ওপর ভরসা করে ফেললেন যে নিয়মের বইকেও পরে তা মেনে নিতে হলো। `curl`, Python, browser, সবাই এমনই করে:

```bash
on laptop curl -sv -L -d "4 juice" http://rinacafe.example/orders 2>&1 | grep -E "^> (POST|GET)|^< (HTTP|Location)|Switch"
```

```text [আউটপুট]
> POST /orders HTTP/1.1
< HTTP/1.1 301 Moved Permanently
< Location: https://rinacafe.example/orders
> GET /orders HTTP/1.1
< HTTP/1.1 200 OK
```

`curl` ভদ্রভাবে জানিয়েও দিল: `Switch from POST to GET`।

এই অভ্যাসের কারণেই পরে দুটি নতুন সংখ্যা এল, যাদের একটিই বাড়তি প্রতিশ্রুতি: **method আর body যেমন ছিল তেমনই নিয়ে যাও**।

| | কিছুদিনের জন্য | চিরদিনের জন্য |
| --- | --- | --- |
| `POST` হয়তো `GET` হয়ে যাবে | `302` | `301` |
| হুবহু একই থাকবে | `307` | `308` |

```bash
sed -i 's/return 301/return 308/' tuesday.conf; front tuesday.conf
on laptop curl -sL -d "4 juice" http://rinacafe.example/orders
on laptop curl -s https://rinacafe.example/orders
```

```text [আউটপুট]
order 2 is in the kitchen
orders so far: ['2 tea', '4 juice']
```

`201`-এর কথাটি ফিরে এল: `order 2 is in the kitchen`।

তবে `308` হলো আজ দুপুরটা বাঁচানো। আসল সারানো **tablet-এর ভেতরে**: ঠিকানা `https://` করে দেওয়া। দুটি কারণে। প্রথমত, প্রতি অর্ডারে এখন দুটি যাত্রা। দ্বিতীয়ত আর বড়: প্রথম `POST`-টি যাচ্ছে `http`-তে, মানে **তালা ছাড়া**। `301` ফেরার আগেই অর্ডারের পুরো কাগজ খোলা চোখে পথ পাড়ি দিয়েছে। সেখানে password থাকলে? [দুই অধ্যায় পরে](./tls) দেখবেন।

আর tablet-এর program-ও দায় এড়াতে পারে না। সে "কিছু একটা এসেছে" দেখেই `Sent!` লিখেছে। ঠিক প্রশ্নটি ছিল: "`201` এল কি? সাথে অর্ডারের নম্বর আছে কি?"

## বলুন তো?

(ক) একটি API সব সময় `200` দেয়, আর ভেতরে লেখে `{"ok": false, "error": "stock শেষ"}`। কাজ তো চলে। সমস্যা কোথায়?
(খ) `401` আর `403`-এর তফাত এক বাক্যে?
(গ) Log-এ একই `GET /menu.json` একই client থেকে এক মিলিসেকেন্ডের ভেতরে দুবার। Bug?

::: details উত্তর দেখুন
**(ক)** মাঝের আর পাশের সবাই সংখ্যাটি পড়ে, ভেতরের লেখা নয়: নজরদারি, proxy, cache, load balancer, library। তাদের চোখে সব সবুজ। রিনার গ্রাফের মতো। ভুল হলে সংখ্যাতেই বলুন (`409` বা `422`), বিস্তারিত body-তে।

**(খ)** `401`: আপনি কে জানি না, পরিচয় দিন। `403`: আপনাকে চিনি, কিন্তু এটি আপনার জন্য নয়। (প্রথমটিতে আবার login কাজে লাগে, দ্বিতীয়টিতে লাগে না।)

**(গ)** সম্ভবত না। `GET` নিরাপদ বলে library বা proxy নিজে থেকে আবার চাইতে পারে, বিশেষ করে পুরোনো খোলা লাইনটি মরা বেরোলে। কেবল `POST` দুবার দেখলে ঘাবড়াবেন।
:::

## সাধারণ ভুল

**১. শুধু সংখ্যা দেখে সফল ভাবা, বা শুধু "উত্তর এসেছে" দেখে।** Client-এর code-এ তিনটি জিনিস মেলান: সংখ্যাটি প্রত্যাশিত কি না, শেষ পর্যন্ত কোন ঠিকানায় পৌঁছেছেন, আর body-তে যা আশা করেছেন তা আছে কি না।

**২. `301` দিয়ে পরীক্ষা করা।** "চিরদিনের জন্য" কথাটি browser সত্যিই বিশ্বাস করে, আর মনে রাখে। ভুল `301` একবার দেওয়া হয়ে গেলে server ঠিক করার পরও সেই browser ভুল জায়গায় যেতে থাকে। আগে `302` বা `307` দিয়ে চালিয়ে দেখুন, নিশ্চিত হলে তবে স্থায়ীটি।

**৩. Header-কে সত্যি ভাবা।** `User-Agent`, `Referer`, এমনকি `Host` client নিজে লেখে। আপনি একটু আগে `printf` দিয়ে যা খুশি লিখেছেন। পাহারার সিদ্ধান্ত এগুলোর ভরসায় নেবেন না।

## পাঁচ লাইনে সারাংশ

1. HTTP একটি ছাপানো ফর্ম: এক লাইনে চাওয়া, ঘর পূরণ (header), ফাঁকা লাইন, তারপর body।
2. `Host` বলে কোন website, `Content-Length` বলে body কোথায় শেষ, তাই এক লাইনে একের পর এক চলে।
3. Method-এর সাথে প্রতিশ্রুতি থাকে: `GET` কিছু বদলায় না, `POST` দুবার গেলে দুটি হতে পারে।
4. `4xx` মানে চাওয়ায় ভুল, `5xx` মানে server-এর ভেতরে।
5. `301` আর `302`-তে `POST` হয়ে যেতে পারে `GET`; `307` আর `308` হুবহু রাখে।

## নিজেকে যাচাই করুন

**১. ক্রেতা বলছেন, "ফর্ম জমা দিলে আবার খালি ফর্মটিই আসে।" Log-এ কী খুঁজবেন?**

::: details উত্তর
একই ক্রেতার পরপর দুটি লাইন: `POST /...` উত্তর `301` বা `302`, তারপর `GET /...` উত্তর `200`। কারণ অনেক রকম হতে পারে: `http` থেকে `https`, `www` ছাড়া থেকে `www`, এমনকি ঠিকানার শেষে একটি `/` কম (`/contact` থেকে `/contact/`)। ফর্মের `action`-এ শেষ ঠিকানাটিই সরাসরি লিখুন।
:::

**২. একটি বড় report বানাতে program-এর সময় লাগে, আর আগে থেকে দৈর্ঘ্য জানা নেই। `Content-Length` কী লিখবে?**

::: details উত্তর
লিখবে না। বদলে `Transfer-Encoding: chunked`: body যায় টুকরো টুকরো, প্রতিটির আগে তার দৈর্ঘ্য, আর শেষে একটি শূন্য দৈর্ঘ্যের টুকরো মানে "শেষ"। একই পুরোনো সমস্যার (শেষ কোথায়?) আরেকটি সমাধান। প্রায় সব library এটি নিজে থেকেই করে।
:::

## হাতে-কলমে

Library ছাড়া, শুধু socket দিয়ে সবচেয়ে ছোট website লিখুন। `GET /` দিলে একটি পাতা, `POST /echo` দিলে body-টি ফেরত, বাকি সবকিছুতে `404`। এক লাইনে একাধিক request চলতে হবে। (ইঙ্গিত: ফাঁকা লাইন পর্যন্ত পড়ুন, তারপর `Content-Length` যত বলে ঠিক তত byte।)

::: details সমাধান
```python [tiny.py]
import socket
import threading


def serve(line):
    with line, line.makefile("rb") as incoming:
        while first := incoming.readline().decode().strip():
            method, path, _ = first.split(" ")
            headers = {}
            while row := incoming.readline().decode().strip():
                name, _, value = row.partition(":")
                headers[name.lower()] = value.strip()
            body = incoming.read(int(headers.get("content-length", 0)))

            if (method, path) == ("GET", "/"):
                status, reply = "200 OK", b"hello from a tiny website\n"
            elif (method, path) == ("POST", "/echo"):
                status, reply = "200 OK", body + b"\n"
            else:
                status, reply = "404 Not Found", b"nothing here\n"
            line.sendall(f"HTTP/1.1 {status}\r\nContent-Length: {len(reply)}\r\n\r\n".encode() + reply)


door = socket.create_server(("", 8080))
while True:
    line, _ = door.accept()
    threading.Thread(target=serve, args=(line,), daemon=True).start()
```

```bash
on web python3 tiny.py &
sleep 0.5
on laptop curl -s http://rinacafe.example:8080/ --next -s -d "2 tea" http://rinacafe.example:8080/echo --next -s -w "%{http_code}, new connections: %{num_connects}\n" http://rinacafe.example:8080/cake
```

```text [আউটপুট]
hello from a tiny website
2 tea
nothing here
404, new connections: 0
```

আসল `curl` আপনার ত্রিশ লাইনের server-কে website বলে মেনে নিল, আর শেষ চাওয়াটিতে `new connections: 0`, মানে তিনটিই এক লাইনে। আসল server-এ আরও শত নিয়ম থাকে (দীর্ঘ header, chunked, ভুল ফর্ম, ধীর client), কিন্তু হৃৎপিণ্ড এটুকুই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- একটি request-এর চারটি অংশ বলুন। কোনটির মানে "ফর্ম শেষ"?
- Keep-alive-এ `Content-Length` কেন না হলেই নয়?
- রিনার অর্ডারগুলো হারাল কোন সংখ্যার কারণে, আর কোন সংখ্যা দিলে হারাত না?
- গ্রাফ সবুজ থাকা সত্ত্বেও কাজ না হওয়ার উদাহরণ এই অধ্যায় থেকে দিন।

---

**পরের অধ্যায়:** [HTTP/2: এক লাইনে একশো চাওয়া](./http2)
