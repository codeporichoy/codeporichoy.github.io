# ৮. TCP আর UDP: রেজিস্ট্রি চিঠি, না মাইকিং

> **এই অধ্যায় শেষে পারবেন:** TCP কীভাবে হারানো packet সামলায় তা দেখাতে, আর কোন কাজে TCP, কোন কাজে UDP তা বাছতে।
>
> **আগে জানা দরকার:** [একটি request-এর যাত্রা](./request-journey)

## গল্প দিয়ে শুরু

রিনা দুই ভাবে খবর পাঠান। দোকান-ভাড়ার টাকা পাঠান **রেজিস্ট্রি চিঠিতে**: পৌঁছাল কি না রসিদ আসে, না এলে আবার পাঠান। আর "গরম সিঙ্গারা নামল!" বলেন **মাইকে**: কেউ না শুনলে আবার বলেন না, কারণ দুই মিনিট পরে খবরটাই বাসি।

Internet-এ দুই রকম পাঠানোও ঠিক এই দুটি।

## সহজ করে ভাবুন: রসিদ আছে, রসিদ নেই

| | TCP | UDP |
| --- | --- | --- |
| আগে হাত মেলানো | লাগে (১ RTT) | লাগে না |
| হারালে | আবার পাঠায় | কিছু করে না |
| ক্রম | ঠিক রাখে | এলোমেলো আসতে পারে |
| ভিড় দেখলে | নিজে গতি কমায় | পরোয়া করে না |
| ব্যবহার | Web, database, email, ফাইল | DNS, ভিডিও call, game |

```mermaid
sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: SYN (আছেন?)
  S-->>C: SYN-ACK (আছি, আপনি?)
  C->>S: ACK (আছি)
  C->>S: ডেটা ১, ২, ৩
  S-->>C: ACK (৩ পর্যন্ত পেয়েছি)
```

## কোডে দেখি

### ১. হারানো packet

একটি network বানাই যেটি মাঝে মাঝে packet হারায়:

```python
import random

class Network:
    def __init__(self, loss, seed=3):
        self.loss, self.rng = loss, random.Random(seed)
    def deliver(self, packet):
        return None if self.rng.random() < self.loss else packet

def udp_send(message, net):
    return [p for p in message if net.deliver(p) is not None]

print("".join(udp_send("HOT SAMOSA NOW", Network(0.2))))
```

```text [আউটপুট]
HOT SOSA NOW
```

UDP-তে যা হারাল তা হারাল। কেউ জানলও না।

### ২. TCP: রসিদ না এলে আবার

```python
def tcp_send(message, net):
    received, sent, number = [], 0, 0
    while number < len(message):
        sent += 1
        packet = net.deliver((number, message[number]))
        if packet is None:
            continue
        if packet[0] == len(received):
            received.append(packet[1])
        ack = net.deliver(number)
        if ack is not None:
            number += 1
    return "".join(received), sent

text, sent = tcp_send("PAY THE RENT", Network(0.2))
print(text, "|", len(text), "characters,", sent, "packets sent")
```

```text [আউটপুট]
PAY THE RENT | 12 characters, 17 packets sent
```

প্রতিটি packet-এ **নম্বর** আছে, তাই রসিদ হারালে একই জিনিস দুবার এলেও গ্রহীতা চিনে ফেলে। নম্বর + রসিদ + আবার পাঠানো: এই তিনটি মিলেই "নির্ভরযোগ্য"। এই বইয়ে এই তিনটি আবার ফিরবে, [idempotency](./idempotency) আর [queue](./message-queues)-তে।

(আসল TCP একটি একটি করে অপেক্ষা করে না, একসাথে অনেকগুলো পাঠায়। তার নাম window।)

### ৩. Head-of-line blocking

TCP ক্রম ঠিক রাখে। তার একটি দাম আছে:

```python
def delivered_at(arrivals, ordered):
    out, latest = [], 0
    for t in arrivals:
        latest = max(latest, t)
        out.append(latest if ordered else t)
    return out

arrivals = [10, 20, 230, 40, 50]
print("TCP hands over at:", delivered_at(arrivals, True))
print("UDP hands over at:", delivered_at(arrivals, False))
```

```text [আউটপুট]
TCP hands over at: [10, 20, 230, 230, 230]
UDP hands over at: [10, 20, 230, 40, 50]
```

তিন নম্বরটি হারিয়ে দেরিতে এল। TCP-তে চার আর পাঁচ **এসে বসে আছে**, তবু app পায় না। ভিডিও call-এ এর মানে: ছবি জমে গেল। সেখানে বরং একটি frame বাদ যাওয়াই ভালো।

### ৪. দূরত্ব আর window

```python
def max_mbps(window_kb, rtt_ms):
    return window_kb * 8 / rtt_ms

for rtt in (1, 50, 200):
    print(f"RTT {rtt:3} ms, 64 KB window: {max_mbps(64, rtt):7.1f} Mbit/s")
```

```text [আউটপুট]
RTT   1 ms, 64 KB window:   512.0 Mbit/s
RTT  50 ms, 64 KB window:    10.2 Mbit/s
RTT 200 ms, 64 KB window:     2.6 Mbit/s
```

TCP রসিদ না পাওয়া পর্যন্ত window-র বেশি পাঠায় না। তাই দূরের server থেকে একটি connection-এ নামানো ধীর, আপনার line যত চওড়াই হোক। আধুনিক TCP window বড় করে নেয়, কিন্তু শুরুতে ছোট থেকে বাড়ে (**slow start**)। এ-ও connection আবার ব্যবহার করার আরেক কারণ।

### ৫. QUIC: দুটোর ভালোটুকু

HTTP/3 চলে **QUIC**-এ: UDP-র ওপরে বানানো, কিন্তু নিজে রসিদ রাখে, encrypt করে, আর প্রতিটি stream-এর ক্রম আলাদা। একটি ছবির packet হারালে অন্য ছবি আটকায় না। বিস্তারিত [অধ্যায় ৯](./http-https)-এ।

## কোন কাজে কোনটি

নিজেকে একটি প্রশ্ন: **"দেরিতে এলে কি তার কোনো দাম আছে?"**

| কাজ | দেরিতে দাম আছে? | তাই |
| --- | --- | --- |
| টাকা পাঠানো | হ্যাঁ | TCP |
| ভিডিও call-এর শব্দ | না, কথা এগিয়ে গেছে | UDP |
| Netflix-এর সিনেমা | হ্যাঁ, আগে থেকে জমা থাকে | TCP বা QUIC |
| Game-এ খেলোয়াড় কোথায় | না, পরেরটি এসে গেছে | UDP |
| DNS প্রশ্ন | ছোট, হারালে আবার জিজ্ঞেস | UDP |

## বলুন তো, কতবার পাঠাল?

Network নিখুঁত হলে `"TEA"` পাঠাতে কয়টি packet?

```python
print(tcp_send("TEA", Network(0)))
```

::: details উত্তর দেখুন
```text [আউটপুট]
('TEA', 3)
```

তিনটি। এখানে হারানো নেই, তাই TCP-র বাড়তি খরচ শুধু হাত মেলানো আর রসিদ। খারাপ network-এই তার আসল দাম দেখা যায়।
:::

## সাধারণ ভুল

**১. "UDP দ্রুত, তাই সব জায়গায় UDP।"** হারানো সামলাতে নিজেকেই নম্বর, রসিদ, আবার পাঠানো লিখতে হবে, অর্থাৎ খারাপভাবে আবার TCP।

**২. প্রতিটি query-তে নতুন connection।** হাত মেলানো আর slow start বারবার। Connection pool রাখুন।

**৩. "TCP পৌঁছানোর গ্যারান্টি দেয়।"** অপর পাশের **computer** পর্যন্ত, আপনার app পড়ে কাজ শেষ করা পর্যন্ত নয়। সেটির উত্তর app-কেই দিতে হয়।

## পাঁচ লাইনে সারাংশ

1. TCP: নম্বর, রসিদ, আবার পাঠানো, ক্রম।
2. UDP: পাঠাও আর ভুলে যাও।
3. দেরিতে দাম না থাকলে UDP।
4. TCP-তে একটি হারালে পেছনের সবাই আটকায়।
5. QUIC = UDP-র ওপর বুদ্ধিমান TCP + TLS।

## নিজেকে যাচাই করুন

**১. ভিডিও streaming (YouTube) UDP নয় কেন?**

::: details উত্তর
কয়েক সেকেন্ড আগে থেকে জমা (buffer) থাকে, তাই হারালে আবার আনার সময় আছে। ছবি নিখুঁত হওয়াই ভালো।
:::

**২. Handshake তিন ধাপ কেন, দুই নয়?**

::: details উত্তর
দুই পক্ষকেই জানতে হয় যে **তার নিজের** কথা অন্যজন শুনেছে।
:::

**৩. Connection বন্ধ না করলে?**

::: details উত্তর
দুই পাশেই memory আর port আটকে থাকে। হাজার হাজার হলে নতুন কেউ ঢুকতে পারে না।
:::

## হাতে-কলমে

`udp_send`-এর ওপর একটি ছোট নিয়ম বসান: প্রতিটি packet দুবার পাঠান, একটি পৌঁছালেই চলবে। ২০% হারানোর network-এ কত ভালো হয়, আর কী দাম?

::: details সমাধান
```python
def lost(copies, loss=0.2, packets=10_000):
    net = Network(loss, seed=1)
    return sum(all(net.deliver(1) is None for _ in range(copies)) for _ in range(packets)) / packets

for copies in (1, 2, 3):
    print(f"{copies} copies: {lost(copies):.1%} lost, {copies}x the traffic")
```

```text [আউটপুট]
1 copies: 20.6% lost, 1x the traffic
2 copies: 4.2% lost, 2x the traffic
3 copies: 0.9% lost, 3x the traffic
```

দুই copy-তে হারানো ২০% থেকে ৪%, কোনো অপেক্ষা ছাড়াই। দাম দ্বিগুণ traffic। আসল ভিডিও call-এ এর চালাক রূপ চলে, নাম **forward error correction**।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- TCP-র নির্ভরযোগ্যতার তিন উপাদান?
- Head-of-line blocking একটি উদাহরণে বলুন।
- ভিডিও call আর সিনেমা: কোনটিতে কোনটি, কেন?
