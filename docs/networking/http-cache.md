# ৩১. HTTP cache: কে কতক্ষণ মনে রাখবে

> **এই অধ্যায় শেষে পারবেন:** "দাম বদলেছি, ক্রেতা এখনও পুরোনো দেখেন" রোগের কারণ এক কমান্ডে দেখাতে, `Cache-Control`-এর প্রতিটি শব্দের আসল মানে বলতে, আর এমনভাবে সাজাতে যেন পাতা দ্রুতও হয়, আবার বদলও সঙ্গে সঙ্গে পৌঁছায়।
>
> **আগে জানা দরকার:** [HTTP](./http-basics), [DNS-এর স্মৃতি](./dns-ttl)

## ঘটনাটি: কুড়ি না পঁচিশ

দুধের দাম বেড়েছে, তাই চা ২০ থেকে ২৫ টাকা। রাফি সকালে website-এর মেনু বদলালেন। নিজের phone-এ দেখলেন ২৫।

দুপুরে কাউন্টারে তর্ক। ক্রেতা phone তুলে দেখাচ্ছেন, "এই তো লেখা ২০!" মিতু নিজের কম্পিউটারে খুললেন, সেখানেও ২০। রাফি server-এ গিয়ে file দেখলেন, ২৫। Restart দিলেন। মিতুর পর্দায় তখনও ২০।

[DNS-এর গল্পটি](./dns-ttl) মনে করে রাফি ঠিকানা মেলালেন। ঠিকানা ঠিক। তাহলে?

সবচেয়ে অদ্ভুত কথা: মিতু পাতা খুলছেন, আর server-এর log-এ তাঁর কোনো চিহ্নই **নেই**।

## সহজ উপমা: দেয়ালে টাঙানো মেনু

দোকানের বাঁধা ক্রেতা মেনু কার্ডের একটি ছবি তুলে নিজের ফ্রিজে সেঁটে রেখেছেন। চায়ের দাম জানতে তিনি আর দোকানে ফোন করেন না। দোকানদারও খুশি, ফোন কম। কিন্তু দাম বদলালে?

তিনটি নিয়ম হতে পারে, আর দোকানদার কার্ডের কোনায় সেটি ছেপে দিতে পারেন:

1. "**এক দিন পর্যন্ত** চোখ বুজে বিশ্বাস করুন।" দ্রুত, কিন্তু এক দিন ভুল দেখতে পারেন।
2. "রেখে দিন, কিন্তু **প্রতিবার ফোনে জেনে নিন** এটি এখনও চলছে কি না।" ফোনটি ছোট: "সংস্করণ ৭ চলছে?" "হ্যাঁ।" পুরো মেনু আবার পড়ে শোনাতে হয় না।
3. "**ছবিই তুলবেন না।**" আজকের বিশেষ ছাড়, বা আপনার নিজের বাকির হিসাব।

HTTP-তে এই ছাপা কথাটির নাম `Cache-Control`।

## ল্যাবে: ছোট্ট একটি browser

`curl` কিছু মনে রাখে না, তাই এই রোগ `curl`-এ ধরা পড়ে না (এটিও একটি তথ্য!)। আমরা চল্লিশ লাইনের একটি browser লিখি, যার একটিই গুণ: নিয়ম মেনে মনে রাখা।

```python [browser.py]
import json
import pathlib
import re
import sys
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen

store = pathlib.Path("memory.json")
memory = json.loads(store.read_text()) if store.exists() else {}
url, now = sys.argv[1], time.time()
kept = memory.get(url)

if kept and now < kept["until"]:
    print(f"{kept['text']}   <- from memory, nobody was asked")
    sys.exit()

question = Request(url)
if kept and kept["tag"]:
    question.add_header("If-None-Match", kept["tag"])
try:
    reply = urlopen(question)
    text = reply.read().decode().strip()
    how = f"200, {len(text)} bytes came"
except HTTPError as error:
    if error.code != 304:
        raise
    reply, text, how = error, kept["text"], "304, my copy is still good"

rule = reply.headers.get("Cache-Control", "")
age = re.search(r"max-age=(\d+)", rule)
if "no-store" not in rule:
    until = now + int(age[1]) if age and "no-cache" not in rule else 0
    memory[url] = {"text": text, "tag": reply.headers.get("ETag"), "until": until}
    store.write_text(json.dumps(memory))
print(f"{text}   <- asked: {how}")
```

আর রিনার server-এর setting। কেউ একদিন "site দ্রুত করার দশটি উপায়" পড়ে `expires 1d;` লাইনটি বসিয়েছিলেন:

```text [cache.conf]
pid /run/nginx/front.pid;
events {}
http {
  types { application/json json; image/jpeg jpg; text/html html; }
  access_log /var/log/nginx/shop.log;
  server {
    listen 80;
    server_name rinacafe.example;
    root /srv/shop;
    expires 1d;
  }
}
```

```bash
lab front > /dev/null; front cache.conf
on counter curl -sI http://rinacafe.example/menu.json | grep -E "^(HTTP|Last|ETag|Cache)"
```

```text [নমুনা আউটপুট]
HTTP/1.1 200 OK
Last-Modified: Wed, 30 Dec 2026 11:43:59 GMT
ETag: "6b34ee7f-26"
Cache-Control: max-age=86400
```

`-I` মানে শুধু মাথাটুকু দেখাও। `Cache-Control: max-age=86400`: "৮৬,৪০০ সেকেন্ড, মানে এক দিন, আমাকে আর জিজ্ঞেস না করলেও চলবে।" `ETag` হলো এই সংস্করণের একটি নাম, কাজে লাগবে একটু পরে।

মিতুর সকালটি চালাই:

```bash
menu() { on counter python3 browser.py http://rinacafe.example/menu.json; }
menu
sed -i 's/"tea": 20/"tea": 25/' /srv/shop/menu.json
menu
echo "the website says:    $(on counter curl -s http://rinacafe.example/menu.json)"
echo "visits in the log:   $(grep -c Python /var/log/nginx/shop.log)"
```

```text [আউটপুট]
{"tea": 20, "coffee": 60, "cake": 45}   <- asked: 200, 37 bytes came
{"tea": 20, "coffee": 60, "cake": 45}   <- from memory, nobody was asked
the website says:    {"tea": 25, "coffee": 60, "cake": 45}
visits in the log:   1
```

## রহস্যের সমাধান

দ্বিতীয়বার browser **কাউকে জিজ্ঞেসই করেনি**। তাই log-এ তার চিহ্ন একটিমাত্র, সকালেরটি। Server restart দিয়ে লাভ নেই, server-এর কাছে কেউ যাচ্ছেই না। আর রাফির phone-এ ঠিক দেখাল, কারণ তাঁর phone-এ আগের কোনো ছবি ছিল না।

DNS-এর সাথে মিলটি দেখুন: মেয়াদ লেখা থাকে উত্তরের সাথেই, আর **একবার দেওয়া হয়ে গেলে ফেরানো যায় না**। রিনা এখন সব ঠিক করলেও মিতুর browser এক দিন অপেক্ষা করবে।

তাহলে যাঁদের কাছে ভুলটি চলে গেছে তাঁদের কী হবে? ঠিকানা বদলান। স্মৃতি জমা থাকে ঠিকানা ধরে, নতুন ঠিকানা মানে নতুন জিনিস:

```bash
on counter python3 browser.py "http://rinacafe.example/menu.json?v=2"
```

```text [আউটপুট]
{"tea": 25, "coffee": 60, "cake": 45}   <- asked: 200, 37 bytes came
```

মেনু যে পাতা দেখায়, তার code-এ `menu.json?v=2` লিখে দিলেই সবাই নতুন দাম পাবেন। (যদি সেই পাতাটিও এক দিনের জন্য মনে রাখা থাকে? তাহলে আর উপায় নেই। তাই মূল পাতাকে কখনও লম্বা মেয়াদ দেবেন না।)

## দ্বিতীয় নিয়ম: রাখো, কিন্তু জিজ্ঞেস করো

মেনুর জন্য ঠিক নিয়ম দ্বিতীয়টি। নামটি অবশ্য বিভ্রান্তিকর: `no-cache`। শুনে মনে হয় "মনে রেখো না"। আসলে মানে "রাখতে পারো, কিন্তু **না জিজ্ঞেস করে ব্যবহার কোরো না**":

```bash
sed -i 's/expires 1d;/add_header Cache-Control no-cache;/' cache.conf; front cache.conf
rm memory.json
menu; menu
sed -i 's/"tea": 25/"tea": 30/; s/}/, "juice": 80}/' /srv/shop/menu.json
menu; menu
```

```text [আউটপুট]
{"tea": 25, "coffee": 60, "cake": 45}   <- asked: 200, 37 bytes came
{"tea": 25, "coffee": 60, "cake": 45}   <- asked: 304, my copy is still good
{"tea": 30, "coffee": 60, "cake": 45, "juice": 80}   <- asked: 200, 50 bytes came
{"tea": 30, "coffee": 60, "cake": 45, "juice": 80}   <- asked: 304, my copy is still good
```

প্রথমবার পুরো মেনু এল। দ্বিতীয়বার browser জিজ্ঞেস করল, আর উত্তর এল `304`: "আপনার কপিই ঠিক আছে"। দাম বদলাতেই তৃতীয়বারে নতুন মেনু, **সঙ্গে সঙ্গে**। তারপর আবার `304`।

জিজ্ঞাসাটি হয় ওই `ETag` দিয়ে। Browser বলে, "আমার কাছে এই নামের সংস্করণটি আছে, এর চেয়ে নতুন কিছু থাকলে দিন" (`If-None-Match`)। কত সস্তা, হাতে মাপি একটি ছবিতে:

```bash
head -c 300000 /dev/urandom > /srv/shop/cake.jpg
tag=$(on counter curl -sI http://rinacafe.example/cake.jpg | tr -d '\r' | sed -n 's/^ETag: //p')
size() { on counter curl -s -o /dev/null -w "%{http_code}: %{size_download} bytes, %{time_total} s\n" "$@" http://rinacafe.example/cake.jpg; }
size
size -H "If-None-Match: $tag"
```

```text [নমুনা আউটপুট]
200: 300000 bytes, 0.143448 s
304: 0 bytes, 0.061663 s
```

৩,০০,০০০ byte-এর জায়গায় শূন্য। তবে সময়টিও দেখুন: ওজন বাঁচল, **যাওয়া-আসা বাঁচল না**। দূরের ক্রেতার জন্য প্রতিটি `304`-ও এক RTT। একশোটি ছবিতে একশোটি জিজ্ঞাসা। আরও ভালো কি হয় না?

## সেরা কৌশল: যে নাম কখনও বদলায় না

একটি চতুর বুদ্ধি আছে, যেটি প্রায় সব বড় site ব্যবহার করে। ছবির নামের ভেতরে তার **বিষয়বস্তুর ছাপ** বসিয়ে দিন। ছবি বদলালে নামও বদলাবে, তাই একটি নামের পেছনের জিনিস কখনও বদলায় না। আর যা কখনও বদলায় না, তা এক বছর চোখ বুজে মনে রাখা যায়:

```bash
print_of() { sha256sum "$1" | cut -c1-8; }
name="cake.$(print_of /srv/shop/cake.jpg).jpg"; mv /srv/shop/cake.jpg "/srv/shop/$name"
echo "<img src=\"$name\">" > /srv/shop/index.html
sed -i 's/add_header Cache-Control no-cache;/&\n    location ~ "\\.[0-9a-f]{8}\\.(jpg|css|js)$" { add_header Cache-Control "max-age=31536000, immutable"; }/' cache.conf; front cache.conf
for page in index.html "$name"; do on counter curl -sI "http://rinacafe.example/$page" | grep Cache | sed "s/^/${page%%.*}: /"; done
```

```text [আউটপুট]
index: Cache-Control: no-cache
cake: Cache-Control: max-age=31536000, immutable
```

দুই ধরনের জিনিস, দুই নিয়ম:

| জিনিস | নিয়ম | কেন |
| --- | --- | --- |
| মূল পাতা, মেনু (নাম স্থির, ভেতরটা বদলায়) | `no-cache` | প্রতিবার ছোট একটি প্রশ্ন, সব সময় ঠিক উত্তর |
| ছবি, CSS, JS (নামে ছাপ) | `max-age=31536000, immutable` | কোনো প্রশ্নই না |
| কারও ব্যক্তিগত তথ্য | `private, no-store` | কেউ যেন না রাখে। [পরের অধ্যায়ে](./cdn) এর গুরুত্ব হাড়ে হাড়ে টের পাবেন |

ছবি বদলালে নতুন নাম, মূল পাতা সেই নতুন নাম বলে, আর মূল পাতা সব সময় তাজা। কেউ কখনও পুরোনো দেখেন না, আবার প্রায় কিছুই দ্বিতীয়বার নামে না। Vite, Next.js, webpack আপনার file-এর নামে যে আজব অক্ষর বসায়, সেটি এ জন্যই। এই বইয়ের site-ও তা-ই করে, `F12` চেপে দেখে নিন।

## `Cache-Control`-এর অভিধান

| শব্দ | আসল মানে |
| --- | --- |
| `max-age=60` | ৬০ সেকেন্ড না জিজ্ঞেস করে ব্যবহার করো |
| `no-cache` | রাখো, কিন্তু প্রতিবার জিজ্ঞেস করো |
| `no-store` | একেবারেই রেখো না |
| `private` | শুধু এই মানুষটির browser রাখতে পারে, মাঝের কেউ নয় |
| `public` | মাঝের সবাইও রাখতে পারে |
| `s-maxage=60` | মাঝের জনদের (CDN) জন্য আলাদা মেয়াদ |
| `immutable` | Refresh চাপলেও জিজ্ঞেস করার দরকার নেই |
| `stale-while-revalidate=30` | মেয়াদ ফুরানোর ৩০ সেকেন্ড পর পর্যন্ত পুরোনোটিই দেখাও, আর পেছনে নতুনটি আনো |

আর **কিছুই না লিখলে**? তখন browser নিজে আন্দাজ করে। জিনিসটি শেষ কবে বদলেছে (`Last-Modified`) দেখে প্রায় তার দশ ভাগের এক ভাগ সময় মনে রাখে। একশো দিন ধরে না বদলানো মেনু তাই নীরবে দশ দিন মনে থাকতে পারে! চুপ থাকা মানে "না" নয়। **সব সময় একটি কথা লিখুন।**

## বলুন তো?

(ক) `Cache-Control: no-cache` দেওয়া পাতা। Server বন্ধ। Browser কি নিজের কপি দেখাবে?
(খ) `max-age=300` দেওয়া stock-এর পাতা। একজন অর্ডার দিলেন, পাতায় ফিরে দেখলেন stock কমেনি। Bug?
(গ) দুটি server-এর পেছনে load balancer। একই ছবির `ETag` দুজন দুই রকম দেয়। ক্ষতি?

::: details উত্তর দেখুন
**(ক)** সাধারণত না। জিজ্ঞেস না করে ব্যবহার করা মানা, আর জিজ্ঞেস করার কেউ নেই, তাই error দেখাবে।

**(খ)** না, আপনি নিজেই বলেছেন ৫ মিনিট না জিজ্ঞেস করতে। মানুষ যা নিজে বদলান তা সঙ্গে সঙ্গে দেখতে চান, তাই এমন পাতায় `no-cache` দিন।

**(গ)** ভুল কিছু দেখাবে না, কিন্তু `304`-এর লাভ অর্ধেক নষ্ট: এক server-এর নামটি অন্যজন চেনে না, তাই পুরো ছবি আবার পাঠায়। nginx `ETag` বানায় file-এর সময় আর মাপ থেকে, তাই দুই server-এ file একই **সময়ের ছাপ** নিয়ে বসাতে হয়।
:::

## সাধারণ ভুল

**১. নিজের browser-এ developer tools খুলে "Disable cache" দিয়ে পরীক্ষা।** আপনি এমন একজন ক্রেতা হয়ে গেলেন যাঁর কোনো স্মৃতি নেই। রোগটি তাই কখনও দেখবেন না। একবার অন্তত সেটি বন্ধ রেখে, দ্বিতীয়বার পাতা খুলে দেখুন।

**২. সবার জন্য এক নিয়ম।** `expires 1d;` পুরো site-এ, বা `no-store` পুরো site-এ, দুটিই ভুল। প্রথমটিতে বদল পৌঁছায় না, দ্বিতীয়টিতে প্রতিটি ছবি প্রতিবার নামে। জিনিস দেখে নিয়ম।

**৩. নজরদারিতে অতিথি কম দেখে ঘাবড়ানো।** Cache ভালো হলে log-এ চাওয়া **কমে**। উল্টোটাও সত্যি: cache নষ্ট হলে হঠাৎ চাওয়া দশ গুণ, আর তাতে আক্রমণ বলে ভুল হয়।

## পাঁচ লাইনে সারাংশ

1. Browser উত্তর মনে রাখে, আর মেয়াদের ভেতরে server-কে জিজ্ঞেসই করে না; তাই log-এ চিহ্ন থাকে না।
2. দেওয়া মেয়াদ ফেরানো যায় না; আটকে গেলে একমাত্র পথ নতুন ঠিকানা।
3. `no-cache` মানে "জিজ্ঞেস করে ব্যবহার করো", `no-store` মানে "রেখো না"।
4. `ETag` আর `304` ওজন বাঁচায়, যাওয়া-আসা বাঁচায় না।
5. সেরা জুটি: মূল পাতায় `no-cache`, আর নামে ছাপ দেওয়া file-এ এক বছর।

## নিজেকে যাচাই করুন

**১. নতুন version দেওয়ার পরে কিছু ক্রেতার পাতা ভাঙা: লেখা আছে, রং নেই। Console-এ `app.3f9a77c2.css 404`। কী হয়েছে?**

::: details উত্তর
ক্রেতার হাতে আছে **পুরোনো** মূল পাতা (হয়তো tab আগে থেকেই খোলা, বা মূল পাতায় লম্বা মেয়াদ), যেটি পুরোনো নামের CSS চায়। আর আপনার deploy পুরোনো file মুছে শুধু নতুনগুলো রেখেছে। সারাই: পুরোনো ছাপের file-গুলো আরও কিছু দিন server-এ রেখে দিন, আর মূল পাতায় `no-cache`।
:::

**২. একটি API-র উত্তরে `Cache-Control` নেই। Mobile app-এ মাঝে মাঝে পুরোনো তথ্য আসে, `curl`-এ কখনও না। প্রথমে কী যোগ করবেন?**

::: details উত্তর
পরিষ্কার একটি নিয়ম: তাজা তথ্য হলে `Cache-Control: no-cache`, ব্যক্তিগত হলে `private, no-store`। App-এর ভেতরের HTTP library-ও browser-এর মতোই মনে রাখে, আর কিছু লেখা না থাকলে নিজে আন্দাজ করে। `curl` কিছু মনে রাখে না, তাই সেখানে ধরা পড়ে না।
:::

## হাতে-কলমে

একটি "ছাপ দেওয়ার যন্ত্র" লিখুন। `site/` folder-এর প্রতিটি `.css` আর `.jpg`-এর নামে বিষয়বস্তুর ছাপ বসবে, আর `index.html`-এর ভেতরের নামগুলোও বদলে যাবে। তারপর দেখান, একটি file বদলালে শুধু **তার** নামই বদলায়।

::: details সমাধান
```python [stamp.py]
import hashlib
import pathlib
import shutil

out = pathlib.Path("ready")
shutil.rmtree(out, ignore_errors=True)
out.mkdir()
page = pathlib.Path("site/index.html").read_text()

for file in sorted(pathlib.Path("site").iterdir()):
    if file.suffix in (".css", ".jpg"):
        print_of = hashlib.sha256(file.read_bytes()).hexdigest()[:8]
        stamped = f"{file.stem}.{print_of}{file.suffix}"
        shutil.copy(file, out / stamped)
        page = page.replace(file.name, stamped)
(out / "index.html").write_text(page)
print(page.strip())
```

```bash
mkdir -p site; echo 'tea photo' > site/tea.jpg; echo 'body { color: brown }' > site/look.css
echo '<link href="look.css" rel="stylesheet"><img src="tea.jpg">' > site/index.html
python3 stamp.py
echo 'body { color: green }' > site/look.css
python3 stamp.py
```

```text [আউটপুট]
<link href="look.4430cc9e.css" rel="stylesheet"><img src="tea.de11bf05.jpg">
<link href="look.4629f2ca.css" rel="stylesheet"><img src="tea.de11bf05.jpg">
```

CSS-এর নাম বদলেছে, ছবির নাম একই আছে। তাই ফিরে আসা ক্রেতা শুধু ছোট্ট CSS-টুকু নামাবেন, ছবিটি তাঁর browser-এ এক বছর ধরে আছে। (আসল যন্ত্রে CSS-এর ভেতর থেকে ডাকা ছবির নামও বদলাতে হয়, আর নাম বদলানো হয় সাবধানে, যেন `tea.jpg` খুঁজতে গিয়ে `green-tea.jpg` না ধরা পড়ে।)
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- মিতুর পর্দায় পুরোনো দাম, অথচ server-এর log-এ তিনি নেই। কেন?
- `no-cache` আর `no-store`-এর তফাত কী?
- `304` কী বাঁচায়, কী বাঁচায় না?
- নামে ছাপ দিলে এক বছরের মেয়াদ নিরাপদ হয় কীভাবে?

---

**পরের অধ্যায়:** [CDN: ক্রেতার পাশের গুদাম](./cdn)
