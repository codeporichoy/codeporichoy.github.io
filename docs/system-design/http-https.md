# ৯. HTTP/1.1, 2, 3 আর HTTPS

> **এই অধ্যায় শেষে পারবেন:** HTTP-র তিন version-এর তফাত সময়ের হিসাবে দেখাতে, status code ঠিকভাবে বাছতে, আর HTTPS কী আটকায় কী আটকায় না বলতে।
>
> **আগে জানা দরকার:** [TCP আর UDP](./tcp-udp)

## গল্প দিয়ে শুরু

রিনার দোকানের page-এ ৩০টি ছোট ছবি। পুরোনো ফোনে একটির পর একটি আসে, যেন এক ওয়েটার প্রতিবার একটি করে কাপ আনছেন। নতুন ফোনে সব একসাথে। Server একই, ছবিও একই। বদলেছে শুধু **কথা বলার নিয়ম**।

## সহজ করে ভাবুন: ওয়েটার

- **HTTP/1.1:** এক ওয়েটার, এক কাপ আনেন, ফিরে যান, পরেরটি আনেন। Browser তাই একসাথে ৬ জন ওয়েটার (connection) ডাকে।
- **HTTP/2:** এক ওয়েটার, বড় ট্রে, ৩০ কাপ একসাথে। কিন্তু হোঁচট খেলে পুরো ট্রে দাঁড়িয়ে যায়।
- **HTTP/3:** ৩০টি ছোট গাড়ি। একটি উল্টালে শুধু সেটিই দেরি।

## কোডে দেখি

### ১. ৩০টি ফাইল আনতে কত

```python
import math

def page_time(version, files, rtt=100, each=5):
    if version == "1.1":
        rounds = math.ceil(files / 6)
        return 2 * rtt + rounds * rtt + files * each
    setup = 2 * rtt if version == "2" else rtt
    return setup + rtt + files * each

for version in ("1.1", "2", "3"):
    print(f"HTTP/{version:3} 6 files: {page_time(version, 6)} ms   60 files: {page_time(version, 60)} ms")
```

```text [আউটপুট]
HTTP/1.1 6 files: 330 ms   60 files: 1500 ms
HTTP/2   6 files: 330 ms   60 files: 600 ms
HTTP/3   6 files: 230 ms   60 files: 500 ms
```

(মোটা দাগের মডেল: `each` একটি ফাইল তারে পাঠানোর সময়, সবাই একই তার ভাগ করে। HTTP/3-এ TCP আর TLS-এর হাত মেলানো একসাথে হয়, তাই এক RTT কম।) অনেক ছোট ফাইলেই তফাতটা দেখা যায়।

### ২. Packet হারালে

```python
def stalled(files, lost_file, version):
    return files - 1 if version == "2" else 0

for version in ("2", "3"):
    print(f"HTTP/{version}: one lost packet, {stalled(30, 7, version)} other files wait")
```

```text [আউটপুট]
HTTP/2: one lost packet, 29 other files wait
HTTP/3: one lost packet, 0 other files wait
```

HTTP/2-র সব stream এক TCP connection-এ, তাই [head-of-line blocking](./tcp-udp) সবাইকে ধরে। খারাপ mobile network-এ HTTP/3 তাই এগিয়ে। আরও একটি লাভ: Wi-Fi থেকে mobile data-তে গেলেও QUIC-এর connection ভাঙে না।

### ৩. Status code: এক সংখ্যায় পুরো কথা

| Code | মানে | Client কী করবে |
| --- | --- | --- |
| 200 / 201 / 204 | ঠিক / তৈরি হলো / ঠিক, কিছু দেওয়ার নেই | এগোবে |
| 301 / 302 | চিরতরে / আপাতত অন্য জায়গায় | সেখানে যাবে |
| 304 | বদলায়নি | নিজের copy ব্যবহার করবে |
| 400 / 401 / 403 / 404 | ভুল অনুরোধ / কে আপনি / অনুমতি নেই / নেই | আবার পাঠিয়ে লাভ নেই |
| 409 / 429 | সংঘাত / বেশি দ্রুত | পড়ে নেবে / থেমে আবার |
| 500 | ভেতরে bug | সাধারণত আবার পাঠালেও একই ভুল |
| 502 / 503 / 504 | পেছনের server মৃত / ব্যস্ত / সময় শেষ | একটু পরে আবার |

```python
def should_retry(status):
    return status in (429, 502, 503, 504)

for status in (200, 400, 404, 429, 500, 503):
    print(status, "retry" if should_retry(status) else "do not retry")
```

```text [আউটপুট]
200 do not retry
400 do not retry
404 do not retry
429 retry
500 do not retry
503 retry
```

৪xx মানে **আপনার** দোষ, ৫xx মানে **server-এর**। ভুল code দিলে (ব্যর্থ হয়েও ২০০) monitoring, retry, cache সব ভুল করে।

### ৪. একই জিনিস দুবার না পাঠানো

```python
import hashlib

def respond(body, if_none_match=None):
    etag = hashlib.sha256(body.encode()).hexdigest()[:8]
    if if_none_match == etag:
        return 304, etag, ""
    return 200, etag, body

menu = "tea 10, biscuit 5"
status, etag, body = respond(menu)
print(status, len(body), "bytes")
print(respond(menu, etag)[0], len(respond(menu, etag)[2]), "bytes")
print(respond("tea 12, biscuit 5", etag)[0], "after a price change")
```

```text [আউটপুট]
200 17 bytes
304 0 bytes
200 after a price change
```

ETag হলো ডেটার আঙুলের ছাপ। আর `Cache-Control: max-age=60` থাকলে ৬০ সেকেন্ড প্রশ্নই যায় না ([অধ্যায় ২৬](./cdn))।

### ৫. HTTPS: তিনটি প্রতিশ্রুতি

1. **গোপন:** মাঝপথে কেউ পড়তে পারে না
2. **অক্ষত:** মাঝপথে কেউ বদলাতে পারে না
3. **আসল:** যার সাথে কথা বলছেন সে-ই `rinatea.com`, certificate তার প্রমাণ

```mermaid
sequenceDiagram
  participant C as Browser
  participant S as Server
  C->>S: Hello + আমার key-এর অর্ধেক
  S-->>C: আমার অর্ধেক + certificate + সই
  Note over C,S: দুজনে একই গোপন key বানাল, key নিজে কখনো তারে যায়নি
  C->>S: encrypted request
```

তারে না পাঠিয়ে দুজনে এক key কীভাবে? ছোট সংখ্যায় দেখুন:

```python
p, g = 23, 5
rina_secret, bank_secret = 6, 15
rina_public, bank_public = g ** rina_secret % p, g ** bank_secret % p
print("on the wire:", rina_public, bank_public)
print("both compute:", bank_public ** rina_secret % p, rina_public ** bank_secret % p)
```

```text [আউটপুট]
on the wire: 8 19
both compute: 2 2
```

তারে গেল ৮ আর ১৯, দুজনের হাতে এল ২। আসল সংখ্যাগুলো এত বড় যে তারের দুটি দেখে উল্টো হিসাব করা যায় না। এর নাম **Diffie-Hellman**।

## HTTPS যা আটকায় না

- আপনি কোন **site**-এ যাচ্ছেন (নামটি সাধারণত দেখা যায়, পাতাটি নয়)
- Server নিজেই যদি চোর হয়। তালা মানে "পথ নিরাপদ", "মানুষটি ভালো" নয়
- আপনার app-এর ভেতরের ফুটো ([অধ্যায় ৪৫](./auth), [অধ্যায় ৪৬](./encryption))

## বলুন তো, কোন code দেবেন?

(ক) Login ছাড়া নিজের অর্ডার দেখতে চাইল। (খ) Login আছে, কিন্তু অন্যের অর্ডার চাইল। (গ) শেষ সিঙ্গারাটি দুজন একসাথে চাইল, একজন পেল না। (ঘ) Payment service সাড়া দিচ্ছে না।

::: details উত্তর দেখুন
ক: **401**। খ: **403**, অথবা **404** যদি অর্ডারটি আছে সেটিও জানাতে না চান। গ: **409**। ঘ: **503** বা **504**, সাথে `Retry-After`।
:::

## সাধারণ ভুল

**১. ব্যর্থ হলেও `200 {"error": ...}`।** Cache ভুলটি জমিয়ে রাখে, monitoring বলে সব ঠিক। আসল code দিন।

**২. HTTP/2-তেও সব ছবি এক ফাইলে জোড়া দেওয়া।** সেটি ছিল ১.১-এর ওষুধ। এখন একটি বদলালে সবটুকু আবার নামে।

**৩. `301` দিয়ে পরে মত বদলানো।** Browser চিরতরে মনে রাখে। নিশ্চিত না হলে `302`।

## পাঁচ লাইনে সারাংশ

1. ১.১: এক connection-এ একবারে একটি। ২: এক connection-এ অনেক। ৩: UDP-তে, কেউ কাউকে আটকায় না।
2. ৪xx client-এর দোষ, ৫xx server-এর।
3. ETag আর Cache-Control দিয়ে একই জিনিস বারবার পাঠাবেন না।
4. HTTPS: গোপন, অক্ষত, আসল।
5. তালা পথ বাঁচায়, app-এর ফুটো নয়।

## নিজেকে যাচাই করুন

**১. HTTP stateless মানে?**

::: details উত্তর
প্রতিটি request নিজের পরিচয় নিজে আনে (cookie বা token), server আগেরটি মনে রাখে না। তাই server বাড়ানো সহজ।
:::

**২. Server-দের নিজেদের মধ্যে HTTP/3 লাগে?**

::: details উত্তর
সাধারণত না। একই data center-এ packet প্রায় হারায় না, HTTP/2 (gRPC) যথেষ্ট।
:::

**৩. TLS কোথায় খোলা হয়?**

::: details উত্তর
সাধারণত load balancer-এ (TLS termination)। ভেতরের পথেও encrypt করা এখন ভালো অভ্যাস।
:::

## হাতে-কলমে

`page_time`-এ RTT ২০ আর ২০০ দিয়ে ৬০ ফাইলের জন্য ১.১ আর ৩-এর তফাত দেখুন। কার লাভ বেশি?

::: details সমাধান
```python
for rtt in (20, 200):
    old, new = page_time("1.1", 60, rtt), page_time("3", 60, rtt)
    print(f"RTT {rtt}: {old} ms -> {new} ms, saved {old - new}")
```

```text [আউটপুট]
RTT 20: 540 ms -> 340 ms, saved 200
RTT 200: 2700 ms -> 700 ms, saved 2000
```

দূরের আর ধীর network-এর মানুষের লাভ দশগুণ। কাছের মানুষ প্রায় টেরই পাবেন না।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন version, তিন রকম ওয়েটার: বলুন।
- কোন কোন status-এ আবার চেষ্টা করবেন?
- HTTPS-এর তিন প্রতিশ্রুতি?
