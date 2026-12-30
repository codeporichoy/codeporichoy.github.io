# ২৬. HTTP/2: এক লাইনে একশো চাওয়া

> **এই অধ্যায় শেষে পারবেন:** একটি পাতা ধীর হওয়ার কারণ ছবির ওজন না যাওয়া-আসার সংখ্যা, তা মেপে বলতে, HTTP/2 এক লাইনে কীভাবে একশো কাজ একসাথে চালায় তা নিজের চোখে দেখতে, আর কখন এটি কাজে লাগে না তা জানতে।
>
> **আগে জানা দরকার:** [HTTP](./http-basics), [TCP-র গতি](./tcp-speed)

## ঘটনাটি: ছবি ছোট হলো, পাতা দ্রুত হলো না

রিনার নতুন মেনু পাতায় একশোটি খাবার, প্রতিটির পাশে একটি ছোট্ট ছবি। দোকানের Wi-Fi-তে পাতা খোলে নিমেষে। কিন্তু করিম Chattogram থেকে phone-এ খুললে ছবিগুলো ফোটে থেমে থেমে, এক সারি, একটু বিরতি, আরেক সারি।

রাফি ভাবলেন ছবি ভারী। সারা দিন ধরে একশোটি ছবি ছোট করলেন, ৩০ KB থেকে দেড় KB। এক রাতে পাতার ওজন কুড়ি ভাগের এক ভাগ!

করিম আবার খুললেন। সামান্য ভালো, কিন্তু সেই থেমে থেমে ফোটা রয়েই গেল। Speed test বলছে ৪০ Mbps। হিসাব করুন: দেড়শো KB ৪০ Mbps-এ লাগার কথা ০.০৩ সেকেন্ড। লাগছে দেড় সেকেন্ডের বেশি। বাকি সময় কোথায়?

## সহজ উপমা: এক হাতে ওয়েটার

HTTP/1.1-এর ওয়েটার খুব ভদ্র, কিন্তু তাঁর একটি নিয়ম: **একবারে একটি জিনিস**। আপনি বললেন "চা"। তিনি রান্নাঘরে গেলেন, চা নিয়ে ফিরলেন। তখন আপনি বলতে পারবেন "সিঙাড়া"। আবার গেলেন, ফিরলেন। একশোটি জিনিস হলে একশোবার যাওয়া-আসা। রান্নাঘর যত দ্রুতই হোক, **হাঁটার সময়টাই** আপনাকে বসিয়ে রাখবে।

Browser-রা একটি বুদ্ধি বের করল: একই টেবিলে **ছয়জন** ওয়েটার ডাকো। একসাথে ছয়টি জিনিস। তবু একশোটির জন্য সতেরো দফা। করিমের দেখা "এক সারি, বিরতি, আরেক সারি" আসলে এই দফাগুলো।

HTTP/2-র ওয়েটার একজনই, কিন্তু তাঁর হাতে **খাতা**। একশোটি জিনিস একবারে লিখে নিলেন, প্রতিটির পাশে একটি নম্বর। রান্নাঘর যেটি আগে তৈরি হয় সেটিই পাঠায়, গায়ে নম্বর লেখা, তাই গুলিয়ে যায় না।

## ল্যাবে: ওজন নয়, যাওয়া-আসা

একশোটি ছোট ছবি রাখি, আর করিমের phone-এর মতো পথ বানাই, যাওয়া-আসা ৮০ মিলিসেকেন্ড:

```text [menu.conf]
pid /run/nginx/front.pid;
events {}
http {
  types { image/png png; }
  access_log /var/log/nginx/shop.log;
  server {
    listen 80; listen 443 ssl;
    http2 on;
    server_name rinacafe.example;
    ssl_certificate /etc/lab/web.crt; ssl_certificate_key /etc/lab/web.key;
    root /srv/shop;
  }
}
```

```bash
lab front > /dev/null; front menu.conf
mkdir -p /srv/shop/i; for n in $(seq 100); do head -c 1500 /dev/urandom > /srv/shop/i/$n.png; done
on isp tc qdisc change dev dc root netem delay 40ms; on isp tc qdisc change dev shop root netem delay 40ms
photos=$(for n in $(seq 100); do echo "-o /dev/null https://rinacafe.example/i/$n.png"; done)
page() {  # page <version> <how many at a time>
  local start=$(date +%s%N)
  on laptop curl -s --resolve rinacafe.example:443:198.51.100.80 $1 --parallel --parallel-max $2 $photos
  echo "$1, $2 at a time: $(( ($(date +%s%N) - start) / 1000000 )) ms"
}
page --http1.1 1
page --http1.1 6
page --http2 100
```

```text [নমুনা আউটপুট]
--http1.1, 1 at a time: 8328 ms
--http1.1, 6 at a time: 1576 ms
--http2, 100 at a time: 510 ms
```

একই একশো ছবি, একই পথ, একই server:

- **একজন ওয়েটার:** আট সেকেন্ডের বেশি। ১০০ × ৮০ মিলিসেকেন্ড = ৮ সেকেন্ড, হিসাব প্রায় হুবহু। Server প্রায় কিছুই করেনি, সবাই শুধু হেঁটেছে।
- **ছয়জন** (আসল browser-রা এমনই করে): দেড় সেকেন্ডের মতো। ১০০ ÷ ৬ = ১৭ দফা × ৮০ = প্রায় ১.৪, সাথে লাইন খোলা আর তালা।
- **HTTP/2:** আধ সেকেন্ডের একটু বেশি, একটিমাত্র লাইনে।

রাফির ছবি ছোট করা কাজে লাগেনি কেন, তা প্রথম দুটি সারিই বলছে। সময় যাচ্ছিল **যাওয়া-আসার সংখ্যায়**, আর ছবি ছোট করলে সংখ্যা কমে না।

HTTP/2-ও এক দফায় শেষ করতে পারল না। কারণ [অধ্যায় ১৯](./tcp-speed)-এর সেই ভিড়ের জানালা: নতুন লাইন শুরুতে অল্প পাঠায়, প্রতি RTT-তে দ্বিগুণ করে। দেড়শো KB নামাতে কয়েক দফা লাগেই। Protocol বদলালেও পদার্থবিজ্ঞান বদলায় না।

## খাতার ভেতরে তাকাই

HTTP/1.1 আপনি হাতে টাইপ করেছিলেন। HTTP/2 হাতে টাইপ করা যায় না, কারণ সেটি আর লেখা নয়, ছোট ছোট মাপা বাক্স, নাম **frame**। প্রতিটি বাক্সের মাথায় ৯ byte: কত বড়, কী ধরনের, আর **কোন stream-এর** (ওয়েটারের খাতার নম্বর)। একটি ছোট program দিয়ে তিনটি ছবি চাই, আর যে বাক্সগুলো আসে তাদের মাথা ছাপাই। (এটি তালা ছাড়া port ৮০-তে, যেন সহজ থাকে।)

```python [frames.py]
import socket
from itertools import groupby

KINDS = {0: "DATA", 1: "HEADERS", 3: "RST_STREAM", 4: "SETTINGS", 6: "PING", 7: "GOAWAY", 8: "WINDOW_UPDATE"}


def frame(kind, flags, stream, payload=b""):
    return len(payload).to_bytes(3) + bytes([kind, flags]) + stream.to_bytes(4) + payload


def text(value):
    return bytes([len(value)]) + value.encode()


line = socket.create_connection(("198.51.100.80", 80))
megabyte = (1 << 20).to_bytes(4)  # "you may send me this much before I say more", for each photo and for all of them
questions = b"PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n" + frame(4, 0, 0, b"\0\4" + megabyte) + frame(8, 0, 0, megabyte)
for stream, photo in ((1, "/tea.jpg"), (3, "/coffee.jpg"), (5, "/cake.jpg")):
    # 0x82 is short for ":method: GET", 0x86 for ":scheme: http", 4 for ":path", 1 for ":authority"
    questions += frame(1, 0x5, stream, b"\x82\x86\x04" + text(photo) + b"\x01" + text("rinacafe.example"))
line.sendall(questions)

incoming, boxes = line.makefile("rb"), []
while sum(end for *_, end in boxes) < 3:
    size, kind, flags = int.from_bytes(incoming.read(3)), *incoming.read(2)
    stream = int.from_bytes(incoming.read(4))
    incoming.read(size)
    boxes.append((stream, KINDS.get(kind, kind), size, bool(flags & 1) and kind in (0, 1)))

for (stream, kind), run in groupby(boxes, key=lambda box: box[:2]):
    run = list(run)
    size, end = sum(box[2] for box in run), "   (finished)" if run[-1][3] else ""
    print(f"stream {stream}  {kind:13} {len(run):2} boxes {size:7} bytes{end}")
```

```bash
for name in tea coffee cake; do head -c 200000 /dev/urandom > /srv/shop/$name.jpg; done
on laptop python3 frames.py
```

```text [নমুনা আউটপুট]
stream 0  SETTINGS       1 boxes      18 bytes
stream 0  WINDOW_UPDATE  1 boxes       4 bytes
stream 0  SETTINGS       1 boxes       0 bytes
stream 1  HEADERS        1 boxes     112 bytes
stream 1  DATA          14 boxes  114688 bytes
stream 3  HEADERS        1 boxes     112 bytes
stream 5  HEADERS        1 boxes     112 bytes
stream 1  DATA           6 boxes   49152 bytes
stream 3  DATA           8 boxes   65536 bytes
stream 5  DATA           8 boxes   65536 bytes
stream 1  DATA           5 boxes   36160 bytes   (finished)
stream 3  DATA           8 boxes   65536 bytes
stream 5  DATA           8 boxes   65536 bytes
stream 3  DATA           9 boxes   68928 bytes   (finished)
stream 5  DATA           9 boxes   68928 bytes   (finished)
```

এখানেই পুরো বুদ্ধিটি চোখের সামনে:

- `stream 0`-র বাক্সগুলো কোনো ছবির নয়, লাইনের নিজের কথা: "একসাথে কতগুলো চাওয়া নেব" (`SETTINGS`), "কতটা পাঠাতে পারেন" (`WINDOW_UPDATE`)।
- `HEADERS`: "এই ছবিটি আছে, ২০০ OK"। আগের অধ্যায়ের প্রথম লাইন আর header, শুধু মাপা বাক্সে।
- `DATA`: ছবির টুকরো, প্রতিটি বড়জোর ৮ KB। (একই ছবির পরপর টুকরোগুলো আমরা এক লাইনে যোগ করে ছেপেছি।) আর দেখুন, stream ১ শেষ হওয়ার আগেই ৩ আর ৫ চলে এসেছে, তারপর আবার ১। তিনটি ছবি এক লাইনে **পালা করে** নামছে, আর গায়ে নম্বর লেখা বলে browser প্রতিটিকে আলাদা করে জোড়া দিতে পারে।

এর নাম **multiplexing**: এক তারে অনেক আলাপ। (Client-এর stream নম্বর সব সময় বিজোড়, এটি শুধু একটি নিয়ম।)

## দ্বিতীয় লাভ: একই কথা একশোবার না বলা

প্রতিটি HTTP request-এ browser প্রায় একই কথা লেখে: কোন browser, কী ভাষা, কোন cookie। একশোটি ছবিতে একশোবার। কত byte নষ্ট হয়? Laptop থেকে **বেরোনো** byte গুনি:

```bash
sent() {
  spy laptop eth0 "-q src host 192.168.1.12 and tcp port 443" page $1 $2 | awk '/tcp/ {bytes += $NF} END {print bytes, "bytes to ask for 100 photos"}'
}
who="-H @who.txt"
printf 'User-Agent: Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36\nAccept-Language: bn-BD,bn;q=0.9,en;q=0.8\nCookie: visitor=7c1e5b0a94d24f6e8d3ab2; cart=3f9a77c21b; theme=dark\n' > who.txt
photos="$who $photos"
echo "HTTP/1.1  $(sent --http1.1 6)"
echo "HTTP/2    $(sent --http2 100)"
```

```text [নমুনা আউটপুট]
HTTP/1.1  40354 bytes to ask for 100 photos
HTTP/2    7519 bytes to ask for 100 photos
```

HTTP/2-তে দুই পাশে একটি করে ছোট অভিধান থাকে। প্রথমবার পুরো কথাটি যায়, আর দুজনেই তাকে একটি নম্বর দেয়। পরেরবার শুধু নম্বর। এর নাম **HPACK**। Phone থেকে ওপরের দিকের লাইন সাধারণত সরু, তাই এখানে বাঁচানোটা কাজে লাগে।

## দুজনে কোন ভাষা বলবে, কে ঠিক করে?

Browser কীভাবে জানে server HTTP/2 বোঝে? আলাদা করে জিজ্ঞেস করলে আরেক যাওয়া-আসা লাগত। তাই প্রশ্নটি ঢুকিয়ে দেওয়া হয়েছে তালার আলাপের ভেতরে, নাম **ALPN**: "আমি h2 আর http/1.1 দুটিই পারি, আপনি বেছে নিন":

```bash
offer() { on laptop openssl s_client -connect 198.51.100.80:443 -servername rinacafe.example -alpn "$1" < /dev/null 2> /dev/null | grep ALPN; }
offer h2,http/1.1
offer http/1.1
```

```text [আউটপুট]
ALPN protocol: h2
ALPN protocol: http/1.1
```

তাই দুটি কাজের কথা। এক, browser-রা HTTP/2 বলে **শুধু HTTPS-এ**; তালা ছাড়া site সব সময় HTTP/1.1-এ আটকে থাকে। দুই, এটি চালু করতে website-এর code-এ কিছু বদলাতে হয় না। Method, header, status সব আগের মতোই, শুধু বহনের ধরন বদলেছে।

## রহস্যের সমাধান

রিনার hosting-এ `http2 on;` লাইনটি ছিল না। তুহিন যোগ করলেন, আর করিমের পাতা দেড় সেকেন্ড থেকে নেমে এল আধ সেকেন্ডের ঘরে। একটি লাইন, যেখানে রাফির সারা দিনের কাজে সময় প্রায় নড়েনি।

রাফির কাজ কি তবে বৃথা? না। দুর্বল signal-এ ওজনও গায়ে লাগে। কিন্তু **আগে মাপুন, তারপর সারান**। প্রশ্নটি এক কথায়: *সময় কি byte বইতে যাচ্ছে, না হাঁটতে?* `ওজন ÷ গতি` হিসাব করে যদি দেখেন তা আসল সময়ের সামান্য অংশ, তাহলে হাঁটা কমান।

Browser-এ `F12`, Network, আর তালিকার শিরোনামে ডান click করে **Protocol** ঘরটি চালু করুন। `http/1.1` লেখা থাকলে আর ছবিগুলোর দাগ সিঁড়ির মতো ধাপে ধাপে নামলে এটিই সেই রোগ।

## যেখানে কাজে লাগে না, বা উল্টো হয়

- **একটি বড় file:** এক লাইনে একটিই জিনিস, multiplexing-এর কিছু করার নেই।
- **হারানো packet:** একশোটি আলাপ এক লাইনে, তাই এক ফোঁটা হারালে সবাই থামে। [QUIC-এর অধ্যায়ে](./quic) সেটি মেপেছিলেন। খুব খারাপ signal-এ ছয়টি আলাদা লাইন কখনও কখনও এগিয়েও যায়। এই ঘাটতি পূরণ করতেই HTTP/3।
- **ভাগ করে রাখার পুরোনো কৌশল:** আগে ছয়জনের সীমা এড়াতে লোকে ছবি রাখতেন `img1.`, `img2.`, `img3.` নামের আলাদা ঠিকানায়। এখন সেটি ক্ষতি করে, কারণ প্রতিটির জন্য নতুন DNS, নতুন লাইন, নতুন তালা।

## বলুন তো?

(ক) একটি পাতায় ৩০টি ছোট ছবি। RTT ১৫০ মিলিসেকেন্ড, HTTP/1.1, ছয়টি লাইন আগেই খোলা। ন্যূনতম কত সময়?
(খ) একই পাতা একই শহরে, RTT ২ মিলিসেকেন্ড। HTTP/2 চালু করলে কতটা চোখে পড়বে?
(গ) HTTP/2 চালু করার পরেও একটি API ধীর: `first byte` ২ সেকেন্ড। কেন কিছু বদলায়নি?

::: details উত্তর দেখুন
**(ক)** ৩০ ÷ ৬ = ৫ দফা × ০.১৫ = ০.৭৫ সেকেন্ড।

**(খ)** প্রায় কিছুই না। ৫ দফা × ২ মিলিসেকেন্ড = ১০ মিলিসেকেন্ড। তাই নিজের অফিসে বসে পরীক্ষা করলে মনে হবে "HTTP/2-তে লাভ নেই"। দূরের মানুষের পথ থেকে মাপুন।

**(গ)** দেরিটি পথের নয়, server-এর ভেতরের। HTTP/2 হাঁটা কমায়, রান্না দ্রুত করে না।
:::

## সাধারণ ভুল

**১. "এখন তো সব একসাথে যায়, তাই হাজারটি ছোট file দিলেও চলবে।"** হাঁটা কমেছে, শূন্য হয়নি। প্রতিটি file-এর নিজের header, নিজের খোঁজাখুঁজি আছে। আর একটি file অন্যটির নাম জানালে (page থেকে CSS, CSS থেকে ছবি) প্রতিটি ধাপে আবার এক RTT, protocol যা-ই হোক।

**২. সামনে চালু, ভেতরে ভাবনা ছাড়া।** nginx-এর সামনে HTTP/2 মানেই তার পেছনের program-এর সাথে HTTP/2 নয়, সেখানে সাধারণত HTTP/1.1-ই চলে। একই data center-এ তাতে ক্ষতি নেই। তবে gRPC-র মতো জিনিস, যা HTTP/2 ছাড়া চলেই না, সেখানে আলাদা setting লাগে।

**৩. একটি লাইনে সব কাজ যায়, তা ভোলা।** ভেতরের service-রা HTTP/2-তে কথা বললে একটি client একটিই লাইন খুলে রাখে, দিনের পর দিন। সামনে যদি এমন load balancer থাকে যে শুধু **লাইন** ভাগ করে, তাহলে সেই client-এর হাজার হাজার চাওয়া যাবে একজন server-এর ঘাড়ে, বাকিরা বসে থাকবে। [Load balancer](./load-balancer)-এ ফিরব।

## পাঁচ লাইনে সারাংশ

1. HTTP/1.1 এক লাইনে একবারে একটি কাজ করে; browser তাই ছয়টি লাইন খোলে।
2. অনেক ছোট জিনিসে সময় যায় হাঁটায়, ওজনে নয়: দফা × RTT।
3. HTTP/2 এক লাইনে অনেক stream চালায়, প্রতিটি বাক্সের গায়ে নম্বর।
4. বারবার বলা header ছোট নম্বরে বদলে যায় (HPACK), আর ভাষা ঠিক হয় TLS-এর ভেতরে (ALPN)।
5. একটি বড় file, ধীর server বা ছোট RTT-তে লাভ নেই; packet হারালে সবাই থামে, তাই এসেছে HTTP/3।

## নিজেকে যাচাই করুন

**১. Developer tools-এ দেখলেন একশো ছবির প্রতিটিতে একটি লম্বা ধূসর দাগ, নাম "Queueing" বা "Stalled", তারপর ছোট্ট একটি রঙিন দাগ। Protocol ঘরে `http/1.1`। মানে কী?**

::: details উত্তর
ছবিগুলো server-এর অপেক্ষায় নেই, **নিজের browser-এর ভেতরে লাইনে** দাঁড়িয়ে আছে, ছয়জন ওয়েটারের একজন খালি হওয়ার জন্য। Server-এর log-এ এই অপেক্ষার কোনো চিহ্ন থাকবে না। HTTP/2 চালু করলে ধূসর দাগগুলো প্রায় উধাও হবে।
:::

**২. HTTPS চালু, nginx-এ `http2 on` আছে, তবু `curl` বলছে `HTTP/1.1`। কোথায় কোথায় দেখবেন?**

::: details উত্তর
আপনি nginx-এর সাথে কথা বলছেন তো? মাঝে অন্য কেউ (CDN, cloud-এর load balancer, অফিসের proxy) থাকলে ভাষা ঠিক করে **সে**। `openssl s_client -alpn h2` দিয়ে দেখুন ALPN কী বলে, আর certificate-এর `issuer` দেখুন কার হাতে তালা খুলছে। তারপর দেখুন `curl --version`-এর তালিকায় `HTTP2` আছে কি না। আর বদলের পরে nginx reload হয়েছে তো?
:::

## হাতে-কলমে

HPACK-এর মূল বুদ্ধিটি নিজে লিখুন। দুই পাশে একই অভিধান। কোনো header প্রথমবার গেলে পুরোটা যাবে (আর অভিধানে উঠবে), পরেরবার শুধু ২ byte-এর একটি নম্বর। একশোটি ছবির request-এ অভিধান ছাড়া আর অভিধানসহ কত byte, তা গুনুন।

::: details সমাধান
```python [dictionary.py]
class Talker:
    def __init__(self):
        self.known = {}

    def pack(self, headers):
        """Return the bytes on the wire: a 2-byte number for a known line, the whole line for a new one."""
        total = 0
        for line in headers:
            if line in self.known:
                total += 2
            else:
                self.known[line] = len(self.known) + 1
                total += len(line)
        return total


def request(n):
    return [
        ":method: GET",
        ":authority: rinacafe.example",
        f":path: /i/{n}.png",
        "user-agent: Mozilla/5.0 (Linux; Android 16) Chrome/143.0 Mobile",
        "accept-language: bn-BD,bn;q=0.9",
        "cookie: visitor=7c1e5b0a94d24f6e8d3ab2; cart=3f9a77c21b",
    ]


plain = sum(len(line) for n in range(100) for line in request(n))
talker = Talker()
packed = [talker.pack(request(n)) for n in range(100)]
print("without a dictionary:", plain)
print("with a dictionary:   ", sum(packed))
print("first request:", packed[0], "  second request:", packed[1])
```

```bash
python3 dictionary.py
```

```text [আউটপুট]
without a dictionary: 20490
with a dictionary:    2769
first request: 204   second request: 25
```

প্রথম request-এ প্রায় কোনো লাভ নেই, দ্বিতীয়টি থেকে ঝড়। আর বাকি যেটুকু যাচ্ছে তা `:path`, যেটি প্রতিবার সত্যিই আলাদা। এখান থেকে একটি শিক্ষা: cookie-তে যদি এমন কিছু রাখেন যা **প্রতি request-এ বদলায়**, অভিধান সেখানে অকেজো।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রাফির ছবি ছোট করায় সময় প্রায় বদলায়নি কেন?
- একই লাইনে আসা তিনটি ছবির টুকরো browser কীভাবে আলাদা করে?
- HTTP/2 চালু হলে ছবি আলাদা আলাদা নামের ঠিকানায় রাখা কেন ক্ষতি?
- ALPN কোন যাওয়া-আসাটি বাঁচায়?

---

**পরের অধ্যায়:** [TLS: খোলা রাস্তায় তালা দেওয়া কথা](./tls)
