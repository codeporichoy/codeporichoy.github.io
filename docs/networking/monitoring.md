# ৬৪. Monitoring: গ্রাহকের আগে জানা

> **এই অধ্যায় শেষে পারবেন:** "গড়ে সব ঠিক" কথাটির ভেতর লুকানো রোগ বের করতে, একটি card-এর গুনতি থেকে গতি আর হারানো চিঠি মাপতে, আর এমন সতর্কঘণ্টা বানাতে যা রাতে বাজলে সত্যিই ওঠার মতো কারণ থাকে।
>
> **আগে জানা দরকার:** [তদন্তের যন্ত্রপাতি](./commands), [হারানো packet](./tcp-loss), [গতির হিসাব](./performance)

## ঘটনাটি: সবুজ পর্দা, লাল মুখ

রাফি একটি সুন্দর পর্দা বানিয়েছেন। Website-এর গড় সময় ৯০ মিলিসেকেন্ডের নিচে, সবুজ। Internet লাইন ২০ Mbps-এর মধ্যে গড়ে ৩, সবুজ। Server চালু, সবুজ।

তবু মিতুর কাছে দিনে দশটি phone। "আপা, পাতা খুলতে এক সেকেন্ড লাগে।" আর camera-র ছবি মাঝে মাঝে ভাঙা আসে। রাফি প্রতিবার পর্দা দেখিয়ে বলেন, "আমাদের দিকে সব ঠিক।"

রিনা একদিন বললেন, "হয় দশজন গ্রাহক মিথ্যা বলছেন, নয়তো তোমার পর্দা।"

পর্দাও মিথ্যা বলছে না। সে **ভুল প্রশ্নের** ঠিক উত্তর দিচ্ছে।

## সহজ উপমা: নদীর গড় গভীরতা

"নদীটি গড়ে তিন ফুট গভীর, হেঁটে পার হন।" মাঝখানে বারো ফুট। যিনি ডুবলেন, তাঁর কাছে গড়টি ঠিক ছিল।

Network মাপতে তিনটি গড়ের ফাঁদ:

- **মানুষের গড়:** একশোজনের চারজন খুব কষ্টে, গড় বলে সবাই ভালো।
- **সময়ের গড়:** এক মিনিটের মধ্যে আধা সেকেন্ডের ঝড়, গড় বলে শান্ত।
- **জায়গার গড়:** ভেতর থেকে মাপা, যেখানে সব সময় ভালো।

তিনটিই আজ ধরব।

## প্রথম ফাঁদ: মানুষের গড়

পাঁচশোজন এলেন, দশজন করে একসাথে। প্রত্যেকের সময় লিখে রাখি:

```python [visits.py]
import statistics
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

def visit(_):
    begin = time.perf_counter()
    urllib.request.urlopen("http://198.51.100.80/").read()
    return (time.perf_counter() - begin) * 1000

with ThreadPoolExecutor(10) as pool:
    took = sorted(pool.map(visit, range(500)))

def at(percent):                       # so many percent of the visitors waited no longer than this
    return took[int(len(took) * percent / 100)]

print(f"average {statistics.mean(took):.0f} ms")
print(f"p50 {at(50):.0f}   p95 {at(95):.0f}   p99 {at(99):.0f}   worst {took[-1]:.0f}")
```

```bash
lab watch
on counter python3 visits.py
```

```text [নমুনা আউটপুট]
the shop. Its line carries 20 Mbps upwards. The website on web is slow for some visitors.
average 89 ms
p50 51   p95 85   p99 941   worst 942
```

গড় বলছে একশোরও কম, "সবুজ"। **p50** বলছে অর্ধেক মানুষ আরও ভালো পেয়েছেন। কিন্তু **p99** প্রায় এক সেকেন্ড। `p99` মানে সময়গুলো ছোট থেকে বড় সাজালে নিরানব্বই ভাগ পেরিয়ে যে সংখ্যা: "একশোজনে একজন অন্তত এতক্ষণ অপেক্ষা করেছেন।"

"মোটে একজন"? তিনটি কারণে এটিই আসল সংখ্যা। একটি পাতা খুলতে কুড়িটি জিনিস লাগলে কুড়িবার লটারি, আর একটিও ধীর হলে পাতাটি ধীর। যিনি বেশি আসেন, তিনি বেশিবার পড়েন, মানে সবচেয়ে নিয়মিত গ্রাহক। আর গড়কে টেনে নামানো সহজ, দ্রুতদের আরও দ্রুত করে, যাতে কষ্টে থাকা কারও লাভ নেই।

গড় একেবারে ফেলনা নয়, "মোট কত কাজ হলো" হিসাবে লাগে। কিন্তু **মানুষের অভিজ্ঞতা মাপুন p95 আর p99 দিয়ে।** আর একটি সতর্কতা: দশটি server-এর p99-এর গড় কোনো কিছুর p99 নয়। আসল সময়গুলো (বা তাদের ভাগ-করা গুনতি, histogram) একসাথে করে তারপর হিসাব করতে হয়।

## দ্বিতীয় ফাঁদ: সময়ের গড়

Camera-র ভাঙা ছবি। লাইন ২০ Mbps, পর্দায় গড় ৩। চিঠি হারাবে কেন?

প্রতিটি network card নিজে গোনে, জন্ম থেকে কত byte আর কত চিঠি গেল। গতি বলে আলাদা কোনো সংখ্যা **নেই**। গতি মানে দুবার গুনতি পড়ে বিয়োগ, ভাগ মাঝের সময়। তাই "কতক্ষণ পরপর পড়ি", সেটিই ঠিক করে কী দেখব:

```python [rate.py]
import sys
import time

def sent():
    return int(open("/sys/class/net/wan/statistics/tx_bytes").read())

step, seconds = float(sys.argv[1]), 8
last, rates = sent(), []
for _ in range(int(seconds / step)):
    time.sleep(step)
    now = sent()
    rates.append((now - last) * 8 / step / 1_000_000)
    last = now
print(f"looking every {step:>4} s: average {sum(rates) / len(rates):4.1f} Mbps, highest {max(rates):4.1f} of 20")
```

```bash
rushes 5
for step in 8 1 0.1; do on router python3 rate.py $step & done 2> /dev/null; sleep 9.5
on router tc -s qdisc show dev wan | grep -o "dropped [0-9]*" | awk '{print ($2 > 500 ? "many letters dropped" : "dropped " $2)}'
```

```text [নমুনা আউটপুট]
looking every  8.0 s: average  2.3 Mbps, highest  2.3 of 20
looking every  1.0 s: average  2.3 Mbps, highest  4.6 of 20
looking every  0.1 s: average  2.4 Mbps, highest 20.3 of 20
many letters dropped
```

একই আট সেকেন্ড, তিনজন দর্শক। প্রথমজন একবার দেখে বলল লাইন প্রায় খালি। দ্বিতীয়জন প্রতি সেকেন্ডে, সে-ও বলল ঢের জায়গা। তৃতীয়জন প্রতি এক দশমাংশ সেকেন্ডে, আর সে দেখল লাইন **কানায় কানায় ভরা**। আর শেষ লাইনে প্রমাণ: ওই মুহূর্তগুলোতে অনেক চিঠি ফেলা হয়েছে।

Camera প্রতি দুই সেকেন্ডে একটি টুকরো পাঠায়, যত জোরে পারে, এক সেকেন্ডের পাঁচ ভাগের এক ভাগ সময়ে। এর নাম **microburst**। বেশির ভাগ পর্দা পড়ে এক বা পাঁচ **মিনিট** পরপর, সেখানে এই ঝড় কোনো দিন দেখা যাবে না।

সব কিছু সেকেন্ডের দশ ভাগে মাপা কিন্তু সমাধান নয়, তাতে খাতা উপচে পড়ে। বরং **হারানোর গুনতি** দেখুন। গড় গতি মিথ্যা বলতে পারে, `dropped` পারে না: ঝড় এক মুহূর্তের হলেও সংখ্যাটি বেড়ে থাকে, পাঁচ মিনিট পরে পড়লেও ধরা পড়ে।

তাই প্রতিটি জিনিসের জন্য তিনটি প্রশ্ন, একসাথে:

| প্রশ্ন | লাইনের বেলায় | Server-এর বেলায় |
|---|---|---|
| কত ব্যস্ত? | গতি, ক্ষমতার কত ভাগ | CPU, memory |
| কে দাঁড়িয়ে? | সারির দৈর্ঘ্য (`backlog`) | চাওয়ার সারি |
| কী ভাঙছে? | `dropped`, `errors` | ব্যর্থ উত্তর |

`errors` আর `dropped` আলাদা জিনিস। `errors` মানে চিঠি বিকৃত এসেছে: তার, connector, [duplex](./cables)। `dropped` মানে চিঠি ভালো ছিল, জায়গা ছিল না। প্রথমটিতে তার বদলান, দ্বিতীয়টিতে ভার কমান বা [ভাগ করুন](./qos)।

::: warning গুনতি শূন্যে ফিরে যায়
যন্ত্র restart হলে গুনতি আবার শূন্য থেকে। তখন বিয়োগফল ঋণাত্মক, আর পর্দায় একটি অসম্ভব চূড়া। "আগের চেয়ে কম" দেখলে ধরে নিন restart, আর সেই একবারের হিসাব বাদ দিন।
:::

## তৃতীয় ফাঁদ: ভেতর থেকে দেখা

Server নিজে নিজের website খুলে দেখে, "ঠিক আছে"। কিন্তু গ্রাহকের পথে আছে DNS, লাইন, firewall, certificate। তাই বাইরে থেকেও একজন গ্রাহকের মতো দেখুন, আর সময়টি ধাপে ভাগ করে:

```python [probe.py]
import http.client
import socket
import sys
import time

name, words = sys.argv[1], sys.argv[2]
begin, steps = time.perf_counter(), []

def done(step):
    global begin
    now = time.perf_counter()
    steps.append(f"{step} {(now - begin) * 1000:.0f}")
    begin = now

step = "name"
try:
    address = socket.gethostbyname(name); done(step)
    step = "door"
    site = http.client.HTTPConnection(address, 80, timeout=2); site.connect(); done(step)
    step = "page"
    site.request("GET", "/", headers={"Host": name}); answer = site.getresponse(); text = answer.read().decode(); done(step)
    step = "words"
    assert answer.status == 200 and words in text, f"status {answer.status}, but no '{words}' in it"
    print("GOOD  ms:", ", ".join(steps))
except (OSError, AssertionError) as problem:
    print(f"BAD at step '{step}':", problem)
```

```bash
on counter python3 probe.py rinacafe.example menu
on router nft 'table ip oops { chain f { type filter hook forward priority 0; tcp dport 80 drop; }; }'
echo "from web itself: $(on web python3 probe.py rinacafe.example menu | cut -c1-4)"
echo "from the shop:   $(on counter python3 probe.py rinacafe.example menu)"
on router nft delete table ip oops
on counter python3 probe.py rinacafe.exampel menu
on counter python3 probe.py rinacafe.example "Order online"
```

```text [নমুনা আউটপুট]
GOOD  ms: name 32, door 20, page 32
from web itself: GOOD
from the shop:   BAD at step 'door': timed out
BAD at step 'name': [Errno -3] Temporary failure in name resolution
BAD at step 'words': status 200, but no 'Order online' in it
```

দ্বিতীয় আর তৃতীয় লাইন পাশাপাশি পড়ুন: একই মুহূর্তে server বলে `GOOD`, গ্রাহক পায় না। আর প্রতিটি ব্যর্থতা নিজেই বলে দেয় কোন তলায় খুঁজতে হবে: নাম, দরজা, না পাতা।

শেষটি সবচেয়ে চালাক: পাতা এসেছে, `200`-ও, কিন্তু যে কথাটি থাকার কথা সেটি নেই। "Database পাওয়া যায়নি" লেখা একটি সুন্দর পাতাও `200` দিতে পারে। তাই status নয়, **মানে** দেখুন। Order-এর site হলে সবচেয়ে ভালো probe একটি পরীক্ষামূলক order।

## সতর্কঘণ্টা: যেটি বাজলে উঠতে হয়

রাফি উৎসাহে সব কিছুতে ঘণ্টা বসালেন। প্রথম রাতে বাজল বত্রিশবার। তৃতীয় রাতে তিনি phone উল্টে রেখে ঘুমালেন। সেই রাতেই site বন্ধ ছিল দুই ঘণ্টা।

ভালো ঘণ্টার তিনটি নিয়ম:

১. **গ্রাহকের কষ্টে বাজুক, কারণে নয়।** "CPU ৯০%" কষ্ট নয়, কাজও হতে পারে। "একশোজনে পাঁচজনের order ব্যর্থ" কষ্ট।

২. **একবারে নয়, টিকলে।** এক মুহূর্তের হেঁচকিতে নয়, পাঁচ মিনিট ধরে চললে।

৩. **বাজলে কী করতে হবে, লেখা থাকুক।** উত্তর "কিছু না" হলে ঘণ্টাটি মুছে দিন, সকালের তালিকায় দিন।

দ্বিতীয় নিয়মটি code-এ, এক রাতের মাপ দিয়ে:

```python [bell.py]
night = [0, 0, 9, 0, 0, 0, 7, 8, 6, 9, 9, 7, 2, 0, 0, 8, 0]      # percent of failed orders, minute by minute
limit, patience = 5, 5

def eager(rates):
    return [m for m, r in enumerate(rates) if r > limit and (m == 0 or rates[m - 1] <= limit)]

def patient(rates):
    bad, rings = 0, []
    for minute, rate in enumerate(rates):
        bad = bad + 1 if rate > limit else 0
        if bad == patience:
            rings.append(minute)
    return rings

print("eager bell rings at minutes", eager(night))
print("patient bell rings at minutes", patient(night))
```

```bash
python3 bell.py
```

```text [আউটপুট]
eager bell rings at minutes [2, 6, 15]
patient bell rings at minutes [10]
```

তিনবারের বদলে একবার, আর সেটি আসল ঘটনায়। দাম: চার মিনিট দেরিতে। কত ধৈর্য রাখবেন, সেটি ব্যবসার প্রশ্ন, টাকার লেনদেনে কম, রেসিপির পাতায় বেশি।

## কোন যন্ত্রে?

হাতে লেখা এই program-গুলোই বড় হয়ে চেনা নাম পায়। নাম শুনলে যেন বোঝেন কোনটি কী করে:

| কাজ | চেনা নাম |
|---|---|
| Switch, রাউটারের গুনতি পড়া | **SNMP**, নতুনগুলোতে streaming telemetry |
| Server-এর গুনতি জমানো, হিসাব, ঘণ্টা | Prometheus, আর ছবি আঁকায় Grafana |
| বাইরে থেকে গ্রাহক সেজে দেখা | blackbox probe, uptime-এর সেবা |
| কে কার সাথে কত কথা বলল | **NetFlow**, sFlow, IPFIX; cloud-এ flow log |
| কী ঘটেছিল, শব্দে | log |

চতুর্থটি একটু আলাদা করে বলি, কারণ "লাইন ভরা" শোনার পরের প্রশ্ন সব সময় "**কে** ভরাচ্ছে?" রাউটার প্রতিটি আলাপের একটি সারাংশ রাখে: কে, কার সাথে, কোন port, কত byte। চিঠির ভেতর নয়, শুধু খামের হিসাব, phone-এর bill-এর মতো। Linux রাউটারে [conntrack-এর খাতাই](./nat) সেটির কাঁচা রূপ।

## রহস্যের সমাধান

দশজন গ্রাহক সত্যি বলছিলেন, পর্দাও। পঁচিশটি চাওয়ার একটি প্রায় এক সেকেন্ড নিচ্ছিল (server-এর একটি অংশ মাঝে মাঝে আটকে যেত), গড় সেটি ঢেকে রেখেছিল। Camera-র ঝড় ঢেকে রেখেছিল মিনিটের গড়। রাফি পর্দা থেকে "গড় সময়" তুলে বসালেন p99, লাইনের পাশে বসালেন `dropped`, আর একটি probe বসালেন নিজের বাসা থেকে। পরের সোমবার ঘণ্টা বাজল মিতুর প্রথম phone-এর ছয় মিনিট **আগে**।

## বলুন তো, কী হবে?

১. একটি পাতায় ৩০টি ছোট file, প্রতিটির p99 এক সেকেন্ড (মানে ১% ধীর)। কতজন দর্শকের পাতা ধীর হবে?

::: details উত্তর
সব ৩০টি ভালো হওয়ার সম্ভাবনা ০.৯৯ গুণ নিজে নিজে ত্রিশবার, প্রায় ০.৭৪। মানে চারজনে একজন (২৬%) অন্তত একটি ধীর file পাবেন। "একশোতে এক" দেখতে দেখতে "চারে এক" হয়ে যায়।
:::

২. রাত ৩টায় সব গুনতি আসা থেমে গেল। পর্দায় কোনো লাল নেই, ঘণ্টাও বাজেনি।

::: details উত্তর
"খবর নেই" আর "খারাপ খবর নেই" এক নয়। যে program মাপে সে-ই মরেছে, বা তার পথ বন্ধ। তাই একটি আলাদা ঘণ্টা রাখুন: "পাঁচ মিনিট কোনো মাপ আসেনি", আর সেটি থাকুক **অন্য** কোথাও, একই যন্ত্রে নয়।
:::

## সাধারণ ভুল

১. **শুধু যা মাপা সহজ, তা মাপা।** CPU সবাই মাপে, কারণ সহজ। শুরু করুন উল্টো দিক থেকে: গ্রাহক কী হলে phone করবেন? সেটি মাপুন।

২. **একশো শতাংশের প্রতিশ্রুতি।** ৯৯.৯% মানে মাসে প্রায় ৪৩ মিনিট বন্ধ থাকার অনুমতি, ৯৯.৯৯% মানে চার মিনিটের একটু বেশি। প্রতিটি বাড়তি ৯ দশ গুণ কঠিন। দোকানের কতটা লাগে, সেটি আগে ঠিক করুন।

৩. **সব যন্ত্রের ঘড়ি না মেলানো।** রাউটারের খাতা বলে ৩:০৫, server-এর ৩:১১, একই ঘটনা। সব যন্ত্রে NTP চালু রাখুন, না হলে কারণ আর ফল উল্টে যায়।

## পাঁচ লাইনে সারাংশ

- গড় কষ্ট লুকায়; মানুষের অভিজ্ঞতা p95 আর p99-এ।
- গতি মানে দুই গুনতির বিয়োগ; লম্বা ফাঁকে microburst অদৃশ্য, কিন্তু `dropped` মনে রাখে।
- ব্যস্ততা, সারি, ভাঙন: তিনটি একসাথে দেখুন।
- বাইরে থেকে গ্রাহক সেজে দেখুন, আর পাতার **মানে** মেলান।
- ঘণ্টা বাজুক গ্রাহকের কষ্টে, টিকলে, আর করণীয়সহ।

## নিজেকে যাচাই করুন

১. একটি switch-এর port-এ `errors` বাড়ছে, `dropped` শূন্য, গতি কম। কী করবেন?

::: details উত্তর
তার আর connector বদলান, তারপর দুই পাশের গতি আর duplex মেলান। ভার কমিয়ে বা QoS বসিয়ে লাভ নেই, কারণ চিঠি জায়গার অভাবে নয়, বিকৃত হয়ে মরছে।
:::

২. নতুন version ছাড়ার পরে গড় সময় কমল, p99 বাড়ল। ভালো না খারাপ?

::: details উত্তর
বেশির ভাগের জন্য ভালো, কয়েকজনের জন্য খারাপ। দেখুন সেই কয়েকজন কারা: হয়তো cache-এ যা নেই তা এখন ধীর, আর সেগুলোই বড় গ্রাহকের বড় পাতা। গড় দেখে "সফল" লিখে ফেলবেন না।
:::

## হাতে-কলমে

`whotalks.py` লিখুন: রাউটারের conntrack খাতা পড়ে ভেতরের কোন যন্ত্র কত byte পাঠিয়েছে তার তালিকা। (আগে `sysctl net.netfilter.nf_conntrack_acct=1` দিয়ে byte গোনা চালু করতে হয়।)

::: details সমাধান
```python [whotalks.py]
import re
import subprocess
from collections import Counter

book = subprocess.run(["conntrack", "-L"], capture_output=True, text=True).stdout
sent = Counter()
for line in book.splitlines():
    who = re.search(r"src=(\S+)", line)                  # the first src and bytes belong to the side that began
    size = re.search(r"bytes=(\d+)", line)
    if who and size:
        sent[who[1]] += int(size[1])
total = sum(sent.values()) or 1
for address, size in sent.most_common(3):
    print(f"{address:<15}{size / 1e6:6.1f} MB  {size * 100 // total:3d}%")
```

```bash
on router sysctl -qw net.netfilter.nf_conntrack_acct=1
rushes 2; on counter curl -s -o /dev/null http://198.51.100.80/; sleep 4.5
on router python3 whotalks.py | awk '{print $1, ($2 > 1 ? "more than 1 MB" : "a little")}' | head -n 2
```

```text [আউটপুট]
192.168.1.11 more than 1 MB
192.168.1.10 a little
```

`192.168.1.11`, রান্নাঘর, যেখানে camera-টি লাগানো। "কে ভরাচ্ছে" প্রশ্নের উত্তর এক command-এ।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- p99 এক বাক্যে?
- গড় ৩ Mbps-এর ২০ Mbps লাইনে চিঠি হারায় কীভাবে?
- `errors` আর `dropped`: কোনটিতে কী করবেন?
- ভালো ঘণ্টার তিনটি নিয়ম?

---

**পরের অধ্যায়:** [eBPF: kernel-এর ভেতরে ছোট পাহারাদার](./ebpf)
