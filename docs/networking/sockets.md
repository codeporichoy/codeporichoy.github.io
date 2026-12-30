# ২১. Socket code: TCP-তে বার্তার সীমা নেই

> **এই অধ্যায় শেষে পারবেন:** "আমার কম্পিউটারে চলে, দোকানে গেলে অর্ডার জোড়া লেগে যায়" ধরনের ভুলের কারণ দেখাতে, নিজের একটি ছোট নিয়ম (protocol) বানাতে, আর এমন server ও client লিখতে যা একজন নীরব অতিথি বা এক সেকেন্ডের বিভ্রাটে থেমে যায় না।
>
> **আগে জানা দরকার:** [TCP handshake](./tcp-handshake), [হারানো packet](./tcp-loss), আর Python-এর [function ও loop](/python/)

## ঘটনাটি: "1 tea2 coffee"

UDP পর্দার [অর্ডার হারানোর](./udp) পর রাফি নিজেই TCP দিয়ে নতুন পর্দা লিখলেন। টেবিলে বসে পরীক্ষা করলেন: এক এক করে অর্ডার লিখছেন, এক এক করে পর্দায় উঠছে। নিখুঁত।

দোকানে বসানোর প্রথম দুপুরেই ভোলা কাকা ডাকলেন। পর্দায় লেখা:

```text
order: '1 tea2 coffee'
```

একটু পরে একটি বড় অর্ডার এল দুই ভাগে ভেঙে, দ্বিতীয় ভাগটি শুরু হয়েছে একটি শব্দের মাঝখান থেকে। আর বিকেলে পর্দা পুরো থেমে গেল। কোনো error নেই, program চলছে, কিন্তু নতুন অর্ডার ওঠে না। রাফি দেখলেন, ঠিক তখন একজন কর্মী কাউন্টারের পুরোনো tablet-টি চার্জে না দিয়ে ব্যাগে ভরে বাড়ি গেছেন।

রাফি ভাবলেন TCP-তে bug আছে। TCP যা কথা দিয়েছিল হুবহু তা-ই করেছে। রাফি ভেবেছিলেন সে আরও একটি কথা দিয়েছে, যা সে কখনও দেয়নি।

## সহজ উপমা: চিঠি নয়, পানির নল

[UDP](./udp) ছিল চিরকুট। একটি ছুড়লেন, একটি এল (বা এল না)। প্রতিটির শুরু আর শেষ আছে।

TCP হলো একটি **পানির নল**। আপনি এ মাথায় এক মগ ঢাললেন, তারপর আরেক মগ। ও মাথায় পানি বেরোয় একই ক্রমে, এক ফোঁটাও কম নয়। কিন্তু ও মাথার মানুষটি যখন বালতি ধরেন, তিনি পান "এখন যতটা এসেছে", কত মগ ঢালা হয়েছিল তা পানির গায়ে লেখা থাকে না।

তাই TCP-র প্রতিশ্রুতি ঠিক এটুকু: **একই byte, একই ক্রমে, একবার করে।** "একবার `send` = একবার `recv`", এটি সে কখনও বলেনি।

**Socket** শব্দটিও এখানে বুঝে নিই। এটি operating system-এর দেওয়া একটি হাতল, নলের আপনার মাথাটি। `connect` করে নল লাগান, `send` দিয়ে ঢালেন, `recv` দিয়ে তোলেন, `close` দিয়ে খুলে রাখেন।

## রহস্যটি ল্যাবে

রাফির দুটি program, প্রায় হুবহু:

```python [board1.py]
import socket

door = socket.create_server(("", 9000))
while True:
    line, who = door.accept()
    while data := line.recv(1024):
        print("order:", repr(data.decode()), flush=True)
```

```python [till1.py]
import socket
import sys
import time

pause = float(sys.argv[1])
line = socket.create_connection(("192.168.1.11", 9000))
for order in ("1 tea", "2 coffee", "3 cake"):
    line.sendall(order.encode())
    time.sleep(pause)
```

প্রথমে টেবিলের পরীক্ষা, দুই অর্ডারের মাঝে ০.২ সেকেন্ড। তারপর দুপুরের ভিড়, কোনো বিরতি নেই:

```bash
lab shop > /dev/null
on kitchen python3 board1.py >> /tmp/board &
sleep 0.5
on counter python3 till1.py 0.2; sleep 0.2
echo "-- at the desk:"; cat /tmp/board
: > /tmp/board
on counter python3 till1.py 0; sleep 0.3
echo "-- at lunch time:"; cat /tmp/board
```

```text [নমুনা আউটপুট]
-- at the desk:
order: '1 tea'
order: '2 coffee'
order: '3 cake'
-- at lunch time:
order: '1 tea2 coffee3 cake'
```

একই code, একই তার। আলাদা শুধু গতি। টেবিলে প্রতিটি অর্ডার পৌঁছানোর পর রান্নাঘর তুলে নেওয়ার সময় পেয়েছে, তাই মনে হয়েছে নিয়মটি "এক `send`, এক `recv`"। ভিড়ে কয়েকটি একসাথে নলে জমেছে, আর এক `recv` সব তুলে নিয়েছে। আপনার ফলে জোড়াটি অন্য জায়গায় হতে পারে, সেটিই এই ভুলের স্বভাব: **কখনও হয়, কখনও হয় না।**

উল্টোটাও ঘটে। একটি বড় অর্ডার, ২,০০০ byte-এর বেশি:

```bash
: > /tmp/board
on counter python3 -c '
import socket
line = socket.create_connection(("192.168.1.11", 9000))
line.sendall(("100 cakes: " + "write happy birthday on it, " * 80).encode())'
sleep 0.3
awk '{print "piece of", length($0), "letters, ends with:", substr($0, length($0) - 14)}' /tmp/board
```

```text [নমুনা আউটপুট]
piece of 1033 letters, ends with: y on it, write'
piece of 1033 letters, ends with: appy birthday '
piece of 212 letters, ends with: rthday on it, '
```

একটি `sendall`, কয়েকটি `recv`। (প্রতিটি লাইনে `order:` আর উদ্ধৃতি চিহ্ন মিলে ৯ অক্ষর বাড়তি, বাদ দিলে ১০২৪, ১০২৪ আর বাকিটুকু।) `1024` মানে "সর্বোচ্চ এতটা দাও", "পুরো বার্তা দাও" নয়।

বাংলায় লিখলে আরও বিপদ। একটি বাংলা অক্ষর UTF-8-এ তিন byte, আর নল অক্ষর চেনে না:

```bash
python3 -u -c '
data = "৩ চা".encode()
print(len(data), "bytes for", len("৩ চা"), "letters")
print(data[:5].decode())' 2>&1 | grep -E 'bytes for|Error'
```

```text [আউটপুট]
10 bytes for 4 letters
UnicodeDecodeError: 'utf-8' codec can't decode byte 0xe0 in position 4: unexpected end of data
```

টুকরোটি যদি অক্ষরের মাঝখানে কাটে, `decode()` ভেঙে পড়ে। ইংরেজিতে বছরভর চলা program বাংলা নাম ঢুকতেই মরে, আর তা-ও শুধু ভিড়ের দিনে।

## সমাধান: নিজের একটি নিয়ম

নল সীমা রাখে না, তাই সীমা **আপনাকেই** বলে দিতে হবে। দুটি চেনা উপায়:

| উপায় | কীভাবে | ভালো দিক | সাবধান |
| --- | --- | --- | --- |
| শেষের চিহ্ন | প্রতিটি বার্তার শেষে নতুন লাইন `\n` | চোখে পড়া যায়, `nc` দিয়ে পরীক্ষা চলে | বার্তার ভেতরে চিহ্নটি থাকা চলবে না |
| আগে দৈর্ঘ্য | প্রথমে "৪২ byte আসছে", তারপর ৪২ byte | ছবি, file, যা খুশি যায় | দৈর্ঘ্যের একটি সীমা রাখুন |

HTTP দুটিই মেশায়: header-গুলো নতুন লাইন দিয়ে, আর body-র আগে `Content-Length`। এই ধরনের লিখিত নিয়মেরই নাম **protocol**।

নতুন লাইনের পথে যাই। Python-এর `makefile()` নলের মুখে একটি পাত্র বসায়, যা পুরো লাইন জমলে তবেই হাতে দেয়:

```python [board2.py]
import socket

door = socket.create_server(("", 9001))
while True:
    line, who = door.accept()
    with line, line.makefile("r", encoding="utf-8") as orders:
        for order in orders:  # waits until a whole line is there
            print("order:", repr(order.rstrip("\n")), flush=True)
```

```python [till2.py]
import socket
import sys

with socket.create_connection(("192.168.1.11", 9001)) as line:
    for order in sys.argv[1:]:
        line.sendall(order.encode() + b"\n")
print("till: all sent")
```

```bash
: > /tmp/board
on kitchen python3 board2.py >> /tmp/board &
sleep 0.5
on counter python3 till2.py "1 tea" "2 coffee" "3 চা" "$(printf 'cake %.0s' $(seq 600))"
sleep 0.3
cut -c1-40 /tmp/board
```

```text [আউটপুট]
till: all sent
order: '1 tea'
order: '2 coffee'
order: '3 চা'
order: 'cake cake cake cake cake cake ca
```

কোনো বিরতি ছাড়াই চারটি অর্ডার, চারটি লাইন। বাংলা অক্ষত আছে, ৩,০০০ অক্ষরের লম্বাটিও এক টুকরো (এখানে শুধু প্রথম ৪০ অক্ষর দেখাচ্ছি)।

## দ্বিতীয় রহস্য: একজন চুপ, সবাই থেমে

বিকেলের ঘটনা। ব্যাগের ভেতরের tablet-টি একটি আলাপ খুলে রেখেছে, কিন্তু কিছু বলছে না। Laptop-কে সেই tablet বানাই, তারপর কাউন্টার থেকে অর্ডার:

```bash
: > /tmp/board
on laptop nc 192.168.1.11 9001 < <(sleep 100) &
sleep 0.3
on counter python3 till2.py "4 cake"; sleep 0.5
echo "-- the screen:"; cat /tmp/board
echo "-- the kitchen:"; on kitchen ss -tn 'sport = :9001' | tr -s ' '
```

```text [নমুনা আউটপুট]
till: all sent
-- the screen:
-- the kitchen:
State Recv-Q Send-Q Local Address:Port Peer Address:Port
CLOSE-WAIT 8 0 192.168.1.11:9001 192.168.1.10:42508
ESTAB 0 0 192.168.1.11:9001 192.168.1.12:60646
```

কাউন্টার বলছে `all sent`, পর্দা খালি। `ss`-এ দুটি আলাপ। Laptop-এরটি `ESTAB`, একদম খালি। আর কাউন্টারের আলাপটিতে `Recv-Q` ৮: `4 cake` আর নতুন লাইন মিলে ৭ byte, সাথে বিদায়ের চিহ্ন FIN-এর জন্য ১। অর্ডারটি রান্নাঘরের **দরজায় পড়ে আছে**, কেউ তুলছে না। (কাউন্টার বলা শেষ করে বিদায়ও নিয়েছে, তাই অবস্থা [`CLOSE-WAIT`](./tcp-close)।)

Code-টি আবার পড়ুন। `for order in orders` লাইনে program laptop-এর পরের কথার জন্য বসে আছে, চিরকাল। ততক্ষণ সে `accept()`-এ ফেরে না। [সেই ডাক্তার](./tcp-handshake), যাঁর সামনের রোগী কোনো কথাই বলছেন না।

দুটি আলাদা দোষ, দুটিই সারাতে হবে:

1. **একজনে একজনকে নিয়ে বসে থাকা।** একসাথে অনেকের কথা শুনতে হবে।
2. **অপেক্ষার কোনো শেষ নেই।** চুপ থাকলে একসময় বিদায় দিতে হবে।

আগের অধ্যায়ে প্রতিজনের জন্য একটি thread দিয়েছিলাম। আরেকটি উপায়: একজন পরিবেশক (waiter), যিনি কোনো টেবিলে দাঁড়িয়ে থাকেন না, যে টেবিল ডাকে সেখানে যান। Python-এ তার নাম `asyncio`, Node.js পুরোটাই এভাবে চলে, আর Linux-এ এর নিচে আছে **epoll**: "এই হাজার নলের মধ্যে কোনটিতে কিছু এসেছে?"

```python [board3.py]
import asyncio


async def serve(orders, answer):
    who = answer.get_extra_info("peername")[0]
    try:
        while order := await asyncio.wait_for(orders.readline(), timeout=2):
            print(who, "ordered", order.decode().strip(), flush=True)
            answer.write(b"got " + order)
            await answer.drain()
    except TimeoutError:
        print(who, "was silent for 2 seconds, goodbye", flush=True)
    except (ConnectionError, ValueError) as problem:
        print(who, "problem:", problem, flush=True)
    finally:
        answer.close()


async def main():
    door = await asyncio.start_server(serve, "", 9002)
    await door.serve_forever()


asyncio.run(main())
```

```bash
on kitchen python3 board3.py > /tmp/board 2>&1 &
sleep 0.7
on laptop nc 192.168.1.11 9002 < <(sleep 4) > /dev/null &
sleep 0.3
on counter bash -c 'printf "5 cake\n6 tea\n" | nc -N 192.168.1.11 9002'
sleep 2.5
echo "-- the screen:"; cat /tmp/board
```

```text [আউটপুট]
got 5 cake
got 6 tea
-- the screen:
192.168.1.10 ordered 5 cake
192.168.1.10 ordered 6 tea
192.168.1.12 was silent for 2 seconds, goodbye
```

Laptop আগে এসে চুপ করে বসে ছিল, তবু কাউন্টারের দুটি অর্ডার সঙ্গে সঙ্গে উঠেছে, আর কাউন্টার উত্তরও পেয়েছে `got 5 cake`। দুই সেকেন্ড পরে নীরব অতিথিকে বিদায়। (বাস্তবে ২ নয়, ৬০ সেকেন্ডের মতো রাখুন, আর ভালো অতিথিকে দিয়ে মাঝে মাঝে [heartbeat](./nat) পাঠান।)

এই `got ...` উত্তরটি ছোট কিন্তু দামি। `sendall` সফল মানে শুধু "আমার operating system নিয়েছে"। আর `got 5 cake` মানে **রান্নাঘরের program** পড়েছে।

## Client-এর তিনটি নিয়ম

Server সুস্থ হলো। কিন্তু রান্নাঘরের program restart হলে এক সেকেন্ড কেউ থাকবে না। কাউন্টার তখন কী করবে? তিনটি নিয়ম, যেকোনো network code-এর জন্য:

1. **সব কাজে timeout।** ছাড়া দিলে [মৃত server-এর জন্য ১৫ মিনিট, এমনকি অনন্তকাল](./tcp-loss)।
2. **আবার চেষ্টা, তবে ফাঁক বাড়িয়ে, একটু এলোমেলো করে।** সবাই একসাথে ফিরে এলে সদ্য জাগা server আবার শুয়ে পড়ে। এলোমেলো অংশটির নাম **jitter**।
3. **একই কাজ দুবার হলেও যেন ক্ষতি না হয়।** "উত্তর পাইনি" মানে "কাজ হয়নি" নয়! হয়তো অর্ডার পৌঁছেছে, শুধু `got` ফিরতে পারেনি। তাই প্রতিটি অর্ডারে একটি নম্বর, আর server একই নম্বর দ্বিতীয়বার নেয় না। এই গুণের নাম **idempotent**।

```python [till3.py]
import random
import socket
import time

order = b"order-7 cake\n"  # the number stays the same in every attempt
for attempt in range(1, 7):
    try:
        with socket.create_connection(("192.168.1.11", 9002), timeout=1) as line:
            line.sendall(order)
            answer = line.recv(1000)
            if not answer:
                raise ConnectionError("closed without an answer")
        print(f"attempt {attempt}: {answer.decode().strip()}")
        break
    except OSError as problem:
        wait = 0.2 * 2 ** (attempt - 1) * random.uniform(0.8, 1.2)
        print(f"attempt {attempt}: {problem}, next in about {0.2 * 2 ** (attempt - 1):.1f} s")
        time.sleep(wait)
else:
    print("giving up: tell a human")
```

```bash
pkill -f board3.py; sleep 0.3
on counter python3 till3.py &
sleep 1; on kitchen python3 board3.py > /tmp/board 2>&1 &
wait %?till3
```

```text [নমুনা আউটপুট]
attempt 1: [Errno 111] Connection refused, next in about 0.2 s
attempt 2: [Errno 111] Connection refused, next in about 0.4 s
attempt 3: [Errno 111] Connection refused, next in about 0.8 s
attempt 4: got order-7 cake
```

রান্নাঘর এক সেকেন্ড ছিল না, আর মিতু টেরও পেলেন না। শেষের `else` অংশটি ভুলবেন না: কোথাও একটি শেষ থাকা চাই, যেখানে মানুষকে জানানো হয়।

(এখানে `recv(1000)`-এ একটি ছোট ফাঁকি আছে, খেয়াল করেছেন? উত্তরটি টুকরো হয়ে আসতে পারত। এত ছোট উত্তরে প্রায় হয় না, কিন্তু "প্রায়" শব্দটিই এই অধ্যায়ের ভিলেন। `line.makefile().readline()` নিখুঁত।)

## বলুন তো?

(ক) `recv()` ফেরত দিল খালি `b""`। মানে কী, এখনও কিছু আসেনি?
(খ) আপনার program HTTP library ব্যবহার করে। তাহলে কি এই জোড়া লাগার ভয় আছে?
(গ) দৈর্ঘ্য-আগে নিয়মে কেউ লিখে পাঠাল "৪০০ কোটি byte আসছে"। কী করবেন?

::: details উত্তর দেখুন
**(ক)** না। খালি মানে ওপার বিদায় নিয়েছে (FIN), আর কিছু আসবে না। কিছু না এলে `recv` অপেক্ষা করে, খালি ফেরত দেয় না। এই তফাত না বুঝলে program অনন্ত loop-এ CPU ১০০% খায়।

**(খ)** না, library সেই নিয়ম মেনে পুরো বার্তা বুঝে তবে হাতে দেয়। WebSocket, gRPC, database driver, সবাই তা-ই। ভয় তখনই, যখন আপনি সরাসরি socket-এ লেখেন, বা serial port আর printer-এর মতো কাঁচা নলে।

**(গ)** সঙ্গে সঙ্গে লাইন কেটে দিন। আগে থেকে একটি সর্বোচ্চ সীমা ঠিক করুন। নইলে একজন দুষ্টু অতিথি একটি লাইনেই আপনার memory শেষ করতে পারেন।
:::

## সাধারণ ভুল

**১. "আমার কম্পিউটারে চলে।"** নিজের কম্পিউটারে, একা, ধীরে ধীরে পরীক্ষায় নল সব সময় ভদ্র। পরীক্ষায় ইচ্ছে করে একসাথে দশটি পাঠান, একটি বার্তা এক byte এক byte করে পাঠান, আর মাঝপথে চুপ করে যান।

**২. জোড়া লাগা ঠেকাতে মাঝে `sleep(0.1)` বসানো।** এটি ভুলকে লুকায়, সারায় না। ধীর Wi-Fi-র একদিন সে ফিরবে।

**৩. Error হলেই সঙ্গে সঙ্গে আবার, অসীমবার।** একশো tablet সেকেন্ডে হাজারবার টোকা দিলে সেটি আর retry নয়, নিজের server-এর ওপর নিজের হামলা।

## পাঁচ লাইনে সারাংশ

1. TCP byte-এর নল: ক্রম আর সম্পূর্ণতা আছে, বার্তার সীমা নেই।
2. সীমা নিজে বসান: শেষে `\n`, বা আগে দৈর্ঘ্য; আর পুরো বার্তা জমা না হওয়া পর্যন্ত পড়ুন।
3. একজন অতিথির জন্য সবাইকে থামাবেন না: thread বা `asyncio`।
4. প্রতিটি অপেক্ষায় timeout; retry-তে বাড়তি ফাঁক, jitter আর শেষ।
5. `sendall` সফল মানে পৌঁছেছে নয়; উত্তর চাই, আর প্রতিটি কাজের একটি নম্বর চাই।

## নিজেকে যাচাই করুন

**১. একজন লিখলেন: `data = line.recv(4096); order = json.loads(data)`। কোন দিন ভাঙবে?**

::: details উত্তর
যেদিন JSON ৪,০৯৬ byte ছাড়াবে, অথবা ছোট হলেও দুই packet-এ আসবে, অথবা দুটি JSON জোড়া লেগে আসবে। তিনটিতেই `JSONDecodeError`, আর তিনটিই ভিড়ের দিনে। প্রতি লাইনে একটি JSON লিখে `readline()` দিয়ে পড়ুন।
:::

**২. কাউন্টার অর্ডার পাঠাল, এক সেকেন্ডে উত্তর এল না, timeout হলো, আবার পাঠাল। রান্নাঘরে দুটি কেক তৈরি হলো। কার দোষ, সমাধান কোথায়?**

::: details উত্তর
Retry-র দোষ নয়, retry দরকার। প্রথমটি পৌঁছেছিল, রান্নাঘর ব্যস্ত ছিল বলে উত্তর দেরি করেছে। সমাধান দুই দিকেই: কাউন্টার দুবারই **একই** অর্ডার নম্বর পাঠাবে, আর রান্নাঘর দেখা নম্বরগুলো (শুধু memory-তে নয়, এমন জায়গায় যা restart-এ টেকে) মনে রেখে দ্বিতীয়বার শুধু `got` বলবে, রাঁধবে না।
:::

## হাতে-কলমে

"আগে দৈর্ঘ্য" নিয়মটি নিজে লিখুন। দুটি function: `pack(message)` বার্তার সামনে ৪ byte-এ দৈর্ঘ্য বসাবে, আর একটি `Reader` যাকে যেভাবেই টুকরো করে দেওয়া হোক, পুরো বার্তাগুলো একে একে ফেরত দেবে। পরীক্ষায় সব বার্তা জোড়া দিয়ে ১ byte, ৭ byte আর ১,০০০ byte-এর টুকরোয় খাওয়ান। তিনবারই একই ফল আসা চাই।

::: details সমাধান
```python [frames.py]
import struct

LIMIT = 1_000_000


def pack(message):
    body = message.encode()
    return struct.pack("!I", len(body)) + body  # "!" network order, "I" 4 bytes


class Reader:
    def __init__(self):
        self.pot = b""

    def feed(self, piece):
        self.pot += piece
        while len(self.pot) >= 4:
            size = struct.unpack("!I", self.pot[:4])[0]
            if size > LIMIT:
                raise ValueError(f"{size} bytes? no, thank you")
            if len(self.pot) < 4 + size:
                return  # the rest is still on its way
            yield self.pot[4:4 + size].decode()
            self.pot = self.pot[4 + size:]


water = pack("1 tea") + pack("2 coffee\nwithout sugar") + pack("৩ চা")
for bucket in (1, 7, 1000):
    reader, orders = Reader(), []
    for start in range(0, len(water), bucket):
        orders += reader.feed(water[start:start + bucket])
    print(f"{bucket:4} bytes at a time:", orders)

try:
    list(Reader().feed(b"\xee\xee\xee\xee"))
except ValueError as problem:
    print("a rude guest:", problem)
```

```bash
python3 frames.py
```

```text [আউটপুট]
   1 bytes at a time: ['1 tea', '2 coffee\nwithout sugar', '৩ চা']
   7 bytes at a time: ['1 tea', '2 coffee\nwithout sugar', '৩ চা']
1000 bytes at a time: ['1 tea', '2 coffee\nwithout sugar', '৩ চা']
a rude guest: 4008636142 bytes? no, thank you
```

বালতি যত ছোট বা বড় হোক, বার্তা একই, এমনকি ভেতরে নতুন লাইন আর বাংলা থাকলেও। `!` চিহ্নটির মানে "network byte order": সংখ্যার বড় অংশ আগে। দুই ধরনের কম্পিউটার যেন একই চার byte-কে একই সংখ্যা পড়ে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- TCP ঠিক কোন তিনটি কথা দেয়, কোনটি দেয় না?
- বার্তার সীমা বসানোর দুটি উপায় আর প্রতিটির দুর্বলতা কী?
- একজন নীরব অতিথি কীভাবে পুরো server থামায়?
- Client-এর তিনটি নিয়ম বলুন, আর তৃতীয়টি কেন দরকার?

---

**পরের অধ্যায়:** [QUIC: একটি হারালে সবাই থামবে না](./quic)
